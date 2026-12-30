// THE AGENT LOOP. This is the heart of the project.
//
//   messages = [system, ...history, user]
//   repeat:
//     ask the model (messages + tool definitions)
//     no tool_calls?  -> that reply is the final answer, stop
//     tool_calls?     -> run them, append the results to messages, go round again
//
// The model never runs anything. It only replies "please call X with these
// arguments"; this code decides whether and how to do that.
import { env } from '../config/env.js';
import { groqService } from '../services/groqService.js';
import { registry as defaultRegistry } from '../tools/registry.js';
import { redact } from '../utils/redact.js';
import { buildSystemPrompt } from './agentProfiles.js';

export async function runAgent({
  message,
  history = [], // earlier turns of this conversation, already trimmed
  memory,
  profile,
  llm = groqService,
  registry = defaultRegistry,
  maxIterations = env.AGENT_MAX_ITERATIONS,
  maxToolCalls = env.AGENT_MAX_TOOL_CALLS,
  timeoutMs = env.AGENT_TIMEOUT_MS,
}) {
  const signal = AbortSignal.timeout(timeoutMs); // covers all model calls
  const trace = []; // everything the Execution Inspector shows
  const toolCallsMade = [];
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  // structuredClone: snapshot the data, because `messages` keeps growing.
  const addStep = (type, data) =>
    trace.push({ type, time: new Date().toISOString(), ...redact(structuredClone(data)) });

  const tools = registry.toGroqTools(profile.tools);
  const messages = [
    { role: 'system', content: buildSystemPrompt(profile) },
    ...history,
    { role: 'user', content: message },
  ];
  addStep('user_message', { content: message, agent: profile.name });
  if (memory) addStep('memory', memory);

  const finish = (status, answer, iterations) => {
    addStep('final_answer', { status, content: answer });
    // Everything new in this turn (question, tool calls, tool results, answer),
    // ready to be saved in conversation memory. The system prompt is not saved.
    const turnMessages = [...messages.slice(1 + history.length), { role: 'assistant', content: answer }];
    return { status, answer, iterations, model: llm.model, toolCalls: toolCallsMade, usage, trace, turnMessages };
  };

  try {
    for (let iteration = 1; iteration <= maxIterations; iteration++) {
      // 1. Send the conversation and the tool definitions to Groq.
      const request = llm.buildRequest(messages, tools);
      addStep('llm_request', { iteration, request });
      const completion = await llm.complete(request, { signal });

      const { message: reply, finish_reason: finishReason } = completion.choices[0];
      for (const key of Object.keys(usage)) usage[key] += completion.usage?.[key] ?? 0;

      // 2. GROQ TOOL_CALLS RESPONSE. When the model wants tools, the reply is:
      //    { role: 'assistant', content: null, tool_calls: [
      //        { id: 'call_abc', type: 'function',
      //          function: { name: 'getWeather', arguments: '{"location":"Delhi"}' } } ] }
      const toolCalls = reply.tool_calls ?? [];
      addStep('llm_response', {
        iteration,
        finishReason,
        content: reply.content ?? null,
        toolCalls,
        usage: completion.usage ?? null,
      });

      if (toolCalls.length === 0) {
        const answer = reply.content?.trim();
        return finish(answer ? 'completed' : 'empty_response', answer || 'The model returned an empty answer.', iteration);
      }

      // 3. The assistant message with tool_calls MUST be added before the results.
      //    (Only these fields: extras such as `reasoning` are not sent back.)
      messages.push({ role: 'assistant', content: reply.content ?? null, tool_calls: toolCalls });

      // 4. Execute the requested tools.
      const budget = maxToolCalls - toolCallsMade.length;
      const run = (call, position) => {
        const name = call.function?.name;
        if (position >= budget) {
          return { ok: false, args: {}, durationMs: 0, error: { code: 'tool_limit', message: 'Tool call limit reached for this request' } };
        }
        return registry.execute(name, call.function?.arguments, { origin: 'agent', allowed: profile.tools });
      };

      // PARALLEL TOOL CALLS: calls in one reply cannot depend on each other's
      // results (the model has not seen any yet), so read-only tools can run
      // together with Promise.all. Otherwise we run them one by one.
      const parallel = toolCalls.length > 1 && toolCalls.every((c) => registry.get(c.function?.name)?.parallelSafe);
      let outcomes;
      if (parallel) {
        outcomes = await Promise.all(toolCalls.map(run));
      } else {
        outcomes = [];
        for (const [position, call] of toolCalls.entries()) outcomes.push(await run(call, position));
      }

      // 5. TOOL RESULT MESSAGES: one per call, linked by tool_call_id. Skipping
      //    one makes the next Groq request invalid, so failures are sent too.
      toolCalls.forEach((call, position) => {
        const outcome = outcomes[position];
        const name = call.function?.name;
        const payload = outcome.ok
          ? { ok: true, data: outcome.data }
          : { ok: false, error: outcome.error.message };
        messages.push({ role: 'tool', tool_call_id: call.id, name, content: JSON.stringify(payload) });

        const summary = {
          id: call.id,
          name,
          args: outcome.args,
          ok: outcome.ok,
          result: outcome.ok ? outcome.data : { error: outcome.error.message },
          durationMs: outcome.durationMs,
        };
        toolCallsMade.push({ ...summary, iteration });
        addStep('tool_execution', { iteration, parallel, rawArguments: call.function?.arguments, ...summary });
      });
      // 6. Loop: the next llm_request includes these results.
    }

    return finish(
      'max_iterations',
      `Stopped after ${maxIterations} model calls without a final answer. The tool results gathered so far are shown in the activity timeline.`,
      maxIterations,
    );
  } catch (error) {
    // Keep the partial trace so a failed run can still be inspected.
    error.trace = trace;
    error.toolCalls = toolCallsMade;
    throw error;
  }
}

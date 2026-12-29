// The agent loop is tested with a scripted fake model, so no Groq key is needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAgentProfile } from '../src/agents/agentProfiles.js';
import { runAgent } from '../src/agents/agentRunner.js';
import { createGroqService } from '../src/services/groqService.js';
import { createRegistry, registry } from '../src/tools/registry.js';

const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
const reply = (message) => ({ choices: [{ message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }], usage: { total_tokens: 10 } });
const toolReply = (...calls) => reply({ role: 'assistant', content: null, tool_calls: calls });
const textReply = (content) => reply({ role: 'assistant', content });

function fakeLlm(script, capabilities = { parallelToolCalls: false }) {
  const requests = [];
  const client = {
    chat: { completions: { create: async (request) => {
      requests.push(structuredClone(request));
      const next = script[Math.min(requests.length, script.length) - 1];
      if (next instanceof Error) throw next;
      return next;
    } } },
  };
  return { llm: createGroqService({ client, model: 'test-model', capabilities }), requests };
}

const profile = getAgentProfile('multi');

test('multiple tool calls: results are linked by tool_call_id and sent back', async () => {
  const { llm, requests } = fakeLlm([
    toolReply(call('a', 'calculateGST', { amount: 5000, gstRate: 18 }), call('b', 'calculate', { expression: '2*3' })),
    textReply('Done'),
  ]);
  const result = await runAgent({ message: 'hi', profile, llm, registry });

  assert.equal(result.status, 'completed');
  assert.equal(result.answer, 'Done');
  assert.equal(result.usage.total_tokens, 20);
  const [assistant, first, second] = requests[1].messages.slice(-3);
  assert.equal(assistant.tool_calls.length, 2);
  assert.deepEqual([first.role, first.tool_call_id, second.tool_call_id], ['tool', 'a', 'b']);
  assert.equal(JSON.parse(first.content).data.totalAmount, 5900);
  assert.equal(JSON.parse(second.content).data.result, 6);
  assert.equal(requests[0].tools.length, profile.tools.length);
  assert.equal('parallel_tool_calls' in requests[0], false);
});

test('one call per turn (gpt-oss style) continues the loop', async () => {
  const { llm, requests } = fakeLlm([
    toolReply(call('1', 'calculate', { expression: '1+1' })),
    toolReply(call('2', 'calculate', { expression: '2+2' })),
    textReply('ok'),
  ]);
  const result = await runAgent({ message: 'hi', profile, llm, registry });
  assert.equal(result.iterations, 3);
  assert.equal(requests[2].messages.filter((m) => m.role === 'tool').length, 2);
});

test('independent calls run in parallel', async () => {
  let active = 0;
  let peak = 0;
  const slow = createRegistry(
    [{ name: 'calculate', description: 'd', parameters: {}, parallelSafe: true,
       execute: async () => { peak = Math.max(peak, ++active); await new Promise((r) => setTimeout(r, 30)); active--; return {}; } }],
    { record: () => {} },
  );
  const { llm, requests } = fakeLlm(
    [toolReply(call('a', 'calculate', { expression: '1' }), call('b', 'calculate', { expression: '2' })), textReply('ok')],
    { parallelToolCalls: true },
  );
  await runAgent({ message: 'hi', profile: { name: 't', tools: ['calculate'] }, llm, registry: slow });
  assert.equal(peak, 2);
  assert.equal(requests[0].parallel_tool_calls, true);
});

test('an unknown tool is reported to the model, not executed', async () => {
  const { llm, requests } = fakeLlm([toolReply(call('x', 'deleteEverything', {})), textReply('sorry')]);
  const result = await runAgent({ message: 'hi', profile, llm, registry });
  assert.equal(result.toolCalls[0].ok, false);
  assert.match(requests[1].messages.at(-1).content, /not available/);
});

test('stops at the iteration limit', async () => {
  const { llm, requests } = fakeLlm([toolReply(call('a', 'calculate', { expression: '1' }))]);
  const result = await runAgent({ message: 'hi', profile, llm, registry, maxIterations: 3 });
  assert.equal(result.status, 'max_iterations');
  assert.equal(requests.length, 3);
});

test('enforces the tool call budget but still answers every call id', async () => {
  const { llm, requests } = fakeLlm([
    toolReply(call('a', 'calculate', { expression: '1' }), call('b', 'calculate', { expression: '2' })),
    textReply('ok'),
  ]);
  const result = await runAgent({ message: 'hi', profile, llm, registry, maxToolCalls: 1 });
  assert.deepEqual(result.toolCalls.map((c) => c.ok), [true, false]);
  assert.equal(requests[1].messages.filter((m) => m.role === 'tool').length, 2);
});

test('retries tool_use_failed and maps rate limits', async () => {
  const bad = Object.assign(new Error('bad'), { status: 400, error: { error: { code: 'tool_use_failed' } } });
  const retry = fakeLlm([bad, textReply('recovered')]);
  assert.equal((await runAgent({ message: 'hi', profile, llm: retry.llm, registry })).answer, 'recovered');

  const limited = fakeLlm([Object.assign(new Error('slow down'), { status: 429, headers: { 'retry-after': '7' } })]);
  await assert.rejects(runAgent({ message: 'hi', profile, llm: limited.llm, registry }), (error) => {
    assert.equal(error.code, 'llm_rate_limit');
    assert.match(error.message, /7 seconds/);
    assert.ok(error.trace.length >= 2);
    return true;
  });
});

test('without a Groq key the agent explains how to configure it', async () => {
  const llm = createGroqService({ client: null, model: 'm', capabilities: {} });
  await assert.rejects(runAgent({ message: 'hi', profile, llm, registry }), { code: 'llm_not_configured' });
});

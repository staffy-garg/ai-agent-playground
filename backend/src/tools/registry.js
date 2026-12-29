// The central TOOL REGISTRY. It is the allowlist: a name that is not in here
// cannot be executed, no matter what the model (or a client) asks for.
import { recordExecution } from '../services/executionStore.js';
import { AppError, formatZodError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { redact } from '../utils/redact.js';
import { toolArgSchemas } from '../validators/toolSchemas.js';
import { calculatorTools } from './calculatorTools.js';
import { searchTools } from './searchTools.js';
import { weatherTools } from './weatherTools.js';

export function createRegistry(definitions, { schemas = toolArgSchemas, record = recordExecution } = {}) {
  // A Map (not a plain object) so names like "constructor" are never "found".
  const tools = new Map(definitions.map((tool) => [tool.name, { ...tool, schema: schemas[tool.name] }]));
  for (const tool of tools.values()) {
    if (!tool.schema) throw new Error(`Tool "${tool.name}" has no Zod schema`);
  }

  const list = () => [...tools.values()];
  const get = (name) => tools.get(name);

  // The exact shape Groq expects in the "tools" request field.
  const toGroqTools = (names) =>
    names.map((name) => {
      const tool = tools.get(name);
      return {
        type: 'function',
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      };
    });

  // TOOL EXECUTION. Never throws: a failure is returned as data so the agent can
  // send it back to the model, which can then recover or explain.
  async function execute(name, rawArgs, { origin = 'agent', allowed } = {}) {
    const startedAt = Date.now();
    let args = rawArgs;
    let outcome;
    try {
      const tool = tools.get(name);
      if (!tool || (allowed && !allowed.includes(name))) {
        throw new AppError(`Tool "${name}" is not available`, { status: 404, code: 'unknown_tool' });
      }

      // Groq sends arguments as a JSON *string*; the manual tester sends an object.
      if (typeof rawArgs === 'string') {
        try {
          args = JSON.parse(rawArgs || '{}');
        } catch {
          throw new AppError('Arguments are not valid JSON', { status: 400, code: 'invalid_arguments' });
        }
      }
      // Some models send null for an optional argument. Treat that as "omitted".
      if (args && typeof args === 'object' && !Array.isArray(args)) {
        args = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null));
      }

      const parsed = tool.schema.safeParse(args);
      if (!parsed.success) {
        throw new AppError(`Invalid arguments - ${formatZodError(parsed.error)}`, {
          status: 400, code: 'invalid_arguments',
        });
      }
      args = parsed.data;
      outcome = { ok: true, data: await tool.execute(args) };
    } catch (error) {
      // Only AppError messages are safe to expose; anything else is a bug.
      const safe = error instanceof AppError;
      if (!safe) logger.error('Unexpected tool error', { tool: name, error: error.message });
      outcome = {
        ok: false,
        error: {
          code: safe ? error.code : 'tool_failed',
          message: safe ? error.message : 'The tool failed unexpectedly',
          status: safe ? error.status : 500,
        },
      };
    }

    const durationMs = Date.now() - startedAt;
    // Unknown names are not real executions, so they are only logged.
    if (tools.has(name)) {
      record({ tool: name, args, ok: outcome.ok, error: outcome.error?.message, durationMs, origin });
    }
    logger.info('Tool executed', { tool: name, ok: outcome.ok, durationMs, origin });
    return redact({ ...outcome, args, durationMs });
  }

  return { list, get, toGroqTools, execute };
}

export const registry = createRegistry([...weatherTools, ...searchTools, ...calculatorTools]);

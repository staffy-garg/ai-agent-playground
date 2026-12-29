import { getToolStats } from '../services/executionStore.js';
import { registry } from '../tools/registry.js';
import { AppError, formatZodError } from '../utils/errors.js';
import { toolTestSchema } from '../validators/requestSchemas.js';

export function listTools(req, res) {
  res.json({
    tools: registry.list().map((tool) => ({
      name: tool.name,
      category: tool.category,
      description: tool.description,
      parameters: tool.parameters,
      example: tool.example,
      configured: tool.isConfigured?.() ?? true,
      stats: getToolStats(tool.name),
    })),
  });
}

export async function testTool(req, res) {
  const parsed = toolTestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodError(parsed.error), { status: 400, code: 'invalid_request' });
  }
  const outcome = await registry.execute(req.params.name, parsed.data.args, { origin: 'manual' });
  res.status(outcome.ok ? 200 : outcome.error.status).json(outcome);
}

// Groq has no API field that says "this model supports tools", so we keep a small
// capability table. Source: https://console.groq.com/docs/tool-use (checked Dec 2026).
// Models get retired: check https://console.groq.com/docs/deprecations if calls fail.
export const MODEL_CAPABILITIES = {
  'openai/gpt-oss-120b': { toolCalling: true, parallelToolCalls: false, stage: 'production' },
  'openai/gpt-oss-20b': { toolCalling: true, parallelToolCalls: false, stage: 'production' },
  'qwen/qwen3.8-27b': { toolCalling: true, parallelToolCalls: true, stage: 'preview' },
};

export function getModelCapabilities(model, { allowUnlisted = false } = {}) {
  if (Object.hasOwn(MODEL_CAPABILITIES, model)) return MODEL_CAPABILITIES[model];
  if (allowUnlisted) return { toolCalling: true, parallelToolCalls: false, stage: 'unlisted' };
  throw new Error(
    `GROQ_MODEL "${model}" is not in the list of tool-calling models ` +
      `(${Object.keys(MODEL_CAPABILITIES).join(', ')}). ` +
      'Add it to src/config/models.js or set GROQ_ALLOW_UNLISTED_MODEL=true.',
  );
}

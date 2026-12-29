import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registry } from '../src/tools/registry.js';
import { toolArgSchemas } from '../src/validators/toolSchemas.js';

test('each JSON Schema agrees with its Zod schema', () => {
  for (const tool of registry.list()) {
    const shape = toolArgSchemas[tool.name].shape;
    assert.deepEqual(Object.keys(tool.parameters.properties).sort(), Object.keys(shape).sort(), tool.name);
    const required = Object.keys(shape).filter((key) => !shape[key].safeParse(undefined).success);
    assert.deepEqual([...tool.parameters.required].sort(), required.sort(), tool.name);
    assert.equal(toolArgSchemas[tool.name].safeParse(tool.example).success, true, `${tool.name} example`);
  }
});

test('parses the JSON string Groq sends and accepts numeric strings', async () => {
  const outcome = await registry.execute('calculateGST', '{"amount":"5000","gstRate":18}');
  assert.equal(outcome.ok, true);
  assert.equal(outcome.data.totalAmount, 5900);
});

test('returns errors as data instead of throwing', async () => {
  const cases = [
    ['runShell', '{}', 'unknown_tool'],
    ['constructor', '{}', 'unknown_tool'],
    ['calculate', 'not json', 'invalid_arguments'],
    ['calculate', '{"expression":"1+1","extra":true}', 'invalid_arguments'],
    ['calculateGST', '{"amount":"","gstRate":18}', 'invalid_arguments'],
    ['extractInformation', '{"url":"file:///etc/passwd"}', 'invalid_arguments'],
  ];
  for (const [name, args, code] of cases) {
    const outcome = await registry.execute(name, args);
    assert.equal(outcome.ok, false, name);
    assert.equal(outcome.error.code, code, `${name} ${args}`);
  }
});

test('respects an agent allowlist', async () => {
  const outcome = await registry.execute('calculate', { expression: '1+1' }, { allowed: ['getWeather'] });
  assert.equal(outcome.error.code, 'unknown_tool');
});

// The Lesson 16 scenarios against the REAL backend, Groq and Open-Meteo.
// Starts its own server on port 4600. Run with: npm run test:memory
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { env } from '../src/config/env.js';

if (!env.GROQ_API_KEY) {
  console.log('SKIP: GROQ_API_KEY is not set');
  process.exit(0);
}

const base = 'http://127.0.0.1:4600/api';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let server;
let failures = 0;

async function start() {
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, PORT: '4600', HOST: '127.0.0.1', AGENT_RATE_LIMIT_PER_MINUTE: '100', RATE_LIMIT_PER_MINUTE: '500' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    await sleep(200);
    if (server.exitCode !== null) throw new Error('Server exited. Is port 4600 in use?');
    try { if ((await fetch(`${base}/health`)).ok) return; } catch {}
  }
  throw new Error('Server did not start');
}
const stop = () => new Promise((resolve) => { server.once('exit', resolve); server.kill(); });

async function request(path, method = 'GET', body) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

// Free Groq tiers have a small tokens-per-minute budget, so wait out 429s.
async function chat(message, conversationId) {
  for (let attempt = 1; ; attempt++) {
    const { status, body } = await request('/agent/chat', 'POST', { message, conversationId });
    if (status === 200) {
      const tools = body.toolCalls.map((c) => `${c.name}(${Object.values(c.args).join(', ')})${c.ok ? '' : ' FAILED'}`);
      console.log(`  > ${message}\n    tools: ${tools.join(', ') || 'none'} | history sent: ${body.memory.historyMessagesSent}\n    ${body.answer.replace(/\s+/g, ' ').slice(0, 300)}`);
      return body;
    }
    if (status !== 429 || attempt >= 5) throw new Error(`HTTP ${status}: ${body.error.message}`);
    console.log('    (Groq rate limit, waiting 25s)');
    await sleep(25000);
  }
}

async function scenario(name, run) {
  console.log(`\n${name}`);
  try {
    await run();
    console.log('PASS');
  } catch (error) {
    failures++;
    console.log(`FAIL: ${error.message}`);
  }
}
const expect = (condition, message) => { if (!condition) throw new Error(message); };
const locations = (result) => result.toolCalls.map((c) => String(c.args.location).toLowerCase()).join(' ');

await start();
let nameId;
try {
  await scenario('Test 1: remembers a name', async () => {
    nameId = (await chat('My name is Rahul.')).conversationId;
    expect((await chat('What is my name?', nameId)).answer.includes('Rahul'), 'name not recalled');
  });
  await scenario('Test 2: "there" means Delhi', async () => {
    const { conversationId } = await chat('I want to visit Delhi.');
    expect(locations(await chat("What's the weather there?", conversationId)).includes('delhi'), 'no weather call for Delhi');
  });
  let weatherId;
  await scenario('Test 3: compare two earlier results', async () => {
    weatherId = (await chat("What's the weather in Delhi?")).conversationId;
    await chat('What about Mumbai?', weatherId);
    const result = await chat('Compare both cities.', weatherId);
    expect(/delhi/i.test(result.answer) && /mumbai/i.test(result.answer), 'answer does not cover both cities');
  });
  await scenario('Test 4: a new conversation knows nothing', async () => {
    expect(!(await chat('What is my name?')).answer.includes('Rahul'), 'name leaked between conversations');
  });
  await scenario('Test 7: stored tool calls match their results', async () => {
    const { body } = await request(`/conversations/${weatherId}`);
    const calls = body.messages.flatMap((m) => (m.tool_calls ?? []).map((c) => c.id));
    const results = body.messages.filter((m) => m.role === 'tool').map((m) => m.tool_call_id);
    console.log(`  counts: ${JSON.stringify(body.counts)}`);
    expect(calls.length >= 2, 'expected at least two tool calls');
    expect(JSON.stringify(calls) === JSON.stringify(results), 'tool_call_id mismatch');
  });
  await scenario('Test 5: deleted conversation is gone', async () => {
    expect((await request(`/conversations/${nameId}`, 'DELETE')).status === 200, 'delete failed');
    expect((await request(`/conversations/${nameId}`)).status === 404, 'GET should be 404');
    const after = await request('/agent/chat', 'POST', { message: 'hi', conversationId: nameId });
    expect(after.status === 404, 'chat should be 404');
  });
  await scenario('Test 6: restart loses memory (expected)', async () => {
    await stop();
    await start();
    expect((await request(`/conversations/${weatherId}`)).status === 404, 'conversation survived a restart');
    expect((await request('/conversations')).body.conversations.length === 0, 'list not empty');
  });
} finally {
  await stop();
}
console.log(`\n${failures ? `${failures} scenario(s) failed` : 'All scenarios passed'}`);
process.exitCode = failures ? 1 : 0;

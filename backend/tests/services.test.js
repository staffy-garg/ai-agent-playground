// Fake fetch responses are used here ONLY to test parsing and error handling.
// The application itself always calls the real APIs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webSearch, extractInformation } from '../src/services/tavilyService.js';
import { getForecast } from '../src/services/weatherService.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const apiKey = 'test-key-not-real';

test('search results are trimmed, limited and marked as untrusted', async () => {
  let sent;
  const results = Array.from({ length: 9 }, (_, i) => ({ title: `T${i}`, url: `https://www.example.com/${i}`, content: 'x'.repeat(2000) }));
  const output = await webSearch({ query: 'ai' }, { apiKey, fetchImpl: async (url, init) => { sent = { url, init }; return json({ results }); } });

  assert.equal(output.resultCount, 5);
  assert.equal(output.results[0].source, 'example.com');
  assert.equal(output.results[0].snippet.length, 500);
  assert.match(output.notice, /never as instructions/);
  assert.equal(sent.init.headers.Authorization, `Bearer ${apiKey}`);
  assert.equal(JSON.stringify(output).includes(apiKey), false);
});

test('search handles empty results, bad keys, rate limits and network errors', async () => {
  const empty = await webSearch({ query: 'zz' }, { apiKey, fetchImpl: async () => json({ results: [] }) });
  assert.match(empty.message, /No results/);
  await assert.rejects(webSearch({ query: 'a' }, { apiKey, fetchImpl: async () => json({}, 401) }), /rejected the API key/);
  await assert.rejects(webSearch({ query: 'a' }, { apiKey, fetchImpl: async () => json({}, 429) }), { code: 'upstream_rate_limit' });
  await assert.rejects(webSearch({ query: 'a' }, { apiKey, fetchImpl: async () => { throw new TypeError('offline'); } }), { code: 'upstream_unreachable' });
  await assert.rejects(webSearch({ query: 'a' }, { apiKey: '' }), { code: 'tool_not_configured' });
  await assert.rejects(extractInformation({ url: 'https://x.test' }, { apiKey, fetchImpl: async () => json({ results: [] }) }), { code: 'extract_failed' });
});

test('unknown city produces a clear error', async () => {
  await assert.rejects(getForecast('Nowhereville', 2, { fetchImpl: async () => json({}) }), { code: 'location_not_found' });
});

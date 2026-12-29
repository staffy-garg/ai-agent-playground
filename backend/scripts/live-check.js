// Calls the REAL APIs. Run with: npm run test:live
// Weather needs no key; search and agent checks run only if keys are configured.
import { getAgentProfile } from '../src/agents/agentProfiles.js';
import { runAgent } from '../src/agents/agentRunner.js';
import { env } from '../src/config/env.js';
import { registry } from '../src/tools/registry.js';

let failures = 0;
async function check(label, run) {
  try {
    console.log(`PASS  ${label}: ${await run()}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${label}: ${error.message}`);
  }
}

const tool = async (name, args) => {
  const outcome = await registry.execute(name, args, { origin: 'manual' });
  if (!outcome.ok) throw new Error(outcome.error.message);
  return outcome.data;
};

await check('getWeather(Ludhiana)', async () => {
  const d = await tool('getWeather', { location: 'Ludhiana' });
  return `${d.city}, ${d.country}: ${d.temperature}°C (feels ${d.feelsLike}), ${d.humidity}%, ${d.windSpeed} km/h, ${d.condition}`;
});
await check('getForecast(Delhi, 4)', async () => {
  const d = await tool('getForecast', { location: 'Delhi, India', days: 4 });
  return d.forecast.map((f) => `${f.date} ${f.minTemperature}-${f.maxTemperature}°C ${f.condition}`).join(' | ');
});

if (env.TAVILY_API_KEY) {
  await check('webSearch', async () => (await tool('webSearch', { query: 'Groq tool calling documentation' })).results.map((r) => r.url).join(', '));
  await check('extractInformation', async () => `${(await tool('extractInformation', { url: 'https://console.groq.com/docs/tool-use' })).content.length} characters`);
} else console.log('SKIP  search checks: TAVILY_API_KEY is not set');

if (env.GROQ_API_KEY) {
  await check('multi-tool agent', async () => {
    const result = await runAgent({
      message: "What's the weather in Ludhiana, find the latest AI news and calculate 18% GST on 5000?",
      profile: getAgentProfile('multi'),
    });
    return `${result.status}, ${result.iterations} iterations, tools: ${result.toolCalls.map((c) => `${c.name}(${c.ok ? 'ok' : 'failed'})`).join(', ')}\n\n${result.answer}`;
  });
} else console.log('SKIP  agent check: GROQ_API_KEY is not set');

process.exitCode = failures ? 1 : 0;

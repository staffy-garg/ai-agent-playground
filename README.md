# AI Agent Playground

A full-stack project for learning how AI agents work using **native Groq function calling**.
There is no LangChain or other agent framework: the whole agent loop is in
[`backend/src/agents/agentRunner.js`](backend/src/agents/agentRunner.js).

## Quick start

Requires Node.js 20.19 or newer (22.12+ on the 22 line).

```bash
# terminal 1
cd backend
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
# edit .env: add GROQ_API_KEY and TAVILY_API_KEY
npm run dev               # http://127.0.0.1:4000

# terminal 2
cd frontend
npm install
npm run dev               # http://localhost:5173
```

Keys: [Groq](https://console.groq.com/keys), [Tavily](https://app.tavily.com). Open-Meteo needs none.
Without keys the server still starts; weather and calculator tools work in the Tool Explorer.
**Restart the backend after editing `.env`.**

## Environment variables (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `GROQ_API_KEY` | (none) | Required for agent chat |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Must be a tool-calling model |
| `GROQ_ALLOW_UNLISTED_MODEL` | `false` | Allow a model not listed in `config/models.js` |
| `TAVILY_API_KEY` | (none) | Required for search tools |
| `PORT` / `HOST` | `4000` / `127.0.0.1` | Where the backend listens |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin |
| `AGENT_MAX_ITERATIONS` | `6` | Maximum model calls per request |
| `AGENT_MAX_TOOL_CALLS` | `12` | Maximum tool runs per request |
| `API_TIMEOUT_MS` / `GROQ_TIMEOUT_MS` | `15000` / `60000` | Timeouts |
| `RATE_LIMIT_PER_MINUTE` / `AGENT_RATE_LIMIT_PER_MINUTE` | `60` / `10` | Requests per IP |

If you change `PORT`, start the frontend with `BACKEND_URL=http://127.0.0.1:<port>`.

## 1. Architecture

```
Browser (React)
   |  /api/...  (Vite dev proxy; no API keys in the browser)
Express: routes -> controllers
   |                  |
   |                  +-- manual tool test ----------+
   v                                                 v
agents/agentRunner  <--->  services/groqService   tools/registry  (allowlist + Zod)
   (the loop)                 (Groq API)             |
                                          weather / search / calculator services
                                             |            |
                                        Open-Meteo      Tavily
```

| Folder (`backend/src`) | Responsibility |
|---|---|
| `config/` | Environment variables and model capabilities |
| `routes/`, `controllers/` | HTTP layer |
| `agents/` | Agent profiles, system prompt, the loop |
| `tools/` | Tool definitions (what the model sees) and the registry |
| `services/` | What the tools actually do, plus the Groq client |
| `validators/` | Zod schemas |
| `utils/` | Errors, timeouts, logging, secret redaction |

The frontend has four pages: Dashboard, Agent Chat, Tool Explorer and Execution Inspector.
An **agent** here is just a system prompt plus a list of allowed tools
(`agents/agentProfiles.js`): Weather, Search, Calculator and Multi-Tool.

## 2. How function calling works

The model cannot run code. It only *asks* for a function to be run.

**Request 1**: your code sends the messages and the tool definitions.

```json
{
  "model": "openai/gpt-oss-120b",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "Calculate 18% GST on 5000." }
  ],
  "tools": [{
    "type": "function",
    "function": {
      "name": "calculateGST",
      "description": "Add GST to a GST-exclusive amount...",
      "parameters": {
        "type": "object",
        "properties": { "amount": { "type": "number" }, "gstRate": { "type": "number" } },
        "required": ["amount", "gstRate"]
      }
    }
  }],
  "tool_choice": "auto"
}
```

**Response 1**: instead of text, the model returns `tool_calls`. `arguments` is a JSON *string*.

```json
{ "role": "assistant", "content": null,
  "tool_calls": [{ "id": "call_1", "type": "function",
    "function": { "name": "calculateGST", "arguments": "{\"amount\":5000,\"gstRate\":18}" } }] }
```

**Your code** looks the name up in the registry, parses and validates the arguments, runs the function,
and appends two messages: the assistant message above, then the result.

```json
{ "role": "tool", "tool_call_id": "call_1", "name": "calculateGST",
  "content": "{\"ok\":true,\"data\":{\"gstAmount\":900,\"totalAmount\":5900}}" }
```

**Request 2** sends the longer conversation again. The API is stateless, so the full history goes every time.
The model now replies with text, and the loop ends.

The loop also stops after `AGENT_MAX_ITERATIONS` model calls, and limits total tool runs.

## 3. How Groq decides which tool to call

There is no rule or keyword matching in this code. The model reads the tool **names, descriptions and
parameter schemas** along with your message, and predicts whether to answer or to emit a tool call.
`tool_choice: "auto"` leaves that decision to it.

So descriptions are effectively prompt engineering. For example, `getForecast` says "days counts today as
day 1", so that "the next three days" becomes `days: 4`. Experiment: make a description vague in
`tools/*.js`, restart, and compare the choices in the Execution Inspector. Model output is not
deterministic, so the same question may produce different calls.

## 4. Multiple tools

Two different things can happen:

- **Several calls in one reply** (parallel tool calls). The calls cannot depend on each other, so the
  runner uses `Promise.all` when every tool is marked `parallelSafe`.
- **One call per reply, over several turns** (sequential). The loop simply runs again.

The default `openai/gpt-oss-120b` **does not support parallel tool calls**, so you will see one call per
turn. To watch parallel execution, set `GROQ_MODEL=qwen/qwen3.8-27b` (a preview model). The loop handles
both without changes.

Every call gets exactly one `tool` message with the matching `tool_call_id`, including failed ones,
so the model can report what went wrong.

## 5. The tools

| Tool | Arguments | Implementation |
|---|---|---|
| `getWeather` | `location` | Open-Meteo geocoding (city to coordinates), then the forecast API's `current` fields. Weather codes are translated to text. |
| `getForecast` | `location`, `days` (1-16) | Same, plus daily fields. |
| `webSearch` | `query`, `topic?` | Tavily `/search`. At most 5 results with title, URL, snippet (500 characters) and source. |
| `extractInformation` | `url`, `query?` | Tavily `/extract`, cut to 4000 characters. That endpoint needs a URL, which is why this is not `extractInformation(query)`. |
| `calculate` | `expression` | Own tokenizer and recursive descent parser: `+ - * / % ^ ( )`. No `eval`. |
| `calculatePercentage` | `amount`, `percentage` | Also returns the discounted and increased amounts. |
| `calculateGST` | `amount`, `gstRate` | Treats the amount as GST-exclusive. |

### Adding a tool

1. Write the function in `services/`.
2. Add the definition (name, description, JSON schema, example, `execute`) in `tools/`.
3. Add its Zod schema in `validators/toolSchemas.js`.
4. Add the name to the agent profiles that may use it.

A test checks that the JSON schema and Zod schema agree.

## 6. Security and reliability

- Only registered tools run, and only those in the selected agent's list.
- All arguments and request bodies are validated with Zod.
- API keys stay in the backend; logs, traces and responses are also scrubbed for them.
- Timeouts on external calls; rate limits on the API; limits on iterations and tool calls.
- Web content is untrusted: it is labelled as such, the system prompt says not to obey it, and the UI
  does not render HTML or images from answers. This reduces prompt injection risk but cannot remove it.
- This is a local learning app with **no authentication**. Do not expose it to the internet as is.

The Execution Inspector shows the request body sent to Groq, including the system prompt. It does not
include HTTP headers, where the key is.

## 7. Testing in the browser

1. Start both servers and open http://localhost:5173. The Dashboard warns if a key is missing.
2. **Tool Explorer**: pick a tool and press **Run tool** (no Groq key needed).
3. **Agent Chat**: click an example question, press **Send**, and open the timeline entries.
4. Click **Inspect this execution** to see each request and response.

| Question | Expected behaviour (model choices can vary) |
|---|---|
| What's the weather in Ludhiana? | `getWeather` |
| Forecast for Delhi for the next three days? | `getForecast` with about 3-4 days |
| Compare the weather in Ludhiana and Chandigarh. | `getWeather` twice |
| Search the latest developments in Generative AI. | `webSearch`, answer cites URLs |
| Find the official Groq tool calling documentation. | `webSearch` |
| Search for the latest LangGraph.js tutorials. | `webSearch` |
| Calculate 18% GST on 5000. | `calculateGST`: GST 900, total 5900 |
| What is 15% of 25000? | `calculatePercentage`: 3750 |
| Calculate (5000 + 2500) * 1.18. | `calculate`: 8850 |
| Weather in Ludhiana and today's AI news? | `getWeather` + `webSearch` |
| AI agents info and a 10% discount on 2500. | `webSearch` + `calculatePercentage`: 2250 |
| Compare Delhi and Mumbai, which is warmer? | `getWeather` twice |
| Ludhiana weather, latest AI news and 18% GST on 5000? | `getWeather` + `webSearch` + `calculateGST` |

Chat history lives in the browser tab (session storage); execution counts reset when the backend restarts.

## 8. Automated tests

```bash
cd backend
npm test            # offline: parser, registry, agent loop (scripted fake model), API routes
npm run test:live   # real APIs; search and agent checks are skipped without keys
```

## 9. Troubleshooting

| Problem | Cause |
|---|---|
| "GROQ_API_KEY is not set" | Add it to `backend/.env` and restart |
| "Groq rate limit reached" | Free tier token limits; wait, or try `openai/gpt-oss-20b` |
| "Groq could not find the model" | The model was retired; check [Groq deprecations](https://console.groq.com/docs/deprecations) |
| "Cannot reach the backend" | Start the backend; check the port |

Weather data by [Open-Meteo.com](https://open-meteo.com/) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); weather codes are converted to text. The free
endpoint is for non-commercial use.

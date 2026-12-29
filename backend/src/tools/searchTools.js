import { env } from '../config/env.js';
import { extractInformation, webSearch } from '../services/tavilyService.js';

const isConfigured = () => Boolean(env.TAVILY_API_KEY);

export const searchTools = [
  {
    name: 'webSearch',
    category: 'search',
    description:
      'Search the internet for up-to-date information, documentation, tutorials or news. ' +
      'Returns up to 5 results with title, URL, snippet and source.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The search query' },
        topic: {
          type: 'string',
          enum: ['general', 'news'],
          description: 'Use "news" for recent events, otherwise "general"',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    example: { query: 'latest developments in Generative AI', topic: 'news' },
    parallelSafe: true,
    isConfigured,
    execute: (args) => webSearch(args),
  },
  {
    name: 'extractInformation',
    category: 'search',
    description:
      'Read the content of one specific web page. Use after webSearch, or when the user gives a URL, ' +
      'and the snippets are not detailed enough.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full http(s) URL of the page' },
        query: { type: 'string', description: 'Optional: what to look for on the page' },
      },
      required: ['url'],
      additionalProperties: false,
    },
    example: { url: 'https://console.groq.com/docs/tool-use', query: 'parallel tool calls' },
    parallelSafe: true,
    isConfigured,
    execute: (args) => extractInformation(args),
  },
];

// A TOOL DEFINITION has two halves:
//   1. What the model sees: name, description, and a JSON Schema of the arguments.
//      The model picks tools purely from this text, so descriptions matter.
//   2. What the server runs: execute(). The model never sees or runs this code.
import { getForecast, getWeather } from '../services/weatherService.js';

const location = {
  type: 'string',
  description: 'City name, optionally with region or country, e.g. "Ludhiana" or "Delhi, India"',
};

export const weatherTools = [
  {
    name: 'getWeather',
    category: 'weather',
    description:
      'Get the current weather for ONE city: temperature, feels-like, humidity, wind speed and condition. ' +
      'To compare cities, call it once per city.',
    // JSON SCHEMA: tells the model which arguments exist and which are required.
    parameters: {
      type: 'object',
      properties: { location },
      required: ['location'],
      additionalProperties: false,
    },
    example: { location: 'Ludhiana' },
    parallelSafe: true,
    execute: ({ location }) => getWeather(location),
  },
  {
    name: 'getForecast',
    category: 'weather',
    description:
      'Get current weather plus a daily forecast for ONE city. days counts today as day 1, ' +
      'so "the next three days" needs days=4.',
    parameters: {
      type: 'object',
      properties: {
        location,
        days: { type: 'integer', minimum: 1, maximum: 16, description: 'Number of days, including today' },
      },
      required: ['location', 'days'],
      additionalProperties: false,
    },
    example: { location: 'Delhi', days: 4 },
    parallelSafe: true,
    execute: ({ location, days }) => getForecast(location, days),
  },
];

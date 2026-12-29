// Runtime validation of tool arguments. The model *suggests* arguments; we never
// trust them until they pass these checks. strictObject rejects unknown keys.
import { z } from 'zod';
import { MAX_EXPRESSION_LENGTH } from '../services/calculatorService.js';

// Models sometimes send numbers as strings ("5000"). Accept those, nothing else
// (z.coerce.number() would also turn "" or null into 0).
const numeric = (schema) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    schema,
  );

const location = z.string().trim().min(2).max(100);
const query = z.string().trim().min(2).max(300);
const amount = numeric(z.number().min(0).max(1e15));

export const toolArgSchemas = {
  getWeather: z.strictObject({ location }),
  getForecast: z.strictObject({ location, days: numeric(z.number().int().min(1).max(16)) }),
  webSearch: z.strictObject({ query, topic: z.enum(['general', 'news']).optional() }),
  extractInformation: z.strictObject({
    url: z.url({ protocol: /^https?$/ }).max(2000),
    query: query.optional(),
  }),
  calculate: z.strictObject({ expression: z.string().trim().min(1).max(MAX_EXPRESSION_LENGTH) }),
  calculatePercentage: z.strictObject({ amount, percentage: numeric(z.number().min(0).max(100000)) }),
  calculateGST: z.strictObject({ amount, gstRate: numeric(z.number().min(0).max(100)) }),
};

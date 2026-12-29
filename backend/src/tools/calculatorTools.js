import { calculate, calculateGST, calculatePercentage } from '../services/calculatorService.js';

const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const calculatorTools = [
  {
    name: 'calculate',
    category: 'calculator',
    description:
      'Evaluate an arithmetic expression using + - * / % (remainder) ^ (power) and parentheses. ' +
      'Numbers only: no commas, currency symbols or variables.',
    parameters: object({ expression: { type: 'string', description: 'e.g. "(5000 + 2500) * 1.18"' } }),
    example: { expression: '(5000 + 2500) * 1.18' },
    parallelSafe: true,
    execute: ({ expression }) => calculate(expression),
  },
  {
    name: 'calculatePercentage',
    category: 'calculator',
    description:
      'Find a percentage of an amount. Also returns the amount after a discount and after an increase.',
    parameters: object({
      amount: { type: 'number', description: 'The base amount' },
      percentage: { type: 'number', description: 'The percentage, e.g. 15 for 15%' },
    }),
    example: { amount: 25000, percentage: 15 },
    parallelSafe: true,
    execute: ({ amount, percentage }) => calculatePercentage(amount, percentage),
  },
  {
    name: 'calculateGST',
    category: 'calculator',
    description: 'Add GST to a GST-exclusive amount. Returns the GST amount and the total.',
    parameters: object({
      amount: { type: 'number', description: 'Price before GST' },
      gstRate: { type: 'number', description: 'GST rate in percent, e.g. 18' },
    }),
    example: { amount: 5000, gstRate: 18 },
    parallelSafe: true,
    execute: ({ amount, gstRate }) => calculateGST(amount, gstRate),
  },
];

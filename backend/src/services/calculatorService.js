// A tiny math parser. There is no eval() or Function() anywhere: the input is
// split into tokens and walked by a "recursive descent" parser that only knows
// numbers, + - * / % ^ and parentheses.
//
// Grammar (lowest precedence first):
//   expression := term (("+" | "-") term)*
//   term       := unary (("*" | "/" | "%") unary)*
//   unary      := ("+" | "-") unary | power
//   power      := primary ("^" unary)?        (right associative, -2^2 = -4)
//   primary    := number | "(" expression ")"
import { AppError } from '../utils/errors.js';

export const MAX_EXPRESSION_LENGTH = 200;
const MAX_DEPTH = 50;

const fail = (message) => {
  throw new AppError(message, { status: 400, code: 'invalid_expression' });
};

function tokenize(input) {
  const tokens = [];
  const pattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|([+\-*/%^()]))/y;
  const source = input.trimEnd();
  let position = 0;
  while (position < source.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(source);
    if (!match) fail(`Unsupported character "${source.slice(position).trim()[0]}" in expression`);
    tokens.push(match[1] !== undefined ? { type: 'number', value: Number(match[1]) } : { type: match[2] });
    position = pattern.lastIndex;
  }
  return tokens;
}

function parse(tokens) {
  let index = 0;
  let depth = 0;
  const peek = () => tokens[index]?.type;
  const next = () => tokens[index++];

  function expression() {
    let value = term();
    while (peek() === '+' || peek() === '-') {
      value = next().type === '+' ? value + term() : value - term();
    }
    return value;
  }

  function term() {
    let value = unary();
    while (['*', '/', '%'].includes(peek())) {
      const operator = next().type;
      const right = unary();
      if (operator !== '*' && right === 0) fail('Division by zero');
      value = operator === '*' ? value * right : operator === '/' ? value / right : value % right;
    }
    return value;
  }

  function unary() {
    if (++depth > MAX_DEPTH) fail('Expression is nested too deeply');
    let value;
    if (peek() === '-') { next(); value = -unary(); }
    else if (peek() === '+') { next(); value = unary(); }
    else value = power();
    depth--;
    return value;
  }

  function power() {
    const base = primary();
    if (peek() !== '^') return base;
    next();
    return base ** unary();
  }

  function primary() {
    const token = next();
    if (!token) fail('Expression ended unexpectedly');
    if (token.type === 'number') return token.value;
    if (token.type === '(') {
      const value = expression();
      if (next()?.type !== ')') fail('Missing closing parenthesis');
      return value;
    }
    return fail(`Unexpected "${token.type}" in expression`);
  }

  const result = expression();
  if (index < tokens.length) fail('Unexpected input after the expression');
  return result;
}

// Removes floating point noise such as 0.1 + 0.2 = 0.30000000000000004.
function tidy(number) {
  if (!Number.isFinite(number)) fail('Result is not a finite number');
  return Number(number.toPrecision(12));
}

export function calculate(expression) {
  if (expression.length > MAX_EXPRESSION_LENGTH) fail('Expression is too long');
  const tokens = tokenize(expression);
  if (tokens.length === 0) fail('Expression is empty');
  return { expression, result: tidy(parse(tokens)) };
}

export function calculatePercentage(amount, percentage) {
  const value = tidy((amount * percentage) / 100);
  return {
    expression: `${percentage}% of ${amount}`,
    result: value,
    amountAfterDiscount: tidy(amount - value),
    amountAfterIncrease: tidy(amount + value),
  };
}

// GST is added on top of the amount (GST-exclusive price).
export function calculateGST(amount, gstRate) {
  const gstAmount = tidy((amount * gstRate) / 100);
  return {
    expression: `${amount} + ${gstRate}% GST`,
    result: tidy(amount + gstAmount),
    baseAmount: amount,
    gstRate,
    gstAmount,
    totalAmount: tidy(amount + gstAmount),
  };
}

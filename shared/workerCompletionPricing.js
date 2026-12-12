import { tailoringMoneyCents } from './tailoring.js';

export function parseCompletionWage(value) {
  if (value === undefined || typeof value === 'string' && !value.trim()) return undefined;
  const cents = tailoringMoneyCents(value);
  if (cents === null) throw Object.assign(new Error('invalidWork'), { fields: { completionWage: 'invalidCompletionWage' } });
  return cents / 100;
}

export function sameCompletionPricing(event, body) {
  try { return event?.completionWage === parseCompletionWage(body?.completionWage); }
  catch { return false; }
}

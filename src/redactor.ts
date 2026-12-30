import { createHash } from 'node:crypto';
import type { RedactionOptions } from './types.js';

export const DEFAULT_REDACTED_FIELDS: readonly string[] = [
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'ssn',
  'creditcard',
  'credit_card',
  'cardnumber',
  'cvv',
  'pin',
  'privatekey',
  'private_key',
];

function hashValue(value: unknown): string {
  const digest = createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
  return `[HASH:${digest}]`;
}

export function createRedactor(options?: RedactionOptions | false) {
  if (options === false) {
    return <T>(input: T): T => input;
  }

  const mask = options?.mask ?? '[REDACTED]';
  const mode = options?.mode ?? 'mask';
  const patterns = options?.patterns ?? [];

  const fieldSet = new Set<string>(
    options?.replaceDefaultFields ? [] : DEFAULT_REDACTED_FIELDS,
  );
  if (options?.fields) {
    for (const f of options.fields) {
      fieldSet.add(f.toLowerCase());
    }
  }

  const isSensitiveKey = (key: string): boolean => {
    const normalized = key.toLowerCase();
    if (fieldSet.has(normalized)) return true;
    for (const sensitive of fieldSet) {
      if (normalized.includes(sensitive)) return true;
    }
    return false;
  };

  const matchesPattern = (value: string): boolean => {
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      if (pattern.test(value)) return true;
    }
    return false;
  };

  const redactValue = (val: unknown, seen: WeakSet<object>): unknown => {
    if (val === null || val === undefined) return val;

    if (typeof val === 'string') {
      if (matchesPattern(val)) {
        return mode === 'hash' ? hashValue(val) : mask;
      }
      return val;
    }

    if (typeof val !== 'object') return val;
    if (val instanceof Date) return val;

    if (seen.has(val)) {
      return '[Circular]';
    }
    seen.add(val);

    if (Array.isArray(val)) {
      return val.map((item) => redactValue(item, seen));
    }

    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(val as Record<string, unknown>)) {
      if (isSensitiveKey(key)) {
        if (mode === 'remove') continue;
        out[key] = mode === 'hash' ? hashValue(entry) : mask;
        continue;
      }
      out[key] = redactValue(entry, seen);
    }
    return out;
  };

  return <T>(input: T): T => redactValue(input, new WeakSet()) as T;
}

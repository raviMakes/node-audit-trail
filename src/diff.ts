import type { FieldChange } from './types.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function areEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => areEqual(item, b[idx]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && areEqual(a[k], b[k]));
  }
  return false;
}

/**
 * Computes field-level differences between two objects using dot-notation paths.
 */
export function diffObjects(
  before: Record<string, unknown> = {},
  after: Record<string, unknown> = {},
  prefix = '',
): FieldChange[] {
  const changes: FieldChange[] = [];
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of allKeys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const prev = before[key];
    const next = after[key];

    if (areEqual(prev, next)) {
      continue;
    }

    if (isPlainObject(prev) && isPlainObject(next)) {
      changes.push(...diffObjects(prev, next, path));
    } else {
      changes.push({ field: path, before: prev, after: next });
    }
  }

  return changes;
}

import { createHash } from 'node:crypto';
import type { AuditEvent } from './types.js';

export interface ChainVerificationError {
  index: number;
  eventId: string;
  reason: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  total: number;
  verified: number;
  errors: ChainVerificationError[];
}

function canonicalize(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const entry = (value as Record<string, unknown>)[key];
    if (entry !== undefined) {
      sorted[key] = canonicalize(entry);
    }
  }
  return sorted;
}

export function computeEventHash(
  eventWithoutIntegrity: Omit<AuditEvent, 'integrity'>,
  previousHash: string | null,
  sequence: number,
): string {
  const payload = JSON.stringify(canonicalize(eventWithoutIntegrity));
  const material = `${sequence}|${previousHash ?? 'GENESIS'}|${payload}`;
  return createHash('sha256').update(material).digest('hex');
}

/**
 * Verifies the cryptographic integrity of an ordered sequence of AuditEvents.
 */
export function verifyAuditChain(events: AuditEvent[]): ChainVerificationResult {
  const errors: ChainVerificationError[] = [];
  let verified = 0;

  for (let i = 0; i < events.length; i++) {
    const event = events[i]!;
    if (!event.integrity) {
      errors.push({
        index: i,
        eventId: event.id,
        reason: 'Missing integrity metadata',
      });
      continue;
    }

    const { hash, previousHash, sequence } = event.integrity;

    if (i > 0) {
      const prevEvent = events[i - 1]!;
      if (prevEvent.integrity) {
        if (previousHash !== prevEvent.integrity.hash) {
          errors.push({
            index: i,
            eventId: event.id,
            reason: `Broken previousHash link: expected ${prevEvent.integrity.hash}, got ${previousHash}`,
          });
          continue;
        }
        if (sequence !== prevEvent.integrity.sequence + 1) {
          errors.push({
            index: i,
            eventId: event.id,
            reason: `Sequence gap: expected ${prevEvent.integrity.sequence + 1}, got ${sequence}`,
          });
          continue;
        }
      }
    }

    const { integrity: _ignored, ...rest } = event;
    const expectedHash = computeEventHash(rest, previousHash, sequence);
    if (hash !== expectedHash) {
      errors.push({
        index: i,
        eventId: event.id,
        reason: `Hash mismatch: expected ${expectedHash}, got ${hash}`,
      });
      continue;
    }

    verified++;
  }

  return {
    valid: errors.length === 0,
    total: events.length,
    verified,
    errors,
  };
}

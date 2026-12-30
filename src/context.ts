import { AsyncLocalStorage } from 'node:async_hooks';
import type { AuditContext } from './types.js';

const auditStorage = new AsyncLocalStorage<AuditContext>();

/**
 * Runs a function within an isolated async audit context.
 * Context values (actor, correlationId, compliance, metadata) automatically enrich
 * any audit events logged inside the callback.
 */
export function runWithAuditContext<T>(context: AuditContext, fn: () => T): T {
  const parent = auditStorage.getStore();
  const merged: AuditContext = {
    correlationId: context.correlationId ?? parent?.correlationId,
    actor: context.actor ?? parent?.actor,
    compliance:
      parent?.compliance || context.compliance
        ? { ...parent?.compliance, ...context.compliance }
        : undefined,
    metadata:
      parent?.metadata || context.metadata
        ? { ...parent?.metadata, ...context.metadata }
        : undefined,
  };
  return auditStorage.run(merged, fn);
}

export function getAuditContext(): AuditContext | undefined {
  return auditStorage.getStore();
}

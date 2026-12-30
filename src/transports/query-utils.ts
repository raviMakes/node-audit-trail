import type { AuditEvent, AuditQuery } from '../types.js';

export function matchesAuditQuery(event: AuditEvent, query: AuditQuery): boolean {
  if (query.category && event.category !== query.category) return false;
  if (query.action && event.action !== query.action) return false;
  if (query.outcome && event.outcome !== query.outcome) return false;
  if (query.actorId && event.actor.id !== query.actorId) return false;
  if (query.targetType && event.target?.type !== query.targetType) return false;
  if (query.targetId && event.target?.id !== query.targetId) return false;
  if (query.correlationId && event.correlationId !== query.correlationId) return false;

  if (query.complianceStandard) {
    const standards = event.compliance?.standards ?? [];
    if (!standards.includes(query.complianceStandard)) return false;
  }

  const eventTime = Date.parse(event.timestamp);
  if (query.from) {
    const fromTime = query.from instanceof Date ? query.from.getTime() : Date.parse(query.from);
    if (eventTime < fromTime) return false;
  }
  if (query.to) {
    const toTime = query.to instanceof Date ? query.to.getTime() : Date.parse(query.to);
    if (eventTime > toTime) return false;
  }

  return true;
}

export function applyQueryPagination(events: AuditEvent[], query: AuditQuery): AuditEvent[] {
  const offset = query.offset ?? 0;
  const limit = query.limit ?? events.length;
  return events.slice(offset, offset + limit);
}

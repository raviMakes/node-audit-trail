import type { AuditEvent } from './types.js';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToJson(events: AuditEvent[], pretty = true): string {
  return JSON.stringify(events, null, pretty ? 2 : 0);
}

export function exportToCsv(events: AuditEvent[]): string {
  const headers = [
    'id',
    'timestamp',
    'category',
    'action',
    'outcome',
    'actorId',
    'actorType',
    'targetType',
    'targetId',
    'correlationId',
    'complianceStandards',
    'hash',
    'previousHash',
    'sequence',
  ];

  const rows = events.map((event) =>
    [
      event.id,
      event.timestamp,
      event.category,
      event.action,
      event.outcome,
      event.actor.id,
      event.actor.type ?? '',
      event.target?.type ?? '',
      event.target?.id ?? '',
      event.correlationId ?? '',
      event.compliance?.standards?.join(';') ?? '',
      event.integrity?.hash ?? '',
      event.integrity?.previousHash ?? '',
      event.integrity?.sequence ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

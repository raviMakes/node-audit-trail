import type { AuditEvent, AuditQuery, AuditTransport } from '../types.js';
import { applyQueryPagination, matchesAuditQuery } from './query-utils.js';

export interface MemoryTransportOptions {
  maxEvents?: number;
}

export class MemoryTransport implements AuditTransport {
  readonly name = 'memory';
  private readonly events: AuditEvent[] = [];
  private readonly maxEvents?: number;

  constructor(options: MemoryTransportOptions = {}) {
    this.maxEvents = options.maxEvents;
  }

  log(event: AuditEvent): void {
    this.events.push(event);
    if (this.maxEvents !== undefined && this.events.length > this.maxEvents) {
      this.events.shift();
    }
  }

  getAll(): AuditEvent[] {
    return [...this.events];
  }

  query(query: AuditQuery = {}): AuditEvent[] {
    const matched = this.events.filter((e) => matchesAuditQuery(e, query));
    return applyQueryPagination(matched, query);
  }

  clear(): void {
    this.events.length = 0;
  }
}

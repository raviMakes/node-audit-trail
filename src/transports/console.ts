import type { AuditEvent, AuditTransport } from '../types.js';

export interface ConsoleTransportOptions {
  format?: 'json' | 'pretty';
  writer?: (line: string) => void;
}

export class ConsoleTransport implements AuditTransport {
  readonly name = 'console';
  private readonly format: 'json' | 'pretty';
  private readonly writer: (line: string) => void;

  constructor(options: ConsoleTransportOptions = {}) {
    this.format = options.format ?? 'json';
    this.writer = options.writer ?? ((line) => console.log(line));
  }

  log(event: AuditEvent): void {
    if (this.format === 'pretty') {
      const targetStr = event.target ? ` -> ${event.target.type}:${event.target.id}` : '';
      const standards = event.compliance?.standards?.length
        ? ` [${event.compliance.standards.join(',')}]`
        : '';
      this.writer(
        `[${event.timestamp}] [${event.category.toUpperCase()}] ${event.action} (${event.outcome}) by ${event.actor.id}${targetStr}${standards}`,
      );
      return;
    }
    this.writer(JSON.stringify(event));
  }
}

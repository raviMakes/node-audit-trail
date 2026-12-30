import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AuditEvent, AuditQuery, AuditTransport } from '../types.js';
import { applyQueryPagination, matchesAuditQuery } from './query-utils.js';

export interface FileTransportOptions {
  filePath: string;
}

/**
 * Append-only NDJSON file transport with query support.
 */
export class FileTransport implements AuditTransport {
  readonly name = 'file';
  private readonly filePath: string;
  private dirReady = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(options: FileTransportOptions) {
    this.filePath = options.filePath;
  }

  async log(event: AuditEvent): Promise<void> {
    const line = `${JSON.stringify(event)}\n`;
    const writeTask = this.writeQueue.then(async () => {
      if (!this.dirReady) {
        await mkdir(dirname(this.filePath), { recursive: true });
        this.dirReady = true;
      }
      await appendFile(this.filePath, line, 'utf8');
    });
    this.writeQueue = writeTask.catch(() => undefined);
    await writeTask;
  }

  async query(query: AuditQuery = {}): Promise<AuditEvent[]> {
    await this.writeQueue;
    let raw: string;
    try {
      raw = await readFile(this.filePath, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }

    const events: AuditEvent[] = [];
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parsed = JSON.parse(trimmed) as AuditEvent;
      if (matchesAuditQuery(parsed, query)) {
        events.push(parsed);
      }
    }
    return applyQueryPagination(events, query);
  }

  async flush(): Promise<void> {
    await this.writeQueue;
  }
}

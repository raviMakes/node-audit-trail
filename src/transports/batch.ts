import type { AuditEvent, AuditTransport } from '../types.js';

export interface BatchTransportOptions {
  /** Number of events to buffer before flushing automatically. Defaults to 25. */
  batchSize?: number;
  /** Maximum time in milliseconds before buffered events are flushed. Defaults to 2000. */
  flushIntervalMs?: number;
  /** Called with each batch of events (e.g. bulk DB insert or HTTP log ingestion). */
  onFlush: (events: AuditEvent[]) => Promise<void> | void;
  /** Optional error handler when onFlush throws. */
  onError?: (error: Error, batch: AuditEvent[]) => void;
}

export class BatchTransport implements AuditTransport {
  readonly name = 'batch';
  private readonly batchSize: number;
  private readonly flushIntervalMs: number;
  private readonly onFlush: (events: AuditEvent[]) => Promise<void> | void;
  private readonly onError?: (error: Error, batch: AuditEvent[]) => void;

  private buffer: AuditEvent[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private flushing: Promise<void> = Promise.resolve();

  constructor(options: BatchTransportOptions) {
    this.batchSize = options.batchSize ?? 25;
    this.flushIntervalMs = options.flushIntervalMs ?? 2000;
    this.onFlush = options.onFlush;
    this.onError = options.onError;

    if (this.flushIntervalMs > 0) {
      this.timer = setInterval(() => {
        void this.flush();
      }, this.flushIntervalMs);
      this.timer.unref?.();
    }
  }

  async log(event: AuditEvent): Promise<void> {
    this.buffer.push(event);
    if (this.buffer.length >= this.batchSize) {
      await this.flush();
    }
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) {
      await this.flushing;
      return;
    }

    const batch = this.buffer.splice(0, this.buffer.length);
    const task = this.flushing.then(async () => {
      try {
        await this.onFlush(batch);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        if (this.onError) {
          this.onError(error, batch);
        } else {
          throw error;
        }
      }
    });
    this.flushing = task.catch(() => undefined);
    await task;
  }

  async close(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    await this.flush();
  }
}

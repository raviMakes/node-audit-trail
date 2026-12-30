import { randomUUID } from 'node:crypto';
import { getAuditContext } from './context.js';
import { diffObjects } from './diff.js';
import { computeEventHash } from './integrity.js';
import { createRedactor } from './redactor.js';
import type {
  AuditActor,
  AuditChanges,
  AuditCompliance,
  AuditEvent,
  AuditEventInput,
  AuditLoggerOptions,
  AuditQuery,
  AuditTarget,
  AuditTransport,
} from './types.js';

const SYSTEM_ACTOR: AuditActor = { id: 'system', type: 'system' };

export class AuditLogger {
  private readonly transports: AuditTransport[];
  private readonly defaultActor?: AuditActor;
  private readonly defaultCompliance?: AuditCompliance;
  private readonly enableIntegrityChain: boolean;
  private readonly autoDiff: boolean;
  private readonly redact: <T>(input: T) => T;
  private readonly onError?: (error: Error, event?: AuditEvent) => void;

  private previousHash: string | null;
  private sequence: number;
  private chainQueue: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(options: AuditLoggerOptions) {
    if (!options.transports || options.transports.length === 0) {
      throw new Error('AuditLogger requires at least one transport.');
    }
    this.transports = options.transports;
    this.defaultActor = options.defaultActor;
    this.defaultCompliance = options.defaultCompliance;
    this.enableIntegrityChain = options.enableIntegrityChain ?? true;
    this.previousHash = options.initialPreviousHash ?? null;
    this.sequence = options.initialSequence ?? 1;
    this.autoDiff = options.autoDiff ?? true;
    this.redact = createRedactor(options.redaction);
    this.onError = options.onError;
  }

  /**
   * Logs an audit event, applying context enrichment, automatic diffing,
   * PII redaction, and optional tamper-evident hash chaining.
   */
  async log(input: AuditEventInput): Promise<AuditEvent> {
    if (this.closed) {
      throw new Error('Cannot log to a closed AuditLogger.');
    }

    const ctx = getAuditContext();

    const rawChanges = this.prepareChanges(input.changes);
    const mergedCompliance = this.mergeCompliance(ctx?.compliance, input.compliance);
    const mergedMetadata =
      ctx?.metadata || input.metadata
        ? { ...ctx?.metadata, ...input.metadata }
        : undefined;

    const baseEvent: Omit<AuditEvent, 'integrity'> = {
      id: input.id ?? randomUUID(),
      timestamp: input.timestamp ?? new Date().toISOString(),
      category: input.category,
      action: input.action,
      outcome: input.outcome ?? 'success',
      actor: input.actor ?? ctx?.actor ?? this.defaultActor ?? SYSTEM_ACTOR,
      ...(input.target ? { target: input.target } : {}),
      ...(rawChanges ? { changes: rawChanges } : {}),
      ...(mergedCompliance ? { compliance: mergedCompliance } : {}),
      ...(input.correlationId ?? ctx?.correlationId
        ? { correlationId: input.correlationId ?? ctx?.correlationId }
        : {}),
      ...(input.message ? { message: input.message } : {}),
      ...(mergedMetadata ? { metadata: mergedMetadata } : {}),
    };

    const sanitized = this.redact(baseEvent);

    const finalized = await this.enqueueIntegrity(sanitized);

    await Promise.all(
      this.transports.map(async (transport) => {
        try {
          await transport.log(finalized);
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          if (this.onError) {
            this.onError(error, finalized);
          } else {
            throw error;
          }
        }
      }),
    );

    return finalized;
  }

  logUserActivity(
    action: string,
    options: Omit<AuditEventInput, 'category' | 'action'> = {},
  ): Promise<AuditEvent> {
    return this.log({ ...options, category: 'user_activity', action });
  }

  logSystemChange(
    action: string,
    target: AuditTarget,
    changes?: AuditChanges,
    options: Omit<AuditEventInput, 'category' | 'action' | 'target' | 'changes'> = {},
  ): Promise<AuditEvent> {
    return this.log({
      ...options,
      category: 'system_change',
      action,
      target,
      changes,
    });
  }

  logCompliance(
    action: string,
    compliance: AuditCompliance,
    options: Omit<AuditEventInput, 'category' | 'action' | 'compliance'> = {},
  ): Promise<AuditEvent> {
    return this.log({
      ...options,
      category: 'compliance',
      action,
      compliance,
    });
  }

  async query(filter: AuditQuery = {}): Promise<AuditEvent[]> {
    const queryable = this.transports.find((t) => typeof t.query === 'function');
    if (!queryable || !queryable.query) {
      throw new Error('No configured transport supports querying.');
    }
    return queryable.query(filter);
  }

  async flush(): Promise<void> {
    await this.chainQueue;
    await Promise.all(
      this.transports.map((t) => (t.flush ? t.flush() : undefined)),
    );
  }

  async close(): Promise<void> {
    if (this.closed) return;
    await this.flush();
    this.closed = true;
    await Promise.all(
      this.transports.map((t) => (t.close ? t.close() : undefined)),
    );
  }

  private prepareChanges(changes?: AuditChanges): AuditChanges | undefined {
    if (!changes) return undefined;
    if (this.autoDiff && !changes.diff && (changes.before || changes.after)) {
      return {
        ...changes,
        diff: diffObjects(changes.before ?? {}, changes.after ?? {}),
      };
    }
    return changes;
  }

  private mergeCompliance(
    ctxCompliance?: AuditCompliance,
    inputCompliance?: AuditCompliance,
  ): AuditCompliance | undefined {
    if (!this.defaultCompliance && !ctxCompliance && !inputCompliance) {
      return undefined;
    }
    const standards = Array.from(
      new Set([
        ...(this.defaultCompliance?.standards ?? []),
        ...(ctxCompliance?.standards ?? []),
        ...(inputCompliance?.standards ?? []),
      ]),
    );
    const tags = Array.from(
      new Set([
        ...(this.defaultCompliance?.tags ?? []),
        ...(ctxCompliance?.tags ?? []),
        ...(inputCompliance?.tags ?? []),
      ]),
    );
    return {
      ...this.defaultCompliance,
      ...ctxCompliance,
      ...inputCompliance,
      ...(standards.length > 0 ? { standards } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    };
  }

  private enqueueIntegrity(event: Omit<AuditEvent, 'integrity'>): Promise<AuditEvent> {
    if (!this.enableIntegrityChain) {
      return Promise.resolve(event);
    }

    const task = this.chainQueue.then(() => {
      const sequence = this.sequence;
      const previousHash = this.previousHash;
      const hash = computeEventHash(event, previousHash, sequence);
      this.previousHash = hash;
      this.sequence = sequence + 1;

      return {
        ...event,
        integrity: {
          algorithm: 'sha256' as const,
          previousHash,
          hash,
          sequence,
        },
      };
    });

    this.chainQueue = task.then(
      () => undefined,
      () => undefined,
    );

    return task;
  }
}

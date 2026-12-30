export type AuditCategory = 'user_activity' | 'system_change' | 'compliance' | (string & {});

export type AuditOutcome = 'success' | 'failure' | 'denied';

export type ComplianceStandard =
  | 'SOC2'
  | 'GDPR'
  | 'HIPAA'
  | 'ISO27001'
  | 'PCI_DSS'
  | (string & {});

export interface AuditActor {
  id: string;
  type?: 'user' | 'service' | 'system' | 'api_key' | (string & {});
  name?: string;
  email?: string;
  ip?: string;
  userAgent?: string;
  roles?: string[];
  metadata?: Record<string, unknown>;
}

export interface AuditTarget {
  type: string;
  id: string;
  label?: string;
  metadata?: Record<string, unknown>;
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface AuditChanges {
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  diff?: FieldChange[];
}

export interface AuditCompliance {
  standards?: ComplianceStandard[];
  retentionDays?: number;
  dataClassification?: 'public' | 'internal' | 'confidential' | 'restricted' | (string & {});
  legalBasis?: string;
  tags?: string[];
}

export interface AuditIntegrity {
  algorithm: 'sha256';
  previousHash: string | null;
  hash: string;
  sequence: number;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  category: AuditCategory;
  action: string;
  outcome: AuditOutcome;
  actor: AuditActor;
  target?: AuditTarget;
  changes?: AuditChanges;
  compliance?: AuditCompliance;
  correlationId?: string;
  message?: string;
  metadata?: Record<string, unknown>;
  integrity?: AuditIntegrity;
}

export interface AuditEventInput {
  id?: string;
  timestamp?: string;
  category: AuditCategory;
  action: string;
  outcome?: AuditOutcome;
  actor?: AuditActor;
  target?: AuditTarget;
  changes?: AuditChanges;
  compliance?: AuditCompliance;
  correlationId?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditContext {
  correlationId?: string;
  actor?: AuditActor;
  compliance?: AuditCompliance;
  metadata?: Record<string, unknown>;
}

export interface RedactionOptions {
  /** Field names (case-insensitive) to redact. Merged with built-in defaults unless replaceDefaultFields is true. */
  fields?: string[];
  /** Replace built-in default sensitive fields instead of extending them. */
  replaceDefaultFields?: boolean;
  /** Regex patterns matched against string values; matching values are redacted. */
  patterns?: RegExp[];
  /** Replacement string when mode is 'mask'. Defaults to '[REDACTED]'. */
  mask?: string;
  /** Redaction strategy: 'mask' replaces with mask string, 'remove' deletes the key, 'hash' replaces with a short SHA-256 digest. */
  mode?: 'mask' | 'remove' | 'hash';
}

export interface AuditQuery {
  category?: AuditCategory;
  action?: string;
  outcome?: AuditOutcome;
  actorId?: string;
  targetType?: string;
  targetId?: string;
  correlationId?: string;
  complianceStandard?: ComplianceStandard;
  from?: Date | string;
  to?: Date | string;
  limit?: number;
  offset?: number;
}

export interface AuditTransport {
  readonly name: string;
  log(event: AuditEvent): Promise<void> | void;
  logBatch?(events: AuditEvent[]): Promise<void> | void;
  query?(query: AuditQuery): Promise<AuditEvent[]> | AuditEvent[];
  flush?(): Promise<void> | void;
  close?(): Promise<void> | void;
}

export interface AuditLoggerOptions {
  transports: AuditTransport[];
  defaultActor?: AuditActor;
  defaultCompliance?: AuditCompliance;
  /** Enable tamper-evident SHA-256 hash chaining across logged events. Defaults to true. */
  enableIntegrityChain?: boolean;
  initialPreviousHash?: string | null;
  initialSequence?: number;
  /** Configure PII/secret redaction, or pass false to disable. */
  redaction?: RedactionOptions | false;
  /** Automatically compute field-level diffs when changes.before and changes.after are provided. Defaults to true. */
  autoDiff?: boolean;
  onError?: (error: Error, event?: AuditEvent) => void;
}

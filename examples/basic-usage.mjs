import {
  AuditLogger,
  ConsoleTransport,
  MemoryTransport,
  exportToCsv,
} from '../dist/index.js';

const memory = new MemoryTransport();
const logger = new AuditLogger({
  transports: [new ConsoleTransport({ format: 'pretty' }), memory],
  defaultCompliance: { standards: ['SOC2'] },
});

// 1. Track a user activity (sensitive fields are automatically redacted)
await logger.logUserActivity('user.login', {
  actor: { id: 'usr_101', type: 'user', email: 'ravi@example.com', ip: '203.0.113.10' },
  metadata: { method: 'sso', password: 'never-logged-in-plain-text' },
});

// 2. Track a system change with automatic before/after field diffing
await logger.logSystemChange(
  'role.permissions_updated',
  { type: 'role', id: 'billing_admin' },
  {
    before: { canRefund: false, maxLimit: 500 },
    after: { canRefund: true, maxLimit: 2500 },
  },
  { actor: { id: 'adm_01', type: 'user' } },
);

// 3. Track a compliance event
await logger.logCompliance(
  'gdpr.subject_access_request',
  { standards: ['GDPR'], legalBasis: 'article_15', retentionDays: 365 },
  { actor: { id: 'dpo_01', type: 'user' }, target: { type: 'user', id: 'usr_101' } },
);

console.log('\n--- CSV Compliance Export ---');
console.log(exportToCsv(await logger.query()));
await logger.close();

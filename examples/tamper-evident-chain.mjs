import { AuditLogger, MemoryTransport, verifyAuditChain } from '../dist/index.js';

const memory = new MemoryTransport();
const logger = new AuditLogger({
  transports: [memory],
  enableIntegrityChain: true,
});

await logger.logUserActivity('account.created', { actor: { id: 'usr_1' } });
await logger.logSystemChange(
  'plan.upgraded',
  { type: 'subscription', id: 'sub_99' },
  { before: { tier: 'free' }, after: { tier: 'enterprise' } },
);
await logger.logCompliance('soc2.quarterly_review', { standards: ['SOC2'] });

const events = memory.getAll();
console.log('Initial chain verification:', verifyAuditChain(events));

// Simulate an attacker tampering with an audit record
events[1].changes.after.tier = 'free';
console.log('After tampering verification:', verifyAuditChain(events));

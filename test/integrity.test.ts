import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AuditLogger, MemoryTransport, verifyAuditChain } from '../src/index.js';

describe('Tamper-Evident Integrity Chain', () => {
  it('verifies an untampered chain', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await logger.logUserActivity('auth.login', { actor: { id: 'u1' } });
    await logger.logUserActivity('auth.mfa_verified', { actor: { id: 'u1' } });
    await logger.logSystemChange(
      'role.assigned',
      { type: 'user', id: 'u1' },
      { before: { role: 'viewer' }, after: { role: 'admin' } },
    );

    const result = verifyAuditChain(memory.getAll());
    assert.equal(result.valid, true);
    assert.equal(result.total, 3);
    assert.equal(result.verified, 3);
    assert.equal(result.errors.length, 0);
  });

  it('detects payload tampering', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await logger.logUserActivity('payment.approved', {
      actor: { id: 'u1' },
      metadata: { amount: 100 },
    });
    await logger.logUserActivity('payment.settled', { actor: { id: 'u1' } });

    const events = memory.getAll();
    // Tamper with the first event's metadata
    events[0]!.metadata = { amount: 999999 };

    const result = verifyAuditChain(events);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0]?.index, 0);
    assert.match(result.errors[0]?.reason ?? '', /Hash mismatch/);
  });

  it('detects deleted or reordered events (broken previousHash link)', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await logger.logUserActivity('step.1');
    await logger.logUserActivity('step.2');
    await logger.logUserActivity('step.3');

    const events = memory.getAll();
    // Remove middle event
    const tampered = [events[0]!, events[2]!];

    const result = verifyAuditChain(tampered);
    assert.equal(result.valid, false);
    assert.match(result.errors[0]?.reason ?? '', /Broken previousHash link/);
  });
});

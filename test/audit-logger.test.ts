import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AuditLogger,
  MemoryTransport,
  runWithAuditContext,
  verifyAuditChain,
} from '../src/index.js';

describe('AuditLogger', () => {
  it('requires at least one transport', () => {
    assert.throws(() => new AuditLogger({ transports: [] }), /at least one transport/i);
  });

  it('logs user_activity, system_change, and compliance events', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({
      transports: [memory],
      defaultCompliance: { standards: ['SOC2'] },
    });

    await logger.logUserActivity('user.login', {
      actor: { id: 'usr_1', type: 'user', ip: '10.0.0.1' },
      message: 'User signed in via SSO',
    });

    await logger.logSystemChange(
      'feature_flag.updated',
      { type: 'feature_flag', id: 'dark_mode' },
      { before: { enabled: false }, after: { enabled: true } },
      { actor: { id: 'adm_1', type: 'user' } },
    );

    await logger.logCompliance(
      'gdpr.data_export',
      { standards: ['GDPR'], legalBasis: 'subject_access_request', retentionDays: 365 },
      { actor: { id: 'dpo_1', type: 'user' }, target: { type: 'user', id: 'usr_1' } },
    );

    const events = await logger.query();
    assert.equal(events.length, 3);
    assert.equal(events[0]?.category, 'user_activity');
    assert.equal(events[1]?.category, 'system_change');
    assert.deepEqual(events[1]?.changes?.diff, [
      { field: 'enabled', before: false, after: true },
    ]);
    assert.equal(events[2]?.category, 'compliance');
    assert.deepEqual(events[2]?.compliance?.standards, ['SOC2', 'GDPR']);
  });

  it('propagates AsyncLocalStorage context into nested calls', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await runWithAuditContext(
      {
        correlationId: 'req-abc-123',
        actor: { id: 'usr_42', type: 'user', email: 'ravi@example.com' },
        metadata: { service: 'billing-api' },
      },
      async () => {
        await Promise.resolve();
        await logger.logUserActivity('invoice.downloaded', {
          target: { type: 'invoice', id: 'inv_99' },
        });
      },
    );

    const [event] = memory.getAll();
    assert.ok(event);
    assert.equal(event.correlationId, 'req-abc-123');
    assert.equal(event.actor.id, 'usr_42');
    assert.equal(event.metadata?.service, 'billing-api');
  });

  it('maintains strict hash chain order under concurrent log calls', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await Promise.all(
      Array.from({ length: 15 }, (_, idx) =>
        logger.logUserActivity(`action.${idx}`, {
          actor: { id: `usr_${idx}` },
        }),
      ),
    );

    const events = memory.getAll();
    assert.equal(events.length, 15);
    const verification = verifyAuditChain(events);
    assert.equal(verification.valid, true);
    assert.equal(verification.verified, 15);
  });

  it('prevents logging after close()', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });
    await logger.close();

    await assert.rejects(
      () => logger.logUserActivity('user.logout'),
      /closed AuditLogger/i,
    );
  });
});

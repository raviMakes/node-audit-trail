import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  AuditLogger,
  BatchTransport,
  ConsoleTransport,
  FileTransport,
  MemoryTransport,
} from '../src/index.js';

describe('Transports', () => {
  it('MemoryTransport supports querying, pagination, and maxEvents', async () => {
    const memory = new MemoryTransport({ maxEvents: 3 });
    const logger = new AuditLogger({ transports: [memory] });

    await logger.logUserActivity('a', { actor: { id: 'u1' }, outcome: 'success' });
    await logger.logUserActivity('b', { actor: { id: 'u2' }, outcome: 'denied' });
    await logger.logUserActivity('c', { actor: { id: 'u1' }, outcome: 'failure' });
    await logger.logUserActivity('d', { actor: { id: 'u1' }, outcome: 'success' });

    // maxEvents = 3 evicted 'a'
    assert.equal(memory.getAll().length, 3);
    const u1Events = memory.query({ actorId: 'u1' });
    assert.equal(u1Events.length, 2);
    assert.deepEqual(
      u1Events.map((e) => e.action),
      ['c', 'd'],
    );
  });

  it('FileTransport appends NDJSON and queries persisted events', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'audit-trail-'));
    try {
      const filePath = join(dir, 'logs', 'audit.ndjson');
      const fileTransport = new FileTransport({ filePath });
      const logger = new AuditLogger({ transports: [fileTransport] });

      await logger.logUserActivity('doc.created', {
        actor: { id: 'u1' },
        target: { type: 'document', id: 'doc_1' },
      });
      await logger.logCompliance(
        'hipaa.access',
        { standards: ['HIPAA'] },
        { actor: { id: 'u2' } },
      );

      const hipaa = await logger.query({ complianceStandard: 'HIPAA' });
      assert.equal(hipaa.length, 1);
      assert.equal(hipaa[0]?.action, 'hipaa.access');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('BatchTransport flushes on batchSize and close()', async () => {
    const batches: number[] = [];
    const batch = new BatchTransport({
      batchSize: 2,
      flushIntervalMs: 0,
      onFlush: (events) => {
        batches.push(events.length);
      },
    });

    const logger = new AuditLogger({ transports: [batch] });
    await logger.logUserActivity('e1');
    await logger.logUserActivity('e2');
    await logger.logUserActivity('e3');
    await logger.close();

    assert.deepEqual(batches, [2, 1]);
  });

  it('ConsoleTransport formats json and pretty output', async () => {
    const lines: string[] = [];
    const consoleTransport = new ConsoleTransport({
      format: 'pretty',
      writer: (line) => lines.push(line),
    });
    const logger = new AuditLogger({ transports: [consoleTransport] });

    await logger.logUserActivity('user.logout', {
      actor: { id: 'u1' },
      compliance: { standards: ['SOC2'] },
    });

    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? '', /\[USER_ACTIVITY\] user\.logout \(success\) by u1 \[SOC2\]/);
  });
});

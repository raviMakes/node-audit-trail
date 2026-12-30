import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import {
  AuditLogger,
  createHttpAuditMiddleware,
  exportToCsv,
  exportToJson,
  MemoryTransport,
} from '../src/index.js';

describe('HTTP Middleware & Exporters', () => {
  it('logs HTTP requests and propagates correlationId via AsyncLocalStorage', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });
    const middleware = createHttpAuditMiddleware({
      logger,
      compliance: { standards: ['SOC2'] },
      ignore: (req) => req.url === '/health',
    });

    const server = http.createServer((req, res) => {
      middleware(req, res, async () => {
        if (req.url === '/health') {
          res.statusCode = 200;
          res.end('healthy');
          return;
        }
        if (req.url === '/forbidden') {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        await logger.logUserActivity('orders.listed');
        res.statusCode = 200;
        res.end('OK');
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const okRes = await fetch(`${baseUrl}/orders`, {
        headers: { 'x-request-id': 'corr-999' },
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get('x-request-id'), 'corr-999');

      const deniedRes = await fetch(`${baseUrl}/forbidden`);
      assert.equal(deniedRes.status, 403);

      const healthRes = await fetch(`${baseUrl}/health`);
      assert.equal(healthRes.status, 200);

      // Wait briefly for 'finish' listener to complete
      await new Promise((r) => setTimeout(r, 25));

      const events = memory.getAll();
      // 1 nested 'orders.listed' + 1 'http.get' (/orders) + 1 'http.get' (/forbidden); /health ignored
      assert.equal(events.length, 3);
      assert.equal(events[0]?.action, 'orders.listed');
      assert.equal(events[0]?.correlationId, 'corr-999');
      assert.equal(events[2]?.outcome, 'denied');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('exports events to JSON and CSV with proper escaping', async () => {
    const memory = new MemoryTransport();
    const logger = new AuditLogger({ transports: [memory] });

    await logger.logCompliance(
      'data.exported',
      { standards: ['GDPR', 'SOC2'] },
      {
        actor: { id: 'usr, "admin"', type: 'user' },
        target: { type: 'report', id: 'rep_1' },
      },
    );

    const events = memory.getAll();
    const json = exportToJson(events);
    const parsed = JSON.parse(json) as unknown[];
    assert.equal(parsed.length, 1);

    const csv = exportToCsv(events);
    const lines = csv.split('\n');
    assert.equal(lines.length, 2);
    assert.match(lines[1] ?? '', /"usr, ""admin"""/);
    assert.match(lines[1] ?? '', /GDPR;SOC2/);
  });
});

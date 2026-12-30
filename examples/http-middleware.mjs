import http from 'node:http';
import {
  AuditLogger,
  ConsoleTransport,
  MemoryTransport,
  createHttpAuditMiddleware,
} from '../dist/index.js';

const memory = new MemoryTransport();
const logger = new AuditLogger({
  transports: [new ConsoleTransport({ format: 'pretty' }), memory],
});

const auditMiddleware = createHttpAuditMiddleware({
  logger,
  compliance: { standards: ['SOC2', 'ISO27001'] },
  ignore: (req) => req.url === '/health',
});

const server = http.createServer((req, res) => {
  auditMiddleware(req, res, async () => {
    // Nested audit logs automatically inherit correlationId & actor from AsyncLocalStorage
    await logger.logUserActivity('profile.viewed', {
      target: { type: 'user_profile', id: 'usr_42' },
    });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const response = await fetch(`http://127.0.0.1:${port}/profile`, {
  headers: { 'x-request-id': 'demo-trace-001' },
});
console.log('HTTP status:', response.status);

await new Promise((resolve) => setTimeout(resolve, 25));
console.log('Captured events:', memory.getAll().length);

server.close();
await logger.close();

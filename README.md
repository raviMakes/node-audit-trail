# node-audit-trail

[![CI](https://github.com/raviMakes/node-audit-trail/actions/workflows/ci.yml/badge.svg)](https://github.com/raviMakes/node-audit-trail/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

A zero-dependency TypeScript/Node.js audit logging library for tracking **user activities**, **system changes**, and **compliance events** with tamper-evident SHA-256 hash chaining, automatic state diffing, PII redaction, and `AsyncLocalStorage` context propagation.

---

## Features

- **Structured Audit Events** — First-class support for `user_activity`, `system_change`, and `compliance` events (`SOC2`, `GDPR`, `HIPAA`, `ISO27001`, `PCI_DSS`).
- **Tamper-Evident Hash Chaining** — Cryptographic SHA-256 chain (`previousHash` + `hash` + `sequence`) with `verifyAuditChain()` to detect payload tampering, deletions, or reordering.
- **Automatic State Diffing** — Computes dot-notation field-level `before` / `after` diffs for system changes.
- **Configurable PII & Secret Redaction** — Deep-redacts sensitive keys (`password`, `token`, `apiKey`, `ssn`, `creditCard`, etc.) and custom regex patterns using `mask`, `remove`, or `hash` strategies.
- **Async Context Propagation** — Uses Node's `AsyncLocalStorage` (`runWithAuditContext`) so correlation IDs and actor metadata flow automatically across async boundaries.
- **Pluggable Transports** — Built-in `ConsoleTransport`, `MemoryTransport` (queryable), `FileTransport` (append-only NDJSON + queryable), and `BatchTransport` (async buffering & graceful flush).
- **HTTP Middleware & Compliance Exports** — Framework-agnostic `createHttpAuditMiddleware` (Express/Connect/Node `http` compatible) plus `exportToJson` and `exportToCsv`.
- **Zero Runtime Dependencies** — Built strictly on Node.js standard library modules (`node:crypto`, `node:async_hooks`, `node:fs`).

---

## Installation

```bash
npm install node-audit-trail
```

---

## Quick Start

```ts
import {
  AuditLogger,
  ConsoleTransport,
  FileTransport,
  verifyAuditChain,
} from 'node-audit-trail';

const logger = new AuditLogger({
  transports: [
    new ConsoleTransport({ format: 'pretty' }),
    new FileTransport({ filePath: './logs/audit.ndjson' }),
  ],
  defaultCompliance: { standards: ['SOC2'] },
});

// 1. User activity (sensitive fields like `password` are redacted automatically)
await logger.logUserActivity('user.login', {
  actor: { id: 'usr_101', type: 'user', ip: '203.0.113.10' },
  metadata: { method: 'sso', password: 'secret-value' },
});

// 2. System change with automatic before/after field diffing
await logger.logSystemChange(
  'role.permissions_updated',
  { type: 'role', id: 'billing_admin' },
  {
    before: { canRefund: false, maxLimit: 500 },
    after: { canRefund: true, maxLimit: 2500 },
  },
  { actor: { id: 'adm_01', type: 'user' } },
);

// 3. Compliance event
await logger.logCompliance(
  'gdpr.subject_access_request',
  { standards: ['GDPR'], legalBasis: 'article_15', retentionDays: 365 },
  { actor: { id: 'dpo_01', type: 'user' }, target: { type: 'user', id: 'usr_101' } },
);

// Query persisted events and verify cryptographic integrity
const events = await logger.query();
const verification = verifyAuditChain(events);
console.log(verification); // { valid: true, total: 3, verified: 3, errors: [] }

await logger.close();
```

---

## Architecture Overview

```text
AuditEventInput
   │
   ├──▶ AsyncLocalStorage Context (actor, correlationId, compliance, metadata)
   ├──▶ Auto-Diff Engine (before / after ──▶ dot-notation FieldChange[])
   ├──▶ PII Redactor (mask / remove / hash sensitive keys & regex patterns)
   ├──▶ SHA-256 Integrity Chain (sequence + previousHash + canonical payload)
   │
   └──▶ Transports
          ├── ConsoleTransport (JSON / Pretty)
          ├── MemoryTransport  (In-memory + Query)
          ├── FileTransport    (Append-only NDJSON + Query)
          └── BatchTransport   (Buffered async flush / DB / Webhook)
```

---

## HTTP Middleware & Context Propagation

`createHttpAuditMiddleware` works with Express, Connect, or raw `node:http` servers. It sets a correlation ID (`x-request-id`), wraps the request in `runWithAuditContext`, and logs the completed HTTP request with outcome mapping (`2xx/3xx` -> `success`, `401/403` -> `denied`, `4xx/5xx` -> `failure`).

```ts
import express from 'express';
import { AuditLogger, MemoryTransport, createHttpAuditMiddleware } from 'node-audit-trail';

const app = express();
const logger = new AuditLogger({ transports: [new MemoryTransport()] });

app.use(
  createHttpAuditMiddleware({
    logger,
    compliance: { standards: ['SOC2', 'ISO27001'] },
    ignore: (req) => req.url === '/health',
  }),
);
```

---

## Examples

Build the project and run the included examples:

```bash
npm run build
node examples/basic-usage.mjs
node examples/tamper-evident-chain.mjs
node examples/http-middleware.mjs
```

---

## Development

```bash
npm run typecheck   # Type-check src/ and test/
npm run build       # Compile ESM + .d.ts declarations to dist/
npm test            # Run full test suite with Node.js built-in test runner
```

---

## License

MIT © [raviMakes](https://github.com/raviMakes)

# Changelog

All notable changes to this project will be documented in this file.

## [1.0.0] - 2026-12-30

### Added
- Core `AuditLogger` with typed `user_activity`, `system_change`, and `compliance` event helpers.
- Tamper-evident SHA-256 hash chaining (`computeEventHash`, `verifyAuditChain`).
- Automatic dot-notation object diffing (`diffObjects`).
- Configurable PII and secret redaction (`createRedactor`) with `mask`, `remove`, and `hash` modes.
- `AsyncLocalStorage` context propagation (`runWithAuditContext`, `getAuditContext`).
- Built-in transports: `ConsoleTransport`, `MemoryTransport`, `FileTransport`, and `BatchTransport`.
- Framework-agnostic `createHttpAuditMiddleware` and `exportToJson` / `exportToCsv` compliance exporters.

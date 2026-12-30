# Contributing to `node-audit-trail`

Thank you for your interest in contributing!

## Getting Started

1. Fork the repository and clone your branch.
2. Install dev dependencies:
   ```bash
   npm install
   ```
3. Run typechecking, build, and tests:
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```

## Guidelines

- Keep runtime dependencies at **zero** (use Node.js built-in modules).
- Add or update unit tests in `test/` for any new functionality or bug fixes.
- Ensure `npm run typecheck` and `npm test` pass before opening a pull request.

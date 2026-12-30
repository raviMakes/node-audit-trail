import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRedactor, diffObjects } from '../src/index.js';

describe('Redactor', () => {
  it('masks default sensitive fields deeply', () => {
    const redact = createRedactor();
    const input = {
      user: 'ravi',
      password: 'super-secret-password',
      nested: {
        apiKey: 'sk_live_12345',
        safe: 'ok',
      },
    };

    const output = redact(input);
    assert.equal(output.user, 'ravi');
    assert.equal(output.password, '[REDACTED]');
    assert.equal(output.nested.apiKey, '[REDACTED]');
    assert.equal(output.nested.safe, 'ok');
  });

  it('supports remove and hash modes plus custom regex patterns', () => {
    const redactRemove = createRedactor({ mode: 'remove', fields: ['customSecret'] });
    const removed = redactRemove({ customSecret: 'abc', keep: 'yes' });
    assert.equal('customSecret' in removed, false);
    assert.equal(removed.keep, 'yes');

    const redactHash = createRedactor({
      mode: 'hash',
      patterns: [/\b\d{3}-\d{2}-\d{4}\b/],
    });
    const hashed = redactHash({ note: 'SSN is 123-45-6789', token: 'tok_123' });
    assert.match(hashed.note, /^\[HASH:[a-f0-9]{12}\]$/);
    assert.match(hashed.token, /^\[HASH:[a-f0-9]{12}\]$/);
  });

  it('handles circular references safely', () => {
    const redact = createRedactor();
    const obj: Record<string, unknown> = { name: 'node' };
    obj.self = obj;
    const output = redact(obj);
    assert.equal(output.self, '[Circular]');
  });
});

describe('diffObjects', () => {
  it('computes dot-notation diffs for nested objects and ignores unchanged keys', () => {
    const before = {
      name: 'Acme',
      settings: { mfa: false, timeout: 30 },
      tags: ['a', 'b'],
    };
    const after = {
      name: 'Acme',
      settings: { mfa: true, timeout: 30 },
      tags: ['a', 'b', 'c'],
    };

    const diff = diffObjects(before, after);
    assert.deepEqual(diff, [
      { field: 'settings.mfa', before: false, after: true },
      { field: 'tags', before: ['a', 'b'], after: ['a', 'b', 'c'] },
    ]);
  });
});

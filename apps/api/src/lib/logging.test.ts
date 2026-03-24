import { describe, it, expect } from 'vitest';
import { sanitizeForLogging } from './logging.js';

describe('sanitizeForLogging', () => {
  it('redacts password field', () => {
    const result = sanitizeForLogging({ email: 'test@test.com', password: 'secret123' });
    expect(result.email).toBe('test@test.com');
    expect(result.password).toBe('[REDACTED]');
  });

  it('redacts token field', () => {
    const result = sanitizeForLogging({ token: 'abc-123' });
    expect(result.token).toBe('[REDACTED]');
  });

  it('redacts secret field', () => {
    const result = sanitizeForLogging({ secret: 'my-secret' });
    expect(result.secret).toBe('[REDACTED]');
  });

  it('redacts authorization field', () => {
    const result = sanitizeForLogging({ authorization: 'Bearer xyz' });
    expect(result.authorization).toBe('[REDACTED]');
  });

  it('redacts nested sensitive fields', () => {
    const result = sanitizeForLogging({
      user: { email: 'test@test.com', password: 'secret' },
    });
    expect((result.user as Record<string, unknown>).email).toBe('test@test.com');
    expect((result.user as Record<string, unknown>).password).toBe('[REDACTED]');
  });

  it('preserves non-sensitive fields', () => {
    const result = sanitizeForLogging({ name: 'John', age: 30 });
    expect(result.name).toBe('John');
    expect(result.age).toBe(30);
  });

  it('handles empty objects', () => {
    const result = sanitizeForLogging({});
    expect(result).toEqual({});
  });
});

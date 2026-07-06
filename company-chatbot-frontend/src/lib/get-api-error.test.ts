import { describe, expect, it } from 'vitest';
import { getApiErrorMessage } from './get-api-error';

describe('getApiErrorMessage', () => {
  it('extracts the server-provided error message', () => {
    const error = { data: { error: 'Invalid credentials' } };
    expect(getApiErrorMessage(error, 'fallback')).toBe('Invalid credentials');
  });

  it('falls back when the error has no data.error field', () => {
    expect(getApiErrorMessage({ status: 500 }, 'fallback')).toBe('fallback');
  });

  it('falls back for non-object errors (e.g. network failures)', () => {
    expect(getApiErrorMessage(new Error('boom'), 'fallback')).toBe('fallback');
    expect(getApiErrorMessage(null, 'fallback')).toBe('fallback');
    expect(getApiErrorMessage(undefined, 'fallback')).toBe('fallback');
  });

  it('falls back when data.error is empty', () => {
    expect(getApiErrorMessage({ data: { error: '' } }, 'fallback')).toBe('fallback');
  });
});
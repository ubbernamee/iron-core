import { describe, expect, it } from 'vitest';
import {
  clampOnBlur,
  formatDraftNumber,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../utils/numericInput';

describe('numericInput helpers', () => {
  it('allows erasing field completely to empty string', () => {
    expect(sanitizeNumericDraft('', false)).toBe('');
    expect(sanitizeNumericDraft('', true)).toBe('');
    expect(parseNumericDraft('')).toBeNull();
  });

  it('accepts valid integer and decimal entry including intermediate dots', () => {
    expect(sanitizeNumericDraft('180', false)).toBe('180');
    expect(sanitizeNumericDraft('82.', true)).toBe('82.');
    expect(sanitizeNumericDraft('0.', true)).toBe('0.');
    expect(parseNumericDraft('180')).toBe(180);
    expect(parseNumericDraft('82.')).toBe(82);
  });

  it('normalizes Russian comma decimals to dots and ignores duplicate separators', () => {
    expect(sanitizeNumericDraft('82,5', true)).toBe('82.5');
    expect(sanitizeNumericDraft('82,5.3', true)).toBe('82.53');
    expect(parseNumericDraft('82,5')).toBe(82.5);
    expect(sanitizeNumericDraft('79,5', true)).toBe('79.5');
  });

  it('strips letters and invalid symbols without producing NaN', () => {
    expect(sanitizeNumericDraft('18a0bc!', false)).toBe('180');
    expect(sanitizeNumericDraft('abc', true)).toBe('');
    expect(sanitizeNumericDraft('.', true)).toBe('.');
    expect(parseNumericDraft('.')).toBeNull();
    expect(parseNumericDraft('abc')).toBeNull();
  });

  it('strips decimal separator for integer-only fields', () => {
    expect(sanitizeNumericDraft('182.5', false)).toBe('1825');
    expect(sanitizeNumericDraft('182,5', false)).toBe('1825');
  });

  it('clamps strictly on blur and falls back safely when empty', () => {
    expect(clampOnBlur('230', { min: 130, max: 230, fallback: 178, integer: true })).toBe(230);
    expect(clampOnBlur('99', { min: 130, max: 230, fallback: 178, integer: true })).toBe(130);
    expect(clampOnBlur('300', { min: 130, max: 230, fallback: 178, integer: true })).toBe(230);
    expect(clampOnBlur('', { min: 130, max: 230, fallback: 178, integer: true })).toBe(178);
    expect(clampOnBlur('79,5', { min: 35, max: 200, fallback: 78 })).toBe(79.5);
    expect(clampOnBlur('182.4', { min: 130, max: 230, fallback: 178, integer: true })).toBe(182);
    expect(clampOnBlur('abc', { min: 35, max: 200, fallback: 78 })).toBe(78);
  });

  it('formats numbers safely without NaN', () => {
    expect(formatDraftNumber(182)).toBe('182');
    expect(formatDraftNumber(79.5)).toBe('79.5');
    expect(formatDraftNumber(null)).toBe('');
    expect(formatDraftNumber(undefined)).toBe('');
    expect(formatDraftNumber(Number.NaN)).toBe('');
  });
});

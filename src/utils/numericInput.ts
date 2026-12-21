export interface ClampDraftOptions {
  min?: number;
  max?: number;
  fallback: number;
  integer?: boolean;
}

/**
 * Sanitizes a raw text input string for numeric entry without clamping or
 * replacing empty strings. Normalizes Russian decimal comma (`,`) to dot (`.`).
 */
export function sanitizeNumericDraft(raw: string, allowDecimal = true): string {
  if (!raw) return '';
  if (!allowDecimal) {
    return raw.replace(/\D+/g, '');
  }
  const normalized = raw.replace(/,/g, '.');
  let result = '';
  let hasDot = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && !hasDot) {
      hasDot = true;
      result += '.';
    }
  }
  return result;
}

/**
 * Parses a draft numeric string to a finite number, or returns `null` when
 * the field is temporarily empty or contains only a decimal separator.
 */
export function parseNumericDraft(raw: string): number | null {
  const cleaned = sanitizeNumericDraft(raw, true).trim();
  if (!cleaned || cleaned === '.') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses a draft string, applies optional integer rounding, clamps to [min, max],
 * and falls back safely when the input is empty or invalid. Call strictly on blur
 * or submit — never inside `onChange`.
 */
export function clampOnBlur(raw: string, opts: ClampDraftOptions): number {
  const parsed = parseNumericDraft(raw);
  const rawVal = parsed === null ? opts.fallback : parsed;
  let next = Number.isFinite(rawVal) ? rawVal : opts.fallback;
  if (opts.integer) {
    next = Math.round(next);
  }
  if (typeof opts.min === 'number' && Number.isFinite(opts.min)) {
    next = Math.max(opts.min, next);
  }
  if (typeof opts.max === 'number' && Number.isFinite(opts.max)) {
    next = Math.min(opts.max, next);
  }
  return Number.isFinite(next) ? next : opts.fallback;
}

/**
 * Formats a numeric value for an input draft, returning `""` for null/NaN.
 */
export function formatDraftNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return String(value);
}

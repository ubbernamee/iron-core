import React, { useEffect, useRef, useState } from 'react';
import {
  clampOnBlur,
  formatDraftNumber,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../utils/numericInput';

export interface DraftNumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'onBlur' | 'inputMode'
  > {
  value: number | null | undefined;
  onCommit: (value: number) => void;
  onEmptyBlur?: () => void;
  onLiveChange?: (parsed: number | null, raw: string) => void;
  min?: number;
  max?: number;
  fallback?: number;
  allowDecimal?: boolean;
  integer?: boolean;
  blurOnEnter?: boolean;
}

/**
 * Controlled numeric text input that preserves free backspacing to `""`,
 * normalizes Russian comma decimals (`,`) to `.`, hides native browser spinners,
 * and validates/clamps strictly on blur (or Enter).
 */
export const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
  value,
  onCommit,
  onEmptyBlur,
  onLiveChange,
  min,
  max,
  fallback,
  allowDecimal = true,
  integer = false,
  blurOnEnter = true,
  className = '',
  onFocus,
  onKeyDown,
  ...rest
}) => {
  const [draft, setDraft] = useState<string>(() => formatDraftNumber(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(formatDraftNumber(value));
    }
  }, [value]);

  const commitDraft = (raw: string) => {
    if (!raw.trim() && onEmptyBlur) {
      setDraft('');
      onEmptyBlur();
      return;
    }
    const safeFallback =
      fallback !== undefined
        ? fallback
        : value !== null && value !== undefined && Number.isFinite(value)
          ? value
          : min ?? 0;
    const clamped = clampOnBlur(raw, {
      min,
      max,
      fallback: safeFallback,
      integer,
    });
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      onFocus={(e) => {
        isFocusedRef.current = true;
        setDraft(formatDraftNumber(value));
        onFocus?.(e);
      }}
      onChange={(e) => {
        const sanitized = sanitizeNumericDraft(e.target.value, allowDecimal);
        setDraft(sanitized);
        onLiveChange?.(parseNumericDraft(sanitized), sanitized);
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        commitDraft(draft);
      }}
      onKeyDown={(e) => {
        if (blurOnEnter && e.key === 'Enter') {
          e.currentTarget.blur();
        }
        onKeyDown?.(e);
      }}
      className={`tabular-nums ${className}`}
    />
  );
};

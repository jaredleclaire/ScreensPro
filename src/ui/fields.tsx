import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

interface NumberInputProps {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  integer?: boolean;
  /** Decimal places shown; the stored value keeps full precision until edited. */
  decimals?: number;
  ariaLabel?: string;
  className?: string;
}

const show = (v: number, decimals?: number) =>
  decimals === undefined ? String(v) : String(Number(v.toFixed(decimals)));

/** Numeric input that commits on blur or Enter, and reverts invalid entries. */
export function NumberInput({ value, onCommit, min, integer, decimals, ariaLabel, className }: NumberInputProps) {
  const [draft, setDraft] = useState(show(value, decimals));
  useEffect(() => setDraft(show(value, decimals)), [value, decimals]);
  const canceled = useRef(false);

  const commit = () => {
    if (canceled.current) {
      canceled.current = false;
      return setDraft(show(value, decimals));
    }
    let n = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(n)) return setDraft(show(value, decimals));
    if (integer) n = Math.round(n);
    if (min !== undefined && n < min) n = min;
    if (n !== value && draft !== show(value, decimals)) onCommit(n);
    setDraft(show(n, decimals));
  };

  return (
    <input
      className={className}
      aria-label={ariaLabel}
      inputMode={integer ? 'numeric' : 'decimal'}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          canceled.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

interface TextInputProps {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  placeholder?: string;
}

/** Text input that commits on blur or Enter, so each edit is one undo step. */
export function TextInput({ value, onCommit, ariaLabel, className, placeholder }: TextInputProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const canceled = useRef(false);
  const commit = () => {
    if (canceled.current) {
      canceled.current = false;
      return setDraft(value);
    }
    if (draft !== value) onCommit(draft);
  };
  return (
    <input
      className={className}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          canceled.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

interface TextAreaProps {
  value: string;
  onCommit: (value: string) => void;
  rows?: number;
  ariaLabel?: string;
}

/** Multi-line text that commits on blur, so each edit is one undo step. */
export function TextArea({ value, onCommit, rows = 4, ariaLabel }: TextAreaProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <textarea aria-label={ariaLabel} rows={rows} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== value && onCommit(draft)} />;
}

/**
 * Color well that commits once when the picker closes, so a drag is one undo step.
 * `onDraft`, when given, hears every color picked along the way, for a live preview.
 */
export function ColorInput({ value, onCommit, onDraft, ariaLabel }: { value: string; onCommit: (color: string) => void; onDraft?: (color: string) => void; ariaLabel: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      type="color"
      className="color-well"
      aria-label={ariaLabel}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onDraft?.(e.target.value);
      }}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  );
}

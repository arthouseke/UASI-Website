import { forwardRef, useId } from 'react';
import { control, font, radius, token } from '@/lib/tokens';

interface CommonFieldProps {
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  disabled?: boolean;
}

export const fieldBase: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontFamily: font.body, fontSize: 14,
  color: token.text, background: control.fieldBg, border: `1px solid ${control.fieldBorder}`,
  borderRadius: radius.md, padding: '13px 14px', outline: 'none', transition: 'border 0.15s ease, background 0.15s ease',
};

export const fieldFocus: React.CSSProperties = {
  borderColor: control.fieldBorderFocus,
};

export function FieldShell({ label, required, hint, error, children, htmlFor }: CommonFieldProps & { children: React.ReactNode; htmlFor?: string }) {
  return (
    <div style={{ width: '100%' }}>
      {label && (
        <label htmlFor={htmlFor} style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 600, fontFamily: font.body }}>
          {label} {required && <span aria-hidden style={{ color: token.text }}>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <div style={{ marginTop: 6, fontSize: 12, color: control.danger, fontFamily: font.body }}>{error}</div>
      ) : hint ? (
        <div style={{ marginTop: 6, fontSize: 11, color: control.helper, fontFamily: font.body }}>{hint}</div>
      ) : null}
    </div>
  );
}

export interface TextFieldProps extends CommonFieldProps {
  id?: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** Optional adornment rendered inside the field at the right (e.g. eye toggle). */
  rightSlot?: React.ReactNode;
  inputMode?: 'text' | 'email' | 'numeric' | 'tel' | 'search';
  autoComplete?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { id, label, required, hint, error, disabled, type = 'text', value, onChange, placeholder, autoFocus, rightSlot, inputMode, autoComplete }, ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <FieldShell label={label} required={required} hint={hint} error={error} htmlFor={inputId}>
      <div style={{ position: 'relative' }}>
        <input
          id={inputId} ref={ref} type={type} inputMode={inputMode} autoComplete={autoComplete} value={value} autoFocus={autoFocus} disabled={disabled} required={required}
          onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label || undefined}
          style={{ ...fieldBase, paddingRight: rightSlot ? 44 : 14 }} onFocus={(e) => (e.currentTarget.style.borderColor = control.fieldBorderFocus)} onBlur={(e) => (e.currentTarget.style.borderColor = control.fieldBorder)}
        />
        {rightSlot && <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center' }}>{rightSlot}</span>}
      </div>
    </FieldShell>
  );
});

export interface TextareaProps extends CommonFieldProps {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}

export function Textarea({ id, label, required, hint, error, disabled, value, onChange, placeholder, rows = 4 }: TextareaProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <FieldShell label={label} required={required} hint={hint} error={error} htmlFor={inputId}>
      <textarea
        id={inputId} value={value} rows={rows} disabled={disabled} required={required} placeholder={placeholder} aria-label={label || undefined}
        onChange={(e) => onChange(e.target.value)} style={{ ...fieldBase, resize: 'vertical', lineHeight: 1.6 }}
        onFocus={(e) => (e.currentTarget.style.borderColor = control.fieldBorderFocus)} onBlur={(e) => (e.currentTarget.style.borderColor = control.fieldBorder)}
      />
    </FieldShell>
  );
}
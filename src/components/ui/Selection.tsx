import { useId } from 'react';
import { control, font, radius, token } from '@/lib/tokens';

const hitArea: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontFamily: font.body, fontSize: 13, color: token.text };

const boxBase: React.CSSProperties = { width: 18, height: 18, borderRadius: radius.md, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, boxSizing: 'border-box' };

/** Checkbox — real input, custom Riso box, Blue focus. */
export function Checkbox({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} data-ah-choice style={{ ...hitArea, opacity: disabled ? 0.5 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }} aria-checked={checked} />
      <span data-ah-box style={{ ...boxBase, background: checked ? token.accent : control.fieldBg, borderColor: checked ? token.accent : control.fieldBorder, outline: 'none' }}>
        {checked && (
          <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden style={{ display: 'block' }}><path d="M2 6.5 4.5 9 10 3.5" fill="none" stroke={token.bg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        )}
      </span>
      <span style={{ color: token.text }}>{label}</span>
    </label>
  );
}

/** Radio — real radio, Riso dot. */
export function Radio({ checked, onChange, label, value, name, disabled }: { checked: boolean; onChange: () => void; label: React.ReactNode; value?: string; name?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} data-ah-choice style={{ ...hitArea, opacity: disabled ? 0.5 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}>
      <input id={id} type="radio" name={name} value={value} checked={checked} onChange={onChange} style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }} />
      <span data-ah-box style={{ ...boxBase, borderRadius: '50%', background: control.fieldBg, borderColor: checked ? token.accent : control.fieldBorder, outline: 'none' }}>
        {checked && <span style={{ width: 8, height: 8, borderRadius: '50%', background: token.accent }} />}
      </span>
      <span style={{ color: token.text }}>{label}</span>
    </label>
  );
}

/** Switch — proper role="switch" toggle. */
export function Switch({ on, onChange, label, ariaLabel, disabled }: { on: boolean; onChange: (v: boolean) => void; label?: string; ariaLabel?: string; disabled?: boolean }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      {label && <span style={{ fontSize: 11, color: token.muted, fontFamily: font.body }}>{label}</span>}
      <button
        type="button" role="switch" aria-checked={on} aria-label={ariaLabel || label} disabled={disabled}
        onClick={() => onChange(!on)}
        style={{ display: 'inline-flex', alignItems: 'center', width: 40, height: 24, borderRadius: radius.pill, border: 'none', cursor: disabled ? 'not-allowed' : 'pointer', background: on ? control.on : control.track, padding: 0, transition: 'background 0.15s ease', position: 'relative' }}
      >
        <span style={{ position: 'absolute', top: 3, left: on ? 19 : 3, width: 18, height: 18, borderRadius: '50%', background: token.text, transition: 'left 0.15s ease' }} />
      </button>
    </div>
  );
}
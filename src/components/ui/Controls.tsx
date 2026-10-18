import { control, font, radius, token } from '@/lib/tokens';
import { FieldShell, fieldBase } from './Field';

/** Select — native select restyled to the baseline. */
export function Select<T extends string>({ label, value, onChange, options, hint, disabled }: { label?: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: string; disabled?: boolean }) {
  return (
    <FieldShell label={label} hint={hint} htmlFor={undefined}>
      <div style={{ position: 'relative' }}>
        <select
          value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}
          style={{ ...fieldBase, paddingRight: 34, appearance: 'none', cursor: 'pointer' }}
          onFocus={(e) => (e.currentTarget.style.borderColor = control.fieldBorderFocus)} onBlur={(e) => (e.currentTarget.style.borderColor = control.fieldBorder)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} style={{ background: token.surface, color: token.text }}>{o.label}</option>
          ))}
        </select>
        <svg width="14" height="14" viewBox="0 0 24 24" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden><path d="M7 10l5 5 5-5" fill="none" stroke={token.muted} strokeWidth="2" strokeLinecap="round" /></svg>
      </div>
    </FieldShell>
  );
}

/** Slider — range control. */
export function Slider({ label, value, min, max, step, onChange, display }: { label?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display?: string }) {
  const pct = max !== min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div>
      {label && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}><span style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', fontWeight: 600, fontFamily: font.body }}>{label}</span>{display && <span style={{ fontFamily: font.mono, fontSize: 12, color: token.text }}>{display}</span>}</div>}
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', height: 3, cursor: 'pointer', background: `linear-gradient(to right, ${control.on} ${pct}%, ${control.track} ${pct}%)`, accentColor: control.on, borderRadius: radius.pill }}
      />
    </div>
  );
}

/** Progress — determinate bar (Riso fill on Smoke track). */
export function Progress({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div style={{ width: '100%', height: 4, background: control.track, borderRadius: radius.pill, overflow: 'hidden' }}>
      <div style={{ width: '100%', height: '100%', background: color || control.on, transform: `scaleX(${pct / 100})`, transformOrigin: 'left', transition: 'transform 0.3s ease' }} />
    </div>
  );
}
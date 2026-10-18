import { font, token } from '@/lib/tokens';

/** Mono number-stat — the only format a figure takes on operational surfaces. */
export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div>
      <div style={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, fontWeight: 600, marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: font.mono, fontSize: 22, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {hint ? <div style={{ fontSize: 10, color: token.muted, marginTop: 4 }}>{hint}</div> : null}
    </div>
  );
}

export default Stat;

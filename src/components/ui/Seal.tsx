import { alpha, font, token } from '@/lib/tokens';

/** Standards seal — DESIGN.md §10. Marks content that met the standard. */
export function Seal() {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 20, height: 20, borderRadius: '50%',
      border: `1px dashed ${alpha(token.text, 0.55)}`,
      color: token.text, fontFamily: font.mono, fontSize: 8, fontWeight: 600,
      transform: 'rotate(-8deg)', marginLeft: 8, flexShrink: 0,
    }} title="Met the standard">
      OK
    </span>
  );
}

export default Seal;

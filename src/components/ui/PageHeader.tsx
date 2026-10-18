import { font, token } from '@/lib/tokens';

/**
 * Page header — mono eyebrow + Syne title + optional sub + right actions.
 * The single editorial opener for operational surfaces (Studio / Admin).
 */
export function PageHeader({ eyebrow, title, sub, actions }: { eyebrow?: string; title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
      <div>
        {eyebrow ? <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: token.accent, fontWeight: 600, marginBottom: 8 }}>{eyebrow}</div> : null}
        <h1 style={{ margin: 0, fontFamily: font.display, fontSize: 28, fontWeight: 800, color: token.text, letterSpacing: '-0.02em' }}>{title}</h1>
        {sub ? <p style={{ margin: '6px 0 0', fontSize: 13, color: token.muted, maxWidth: 560 }}>{sub}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export default PageHeader;

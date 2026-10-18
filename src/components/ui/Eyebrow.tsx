import { font, token } from '@/lib/tokens';

/** Small mono label — status/category voice above a title or value. */
export function Eyebrow({ children, color = token.muted }: { children: React.ReactNode; color?: string }) {
  return (
    <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color }}>
      {children}
    </span>
  );
}

export default Eyebrow;

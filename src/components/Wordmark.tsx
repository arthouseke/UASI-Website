import Link from 'next/link';
import { font, token } from '@/lib/tokens';

type Props = {
  size?: number;
  color?: string;
  href?: string;
  style?: React.CSSProperties;
};

/** ARTHOUSE wordmark — Syne 800, uppercase, tight tracking (DESIGN.md §10). */
export default function Wordmark({ size = 20, color = token.text, href = '/dashboard', style }: Props) {
  return (
    <Link href={href} aria-label="Arthouse home" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 24, ...style }}>
      <span style={{ fontFamily: font.display, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: '-0.01em', textTransform: 'uppercase', color }}>
        ARTHOUSE
      </span>
    </Link>
  );
}

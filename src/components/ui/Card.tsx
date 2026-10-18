import { radius, token } from '@/lib/tokens';

/**
 * Flat hairline panel — the shared raised surface (DESIGN.md §9 Cards).
 * No AF brackets, no blur-to-sharp reveal, soft `md` corners.
 */
export function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: token.surface, border: `1px solid ${token.hairline}`, borderRadius: radius.md, padding: 20, ...style }}>
      {children}
    </div>
  );
}

export default Card;

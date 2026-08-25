import Link from 'next/link';

type Props = {
  size?: number;
  color?: string;
  href?: string;
  style?: React.CSSProperties;
};

export default function Wordmark({ size = 20, color = '#EDE6D6', href = '/dashboard', style }: Props) {
  return (
    <Link href={href} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'baseline', ...style }}>
      <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: '-0.01em', textTransform: 'uppercase', color }}>
        ARTHOUSE
      </span>
    </Link>
  );
}
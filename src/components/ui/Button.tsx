import { forwardRef } from 'react';
import Link from 'next/link';
import { alpha, control, font, radius, token } from '@/lib/tokens';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, React.CSSProperties> = {
  primary: { background: token.accent, color: token.bg, border: `1px solid ${token.accent}` },
  secondary: { background: 'transparent', color: token.text, border: `1px solid ${control.fieldBorder}` },
  ghost: { background: 'transparent', color: token.muted, border: '1px solid transparent' },
  danger: { background: 'transparent', color: control.danger, border: `1px solid ${control.dangerBorder}` },
};

const SIZES: Record<Size, React.CSSProperties> = {
  sm: { padding: '7px 14px', fontSize: 10, gap: 6 },
  md: { padding: '12px 22px', fontSize: 11, gap: 8 },
  lg: { padding: '15px 30px', fontSize: 12, gap: 9 },
};

export interface ButtonProps {
  variant?: Variant;
  size?: Size;
  href?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
  children: React.ReactNode;
  title?: string;
  style?: React.CSSProperties;
}

/** Shared button — primary (Riso), secondary (smoke→blue), ghost, danger. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', href, onClick, type = 'button', disabled, loading, full, children, title, style },
  ref
) {
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    fontFamily: font.body, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase',
    textDecoration: 'none', borderRadius: radius.md, cursor: disabled || loading ? 'not-allowed' : 'pointer',
    boxSizing: 'border-box', transition: 'all 0.2s ease', width: full ? '100%' : 'auto', opacity: disabled ? 0.5 : 1,
    ...SIZES[size], ...VARIANTS[variant], ...style,
  };
  const spinner = <span style={{ width: 12, height: 12, borderRadius: '50%', border: `2px solid ${alpha(token.text, 0.3)}`, borderTopColor: variant === 'primary' ? token.bg : token.text, animation: 'ah-spin 0.7s linear infinite', display: 'inline-block', flexShrink: 0 }} />;
  const inner = <>{loading ? spinner : children}</>;
  if (href) {
    return <Link href={href} onClick={onClick} title={title} style={base}>{inner}</Link>;
  }
  return (
    <button ref={ref} type={type} onClick={onClick} disabled={disabled || loading} title={title} style={base} aria-busy={loading || undefined}>
      {inner}
    </button>
  );
});

/** Shared focus-ring helper for custom controls (checkbox/radio/switch). */
export function focusRing(on: boolean | undefined): React.CSSProperties {
  return { outline: on ? `2px solid ${token.apparatus}` : 'none', outlineOffset: 2 };
}

/** Faint fill used by custom on-state controls (chip, radio-check). */
export const onFill = alpha(token.accent, 0.05);
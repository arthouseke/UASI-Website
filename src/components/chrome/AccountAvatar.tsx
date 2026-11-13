import { alpha, font, palette, token } from '@/lib/tokens';

/**
 * The account portrait in the Admin and Studio rails.
 *
 * Both workbenches pin the account to the bottom of the sidebar, and a person
 * who has uploaded a portrait should see it there rather than an initial — the
 * rail is the one place the product says "this is who is signed in". The initial
 * stays as the honest fallback: most accounts never upload one, so it is the
 * ordinary case, not an error state.
 *
 * `alt=""` on purpose: the address sits next to it as text, so the image is
 * decoration and must not be announced twice.
 */
export default function AccountAvatar({
  src,
  email,
  size = 26,
}: {
  src?: string | null;
  email?: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden
      style={{
        width: size, height: size, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
        background: alpha(palette.protest, 0.18),
        border: `1px solid ${alpha(token.text, 0.12)}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <span style={{ fontFamily: font.mono, fontSize: Math.round(size * 0.42), fontWeight: 700, color: token.text, lineHeight: 1 }}>
          {(email || '?').charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

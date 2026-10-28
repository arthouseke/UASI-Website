import { alpha, font, token } from "@/lib/tokens";

/**
 * The recurring red-bar section header. Used by the dashboard and the Studio
 * surfaces as the consistent editorial section opener: a Riso rule, the
 * uppercase label in the accent voice, and a Smoke hairline that fades out.
 * Keeping it in one place so the two surfaces can't drift.
 *
 * `hint` is an optional plain-language note (mono, secondary) for rows that owe
 * the member an explanation — e.g. how a recommendation row was chosen.
 */
export default function SectionHeader({ label, hint }: { label: string; hint?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 28, flexWrap: "wrap" }}>
      <div style={{ width: 4, height: 28, background: token.accent, flexShrink: 0 }} />
      <span
        style={{
          fontSize: 13,
          letterSpacing: "0.18em",
          color: token.accent,
          textTransform: "uppercase",
          fontWeight: 700,
          fontFamily: font.body,
        }}
      >
        {label}
      </span>
      {hint && (
        <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: "0.02em", color: token.muted }}>
          {hint}
        </span>
      )}
      <div
        style={{ flex: 1, minWidth: 40, height: 1, background: `linear-gradient(to right, ${alpha("#9BA0AC", 0.3)}, transparent)` }}
      />
    </div>
  );
}
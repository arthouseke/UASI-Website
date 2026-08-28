import { alpha, font, token } from "@/lib/tokens";

/**
 * The recurring red-bar section header. Used by the dashboard and the Studio
 * surfaces as the consistent editorial section opener: a Riso rule, the
 * uppercase label in the accent voice, and a Smoke hairline that fades out.
 * Keeping it in one place so the two surfaces can't drift.
 */
export default function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 28 }}>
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
      <div
        style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha("#9BA0AC", 0.3)}, transparent)` }}
      />
    </div>
  );
}
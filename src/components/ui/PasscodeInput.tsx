'use client';

import { useRef, useState } from 'react';
import { token as t, font as f, palette as p, alpha as a } from '@/lib/tokens';

// Segmented passcode input — the shadcn input-otp look, built on-brand (no
// dependency): a row of cells with a hidden real input underneath, so keyboards,
// `inputMode`, paste, and autofocus all work natively. Filled cells render a
// mask dot (●) — actual digits stay in the hidden input only. Digits fill
// left-to-right, Backspace removes the last, and onComplete fires once full.
interface PasscodeInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  ariaLabel?: string;
  disabled?: boolean;
  /** Red error state — cells/digits flush Riso, then the parent resets. */
  invalid?: boolean;
  onComplete?: (value: string) => void;
}

export default function PasscodeInput({
  value,
  onChange,
  length = 6,
  ariaLabel = 'Passcode',
  disabled = false,
  invalid = false,
  onComplete,
}: PasscodeInputProps) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const digits = value.slice(0, length).padEnd(length, ' ');
  const fill = Math.min(value.length, length);
  const activeIndex = focused ? (fill < length ? fill : length - 1) : -1;

  const handleChange = (v: string) => {
    const clean = v.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      role="group"
      aria-label={ariaLabel}
      style={{ display: 'flex', gap: 8, position: 'relative', cursor: 'text' }}
    >
      <style>{`@keyframes passcodeShake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }`}</style>
      {Array.from({ length }).map((_, i) => (
        <div
          key={i}
          aria-hidden="true"
          style={{
            width: 42, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: t.bg,
            border: `1px solid ${invalid ? t.accent : i === activeIndex ? t.apparatus : a(p.newsprint, 0.18)}`,
            borderRadius: 6, fontFamily: f.mono, fontSize: 24, color: invalid ? t.accent : t.text, boxSizing: 'border-box',
            position: 'relative',
            boxShadow: invalid ? `0 0 0 1px ${t.accent}` : i === activeIndex ? `0 0 0 1px ${t.apparatus}` : 'none',
            animation: invalid ? 'passcodeShake 0.32s ease' : undefined,
          }}
        >
          {digits[i] !== ' ' ? '●' : null}
          {i === activeIndex && <span style={{ position: 'absolute', width: 2, height: 22, background: invalid ? t.accent : t.apparatus }} />}
        </div>
      ))}
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="\d*"
        autoComplete="one-time-code"
        autoFocus
        disabled={disabled}
        value={value.slice(0, length)}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={ariaLabel}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 'none', background: 'transparent', cursor: 'text' }}
      />
    </div>
  );
}
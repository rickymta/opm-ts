import type { ReactElement } from 'react';
import type { FloatGlyph, Flavour } from '../plan';

/** Glyph nhỏ cho số nổi (không dựa vào màu: mỗi loại một hình). */
export function FloatGlyphIcon({ glyph }: { glyph: FloatGlyph }): ReactElement {
  const d =
    glyph === 'wedge'
      ? 'M1.5 3.5h9L6 11z'
      : glyph === 'plus'
        ? 'M5 1h2v4h4v2H7v4H5V7H1V5h4z'
        : glyph === 'shield'
          ? 'M6 1l4.5 1.8v3.4c0 2.7-1.9 4.4-4.5 5.3C3.4 10.6 1.5 8.9 1.5 6.2V2.8z'
          : 'M6 .8C6 .8 2 5.6 2 7.8a4 4 0 008 0C10 5.6 6 .8 6 .8z';
  return (
    <svg className="vfx-glyph" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

/** Thân đầu đạn theo flavour; trục +x = hướng bay. */
export function HeadGlyph({ flavour }: { flavour: Flavour }): ReactElement {
  switch (flavour) {
    case 'spin':
      return (
        <svg className="vfx-spin" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="16" cy="16" r="13" fill="var(--c2)" opacity=".18" />
          <path d="M7 7L25 25M25 7L7 25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'drill':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M31 16L5 5v22z" fill="currentColor" opacity=".9" />
          <path className="vfx-drill-ln" d="M9 8l4 16M15 10l4 12M21 12l3 8" stroke="var(--bg-0)" strokeWidth="2" strokeDasharray="4 3" />
        </svg>
      );
    case 'wave':
    case 'sweep':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M4 2Q31 16 4 30Q15 16 4 2Z" fill="currentColor" opacity=".85" />
        </svg>
      );
    case 'spore':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          {[[8, 16, 3], [16, 9, 2.4], [16, 23, 2.4], [24, 14, 2], [24, 19, 2.2]].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="currentColor" />
          ))}
        </svg>
      );
    case 'pulse':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M2 14l5 2-3 3M30 18l-5-2 3-3" fill="none" stroke="var(--text)" strokeWidth="1.6" />
        </svg>
      );
    case 'heal':
    case 'shield':
    case 'mist':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="currentColor" />
          <circle cx="16" cy="16" r="12" fill="currentColor" opacity=".25" />
        </svg>
      );
    default: // strike, beam, slam
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M1 16L22 13L31 16L22 19Z" fill="currentColor" />
          <path d="M1 16L22 15L31 16L22 17Z" fill="var(--text)" />
        </svg>
      );
  }
}

export function HexOutline({ className }: { className?: string }): ReactElement {
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon
        points="50,3 94,26 94,74 50,97 6,74 6,26"
        fill="currentColor"
        fillOpacity=".14"
        stroke="currentColor"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

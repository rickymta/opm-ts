import type { CSSProperties } from 'react';
import type { Box } from '../measure';

export const px = (n: number): string => `${Math.round(n * 10) / 10}px`;

/** Gán CSS custom properties (số → chuỗi) với kiểu CSSProperties. */
export function vars(o: Record<string, string | number>): CSSProperties {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) out[k] = typeof v === 'number' ? String(Math.round(v * 100) / 100) : v;
  return out as CSSProperties;
}

export function boxVars(b: Box, extra?: Record<string, string | number>): CSSProperties {
  return vars({ '--x': px(b.x), '--y': px(b.y), '--w': px(b.w), '--h': px(b.h), ...extra });
}

export const ms = (n: number): string => `${Math.round(n)}ms`;

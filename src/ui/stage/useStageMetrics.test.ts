import { describe, expect, it } from 'vitest';
import { computeStageMetrics } from './useStageMetrics';

describe('computeStageMetrics', () => {
  it.each([
    [1440, 900, 1000, 0.9],
    [1920, 1080, 900, 1.2],
    [1024, 768, 1000, 0.64],
    [2560, 1080, 900, 1.2],
  ])('%i×%i → cao %f, scale %f', (vw, vh, height, scale) => {
    const m = computeStageMetrics(vw, vh);
    expect(m.width).toBe(1600);
    expect(m.height).toBeCloseTo(height, 6);
    expect(m.scale).toBeCloseTo(scale, 6);
  });
});

import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W, ROUTE_ANCHORS, artKindOf, routePoints } from './chartLayout';

describe('chartLayout', () => {
  it('đủ số mốc thì đặt đúng trên mốc', () => {
    const anchors = ROUTE_ANCHORS[0]!;
    expect(routePoints(anchors.length, anchors)).toEqual(anchors);
  });

  it('mọi số màn từ 1 đến 8 cho đủ điểm, trong bàn vẽ và cách nhau đủ xa', () => {
    for (const anchors of ROUTE_ANCHORS) {
      for (let n = 1; n <= 8; n += 1) {
        const pts = routePoints(n, anchors);
        expect(pts).toHaveLength(n);
        for (const p of pts) {
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(BOARD_W);
          expect(p.y).toBeGreaterThan(0);
          expect(p.y).toBeLessThan(BOARD_H);
        }
        if (n <= 4) {
          for (let i = 1; i < pts.length; i += 1) {
            expect(Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y)).toBeGreaterThan(150);
          }
        }
      }
    }
  });

  it('kiểu hải đồ lặp theo chỉ số vùng', () => {
    expect(artKindOf(1)).toBe(0);
    expect(artKindOf(3)).toBe(2);
    expect(artKindOf(4)).toBe(0);
  });
});

/**
 * Bố cục hải đồ: toạ độ các nút màn trên "bàn vẽ" 750 × 746 (px thiết kế) của một vùng biển.
 * Thuần hàm, dựng từ SỐ màn thật của vùng (không đếm cứng): mỗi vùng có một đường mốc (`anchors`);
 * đủ số mốc thì đặt nút đúng trên mốc, khác số thì rải đều theo độ dài đường gấp khúc qua các mốc.
 */

export interface ChartPoint {
  x: number;
  y: number;
}

export const BOARD_W = 750;
export const BOARD_H = 746;

/** Đường mốc theo kiểu vùng (0 vịnh, 1 rạn, 2 bão); vùng thứ n dùng kiểu `n % 3`. */
export const ROUTE_ANCHORS: readonly (readonly ChartPoint[])[] = [
  [{ x: 140, y: 560 }, { x: 290, y: 400 }, { x: 480, y: 500 }, { x: 590, y: 250 }],
  [{ x: 150, y: 190 }, { x: 410, y: 250 }, { x: 200, y: 470 }, { x: 520, y: 560 }],
  [{ x: 160, y: 590 }, { x: 130, y: 330 }, { x: 400, y: 180 }, { x: 450, y: 450 }],
];

export function artKindOf(zoneIndex: number): number {
  return ((zoneIndex - 1) % ROUTE_ANCHORS.length + ROUTE_ANCHORS.length) % ROUTE_ANCHORS.length;
}

function lerp(a: ChartPoint, b: ChartPoint, f: number): ChartPoint {
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** `count` điểm đặt nút dọc theo đường mốc; luôn đủ `count` điểm, trong bàn vẽ. */
export function routePoints(count: number, anchors: readonly ChartPoint[]): ChartPoint[] {
  if (count <= 0) return [];
  if (count === anchors.length) return anchors.map((p) => ({ ...p }));
  if (count === 1) return [lerp(anchors[0]!, anchors[anchors.length - 1]!, 0.5)];
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < anchors.length; i += 1) {
    const d = Math.hypot(anchors[i]!.x - anchors[i - 1]!.x, anchors[i]!.y - anchors[i - 1]!.y);
    lens.push(d);
    total += d;
  }
  const out: ChartPoint[] = [];
  for (let k = 0; k < count; k += 1) {
    let at = (total * k) / (count - 1);
    let seg = 0;
    while (seg < lens.length - 1 && at > lens[seg]!) {
      at -= lens[seg]!;
      seg += 1;
    }
    out.push(lerp(anchors[seg]!, anchors[seg + 1]!, lens[seg]! === 0 ? 0 : Math.min(1, at / lens[seg]!)));
  }
  return out;
}

/** Đường buồm cong nối hai nút (đường bậc hai, độ cong đổi dấu xen kẽ để cả tuyến uốn lượn). */
export function routeSegment(a: ChartPoint, b: ChartPoint, index: number): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bend = 0.16 * (index % 2 === 0 ? 1 : -1);
  const cx = mx - dy * bend;
  const cy = my + dx * bend;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

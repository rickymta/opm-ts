// Hàm thuần: hình học cho lớp VFX (không đụng DOM, test được).
import type { Side, Slot, TargetShape } from '../../contracts/battle';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Hệ số co giãn thị giác của một phần tử (vd. bàn nằm trong sân khấu bị `transform: scale()`):
 * rộng đo được (`getBoundingClientRect`) ÷ rộng bố cục (`offsetWidth`). Đúng 1 khi không có transform
 * (và khi không đo được), nên đường đi của màn cũ không đổi.
 */
export function visualScale(measuredWidth: number, layoutWidth: number): number {
  if (!(layoutWidth > 0) || !(measuredWidth > 0)) return 1;
  const k = measuredWidth / layoutWidth;
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/**
 * Đổi rect (toạ độ viewport, đã nhân hệ số co giãn) sang box tương đối so với gốc `origin`,
 * tính bằng px cục bộ (chưa co giãn) — cùng hệ toạ độ với lớp VFX `absolute` trong bàn.
 */
export function relBox(rect: RectLike, origin: RectLike, scale = 1): Box {
  const k = scale > 0 ? scale : 1;
  return { x: (rect.left - origin.left) / k, y: (rect.top - origin.top) / k, w: rect.width / k, h: rect.height / k };
}

/** Hộp bao của nhiều box; null nếu rỗng. */
export function unionBoxes(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function centerOf(b: Box): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function inflate(b: Box, px: number): Box {
  return { x: b.x - px, y: b.y - px, w: b.w + 2 * px, h: b.h + 2 * px };
}

export interface Travel {
  dx: number;
  dy: number;
  len: number;
  /** Góc quay (độ) của trục +x phần tử theo hướng đi. */
  rotDeg: number;
  /** Góc kiểu CSS gradient (0deg = lên trên) theo hướng đi. */
  gradDeg: number;
}

export function travelBetween(from: Point, to: Point): Travel {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const rotDeg = len === 0 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI;
  const gradDeg = len === 0 ? 90 : (Math.atan2(dx, -dy) * 180) / Math.PI;
  return { dx, dy, len, rotDeg, gradDeg };
}

export function cellSelector(side: Side, slot: number): string {
  return `[data-cell="${side}-${slot}"]`;
}

/** Slot của đường đi (theo thứ tự chuyển động) cho từng shape. */
export function pathSlots(shape: TargetShape, targetSlot: Slot | null, slots: readonly Slot[]): number[] {
  const anchor = targetSlot ?? slots[0] ?? 0;
  switch (shape) {
    case 'single':
      return [anchor];
    case 'column': {
      const c = anchor % 3;
      return [c, c + 3]; // tuyến trước → tuyến sau
    }
    case 'row': {
      const r = anchor >= 3 ? 3 : 0;
      return [r, r + 1, r + 2];
    }
    case 'all':
      return [0, 1, 2, 3, 4, 5];
    case 'self':
      return [];
  }
}

export interface SkillGeometry {
  /** Box thẻ người dùng (null nếu không tìm thấy). */
  actor: Box | null;
  /** Box các ô bị ảnh hưởng thực tế (theo `slots`), có thứ tự theo đường đi. */
  affected: { slot: number; box: Box }[];
  /** Box các ô dọc đường đi (cột/hàng/tất cả/đích). */
  path: Box[];
  /** Hộp bao của path ∪ affected. */
  region: Box | null;
  from: Point | null;
  to: Point | null;
}

export interface BoxResolver {
  cell(side: Side, slot: number): Box | null;
  unit(uid: string): Box | null;
}

export function skillGeometry(
  p: { actorUid: string; shape: TargetShape; targetSide: Side; targetSlot: Slot | null; slots: readonly Slot[] },
  r: BoxResolver,
): SkillGeometry {
  const actor = r.unit(p.actorUid);
  const order = pathSlots(p.shape, p.targetSlot, p.slots);
  const path: Box[] = [];
  for (const s of order) {
    const b = r.cell(p.targetSide, s);
    if (b) path.push(b);
  }
  // Ô bị ảnh hưởng: đúng `slots`; sắp theo thứ tự đường đi để nháy lần lượt.
  const rank = (s: number): number => {
    const i = order.indexOf(s);
    return i < 0 ? 99 : i;
  };
  const affected = [...p.slots]
    .sort((a, b) => rank(a) - rank(b) || a - b)
    .flatMap((slot) => {
      const box = r.cell(p.targetSide, slot);
      return box ? [{ slot, box }] : [];
    });
  const region = unionBoxes([...path, ...affected.map((a) => a.box)]);
  const first = path[0] ?? affected[0]?.box ?? null;
  const last = path[path.length - 1] ?? affected[affected.length - 1]?.box ?? null;
  let from: Point | null = null;
  let to: Point | null = null;
  if (p.shape === 'self') {
    from = actor ? centerOf(actor) : null;
    to = from;
  } else if (p.shape === 'single') {
    from = actor ? centerOf(actor) : first ? centerOf(first) : null;
    to = first ? centerOf(first) : null;
  } else {
    from = first ? centerOf(first) : null;
    to = last ? centerOf(last) : null;
  }
  return { actor, affected, path, region, from, to };
}

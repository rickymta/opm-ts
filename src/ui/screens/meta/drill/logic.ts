/** Logic thuần của Thao trường Hải quân (màn thử hoạt ảnh Akainu). */

export type DrillAction = 'attack' | 'skill';
export type DrillState = 'idle' | 'run' | 'attack' | 'skill';
export type Facing = 'left' | 'right';

/** Vị trí nhân vật tính theo % chiều rộng thế giới. */
export const START = 50;
export const MIN = 6;
export const MAX = 94;
/** Tốc độ chạy (% thế giới mỗi giây). */
export const RUN_SPEED = 22;
/** Bước nút ← → và phím mũi tên (% thế giới). */
export const BUTTON_STEP = 18;
export const KEY_STEP = 10;
/** Thời gian giữ khung impact khi giảm chuyển động (ms). */
export const IMPACT_HOLD_MS = 280;

/** Thời lượng clip khớp với CSS (ms). */
export const ACTION_MS: Record<DrillAction, number> = { attack: 720, skill: 1280 };
/** Dự phòng khi `animationend` không tới (ảnh lỗi, tab ẩn…). */
const ACTION_GRACE_MS = 120;

export function clampPosition(value: number): number {
  if (!Number.isFinite(value)) return START;
  return Math.max(MIN, Math.min(MAX, value));
}

export function facingFor(from: number, to: number, current: Facing): Facing {
  if (to < from) return 'left';
  if (to > from) return 'right';
  return current;
}

/** Một chủ trạng thái: đòn đang phát thắng chạy, chạy thắng đứng yên. */
export function drillState(running: boolean, action: DrillAction | null): DrillState {
  if (action) return action;
  return running ? 'run' : 'idle';
}

/** Thời gian chờ tối đa trước khi tự kết thúc một đòn. */
export function actionTimeout(action: DrillAction, reduced: boolean): number {
  return (reduced ? IMPACT_HOLD_MS : ACTION_MS[action]) + ACTION_GRACE_MS;
}

/** scrollLeft đưa nhân vật vào giữa khung nhìn, kẹp trong biên của thế giới. */
export function cameraScroll(worldWidth: number, viewWidth: number, position: number): number {
  const max = Math.max(0, worldWidth - viewWidth);
  const want = (worldWidth * position) / 100 - viewWidth / 2;
  return Math.max(0, Math.min(max, want));
}

/** Một bước chạy tới đích; trả vị trí mới. */
export function stepToward(position: number, target: number, elapsedMs: number): number {
  const distance = target - position;
  const step = (RUN_SPEED * Math.min(50, Math.max(0, elapsedMs))) / 1000;
  return Math.abs(distance) <= step ? target : position + Math.sign(distance) * step;
}

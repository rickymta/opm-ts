/**
 * Độ lệch đồng hồ so với server (docs/DAC-TA-TRAM-TIEP-TE.md mục 0.2). Client không bao giờ gửi giờ
 * lên; chỉ HIỂN THỊ theo giờ server ước lượng. Độ lệch tính lúc nhận nên thấp hơn giờ server đúng
 * bằng độ trễ một chiều → client luôn ước lượng thấp (không hiện "có hàng" sớm hơn server).
 */
import { createStore } from './createStore';
import type { Store } from './types';

export interface ServerClockState {
  offsetMs: number;
}

export interface ServerClock extends Store<ServerClockState> {
  /** Gọi với mỗi `profileUpdated`: offsetMs = Date.parse(serverNow) − deps.now() lúc nhận. Chuỗi không parse được → bỏ qua (giữ offset cũ). */
  adopt(serverNowIso: string): void;
  /** Giờ server ước lượng (epoch ms) = deps.now() + offsetMs. */
  now(): number;
  /** Đăng xuất: offsetMs = 0. */
  reset(): void;
}

/** Cửa sổ giữ mẫu tốt nhất (ms): hết hạn thì lấy mẫu mới dù "kém hơn". */
export const CLOCK_WINDOW_MS = 3 * 60_000;
/** Mẫu kém hơn mẫu tốt nhất quá ngưỡng này (ms) coi là đồng hồ máy/server THỰC SỰ đổi (vd. tiến đồng hồ thử cả giờ) → nhận ngay. */
export const CLOCK_JUMP_MS = 5_000;

export function createServerClock(deps: { now?: () => number } = {}): ServerClock {
  const clockNow = deps.now ?? Date.now;
  const store = createStore<ServerClockState>({ offsetMs: 0 });
  // Mẫu = serverNow − giờ máy lúc nhận = offset THẬT − độ trễ một chiều, nên mẫu LỚN hơn = độ trễ nhỏ hơn = chính xác hơn
  // (cận dưới của offset thật). Trong cửa sổ chỉ nhận mẫu lớn hơn (hoặc bằng); mẫu nhỏ hơn bị bỏ qua như nhiễu độ trễ,
  // trừ khi hết cửa sổ hoặc lệch quá `CLOCK_JUMP_MS`.
  let bestAt: number | null = null;
  return {
    get: store.get,
    subscribe: store.subscribe,
    adopt(serverNowIso) {
      const serverMs = Date.parse(serverNowIso);
      if (!Number.isFinite(serverMs)) return;
      const received = clockNow();
      const sample = serverMs - received;
      const best = store.get().offsetMs;
      const keep =
        bestAt !== null && received - bestAt < CLOCK_WINDOW_MS && sample < best && best - sample <= CLOCK_JUMP_MS;
      if (keep) return;
      bestAt = received;
      store.set({ offsetMs: sample });
    },
    now: () => clockNow() + store.get().offsetMs,
    reset: () => {
      bestAt = null;
      store.set({ offsetMs: 0 });
    },
  };
}

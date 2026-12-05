import { describe, expect, it } from 'vitest';
import type { SupplyDerived } from '../../../../contracts/api';
import {
  HOUR_MS, collectGain, dailyAvailableAt, dailyGain, failureAction, fillLevel, formatDurationSpoken, formatHhMm, msUntilDaily, msUntilFull, storedAt, supplyHubBadge, supplyOf,
} from './logic';

const T0 = Date.parse('2026-12-01T08:00:00.000Z');

/** c = 3: 15 Đồng Vàng/giờ, chứa 120 (1 đơn vị mỗi 240 000 ms). */
function derived(over: Partial<SupplyDerived> = {}): SupplyDerived {
  return {
    unlocked: true, requiredStageId: 'z1s3', ratePerHour: 15, capAmount: 120, capHours: 8, storedAmount: 0,
    accrualStartAt: '2026-12-01T08:00:00.000Z', fullAt: '2026-12-01T16:00:00.000Z', isFull: false,
    dailyAvailable: false, nextDailyAt: '2026-12-01T22:00:00.000Z', dailyCrate: { materials: 45, tokens: 1 },
    ...over,
  };
}

describe('storedAt', () => {
  it('khoá → 0; anchor null → sức chứa', () => {
    expect(storedAt(derived({ unlocked: false, ratePerHour: 0, capAmount: 0 }), T0)).toBe(0);
    expect(storedAt(derived({ accrualStartAt: null, fullAt: null }), T0 + 5)).toBe(120);
  });
  it('đồng hồ lùi → 0; làm tròn xuống; kẹp sức chứa', () => {
    const d = derived();
    expect(storedAt(d, T0 - 10 * HOUR_MS)).toBe(0);
    expect(storedAt(d, T0 + 240_000 - 1)).toBe(0);
    expect(storedAt(d, T0 + 240_000)).toBe(1);
    expect(storedAt(d, T0 + 9_000_000)).toBe(37); // 2,5 giờ → floor(37,5)
    expect(storedAt(d, T0 + 100 * HOUR_MS)).toBe(120);
  });
  it('ví dụ 2.4: nhận một phần rồi chạy tiếp', () => {
    const d = derived({ accrualStartAt: '2026-12-01T10:28:00.000Z' });
    const anchor = Date.parse('2026-12-01T10:28:00.000Z');
    expect(storedAt(d, anchor + 30_000)).toBe(0); // bấm lại ngay
    expect(storedAt(d, Date.parse('2026-12-01T10:32:00.000Z'))).toBe(1); // đơn vị kế tiếp
  });
  it('ví dụ 2.4: nhận khi đầy (135 → kẹp 120)', () => {
    const d = derived({ accrualStartAt: '2026-12-01T00:00:00.000Z' });
    expect(storedAt(d, Date.parse('2026-12-01T09:00:00.000Z'))).toBe(120);
  });
  it('ví dụ 2.4: hồi tố khi qua màn mới (21/giờ × 2 giờ = 42)', () => {
    const d = derived({ ratePerHour: 21, capAmount: 168, accrualStartAt: '2026-12-01T08:00:00.000Z' });
    expect(storedAt(d, Date.parse('2026-12-01T10:00:00.000Z'))).toBe(42);
  });
});

describe('fillLevel', () => {
  it.each([
    [0, 120, 0], [1, 120, 1], [24, 120, 1], [25, 120, 2], [60, 120, 3], [119, 120, 5], [120, 120, 5], [10, 0, 0], [-4, 120, 0],
  ])('fillLevel(%i, %i) = %i', (stored, cap, level) => {
    expect(fillLevel(stored, cap)).toBe(level);
  });
});

describe('thời gian', () => {
  it('msUntilFull', () => {
    const d = derived();
    expect(msUntilFull(d, T0)).toBe(8 * HOUR_MS);
    expect(msUntilFull(d, T0 + 20 * HOUR_MS)).toBe(0);
    expect(msUntilFull(derived({ fullAt: null }), T0)).toBeNull();
    expect(msUntilFull(derived({ isFull: true, fullAt: null }), T0)).toBeNull();
    expect(msUntilFull(derived({ unlocked: false }), T0)).toBeNull();
  });
  it('dailyAvailableAt / msUntilDaily', () => {
    const next = Date.parse('2026-12-01T22:00:00.000Z');
    const claimed = derived({ dailyAvailable: false });
    expect(dailyAvailableAt(claimed, next - 1)).toBe(false);
    expect(dailyAvailableAt(claimed, next)).toBe(true); // qua nextDailyAt dù dailyAvailable false
    expect(dailyAvailableAt(derived({ dailyAvailable: true }), T0)).toBe(true);
    expect(dailyAvailableAt(derived({ unlocked: false, dailyAvailable: true }), T0)).toBe(false);
    expect(msUntilDaily(claimed, next - 5000)).toBe(5000);
    expect(msUntilDaily(claimed, next + 5000)).toBeNull();
    expect(msUntilDaily(derived({ dailyAvailable: true }), T0)).toBeNull();
    expect(msUntilDaily(derived({ unlocked: false, nextDailyAt: null }), T0)).toBeNull();
  });
});

describe('định dạng', () => {
  it('formatHhMm làm tròn LÊN theo phút', () => {
    expect(formatHhMm(-5)).toBe('00:00');
    expect(formatHhMm(0)).toBe('00:00');
    expect(formatHhMm(59_000)).toBe('00:01');
    expect(formatHhMm(17_970_000)).toBe('05:00');
    expect(formatHhMm(28_800_000)).toBe('08:00');
    expect(formatHhMm(360_000_000)).toBe('100:00');
  });
  it('formatDurationSpoken', () => {
    expect(formatDurationSpoken(0)).toBe('0 phút');
    expect(formatDurationSpoken(59_000)).toBe('1 phút');
    expect(formatDurationSpoken(17_970_000)).toBe('5 giờ 0 phút');
    expect(formatDurationSpoken(4 * HOUR_MS + 13 * 60_000)).toBe('4 giờ 13 phút');
  });
});

describe('supplyHubBadge', () => {
  const next = Date.parse('2026-12-01T22:00:00.000Z');
  it('ưu tiên daily > full; khoá → null', () => {
    const full = derived({ accrualStartAt: null, fullAt: null, isFull: true, storedAmount: 120 });
    expect(supplyHubBadge({ ...full, dailyAvailable: true }, T0)).toBe('daily');
    expect(supplyHubBadge(full, T0)).toBe('full');
    expect(supplyHubBadge(derived(), T0)).toBeNull();
    expect(supplyHubBadge(derived({ unlocked: false, dailyAvailable: true, accrualStartAt: null }), T0)).toBeNull();
    expect(supplyHubBadge(derived(), next)).toBe('daily'); // đồng hồ qua mốc rương
  });
  it('đầy theo đồng hồ chạy dù server chưa đẩy', () => {
    expect(supplyHubBadge(derived(), T0 + 9 * HOUR_MS)).toBe('full');
  });
});

describe('kết quả lệnh', () => {
  it('collectGain lấy đúng chênh lệch khi collectCount tăng', () => {
    expect(collectGain({ count: 2, materials: 100 }, 2, 100)).toBeNull();
    expect(collectGain({ count: 2, materials: 100 }, 3, 220)).toBe(120);
    expect(collectGain({ count: 2, materials: 100 }, 3, 90)).toBe(0);
  });
  it('dailyGain lấy chênh lệch khi lastDailyDay đổi', () => {
    expect(dailyGain({ day: null, materials: 10, tokens: 1 }, null, 55, 2)).toBeNull();
    expect(dailyGain({ day: null, materials: 10, tokens: 1 }, '2026-12-01', 55, 2)).toEqual({ materials: 45, tokens: 1 });
  });
  it('failureAction: đã nhận → sync; thử lại được → im lặng; còn lại → hiện lỗi', () => {
    expect(failureAction('supplyEmpty', 'supplyEmpty')).toBe('sync');
    expect(failureAction('supplyDailyClaimed', 'supplyDailyClaimed')).toBe('sync');
    expect(failureAction('network', 'supplyEmpty')).toBe('silent');
    expect(failureAction('saveFailed', 'supplyDailyClaimed')).toBe('silent');
    expect(failureAction('locked', 'supplyEmpty')).toBe('show');
    expect(failureAction('supplyDailyClaimed', 'supplyEmpty')).toBe('show');
  });
});

describe('khối supply thiếu (máy chủ cũ): các hàm thuần là toàn phần', () => {
  const now = Date.parse('2026-01-01T00:00:00.000Z');
  for (const missing of [undefined, null] as const) {
    it(`d = ${String(missing)} → không ném, trả giá trị trung tính`, () => {
      expect(storedAt(missing, now)).toBe(0);
      expect(msUntilFull(missing, now)).toBeNull();
      expect(dailyAvailableAt(missing, now)).toBe(false);
      expect(msUntilDaily(missing, now)).toBeNull();
      expect(supplyHubBadge(missing, now)).toBeNull();
    });
  }
  it('supplyOf: thiếu → null; có → chính khối đó', () => {
    expect(supplyOf({})).toBeNull();
    expect(supplyOf({ supply: undefined })).toBeNull();
    const d = { unlocked: true } as never;
    expect(supplyOf({ supply: d })).toBe(d);
  });
});

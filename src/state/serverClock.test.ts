import { describe, expect, it } from 'vitest';
import type { ProfileView } from '../contracts/api';
import { FakeTransport } from '../api/testing/fakeTransport';
import { createGame } from './game';
import { CLOCK_JUMP_MS, CLOCK_WINDOW_MS, createServerClock } from './serverClock';

describe('serverClock', () => {
  it('adopt tính offset = serverNow − now lúc nhận; now() cộng offset', () => {
    let local = 1_000_000;
    const clock = createServerClock({ now: () => local });
    expect(clock.now()).toBe(1_000_000);
    clock.adopt(new Date(1_005_000).toISOString());
    expect(clock.get().offsetMs).toBe(5000);
    local += 250;
    expect(clock.now()).toBe(1_005_250);
  });

  it('nhiễu độ trễ bị bỏ qua; mẫu tốt hơn được nhận; bước nhảy thật được nhận ngay; hết cửa sổ thì lấy mẫu mới', () => {
    let local = 0;
    const clock = createServerClock({ now: () => local });
    const iso = (ms: number) => new Date(ms).toISOString();
    clock.adopt(iso(local + 1000)); // offset 1000
    local += 1000;
    clock.adopt(iso(local + 700)); // trễ hơn 300ms → bỏ qua
    expect(clock.get().offsetMs).toBe(1000);
    local += 1000;
    clock.adopt(iso(local + 1200)); // trễ ít hơn → nhận
    expect(clock.get().offsetMs).toBe(1200);
    local += 1000;
    clock.adopt(iso(local + 1200 - CLOCK_JUMP_MS - 1)); // lệch lớn → nhận ngay (đồng hồ thật đổi)
    expect(clock.get().offsetMs).toBe(1200 - CLOCK_JUMP_MS - 1);
    clock.adopt(iso(local + 3_600_000)); // tiến cả giờ → nhận
    expect(clock.get().offsetMs).toBe(3_600_000);
    local += 1000;
    clock.adopt(iso(local + 3_600_000 - 400)); // nhiễu → bỏ qua
    expect(clock.get().offsetMs).toBe(3_600_000);
    local += CLOCK_WINDOW_MS;
    clock.adopt(iso(local + 3_600_000 - 400)); // hết cửa sổ → lấy mẫu mới dù kém hơn
    expect(clock.get().offsetMs).toBe(3_600_000 - 400);
  });

  it('chuỗi hỏng giữ offset cũ; reset về 0', () => {
    const clock = createServerClock({ now: () => 0 });
    clock.adopt(new Date(7000).toISOString());
    clock.adopt('không phải ngày');
    expect(clock.get().offsetMs).toBe(7000);
    clock.reset();
    expect(clock.get().offsetMs).toBe(0);
  });

  it('createGame gọi adopt TRƯỚC profile.set', () => {
    const transport = new FakeTransport();
    const mem = new Map<string, string>();
    const game = createGame(transport, {
      storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) },
    });
    const future = new Date(Date.now() + 3_600_000).toISOString();
    let seenOffset: number | null = null;
    game.profile.subscribe(() => { seenOffset = game.clock.get().offsetMs; });
    const view = {
      serverNow: future,
      profile: { settings: { muted: false, volume: 0.7, reducedMotion: 'system', battleSpeed: 'normal', autoBattle: false, logCollapsed: false } },
    } as unknown as ProfileView;
    transport.emit('profileUpdated', view);
    expect(seenOffset).not.toBeNull();
    expect(Math.abs((seenOffset as unknown as number) - 3_600_000)).toBeLessThan(2000);
  });
});

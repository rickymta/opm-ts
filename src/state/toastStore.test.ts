import { describe, expect, it } from 'vitest';
import { createToastStore, type ToastTimers } from './toastStore';

function fakeTimers(): ToastTimers & { fire(ms: number): void; pending(): number } {
  let now = 0;
  let seq = 0;
  const jobs = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimer(fn, ms) { const id = ++seq; jobs.set(id, { at: now + ms, fn }); return id; },
    clearTimer(h) { jobs.delete(h as number); },
    fire(ms) {
      now += ms;
      for (const [id, j] of [...jobs]) if (j.at <= now) { jobs.delete(id); j.fn(); }
    },
    pending: () => jobs.size,
  };
}

describe('toastStore', () => {
  it('tự ẩn thành công/thông tin sau 5 s', () => {
    const timers = fakeTimers();
    const store = createToastStore({ timers });
    store.push({ kind: 'success', message: 'a' });
    timers.fire(4999);
    expect(store.get().toasts).toHaveLength(1);
    timers.fire(1);
    expect(store.get().toasts).toHaveLength(0);
  });

  it('lỗi không bao giờ tự ẩn', () => {
    const timers = fakeTimers();
    const store = createToastStore({ timers });
    store.push({ kind: 'error', message: 'x' });
    timers.fire(60000);
    expect(store.get().toasts).toHaveLength(1);
  });

  it('tối đa 3, loại cái cũ nhất', () => {
    const timers = fakeTimers();
    const store = createToastStore({ timers });
    for (const m of ['1', '2', '3', '4']) store.push({ kind: 'info', message: m });
    expect(store.get().toasts.map((x) => x.message)).toEqual(['2', '3', '4']);
    expect(timers.pending()).toBe(3);
  });

  it('hold dừng đồng hồ, release chạy lại', () => {
    const timers = fakeTimers();
    const store = createToastStore({ timers });
    const id = store.push({ kind: 'info', message: 'a' });
    store.hold(id);
    timers.fire(20000);
    expect(store.get().toasts).toHaveLength(1);
    store.release(id);
    timers.fire(5000);
    expect(store.get().toasts).toHaveLength(0);
  });
});

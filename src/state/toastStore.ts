import { createStore } from './createStore';
import type { Toast, ToastStore } from './types';

export interface ToastTimers {
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface ToastStoreOptions {
  timers?: ToastTimers;
  /** Thời gian tự tắt (ms), mặc định 5000 (thành công/thông tin; lỗi không tự tắt). */
  duration?: number;
  /** Số thông báo xếp chồng tối đa, mặc định 3 — cái cũ nhất bị loại. */
  max?: number;
}

/** Phần mở rộng ngoài `ToastStore`: tạm dừng/tiếp tục đồng hồ tự tắt khi rê chuột/focus. */
export interface ToastHold {
  hold(id: number): void;
  release(id: number): void;
}

const defaultTimers: ToastTimers = {
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createToastStore(options: ToastStoreOptions = {}): ToastStore & ToastHold {
  const timers = options.timers ?? defaultTimers;
  const duration = options.duration ?? 5000;
  const max = options.max ?? 3;
  const store = createStore<{ toasts: Toast[] }>({ toasts: [] });
  const handles = new Map<number, unknown>();
  let nextId = 1;

  function cancel(id: number): void {
    if (handles.has(id)) {
      timers.clearTimer(handles.get(id));
      handles.delete(id);
    }
  }

  function dismiss(id: number): void {
    cancel(id);
    store.set((s) => (s.toasts.some((t) => t.id === id) ? { toasts: s.toasts.filter((t) => t.id !== id) } : s));
  }

  return {
    get: store.get,
    subscribe: store.subscribe,
    push(input) {
      const sticky = input.sticky ?? input.kind === 'error';
      const id = nextId++;
      const toast: Toast = { ...input, id, sticky };
      const list = store.get().toasts;
      const last = list[list.length - 1];
      let next: Toast[];
      if (last && last.message === toast.message && last.kind === toast.kind) {
        cancel(last.id);
        next = [...list.slice(0, -1), toast];
      } else {
        next = [...list, toast];
      }
      while (next.length > max) {
        const dropped = next.shift();
        if (dropped) cancel(dropped.id);
      }
      store.set({ toasts: next });
      if (!sticky) handles.set(id, timers.setTimer(() => dismiss(id), duration));
      return id;
    },
    dismiss,
    hold(id) {
      cancel(id);
    },
    release(id) {
      const toast = store.get().toasts.find((x) => x.id === id);
      if (!toast || toast.sticky || handles.has(id)) return;
      handles.set(id, timers.setTimer(() => dismiss(id), duration));
    },
    clear() {
      for (const id of [...handles.keys()]) cancel(id);
      store.set((s) => (s.toasts.length === 0 ? s : { toasts: [] }));
    },
  };
}

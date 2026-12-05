/**
 * Điểm gãy của đặc tả 2.8 cho phần logic (CSS dùng số trực tiếp trong `@media`):
 * mobile < 768 · trung gian 768–1199 · desktop ≥ 1200.
 */
import { useSyncExternalStore } from 'react';
import { useInStagePage } from '../../../stage/pageContext';

export type Breakpoint = 'mobile' | 'mid' | 'desktop';

const MID = '(min-width: 768px)';
const DESKTOP = '(min-width: 1200px)';

function read(): Breakpoint {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'desktop';
  if (window.matchMedia(DESKTOP).matches) return 'desktop';
  return window.matchMedia(MID).matches ? 'mid' : 'mobile';
}

function subscribe(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const queries = [window.matchMedia(MID), window.matchMedia(DESKTOP)];
  for (const query of queries) query.addEventListener('change', listener);
  return () => {
    for (const query of queries) query.removeEventListener('change', listener);
  };
}

/**
 * Điểm gãy hiện tại; tự cập nhật khi đổi kích thước cửa sổ.
 * Trong lớp trang của cửa sổ game (`.stage-page`, luôn rộng 1600px thiết kế) luôn là `desktop`, bất kể viewport thật.
 */
export function useBreakpoint(): Breakpoint {
  const real = useSyncExternalStore(subscribe, read, () => 'desktop' as const);
  return useInStagePage() ? 'desktop' : real;
}

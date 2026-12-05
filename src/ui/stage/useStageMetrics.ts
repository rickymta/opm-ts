/**
 * Số đo sân khấu: không gian thiết kế rộng 1600, cao 900 (16:9) – 1000 (16:10),
 * co giãn đồng đều để vừa viewport.
 */
import { useSyncExternalStore } from 'react';

export interface StageMetrics { width: 1600; height: number; scale: number }

const DESIGN_W = 1600;
const MIN_RATIO = 1.6;
const MAX_RATIO = 16 / 9;

export function computeStageMetrics(vw: number, vh: number): StageMetrics {
  const safeW = Math.max(1, vw);
  const safeH = Math.max(1, vh);
  const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, safeW / safeH));
  const height = DESIGN_W / ratio;
  const scale = Math.min(safeW / DESIGN_W, safeH / height);
  return { width: DESIGN_W, height, scale };
}

function viewportSize(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: DESIGN_W, h: 900 };
  return { w: window.innerWidth, h: window.innerHeight };
}

let cache: StageMetrics = computeStageMetrics(DESIGN_W, 900);
let cacheKey = '';

function read(): StageMetrics {
  const { w, h } = viewportSize();
  const key = `${w}x${h}`;
  if (key !== cacheKey) {
    cacheKey = key;
    cache = computeStageMetrics(w, h);
  }
  return cache;
}

function subscribe(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener('resize', listener);
  const vv = window.visualViewport;
  vv?.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('resize', listener);
    vv?.removeEventListener('resize', listener);
  };
}

const SERVER: StageMetrics = computeStageMetrics(DESIGN_W, 900);

/** Số đo sân khấu hiện tại; tự cập nhật khi đổi kích thước cửa sổ. */
export function useStageMetrics(): StageMetrics {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

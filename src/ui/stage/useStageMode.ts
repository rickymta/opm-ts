/**
 * Chế độ "cửa sổ game": viewport ngang (>= 4:3) và đủ rộng thì các màn lõi
 * (sảnh, đội hình, trận) dựng trong một sân khấu tỉ lệ cố định.
 * Yêu cầu cao >= 540px: điện thoại xoay ngang (vd. 844×390) giữ bố cục cũ, nếu không chữ bị co
 * còn ~7px và mỗi lần xoay máy lại đổi chế độ; nhờ vậy tỉ lệ co nhỏ nhất của sân khấu là ≈0,48 (768×576, tỉ lệ 4:3).
 */
import { useSyncExternalStore } from 'react';

export const STAGE_QUERY = '(min-aspect-ratio: 4/3) and (min-width: 768px) and (min-height: 540px)';

function read(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(STAGE_QUERY).matches;
}

function subscribe(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(STAGE_QUERY);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/** `true` khi viewport nằm trong chế độ sân khấu; tự cập nhật khi đổi kích thước. */
export function useStageMode(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

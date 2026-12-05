/**
 * Ngữ cảnh "lớp trang" của cửa sổ game: bên trong `.stage-page` trang luôn rộng 1600px thiết kế
 * nên mọi nơi đọc điểm gãy bố cục (`useBreakpoint`) phải trả về `desktop`, bất kể viewport thật.
 */
import { createContext, useContext } from 'react';

export const StagePageContext = createContext<boolean>(false);

/** `true` khi component nằm trong lớp trang của cửa sổ game. */
export function useInStagePage(): boolean {
  return useContext(StagePageContext);
}

/** Lớp CSS của vùng cuộn của lớp trang. */
export const STAGE_PAGE_CLASS = 'stage-page';

/** Vùng cuộn của lớp trang chứa `node` (null khi `node` nằm ngoài cửa sổ game). */
export function stagePageOf(node: Element | null): HTMLElement | null {
  return node ? node.closest<HTMLElement>(`.${STAGE_PAGE_CLASS}`) : null;
}

/** Đưa vùng cuộn của lớp trang (nếu đang có) về đầu; trả về `true` nếu có lớp trang. */
export function resetStagePageScroll(): boolean {
  const page = document.querySelector<HTMLElement>(`.${STAGE_PAGE_CLASS}`);
  if (!page) return false;
  page.scrollTop = 0;
  return true;
}

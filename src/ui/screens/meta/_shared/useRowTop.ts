/**
 * Cột bên `position: sticky` có `max-height` tính theo vị trí ĐÃ DÍNH (ngay dưới thanh trên). Khi trang chưa cuộn,
 * cột lại bắt đầu thấp hơn (dưới tiêu đề màn) nên đáy cột — nơi ghim nút chính — tràn khỏi khung nhìn.
 *
 * Hook này đo vị trí tự nhiên (tính từ đầu trang) của khối lưới chứa cột và ghi vào biến CSS `--mt-row-top`
 * trên chính khối đó; CSS dùng `max(var(--mt-row-top, …), <vị trí dính>)` để cột luôn vừa khung nhìn ở mọi mức cuộn.
 */
import { useCallback, useEffect, useRef } from 'react';
import { stagePageOf } from '../../../stage/pageContext';

/**
 * Vị trí tự nhiên của `node` tính từ đầu trang, theo CSS px.
 * Ngoài cửa sổ game: `getBoundingClientRect().top + window.scrollY`.
 * Trong lớp trang (`.stage-page`): vùng cuộn là chính lớp đó và nó bị co bằng transform — `getBoundingClientRect()` ra px
 * thị giác nên phải trừ mép trên vùng cuộn, cộng `scrollTop`, rồi chia cho hệ số co (rect.width ÷ offsetWidth).
 */
function naturalTop(node: HTMLElement): number {
  const scroller = stagePageOf(node);
  if (!scroller) return node.getBoundingClientRect().top + window.scrollY;
  const box = scroller.getBoundingClientRect();
  const scale = scroller.offsetWidth > 0 && box.width > 0 ? box.width / scroller.offsetWidth : 1;
  return (node.getBoundingClientRect().top - box.top) / scale + scroller.scrollTop;
}

export function useRowTop<T extends HTMLElement>(): (node: T | null) => void {
  const nodeRef = useRef<T | null>(null);
  const frame = useRef(0);

  const measure = useCallback(() => {
    const node = nodeRef.current;
    if (!node || typeof window === 'undefined') return;
    const top = Math.max(0, Math.round(naturalTop(node)));
    const value = `${top}px`;
    if (node.style.getPropertyValue('--mt-row-top') !== value) node.style.setProperty('--mt-row-top', value);
  }, []);

  const schedule = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.cancelAnimationFrame(frame.current);
    frame.current = window.requestAnimationFrame(measure);
  }, [measure]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    measure();
    window.addEventListener('resize', schedule);
    // Nội dung phía trên (thông báo, tiêu đề xuống dòng…) đổi chiều cao → vị trí của khối lưới đổi theo.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    const parent = nodeRef.current?.parentElement;
    if (observer && parent) observer.observe(parent);
    return () => {
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame.current);
      observer?.disconnect();
    };
  }, [measure, schedule]);

  return useCallback(
    (node: T | null) => {
      nodeRef.current = node;
      if (node) measure();
    },
    [measure],
  );
}

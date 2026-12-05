import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

const FADE_PX = 28;

/**
 * Hook cho `.st-scroll--fade`: đặt `data-overflow` ("true" khi nội dung tràn) và `--fade-t` / `--fade-b` (px) lên phần tử,
 * nên chỉ mờ mép nào còn nội dung bị che. Trả về `true` khi tràn (vùng cuộn khi đó nên focus được bằng bàn phím).
 * `dep` đổi (vd. danh sách đổi) thì đo lại.
 */
export function useScrollFade(ref: RefObject<HTMLElement | null>, dep?: unknown): boolean {
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = (): void => {
      const over = el.scrollHeight > el.clientHeight + 1;
      const top = over && el.scrollTop > 1;
      const bottom = over && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      el.dataset.overflow = over ? 'true' : 'false';
      el.style.setProperty('--fade-t', top ? `${FADE_PX}px` : '0px');
      el.style.setProperty('--fade-b', bottom ? `${FADE_PX}px` : '0px');
      setOverflow((prev) => (prev === over ? prev : over));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const mutation = typeof MutationObserver === 'undefined' ? null : new MutationObserver(update);
    mutation?.observe(el, { childList: true, subtree: true, characterData: true });
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    resize?.observe(el);
    if (el.firstElementChild) resize?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', update);
      mutation?.disconnect();
      resize?.disconnect();
      delete el.dataset.overflow;
      el.style.removeProperty('--fade-t');
      el.style.removeProperty('--fade-b');
    };
  }, [ref, dep]);
  return overflow;
}

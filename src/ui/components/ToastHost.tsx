import { useEffect, useState, type FocusEvent, type ReactElement } from 'react';
import { t } from '../../i18n';
import { useGame, useStore } from '../../state/hooks';
import type { ToastHold } from '../../state/toastStore';
import { Icon } from '../art/Icon';
import { Button } from './Button';
import { IconButton } from './IconButton';
import './ToastHost.css';

const PANEL = '[data-testid="command-panel"]';
const VAR = '--toast-bottom';

/** Đặt `--toast-bottom` = chiều cao bảng lệnh ghim đáy (chỉ khi nó là position: fixed). */
function useCommandPanelOffset(): void {
  useEffect(() => {
    const root = document.documentElement;
    let ro: ResizeObserver | null = null;
    let watched: Element | null = null;

    const apply = (): void => {
      const el = document.querySelector(PANEL);
      if (el && getComputedStyle(el).position === 'fixed') {
        const h = el.getBoundingClientRect().height;
        root.style.setProperty(VAR, `${Math.ceil(h)}px`);
      } else {
        root.style.removeProperty(VAR);
      }
    };
    const sync = (): void => {
      const el = document.querySelector(PANEL);
      if (el !== watched) {
        ro?.disconnect();
        watched = el;
        if (el && typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(apply);
          ro.observe(el);
        }
      }
      apply();
    };

    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', apply);
    sync();
    return () => {
      mo.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', apply);
      root.style.removeProperty(VAR);
    };
  }, []);
}

const MOBILE_QUERY = '(max-width: 767px)';
const MAX_MOBILE = 2;

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = (): void => setMobile(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

export function ToastHost(): ReactElement {
  useCommandPanelOffset();
  const mobile = useIsMobile();
  const game = useGame();
  const { toasts } = useStore(game.toasts);
  // Tạm dừng đồng hồ tự tắt khi rê chuột / focus (ToastStore thật có hold/release; bản giả thì bỏ qua).
  const holder = game.toasts as Partial<ToastHold>;
  const hold = (id: number): void => holder.hold?.(id);
  const release = (id: number): void => holder.release?.(id);
  const onBlur = (id: number) => (e: FocusEvent<HTMLElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !e.currentTarget.matches(':hover')) release(id);
  };
  const shown = mobile ? toasts.slice(-MAX_MOBILE) : toasts;
  return (
    <div className="toasts">
      {shown.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.kind} anim`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          data-testid="toast"
          onMouseEnter={() => hold(toast.id)}
          onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) release(toast.id); }}
          onFocus={() => hold(toast.id)}
          onBlur={onBlur(toast.id)}
        >
          <Icon name={toast.kind === 'error' ? 'warning' : toast.kind === 'success' ? 'check' : 'info'} size={20} />
          <span className="toast__msg">{toast.message}</span>
          {toast.action ? (
            <Button
              size="sm"
              variant="secondary"
              data-testid="toast-action"
              onClick={() => {
                toast.action?.run();
                game.toasts.dismiss(toast.id);
              }}
            >
              {toast.action.label}
            </Button>
          ) : null}
          <IconButton icon="close" size={20} label={t('common.close')} onClick={() => game.toasts.dismiss(toast.id)} />
        </div>
      ))}
    </div>
  );
}

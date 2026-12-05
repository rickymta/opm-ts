import { useEffect, useId, useRef, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n';
import { IconButton } from './IconButton';
import './Dialog.css';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  tone?: 'default' | 'danger';
  testId?: string;
  /** `sheet`: bottom sheet đến hết < 768 (dùng cho BottomSheet); mặc định `dialog` (< 640). */
  variant?: 'dialog' | 'sheet';
  /** Đưa focus vào tiêu đề khi mở. */
  autoFocusTitle?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let scrollLocks = 0;

export function Dialog({ open, onClose, title, children, actions, tone = 'default', testId = 'dialog', variant = 'dialog', autoFocusTitle = false }: DialogProps): ReactElement | null {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    scrollLocks += 1;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    if (panel) {
      const auto = panel.querySelector<HTMLElement>('[data-autofocus]');
      const titleEl = autoFocusTitle ? panel.querySelector<HTMLElement>('.dlg__title') : null;
      const first = titleEl ?? auto ?? panel.querySelector<HTMLElement>(`.dlg__body ${FOCUSABLE}`) ?? panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
      first.focus();
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstEl || !panel.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !panel.contains(active))) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      scrollLocks = Math.max(0, scrollLocks - 1);
      if (scrollLocks === 0) document.body.style.overflow = '';
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="dlg__backdrop anim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={panelRef}
        className={`dlg dlg--${tone} dlg--${variant} anim`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
      >
        <span className="dlg__grab" aria-hidden="true" />
        <header className="dlg__head">
          <h2 id={titleId} className="dlg__title" tabIndex={-1}>{title}</h2>
          <IconButton icon="close" label={t('common.close')} onClick={onClose} />
        </header>
        <div className="dlg__body">{children}</div>
        {actions ? <footer className="dlg__actions">{actions}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

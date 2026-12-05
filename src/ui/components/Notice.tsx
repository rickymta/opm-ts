import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from '../art/Icon';
import './Notice.css';

export type NoticeTone = 'info' | 'amber' | 'danger' | 'ok';

export interface NoticeProps {
  tone?: NoticeTone;
  icon?: IconName;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Bật vùng live: `status` (danger → `alert`). */
  live?: boolean;
  className?: string;
  testId?: string;
}

const DEFAULT_ICON: Record<NoticeTone, IconName> = { info: 'flag', amber: 'warning', danger: 'warning', ok: 'check' };

/** Thông báo nội tuyến: nền nhạt 16 %, vạch trái 3px, chữ luôn `--text`. */
export function Notice({ tone = 'info', icon, title, children, actions, live = false, className, testId }: NoticeProps): ReactElement {
  const role = live ? (tone === 'danger' ? 'alert' : 'status') : undefined;
  return (
    <div className={`notice notice--${tone}${className ? ` ${className}` : ''}`} role={role} data-testid={testId}>
      <Icon name={icon ?? DEFAULT_ICON[tone]} size={18} className="notice__icon" />
      <div className="notice__main">
        {title !== undefined ? <p className="notice__title">{title}</p> : null}
        {children !== undefined && children !== null ? <div className="notice__body">{children}</div> : null}
      </div>
      {actions ? <div className="notice__actions">{actions}</div> : null}
    </div>
  );
}

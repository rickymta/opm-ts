import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from '../art/Icon';
import './EmptyState.css';

export function EmptyState({ icon = 'info', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }): ReactElement {
  return (
    <div className="empty">
      <Icon name={icon} size={32} />
      <p className="empty__title">{title}</p>
      {children ? <p className="empty__text">{children}</p> : null}
      {action}
    </div>
  );
}

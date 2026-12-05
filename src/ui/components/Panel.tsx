import type { ReactElement, ReactNode } from 'react';
import './Panel.css';

export interface PanelProps {
  title?: ReactNode;
  actions?: ReactNode;
  tone?: 'default' | 'amber' | 'danger' | 'ok';
  className?: string;
  testId?: string;
  as?: 'section' | 'div' | 'article';
  children?: ReactNode;
}

/** Bề mặt phẳng có tiêu đề (neo nhỏ); tone chỉ đổi vạch trái 3px. */
export function Panel({ title, actions, tone = 'default', className, testId, as = 'section', children }: PanelProps): ReactElement {
  const Tag = as;
  return (
    <Tag className={`panel panel--${tone}${className ? ` ${className}` : ''}`} data-testid={testId}>
      {title !== undefined || actions !== undefined ? (
        <header className="panel__head">
          {title !== undefined ? <h2 className="panel__title">{title}</h2> : <span />}
          {actions !== undefined ? <div className="panel__actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className="panel__body">{children}</div>
    </Tag>
  );
}

import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from '../art/Icon';
import './Tag.css';

export type TagTone = 'default' | 'signal' | 'amber' | 'danger' | 'ok' | 'ally' | 'enemy';

export interface TagProps {
  tone?: TagTone;
  children: ReactNode;
  title?: string;
  className?: string;
  testId?: string;
}

export function Tag({ tone = 'default', children, title, className, testId }: TagProps): ReactElement {
  return (
    <span className={`tag tag--${tone}${className ? ` ${className}` : ''}`} title={title} data-testid={testId}>
      {children}
    </span>
  );
}

export interface IconTagProps extends TagProps {
  icon: IconName;
}

/** Tag có biểu tượng 12px đứng trước. */
export function IconTag({ icon, children, ...rest }: IconTagProps): ReactElement {
  return (
    <Tag {...rest}>
      <Icon name={icon} size={12} className="tag__icon" />
      {children}
    </Tag>
  );
}

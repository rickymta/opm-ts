import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from '../art/Icon';
import './Stat.css';

export function Stat({ label, value, icon, testId }: { label: string; value: ReactNode; icon?: IconName; testId?: string }): ReactElement {
  return (
    <div className="stat" data-testid={testId}>
      <span className="stat__label">
        {icon ? <Icon name={icon} size={14} /> : null}
        {label}
      </span>
      <span className="stat__value num">{value}</span>
    </div>
  );
}

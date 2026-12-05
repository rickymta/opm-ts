import type { ReactElement } from 'react';
import { t } from '../../i18n';
import { Icon } from '../art/Icon';
import './ResourceChip.css';

export interface ResourceChipProps {
  kind: 'materials' | 'tokens';
  value: number;
  delta?: number;
  testId?: string;
  className?: string;
}

export function ResourceChip({ kind, value, delta, testId, className }: ResourceChipProps): ReactElement {
  const label = t(kind === 'materials' ? 'res.materials' : 'res.tokens');
  return (
    <span className={`reschip reschip--${kind}${className ? ` ${className}` : ''}`} data-testid={testId} title={label}>
      <Icon name={kind} size={16} />
      <span className="reschip__val num">{value}</span>
      {delta ? <span className={`reschip__delta num${delta < 0 ? ' is-neg' : ''}`}>{delta > 0 ? `+${delta}` : delta}</span> : null}
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

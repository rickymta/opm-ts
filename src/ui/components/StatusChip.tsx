import type { ReactElement } from 'react';
import { t } from '../../i18n';
import { NEGATIVE_STATUSES, type StatusId, type StatusInstance } from '../../contracts/battle';
import { Icon } from '../art/Icon';
import './StatusChip.css';

export interface StatusChipProps {
  status: StatusInstance | { id: StatusId; remaining?: number };
  compact?: boolean;
}

export function StatusChip({ status, compact = false }: StatusChipProps): ReactElement {
  const { id } = status;
  const remaining = status.remaining;
  const negative = NEGATIVE_STATUSES.includes(id);
  const value = 'value' in status ? status.value : 0;
  const name = t(`status.${id}.name`);
  const rounds = remaining !== undefined ? t('common.roundsShort', { n: remaining }) : '';
  const desc = t(`status.${id}.desc`, { value });
  return (
    <span
      className={`stchip stchip--${negative ? 'neg' : 'pos'}${compact ? ' stchip--compact' : ''}`}
      title={`${name} — ${desc}`}
      aria-label={compact ? `${name}${rounds ? ` ${rounds}` : ''}` : undefined}
      data-status={id}
    >
      <Icon name={id} size={compact ? 14 : 16} />
      {compact ? null : <span className="stchip__name">{name}</span>}
      {rounds ? <span className="stchip__n num">{rounds}</span> : null}
    </span>
  );
}

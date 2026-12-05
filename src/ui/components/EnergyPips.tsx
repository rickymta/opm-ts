import type { ReactElement } from 'react';
import type { Side } from '../../contracts/battle';
import { t } from '../../i18n';
import { Icon } from '../art/Icon';
import './EnergyPips.css';

export interface EnergyPipsProps {
  value: number;
  cap: number;
  side: Side;
  label: string;
  testId?: string;
  /** Hiện chữ "Sĩ Khí" trước chấm (mặc định true). */
  showLabel?: boolean;
  /** Cỡ chấm: sm 14 / md 16 (mặc định md). */
  size?: 'sm' | 'md';
}

export function EnergyPips({ value, cap, side, label, testId, showLabel = true, size = 'md' }: EnergyPipsProps): ReactElement {
  const pips = Array.from({ length: cap }, (_, i) => i < value);
  return (
    <div
      className={`epips epips--${side} epips--${size}`}
      role="img"
      aria-label={t('a11y.energy', { label, value, cap })}
      data-testid={testId}
    >
      <Icon name="energy" size={size === 'sm' ? 14 : 16} className="epips__icon" />
      {showLabel ? <span className="epips__label" aria-hidden="true">{t('res.energy')}</span> : null}
      <span className="epips__row" aria-hidden="true">
        {pips.map((on, i) => (
          <i key={i} className={`epips__pip${on ? ' is-on' : ''}`} />
        ))}
      </span>
      <span className="epips__text num" aria-hidden="true">{value}/{cap}</span>
    </div>
  );
}

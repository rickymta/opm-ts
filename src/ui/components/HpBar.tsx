import type { ReactElement } from 'react';
import { t } from '../../i18n';
import { Icon } from '../art/Icon';
import './HpBar.css';

export interface HpBarProps {
  hp: number;
  maxHp: number;
  shield: number;
  size?: 'sm' | 'md';
  /** Tên đơn vị (cho aria-label). */
  label: string;
  showText?: boolean;
}

export function HpBar({ hp, maxHp, shield, size = 'md', label, showText = size === 'md' }: HpBarProps): ReactElement {
  const max = Math.max(1, maxHp);
  const hpPct = Math.max(0, Math.min(100, (hp / max) * 100));
  const shPct = Math.max(0, Math.min(100 - 0, (shield / max) * 100));
  const low = hpPct <= 30;
  return (
    <div
      className={`hpbar hpbar--${size}${low ? ' is-low' : ''}`}
      role="img"
      aria-label={t('a11y.hpBar', { name: label, hp, maxHp, shield })}
    >
      <div className="hpbar__track">
        <div className="hpbar__fill anim" style={{ width: `${hpPct}%` }} />
        {shield > 0 ? <div className="hpbar__shield anim" style={{ width: `${Math.min(shPct, hpPct || shPct)}%` }} /> : null}
      </div>
      {low && hp > 0 ? (
        <span className="hpbar__low num" aria-hidden="true">
          <Icon name="warning" size={12} className="hpbar__warn" />
          {Math.round(hpPct)}%
        </span>
      ) : null}
      {showText ? (
        <span className="hpbar__text num" aria-hidden="true">
          {hp}/{maxHp}
          {shield > 0 ? <span className="hpbar__sh"> +{shield}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

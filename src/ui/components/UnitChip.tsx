import type { ReactElement } from 'react';
import type { Side, UnitRole } from '../../contracts/battle';
import { t } from '../../i18n';
import { Portrait } from '../art/Portrait';
import { Icon } from '../art/Icon';
import './UnitChip.css';

export interface UnitChipProps {
  defId: string;
  nameKey: string;
  level?: number;
  role?: UnitRole;
  side?: Side;
  boss?: boolean;
  size?: 'sm' | 'md';
}

export function UnitChip({ defId, nameKey, level, role, side, boss, size = 'md' }: UnitChipProps): ReactElement {
  return (
    <span className={`unitchip unitchip--${size}${side ? ` unitchip--${side}` : ''}${boss ? ' unitchip--boss' : ''}`}>
      <Portrait defId={defId} size={size === 'sm' ? 'sm' : 'md'} side={side} boss={boss} />
      <span className="unitchip__txt">
        <span className="unitchip__name">{t(nameKey)}</span>
        <span className="unitchip__meta">
          {role ? <Icon name={role} size={12} title={t(`role.${role}`)} /> : null}
          {boss ? <span className="unitchip__boss">{t('common.boss')}</span> : null}
          {level !== undefined ? <span className="num">{t('common.levelShort', { level })}</span> : null}
        </span>
      </span>
    </span>
  );
}

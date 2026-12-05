import type { ReactElement } from 'react';
import { t } from '../../i18n';
import type { UnitRole } from '../../contracts/battle';
import { Icon } from '../art/Icon';
import './RoleBadge.css';

export function RoleBadge({ role }: { role: UnitRole }): ReactElement {
  return (
    <span className="role">
      <Icon name={role} size={14} />
      {t(`role.${role}`)}
    </span>
  );
}

/**
 * Phần dùng chung của tab NHẬT KÝ cho cảnh và màn đáp ứng: biểu tượng theo loại sự kiện.
 */
import type { ReactElement } from 'react';
import type { GuildLogKind } from '../../../../../contracts/guild';
import { Icon } from '../../_shared/platform';
import type { IconName } from '../../_shared/platform';

export const LOG_ICON: Record<GuildLogKind, IconName> = {
  created: 'flag',
  joined: 'plus',
  left: 'logout',
  kicked: 'close',
  promoted: 'star',
  demoted: 'minus',
  leaderTransferred: 'shield',
  noticeEdited: 'book',
  settingsChanged: 'settings',
  donated: 'materials',
  levelUp: 'chevronUp',
  bossDefeated: 'skull',
  bossSpawned: 'boss',
};

export function LogIcon({ kind, size = 22 }: { kind: GuildLogKind; size?: number }): ReactElement {
  return <Icon name={LOG_ICON[kind]} size={size} />;
}

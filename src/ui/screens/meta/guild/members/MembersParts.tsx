/**
 * Phần dùng chung của tab THÀNH VIÊN cho cảnh và màn đáp ứng: hộp xác nhận (phong / thôi chức / mời rời / trao quyền / rời / giải tán)
 * với testid của đặc tả (`guild-confirm`, `guild-confirm-ok`) và biểu tượng vai trò.
 */
import type { ReactElement } from 'react';
import type { GuildRole } from '../../../../../contracts/guild';
import { ConfirmDialog, Icon } from '../../_shared/platform';
import type { IconName } from '../../_shared/platform';
import type { MembersController } from './useMembersController';

export const ROLE_ICON: Record<GuildRole, IconName> = { leader: 'star', officer: 'shield', member: 'user' };

export function RoleIcon({ role, size = 18 }: { role: GuildRole; size?: number }): ReactElement {
  return <Icon name={ROLE_ICON[role]} size={size} />;
}

export function MemberConfirm({ c }: { c: MembersController }): ReactElement {
  const pending = c.confirm;
  return (
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ''}
      message={pending?.message ?? ''}
      confirmLabel={pending?.confirmLabel ?? ''}
      tone={pending?.danger ? 'danger' : 'default'}
      busy={c.confirmBusy}
      onConfirm={() => void c.runConfirm()}
      onCancel={c.cancelConfirm}
      testId="guild-confirm"
      confirmTestId="guild-confirm-ok"
    />
  );
}

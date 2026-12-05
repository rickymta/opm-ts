/**
 * Tab THÀNH VIÊN trên màn đáp ứng: danh sách thẻ (chạm một thành viên mở chi tiết ở BottomSheet kèm thao tác theo quyền),
 * khối quản lý bang (mở/đóng, rời bang, giải tán). CÙNG controller với `MembersScene`; vùng chạm ≥ 44px, không cuộn ngang (360px).
 */
import { useId, useState } from 'react';
import type { ReactElement } from 'react';
import { BottomSheet, Button, Panel, t } from '../../_shared/platform';
import { GuildSwitch } from '../hall/GuildSwitch';
import { MemberConfirm, RoleIcon } from './MembersParts';
import { useMembersController } from './useMembersController';
import type { MembersController } from './useMembersController';
import './MembersScreen.css';

function SheetBody({ c }: { c: MembersController }): ReactElement {
  const sel = c.selected;
  const row = c.selectedRow;
  return (
    <div className="gm-r-detail" data-testid="guild-member-detail" data-user={sel?.userId}>
      {sel && row ? (
        <>
          <p className="gm-r-detail__chips">
            <span className={`gm-r-chip gm-r-chip--${sel.role}`}><RoleIcon role={sel.role} size={16} />{row.roleLabel}</span>
            {row.isMe ? <span className="gm-r-chip gm-r-chip--you">{t('guild.members.you')}</span> : null}
          </p>
          <dl className="gm-r-stats">
            <div><dt>{t('guild.members.col.contribution')}</dt><dd>{row.contributionText}</dd></div>
            <div><dt>{t('guild.members.col.active')}</dt><dd>{row.activityText}</dd></div>
            <div><dt>{t('guild.members.col.today')}</dt><dd>{row.donatedText} · {row.raidsText}</dd></div>
          </dl>
        </>
      ) : null}
      {c.reason ? <p className="gm-r-reason" data-testid="guild-member-reason">{c.reason}</p> : null}
      {c.memberError ? <p className="gm-r-error" role="alert" data-testid="guild-action-error">{c.memberError}</p> : null}
    </div>
  );
}

export function MembersScreen(): ReactElement {
  const c = useMembersController();
  const switchId = useId();
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  // Hộp thoại không lồng nhau: khi mở xác nhận thì sheet ẩn; huỷ xác nhận → sheet hiện lại; xong việc (chọn đã đổi) → đóng.
  const sheetOpen = sheetFor !== null && sheetFor === c.selectedId && c.confirm === null;
  return (
    <div className="gm-rpage" data-testid="guild-members-page">
      <Panel title={c.titleText}>
        <ul className="gm-r-rows" data-testid="guild-members" aria-label={t('guild.members.list')}>
          {c.rows.map((row) => (
            <li key={row.member.userId}>
              <button
                type="button"
                className="gm-r-row"
                data-role={row.member.role}
                data-me={row.isMe || undefined}
                aria-current={row.member.userId === c.selectedId ? 'true' : undefined}
                onClick={() => {
                  c.select(row.member.userId);
                  setSheetFor(row.member.userId);
                }}
                data-testid={`guild-member-${row.member.userId}`}
              >
                <span className="gm-r-row__top">
                  <span className={`gm-r-chip gm-r-chip--${row.member.role}`}><RoleIcon role={row.member.role} size={16} />{row.roleLabel}</span>
                  {row.isMe ? <span className="gm-r-chip gm-r-chip--you">{t('guild.members.you')}</span> : null}
                  <span className="gm-r-row__num">{row.contributionText}</span>
                </span>
                <span className="gm-r-row__name">{row.member.username}</span>
                <span className="gm-r-row__meta">
                  <span>{row.donatedText}</span>
                  <span>{row.raidsText}</span>
                  <span>{row.activityText}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={t('guild.members.manage')}>
        {c.canManage ? (
          <div className="gm-r-switch">
            <span id={switchId}>{t('guild.open.label')}</span>
            <GuildSwitch layout="page" checked={c.hall.open} busy={c.openToggle.busy} labelledBy={switchId} onLabel={t('guild.open.on')} offLabel={t('guild.open.off')} onChange={(next) => void c.openToggle.setOpen(next)} testId="guild-open-switch" />
          </div>
        ) : null}
        {c.openToggle.error ? <p className="gm-r-error" role="alert" data-testid="guild-action-error">{c.openToggle.error}</p> : null}
        {c.exit === 'disband' ? (
          <>
            <p className="gm-r-note" data-testid="guild-leave-reason">{c.leaderAloneText}</p>
            <Button variant="danger" icon="trash" block busy={c.exitBusy} onClick={c.askDisband} data-testid="guild-disband">{t('guild.disband')}</Button>
          </>
        ) : (
          <>
            <Button
              variant="danger"
              icon="logout"
              block
              busy={c.exitBusy}
              disabled={c.exit === 'leaderBlocked'}
              onClick={c.askLeave}
              data-testid="guild-leave"
            >
              {t('guild.leave')}
            </Button>
            {c.exit === 'leaderBlocked' ? <p className="gm-r-note" data-testid="guild-leave-reason">{c.leaderBlockedText}</p> : null}
          </>
        )}
        {c.exitError ? <p className="gm-r-error" role="alert" data-testid="guild-action-error">{c.exitError}</p> : null}
      </Panel>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetFor(null)}
        title={c.selected?.username ?? t('guild.members.detail.title')}
        testId="guild-member-sheet"
        footer={
          c.actions.length > 0 ? (
            <>
              {c.actions.map((a) => (
                <Button
                  key={a.action}
                  variant={a.danger ? 'danger' : 'secondary'}
                  block
                  disabled={a.blocked}
                  busy={c.memberBusy}
                  onClick={() => c.askMember(a.action)}
                  data-testid={`guild-member-${a.action}`}
                >
                  {a.label}
                </Button>
              ))}
            </>
          ) : undefined
        }
      >
        <SheetBody c={c} />
      </BottomSheet>
      <MemberConfirm c={c} />
    </div>
  );
}

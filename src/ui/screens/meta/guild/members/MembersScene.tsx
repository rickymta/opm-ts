/**
 * Tab THÀNH VIÊN trên "cửa sổ game" (`guild-panel-members`; toạ độ theo đặc tả 6.4): danh sách thành viên (trái), chi tiết + thao tác
 * theo quyền (phải trên, giấy), quản lý bang / rời bang (phải dưới). Không có nút chính (chủ ý: quản lý không phải việc mời gọi).
 * Logic dùng chung với màn đáp ứng qua `useMembersController`; ở đây chỉ VẼ. Tên người chơi chỉ là node văn bản.
 */
import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { useScrollFade } from '../../../../stage';
import { Icon, t } from '../../_shared/platform';
import { GuildSwitch } from '../hall/GuildSwitch';
import { MemberConfirm, RoleIcon } from './MembersParts';
import { useMembersController } from './useMembersController';
import type { MembersController } from './useMembersController';
import './MembersScene.css';

function MemberList({ c }: { c: MembersController }): ReactElement {
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const overflow = useScrollFade(scrollRef, c.rows.length);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    let next = -1;
    if (e.key === 'ArrowDown') next = Math.min(c.rows.length - 1, index + 1);
    else if (e.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = c.rows.length - 1;
    if (next < 0 || next === index) return;
    e.preventDefault();
    const target = c.rows[next]!.member.userId;
    c.select(target);
    document.querySelector<HTMLButtonElement>(`[data-testid="guild-member-${target}"]`)?.focus();
  };
  return (
    <section className="gm-list st-frame st-frame--dark st-frame--sm" aria-labelledby={titleId}>
      <h2 className="st-h2 st-h2--rule" id={titleId}>{c.titleText}</h2>
      <div className="gm-cols" aria-hidden="true">
        <span>{t('guild.members.col.role')}</span>
        <span>{t('guild.members.col.name')}</span>
        <span className="gm-cols__num">{t('guild.members.col.contribution')}</span>
        <span>{t('guild.members.col.today')}</span>
        <span>{t('guild.members.col.active')}</span>
      </div>
      <div
        className="gm-scroll st-scroll st-scroll--fade"
        ref={scrollRef}
        tabIndex={overflow ? 0 : undefined}
        role={overflow ? 'region' : undefined}
        aria-label={overflow ? t('guild.members.list') : undefined}
      >
        <ul className="gm-rows" data-testid="guild-members" aria-label={t('guild.members.list')}>
          {c.rows.map((row, index) => (
            <li key={row.member.userId}>
              <button
                type="button"
                className="st-row gm-row"
                data-role={row.member.role}
                data-me={row.isMe || undefined}
                aria-current={row.member.userId === c.selectedId ? 'true' : undefined}
                tabIndex={row.member.userId === c.selectedId ? 0 : -1}
                onClick={() => c.select(row.member.userId)}
                onKeyDown={(e) => onKey(e, index)}
                data-testid={`guild-member-${row.member.userId}`}
              >
                <span className={`st-chip gm-role gm-role--${row.member.role}`}><RoleIcon role={row.member.role} />{row.roleLabel}</span>
                <span className="gm-name">
                  <span className={`gm-name__text${[...row.member.username].length > 14 ? ' gm-name__text--long' : ''}`}>{row.member.username}</span>
                  {row.isMe ? <span className="st-chip st-chip--brass">{t('guild.members.you')}</span> : null}
                </span>
                <span className="gm-num">{row.contributionText}</span>
                <span className="gm-today">
                  <span className={row.member.donatedToday ? 'is-yes' : 'is-no'}>
                    <Icon name={row.member.donatedToday ? 'check' : 'minus'} size={18} />{row.donatedText}
                  </span>
                  <span>{row.raidsText}</span>
                </span>
                <span className="gm-active">{row.activityText}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Detail({ c }: { c: MembersController }): ReactElement {
  const titleId = useId();
  const sel = c.selected;
  const row = c.selectedRow;
  return (
    <aside className="gm-detail st-frame st-frame--paper" aria-labelledby={titleId} data-testid="guild-member-detail" data-user={sel?.userId}>
      <header className="gm-detail__head">
        {sel && row ? (
          <>
            <h2 className="gm-detail__name" id={titleId} data-testid="guild-member-detail-name">{sel.username}</h2>
            <p className="gm-detail__chips">
              <span className={`st-chip gm-role gm-role--${sel.role}`}><RoleIcon role={sel.role} />{row.roleLabel}</span>
              {row.isMe ? <span className="st-chip st-chip--brass">{t('guild.members.you')}</span> : null}
            </p>
          </>
        ) : <h2 className="gm-detail__name" id={titleId}>{t('guild.members.detail.title')}</h2>}
      </header>
      <div className="gm-detail__body">
        {sel && row ? (
          <>
            <p className="st-stat"><span className="st-stat__label">{t('guild.members.col.contribution')}</span><span className="st-stat__value">{row.contributionText}</span></p>
            <p className="st-stat"><span className="st-stat__label">{t('guild.members.col.active')}</span><span className="st-stat__value">{row.activityText}</span></p>
            <p className="st-stat"><span className="st-stat__label">{t('guild.members.col.today')}</span><span className="st-stat__value">{row.donatedText} · {row.raidsText}</span></p>
          </>
        ) : null}
        {c.reason ? <p className="gm-reason" data-testid="guild-member-reason"><Icon name="info" size={20} />{c.reason}</p> : null}
        {c.memberError ? <p className="gm-error" role="alert" data-testid="guild-action-error"><Icon name="warning" size={20} />{c.memberError}</p> : null}
      </div>
      {c.actions.length > 0 ? (
        <footer className="gm-detail__foot">
          {c.actions.map((a) => (
            <button
              key={a.action}
              type="button"
              className={`st-btn st-btn--block${a.danger ? ' st-btn--danger' : ''}`}
              aria-disabled={a.blocked || c.memberBusy || undefined}
              onClick={() => {
                if (!c.memberBusy) c.askMember(a.action);
              }}
              data-testid={`guild-member-${a.action}`}
            >
              {a.label}
            </button>
          ))}
        </footer>
      ) : null}
    </aside>
  );
}

function Manage({ c }: { c: MembersController }): ReactElement {
  const titleId = useId();
  const switchId = useId();
  return (
    <section className="gm-manage st-frame st-frame--dark st-frame--sm" aria-labelledby={titleId}>
      <h2 className="st-h2" id={titleId}>{t('guild.members.manage')}</h2>
      {c.canManage ? (
        <div className="gm-switch">
          <span id={switchId} className="gm-switch__label">{t('guild.open.label')}</span>
          <GuildSwitch
            layout="stage"
            checked={c.hall.open}
            busy={c.openToggle.busy}
            labelledBy={switchId}
            onLabel={t('guild.open.on')}
            offLabel={t('guild.open.off')}
            onChange={(next) => void c.openToggle.setOpen(next)}
            testId="guild-open-switch"
          />
        </div>
      ) : null}
      {c.openToggle.error ? <p className="gm-error" role="alert" data-testid="guild-action-error"><Icon name="warning" size={20} />{c.openToggle.error}</p> : null}
      {c.exit === 'disband' ? (
        <>
          <p className="gm-note" data-testid="guild-leave-reason">{c.leaderAloneText}</p>
          <button type="button" className="st-btn st-btn--danger st-btn--block" aria-disabled={c.exitBusy || undefined} onClick={c.askDisband} data-testid="guild-disband">
            <Icon name="trash" size={20} />{t('guild.disband')}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="st-btn st-btn--danger st-btn--block"
            aria-disabled={c.exit === 'leaderBlocked' || c.exitBusy || undefined}
            onClick={() => {
              if (c.exit === 'leave') c.askLeave();
            }}
            data-testid="guild-leave"
          >
            <Icon name="logout" size={20} />{t('guild.leave')}
          </button>
          {c.exit === 'leaderBlocked' ? <p className="gm-note" data-testid="guild-leave-reason">{c.leaderBlockedText}</p> : null}
        </>
      )}
      {c.exitError ? <p className="gm-error" role="alert" data-testid="guild-action-error"><Icon name="warning" size={20} />{c.exitError}</p> : null}
    </section>
  );
}

export function MembersScene(): ReactElement {
  const c = useMembersController();
  return (
    <>
      <MemberList c={c} />
      <Detail c={c} />
      <Manage c={c} />
      <MemberConfirm c={c} />
    </>
  );
}

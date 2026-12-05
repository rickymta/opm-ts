/**
 * Controller của tab THÀNH VIÊN — MỘT controller cho `MembersScene` và `MembersScreen` (docs/DAC-TA-BANG-HOI.md 2.5, 2.6, 6.4, 6.6).
 * Gồm: danh sách đã sắp (chọn sẵn chính mình), thao tác theo ma trận quyền (phong / thôi chức / mời rời / trao quyền — mỗi cái qua hộp xác nhận),
 * công tắc mở/đóng, rời bang (xác nhận + hạn chờ), giải tán (một mình), lỗi nghiệp vụ tại chỗ (vd. "thành viên đã rời") mà không vỡ danh sách.
 */
import { useState } from 'react';
import { useServerNow } from '../../../../../state/hooks';
import { formatNumber } from '../../_shared/format';
import { t, useAuth, useGame } from '../../_shared/platform';
import { useGuildAction } from '../useGuildAction';
import { useGuildHall } from '../useGuildController';
import { activityText } from '../logic';
import { useOpenToggle } from '../hall/useOpenToggle';
import { canManage, memberActions, officerCount, selfExit, sortMembers } from './logic';
import type { MemberAction, SelfExit } from './logic';

export type ConfirmKind = MemberAction | 'leave' | 'disband';

export interface PendingConfirm {
  kind: ConfirmKind;
  /** Người bị tác động (rỗng với rời / giải tán). */
  userId: string | null;
  name: string;
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
}

export function useMembersController() {
  const game = useGame();
  const ctx = useGuildHall();
  const { hall, personal, config, role } = ctx;
  const now = useServerNow(30_000);
  const myId = useAuth().user?.id ?? null;

  const members = sortMembers(hall.members);
  const [selectedId, setSelectedId] = useState<string | null>(myId);
  // Người đang chọn vừa rời/bị mời: quay về chính mình (không vỡ danh sách).
  const selected = members.find((m) => m.userId === selectedId) ?? members.find((m) => m.userId === myId) ?? members[0] ?? null;

  const memberAction = useGuildAction();
  const exitAction = useGuildAction();
  const openToggle = useOpenToggle();
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const officers = officerCount(members);
  const isSelf = selected !== null && selected.userId === myId;
  const actions = selected
    ? memberActions(role, selected.role, isSelf, officers, config.maxOfficers).map((a) => ({
      action: a.action,
      label: t(`guild.members.${a.action}`),
      danger: a.action === 'kick' || a.action === 'transfer',
      blocked: a.block !== null,
      blockText: a.block === 'officerLimit' ? t('guild.members.officerLimit', { n: config.maxOfficers }) : null,
    }))
    : [];
  const blockedReason = actions.find((a) => a.blockText)?.blockText ?? null;
  const reason = isSelf ? t('guild.members.reason.self') : actions.length === 0 ? t('guild.members.reason.none') : blockedReason;

  const exit: SelfExit = selfExit(role, hall.memberCount);

  const rows = members.map((m) => ({
    member: m,
    isMe: m.userId === myId,
    roleLabel: t(`guild.role.${m.role}`),
    contributionText: formatNumber(m.contributionInGuild),
    donatedText: m.donatedToday ? t('guild.members.donated') : t('guild.members.notDonated'),
    raidsText: t('guild.members.raids', { n: m.raidsToday, max: personal.today.raidsMax }),
    activityText: activityText(m.lastActiveAt, now),
  }));

  const select = (userId: string): void => {
    setSelectedId(userId);
    memberAction.clear();
  };

  const askMember = (action: MemberAction): void => {
    if (!selected) return;
    const found = actions.find((a) => a.action === action);
    if (!found || found.blocked) return;
    memberAction.clear();
    const name = selected.username;
    setConfirm({
      kind: action,
      userId: selected.userId,
      name,
      title: t(`guild.members.${action}`),
      message: action === 'kick'
        ? t('guild.members.confirm.kick', { name, hours: config.kickCooldownHours })
        : t(`guild.members.confirm.${action}`, { name }),
      confirmLabel: t(`guild.members.${action}`),
      danger: action === 'kick' || action === 'transfer',
    });
  };

  const askLeave = (): void => {
    exitAction.clear();
    setConfirm({
      kind: 'leave', userId: null, name: hall.name, title: t('guild.leave'),
      message: t('guild.leave.confirm', { name: hall.name, hours: config.leaveCooldownHours }),
      confirmLabel: t('guild.leave'), danger: true,
    });
  };

  const askDisband = (): void => {
    exitAction.clear();
    setConfirm({
      kind: 'disband', userId: null, name: hall.name, title: t('guild.disband'),
      message: t('guild.disband.confirm', { name: hall.name }),
      confirmLabel: t('guild.disband'), danger: true,
    });
  };

  const cancelConfirm = (): void => {
    if (!memberAction.busy && !exitAction.busy) setConfirm(null);
  };

  const runConfirm = async (): Promise<void> => {
    if (!confirm) return;
    const { kind, userId, name } = confirm;
    if (kind === 'leave' || kind === 'disband') {
      await exitAction.run(
        () => (kind === 'leave' ? game.commands.leaveGuild() : game.commands.disbandGuild()),
        () => game.toasts.push({ kind: 'info', message: kind === 'leave' ? t('guild.left') : t('guild.disband.done', { name }) }),
      );
      setConfirm(null);
      return;
    }
    if (!userId) return;
    const run = {
      promote: () => game.commands.promoteMember(userId),
      demote: () => game.commands.demoteMember(userId),
      kick: () => game.commands.kickMember(userId),
      transfer: () => game.commands.transferLeadership(userId),
    }[kind];
    await memberAction.run(run, () => {
      game.toasts.push({ kind: 'success', message: t(`guild.members.done.${kind}`, { name }) });
      if (kind === 'kick' || kind === 'transfer') setSelectedId(myId);
    });
    // Lỗi (vd. thành viên đã rời) hiện ngay trong khung chi tiết; hộp xác nhận đóng, danh sách vẫn dùng được.
    setConfirm(null);
  };

  return {
    ...ctx,
    myId,
    now,
    rows,
    members,
    selectedId: selected?.userId ?? null,
    select,
    selected,
    isSelf,
    selectedRow: rows.find((r) => r.member.userId === selected?.userId) ?? null,
    actions,
    reason,
    askMember,
    memberBusy: memberAction.busy,
    memberError: memberAction.error,
    // quản lý bang
    canManage: canManage(role),
    openToggle,
    exit,
    askLeave,
    askDisband,
    exitBusy: exitAction.busy,
    exitError: exitAction.error,
    leaderBlockedText: t('guild.leave.leaderBlocked'),
    leaderAloneText: t('guild.members.leaderAlone'),
    // xác nhận
    confirm,
    confirmBusy: memberAction.busy || exitAction.busy,
    cancelConfirm,
    runConfirm,
    titleText: t('guild.members.title', { n: hall.memberCount, max: hall.capacity }),
  };
}

export type MembersController = ReturnType<typeof useMembersController>;

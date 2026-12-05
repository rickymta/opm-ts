/**
 * Hàm THUẦN của tab THÀNH VIÊN (docs/DAC-TA-BANG-HOI.md 2.5, 2.6): sắp xếp, ma trận quyền, rời / giải tán.
 * Không React, không store.
 */
import type { GuildMemberView, GuildRole } from '../../../../../contracts/guild';

export type MemberAction = 'promote' | 'demote' | 'kick' | 'transfer';
export type ActionBlock = 'officerLimit' | null;

export interface MemberActionState {
  action: MemberAction;
  /** Lý do khoá (nút vẫn hiện, `aria-disabled`); null = bấm được. */
  block: ActionBlock;
}

const ROLE_ORDER: Record<GuildRole, number> = { leader: 0, officer: 1, member: 2 };

/** Sắp: Thuyền trưởng → Phó bang → Thành viên, rồi cống hiến giảm dần, rồi vào bang sớm hơn trước. */
export function sortMembers(members: readonly GuildMemberView[]): GuildMemberView[] {
  return [...members].sort((a, b) =>
    ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
    || b.contributionInGuild - a.contributionInGuild
    || Date.parse(a.joinedAt) - Date.parse(b.joinedAt)
    || a.username.localeCompare(b.username));
}

/**
 * Thao tác người xem được làm với một thành viên (ma trận 2.6): chỉ trả những nút ĐƯỢC PHÉP hiện.
 * Thuyền trưởng: Phong (Thành viên; khoá khi đủ Phó bang), Thôi chức (Phó bang), Mời rời, Trao quyền. Phó bang: Mời rời Thành viên. Thành viên: không.
 * Chính mình / mục tiêu lạ: không.
 */
export function memberActions(
  viewer: GuildRole,
  target: GuildRole,
  isSelf: boolean,
  officerCount: number,
  maxOfficers: number,
): MemberActionState[] {
  if (isSelf) return [];
  if (viewer === 'leader') {
    if (target === 'leader') return [];
    const out: MemberActionState[] = [];
    if (target === 'member') out.push({ action: 'promote', block: officerCount >= maxOfficers ? 'officerLimit' : null });
    if (target === 'officer') out.push({ action: 'demote', block: null });
    out.push({ action: 'kick', block: null }, { action: 'transfer', block: null });
    return out;
  }
  if (viewer === 'officer' && target === 'member') return [{ action: 'kick', block: null }];
  return [];
}

/** Ai được sửa bảng tin / mở-đóng nhận người (Thuyền trưởng + Phó bang). */
export function canManage(role: GuildRole): boolean {
  return role === 'leader' || role === 'officer';
}

/** Ai được sửa khẩu hiệu / huy hiệu (chỉ Thuyền trưởng). */
export function canEditSettings(role: GuildRole): boolean {
  return role === 'leader';
}

export type SelfExit = 'leave' | 'leaderBlocked' | 'disband';

/** Nút rời bang của chính mình: Thuyền trưởng còn người khác → khoá (phải trao quyền); một mình → Giải tán; còn lại → Rời. */
export function selfExit(role: GuildRole, memberCount: number): SelfExit {
  if (role !== 'leader') return 'leave';
  return memberCount > 1 ? 'leaderBlocked' : 'disband';
}

/** Số Phó bang hiện có. */
export function officerCount(members: readonly Pick<GuildMemberView, 'role'>[]): number {
  return members.filter((m) => m.role === 'officer').length;
}

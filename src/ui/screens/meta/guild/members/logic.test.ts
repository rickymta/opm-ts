import { describe, expect, it } from 'vitest';
import type { GuildMemberView } from '../../../../../contracts/guild';
import { canEditSettings, canManage, memberActions, officerCount, selfExit, sortMembers } from './logic';

const member = (userId: string, role: GuildMemberView['role'], contribution: number, joinedAt = '2026-11-01T00:00:00.000Z'): GuildMemberView => ({
  userId, username: userId, role, joinedAt, lastActiveAt: joinedAt, contributionInGuild: contribution, donatedToday: false, raidsToday: 0,
});

describe('sortMembers', () => {
  it('vai trò, rồi cống hiến giảm dần, rồi vào sớm trước', () => {
    const sorted = sortMembers([
      member('m1', 'member', 5),
      member('o1', 'officer', 1),
      member('m2', 'member', 50),
      member('l', 'leader', 0),
      member('m3', 'member', 5, '2026-10-01T00:00:00.000Z'),
    ]);
    expect(sorted.map((m) => m.userId)).toEqual(['l', 'o1', 'm2', 'm3', 'm1']);
  });
  it('không đổi mảng gốc', () => {
    const src = [member('a', 'member', 1), member('b', 'leader', 0)];
    sortMembers(src);
    expect(src[0]!.userId).toBe('a');
  });
});

describe('memberActions (ma trận 2.6)', () => {
  const names = (list: ReturnType<typeof memberActions>): string[] => list.map((a) => a.action);
  it('Thuyền trưởng: Thành viên → phong, mời rời, trao quyền', () => {
    expect(names(memberActions('leader', 'member', false, 0, 3))).toEqual(['promote', 'kick', 'transfer']);
  });
  it('Thuyền trưởng: Phó bang → thôi chức, mời rời, trao quyền', () => {
    expect(names(memberActions('leader', 'officer', false, 1, 3))).toEqual(['demote', 'kick', 'transfer']);
  });
  it('đủ Phó bang thì "Phong" bị khoá kèm lý do', () => {
    expect(memberActions('leader', 'member', false, 3, 3)[0]).toEqual({ action: 'promote', block: 'officerLimit' });
    expect(memberActions('leader', 'member', false, 2, 3)[0]).toEqual({ action: 'promote', block: null });
  });
  it('Phó bang chỉ mời rời Thành viên', () => {
    expect(names(memberActions('officer', 'member', false, 1, 3))).toEqual(['kick']);
    expect(memberActions('officer', 'officer', false, 1, 3)).toEqual([]);
    expect(memberActions('officer', 'leader', false, 1, 3)).toEqual([]);
  });
  it('Thành viên không có thao tác; không ai tự tác động lên mình', () => {
    for (const target of ['member', 'officer', 'leader'] as const) expect(memberActions('member', target, false, 0, 3)).toEqual([]);
    for (const viewer of ['member', 'officer', 'leader'] as const) expect(memberActions(viewer, viewer, true, 0, 3)).toEqual([]);
  });
});

describe('quyền chung / rời bang', () => {
  it('sửa bảng tin + mở-đóng: Thuyền trưởng và Phó bang; khẩu hiệu/huy hiệu: chỉ Thuyền trưởng', () => {
    expect([canManage('leader'), canManage('officer'), canManage('member')]).toEqual([true, true, false]);
    expect([canEditSettings('leader'), canEditSettings('officer'), canEditSettings('member')]).toEqual([true, false, false]);
  });
  it('rời / bị khoá / giải tán', () => {
    expect(selfExit('member', 10)).toBe('leave');
    expect(selfExit('officer', 1)).toBe('leave');
    expect(selfExit('leader', 5)).toBe('leaderBlocked');
    expect(selfExit('leader', 1)).toBe('disband');
  });
  it('đếm Phó bang', () => {
    expect(officerCount([member('a', 'officer', 0), member('b', 'member', 0), member('c', 'officer', 0)])).toBe(2);
  });
});

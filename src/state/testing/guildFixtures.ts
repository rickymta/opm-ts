/** Dữ liệu mẫu `GuildView` cho test (store, logic, controller). Mọi trường có giá trị hợp lệ; ghi đè bằng `overrides`. */
import type { GuildHallView, GuildLogEntry, GuildMemberView, GuildPersonalView, GuildView } from '../../contracts/guild';

export const T0 = '2026-12-01T10:00:00.000Z';

export function member(over: Partial<GuildMemberView> = {}): GuildMemberView {
  return {
    userId: 'u1', username: 'bao_cat', role: 'member', joinedAt: T0, lastActiveAt: T0, contributionInGuild: 0, donatedToday: false, raidsToday: 0,
    ...over,
  };
}

export function logEntry(id: number, over: Partial<GuildLogEntry> = {}): GuildLogEntry {
  return { id, kind: 'donated', at: T0, actorName: 'bao_cat', targetName: null, params: { tier: 'small' }, ...over };
}

export function hall(over: Partial<GuildHallView> = {}): GuildHallView {
  return {
    id: 'g1', revision: 1, name: 'Hải Âu', emblemId: 'hai_au', motto: '', notice: '', noticeEditedAt: null, noticeEditedBy: null, open: true,
    level: 1, xp: 0, levelXp: 0, nextLevelXp: 1000, capacity: 15, memberCount: 1, createdAt: T0,
    members: [member({ userId: 'me', username: 'me', role: 'leader' })], log: [], logHasMore: false,
    boss: {
      id: 'b1', bossId: 'gb_ham_sat', tier: 1, cycle: 1, hpMax: 60_000, hpLeft: 60_000, spawnedAt: T0, ranking: [], myRank: null,
      myDamageToday: 0, lastDefeated: null,
    },
    today: { donations: 0, raids: 0, damage: 0 },
    ...over,
  };
}

export function personal(over: Partial<GuildPersonalView> = {}): GuildPersonalView {
  return {
    revision: 1, guildId: 'g1', unlocked: true, joinCooldownUntil: null, contribution: 0, role: 'leader', joinedAt: T0,
    today: { stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: null, raidsUsed: 0, raidsMax: 3 },
    quests: [], shop: [], lastRaid: null, claimables: [],
    ...over,
  };
}

/** View của một thành viên (có hall). */
export function memberView(over: Partial<GuildView> = {}): GuildView {
  return {
    serverNow: T0, gameDay: '2026-12-01', nextDailyResetAt: '2026-12-01T22:00:00.000Z', nextWeeklyResetAt: '2026-12-06T22:00:00.000Z',
    personal: personal(), hall: hall(), ...over,
  };
}

/** View của người chưa vào bang (hall = null). */
export function guestView(over: Partial<GuildView> = {}): GuildView {
  return memberView({ personal: personal({ revision: 0, guildId: null, role: null, joinedAt: null }), hall: null, ...over });
}

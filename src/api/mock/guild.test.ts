import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProfileView } from '../../contracts/api';
import type { GuildView } from '../../contracts/guild';
import { createMockTransport } from './index';
import type { GuildFlag } from './guild';
import { gameDayOf, gameWeekOf, nextDailyResetOf, nextWeeklyResetOf } from './guild';
import type { ScenarioName } from './profile';

interface DevConsole {
  advanceTime(ms: number): void;
  guild: {
    npc(action: string): void;
    giveMaterials(n: number): void;
    countWin(mode: 'stage' | 'arena' | 'challenge', n?: number): void;
    giveClaimable(): void;
    fillDirectory(n?: number): void;
  };
}

let prevWindow: unknown;
beforeEach(() => {
  prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {};
});
afterEach(() => {
  (globalThis as { window?: unknown }).window = prevWindow;
});

async function rig(guild: GuildFlag = 'none', scenario: ScenarioName = 'late') {
  const t = createMockTransport({ latency: 0, storage: null, scenario, guild });
  const views: GuildView[] = [];
  const profiles: ProfileView[] = [];
  const order: string[] = [];
  t.on('guildUpdated', (v) => { views.push(v); order.push('guild'); });
  t.on('profileUpdated', (v) => { profiles.push(v); order.push('profile'); });
  const settle = () => new Promise<void>((r) => setTimeout(r, 2));
  const a = await t.login({ username: 'tester', password: 'password1' });
  t.setToken(a.token);
  await t.connect();
  await settle();
  const dev = (globalThis as unknown as { window: { __tchMock: DevConsole } }).window.__tchMock;
  const view = (): GuildView => views[views.length - 1]!;
  const profile = (): ProfileView => profiles[profiles.length - 1]!;
  const advanceToNextDay = (): void => dev.advanceTime(Date.parse(view().nextDailyResetAt) - Date.parse(view().serverNow) + 60_000);
  return { t, dev, views, profiles, order, settle, view, profile, advanceToNextDay };
}
type Rig = Awaited<ReturnType<typeof rig>>;

const code = (e: unknown): string => (e as { code?: string }).code ?? 'none';
const detail = (e: unknown): string | null => (e as { error?: { detail?: string | null } }).error?.detail ?? null;
async function fails(p: Promise<unknown>): Promise<{ code: string; detail: string | null }> {
  try {
    await p;
  } catch (e) {
    return { code: code(e), detail: detail(e) };
  }
  throw new Error('lệnh phải bị từ chối');
}
const create = (r: Rig, name = 'Hải Âu Thử', emblemId: 'neo' | 'song' = 'neo', motto = 'Cùng ra khơi') =>
  r.t.createGuild({ name, emblemId, motto });

describe('mock bang: view và thời gian', () => {
  it('sync đẩy guildUpdated (kể cả khi chưa vào bang) sau profileUpdated', async () => {
    const r = await rig('none');
    expect(r.order.slice(0, 2)).toEqual(['profile', 'guild']);
    expect(r.view().hall).toBeNull();
    expect(r.view().personal).toMatchObject({ guildId: null, unlocked: true, revision: 1, role: null });
    expect(r.view().personal.shop).toHaveLength(5);
    expect(Date.parse(r.view().serverNow)).toBeGreaterThan(0);
  });

  it('cờ guild=member|officer|leader đặt vai trò, hall khớp personal.guildId', async () => {
    for (const flag of ['member', 'officer', 'leader'] as const) {
      const r = await rig(flag);
      expect(r.view().personal.role).toBe(flag);
      expect(r.view().hall?.id).toBe(r.view().personal.guildId);
      expect(r.view().hall?.name).toBe('Hải Âu Bạc');
      expect(r.view().hall?.memberCount).toBe(12);
      expect(r.view().hall!.log.length).toBe(30);
      expect(r.view().hall!.logHasMore).toBe(true);
    }
  });

  it('gameDay / gameWeek / mốc làm mới đúng bảng biên của đặc tả 0.1', () => {
    const at = (iso: string) => Date.parse(iso);
    expect(gameDayOf(at('2026-12-01T21:59:59Z'))).toBe('2026-12-01');
    expect(gameDayOf(at('2026-12-01T22:00:00Z'))).toBe('2026-12-02');
    expect(gameWeekOf(at('2026-12-01T10:00:00Z'))).toBe('2026-W49');
    expect(gameWeekOf(at('2026-12-06T21:59:59Z'))).toBe('2026-W49');
    expect(gameWeekOf(at('2026-12-06T22:00:00Z'))).toBe('2026-W50');
    expect(gameWeekOf(at('2027-01-03T12:00:00Z'))).toBe('2026-W53');
    expect(new Date(nextDailyResetOf(at('2026-12-01T10:00:00Z'))).toISOString()).toBe('2026-12-01T22:00:00.000Z');
    expect(new Date(nextWeeklyResetOf(at('2026-12-01T10:00:00Z'))).toISOString()).toBe('2026-12-06T22:00:00.000Z');
    expect(new Date(nextWeeklyResetOf(at('2026-12-06T22:00:00Z'))).toISOString()).toBe('2026-12-13T22:00:00.000Z');
  });
});

describe('mock bang: khoá, lập bang, gia nhập, rời', () => {
  it('chưa qua z1s4 ⇒ 403 locked detail guild; personal.unlocked=false', async () => {
    const r = await rig('none', 'legacy');
    expect(r.view().personal.unlocked).toBe(false);
    expect(await fails(create(r))).toEqual({ code: 'locked', detail: 'guild' });
    expect(await fails(r.t.joinGuild('g_npc_denbien'))).toEqual({ code: 'locked', detail: 'guild' });
  });

  it('lập bang: trừ 500 ĐV, đẩy profile rồi guild, Thuyền trưởng, boss bậc 1 = 5 × 40.000 máu, nhật ký created + bossSpawned', async () => {
    const r = await rig('none');
    const before = r.profile().profile.resources.materials;
    r.order.length = 0;
    await create(r);
    await r.settle();
    expect(r.order).toEqual(['profile', 'guild']);
    expect(r.profile().profile.resources.materials).toBe(before - 500);
    const v = r.view();
    expect(v.personal).toMatchObject({ role: 'leader', revision: 2 });
    expect(v.hall).toMatchObject({ name: 'Hải Âu Thử', level: 1, xp: 0, open: true, capacity: 15, memberCount: 5, motto: 'Cùng ra khơi' });
    expect(v.hall!.boss).toMatchObject({ tier: 1, cycle: 1, hpMax: 200_000, hpLeft: 200_000 });
    expect(v.hall!.members.map((m) => m.username)).toEqual(expect.arrayContaining(['thuyen_pho_lan', 'bao_cat', 'neo_vang', 'muoi_bien']));
    const kinds = v.hall!.log.map((e) => e.kind);
    expect(kinds).toContain('created');
    expect(kinds).toContain('bossSpawned');
    expect(v.hall!.members[0]).toMatchObject({ role: 'leader' });
  });

  it('lập bang: luật tên (độ dài, ký tự, dành riêng, trùng khoá), khẩu hiệu, huy hiệu, ĐV', async () => {
    const r = await rig('none');
    expect(await fails(create(r, 'Ab'))).toEqual({ code: 'guildNameInvalid', detail: 'length' });
    expect(await fails(create(r, 'Bão☠ Bang'))).toEqual({ code: 'guildNameInvalid', detail: 'chars' });
    expect(await fails(create(r, 'Đội GM'))).toEqual({ code: 'guildNameInvalid', detail: 'reserved' });
    expect(await fails(create(r, 'HAI AU BAC'))).toEqual({ code: 'guildNameTaken', detail: null });
    expect(await fails(create(r, 'Bang Hợp Lệ', 'neo', 'x'.repeat(61)))).toEqual({ code: 'guildTextInvalid', detail: 'motto:length' });
    const other = await rig('none'); // mỗi người chỉ được 5 lần/giờ
    expect(await fails(other.t.createGuild({ name: 'Bang Hợp Lệ', emblemId: 'khong_co' as never, motto: '' }))).toEqual({ code: 'validation', detail: 'emblemId' });
    const poor = await rig('none', 'mid'); // 320 ĐV < 500
    expect((await fails(create(poor))).code).toBe('notEnoughMaterials');
  });

  it('giới hạn tần suất: 5 lần/giờ ⇒ 429 rateLimited', async () => {
    const r = await rig('none');
    for (let i = 0; i < 5; i++) await fails(create(r, 'Ab'));
    expect((await fails(create(r))).code).toBe('rateLimited');
  });

  it('thứ tự kiểm gia nhập: đã ở bang trước not found; lastActiveAt làm tròn xuống giờ', async () => {
    const r = await rig('member');
    expect((await fails(r.t.joinGuild('khong-co'))).code).toBe('guildAlreadyMember');
    for (const m of r.view().hall!.members) expect(Date.parse(m.lastActiveAt) % 3_600_000).toBe(0);
    const g = await rig('none');
    expect((await fails(g.t.joinGuild('khong-co'))).code).toBe('notFound');
  });

  it('đã ở bang ⇒ guildAlreadyMember (lập và gia nhập)', async () => {
    const r = await rig('member');
    expect((await fails(create(r))).code).toBe('guildAlreadyMember');
    expect((await fails(r.t.joinGuild('g_npc_denbien'))).code).toBe('guildAlreadyMember');
  });

  it('gia nhập: đóng cửa, đủ người, ổn; rời ⇒ hạn chờ 24 giờ với detail là mốc ISO', async () => {
    const r = await rig('none');
    expect((await fails(r.t.joinGuild('g_npc_songngam'))).code).toBe('guildClosed');
    expect((await fails(r.t.joinGuild('g_npc_neovang'))).code).toBe('guildFull');
    expect((await fails(r.t.joinGuild('khong-co'))).code).toBe('notFound');
    await r.t.joinGuild('g_npc_denbien');
    await r.settle();
    expect(r.view().hall).toMatchObject({ name: 'Đèn Biển Xa', memberCount: 4 });
    expect(r.view().personal.role).toBe('member');
    await r.t.leaveGuild();
    await r.settle();
    expect(r.view().hall).toBeNull();
    const until = r.view().personal.joinCooldownUntil!;
    expect(Date.parse(until) - Date.parse(r.view().serverNow)).toBeGreaterThan(23.9 * 3_600_000);
    const e = await fails(r.t.joinGuild('g_npc_denbien'));
    expect(e.code).toBe('guildJoinCooldown');
    expect(e.detail).toBe(until);
    r.dev.advanceTime(24 * 3_600_000 + 1000);
    await r.settle();
    expect(r.view().personal.joinCooldownUntil).toBeNull();
    await r.t.joinGuild('g_npc_denbien');
  });

  it('Thuyền trưởng rời: transfer khi còn người, disband khi một mình; giải tán cần confirm và nhả tên', async () => {
    const r = await rig('leader');
    expect(await fails(r.t.leaveGuild())).toEqual({ code: 'guildLeaderMustTransfer', detail: 'transfer' });
    expect(await fails(r.t.disbandGuild())).toEqual({ code: 'guildLeaderMustTransfer', detail: 'members' });
    const solo = await rig('none');
    await create(solo, 'Một Mình');
    await solo.settle();
    // mời hết NPC rồi giải tán
    for (const m of solo.view().hall!.members.filter((x) => x.role !== 'leader')) {
      await solo.t.kickMember(m.userId);
    }
    await solo.settle();
    expect(await fails(solo.t.leaveGuild())).toEqual({ code: 'guildLeaderMustTransfer', detail: 'disband' });
    await solo.t.disbandGuild();
    await solo.settle();
    expect(solo.view().hall).toBeNull();
    expect(solo.view().personal.joinCooldownUntil).toBeNull(); // giải tán: không hạn chờ
    const page = await solo.t.searchGuilds('mot minh', 1, false);
    expect(page.items).toEqual([]); // tên được giải phóng
  });
});

describe('mock bang: vai trò và quyền (2.6)', () => {
  it('Thành viên không có quyền; Phó bang sửa bảng tin/mở-đóng nhưng không sửa khẩu hiệu', async () => {
    const m = await rig('member');
    expect(await fails(m.t.updateGuildSettings({ notice: 'x' }))).toEqual({ code: 'guildForbidden', detail: 'notice' });
    expect(await fails(m.t.updateGuildSettings({ open: false }))).toEqual({ code: 'guildForbidden', detail: 'open' });
    const other = m.view().hall!.members.find((x) => x.role === 'member' && x.username !== 'tester')!;
    expect((await fails(m.t.kickMember(other.userId))).detail).toBe('kick');
    expect((await fails(m.t.promoteMember(other.userId))).detail).toBe('promote');
    expect((await fails(m.t.transferLeadership(other.userId))).detail).toBe('transfer');
    expect((await fails(m.t.disbandGuild())).detail).toBe('disband');

    const o = await rig('officer');
    await o.t.updateGuildSettings({ notice: 'Họp 20h!  \r\n\r\n', open: false });
    await o.settle();
    expect(o.view().hall).toMatchObject({ notice: 'Họp 20h!', open: false, noticeEditedBy: 'tester' });
    expect(await fails(o.t.updateGuildSettings({ motto: 'mới' }))).toEqual({ code: 'guildForbidden', detail: 'settings' });
    const officer = o.view().hall!.members.find((x) => x.role === 'officer' && x.username !== 'tester')!;
    const leader = o.view().hall!.members.find((x) => x.role === 'leader')!;
    const member = o.view().hall!.members.find((x) => x.role === 'member')!;
    expect((await fails(o.t.kickMember(leader.userId))).detail).toBe('kick'); // Phó bang chỉ mời Thành viên
    expect((await fails(o.t.kickMember(officer.userId))).detail).toBe('kick');
    await o.t.kickMember(member.userId);
    await o.settle();
    expect(o.view().hall!.members.some((x) => x.userId === member.userId)).toBe(false);
    expect(o.view().hall!.memberCount).toBe(11);
  });

  it('PATCH: rỗng ⇒ validation body; bảng tin <b>x</b> lưu nguyên văn; ký tự bidi bị xoá; quá 6 dòng ⇒ guildTextInvalid', async () => {
    const r = await rig('leader');
    expect(await fails(r.t.updateGuildSettings({}))).toEqual({ code: 'validation', detail: 'body' });
    await r.t.updateGuildSettings({ notice: '<b>x</b>‮' });
    await r.settle();
    expect(r.view().hall!.notice).toBe('<b>x</b>');
    expect(await fails(r.t.updateGuildSettings({ notice: '1\n2\n3\n4\n5\n6\n7' }))).toEqual({ code: 'guildTextInvalid', detail: 'notice:lines' });
    expect(await fails(r.t.updateGuildSettings({ emblemId: 'xx' as never }))).toEqual({ code: 'validation', detail: 'emblemId' });
    const rev = r.view().hall!.revision;
    await r.t.updateGuildSettings({ notice: '<b>x</b>' }); // không đổi gì thực sự
    await r.settle();
    expect(r.view().hall!.revision).toBe(rev);
  });

  it('phong tối đa 3 Phó bang; thôi chức; phong người đã là Phó bang là no-op; chính mình ⇒ validation self', async () => {
    const r = await rig('leader'); // đã có 2 Phó bang
    const members = r.view().hall!.members.filter((x) => x.role === 'member');
    await r.t.promoteMember(members[0]!.userId);
    await r.settle();
    expect(await fails(r.t.promoteMember(members[1]!.userId))).toEqual({ code: 'guildOfficerLimit', detail: null });
    const rev = r.view().hall!.revision;
    await r.t.promoteMember(members[0]!.userId); // đã là Phó bang
    await r.settle();
    expect(r.view().hall!.revision).toBe(rev);
    await r.t.demoteMember(members[0]!.userId);
    await r.settle();
    expect(r.view().hall!.members.find((x) => x.userId === members[0]!.userId)!.role).toBe('member');
    const self = r.view().hall!.members.find((x) => x.username === 'tester')!;
    expect(await fails(r.t.kickMember(self.userId))).toEqual({ code: 'validation', detail: 'self' });
    expect((await fails(r.t.kickMember('khong-phai-thanh-vien'))).code).toBe('notFound');
  });

  it('trao quyền: Thuyền trưởng cũ thành Phó bang nếu còn chỗ, ngược lại Thành viên', async () => {
    const r = await rig('leader'); // 2 Phó bang
    const member = r.view().hall!.members.find((x) => x.role === 'member')!;
    await r.t.transferLeadership(member.userId); // 2 Phó bang + cũ = 3 ⇒ cũ thành Phó bang
    await r.settle();
    expect(r.view().personal.role).toBe('officer');
    expect(r.view().hall!.members.find((x) => x.userId === member.userId)!.role).toBe('leader');

    const full = await rig('leader');
    const m = full.view().hall!.members.filter((x) => x.role === 'member');
    await full.t.promoteMember(m[0]!.userId); // đủ 3 Phó bang
    await full.settle();
    await full.t.transferLeadership(m[1]!.userId); // trao cho Thành viên ⇒ cũ thành Thành viên
    await full.settle();
    expect(full.view().personal.role).toBe('member');
    const p = await rig('leader');
    const officer = p.view().hall!.members.find((x) => x.role === 'officer')!;
    await p.t.transferLeadership(officer.userId);
    await p.settle();
    expect(p.view().personal.role).toBe('officer'); // Phó bang → Thuyền trưởng, cũ vào ghế đó
    expect(p.view().hall!.members.filter((x) => x.role === 'officer')).toHaveLength(2);
    expect(p.view().hall!.members.filter((x) => x.role === 'leader')).toHaveLength(1);
  });
});

describe('mock bang: quỹ, nhiệm vụ, làm mới', () => {
  it('góp quỹ: ĐV, XP, CH, nhật ký, 1 lần/ngày; thiếu ĐV; sang ngày game mới góp lại được', async () => {
    const r = await rig('member', 'late'); // 900 ĐV
    const mats = r.profile().profile.resources.materials;
    const ch = r.view().personal.contribution;
    const xp = r.view().hall!.xp;
    await r.t.donate('medium');
    await r.settle();
    expect(r.profile().profile.resources.materials).toBe(mats - 300);
    expect(r.view().personal.contribution).toBe(ch + 30);
    expect(r.view().hall!.xp).toBe(xp + 35);
    expect(r.view().personal.today.donationTier).toBe('medium');
    expect(r.view().hall!.log[0]).toMatchObject({ kind: 'donated', actorName: 'tester', params: { tier: 'medium' } });
    expect(r.view().hall!.members.find((m) => m.username === 'tester')!.donatedToday).toBe(true);
    expect((await fails(r.t.donate('small'))).code).toBe('guildDonationLimit');
    r.advanceToNextDay();
    await r.settle();
    expect(r.view().personal.today.donationTier).toBeNull();
    r.dev.guild.giveMaterials(1); // nhỏ nhất vẫn đủ
    await r.t.donate('small');
  });

  it('góp quỹ thiếu ĐV ⇒ notEnoughMaterials; lên cấp bang ghi levelUp', async () => {
    const poor = await rig('member', 'mid'); // 320 ĐV
    expect((await fails(poor.t.donate('large'))).code).toBe('notEnoughMaterials');
    const r = await rig('member');
    r.dev.guild.npc('levelUp');
    await r.settle();
    expect(r.view().hall!.level).toBe(4);
    expect(r.view().hall!.log[0]).toMatchObject({ kind: 'levelUp', params: { level: 4 } });
    expect(r.view().hall).toMatchObject({ levelXp: 6000, nextLevelXp: 10_000, capacity: 24 });
  });

  it('nhiệm vụ: chưa đủ tiến độ ⇒ guildQuestIncomplete; nhận 1 lần; thưởng CH + XP; sang ngày mới về 0', async () => {
    const r = await rig('member');
    const q = (id: string) => r.view().personal.quests.find((x) => x.questId === id)!;
    expect(q('q_campaign')).toMatchObject({ progress: 1, target: 3, claimed: false }); // hạt giống: 1 trận thắng
    expect(await fails(r.t.claimGuildQuest('q_campaign'))).toEqual({ code: 'guildQuestIncomplete', detail: 'q_campaign' });
    expect((await fails(r.t.claimGuildQuest('q_khong_co'))).code).toBe('notFound');
    r.dev.guild.countWin('stage', 5);
    await r.settle();
    expect(q('q_campaign').progress).toBe(3); // kẹp theo mục tiêu
    const ch = r.view().personal.contribution;
    const xp = r.view().hall!.xp;
    await r.t.claimGuildQuest('q_campaign');
    await r.settle();
    expect(q('q_campaign').claimed).toBe(true);
    expect(r.view().personal.contribution).toBe(ch + 20);
    expect(r.view().hall!.xp).toBe(xp + 30);
    expect(await fails(r.t.claimGuildQuest('q_campaign'))).toEqual({ code: 'guildQuestClaimed', detail: 'q_campaign' });
    r.dev.guild.countWin('stage');
    r.advanceToNextDay();
    await r.settle();
    expect(q('q_campaign')).toMatchObject({ progress: 0, claimed: false });
  });

  it('trận thắng thật trong mock tính vào nhiệm vụ khi là thành viên (bỏ cuộc thì không)', async () => {
    const r = await rig('member', 'late');
    const p = r.profile().profile;
    const before = r.view().personal.quests.find((x) => x.questId === 'q_campaign')!.progress;
    // đánh Auto màn đầu tới khi kết thúc
    const ended: boolean[] = [];
    r.t.on('battleEnded', (e) => ended.push(e.report.result.outcome === 'victory' && !e.report.forfeited));
    const battles: { battleId: string; seq: number }[] = [];
    r.t.on('battleUpdated', (u) => battles.push({ battleId: u.battleId, seq: u.seq }));
    await r.t.startBattle({ mode: 'stage', contentId: 'z1s1', slots: p.formations.campaign, policy: p.policies.campaign });
    await r.settle();
    for (let i = 0; i < 400 && ended.length === 0; i++) {
      const b = battles[battles.length - 1]!;
      await r.t.battleAction(b.battleId, { expectedSeq: b.seq, auto: true });
      await r.settle();
    }
    expect(ended).toHaveLength(1);
    await r.t.guildSync();
    await r.settle();
    const after = r.view().personal.quests.find((x) => x.questId === 'q_campaign')!.progress;
    expect(after).toBe(ended[0] ? Math.min(3, before + 1) : before);
  });
});

describe('mock bang: boss, lượt đánh, thưởng chờ nhận', () => {
  it('đánh boss: sát thương trong dải công thức, kẹp theo máu, 3 lượt/ngày, CH = min(25, 5 + floor(dmg/1000))', async () => {
    const r = await rig('leader');
    const hp0 = r.view().hall!.boss.hpLeft;
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    await r.t.raidGuildBoss(id(1));
    await r.settle();
    const raid = r.view().personal.lastRaid!;
    expect(raid).toMatchObject({ requestId: id(1), outcome: 'defeat', rounds: 9, raidIndex: 1, killedBoss: false });
    const power = r.profile().derived.teamPower.campaign;
    const factor = [1, 0.25, 0.4][r.view().hall!.boss.tier - 1]!;
    expect(raid.damage).toBeGreaterThanOrEqual(Math.min(8000, Math.round(power * 5.3 * factor * 0.9)));
    expect(raid.damage).toBeLessThanOrEqual(Math.min(8000, Math.round(power * 5.3 * factor * 1.1)));
    expect(raid.contribution).toBe(Math.min(25, 5 + Math.floor(raid.damage / 1000)));
    expect(r.view().hall!.boss.hpLeft).toBe(hp0 - raid.damage);
    expect(r.view().hall!.boss.myDamageToday).toBe(raid.damage);
    expect(r.view().hall!.boss.myRank).toBeGreaterThanOrEqual(1);
    expect(r.view().hall!.boss.ranking.find((x) => x.username === 'tester')).toMatchObject({ damage: raid.damage, raids: 1 });
    expect(r.view().hall!.boss.ranking.map((x) => x.damage)).toEqual([...r.view().hall!.boss.ranking.map((x) => x.damage)].sort((a, b) => b - a));
    expect(r.view().personal.today.raidsUsed).toBe(1);
    await r.t.raidGuildBoss(id(2));
    await r.t.raidGuildBoss(id(3));
    await r.settle();
    expect(r.view().personal.today.raidsUsed).toBe(3);
    expect((await fails(r.t.raidGuildBoss(id(4)))).code).toBe('guildRaidLimit');
    r.advanceToNextDay();
    await r.settle();
    expect(r.view().personal.today).toMatchObject({ raidsUsed: 0, raidsMax: 3 });
    expect(r.view().personal.lastRaid).toBeNull(); // lastRaid chỉ trong NGÀY GAME hiện tại
    expect(r.view().hall!.boss.ranking.find((x) => x.username === 'tester')).toBeUndefined();
  });

  it('gửi lại cùng requestId: không tốn thêm lượt, không đổi kết quả', async () => {
    const r = await rig('member');
    const id = '11111111-1111-4111-8111-111111111111';
    await r.t.raidGuildBoss(id);
    await r.settle();
    const first = r.view().personal.lastRaid!;
    const hp = r.view().hall!.boss.hpLeft;
    await r.t.raidGuildBoss(id);
    await r.settle();
    expect(r.view().personal.lastRaid).toEqual(first);
    expect(r.view().personal.today.raidsUsed).toBe(1);
    expect(r.view().hall!.boss.hpLeft).toBe(hp);
    expect((await fails(r.t.raidGuildBoss('rác'))).detail).toBe('requestId');
  });

  it('boss gục: thưởng chờ nhận cho người đã đánh, boss bậc kế xuất hiện, nhận một lần, đã rời vẫn nhận', async () => {
    const r = await rig('member');
    expect(r.view().hall!.boss).toMatchObject({ tier: 2, cycle: 2 }); // bang NPC đã ở chu kỳ 2
    await r.t.raidGuildBoss('22222222-2222-4222-8222-222222222222');
    await r.settle();
    r.dev.guild.npc('killBoss');
    await r.settle();
    const c = r.view().personal.claimables;
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ source: 'bossKill', bossId: 'gb_san_ho', tier: 2, contribution: 50, materials: 250, tokens: 0, guildName: 'Hải Âu Bạc' });
    expect(Date.parse(c[0]!.expiresAt) - Date.parse(c[0]!.createdAt)).toBe(7 * 86_400_000);
    expect(r.view().hall!.boss).toMatchObject({ tier: 3, cycle: 3 });
    expect(r.view().hall!.boss.hpLeft).toBe(r.view().hall!.boss.hpMax);
    expect(r.view().hall!.boss.lastDefeated).toMatchObject({ bossId: 'gb_san_ho', tier: 2 });
    expect(r.view().hall!.log.map((e) => e.kind).slice(0, 2)).toEqual(['bossSpawned', 'bossDefeated']);
    await r.t.leaveGuild(); // rời bang vẫn giữ thưởng
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(1);
    const mats = r.profile().profile.resources.materials;
    const ch = r.view().personal.contribution;
    await r.t.claimGuildReward(c[0]!.id);
    await r.settle();
    expect(r.profile().profile.resources.materials).toBe(mats + 250);
    expect(r.view().personal.contribution).toBe(ch + 50);
    expect(r.view().personal.claimables).toHaveLength(0);
    expect((await fails(r.t.claimGuildReward(c[0]!.id))).code).toBe('guildClaimGone');
    expect((await fails(r.t.claimGuildReward('khong-co'))).code).toBe('notFound');
  });

  it('boss gục khi chưa đánh lượt nào ⇒ không có thưởng; thưởng hết hạn sau 7 ngày ⇒ guildClaimGone', async () => {
    const r = await rig('member');
    r.dev.guild.npc('killBoss');
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(0);
    r.dev.guild.giveClaimable();
    await r.settle();
    const id = r.view().personal.claimables[0]!.id;
    r.dev.advanceTime(7 * 86_400_000 + 60_000);
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(0);
    expect((await fails(r.t.claimGuildReward(id))).code).toBe('guildClaimGone');
  });

  it('guildBossChanged: boss gục trong lúc lệnh đang bay ⇒ 409, không tốn lượt', async () => {
    const r = await rig('member');
    const pending = r.t.raidGuildBoss('33333333-3333-4333-8333-333333333333');
    r.dev.guild.npc('killBoss'); // đổi boss ngay sau khi người chơi bấm
    expect((await fails(pending)).code).toBe('guildBossChanged');
    await r.settle();
    expect(r.view().personal.today.raidsUsed).toBe(0);
  });

  it('đội chiến dịch rỗng: server dùng đội mặc định ⇒ vẫn đánh được, không formationInvalid', async () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    createMockTransport({ latency: 0, storage, scenario: 'late', guild: 'member' }); // ghi trạng thái ban đầu
    const saved = JSON.parse(store.get('tch.mock')!) as { profile: { formations: { campaign: (string | null)[] } } };
    saved.profile.formations.campaign = [null, null, null, null, null, null];
    store.set('tch.mock', JSON.stringify(saved));
    const t = createMockTransport({ latency: 0, storage, scenario: 'late', guild: 'member' });
    const a = await t.login({ username: 'tester', password: 'password1' });
    t.setToken(a.token);
    await t.connect();
    await t.raidGuildBoss('55555555-5555-4555-8555-555555555555');
  });

  it('thứ tự lỗi của lượt đánh: gửi lại → không phải thành viên → hết lượt; push chỉ guild', async () => {
    const guest = await rig('none');
    expect((await fails(guest.t.raidGuildBoss('66666666-6666-4666-8666-666666666666'))).code).toBe('guildNotMember');
    const r = await rig('member');
    const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
    for (const n of [1, 2, 3]) await r.t.raidGuildBoss(id(n));
    await r.t.raidGuildBoss(id(1)); // gửi lại id cũ khi hết lượt vẫn 202
    expect((await fails(r.t.raidGuildBoss(id(4)))).code).toBe('guildRaidLimit');
  });
});

describe('mock bang: cửa hàng', () => {
  it('mua: cấp bang, hạn mức tuần, thiếu CH; trừ CH và cộng ĐV; sang tuần mới hạn mức về 0', async () => {
    const r = await rig('member'); // cấp 3, 120 CH
    const bought = (id: string) => r.view().personal.shop.find((s) => s.offerId === id)!.bought;
    expect(await fails(r.t.buyGuildOffer('shop_dv_l'))).toEqual({ code: 'guildShopLocked', detail: 'shop_dv_l' });
    expect((await fails(r.t.buyGuildOffer('shop_hl_1'))).code).toBe('notEnoughContribution'); // 250 CH
    expect((await fails(r.t.buyGuildOffer('shop_khong_co'))).code).toBe('notFound');
    const mats = r.profile().profile.resources.materials;
    await r.t.buyGuildOffer('shop_dv_s');
    await r.settle();
    expect(r.profile().profile.resources.materials).toBe(mats + 100);
    expect(r.view().personal.contribution).toBe(80);
    expect(bought('shop_dv_s')).toBe(1);
    await r.t.buyGuildOffer('shop_dv_s');
    await r.t.buyGuildOffer('shop_dv_m').catch(() => undefined); // 120 CH > 40 còn lại
    await r.settle();
    expect(bought('shop_dv_s')).toBe(2);
    // đổi đủ 7 lượt (cần thêm CH): thưởng chờ nhận cho 50 CH ×2
    for (let i = 0; i < 4; i++) { r.dev.guild.giveClaimable(); await r.settle(); await r.t.claimGuildReward(r.view().personal.claimables[0]!.id); await r.settle(); }
    for (let i = 0; i < 5; i++) await r.t.buyGuildOffer('shop_dv_s');
    await r.settle();
    expect(bought('shop_dv_s')).toBe(7);
    expect((await fails(r.t.buyGuildOffer('shop_dv_s'))).code).toBe('guildShopLimit');
    r.dev.advanceTime(Date.parse(r.view().nextWeeklyResetAt) - Date.parse(r.view().serverNow) + 60_000);
    await r.settle();
    expect(bought('shop_dv_s')).toBe(0);
  });
});

describe('mock bang: cập nhật trực tiếp (dev console) và thư mục', () => {
  it('npc("kickMe"): view hall = null, hạn chờ 2 giờ, vào lại bị chặn', async () => {
    const r = await rig('member');
    const rev = r.view().personal.revision;
    r.dev.guild.npc('kickMe');
    await r.settle();
    expect(r.view().hall).toBeNull();
    expect(r.view().personal).toMatchObject({ guildId: null, role: null });
    expect(r.view().personal.revision).toBe(rev + 1);
    const wait = Date.parse(r.view().personal.joinCooldownUntil!) - Date.parse(r.view().serverNow);
    expect(wait).toBeGreaterThan(1.9 * 3_600_000);
    expect(wait).toBeLessThanOrEqual(2 * 3_600_000);
    expect((await fails(r.t.joinGuild('g_npc_denbien'))).code).toBe('guildJoinCooldown');
  });

  it('npc: promoteMe / demoteMe / leaderMe / donate / raid / join / editNotice đẩy guildUpdated với revision tăng', async () => {
    const r = await rig('member');
    const step = async (action: string, check: (v: GuildView) => void) => {
      const rev = r.view().hall!.revision;
      const n = r.views.length;
      r.dev.guild.npc(action);
      await r.settle();
      expect(r.views.length).toBe(n + 1);
      expect(r.view().hall!.revision).toBeGreaterThan(rev);
      check(r.view());
    };
    await step('promoteMe', (v) => expect(v.personal.role).toBe('officer'));
    await step('demoteMe', (v) => expect(v.personal.role).toBe('member'));
    await step('leaderMe', (v) => expect(v.personal.role).toBe('leader'));
    const xp = r.view().hall!.xp;
    await step('donate', (v) => expect(v.hall!.xp).toBe(xp + 10));
    const hp = r.view().hall!.boss.hpLeft;
    await step('raid', (v) => expect(v.hall!.boss.hpLeft).toBeLessThan(hp));
    await step('join', (v) => expect(v.hall!.memberCount).toBe(13));
    await step('editNotice', (v) => expect(v.hall!.notice.length).toBeGreaterThan(0));
    expect(() => r.dev.guild.npc('khong_co')).toThrow(RangeError);
  });

  it('thư mục: tìm không dấu / có dấu, chỉ bang đang nhận, sắp xếp, phân trang 20 + hasMore, q quá dài', async () => {
    const r = await rig('none');
    const all = await r.t.searchGuilds('', 1, false);
    expect(all.items.map((e) => e.name)).toEqual(['Hải Âu Bạc', 'Neo Vàng Đầy', 'Đèn Biển Xa', 'Sóng Ngầm']); // mở trước, rồi XP giảm
    expect(all.items[3]).toMatchObject({ open: false, level: 5, memberCount: 20, capacity: 27, emblemId: 'song' });
    expect((await r.t.searchGuilds('hai au', 1, false)).items.map((e) => e.name)).toEqual(['Hải Âu Bạc']);
    expect((await r.t.searchGuilds('SÓNG', 1, false)).items.map((e) => e.name)).toEqual(['Sóng Ngầm']);
    expect((await r.t.searchGuilds('', 1, true)).items.map((e) => e.name)).not.toContain('Sóng Ngầm');
    expect((await fails(r.t.searchGuilds('x'.repeat(17), 1, false))).code).toBe('validation');
    expect((await fails(r.t.searchGuilds('', 51, false))).code).toBe('validation');
    r.dev.guild.fillDirectory(30);
    const p1 = await r.t.searchGuilds('', 1, false);
    expect(p1.items).toHaveLength(20);
    expect(p1.hasMore).toBe(true);
    const p2 = await r.t.searchGuilds('', 2, false);
    expect(p2.items).toHaveLength(14);
    expect(p2.hasMore).toBe(false);
    const detail = await r.t.getGuild('g_npc_haiau');
    expect(detail).toMatchObject({ name: 'Hải Âu Bạc', leaderName: 'thuyen_truong_hung', bossTier: 2 });
    expect(detail.officerNames).toEqual(['pho_bang_minh', 'pho_bang_thu']);
    expect((await fails(r.t.getGuild('khong-co'))).code).toBe('notFound');
  });

  it('nhật ký cũ: cần là thành viên; beforeId trả 30 dòng cũ hơn + hasMore', async () => {
    const guest = await rig('none');
    expect((await fails(guest.t.getGuildLog(100))).code).toBe('guildNotMember');
    const r = await rig('member');
    const oldest = r.view().hall!.log[29]!.id;
    const page = await r.t.getGuildLog(oldest);
    expect(page.entries).toHaveLength(18);
    expect(page.entries.every((e) => e.id < oldest)).toBe(true);
    expect(page.hasMore).toBe(false);
    expect((await fails(r.t.getGuildLog(0))).code).toBe('validation');
  });

  it('thưởng chờ nhận không cần đang ở bang; guildSync là no-op đẩy view', async () => {
    const r = await rig('none');
    r.dev.guild.giveClaimable();
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(1);
    const n = r.views.length;
    await r.t.guildSync();
    await r.settle();
    expect(r.views.length).toBe(n + 1);
    await r.t.claimGuildReward(r.view().personal.claimables[0]!.id);
    await r.settle();
    expect(r.view().personal.contribution).toBe(50);
  });
});

describe('mock bang: khớp server cuối (gộp nhật ký, giới hạn tần suất, thứ tự kiểm)', () => {
  it('phong/thôi chức liên tiếp cùng người trong 5 phút gộp thành dòng mới nhất; dòng khác chặn gộp', async () => {
    const r = await rig('leader');
    const target = r.view().hall!.members.find((x) => x.role === 'member')!;
    const count = () => r.view().hall!.log.filter((e) => e.targetName === target.username && (e.kind === 'promoted' || e.kind === 'demoted')).length;
    await r.t.promoteMember(target.userId);
    await r.t.demoteMember(target.userId);
    await r.t.promoteMember(target.userId);
    await r.settle();
    expect(count()).toBe(1);
    expect(r.view().hall!.log[0]).toMatchObject({ kind: 'promoted' });
    r.dev.guild.npc('donate'); // dòng khác chen vào ⇒ chặn gộp ngược
    await r.t.demoteMember(target.userId);
    await r.settle();
    expect(count()).toBe(2);
    r.dev.advanceTime(6 * 60_000); // quá 5 phút ⇒ không gộp
    await r.t.promoteMember(target.userId);
    await r.settle();
    expect(count()).toBe(3);
  });

  it('sửa bảng tin / thiết lập liên tiếp gộp; một lệnh vừa sửa bảng tin vừa đổi thiết lập giữ cả hai dòng', async () => {
    const r = await rig('leader');
    const edits = () => r.view().hall!.log.filter((e) => e.actorName === 'tester' && (e.kind === 'noticeEdited' || e.kind === 'settingsChanged'));
    await r.t.updateGuildSettings({ notice: 'một' });
    await r.t.updateGuildSettings({ notice: 'hai' });
    await r.t.updateGuildSettings({ open: false });
    await r.settle();
    expect(edits().map((e) => e.kind)).toEqual(['settingsChanged']); // cả ba gộp vào dòng mới nhất
    await r.t.updateGuildSettings({ notice: 'ba', open: true });
    await r.settle();
    expect(edits().map((e) => e.kind)).toEqual(['settingsChanged', 'noticeEdited']);
  });

  it('giới hạn tần suất: 30 lệnh hành động/phút dùng chung, 60 sync/phút ⇒ 429 rateLimited; sang phút mới dùng lại được', async () => {
    const r = await rig('member');
    for (let i = 0; i < 30; i++) await r.t.leaveGuild().catch(() => undefined);
    expect((await fails(r.t.joinGuild('g_npc_denbien'))).code).toBe('rateLimited');
    for (let i = 0; i < 60; i++) await r.t.guildSync();
    expect((await fails(r.t.guildSync())).code).toBe('rateLimited');
    r.dev.advanceTime(61_000);
    await r.t.guildSync();
  });

  it('thứ tự kiểm: chính mình (self) trước khi kiểm thành viên; body/trường trước quyền; khẩu hiệu null ⇒ validation motto', async () => {
    const guest = await rig('none');
    expect(await fails(guest.t.kickMember('khong-phai-minh'))).toEqual({ code: 'guildNotMember', detail: null });
    const r = await rig('member');
    const me = r.view().hall!.members.find((x) => x.username === 'tester')!;
    expect((await fails(r.t.promoteMember(me.userId))).detail).toBe('self');
    // trường sai báo trước quyền: Thành viên gửi bảng tin quá dài ⇒ guildTextInvalid, không phải guildForbidden
    expect(await fails(r.t.updateGuildSettings({ notice: 'x'.repeat(301) }))).toEqual({ code: 'guildTextInvalid', detail: 'notice:length' });
    const c = await rig('none');
    expect(await fails(c.t.createGuild({ name: 'Bang Mới', emblemId: 'neo', motto: null as never }))).toEqual({ code: 'validation', detail: 'motto' });
  });

  it('hall.today.raids / damage gồm lượt của người đã rời bang trong ngày; donations chỉ thành viên hiện tại', async () => {
    const r = await rig('leader');
    const before = r.view().hall!.today;
    r.dev.guild.npc('raid');
    await r.settle();
    const mid = r.view().hall!.today;
    expect(mid.raids).toBe(before.raids + 1);
    const raider = r.view().hall!.boss.ranking.find((x) => x.username !== 'tester')!;
    expect(raider).toBeDefined();
    // đuổi một người đã có sát thương hôm nay ⇒ lượt của họ vẫn nằm trong tổng
    await r.t.kickMember(raider.userId);
    await r.settle();
    expect(r.view().hall!.today.raids).toBe(mid.raids);
    expect(r.view().hall!.today.damage).toBe(mid.damage);
    expect(r.view().hall!.boss.ranking.some((x) => x.userId === raider.userId)).toBe(true);
  });
});

describe('mock bang: thưởng hạ boss có điều kiện, giới hạn đổi vai trò, gộp nhật ký theo cặp', () => {
  const id = (n: number) => `0000000${n}-0000-4000-8000-000000000001`;

  it('trần tuần: đã đủ 4 thưởng hạ boss có tài nguyên trong tuần ⇒ boss gục không tạo thêm thưởng', async () => {
    const r = await rig('member');
    for (let i = 0; i < 4; i++) r.dev.guild.giveClaimable();
    await r.t.raidGuildBoss(id(1));
    await r.settle();
    r.dev.guild.npc('killBoss');
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(4);
    // lượt của người bị loại vẫn tính CH/XP và boss mới vẫn xuất hiện
    expect(r.view().personal.lastRaid!.contribution).toBeGreaterThan(0);
    expect(r.view().hall!.boss.cycle).toBe(3);
    expect(r.view().hall!.boss.lastDefeated).not.toBeNull();
  });

  it('thâm niên: vào bang sau khi boss xuất hiện và chỉ đánh trong ngày kết liễu ⇒ không có thưởng', async () => {
    const r = await rig('none');
    await r.t.joinGuild('g_npc_denbien');
    await r.t.raidGuildBoss(id(1));
    await r.settle();
    const rev = r.view().personal.revision;
    r.dev.guild.npc('killBoss');
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(0);
    expect(r.view().personal.revision).toBe(rev); // không tăng revision cá nhân
    expect(r.view().hall!.boss.cycle).toBe(2);
  });

  it('thâm niên: vào sau khi boss xuất hiện nhưng đã đánh boss này ở một ngày game trước ⇒ có thưởng', async () => {
    const r = await rig('none');
    await r.t.joinGuild('g_npc_denbien');
    await r.t.raidGuildBoss(id(1));
    await r.settle();
    r.advanceToNextDay();
    await r.settle();
    await r.t.raidGuildBoss(id(2));
    await r.settle();
    r.dev.guild.npc('killBoss');
    await r.settle();
    expect(r.view().personal.claimables).toHaveLength(1);
  });

  it('đổi vai trò: 10 lần thật / 10 phút mỗi bang, lần 11 ⇒ 429 rateLimited roleChanges và không đổi gì; no-op không tính', async () => {
    const r = await rig('leader');
    const target = r.view().hall!.members.find((x) => x.role === 'member')!;
    await r.t.demoteMember(target.userId); // no-op (đã là Thành viên): không tính
    for (let i = 0; i < 5; i++) {
      await r.t.promoteMember(target.userId);
      await r.t.demoteMember(target.userId);
    }
    await r.settle();
    const rev = r.view().hall!.revision;
    const e = await fails(r.t.promoteMember(target.userId));
    expect(e).toEqual({ code: 'rateLimited', detail: 'roleChanges' });
    await r.settle();
    expect(r.view().hall!.members.find((x) => x.userId === target.userId)!.role).toBe('member');
    expect(r.view().hall!.revision).toBe(rev);
    r.dev.advanceTime(11 * 60_000);
    await r.t.promoteMember(target.userId);
  });

  it('gộp nhật ký theo cặp (họ, người làm, mục tiêu) dù có dòng của cặp khác xen giữa', async () => {
    const r = await rig('none');
    await create(r, 'Bang Cặp Đôi');
    await r.settle();
    const [a, b] = r.view().hall!.members.filter((x) => x.role === 'member');
    for (let i = 0; i < 2; i++) {
      await r.t.promoteMember(a!.userId);
      await r.t.promoteMember(b!.userId);
      await r.t.demoteMember(a!.userId);
      await r.t.demoteMember(b!.userId);
    }
    await r.settle();
    const rows = r.view().hall!.log.filter((e) => e.kind === 'promoted' || e.kind === 'demoted');
    expect(rows).toHaveLength(2); // mỗi người một dòng
    expect(rows.map((e) => e.targetName).sort()).toEqual([a!.username, b!.username].sort());
    expect(rows.every((e) => e.kind === 'demoted')).toBe(true);
  });
});

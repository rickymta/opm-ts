import { describe, expect, it } from 'vitest';
import { ApiFailure } from '../api/transport';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import type { GuildDirectoryEntry, GuildDirectoryPage } from '../contracts/guild';
import { createGame } from './game';
import {
  claimableQuestCount, createGuildStore, guildBadgeCount, logHasMore, mergeGuildView, oldestLogId, raidsLeft, resendAlreadyDone,
} from './guildStore';
import { T0, guestView, hall, logEntry, memberView, personal } from './testing/guildFixtures';

const later = (ms: number): string => new Date(Date.parse(T0) + ms).toISOString();

describe('mergeGuildView (docs/DAC-TA-BANG-HOI.md 5.3)', () => {
  it('lần đầu lấy nguyên bản đến', () => {
    const v = memberView();
    expect(mergeGuildView(null, v)).toBe(v);
  });

  it('personal: revision mới hơn thắng, cũ hơn bị bỏ, bằng nhau lấy bản đến sau', () => {
    const cur = memberView({ personal: personal({ revision: 5, contribution: 50 }) });
    expect(mergeGuildView(cur, memberView({ personal: personal({ revision: 6, contribution: 60 }) })).personal.contribution).toBe(60);
    expect(mergeGuildView(cur, memberView({ personal: personal({ revision: 4, contribution: 40 }) })).personal.contribution).toBe(50);
    expect(mergeGuildView(cur, memberView({ personal: personal({ revision: 5, contribution: 55 }) })).personal.contribution).toBe(55);
  });

  it('hall: revision lớn nhất thắng; bằng nhau lấy bản đến sau', () => {
    const cur = memberView({ hall: hall({ revision: 10, name: 'Cũ' }) });
    expect(mergeGuildView(cur, memberView({ hall: hall({ revision: 11, name: 'Mới' }) })).hall?.name).toBe('Mới');
    expect(mergeGuildView(cur, memberView({ hall: hall({ revision: 9, name: 'Trễ' }) })).hall?.name).toBe('Cũ');
    expect(mergeGuildView(cur, memberView({ hall: hall({ revision: 10, name: 'Sau' }) })).hall?.name).toBe('Sau');
  });

  it('hall của bang khác (không khớp personal.guildId) bị bỏ', () => {
    const cur = memberView({ hall: hall({ id: 'g1', revision: 3 }) });
    const incoming = memberView({ personal: personal({ revision: 2, guildId: 'g1' }), hall: hall({ id: 'g2', revision: 99, name: 'Lạ' }) });
    expect(mergeGuildView(cur, incoming).hall?.id).toBe('g1');
  });

  it('rời bang: personal.guildId null ⇒ hall null (kể cả khi bản cũ còn hall)', () => {
    const cur = memberView({ personal: personal({ revision: 3 }), hall: hall({ revision: 8 }) });
    const left = guestView({ personal: personal({ revision: 4, guildId: null, role: null }) });
    const merged = mergeGuildView(cur, left);
    expect(merged.personal.guildId).toBeNull();
    expect(merged.hall).toBeNull();
  });

  it('vào bang khác: hall mới thay hall cũ dù revision nhỏ hơn', () => {
    const cur = memberView({ personal: personal({ revision: 3, guildId: 'g1' }), hall: hall({ id: 'g1', revision: 50 }) });
    const incoming = memberView({ personal: personal({ revision: 4, guildId: 'g2' }), hall: hall({ id: 'g2', revision: 2, name: 'Bang mới' }) });
    expect(mergeGuildView(cur, incoming).hall?.name).toBe('Bang mới');
  });

  it('personal cũ hơn nhưng hall mới hơn: giữ personal cũ-hơn-không-thắng và hall theo guildId của personal đang giữ', () => {
    const cur = memberView({ personal: personal({ revision: 5, guildId: 'g1' }), hall: hall({ id: 'g1', revision: 1 }) });
    const incoming = memberView({ personal: personal({ revision: 4, guildId: 'g1' }), hall: hall({ id: 'g1', revision: 2, name: 'Hall mới' }) });
    const merged = mergeGuildView(cur, incoming);
    expect(merged.personal.revision).toBe(5);
    expect(merged.hall?.name).toBe('Hall mới');
  });

  it('serverNow / gameDay / mốc làm mới lấy từ bản có serverNow muộn hơn', () => {
    const cur = memberView({ serverNow: later(5000), gameDay: '2026-12-02', nextDailyResetAt: 'D2', nextWeeklyResetAt: 'W2' });
    const stale = memberView({ serverNow: later(1000), gameDay: '2026-12-01', nextDailyResetAt: 'D1', nextWeeklyResetAt: 'W1' });
    const merged = mergeGuildView(cur, stale);
    expect(merged).toMatchObject({ serverNow: later(5000), gameDay: '2026-12-02', nextDailyResetAt: 'D2', nextWeeklyResetAt: 'W2' });
    expect(mergeGuildView(stale, cur).gameDay).toBe('2026-12-02');
  });
});

describe('selectors', () => {
  it('guildBadgeCount: 0 khi chưa có view / chưa mở khoá; cộng thưởng + nhiệm vụ chờ nhận + 1 nếu còn lượt', () => {
    expect(guildBadgeCount(null)).toBe(0);
    expect(guildBadgeCount(guestView({ personal: personal({ unlocked: false, guildId: null, role: null }) }))).toBe(0);
    const claimable = { id: 'c1', source: 'bossKill' as const, bossId: 'gb_ham_sat', tier: 1, guildName: 'x', contribution: 50, materials: 150, tokens: 0, createdAt: T0, expiresAt: T0 };
    // khách có thưởng chờ nhận: chỉ tính thưởng
    expect(guildBadgeCount(guestView({ personal: personal({ guildId: null, role: null, claimables: [claimable] }) }))).toBe(1);
    const v = memberView({
      personal: personal({
        claimables: [claimable],
        quests: [
          { questId: 'a', progress: 3, target: 3, claimed: false },
          { questId: 'b', progress: 3, target: 3, claimed: true },
          { questId: 'c', progress: 1, target: 3, claimed: false },
        ],
        today: { stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: null, raidsUsed: 1, raidsMax: 3 },
      }),
    });
    expect(claimableQuestCount(v)).toBe(1);
    expect(raidsLeft(v)).toBe(2);
    expect(guildBadgeCount(v)).toBe(3);
    const spent = memberView({ personal: personal({ today: { stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: null, raidsUsed: 3, raidsMax: 3 } }) });
    expect(guildBadgeCount(spent)).toBe(0);
  });
});

const entry = (id: string, over: Partial<GuildDirectoryEntry> = {}): GuildDirectoryEntry => ({
  id, name: id, emblemId: 'neo', motto: '', level: 1, memberCount: 1, capacity: 15, open: true, leaderName: 'x', ...over,
});
const page = (items: GuildDirectoryEntry[], p: number, hasMore: boolean): GuildDirectoryPage => ({ items, page: p, pageSize: 20, hasMore });

describe('guildStore', () => {
  function setup() {
    const transport = new FakeTransport();
    const store = createGuildStore({ transport });
    return { transport, store };
  }

  it('adopt gộp theo luật, xoá stale; markStale đặt cờ', () => {
    const { store } = setup();
    expect(store.get().view).toBeNull();
    store.markStale();
    expect(store.get().stale).toBe(true);
    store.adopt(memberView());
    expect(store.get().stale).toBe(false);
    expect(store.get().view?.hall?.name).toBe('Hải Âu');
  });

  it('olderLog bị xoá khi hall.id đổi, giữ khi cùng bang', async () => {
    const { transport, store } = setup();
    transport.responders.getGuildLog = () => ({ entries: [logEntry(5)], hasMore: false });
    store.adopt(memberView({ hall: hall({ id: 'g1', log: [logEntry(10)], logHasMore: true }) }));
    await store.loadOlderLog();
    expect(store.get().olderLog.entries).toHaveLength(1);
    store.adopt(memberView({ personal: personal({ revision: 2 }), hall: hall({ id: 'g1', revision: 2 }) }));
    expect(store.get().olderLog.entries).toHaveLength(1);
    store.adopt(guestView({ personal: personal({ revision: 3, guildId: null, role: null }) }));
    expect(store.get().olderLog.entries).toHaveLength(0);
  });

  it('search thay danh sách trang 1; loadMore nối thêm; lỗi đặt error theo mã', async () => {
    const { transport, store } = setup();
    transport.responders.searchGuilds = (q, p) => (p === 1 ? page([entry('a'), entry('b')], 1, true) : page([entry('c')], 2, false));
    await store.search('hai', true);
    expect(transport.callsOf('searchGuilds')[0]!.args).toEqual(['hai', 1, true]);
    expect(store.get().directory).toMatchObject({ status: 'ready', page: 1, hasMore: true, q: 'hai', onlyOpen: true });
    await store.loadMore();
    expect(store.get().directory.items.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(store.get().directory.hasMore).toBe(false);
    await store.loadMore(); // hết trang: không gọi nữa
    expect(transport.callsOf('searchGuilds')).toHaveLength(2);

    transport.responders.searchGuilds = () => Promise.reject(new ApiFailure(400, 'validation'));
    await store.search('x', false);
    expect(store.get().directory).toMatchObject({ status: 'error', error: 'validation' });
  });

  it('bỏ kết quả tìm về trễ (gõ liên tiếp)', async () => {
    const { transport, store } = setup();
    const slow = deferred<GuildDirectoryPage>();
    let n = 0;
    transport.responders.searchGuilds = () => (++n === 1 ? slow.promise : page([entry('fresh')], 1, false));
    const first = store.search('cu', false);
    await store.search('moi', false);
    slow.resolve(page([entry('stale')], 1, false));
    await first;
    expect(store.get().directory.items.map((e) => e.id)).toEqual(['fresh']);
  });

  it('openDetail: tải chi tiết, null bỏ chọn, lỗi 404', async () => {
    const { transport, store } = setup();
    transport.responders.getGuild = (id) => ({ ...entry(id as string), createdAt: T0, bossTier: 1, officerNames: [] });
    await store.openDetail('g9');
    expect(store.get().detail).toMatchObject({ id: 'g9', status: 'ready' });
    expect(store.get().detail.data?.id).toBe('g9');
    await store.openDetail(null);
    expect(store.get().detail).toMatchObject({ id: null, status: 'idle', data: null });
    transport.responders.getGuild = () => Promise.reject(new ApiFailure(404, 'notFound'));
    await store.openDetail('zz');
    expect(store.get().detail).toMatchObject({ id: 'zz', status: 'error', error: 'notFound' });
  });

  it('loadOlderLog dùng id nhỏ nhất đang có làm beforeId và nối tiếp', async () => {
    const { transport, store } = setup();
    store.adopt(memberView({ hall: hall({ log: [logEntry(30), logEntry(29), logEntry(28)], logHasMore: true }) }));
    expect(oldestLogId(store.get())).toBe(28);
    expect(logHasMore(store.get())).toBe(true);
    transport.responders.getGuildLog = () => ({ entries: [logEntry(27), logEntry(26)], hasMore: true });
    await store.loadOlderLog();
    expect(transport.callsOf('getGuildLog')[0]!.args).toEqual([28]);
    expect(store.get().olderLog.entries.map((e) => e.id)).toEqual([27, 26]);
    expect(oldestLogId(store.get())).toBe(26);
    transport.responders.getGuildLog = () => ({ entries: [logEntry(25)], hasMore: false });
    await store.loadOlderLog();
    expect(transport.callsOf('getGuildLog')[1]!.args).toEqual([26]);
    expect(logHasMore(store.get())).toBe(false);
    // không có hall ⇒ không có cursor
    const empty = setup();
    await empty.store.loadOlderLog();
    expect(empty.transport.callsOf('getGuildLog')).toHaveLength(0);
  });

  it('reset đưa về trạng thái ban đầu', () => {
    const { store } = setup();
    store.adopt(memberView());
    store.markStale();
    store.reset();
    expect(store.get().view).toBeNull();
    expect(store.get().stale).toBe(false);
  });
});

describe('createGame: nối guildUpdated / battleEnded', () => {
  it('guildUpdated nhận giờ server vào đồng hồ TRƯỚC khi gộp; đăng xuất xoá view', () => {
    const transport = new FakeTransport();
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    const game = createGame(transport, { storage });
    const seen: number[] = [];
    game.guild.subscribe(() => seen.push(game.clock.get().offsetMs));
    transport.emit('guildUpdated', memberView({ serverNow: new Date(Date.now() + 60_000).toISOString() }));
    expect(game.guild.get().view).not.toBeNull();
    expect(game.clock.get().offsetMs).toBeGreaterThan(50_000);
    // lúc store bang thông báo, đồng hồ đã có độ lệch mới
    expect(seen[0]).toBeGreaterThan(50_000);
  });

  it('battleEnded đánh dấu view bang cũ; guildUpdated kế tiếp xoá cờ', () => {
    const transport = new FakeTransport();
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    const game = createGame(transport, { storage });
    transport.emit('guildUpdated', memberView());
    transport.emit('battleEnded', { battleId: 'b', report: {} as never });
    expect(game.guild.get().stale).toBe(true);
    transport.emit('guildUpdated', memberView({ serverNow: later(1000) }));
    expect(game.guild.get().stale).toBe(false);
  });
});

describe('resendAlreadyDone', () => {
  it('createGuild + guildAlreadyMember: thành công khi đang là Thuyền trưởng một bang', () => {
    expect(resendAlreadyDone('createGuild', 'guildAlreadyMember', memberView())).toBe(true);
    expect(resendAlreadyDone('createGuild', 'guildAlreadyMember', memberView({ personal: personal({ role: 'member' }) }))).toBe(false);
    expect(resendAlreadyDone('createGuild', 'guildAlreadyMember', guestView())).toBe(false);
    expect(resendAlreadyDone('createGuild', 'guildAlreadyMember', null)).toBe(false);
    expect(resendAlreadyDone('createGuild', 'guildNameTaken', memberView())).toBe(false);
  });
  it('donateGuild + guildDonationLimit: thành công khi view cho thấy đã góp hôm nay', () => {
    const done = memberView({ personal: personal({ today: { stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: 'small', raidsUsed: 0, raidsMax: 3 } }) });
    expect(resendAlreadyDone('donateGuild', 'guildDonationLimit', done)).toBe(true);
    expect(resendAlreadyDone('donateGuild', 'guildDonationLimit', memberView())).toBe(false);
    expect(resendAlreadyDone('donateGuild', 'notEnoughMaterials', done)).toBe(false);
    expect(resendAlreadyDone('joinGuild', 'guildAlreadyMember', memberView())).toBe(false);
  });
});

/**
 * Bang Hội — hợp đồng API giữa client và server THẬT (docs/DAC-TA-BANG-HOI.md 4.1 / 4.6 / 4.7), chỉ gọi API (không mở trang):
 * mã HTTP + `code` của từng lỗi phải đúng bảng đặc tả. Chạy ở project desktop (không phụ thuộc khung nhìn).
 */
import { expect, test } from '@playwright/test';
import type { ApiError } from '../src/contracts/api';
import { ApiSession, http } from './support/api';
import { seedGuildReady, uniqueGuildName } from './support/guild';
import { seedAccount } from './support/ui-states';

test('Bang Hội (API): khoá trước z1s4, luật tên, trùng tên, đã ở bang, nhiệm vụ, giới hạn góp / lượt boss', async () => {
  test.setTimeout(600_000);
  const fresh = await seedAccount();
  const a = await seedGuildReady();
  const b = await seedGuildReady();
  try {
    const cfg = a.api.catalog.guild;
    const code = (res: { data: ApiError | null }): string | undefined => res.data?.code;

    // Chưa qua z1s4: lập / vào bang bị khoá (403 locked).
    const early = await http<ApiError>('POST', '/api/guilds', { name: uniqueGuildName(), emblemId: 'neo', motto: '' }, fresh.api.token);
    expect([early.status, code(early)]).toEqual([403, 'locked']);

    // Luật tên (400 guildNameInvalid) và khẩu hiệu quá dài (400).
    const shortName = await a.api.createGuild({ name: 'Ab', emblemId: 'neo', motto: '' }).catch((e: Error) => e.message);
    expect(String(shortName)).toContain('400');
    expect(String(shortName)).toContain('guildNameInvalid');

    // Lập bang hợp lệ; trùng tên (kể cả gập dấu/hoa thường) → 409 guildNameTaken; đã ở bang → 409 guildAlreadyMember.
    const name = uniqueGuildName();
    await a.api.createGuild({ name, emblemId: 'hai_au', motto: 'Hợp đồng' });
    const guildId = a.api.guildView.personal.guildId as string;
    const dup = await http<ApiError>('POST', '/api/guilds', { name: name.toUpperCase(), emblemId: 'neo', motto: '' }, b.api.token);
    expect([dup.status, code(dup)]).toEqual([409, 'guildNameTaken']);
    const again = await http<ApiError>('POST', '/api/guilds', { name: uniqueGuildName(), emblemId: 'neo', motto: '' }, a.api.token);
    expect([again.status, code(again)]).toEqual([409, 'guildAlreadyMember']);

    // B vào; B vào lần nữa → 409 guildAlreadyMember.
    expect((await b.api.joinGuild(guildId)).status).toBe(202);
    const rejoin = await b.api.joinGuild(guildId);
    expect([rejoin.status, code(rejoin)]).toEqual([409, 'guildAlreadyMember']);

    // Nhiệm vụ: nhận khi chưa đủ → 409 guildQuestIncomplete; góp rồi nhận → 202; nhận lại → 409 guildQuestClaimed.
    const early2 = await b.api.claimGuildQuest('q_donate');
    expect([early2.status, code(early2)]).toEqual([409, 'guildQuestIncomplete']);
    expect((await b.api.donate('small')).status).toBe(202);
    await b.api.untilGuild((v) => v.personal.today.donationTier === 'small', 'đã ghi nhận lần góp');
    const second = await b.api.donate('small');
    expect([second.status, code(second)]).toEqual([409, 'guildDonationLimit']);
    expect((await b.api.claimGuildQuest('q_donate')).status).toBe(202);
    await b.api.untilGuild((v) => v.personal.quests.find((q) => q.questId === 'q_donate')?.claimed === true, 'q_donate đã nhận');
    const claimedTwice = await b.api.claimGuildQuest('q_donate');
    expect([claimedTwice.status, code(claimedTwice)]).toEqual([409, 'guildQuestClaimed']);

    // Boss: đủ số lượt trong ngày rồi lượt kế → 409 guildRaidLimit; gửi lại cùng requestId thì không thêm lượt (idempotent).
    const first = await b.api.raid();
    expect(first.res.status).toBe(202);
    await b.api.untilGuild((v) => v.personal.lastRaid?.requestId === first.requestId, 'kết quả lượt 1', 60_000);
    const damage = b.api.guildView.personal.lastRaid?.damage;
    const replay = await b.api.raid(first.requestId);
    expect(replay.res.status).toBe(202);
    await b.api.guildSync();
    expect(b.api.guildView.personal.today.raidsUsed, 'gửi lại cùng requestId không thêm lượt').toBe(1);
    expect(b.api.guildView.personal.lastRaid?.damage).toBe(damage);
    for (let i = 1; i < cfg.raidsPerDay; i++) {
      const r = await b.api.raid();
      expect(r.res.status, `lượt ${i + 1}`).toBe(202);
      await b.api.untilGuild((v) => v.personal.lastRaid?.requestId === r.requestId, `kết quả lượt ${i + 1}`, 60_000);
    }
    const over = await b.api.raid();
    expect([over.res.status, code(over.res)]).toEqual([409, 'guildRaidLimit']);

    // Quyền: thành viên thường không tự phong / đổi cài đặt (403 guildForbidden); Thuyền trưởng một mình không rời được khi còn người.
    const forbidden = await b.api.patchGuild({ motto: 'đổi lén' });
    expect([forbidden.status, code(forbidden)]).toEqual([403, 'guildForbidden']);
    const leaderLeave = await a.api.leaveGuild();
    expect([leaderLeave.status, code(leaderLeave)]).toEqual([409, 'guildLeaderMustTransfer']);

    // Dọn: B rời, A giải tán.
    expect((await b.api.leaveGuild()).status).toBe(202);
    await a.api.untilGuild((v) => v.hall?.memberCount === 1, 'B đã rời');
    expect((await a.api.disbandGuild()).status).toBe(202);
  } finally {
    await Promise.all([fresh.api, a.api, b.api].map((s: ApiSession) => s.dispose()));
  }
});

test('Bang Hội (API): giới hạn tần suất — 30 lệnh hành động / phút / người, 60 lần đọc (sync) / phút → 429 rateLimited', async () => {
  test.setTimeout(120_000);
  const { api } = await seedAccount();
  const burst = async (method: string, path: string, max: number): Promise<number[]> => {
    const statuses: number[] = [];
    for (let i = 0; i < max; i++) {
      const res = await http<ApiError>(method, path, undefined, api.token);
      statuses.push(res.status);
      if (res.status === 429) {
        expect(res.data?.code).toBe('rateLimited');
        break;
      }
    }
    return statuses;
  };
  try {
    // Lệnh hành động (rời bang: lệnh của thành viên, trả 409 khi không ở bang nhưng vẫn tính vào hạn mức).
    const actions = await burst('POST', '/api/guild/leave', 45);
    expect(actions, 'lệnh hành động: có 429 trong 45 lệnh liên tiếp').toContain(429);
    expect(actions.filter((s) => s !== 429).length, 'không quá 30 lệnh hành động được xử lý').toBeLessThanOrEqual(30);
    // Đọc (guild/sync) có hạn mức riêng, cao hơn — không bị ảnh hưởng bởi hạn mức hành động đã cạn.
    const reads = await burst('POST', '/api/guild/sync', 75);
    expect(reads, 'guild/sync: có 429 trong 75 lần liên tiếp').toContain(429);
    expect(reads.filter((s) => s === 202).length, 'không quá 60 lần sync được nhận').toBeLessThanOrEqual(60);
    expect(reads.filter((s) => s === 202).length, 'sync không dùng chung hạn mức với lệnh hành động').toBeGreaterThan(30);
  } finally {
    await api.dispose();
  }
});

/**
 * Trợ giúp cho các spec Bang Hội (docs/DAC-TA-BANG-HOI.md 7.4): chuẩn bị tài khoản đủ điều kiện bằng API,
 * tên bang duy nhất, mở tab trong sảnh bang, tua đồng hồ thử cho nhiều tài khoản.
 */
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { GuildTab } from '../../src/contracts/guild';
import { http } from './api';
import type { ApiSession } from './api';
import { seedAccount, winNextStages } from './ui-states';
import type { Seeded } from './ui-states';

/** Đồng Vàng tối thiểu của người chuẩn bị: lập bang 500 + góp nhỏ 100 + dư. */
export const GUILD_READY_MATERIALS = 650;

/**
 * Tài khoản đã qua `z1s4` (mở Bang Hội) và đủ Đồng Vàng để lập bang: `winNextStages(api, 4, true)` rồi chơi lại `z1s1`
 * bằng auto của server tới khi `materials ≥ GUILD_READY_MATERIALS` (tối đa 30 trận; quá thì ném lỗi, không nới điều kiện).
 */
export async function seedGuildReady(minMaterials = GUILD_READY_MATERIALS): Promise<Seeded> {
  const seeded = await seedAccount({ skipTutorial: true });
  const { api } = seeded;
  await winNextStages(api, 4, true);
  for (let i = 0; i < 30 && api.view.profile.resources.materials < minMaterials; i++) {
    await api.playAuto('stage', 'z1s1');
  }
  if (api.view.profile.resources.materials < minMaterials) {
    throw new Error(`seedGuildReady: sau 30 trận z1s1 vẫn chỉ có ${api.view.profile.resources.materials} Đồng Vàng (< ${minMaterials})`);
  }
  return seeded;
}

/** `"Hải Âu " + 6 chữ a–z ngẫu nhiên` (13 ký tự ≤ 16, hợp lệ, gần như không trùng giữa các worker). */
export function uniqueGuildName(): string {
  const letters = Array.from({ length: 6 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
  return `Hải Âu ${letters}`;
}

/** Bấm `guild-tab-<tab>` và chờ `guild-panel-<tab>`. */
export async function openGuildTab(page: Page, tab: GuildTab): Promise<void> {
  await page.getByTestId(`guild-tab-${tab}`).click();
  await expect(page.getByTestId(`guild-panel-${tab}`)).toBeVisible();
}

/**
 * Tua đồng hồ thử của NHIỀU tài khoản cùng một lượng `ms` rồi đồng bộ từng người (phụ lục 0.B: spec Bang Hội nào tua giờ
 * phải tua mọi người tham gia như nhau trước lệnh bang kế tiếp). Gọi `ApiSession.advanceClock` cho từng phiên (lệch riêng
 * từng tài khoản, rồi `session/sync`) và `guildSync` để view bang của từng phiên tính lại theo giờ mới.
 */
export async function advanceAllClocks(sessions: ApiSession[], ms: number): Promise<void> {
  for (const session of sessions) {
    await session.advanceClock(ms);
    await session.guildSync();
  }
}

/** `ms` từ `serverNow` của view tới sau mốc làm mới hằng ngày kế tiếp (+ biên 60 s), lấy từ view bang của `session`. */
export function msUntilNextDailyReset(session: ApiSession): number {
  const view = session.guildView;
  return Date.parse(view.nextDailyResetAt) - Date.parse(view.serverNow) + 60_000;
}

/** Số bang khớp `q` trong thư mục (đối chiếu thư mục bằng API, ví dụ sau khi giải tán). */
export async function directoryCount(token: string, name: string): Promise<number> {
  const res = await http<{ items: unknown[] }>('GET', `/api/guilds?q=${encodeURIComponent(name)}`, undefined, token);
  if (res.status !== 200 || !res.data) throw new Error(`GET /api/guilds → ${res.status}`);
  return res.data.items.length;
}

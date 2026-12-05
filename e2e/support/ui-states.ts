/**
 * Trợ giúp riêng cho các test trạng thái màn ngoài trận (`ui-states.spec.ts`, `journey-reload.spec.ts`):
 * chuẩn bị tài khoản nhanh bằng API rồi đăng nhập QUA GIAO DIỆN.
 */
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ApiSession } from './api';
import type { StageId } from '../../src/contracts/content';
import { gotoHash, isStageMode, loginViaUi, newCredentials, screen } from './app';
import type { Credentials } from './app';

export interface Seeded {
  creds: Credentials;
  api: ApiSession;
}

/** Đăng ký bằng API (creds tự sinh), bỏ qua hướng dẫn. Gọi `api.dispose()` khi xong. */
export async function seedAccount(options: { skipTutorial?: boolean } = {}): Promise<Seeded> {
  const creds = newCredentials();
  const api = await ApiSession.register(creds.username, creds.password);
  if (options.skipTutorial !== false) await api.skipTutorial();
  return { creds, api };
}

/**
 * Thắng `count` màn chiến dịch kế tiếp bằng auto của server (không ký hợp đồng). `upgrade` = nâng đều
 * trước mỗi màn (cần để qua màn khó hơn; để `false` nếu test cần giữ Đồng Vàng).
 * Thua thì chơi lại màn đã qua gần nhất rồi thử lại.
 */
export async function winNextStages(api: ApiSession, count: number, upgrade = false): Promise<StageId[]> {
  const won: StageId[] = [];
  for (let i = 0; i < count; i++) {
    const stage = await playNextStage(api, upgrade);
    if (stage === null) break;
    won.push(stage);
  }
  return won;
}

/** Đánh màn kế tiếp tới khi thắng (tối đa 5 lần); trả id màn, hoặc null nếu hết chiến dịch. */
export async function playNextStage(api: ApiSession, upgrade: boolean): Promise<StageId | null> {
  const stage = api.view.derived.nextStageId;
  if (stage === null) return null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (upgrade) await api.upgradeEvenly();
    const { report } = await api.playAuto('stage', stage);
    if (report.result.outcome === 'victory') return stage;
    const cleared = api.catalog.stages.filter((s) => (api.view.profile.stages[s.id]?.clears ?? 0) > 0);
    const farm = cleared[cleared.length - 1];
    if (farm) await api.playAuto('stage', farm.id);
  }
  throw new Error(`Auto không qua được màn ${stage}`);
}

/** Đăng nhập qua UI rồi tới `hash` (mặc định ở lại trạm) và chờ màn đích hiện. */
export async function signInAt(page: Page, creds: Credentials, hash = '#/', screenName = 'hub'): Promise<void> {
  await loginViaUi(page, creds);
  await expect(screen(page, 'hub')).toBeVisible();
  if (hash !== '#/') await gotoHash(page, hash);
  await expect(screen(page, screenName)).toBeVisible();
}

/** Cuối hash `#/…/<id>` của URL hiện tại. */
export function lastSegment(url: string): string {
  return url.split('#')[1]?.split('/').filter(Boolean).pop() ?? '';
}

/** Bỏ dấu tiếng Việt + hạ chữ thường (đủ cho kiểm "tìm không dấu"). */
export function stripDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

/** Khung hẹp (< 768): chi tiết là bảng trượt, hợp đồng/thử thách là accordion, thanh nav dưới bị sheet che. */
export function isMobileViewport(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 768;
}

/** Đóng chi tiết màn trên hải đồ (Esc) và chờ về `#/campaign`; ở khung rộng chi tiết cũng đóng bằng Esc khi focus trong chi tiết. */
export async function closeStageDetail(page: Page): Promise<void> {
  // Desktop: `Esc` chỉ đóng khi focus nằm trong chi tiết → đưa focus vào tiêu đề chi tiết (mobile: hộp thoại tự bắt `Esc`).
  if (!isMobileViewport(page)) await page.getByTestId('stage-detail').locator('h2').first().focus();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.url()).toMatch(/#\/campaign$/);
}

/** Chọn tab của màn Chiêu mộ (không bấm lại nếu đã mở). */
export async function openContractsTab(page: Page, tab: 'contracts' | 'challenges'): Promise<void> {
  const button = page.getByTestId(`contracts-tab-${tab}`);
  if ((await button.getAttribute('aria-selected')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-selected', 'true');
}

/**
 * Chọn một mục danh sách (hợp đồng / thử thách / băng) nếu chưa chọn. ≥ 768 mục chọn có `aria-current`;
 * < 768 (accordion) mục mở có `aria-expanded="true"` — bấm lại mục đang mở sẽ thu gọn nên KHÔNG bấm khi đã chọn.
 */
export async function selectListItem(page: Page, item: Locator): Promise<void> {
  const attribute = isMobileViewport(page) ? 'aria-expanded' : 'aria-current';
  await expect(item).toBeVisible();
  if ((await item.getAttribute(attribute)) !== 'true') await item.click();
  await expect(item).toHaveAttribute(attribute, 'true');
}

/** Mở tab Giấy chiêu mộ và chọn hợp đồng `id`. */
export async function selectContract(page: Page, id: string): Promise<void> {
  await openContractsTab(page, 'contracts');
  await selectListItem(page, page.getByTestId(`contract-${id}`));
}

/** Mở tab Thử thách và chọn thử thách `id`. */
export async function selectChallenge(page: Page, id: string): Promise<void> {
  await openContractsTab(page, 'challenges');
  await selectListItem(page, page.getByTestId(`challenge-${id}`));
}

/**
 * Chọn băng đối thủ ở Đấu trường. ≥ 768 chọn → chi tiết nằm cạnh; < 768 bấm mục luôn mở bảng trượt
 * `arena-bot-sheet` (chứa `arena-fight-<id>`).
 */
export async function selectArenaBot(page: Page, botId: string): Promise<void> {
  const item = page.getByTestId(`arena-bot-${botId}`);
  await expect(item).toBeVisible();
  if (isMobileViewport(page)) {
    await item.click();
    await expect(page.getByTestId('arena-bot-sheet')).toBeVisible();
  } else {
    if ((await item.getAttribute('aria-current')) !== 'true') await item.click();
    await expect(item).toHaveAttribute('aria-current', 'true');
  }
  await expect(page.getByTestId(`arena-fight-${botId}`)).toBeVisible();
}

/** Đóng bảng băng đối thủ (mobile) bằng Esc. */
export async function closeArenaSheet(page: Page): Promise<void> {
  if (isMobileViewport(page)) {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('arena-bot-sheet')).toHaveCount(0);
  }
}

/** Đặt đội Đấu trường (3 người mạnh nhất) bằng API nếu đang trống. */
export async function ensureArenaTeam(api: ApiSession): Promise<void> {
  if (api.view.profile.formations.arena.some((slot) => slot !== null)) return;
  await api.setFormation('arena', api.suggestSlots(3));
}

/**
 * Ô tìm + bộ lọc của Thuỷ thủ đoàn: ở cảnh sân khấu nằm trong popover sau `roster-filter-toggle` (bấm mở nếu đang đóng);
 * màn cũ (mobile) luôn hiện nên không làm gì.
 */
export async function openRosterFilter(page: Page): Promise<void> {
  const toggle = page.getByTestId('roster-filter-toggle');
  if ((await toggle.count()) === 0) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** So sánh nhân vật: ở sân khấu nằm sau `hero-compare-toggle` (popover); màn cũ không có nút nên bỏ qua. */
export async function openHeroCompare(page: Page): Promise<void> {
  const toggle = page.getByTestId('hero-compare-toggle');
  if ((await toggle.count()) === 0) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(page.getByTestId('hero-compare-select')).toBeVisible();
}

/**
 * Hải đồ: ở sân khấu chỉ khu ĐANG MỞ được dựng (`zone-<id>`, `zone-progress-<id>`, `zone-lock-reason-<id>`, nút màn) nên phải bấm
 * `zone-tab-<id>` trước; màn cũ (mobile) dựng đủ mọi khu và bấm chip khu chỉ cuộn tới khu — nên chỉ bấm khi ở sân khấu.
 */
export async function openZoneTab(page: Page, zoneId: string): Promise<void> {
  if (await isStageMode(page)) await page.getByTestId(`zone-tab-${zoneId}`).click();
  await expect(page.getByTestId(`zone-${zoneId}`)).toBeVisible();
}

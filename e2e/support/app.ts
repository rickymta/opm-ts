/**
 * Trợ giúp điều khiển GIAO DIỆN cho E2E (đăng ký/đăng nhập, trận đấu, kiểm bố cục).
 * Chỉ dùng `data-testid` ổn định của ứng dụng. Phần gọi API trực tiếp nằm ở `./api`.
 */
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { FactionId } from '../../src/contracts/profile';
import { ApiSession, randomPassword, randomUsername } from './api';

export interface Credentials {
  username: string;
  password: string;
}

export function newCredentials(prefix = 'e2e'): Credentials {
  return { username: randomUsername(prefix), password: randomPassword() };
}

export function screen(page: Page, name: string): Locator {
  return page.getByTestId(`screen-${name}`);
}

/** Mở ứng dụng ở màn đăng nhập (chưa có phiên). */
export async function openLogin(page: Page): Promise<void> {
  await page.goto('/');
  await expect(screen(page, 'login')).toBeVisible();
}

async function fillAuthForm(page: Page, creds: Credentials): Promise<void> {
  await page.getByTestId('login-username').fill(creds.username);
  await page.getByTestId('login-password').fill(creds.password);
  await page.getByTestId('login-submit').click();
}

/** Chuyển form sang chế độ Đăng ký (form mở mặc định ở Đăng nhập). */
export async function switchToRegister(page: Page): Promise<void> {
  const password = page.getByTestId('login-password');
  if ((await password.getAttribute('autocomplete')) !== 'new-password') {
    await page.getByTestId('login-toggle-mode').click();
  }
  await expect(password).toHaveAttribute('autocomplete', 'new-password');
}

/** Đăng ký tài khoản mới QUA GIAO DIỆN; hồ sơ mới được đưa thẳng tới màn Mở đầu. */
export async function registerViaUi(page: Page, creds: Credentials = newCredentials()): Promise<Credentials> {
  await openLogin(page);
  await switchToRegister(page);
  await fillAuthForm(page, creds);
  await expect(screen(page, 'intro')).toBeVisible();
  return creds;
}

export type MentorId = 'mentor_common' | 'mentor_marine' | 'mentor_pirate';

export function mentorOf(faction: FactionId | null): MentorId {
  return faction === 'marine' ? 'mentor_marine' : faction === 'pirate' ? 'mentor_pirate' : 'mentor_common';
}

/** Bước đang hiện ở màn Mở đầu (`data-step` trên `screen-intro`): common | faction | mentor. */
export async function introStep(page: Page): Promise<string | null> {
  return screen(page, 'intro').getAttribute('data-step');
}

/** Người đang nói ở màn Mở đầu (`data-mentor` trên `intro-speaker`). */
export async function expectSpeaker(page: Page, mentor: MentorId): Promise<void> {
  await expect(page.getByTestId('intro-speaker')).toHaveAttribute('data-mentor', mentor);
}

/** Nghe hết lời Lão Đăng (bước `common`) → tới bước chọn phe. */
export async function passCommonTalk(page: Page): Promise<void> {
  const intro = screen(page, 'intro');
  await expect(intro).toHaveAttribute('data-step', 'common');
  await expect(async () => {
    if ((await intro.getAttribute('data-step')) === 'common') await page.getByTestId('intro-next').click({ timeout: 1_000 });
    await expect(intro).toHaveAttribute('data-step', 'faction', { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/** Ở bước chọn phe: xem trước một phe rồi xác nhận → tới bước người hướng dẫn của phe. */
export async function chooseFactionViaUi(page: Page, faction: FactionId): Promise<void> {
  await page.getByTestId(`faction-card-${faction}`).click();
  await expect(page.getByTestId('faction-preview')).toHaveAttribute('data-faction', faction);
  await page.getByTestId('faction-confirm').click();
  await expect(screen(page, 'intro')).toHaveAttribute('data-step', 'mentor', { timeout: 15_000 });
  await expectSpeaker(page, mentorOf(faction));
}

/** Nghe hết lời người hướng dẫn của phe rồi bấm `mentor-continue` (hồ sơ mới → màn Bố trí trận đầu). */
export async function passMentorTalk(page: Page): Promise<void> {
  const done = page.getByTestId('mentor-continue');
  await expect(async () => {
    if (!(await done.isVisible())) await page.getByTestId('intro-next').click({ timeout: 1_000 });
    await expect(done).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await done.click();
}

/**
 * Hồ sơ mới đang ở màn Mở đầu: đi hết phần mở đầu QUA GIAO DIỆN (Lão Đăng → chọn phe → người hướng
 * dẫn của phe → "Vào trận đầu") và dừng ở màn Bố trí đội của trận đầu.
 */
export async function passOnboarding(page: Page, faction: FactionId = 'marine'): Promise<void> {
  await passCommonTalk(page);
  await chooseFactionViaUi(page, faction);
  await passMentorTalk(page);
  await expect(screen(page, 'formation')).toBeVisible({ timeout: 15_000 });
}

/** Đăng nhập qua giao diện (không khẳng định màn đích — hồ sơ mới vào Mở đầu, hồ sơ cũ vào Trạm). */
export async function loginViaUi(page: Page, creds: Credentials): Promise<void> {
  await openLogin(page);
  await fillAuthForm(page, creds);
  await expect(screen(page, 'login')).toBeHidden();
}

/** JWT của phiên đang mở (đọc từ `localStorage['tch.auth']`). */
export async function tokenOf(page: Page): Promise<string> {
  const token = await page.evaluate(() => {
    const raw = window.localStorage.getItem('tch.auth');
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw) as { token?: unknown };
      return typeof saved.token === 'string' ? saved.token : null;
    } catch {
      return null;
    }
  });
  if (!token) throw new Error('Trang chưa có phiên đăng nhập (thiếu tch.auth)');
  return token;
}

/** Phiên API + hub dùng chung token với trang (nhớ `dispose()`). */
export async function apiFor(page: Page): Promise<ApiSession> {
  return ApiSession.connect(await tokenOf(page));
}

/**
 * Bản sao của `STAGE_QUERY` (`src/ui/stage/useStageMode.ts`): viewport ngang ≥ 4:3, rộng ≥ 768 và cao ≥ 540 thì sảnh,
 * bố trí và trận dựng trong "cửa sổ game" (không có thanh trên / thanh nav của Shell).
 */
export const STAGE_QUERY = '(min-aspect-ratio: 4/3) and (min-width: 768px) and (min-height: 540px)';

/** Trang đang ở chế độ sân khấu (desktop 1440 × 900: có; mobile-360: không). */
export async function isStageMode(page: Page): Promise<boolean> {
  return page.evaluate((query) => window.matchMedia(query).matches, STAGE_QUERY);
}

/**
 * Về Bến cảng (hub). Nơi còn thanh Shell thì bấm `nav-hub`; ở cảnh sân khấu (bố trí / trận) không có thanh
 * đó nên đổi hash (tương đương điều hướng từ thanh địa chỉ).
 */
export async function goHub(page: Page): Promise<void> {
  const nav = page.getByTestId('nav-hub');
  if ((await nav.count()) > 0 && (await nav.isVisible().catch(() => false))) await nav.click();
  else await gotoHash(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
}

/**
 * Hub ở chế độ sân khấu: `hub-progress` / `hub-zone-*` nằm ở tab "Hải trình" (bấm `hub-voyage`);
 * nơi không có tab (mobile) thì không làm gì.
 */
export async function openHubProgress(page: Page): Promise<void> {
  const voyage = page.getByTestId('hub-voyage');
  if ((await voyage.count()) === 0) return;
  if ((await page.getByTestId('hub-progress').isVisible().catch(() => false)) === false) await voyage.click();
  await expect(page.getByTestId('hub-progress')).toBeVisible();
}

/** Mở Hải đồ từ Bến cảng: thanh nav (mobile / Shell) hoặc ô lối vào của cảnh sân khấu. */
export async function openCampaignFromHub(page: Page): Promise<void> {
  const nav = page.getByTestId('nav-campaign');
  if ((await nav.count()) > 0) await nav.click();
  else await page.getByTestId('hub-shortcut-campaign').click();
  await expect(screen(page, 'campaign')).toBeVisible();
}

/** Mở Trạm Tiếp Tế từ Bến cảng (cảnh sân khấu: toà nhà; màn đáp ứng: ô lối vào — cùng testid). */
export async function openSupplyFromHub(page: Page): Promise<void> {
  await goHub(page);
  await page.getByTestId('hub-shortcut-supply').click();
  await expect(screen(page, 'supply')).toBeVisible();
}

/** Đi tới một route theo hash mà không tải lại trang. */
export async function gotoHash(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    window.location.hash = target;
  }, hash);
}

// ── Trận đấu ────────────────────────────────────────────────────────────────────────
export function commandPanel(page: Page): Locator {
  return page.getByTestId('command-panel');
}

/** Bỏ qua lớp hướng dẫn trong trận nếu đang hiện (màn z1s1). */
export async function dismissCoach(page: Page): Promise<void> {
  const skip = page.getByTestId('coach-skip');
  if (await skip.isVisible().catch(() => false)) {
    await skip.click().catch(() => undefined);
  }
}

/** Chờ tới lượt người chơi và nhập được (bảng lệnh không còn `data-locked`). */
export async function waitForPlayerInput(page: Page, timeout = 30_000): Promise<void> {
  await expect(screen(page, 'battle')).toBeVisible({ timeout });
  await expect(async () => {
    await dismissCoach(page);
    await expect(page.locator('[data-testid="command-panel"]:not([data-locked])')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout });
}

/**
 * Đánh TAY một lượt bằng chuột/chạm: chọn kỹ năng dùng được đầu tiên → chọn đích (nếu kỹ năng
 * cần) → Xác nhận. Trả về id kỹ năng đã dùng.
 */
export async function playManualTurn(page: Page): Promise<string> {
  await waitForPlayerInput(page);
  const skill = page.locator('[data-testid^="skill-"][data-usable="true"]').first();
  await expect(skill).toBeVisible();
  const testId = (await skill.getAttribute('data-testid')) ?? '';
  await skill.click();
  const panel = commandPanel(page);
  await expect(panel).not.toHaveAttribute('data-phase', 'idle');
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    await page.locator('[data-testid^="cell-"][data-targetable]').first().click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  await page.getByTestId('confirm-action').click();
  return testId.replace(/^skill-/, '');
}

export async function setAuto(page: Page, on: boolean): Promise<void> {
  const toggle = page.getByTestId('auto-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-pressed')) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', String(on));
}

export async function setFastSpeed(page: Page): Promise<void> {
  const toggle = page.getByTestId('speed-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('data-speed')) !== 'fast') await toggle.click();
  await expect(toggle).toHaveAttribute('data-speed', 'fast');
}

/** Bật auto + tốc độ nhanh rồi chờ tới màn kết quả (bấm "bỏ qua diễn biến" khi có để đi nhanh). */
export async function autoPlayToResult(page: Page, timeout = 150_000): Promise<void> {
  await expect(screen(page, 'battle')).toBeVisible();
  await dismissCoach(page);
  await setFastSpeed(page);
  await setAuto(page, true);
  const deadline = Date.now() + timeout;
  const result = screen(page, 'result');
  while (!(await result.isVisible().catch(() => false))) {
    if (Date.now() > deadline) throw new Error('Trận không kết thúc trong thời gian cho phép');
    await dismissCoach(page);
    const skip = page.getByTestId('skip-playback');
    if (await skip.isVisible().catch(() => false)) await skip.click({ timeout: 1_000 }).catch(() => undefined);
    await page.waitForTimeout(120);
  }
  await expect(page.getByTestId('result-outcome')).toBeVisible();
}

/** Bỏ cuộc trận đang đánh qua giao diện (có hộp xác nhận) và chờ màn kết quả. */
export async function forfeitViaUi(page: Page): Promise<void> {
  await dismissCoach(page);
  await page.getByTestId('forfeit').click();
  await expect(page.getByTestId('dialog')).toBeVisible();
  await page.getByTestId('dialog-confirm').click();
  await expect(screen(page, 'result')).toBeVisible({ timeout: 30_000 });
}

/** Từ màn Bố trí đội: bấm Xuất kích và chờ màn trận. */
export async function deploy(page: Page): Promise<void> {
  await expect(screen(page, 'formation')).toBeVisible();
  await page.getByTestId('formation-start').click();
  await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
  await expect(commandPanel(page)).toBeVisible({ timeout: 30_000 });
}

// ── Bố cục ──────────────────────────────────────────────────────────────────────────
/**
 * Tỉ lệ co của sân khấu (đo được / thiết kế): `rect.width / offsetWidth` của `data-testid="stage"`; 1 khi không có sân
 * khấu (mobile, màn không dựng trong cửa sổ game). Đổi px đo được → px thiết kế bằng cách chia cho giá trị này.
 */
export async function stageScale(page: Page): Promise<number> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-testid="stage"]');
    return stage && stage.offsetWidth > 0 ? stage.getBoundingClientRect().width / stage.offsetWidth : 1;
  });
}

/** Vùng cuộn của trang: lớp trang `stage-page` ở chế độ sân khấu (không có thì cuộn bằng window → null). */
export function pageScroller(page: Page): Locator {
  return page.getByTestId('stage-page');
}

/**
 * Trang không được cuộn ngang ở khung hiện tại. Ở sân khấu thì kiểm vùng cuộn `stage-page` (không cuộn ngang) và nội dung
 * không tràn khỏi hộp sân khấu; ngoài sân khấu kiểm window như cũ (luôn kiểm cả window).
 */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const size = await page.evaluate(() => {
    const doc = { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
    const scroller = document.querySelector<HTMLElement>('[data-testid="stage-page"]');
    const stage = document.querySelector<HTMLElement>('[data-testid="stage"]');
    let overflow: string | null = null;
    if (stage) {
      const st = stage.getBoundingClientRect();
      const host = scroller ?? stage;
      for (const el of Array.from(host.querySelectorAll<HTMLElement>('main, main > *, [data-testid^="screen-"]'))) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > st.right + 8 || r.left < st.left - 8)) {
          overflow = `${el.getAttribute('data-testid') ?? el.tagName} [${Math.round(r.left)}, ${Math.round(r.right)}] ngoài hộp sân khấu [${Math.round(st.left)}, ${Math.round(st.right)}]`;
          break;
        }
      }
    }
    return { ...doc, scroller: scroller ? { scrollWidth: scroller.scrollWidth, clientWidth: scroller.clientWidth } : null, overflow };
  });
  expect(size.scrollWidth, 'không được cuộn ngang (window)').toBeLessThanOrEqual(size.clientWidth);
  if (size.scroller) expect(size.scroller.scrollWidth, 'không được cuộn ngang (stage-page)').toBeLessThanOrEqual(size.scroller.clientWidth);
  expect(size.overflow, 'nội dung không tràn khỏi hộp sân khấu').toBeNull();
}

/**
 * Phần tử phải nhìn thấy mà không cần cuộn: ở sân khấu, cuộn `stage-page` về đầu rồi đòi khung của phần tử nằm trọn trong khung của
 * vùng cuộn VÀ trong khung nhìn; ngoài sân khấu, cuộn window về đầu rồi `toBeInViewport`.
 */
export async function expectVisibleWithoutScroll(page: Page, locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  const scroller = pageScroller(page);
  if ((await scroller.count()) > 0) {
    await scroller.evaluate((el) => el.scrollTo(0, 0));
    const view = page.viewportSize() ?? { width: 1440, height: 900 };
    const [box, area] = [await locator.boundingBox(), await scroller.boundingBox()];
    expect(box, 'phần tử phải có khung').not.toBeNull();
    expect(area, 'vùng cuộn phải có khung').not.toBeNull();
    if (!box || !area) return;
    const tol = 1;
    expect(box.y, 'trên trong vùng cuộn').toBeGreaterThanOrEqual(area.y - tol);
    expect(box.y + box.height, 'dưới trong vùng cuộn (không cần cuộn)').toBeLessThanOrEqual(area.y + area.height + tol);
    expect(box.x + box.width, 'phải trong vùng cuộn').toBeLessThanOrEqual(area.x + area.width + tol);
    expect(box.y + box.height, 'dưới trong khung nhìn').toBeLessThanOrEqual(view.height + tol);
    return;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(locator).toBeInViewport({ ratio: 0.99 });
}

/**
 * Mỗi phần tử (đang hiện) phải có vùng chạm tối thiểu `min` × `min` px. `min` tính theo px THIẾT KẾ: ở sân khấu mốc đo được là
 * `min × stageScale` (vd 44 × 0,9 ≈ 39,6 ở 1440 × 900); ngoài sân khấu tỉ lệ là 1 nên giữ nguyên.
 */
export async function expectTapTarget(locator: Locator, min = 44): Promise<void> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, 'phần tử phải có khung').not.toBeNull();
  if (!box) return;
  const scale = await stageScale(locator.page());
  expect(box.width, 'chiều rộng vùng chạm').toBeGreaterThanOrEqual(min * scale - 0.5);
  expect(box.height, 'chiều cao vùng chạm').toBeGreaterThanOrEqual(min * scale - 0.5);
}

/**
 * Số hiển thị trên chip tài nguyên ở thanh trên (`res-materials` / `res-tokens`). Chip chỉ hiện từ 1200px
 * (ở hub sân khấu là pill tài nguyên cùng testid) nên đọc `textContent` (không phụ thuộc hiển thị); muốn số "thật" ở mọi khung dùng `serverResource`.
 */
export async function resourceValue(page: Page, kind: 'materials' | 'tokens'): Promise<number> {
  const text = ((await page.getByTestId(`res-${kind}`).textContent()) ?? '').replace(/[^\d]/g, '');
  return Number(text);
}

/** Số tài nguyên theo SERVER (mọi khung, kể cả mobile nơi chip thanh trên ẩn). */
export async function serverResource(page: Page, kind: 'materials' | 'tokens'): Promise<number> {
  const session = await apiFor(page);
  try {
    return session.view.profile.resources[kind];
  } finally {
    await session.dispose();
  }
}

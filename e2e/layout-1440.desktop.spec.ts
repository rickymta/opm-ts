/**
 * Bố cục desktop 1440 × 900 (chỉ project desktop) theo đặc tả giao diện mục 6.4: đo bằng `boundingBox`
 * (sai số ±8 px, chỉ khẳng định quan hệ chắc chắn): không cuộn ngang, cụm trái/phải đúng cột, và MỖI màn
 * đúng MỘT nút `.btn--primary` đang hiển thị — trừ màn danh sách không có hành động (bằng 0 theo đặc tả:
 * Thuỷ thủ đoàn `#/roster` và Cài đặt `#/settings`, mục 4.5 / 4.12 — không có nút chính).
 *
 * Ba route lõi (hub `#/`, bố trí `#/formation/...`, trận `#/battle`) ở khung ngang dựng thành "cửa sổ game"
 * (`Stage`: hộp thiết kế 1600 × 1000 ở 1440 × 900, co bằng transform 0,9) nên KHÔNG đo theo cột của Shell mà theo
 * vùng của sân khấu: giá trị `boundingBox` đã nhân tỉ lệ co, vị trí tính theo tỉ lệ của hộp sân khấu. Các màn còn
 * lại vẫn dùng Shell và giữ nguyên số đo cột.
 *
 * Một tài khoản chuẩn bị bằng API cho MỖI worker (`beforeAll`, tới trước màn z2s1, đã có đội Đấu trường);
 * mỗi test đăng nhập lại qua giao diện.
 */
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ApiSession, http } from './support/api';
import type { Credentials } from './support/app';
import {
  apiFor,
  commandPanel,
  expectNoHorizontalScroll,
  forfeitViaUi,
  deploy,
  gotoHash,
  loginViaUi,
  newCredentials,
  passCommonTalk,
  registerViaUi,
  screen,
  expectVisibleWithoutScroll,
  waitForPlayerInput,
} from './support/app';
import { tabUntil } from './support/journey';
import { uniqueGuildName } from './support/guild';
import { ensureArenaTeam, openContractsTab, selectChallenge, selectContract } from './support/ui-states';

const TOL = 8;

interface Prepared {
  creds: Credentials;
  nextStage: string;
  botId: string;
}

let prepared: Prepared | null = null;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  const creds = newCredentials('l14');
  const api = await ApiSession.register(creds.username, creds.password);
  try {
    await api.skipTutorial();
    await api.advanceCampaign('z2s1');
    await api.patchSettings({ autoBattle: false });
    await ensureArenaTeam(api);
    // Đủ Đồng Vàng để test Bang Hội lập bang bằng API (phí lập + dư).
    for (let i = 0; i < 40 && api.view.profile.resources.materials < 700; i++) await api.playAuto('stage', 'z1s1');
    const bot = api.catalog.arenaBots[0];
    if (!bot) throw new Error('catalog không có băng đối thủ');
    prepared = { creds, nextStage: api.view.derived.nextStageId ?? 'z2s1', botId: bot.id };
  } finally {
    await api.dispose();
  }
});

function prep(): Prepared {
  if (!prepared) throw new Error('Chưa chuẩn bị xong tài khoản thử');
  return prepared;
}

async function login(page: Page, hash = '#/'): Promise<void> {
  await loginViaUi(page, prep().creds);
  await gotoHash(page, hash);
}

/** Hủy trận dở (nếu có) bằng API để test sau không vướng `battleInProgress`. */
test.afterEach(async ({ page }) => {
  const token = await page
    .evaluate(() => {
      try {
        return (JSON.parse(window.localStorage.getItem('tch.auth') ?? 'null') as { token?: string } | null)?.token ?? null;
      } catch {
        return null;
      }
    })
    .catch(() => null);
  if (!token) return;
  const api = await ApiSession.connect(token);
  try {
    const id = api.view.activeBattleId;
    if (id) await http('POST', `/api/battles/${id}/forfeit`, undefined, token);
  } finally {
    await api.dispose();
  }
});

// ── Đo đạc ───────────────────────────────────────────────────────────────────────────
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

async function box(locator: Locator, what: string): Promise<Box> {
  await expect(locator.first(), `${what} phải hiện`).toBeVisible();
  const b = await locator.first().boundingBox();
  if (!b) throw new Error(`${what}: không đo được khung`);
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
}

/** `a` nằm hoàn toàn bên trái `b` (cho phép chạm/lấn nhẹ ±TOL). */
function expectLeftOf(a: Box, b: Box, what: string): void {
  expect(a.right, `${what}: cạnh phải bên trái (${Math.round(a.right)}) ≤ cạnh trái bên phải (${Math.round(b.x)})`).toBeLessThanOrEqual(b.x + TOL);
}

/** `a` và `b` cùng một hàng (khoảng dọc giao nhau). */
function expectSameRow(a: Box, b: Box, what: string): void {
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
  expect(overlap, `${what}: hai khối phải cùng hàng (giao nhau theo chiều dọc)`).toBeGreaterThan(0);
}

/** Số nút `.btn--primary` đang hiển thị (có khung, không `visibility:hidden`, không trong `[hidden]`/`aria-hidden`). */
async function visiblePrimaryButtons(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.btn--primary'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(el).visibility !== 'hidden' &&
          el.closest('[hidden]') === null &&
          el.closest('[aria-hidden="true"]') === null
        );
      })
      .map((el) => el.getAttribute('data-testid') ?? el.textContent?.trim() ?? el.tagName),
  );
}

async function expectPrimaryCount(page: Page, expected: number, label: string): Promise<void> {
  // Poll: ngay sau khi đổi cảnh nút của cảnh cũ có thể còn trong lúc chuyển (animation vào/ra) vài khung hình.
  await expect.poll(async () => (await visiblePrimaryButtons(page)).length, { message: `${label}: số nút .btn--primary đang hiển thị` }).toBe(expected);
}

// ── Sân khấu (hub / bố trí / trận) ──────────────────────────────────────────────────
/**
 * Vùng chạm tối thiểu trong sân khấu: 44 px THIẾT KẾ (cùng mốc 44 của màn cũ), tức 44 × tỉ lệ co thật sau transform
 * (1440 × 900 → 0,9 → ≈ 39,6 px đo được). Trừ 0,5 px sai số làm tròn, giống `expectTapTarget`.
 */
const STAGE_TAP_DESIGN_MIN = 44;
/**
 * Sàn cứng cho nút phụ dạng chữ (hiện chỉ `cancel-action`, ≈ 38 px thiết kế): 32 px ĐO ĐƯỢC — trên mức tối thiểu 24 px
 * của WCAG 2.2 (2.5.8) và là thao tác chuột (desktop), còn phím tắt Esc luôn có. Nút chính vẫn phải đạt 44 px thiết kế.
 */
const STAGE_TAP_SECONDARY_MIN = 32;

interface StageGeo {
  box: Box;
  scale: number;
  designHeight: number;
}

/** Hộp `stage` (đã co): phải là khối 16:10 phủ kín khung nhìn 1440 × 900, ở đúng cảnh `scene`, không cuộn ngang. */
async function expectStageFillsViewport(page: Page, scene: string): Promise<StageGeo> {
  const stage = page.getByTestId('stage');
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('data-scene', scene);
  const b = await box(stage, 'stage');
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  expect(Math.abs(b.width / b.height - 1.6), `hộp sân khấu ${Math.round(b.width)} × ${Math.round(b.height)} phải tỉ lệ 16:10`).toBeLessThan(0.01);
  expect(Math.abs(b.width - viewport.width), `hộp sân khấu rộng ${Math.round(b.width)} ≈ ${viewport.width}`).toBeLessThanOrEqual(TOL);
  expect(Math.abs(b.height - viewport.height), `hộp sân khấu cao ${Math.round(b.height)} ≈ ${viewport.height}`).toBeLessThanOrEqual(TOL);
  expect(b.x, 'hộp sân khấu sát mép trái khung nhìn').toBeGreaterThanOrEqual(-TOL);
  expect(b.y, 'hộp sân khấu sát mép trên khung nhìn').toBeGreaterThanOrEqual(-TOL);
  expect(b.right, 'hộp sân khấu không tràn phải').toBeLessThanOrEqual(viewport.width + TOL);
  expect(b.bottom, 'hộp sân khấu không tràn dưới').toBeLessThanOrEqual(viewport.height + TOL);
  const designHeight = Number(await stage.getAttribute('data-stage-h'));
  expect(Math.abs(designHeight - 1000), `chiều cao thiết kế ${designHeight} = 1000 ở tỉ lệ 16:10`).toBeLessThanOrEqual(1);
  await expectNoHorizontalScroll(page);
  // Sân khấu thay hẳn khung Shell: không còn thanh trên / thanh điều hướng (`nav-hub` là nút của SceneFrame, không phải thanh nav).
  await expect(page.getByTestId('topbar')).toHaveCount(0);
  await expect(page.locator('[data-testid^="nav-"]:not([data-testid="nav-settings"]):not([data-testid="nav-hub"])')).toHaveCount(0);
  return { box: b, scale: b.width / 1600, designHeight };
}

/** Tâm của `b` tính theo tỉ lệ (0–1) của hộp sân khấu. */
function rel(b: Box, st: Box): { x: number; y: number } {
  return { x: (b.x + b.width / 2 - st.x) / st.width, y: (b.y + b.height / 2 - st.y) / st.height };
}

/** `b` nằm trọn trong hộp sân khấu (±TOL). */
function expectInside(b: Box, st: Box, what: string): void {
  expect(b.x, `${what}: trái trong sân khấu`).toBeGreaterThanOrEqual(st.x - TOL);
  expect(b.y, `${what}: trên trong sân khấu`).toBeGreaterThanOrEqual(st.y - TOL);
  expect(b.right, `${what}: phải trong sân khấu`).toBeLessThanOrEqual(st.right + TOL);
  expect(b.bottom, `${what}: dưới trong sân khấu`).toBeLessThanOrEqual(st.bottom + TOL);
}

/** Mỗi điều khiển có vùng chạm ≥ 44 px thiết kế sau khi co (xem `STAGE_TAP_DESIGN_MIN`). */
async function expectStageTapTargets(page: Page, geo: StageGeo, selectors: string[], secondary: string[] = []): Promise<void> {
  const min = STAGE_TAP_DESIGN_MIN * geo.scale - 0.5;
  const small: string[] = [];
  for (const selector of secondary) {
    const items = page.locator(selector);
    expect(await items.count(), `${selector}: phải có phần tử`).toBeGreaterThan(0);
    for (let i = 0; i < (await items.count()); i++) {
      const b = await items.nth(i).boundingBox();
      if (b && (b.width < STAGE_TAP_SECONDARY_MIN || b.height < STAGE_TAP_SECONDARY_MIN)) small.push(`${selector}[${i}] ${Math.round(b.width)} × ${Math.round(b.height)} (nút phụ, sàn ${STAGE_TAP_SECONDARY_MIN})`);
    }
  }
  for (const selector of selectors) {
    const items = page.locator(selector);
    const count = await items.count();
    expect(count, `${selector}: phải có phần tử`).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const b = await items.nth(i).boundingBox();
      if (!b) continue; // không hiện (không cần vùng chạm)
      if (b.width < min || b.height < min) small.push(`${selector}[${i}] ${Math.round(b.width)} × ${Math.round(b.height)}`);
    }
  }
  expect(small, `vùng chạm nhỏ hơn ${STAGE_TAP_DESIGN_MIN} px thiết kế (= ${min.toFixed(1)} px đo được)`).toEqual([]);
}

/** `mute-toggle` hiện trong hộp sân khấu và bấm được: đổi `aria-pressed`, rồi trả về trạng thái ban đầu. */
async function expectMuteToggle(page: Page, st: Box, scene: string): Promise<void> {
  const toggle = page.getByTestId('mute-toggle');
  expectInside(await box(toggle, `mute-toggle (${scene})`), st, `mute-toggle (${scene})`);
  const before = await toggle.getAttribute('aria-pressed');
  expect(before, `mute-toggle (${scene}) có aria-pressed`).not.toBeNull();
  const flipped = before === 'true' ? 'false' : 'true';
  await toggle.click();
  await expect(toggle, `mute-toggle (${scene}) đổi aria-pressed`).toHaveAttribute('aria-pressed', flipped);
  await toggle.click();
  await expect(toggle, `mute-toggle (${scene}) trả về trạng thái ban đầu`).toHaveAttribute('aria-pressed', before ?? 'false');
}

/**
 * Khung chung của cảnh (SceneFrame): đúng MỘT `<h1>` ở góc trên trái; cụm phải trên cùng (tài nguyên → tắt tiếng → Cài đặt →
 * [về bến] → quay lại) cùng một hàng, đúng thứ tự trái → phải, nằm trọn trong hộp; nút cụm đủ lớn (44 px thiết kế).
 */
async function expectSceneFrame(page: Page, name: string, geo: StageGeo, options: { resources?: boolean } = {}): Promise<void> {
  const st = geo.box;
  const root = screen(page, name);
  await expect(root.locator('h1'), `screen-${name}: đúng một <h1>`).toHaveCount(1);
  await expect(page.locator('h1'), 'toàn trang đúng một <h1>').toHaveCount(1);
  const title = await box(root.locator('h1'), `h1 của ${name}`);
  expect(rel(title, st).x, `h1 (${name}) ở nửa trái`).toBeLessThan(0.3);
  expect(rel(title, st).y, `h1 (${name}) sát đỉnh`).toBeLessThan(0.12);
  expectInside(title, st, `h1 (${name})`);

  const ids = [...(options.resources === false ? [] : ['res-materials', 'res-tokens']), 'mute-toggle', 'nav-settings'];
  if ((await page.getByTestId('nav-hub').count()) > 0) ids.push('nav-hub');
  if ((await page.getByTestId('scene-back').count()) > 0) ids.push('scene-back');
  const boxes: Box[] = [];
  for (const id of ids) {
    const b = await box(page.getByTestId(id), id);
    expect(rel(b, st).y, `${id} (${name}) ở dải đầu cảnh`).toBeLessThan(0.12);
    expect(rel(b, st).x, `${id} (${name}) ở nửa phải`).toBeGreaterThan(0.55);
    expectInside(b, st, `${id} (${name})`);
    boxes.push(b);
  }
  for (let i = 1; i < boxes.length; i++) {
    const [prev, next] = [boxes[i - 1], boxes[i]];
    if (prev && next) expectLeftOf(prev, next, `${ids[i - 1] ?? ''} / ${ids[i] ?? ''}`);
  }
  await expectStageTapTargets(page, geo, ['[data-testid="mute-toggle"]', '[data-testid="nav-settings"]', ...(ids.includes('scene-back') ? ['[data-testid="scene-back"]'] : [])]);
  await expectMuteToggle(page, st, name);
}

test('hub (sân khấu): hộp 16:10 phủ khung, các cụm HUD đúng vùng, một nút chính', async ({ page }) => {
  await login(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'hub');
  const st = geo.box;
  // Hub có đúng một <h1> (ẩn thị giác, đọc màn hình); tên người chơi / medal ở thẻ người chơi.
  await expect(page.locator('h1')).toHaveCount(1);

  // Góc trên phải: tài nguyên + sức mạnh đấu trường cùng hàng. Dưới trái: tắt tiếng + Cài đặt. Dưới trái trên: huy chương hải trình.
  const res = [await box(page.getByTestId('res-materials'), 'res-materials'), await box(page.getByTestId('res-tokens'), 'res-tokens'), await box(page.getByTestId('hub-power-arena'), 'hub-power-arena')];
  for (const [i, b] of res.entries()) {
    expect(rel(b, st).x, `chip tài nguyên ${i} ở nửa phải`).toBeGreaterThan(0.55);
    expect(rel(b, st).y, `chip tài nguyên ${i} sát đỉnh`).toBeLessThan(0.12);
  }
  expectLeftOf(res[0] as Box, res[1] as Box, 'res-materials / res-tokens');
  expectLeftOf(res[1] as Box, res[2] as Box, 'res-tokens / hub-power-arena');
  const mute = await box(page.getByTestId('mute-toggle'), 'mute-toggle');
  const settings = await box(page.getByTestId('nav-settings'), 'nav-settings');
  for (const [b, name] of [[mute, 'mute-toggle'], [settings, 'nav-settings']] as const) {
    expect(rel(b, st).x, `${name} ở nửa trái`).toBeLessThan(0.2);
    expect(rel(b, st).y, `${name} ở phía dưới`).toBeGreaterThan(0.8);
  }
  expectLeftOf(mute, settings, 'mute-toggle / nav-settings');
  const voyage = await box(page.getByTestId('hub-voyage'), 'hub-voyage');
  expect(rel(voyage, st).x, 'hub-voyage ở góc trái trên').toBeLessThan(0.2);
  expect(rel(voyage, st).y, 'hub-voyage ở nửa trên').toBeLessThan(0.35);
  const challenges = await box(page.getByTestId('hub-activity-challenges'), 'hub-activity-challenges');
  expect(rel(challenges, st).x, 'hub-activity-challenges ở cạnh phải').toBeGreaterThan(0.8);
  expect(rel(challenges, st).y, 'hub-activity-challenges ở nửa trên').toBeLessThan(0.35);

  // Hàng cá nhân góc dưới phải: nhiệm vụ → bố trí → thuỷ thủ → hải đồ, rồi mũi tên gập ở mép phải.
  const row: Box[] = [];
  for (const id of ['hub-personal-quest', 'hub-shortcut-formation', 'hub-shortcut-roster', 'hub-shortcut-campaign', 'hub-personal-fold']) {
    const b = await box(page.getByTestId(id), id);
    expect(rel(b, st).x, `${id} ở nửa phải`).toBeGreaterThan(0.55);
    expect(rel(b, st).y, `${id} ở hàng dưới cùng`).toBeGreaterThan(0.8);
    expectInside(b, st, id);
    row.push(b);
  }
  for (let i = 1; i < row.length; i++) expectLeftOf(row[i - 1] as Box, row[i] as Box, `hàng cá nhân: mục ${i} / ${i + 1}`);

  // Bảng nhiệm vụ bên trái; cầu tàu (vào Hải đồ) trong thế giới, nằm giữa-phải.
  const objective = await box(page.getByTestId('hub-next-objective'), 'hub-next-objective');
  expect(rel(objective, st).x, 'bảng nhiệm vụ ở nửa trái').toBeLessThan(0.3);
  const pier = await box(page.getByTestId('hub-pier'), 'hub-pier');
  expect(rel(pier, st).x, 'hub-pier ở nửa phải').toBeGreaterThan(0.5);
  expect(rel(pier, st).y, 'hub-pier ở giữa theo chiều dọc').toBeGreaterThan(0.25);
  expect(rel(pier, st).y, 'hub-pier ở giữa theo chiều dọc').toBeLessThan(0.75);
  expectInside(await box(page.getByTestId('harbor-promenade'), 'harbor-promenade'), st, 'harbor-promenade');

  for (const id of ['res-materials', 'res-tokens', 'hub-power-arena', 'hub-voyage', 'hub-next-objective', 'mute-toggle', 'nav-settings', 'hub-personal-quest', 'hub-shortcut-formation', 'hub-shortcut-roster', 'hub-shortcut-campaign']) {
    expectInside(await box(page.getByTestId(id), id), st, id);
  }
  await expectMuteToggle(page, st, 'hub');
  await expectPrimaryCount(page, 1, 'hub (sân khấu)');
  await expectStageTapTargets(page, geo, [
    '[data-testid="hub-voyage"]',
    '[data-testid="hub-activity-challenges"]',
    '[data-testid="hub-personal-quest"]',
    '[data-testid="hub-shortcut-formation"]',
    '[data-testid="hub-shortcut-roster"]',
    '[data-testid="hub-shortcut-campaign"]',
    '[data-testid="hub-personal-fold"]',
    '[data-testid="mute-toggle"]',
    '[data-testid="nav-settings"]',
  ]);
});

// Toà nhà ngoài tầm máy ảnh (quán rượu, đấu trường) phải vào khung sân khấu khi nhận focus bàn phím (người dùng bàn phím
// không được mất dấu phần tử đang focus). Tách riêng để lỗi của máy ảnh không che các kiểm tra bố cục của hub.
test('hub (sân khấu): toà nhà nhận focus bàn phím được máy ảnh đưa vào khung (quán rượu → đấu trường)', async ({ page }) => {
  await login(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'hub');
  const st = geo.box;
  for (const id of ['hub-shortcut-contracts', 'hub-shortcut-arena']) {
    // Phím Tab thật (camera chỉ bám khi focus là `:focus-visible`, tức đến từ bàn phím).
    await tabUntil(page, `[data-testid="${id}"]`, { max: 120 });
    await expect
      .poll(async () => {
        const b = await page.getByTestId(id).boundingBox();
        if (!b) return false;
        // Tâm toà nhà nằm trong khung và ≥ 85% bề ngang hiện ra (máy ảnh bị chặn ở đầu thế giới nên toà nhà đầu tiên có thể lẹm vài px).
        const visible = Math.min(b.x + b.width, st.right) - Math.max(b.x, st.x);
        const cx = b.x + b.width / 2;
        return cx > st.x + st.width * 0.1 && cx < st.right - st.width * 0.1 && visible >= b.width * 0.85;
      }, { message: `${id}: máy ảnh đưa toà nhà vào khung sau khi focus`, timeout: 15_000 })
      .toBe(true);
    // Chờ máy ảnh dừng hẳn (vị trí không đổi giữa hai lần đo) trước khi sang toà nhà kế.
    let last = Number.NaN;
    await expect
      .poll(async () => {
        const x = (await page.getByTestId(id).boundingBox())?.x ?? Number.NaN;
        const settled = Math.abs(x - last) < 0.5;
        last = x;
        return settled;
      }, { intervals: [300], message: `${id}: máy ảnh dừng` })
      .toBe(true);
  }
});

// ── Các cảnh còn lại (SceneFrame): vùng của từng cụm ──────────────────────────────────
test('tân thủ (Mở đầu): người dẫn lớn dưới trái, hội thoại dưới, nút Tiếp góc dưới phải; hai thẻ phe cạnh nhau; một nút chính', async ({ page }) => {
  await registerViaUi(page);
  const geo = await expectStageFillsViewport(page, 'intro');
  const st = geo.box;
  await expectSceneFrame(page, 'intro', geo, { resources: false });
  const speaker = await box(page.getByTestId('intro-speaker'), 'intro-speaker');
  const dialogue = await box(page.getByTestId('screen-intro').locator('p.in-text'), 'hội thoại');
  const next = await box(page.getByTestId('intro-next'), 'intro-next');
  expect(rel(speaker, st).x, 'người dẫn ở nửa trái').toBeLessThan(0.3);
  expect(rel(speaker, st).y, 'người dẫn ở nửa dưới').toBeGreaterThan(0.5);
  expect(speaker.width / geo.scale, `người dẫn lớn (${Math.round(speaker.width / geo.scale)} thiết kế ≥ 240)`).toBeGreaterThanOrEqual(240);
  expect(rel(dialogue, st).y, 'hộp hội thoại ở nửa dưới').toBeGreaterThan(0.6);
  expect(rel(next, st).x, 'intro-next ở góc dưới phải (ngang)').toBeGreaterThan(0.75);
  expect(rel(next, st).y, 'intro-next ở góc dưới phải (dọc)').toBeGreaterThan(0.75);
  expectInside(next, st, 'intro-next');
  await expectPrimaryCount(page, 1, 'tân thủ (Lão Đăng)');
  await expectStageTapTargets(page, geo, ['[data-testid="intro-next"]']);

  await passCommonTalk(page);
  await expect(screen(page, 'intro')).toHaveAttribute('data-step', 'faction');
  const marine = await box(page.getByTestId('faction-card-marine'), 'thẻ Hải quân');
  const pirate = await box(page.getByTestId('faction-card-pirate'), 'thẻ Hải tặc');
  expectLeftOf(marine, pirate, 'hai thẻ phe');
  expect(Math.abs(marine.y - pirate.y), 'hai thẻ phe cùng hàng').toBeLessThanOrEqual(TOL);
  // Bước chọn phe vẫn giữ người dẫn bên trái các thẻ.
  expectLeftOf(await box(page.getByTestId('intro-speaker'), 'intro-speaker (chọn phe)'), marine, 'người dẫn / thẻ phe');
  for (const [b, name] of [[marine, 'thẻ Hải quân'], [pirate, 'thẻ Hải tặc']] as const) expectInside(b, st, name);
  await expectPrimaryCount(page, 1, 'tân thủ (chọn phe)');
  await expectNoHorizontalScroll(page);
});

test('hải đồ (sân khấu): tab khu bên trái, hải đồ ở giữa, chi tiết màn bên phải với Ra khơi ghim đáy; một nút chính khi có chi tiết', async ({ page }) => {
  await login(page, `#/campaign/${prep().nextStage}`);
  await expect(screen(page, 'campaign')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'campaign');
  const st = geo.box;
  await expectSceneFrame(page, 'campaign', geo);

  // Chỉ khu ĐANG MỞ được dựng: lấy id từ tab `aria-current`.
  const activeTab = page.locator('[data-testid^="zone-tab-"][aria-current="true"]');
  await expect(activeTab).toHaveCount(1);
  const zoneId = ((await activeTab.getAttribute('data-testid')) ?? '').replace('zone-tab-', '');
  await expect(page.locator('[data-testid^="zone-"][data-testid$="' + zoneId + '"]:not([data-testid^="zone-tab-"])').first()).toBeVisible();
  const tab = await box(activeTab, `zone-tab-${zoneId}`);
  const zone = await box(page.getByTestId(`zone-${zoneId}`), `zone-${zoneId}`);
  const detail = await box(page.getByTestId('stage-detail'), 'stage-detail');
  expect(rel(tab, st).x, 'tab khu ở cột trái').toBeLessThan(0.3);
  expectLeftOf(tab, zone, 'tab khu / hải đồ');
  expectLeftOf(zone, detail, 'hải đồ / chi tiết');
  expect(rel(detail, st).x, 'chi tiết ở cột phải').toBeGreaterThan(0.7);
  expect(zone.width, `hải đồ rộng ${Math.round(zone.width)} ≫ chi tiết ${Math.round(detail.width)}`).toBeGreaterThan(detail.width * 1.3);
  const node = await box(page.getByTestId(`stage-node-${prep().nextStage}`), 'nút màn kế tiếp');
  expectInside(node, zone, 'nút màn trong khu');
  const deployBox = await box(page.getByTestId('stage-deploy'), 'stage-deploy');
  expectInside(deployBox, detail, 'stage-deploy trong chi tiết');
  expect(rel(deployBox, st).y, 'stage-deploy ghim đáy chi tiết').toBeGreaterThan(0.8);
  for (const [b, name] of [[zone, 'khu'], [detail, 'chi tiết']] as const) expectInside(b, st, name);
  await expectPrimaryCount(page, 1, 'hải đồ + chi tiết: Ra khơi');
  await expectVisibleWithoutScroll(page, page.getByTestId('stage-deploy'));
  await expectStageTapTargets(page, geo, ['[data-testid="stage-deploy"]', `[data-testid^="zone-tab-"]`]);

  // Chưa chọn màn: khối gợi ý cũng ở cột phải; vẫn còn đúng một nút chính (nút vào màn kế tiếp, như màn cũ).
  await gotoHash(page, '#/campaign');
  const empty = await box(page.getByTestId('stage-detail-empty'), 'stage-detail-empty');
  expect(rel(empty, st).x, 'khối gợi ý ở cột phải').toBeGreaterThan(0.7);
  expectInside(empty, st, 'stage-detail-empty');
  await expectPrimaryCount(page, 1, 'hải đồ chưa chọn màn: nút vào màn kế tiếp (`cs-deploy` không testid)');
  // Màn khoá: Ra khơi vẫn là nút chính (vô hiệu).
  await gotoHash(page, '#/campaign/z3s4');
  await expect(page.getByTestId('stage-deploy')).toHaveAttribute('aria-disabled', 'true');
  await expectPrimaryCount(page, 1, 'hải đồ + màn khoá');
  await expectNoHorizontalScroll(page);
});

test('thuỷ thủ đoàn (sân khấu): dải thẻ ở đáy, hồ sơ giữa-phải, tab bên phải, nâng cấp là nút chính duy nhất, thẻ đang xem có aria-current', async ({ page }) => {
  await login(page, '#/roster/de_chan');
  await expect(screen(page, 'hero')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'hero');
  const st = geo.box;
  await expectSceneFrame(page, 'hero', geo);
  const card = await box(page.getByTestId('hero-card-de_chan'), 'hero-card-de_chan');
  const filter = await box(page.getByTestId('roster-filter-toggle'), 'roster-filter-toggle');
  const prev = await box(page.getByTestId('hero-prev'), 'hero-prev');
  const next = await box(page.getByTestId('hero-next'), 'hero-next');
  const level = await box(page.getByTestId('hero-level'), 'hero-level');
  const stats = await box(page.getByTestId('hero-stats'), 'hero-stats');
  const tabs = [await box(page.getByTestId('hero-tab-upgrade'), 'hero-tab-upgrade'), await box(page.getByTestId('hero-tab-profile'), 'hero-tab-profile')];
  const levelUp = await box(page.getByTestId('hero-levelup'), 'hero-levelup');
  const compare = await box(page.getByTestId('hero-compare-toggle'), 'hero-compare-toggle');
  for (const [b, name] of [[card, 'thẻ nhân vật'], [filter, 'bộ lọc'], [prev, 'hero-prev'], [next, 'hero-next']] as const) {
    expect(rel(b, st).y, `${name} ở dải đáy`).toBeGreaterThan(0.8);
    expectInside(b, st, name);
  }
  expectLeftOf(filter, prev, 'bộ lọc / hero-prev');
  expectLeftOf(prev, card, 'hero-prev / thẻ');
  expectLeftOf(card, next, 'thẻ / hero-next');
  expect(rel(level, st).x, 'hero-level ở nửa trái').toBeLessThan(0.3);
  expect(rel(stats, st).x, 'hero-stats ở nửa phải').toBeGreaterThan(0.5);
  for (const t of tabs) expect(rel(t, st).x, 'tab hồ sơ ở mép phải').toBeGreaterThan(0.8);
  expect(tabs[0]?.y ?? 0, 'tab Nâng cấp đứng trên tab Hồ sơ').toBeLessThan(tabs[1]?.y ?? 0);
  expect(rel(levelUp, st).y, 'hero-levelup ở nửa dưới').toBeGreaterThan(0.6);
  expect(rel(levelUp, st).x, 'hero-levelup ở nửa phải').toBeGreaterThan(0.5);
  expect(rel(compare, st).x, 'hero-compare-toggle ở nửa phải').toBeGreaterThan(0.7);
  for (const [b, name] of [[level, 'hero-level'], [stats, 'hero-stats'], [levelUp, 'hero-levelup'], [compare, 'hero-compare-toggle']] as const) expectInside(b, st, name);
  await expect(page.getByTestId('hero-card-de_chan'), 'có route id: thẻ đang xem aria-current="page"').toHaveAttribute('aria-current', 'page');
  await expectPrimaryCount(page, 1, 'hồ sơ thuỷ thủ: Nâng cấp');
  await expectStageTapTargets(page, geo, ['[data-testid="hero-levelup"]', '[data-testid="hero-compare-toggle"]', '[data-testid="hero-tab-upgrade"]', '[data-testid="hero-prev"]', '[data-testid="hero-next"]', '[data-testid="roster-filter-toggle"]']);

  // `#/roster` (không có id): không còn khối giữ chỗ — hiện nhân vật đầu tiên, thẻ đang xem aria-current="true", vẫn một nút chính.
  await gotoHash(page, '#/roster');
  await expect(screen(page, 'roster')).toBeVisible();
  await expect(page.getByTestId('roster-placeholder')).toHaveCount(0);
  await expect(page.locator('[data-testid^="hero-card-"][aria-current="true"]'), 'không có route id: đúng một thẻ aria-current="true"').toHaveCount(1);
  await expectPrimaryCount(page, 1, 'thuỷ thủ đoàn (#/roster)');
  await expectNoHorizontalScroll(page);
});

test('chiêu mộ (sân khấu): tab trên trái, danh sách bên trái chi tiết ở cả hai tab, đúng một nút chính', async ({ page }) => {
  await login(page, '#/contracts');
  await expect(screen(page, 'contracts')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'contracts');
  const st = geo.box;
  await expectSceneFrame(page, 'contracts', geo);
  const challenge = 'tt_song_sot_1';
  await selectChallenge(page, challenge);
  const tabC = await box(page.getByTestId('contracts-tab-contracts'), 'contracts-tab-contracts');
  const tabH = await box(page.getByTestId('contracts-tab-challenges'), 'contracts-tab-challenges');
  expect(rel(tabC, st).y, 'tab ở dải đầu').toBeLessThan(0.25);
  expect(rel(tabC, st).x, 'tab ở nửa trái').toBeLessThan(0.4);
  expectLeftOf(tabC, tabH, 'hai tab');
  const item = await box(page.getByTestId(`challenge-${challenge}`), 'mục thử thách');
  const detail = await box(page.getByTestId(`challenge-detail-${challenge}`), 'chi tiết thử thách');
  expectLeftOf(item, detail, 'thử thách: danh sách / chi tiết');
  expectInside(item, st, 'mục thử thách');
  expectInside(detail, st, 'chi tiết thử thách');
  await expectPrimaryCount(page, 1, 'chiêu mộ (thử thách): Bắt đầu');
  await expectStageTapTargets(page, geo, ['[data-testid="contracts-tab-contracts"]', '[data-testid="contracts-tab-challenges"]', `[data-testid="challenge-start-${challenge}"]`]);

  await openContractsTab(page, 'contracts');
  const first = page.locator('button[data-list-item]').first();
  const id = ((await first.getAttribute('data-testid')) ?? '').replace(/^contract-/, '');
  expect(id.length).toBeGreaterThan(0);
  await selectContract(page, id);
  const cItem = await box(page.getByTestId(`contract-${id}`), 'mục hợp đồng');
  const cDetail = await box(page.getByTestId(`contract-detail-${id}`), 'chi tiết hợp đồng');
  expectLeftOf(cItem, cDetail, 'hợp đồng: danh sách / chi tiết');
  expectInside(cItem, st, 'mục hợp đồng');
  expectInside(cDetail, st, 'chi tiết hợp đồng');
  await expectNoHorizontalScroll(page);
});

test('đấu trường (sân khấu): danh sách băng bên trái, chi tiết ở giữa, hồ sơ / đội / bảng hạng xếp dọc bên phải, đúng một nút chính', async ({ page }) => {
  await login(page, '#/arena');
  await expect(screen(page, 'arena')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'arena');
  const st = geo.box;
  await expectSceneFrame(page, 'arena', geo);
  const bot = prep().botId;
  const item = await box(page.getByTestId(`arena-bot-${bot}`), 'mục băng');
  expect(rel(item, st).x, 'danh sách băng ở nửa trái').toBeLessThan(0.35);
  const detail = await box(page.locator('[data-testid^="arena-bot-detail-"]'), 'chi tiết băng');
  expectLeftOf(item, detail, 'danh sách / chi tiết băng');
  const record = await box(page.getByTestId('arena-record'), 'hồ sơ đấu trường');
  const myTeam = await box(page.getByTestId('arena-my-team'), 'đội của tôi');
  const ladder = await box(page.getByTestId('arena-ladder'), 'bảng hạng');
  for (const [b, name] of [[record, 'hồ sơ'], [myTeam, 'đội'], [ladder, 'bảng hạng']] as const) {
    expectLeftOf(detail, b, `chi tiết / ${name}`);
    expect(rel(b, st).x, `${name} ở cột phải`).toBeGreaterThan(0.7);
    expectInside(b, st, name);
  }
  // Ba khối xếp dọc: hồ sơ → đội → bảng hạng.
  expect(record.bottom, 'hồ sơ nằm trên đội').toBeLessThanOrEqual(myTeam.y + TOL);
  expect(myTeam.bottom, 'đội nằm trên bảng hạng').toBeLessThanOrEqual(ladder.y + TOL);
  const rules = await box(page.getByTestId('arena-rating-rules'), 'arena-rating-rules');
  expect(rel(rules, st).y, 'luật điểm ở dải đầu / sát tiêu đề').toBeLessThan(0.2);
  expectInside(item, st, 'mục băng');
  expectInside(detail, st, 'chi tiết băng');
  await expectPrimaryCount(page, 1, 'đấu trường: Thách đấu');
  await expectStageTapTargets(page, geo, [`[data-testid="arena-fight-${bot}"]`], ['[data-testid="arena-edit-team"]']);
  await expectNoHorizontalScroll(page);
});

test('cài đặt (sân khấu): khung game, không có nút chính, mọi công tắc nằm trong hộp', async ({ page }) => {
  await login(page, '#/settings');
  await expect(screen(page, 'settings')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'settings');
  await expectSceneFrame(page, 'settings', geo, { resources: false });
  for (const id of ['setting-language', 'setting-auto', 'setting-reset']) expectInside(await box(page.getByTestId(id), id), geo.box, id);
  await expectPrimaryCount(page, 0, 'cài đặt');
  await expectNoHorizontalScroll(page);
});

test('trạm tiếp tế (sân khấu): kho bên trái, bảng kho và rương hằng ngày xếp dọc bên phải, nút nhận trong bảng kho', async ({ page }) => {
  await login(page, '#/supply');
  await expect(screen(page, 'supply')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'supply');
  const st = geo.box;
  await expectSceneFrame(page, 'supply', geo);
  const depot = await box(page.getByTestId('supply-depot'), 'supply-depot');
  const storage = await box(page.getByTestId('supply-storage'), 'supply-storage');
  const daily = await box(page.getByTestId('supply-daily'), 'supply-daily');
  const collect = await box(page.getByTestId('supply-collect'), 'supply-collect');
  const stored = await box(page.getByTestId('supply-stored'), 'supply-stored');
  expect(rel(depot, st).x, 'kho hàng ở nửa trái').toBeLessThan(0.5);
  expectLeftOf(depot, storage, 'kho hàng / bảng kho');
  expectLeftOf(depot, daily, 'kho hàng / rương');
  expect(rel(storage, st).x, 'bảng kho ở cột phải').toBeGreaterThan(0.55);
  expect(storage.bottom, 'bảng kho nằm trên rương hằng ngày').toBeLessThanOrEqual(daily.y + TOL);
  expectInside(stored, storage, 'supply-stored trong bảng kho');
  expectInside(collect, storage, 'supply-collect trong bảng kho');
  expect(collect.y, 'nút nhận ở nửa dưới bảng kho').toBeGreaterThan(storage.y + storage.height / 2);
  for (const [b, name] of [[depot, 'kho'], [storage, 'bảng kho'], [daily, 'rương']] as const) expectInside(b, st, name);
  await expectStageTapTargets(page, geo, ['[data-testid="supply-collect"]', '[data-testid="supply-daily-claim"]']);
  await expectNoHorizontalScroll(page);
  // Nút chính của cảnh: Nhận kho (`supply-collect`) — rương hằng ngày là nút phụ.
  expect(await visiblePrimaryButtons(page), 'nút chính của trạm tiếp tế').toContain('supply-collect');
});

test('bang hội (sân khấu): thư mục khi chưa vào bang; sảnh sáu tab khi đã vào — mỗi vùng đúng chỗ, trong hộp, đúng một nút chính', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, '#/guild');
  await expect(screen(page, 'guild')).toBeVisible();
  const api = await apiFor(page);
  try {
    // (a) Thư mục.
    const geo = await expectStageFillsViewport(page, 'guild');
    const st = geo.box;
    await expectSceneFrame(page, 'guild', geo);
    await expect(page.getByTestId('guild-dir-list')).toBeAttached();
    const search = await box(page.getByTestId('guild-search-input'), 'guild-search-input');
    const create = await box(page.getByTestId('guild-create-open'), 'guild-create-open');
    expect(rel(search, st).x, 'ô tìm ở nửa trái').toBeLessThan(0.5);
    expect(rel(search, st).y, 'ô tìm ở phía trên').toBeLessThan(0.25);
    expect(rel(create, st).x, 'Lập bang mới ở cột phải').toBeGreaterThan(0.5);
    expectInside(search, st, 'ô tìm');
    expectInside(create, st, 'Lập bang mới');
    await expectStageTapTargets(page, geo, ['[data-testid="guild-create-open"]', '[data-testid="guild-search-submit"]']);
    await expectNoHorizontalScroll(page);

    // (b) Sảnh: lập bang bằng API (cần Đồng Vàng — `beforeAll` đã bù), mở lại route.
    const name = uniqueGuildName();
    await api.createGuild({ name, emblemId: 'hai_au', motto: 'Bố cục' });
    await gotoHash(page, '#/guild/hall');
    await expect(page.getByTestId('guild-hall')).toBeVisible({ timeout: 15_000 });
    await expectSceneFrame(page, 'guild', geo);
    const tabs: Box[] = [];
    for (const tab of ['hall', 'members', 'quests', 'boss', 'shop', 'log']) {
      const b = await box(page.getByTestId(`guild-tab-${tab}`), `guild-tab-${tab}`);
      expect(rel(b, st).y, `guild-tab-${tab} ở dải tab dưới tiêu đề`).toBeLessThan(0.25);
      expect(rel(b, st).x, `guild-tab-${tab} ở nửa trái`).toBeLessThan(0.7);
      expectInside(b, st, `guild-tab-${tab}`);
      tabs.push(b);
    }
    for (let i = 1; i < tabs.length; i++) expectLeftOf(tabs[i - 1] as Box, tabs[i] as Box, `tab ${i} / ${i + 1}`);

    // Tab Sảnh: cờ bang bên trái, góp quỹ ở giữa, bảng "Hôm nay" bên phải; nút Quyên góp là nút chính duy nhất.
    const banner = await box(page.getByTestId('guild-banner'), 'guild-banner');
    const donate = await box(page.getByTestId('guild-donate-submit'), 'guild-donate-submit');
    const today = await box(page.getByTestId('guild-today'), 'guild-today');
    expect(rel(banner, st).x, 'cờ bang ở nửa trái').toBeLessThan(0.45);
    expectLeftOf(banner, today, 'cờ bang / hôm nay');
    expect(rel(today, st).x, 'bảng hôm nay ở cột phải').toBeGreaterThan(0.6);
    expect(rel(donate, st).x, 'Quyên góp ở giữa').toBeGreaterThan(0.25);
    expect(rel(donate, st).x, 'Quyên góp ở giữa').toBeLessThan(0.75);
    for (const [b, n] of [[banner, 'guild-banner'], [donate, 'guild-donate-submit'], [today, 'guild-today']] as const) expectInside(b, st, n);
    await expectPrimaryCount(page, 1, 'sảnh bang: Quyên góp');
    await expectStageTapTargets(page, geo, ['[data-testid="guild-donate-submit"]', '[data-testid="guild-tab-hall"]', '[data-testid="guild-tab-boss"]']);

    // Các tab còn lại: thân nằm trong hộp, không tràn ngang.
    for (const tab of ['members', 'quests', 'boss', 'shop', 'log'] as const) {
      await page.getByTestId(`guild-tab-${tab}`).click();
      const panel = await box(page.getByTestId(`guild-panel-${tab}`), `guild-panel-${tab}`);
      expectInside(panel, st, `guild-panel-${tab}`);
      await expectNoHorizontalScroll(page);
    }
    // Tab Boss: nút ra khơi nằm bên trái-dưới (nút chính duy nhất), bảng sát thương ở cột phải.
    await page.getByTestId('guild-tab-boss').click();
    const raid = await box(page.getByTestId('guild-boss-raid'), 'guild-boss-raid');
    const ranking = await box(page.getByTestId('guild-boss-ranking'), 'guild-boss-ranking');
    expect(rel(raid, st).x, 'Ra khơi đánh boss ở nửa trái').toBeLessThan(0.55);
    expectLeftOf(raid, ranking, 'sân boss / bảng sát thương');
    await expectPrimaryCount(page, 1, 'tab Boss bang');
    // Tab Thành viên: không có nút chính (chủ ý của đặc tả).
    await page.getByTestId('guild-tab-members').click();
    await expectPrimaryCount(page, 0, 'tab Thành viên');
  } finally {
    // Giải tán (một mình) để tài khoản chuẩn bị còn dùng được cho test khác cùng worker.
    await api.disbandGuild();
    await api.dispose();
  }
});


test('bố trí (sân khấu): tiêu đề trên trái, bệ ta bên trái bảng địch, dải dự bị ở đáy, Ra khơi ở góc dưới phải', async ({ page }) => {
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  const geo = await expectStageFillsViewport(page, 'formation');
  const st = geo.box;

  const title = await box(page.getByTestId('screen-formation').locator('h1'), 'tiêu đề màn bố trí');
  expect(rel(title, st).x, 'tiêu đề ở nửa trái').toBeLessThan(0.5);
  expect(rel(title, st).y, 'tiêu đề ở sát đỉnh').toBeLessThan(0.12);

  // Sáu bệ ta: tâm mọi bệ nằm bên trái bảng địch; hai hàng (trước/sau) ở hai bên của nhau theo chiều ngang.
  const enemy = await box(page.getByTestId('formation-enemy-grid'), 'formation-enemy-grid');
  expect(rel(enemy, st).x, 'bảng địch ở phía phải').toBeGreaterThan(0.75);
  expect(rel(enemy, st).y, 'bảng địch ở nửa trên').toBeLessThan(0.55);
  const pads: Box[] = [];
  for (let i = 0; i < 6; i++) pads.push(await box(page.getByTestId(`cell-ally-${i}`), `cell-ally-${i}`));
  for (const [i, pad] of pads.entries()) {
    expect(pad.x + pad.width / 2, `bệ ta ${i}: tâm nằm bên trái bảng địch`).toBeLessThan(enemy.x);
    expect(rel(pad, st).y, `bệ ta ${i}: nằm ở phần giữa sân khấu (trên dải dự bị)`).toBeLessThan(0.78);
    expectInside(pad, st, `bệ ta ${i}`);
  }
  const allyCenterX = pads.reduce((sum, p) => sum + p.x + p.width / 2, 0) / pads.length;
  expect(allyCenterX, 'trọng tâm bệ ta nằm trái bảng địch').toBeLessThan(enemy.x);

  // Dải dự bị chạy dọc đáy sân khấu, hết trước cụm nút ở góc dưới phải.
  const start = await box(page.getByTestId('formation-start'), 'formation-start');
  expect(rel(start, st).x, 'formation-start ở góc dưới phải (ngang)').toBeGreaterThan(0.75);
  expect(rel(start, st).y, 'formation-start ở góc dưới phải (dọc)').toBeGreaterThan(0.8);
  const benchCards = page.locator('[data-testid^="bench-"]');
  expect(await benchCards.count(), 'dải dự bị có thuỷ thủ').toBeGreaterThan(0);
  const bench = await box(benchCards, 'thẻ dự bị');
  expect(rel(bench, st).y, 'thẻ dự bị nằm ở đáy sân khấu').toBeGreaterThan(0.8);
  expectLeftOf(bench, start, 'dải dự bị / formation-start');
  expectInside(enemy, st, 'bảng địch');
  for (const id of ['formation-start', 'formation-auto', 'formation-clear', 'formation-policy-toggle', 'formation-threat-toggle', 'formation-help-toggle', 'formation-count', 'formation-enemy-toggle']) {
    expectInside(await box(page.getByTestId(id), id), st, id);
  }
  await expectMuteToggle(page, st, 'bố trí');
  await expectPrimaryCount(page, 1, 'bố trí (sân khấu)');
  await expectStageTapTargets(page, geo, [
    '[data-testid="formation-start"]',
    '[data-testid="formation-auto"]',
    '[data-testid="formation-clear"]',
    '[data-testid="formation-policy-toggle"]',
    '[data-testid="formation-threat-toggle"]',
    '[data-testid="formation-help-toggle"]',
    '[data-testid="formation-enemy-toggle"]',
    '[data-testid^="bench-"]',
  ]);
});

// Đặc tả mục 6.4 / 4.8 (dòng 787–792): chân ghim "Ra khơi" phải nhìn thấy mà không cuộn ở 1440 × 900. Ở sân khấu nó là nút
// góc dưới phải của hộp (hộp phủ kín khung nhìn) nên cần nằm trọn trong khung nhìn và trong hộp.
test('bố trí: formation-start nhìn thấy mà không cần cuộn (1440 × 900)', async ({ page }) => {
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY), 'chưa cuộn').toBe(0);
  const start = await box(page.getByTestId('formation-start'), 'formation-start');
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  expect(start.bottom, `formation-start (y ${Math.round(start.y)}–${Math.round(start.bottom)}) nằm trong khung nhìn ${viewport?.height ?? 0}`).toBeLessThanOrEqual(
    (viewport?.height ?? 0) + 1,
  );
  expect(start.right, 'formation-start nằm trong chiều rộng khung nhìn').toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
  // ratio 0,99: trình duyệt tính giao cắt bằng số thực nên cạnh sát mép có thể ra 0,9999997.
  await expect(page.getByTestId('formation-start')).toBeInViewport({ ratio: 0.99 });
});

test('trận (sân khấu): quân ta bên trái quân địch, bảng lệnh ở đáy, lượt kế tiếp ở góc dưới phải, vùng chạm đủ lớn', async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  await deploy(page);
  const geo = await expectStageFillsViewport(page, 'battle');
  const st = geo.box;

  // Ô ta nằm bên trái ô địch (cả tâm lẫn trọng tâm); mọi ô nằm trong sân khấu.
  const centers = async (side: 'ally' | 'enemy'): Promise<Box[]> => {
    const cells = page.locator(`[data-testid^="cell-${side}-"]`);
    const out: Box[] = [];
    for (let i = 0; i < (await cells.count()); i++) {
      const b = await cells.nth(i).boundingBox();
      if (b) out.push({ ...b, right: b.x + b.width, bottom: b.y + b.height });
    }
    return out;
  };
  const ally = await centers('ally');
  const enemy = await centers('enemy');
  expect(ally.length, 'có ô ta').toBeGreaterThanOrEqual(6);
  expect(enemy.length, 'có ô địch').toBeGreaterThanOrEqual(6);
  const meanX = (cells: Box[]): number => cells.reduce((sum, c) => sum + c.x + c.width / 2, 0) / cells.length;
  const maxCenterAlly = Math.max(...ally.map((c) => c.x + c.width / 2));
  const minCenterEnemy = Math.min(...enemy.map((c) => c.x + c.width / 2));
  expect(meanX(ally), 'trọng tâm ô ta nằm bên trái ô địch').toBeLessThan(meanX(enemy));
  expect(maxCenterAlly, `tâm ô ta xa nhất bên phải (${Math.round(maxCenterAlly)}) ≤ tâm ô địch gần nhất (${Math.round(minCenterEnemy)})`).toBeLessThanOrEqual(minCenterEnemy + TOL);
  for (const cell of [...ally, ...enemy]) expectInside(cell, st, 'ô trên sàn trận');

  // Bảng lệnh dính đáy sân khấu, chiếm phần dưới; lượt kế tiếp ở góc dưới phải.
  const panel = await box(commandPanel(page), 'command-panel');
  expect(Math.abs(panel.bottom - st.bottom), `command-panel (đáy ${Math.round(panel.bottom)}) dính đáy sân khấu (${Math.round(st.bottom)})`).toBeLessThanOrEqual(TOL);
  expect(panel.y, 'command-panel nằm ở phần dưới sân khấu').toBeGreaterThan(st.y + st.height * 0.6);
  expect(panel.width, 'command-panel trải gần hết bề ngang sân khấu').toBeGreaterThan(st.width * 0.9);
  const upcoming = await box(page.getByTestId('upcoming'), 'upcoming');
  expect(rel(upcoming, st).x, 'upcoming ở nửa phải').toBeGreaterThan(0.5);
  expect(rel(upcoming, st).y, 'upcoming ở nửa dưới').toBeGreaterThan(0.75);
  expectInside(upcoming, st, 'upcoming');
  // Nút xác nhận / hủy / kỹ năng nằm trong bảng lệnh (bên trong sân khấu).
  const skills = page.locator('[data-skill-btn]');
  expect(await skills.count(), 'có nút kỹ năng').toBeGreaterThan(0);
  for (let i = 0; i < (await skills.count()); i++) {
    const b = await skills.nth(i).boundingBox();
    if (b) expectInside({ ...b, right: b.x + b.width, bottom: b.y + b.height }, st, `kỹ năng ${i}`);
  }
  for (const id of ['forfeit', 'auto-toggle', 'speed-toggle', 'log-toggle', 'battle-round']) {
    expectInside(await box(page.getByTestId(id), id), st, id);
  }
  await expectStageTapTargets(page, geo, [
    '[data-skill-btn]',
    '[data-testid="forfeit"]',
    '[data-testid="auto-toggle"]',
    '[data-testid="speed-toggle"]',
    '[data-testid="log-toggle"]',
  ]);

  // Chọn một kỹ năng: Xác nhận / Hủy hiện (ở sân khấu hiện cả lúc đang chọn đích) và cũng nằm trong sân khấu, đủ lớn.
  await waitForPlayerInput(page);
  await page.locator('[data-testid^="skill-"][data-usable="true"]').first().click();
  await expect(commandPanel(page)).not.toHaveAttribute('data-phase', 'idle');
  for (const id of ['confirm-action', 'cancel-action']) expectInside(await box(page.getByTestId(id), id), st, id);
  await expectStageTapTargets(page, geo, ['[data-testid="confirm-action"]'], ['[data-testid="cancel-action"]']);
  await expectMuteToggle(page, st, 'trận');
  await expectNoHorizontalScroll(page);
  // Hành động chính duy nhất của trận là Xác nhận (nút lớn `.st-cta`, không dùng lớp `.btn--primary` của Shell).
  expect(await visiblePrimaryButtons(page), 'trận (sân khấu): không có .btn--primary').toEqual([]);
  const ctas = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.st-cta'))
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => el.getAttribute('data-testid') ?? ''),
  );
  expect(ctas, 'trận (sân khấu): đúng một nút hành động lớn').toEqual(['confirm-action']);
});

// Cùng kiểu với màn bố trí: chân ghim của chi tiết màn (nút vào bố trí) phải nằm trong khung nhìn khi chưa cuộn.
test('hải đồ: stage-deploy nhìn thấy mà không cần cuộn (1440 × 900)', async ({ page }) => {
  await login(page, `#/campaign/${prep().nextStage}`);
  await expect(page.getByTestId('stage-detail')).toBeVisible();
  await expect(page.getByTestId('stage-deploy')).toBeVisible();
  // Cuộn xảy ra trong `stage-page` (không phải window): kiểm nút nằm trọn trong vùng cuộn khi đang ở đầu.
  await expectVisibleWithoutScroll(page, page.getByTestId('stage-deploy'));
});

// ── Đi suốt các màn trong cùng một cửa sổ game ────────────────────────────────────
test('đi qua mọi route (hub, hải đồ, thuỷ thủ, hồ sơ, chiêu mộ, đấu trường, trạm tiếp tế, bang hội, cài đặt, không tìm thấy, bố trí, trận, kết quả): mỗi bước trong hộp sân khấu, gốc sân khấu giữ nguyên node DOM', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  const api = await apiFor(page);
  // Giữ tham chiếu node gốc sân khấu ngay từ hub; mỗi bước phải còn đúng node đó (không dựng lại giữa các cảnh).
  await page.evaluate(() => {
    const w = window as unknown as { __stageRoot?: Element | null; __stageEl?: Element | null };
    w.__stageRoot = document.querySelector('[data-testid="stage-root"]');
    w.__stageEl = document.querySelector('[data-testid="stage"]');
  });
  const walk: string[] = [];
  const check = async (name: string, scene: string): Promise<void> => {
    await expect(screen(page, name)).toBeVisible();
    const stage = page.getByTestId('stage');
    await expect(stage).toHaveAttribute('data-scene', scene);
    const state = await page.evaluate(() => {
      const w = window as unknown as { __stageRoot?: Element | null; __stageEl?: Element | null };
      return {
        root: !!w.__stageRoot && document.querySelector('[data-testid="stage-root"]') === w.__stageRoot,
        stage: !!w.__stageEl && document.querySelector('[data-testid="stage"]') === w.__stageEl,
        stages: document.querySelectorAll('[data-testid="stage"]').length,
        shell: document.querySelectorAll('[data-testid="topbar"], [data-testid="stage-page"]').length,
        h1: document.querySelectorAll('h1').length,
      };
    });
    expect(state.root, `${name}: gốc sân khấu (stage-root) vẫn là node cũ`).toBe(true);
    expect(state.stage, `${name}: hộp sân khấu (stage) vẫn là node cũ`).toBe(true);
    expect(state.stages, `${name}: đúng một hộp sân khấu`).toBe(1);
    expect(state.shell, `${name}: không còn thanh trên Shell / lớp trang`).toBe(0);
    expect(state.h1, `${name}: đúng một <h1>`).toBeLessThanOrEqual(1);
    const st = await box(stage, 'stage');
    // Cảnh phủ kín hộp sân khấu (không cuộn cả cảnh) và không tràn ra ngoài.
    expectInside(await box(screen(page, name), `screen-${name}`), st, `screen-${name}`);
    await expectNoHorizontalScroll(page);
    walk.push(`${name}:${scene}`);
  };

  await check('hub', 'hub');
  await page.getByTestId('hub-shortcut-campaign').click();
  await check('campaign', 'campaign');
  await page.getByTestId('scene-back').click();
  await check('hub', 'hub');
  await page.getByTestId('hub-shortcut-roster').click();
  await check('roster', 'roster');
  await gotoHash(page, '#/roster/de_chan');
  await check('hero', 'hero');
  await gotoHash(page, '#/contracts');
  await check('contracts', 'contracts');
  await gotoHash(page, '#/arena');
  await check('arena', 'arena');
  await gotoHash(page, '#/supply');
  await check('supply', 'supply');
  // Bang Hội: thư mục (chưa vào bang) rồi một tab sảnh (lập bang bằng API; giải tán ở cuối).
  await gotoHash(page, '#/guild');
  await check('guild', 'guild');
  await expect(page.getByTestId('guild-dir-list')).toBeAttached();
  await api.createGuild({ name: uniqueGuildName(), emblemId: 'neo', motto: 'Đi bộ qua' });
  await gotoHash(page, '#/guild/quests');
  await expect(page.getByTestId('guild-panel-quests')).toBeVisible({ timeout: 15_000 });
  await check('guild', 'guild');
  await api.disbandGuild();
  await page.getByTestId('nav-settings').click();
  await check('settings', 'settings');
  await gotoHash(page, '#/khong-co-man-nay');
  await check('notfound', 'notFound');
  await expect(page.getByTestId('notfound-home')).toBeVisible();
  await gotoHash(page, `#/formation/stage/${prep().nextStage}`);
  await check('formation', 'formation');
  await deploy(page);
  await check('battle', 'battle');
  await forfeitViaUi(page);
  await check('result', 'result');
  await page.getByTestId('result-home').click();
  await check('hub', 'hub');
  await api.dispose();
  expect(walk).toEqual([
    'hub:hub', 'campaign:campaign', 'hub:hub', 'roster:roster', 'hero:hero', 'contracts:contracts', 'arena:arena', 'supply:supply', 'guild:guild', 'guild:guild', 'settings:settings',
    'notfound:notFound', 'formation:formation', 'battle:battle', 'result:result', 'hub:hub',
  ]);
});

// ── Kết quả ──────────────────────────────────────────────────────────────────────────
test('kết quả: khối thưởng nằm trên hàng nút, đúng một nút chính', async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  await deploy(page);
  await forfeitViaUi(page);
  const rewards = await box(page.getByTestId('result-rewards'), 'result-rewards');
  const actions = await box(page.getByTestId('result-actions'), 'result-actions');
  expect(rewards.bottom, `result-rewards (đáy ${Math.round(rewards.bottom)}) nằm trên result-actions (đỉnh ${Math.round(actions.y)})`).toBeLessThanOrEqual(actions.y + TOL);
  await expectNoHorizontalScroll(page);
  await expectPrimaryCount(page, 1, 'kết quả');
});

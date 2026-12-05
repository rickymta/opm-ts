/**
 * Bố cục điện thoại 360px (chỉ project mobile-360): không cuộn ngang, bảng lệnh ghim đáy,
 * vùng chạm ≥ 44px, thanh điều hướng dưới không chồng lên thanh Xuất kích.
 *
 * Một tài khoản chuẩn bị bằng API cho MỖI worker (`beforeAll`), mỗi test đăng nhập lại qua UI.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ApiSession, http } from './support/api';
import type { Credentials } from './support/app';
import {
  commandPanel,
  deploy,
  expectNoHorizontalScroll,
  forfeitViaUi,
  gotoHash,
  loginViaUi,
  newCredentials,
  openLogin,
  passCommonTalk,
  registerViaUi,
  screen,
  waitForPlayerInput,
} from './support/app';

interface Prepared {
  creds: Credentials;
  nextStage: string;
  challengeId: string | null;
  botId: string | null;
}

let prepared: Prepared | null = null;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  const creds = newCredentials('lay');
  const api = await ApiSession.register(creds.username, creds.password);
  try {
    await api.skipTutorial();
    await api.advanceCampaign('z2s1');
    await api.patchSettings({ autoBattle: false });
    const view = api.view;
    prepared = {
      creds,
      nextStage: view.derived.nextStageId ?? 'z2s1',
      challengeId: view.derived.unlockedChallengeIds[0] ?? null,
      botId: view.derived.arenaUnlocked ? api.catalog.arenaBots[0]?.id ?? null : null,
    };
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
/** Phần tử trong #main-content có `right` vượt viewport (bỏ qua phần tử bị cắt bởi tổ tiên cuộn/ẩn tràn và phần tử ẩn thị giác). */
async function overflowingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // màn đăng nhập không có Shell/#main-content → quét cả body
    const main = document.getElementById('main-content') ?? document.body;
    const limit = window.innerWidth + 1;
    const out: string[] = [];
    // Quét cả #main-content và các hộp thoại / bảng trượt (portal nằm ngoài #main-content).
    const roots: HTMLElement[] = [main, ...Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))];
    const all = roots.flatMap((root) => Array.from(root.querySelectorAll<HTMLElement>('*')));
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || r.right <= limit) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || style.position === 'fixed') continue;
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if ((ps.overflowX !== 'visible' || ps.overflow !== 'visible') && p.getBoundingClientRect().right <= limit) {
          clipped = true;
          break;
        }
      }
      if (clipped) continue;
      const id = el.getAttribute('data-testid');
      out.push(`${el.tagName.toLowerCase()}${id ? `[data-testid=${id}]` : ''}.${String(el.className).split(' ').join('.')} right=${Math.round(r.right)}`);
    }
    return out;
  });
}

async function expectFits(page: Page, label: string): Promise<void> {
  await expectNoHorizontalScroll(page);
  const bad = await overflowingElements(page);
  expect(bad, `${label}: phần tử tràn phải viewport`).toEqual([]);
}

interface Small {
  what: string;
  width: number;
  height: number;
}

/** Gom mọi phần tử (đang hiện) khớp `selector` có cạnh < `min`px. */
async function smallTargets(page: Page, selector: string, min = 44): Promise<Small[]> {
  return page.evaluate(
    ({ selector: sel, min: m }) => {
      const out: { what: string; width: number; height: number }[] = [];
      for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.width < m - 0.5 || r.height < m - 0.5) {
          out.push({ what: el.getAttribute('data-testid') ?? el.tagName, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 });
        }
      }
      return out;
    },
    { selector, min },
  );
}

async function expectTargetsBigEnough(page: Page, selectors: string[], min = 44): Promise<void> {
  const offenders: Small[] = [];
  for (const sel of selectors) {
    const found = await page.locator(sel).count();
    expect(found, `phải có phần tử khớp ${sel}`).toBeGreaterThan(0);
    offenders.push(...(await smallTargets(page, sel, min)));
  }
  expect(offenders, 'vùng chạm nhỏ hơn 44px (testid, rộng, cao)').toEqual([]);
}

async function startStageBattle(page: Page): Promise<void> {
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  await page.getByTestId('formation-auto').click();
  await deploy(page);
  await waitForPlayerInput(page);
}

// ── Không cuộn ngang ──────────────────────────────────────────────────────────────────
test('đăng nhập (trước khi đăng nhập) không cuộn ngang; nút chính ≥ 44px', async ({ page }) => {
  await openLogin(page);
  await expectFits(page, 'login');
  await expectTargetsBigEnough(page, ['[data-testid="login-submit"]', '[data-testid="login-toggle-mode"]']);
  await page.getByTestId('login-toggle-mode').click();
  await expectFits(page, 'login (đăng ký)');
});

test('Mở đầu: không cuộn ngang, intro-next ≥ 44px', async ({ page }) => {
  await registerViaUi(page);
  await expectFits(page, 'intro');
  await expectTargetsBigEnough(page, ['[data-testid="intro-next"]']);
});

test('Mở đầu: bước chọn phe không cuộn ngang, thẻ phe và nút xác nhận ≥ 44px, thẻ xếp dọc', async ({ page }) => {
  await registerViaUi(page);
  await passCommonTalk(page);
  await expect(screen(page, 'intro')).toHaveAttribute('data-step', 'faction');
  await expectFits(page, 'intro (chọn phe)');
  await expectTargetsBigEnough(page, ['[data-testid^="faction-card-"]', '[data-testid="faction-confirm"]']);
  // Mobile: hai thẻ xếp DỌC (thẻ sau nằm dưới thẻ trước).
  const marine = await page.getByTestId('faction-card-marine').boundingBox();
  const pirate = await page.getByTestId('faction-card-pirate').boundingBox();
  expect(marine).not.toBeNull();
  expect(pirate).not.toBeNull();
  if (marine && pirate) {
    expect(pirate.y, 'thẻ phe thứ hai nằm dưới thẻ thứ nhất').toBeGreaterThanOrEqual(marine.y + marine.height - 1);
  }
  // Xem trước một phe vẫn không tràn ngang; nút xác nhận hết khoá.
  await page.getByTestId('faction-card-marine').click();
  await expect(page.getByTestId('faction-preview')).toBeVisible();
  await expectFits(page, 'intro (xem trước phe)');
  await expectTargetsBigEnough(page, ['[data-testid="faction-confirm"]', '[data-testid="faction-cancel"]']);
});

test('không cuộn ngang ở các màn meta (trạm, chiến dịch, boss, đội, hợp đồng, đấu bot, cài đặt)', async ({ page }) => {
  await login(page);
  const routes: { hash: string; screenName: string; extra?: string }[] = [
    { hash: '#/', screenName: 'hub' },
    { hash: '#/campaign', screenName: 'campaign' },
    { hash: '#/campaign/z1s4', screenName: 'campaign', extra: 'stage-detail' },
    { hash: `#/formation/stage/${prep().nextStage}`, screenName: 'formation' },
    { hash: '#/roster', screenName: 'roster' },
    { hash: '#/roster/de_chan', screenName: 'hero' },
    { hash: '#/contracts', screenName: 'contracts' },
    { hash: '#/arena', screenName: 'arena' },
    { hash: '#/settings', screenName: 'settings' },
  ];
  if (prep().challengeId) routes.push({ hash: `#/formation/challenge/${prep().challengeId}`, screenName: 'formation' });
  if (prep().botId) routes.push({ hash: `#/formation/arena/${prep().botId}`, screenName: 'formation' });
  const failures: string[] = [];
  for (const route of routes) {
    await gotoHash(page, route.hash);
    await expect(screen(page, route.screenName)).toBeVisible();
    if (route.extra) await expect(page.getByTestId(route.extra)).toBeVisible();
    try {
      await expectFits(page, route.hash);
    } catch (error) {
      failures.push(`${route.hash}: ${(error as Error).message.split('\n').slice(0, 6).join(' | ')}`);
    }
  }
  expect(failures, 'màn bị tràn ngang').toEqual([]);
});

test('không cuộn ngang với bảng trượt mở (hải đồ, đấu trường) và accordion hợp đồng / thử thách', async ({ page }) => {
  await login(page, '#/campaign/z1s4');
  const detail = page.getByTestId('stage-detail');
  await expect(detail).toBeVisible();
  await expect(detail).toHaveAttribute('role', 'dialog');
  await expectFits(page, 'hải đồ + sheet chi tiết màn');

  // Hợp đồng: accordion — mở từng mục; rồi tab thử thách.
  await gotoHash(page, '#/contracts');
  await expect(screen(page, 'contracts')).toBeVisible();
  const items = page.locator('button[data-list-item]');
  await expect(items.first()).toBeVisible();
  const count = await items.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const item = items.nth(i);
    if ((await item.getAttribute('aria-expanded')) !== 'true') await item.click();
    await expect(item).toHaveAttribute('aria-expanded', 'true');
    await expectFits(page, `hợp đồng/giấy ${i} mở`);
  }
  await page.getByTestId('contracts-tab-challenges').click();
  await expect(page.getByTestId('contracts-tab-challenges')).toHaveAttribute('aria-selected', 'true');
  const challengeItems = page.locator('button[data-list-item]');
  await expect(challengeItems.first()).toBeVisible();
  for (let i = 0; i < (await challengeItems.count()); i++) {
    const item = challengeItems.nth(i);
    if ((await item.getAttribute('aria-expanded')) !== 'true') await item.click();
    await expect(item).toHaveAttribute('aria-expanded', 'true');
    await expectFits(page, `thử thách ${i} mở`);
  }

  // Đấu trường: chọn một băng → bảng trượt.
  if (prep().botId) {
    await gotoHash(page, '#/arena');
    await expect(screen(page, 'arena')).toBeVisible();
    await expectFits(page, 'đấu trường (danh sách)');
    await page.getByTestId(`arena-bot-${prep().botId}`).click();
    await expect(page.getByTestId('arena-bot-sheet')).toBeVisible();
    await expectFits(page, 'đấu trường + sheet băng');
  }
});

test('không cuộn ngang trong trận (chờ nhập, đã chọn kỹ năng, pending) và ở kết quả', async ({ page }) => {
  await startStageBattle(page);
  await expectFits(page, 'battle idle');
  const panel = commandPanel(page);
  await expect(panel).toHaveAttribute('data-phase', 'idle');

  const skill = page.locator('[data-skill-btn][data-usable="true"]').first();
  await skill.click();
  await expect(panel).not.toHaveAttribute('data-phase', 'idle');
  await expectFits(page, 'battle skill chosen');
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    await page.locator('[data-testid^="cell-"][data-targetable]').first().click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  await expectFits(page, 'battle pending');

  // Esc lùi từng bước (pending → targeting → idle)
  for (let i = 0; i < 3 && (await panel.getAttribute('data-phase')) !== 'idle'; i++) await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-phase', 'idle');
  await forfeitViaUi(page);
  await expectFits(page, 'result');
});

// ── Bảng lệnh ghim đáy ────────────────────────────────────────────────────────────────
test('bảng điều khiển trận ghim đáy: fixed, sát đáy, rộng bằng viewport, không che nội dung', async ({ page }) => {
  await startStageBattle(page);
  const panel = commandPanel(page);
  const measure = (): Promise<{ position: string; bottomGap: number; width: number; vw: number; top: number }> =>
    panel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        position: getComputedStyle(el).position,
        bottomGap: window.innerHeight - r.bottom,
        width: r.width,
        vw: document.documentElement.clientWidth,
        top: r.top,
      };
    });
  const m0 = await measure();
  expect(m0.position).toBe('fixed');
  expect(Math.abs(m0.bottomGap)).toBeLessThanOrEqual(1);
  expect(Math.abs(m0.width - m0.vw)).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const m1 = await measure();
  await page.evaluate(() => window.scrollTo(0, 0));
  const m2 = await measure();
  expect(Math.abs(m1.top - m0.top), 'vị trí bảng sau khi cuộn xuống').toBeLessThanOrEqual(1);
  expect(Math.abs(m2.top - m0.top), 'vị trí bảng sau khi cuộn lên').toBeLessThanOrEqual(1);

  // cuộn hết cỡ: ô lưới cuối cùng không bị bảng che
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const lastBottom = await page.evaluate(() => {
    const cells = Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="cell-"]'));
    return Math.max(...cells.map((c) => c.getBoundingClientRect().bottom));
  });
  const panelTop = (await measure()).top;
  expect(lastBottom, 'đáy ô lưới cuối ≤ đỉnh bảng lệnh (+4px)').toBeLessThanOrEqual(panelTop + 4);
  const logBox = page.getByTestId('battle-log');
  if (await logBox.isVisible().catch(() => false)) {
    const logBottom = await logBox.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(logBottom).toBeLessThanOrEqual(panelTop + 4 + (await panel.evaluate((el) => el.getBoundingClientRect().height)));
  }
});

// ── Vùng chạm ≥ 44px ──────────────────────────────────────────────────────────────────
test('vùng chạm: thanh trên + trạm (nav-*, hub-next-stage, hub-shortcut-*, mute-toggle)', async ({ page }) => {
  await login(page);
  await expect(screen(page, 'hub')).toBeVisible();
  await expectTargetsBigEnough(page, [
    '[data-testid^="nav-"]',
    '[data-testid="hub-next-stage"]',
    'a[data-testid^="hub-shortcut-"]:not([data-testid$="-badge"])',
    '[data-testid="mute-toggle"]',
  ]);
});

test('vùng chạm: hải đồ (chip khu, nút màn, nút trong chân sheet chi tiết, nút đóng sheet)', async ({ page }) => {
  await login(page, '#/campaign');
  await expect(screen(page, 'campaign')).toBeVisible();
  await expectTargetsBigEnough(page, ['[data-testid^="zone-tab-"]', '[data-testid="stage-node-z1s1"]', '[data-testid="stage-node-z1s4"]']);
  await gotoHash(page, '#/campaign/z1s4');
  const detail = page.getByTestId('stage-detail');
  await expect(detail).toBeVisible();
  // z1s4 (boss) đã mở khi tới z2s1: nút Ra khơi + nút đóng nằm trong sheet.
  await expectTargetsBigEnough(page, ['[data-testid="stage-deploy"]', '[data-testid="stage-detail"] button[aria-label]']);
  await expect(detail.getByTestId('stage-deploy')).toBeVisible();
});

test('vùng chạm: màn khoá có nút "Tới màn" trong chân sheet', async ({ page }) => {
  await login(page, '#/campaign/z3s4');
  await expect(page.getByTestId('stage-detail')).toBeVisible();
  await expect(page.getByTestId('stage-deploy')).toHaveAttribute('aria-disabled', 'true');
  await expectTargetsBigEnough(page, ['[data-testid="stage-deploy"]', '[data-testid="stage-lock-goto"]']);
});

test('vùng chạm: chiêu mộ (tab, mục danh sách, nút ký/bắt đầu trong chi tiết accordion)', async ({ page }) => {
  await login(page, '#/contracts');
  await expect(screen(page, 'contracts')).toBeVisible();
  await expectTargetsBigEnough(page, ['[data-testid^="contracts-tab-"]', 'button[data-list-item]']);
  // Mục đang mở sẵn (accordion): nút hành động của chi tiết cũng ≥ 44.
  const open = page.locator('button[data-list-item][aria-expanded="true"]');
  if ((await open.count()) === 0) await page.locator('button[data-list-item]').first().click();
  await expect(open.first()).toBeVisible();
  await expectTargetsBigEnough(page, [
    '[data-testid^="contract-sign-"], [data-testid^="contract-view-"], [data-testid^="challenge-start-"]',
  ]);
  await page.getByTestId('contracts-tab-challenges').click();
  await expect(page.getByTestId('contracts-tab-challenges')).toHaveAttribute('aria-selected', 'true');
  await expectTargetsBigEnough(page, ['button[data-list-item]']);
});

test('vùng chạm: đấu trường (mục băng, nút sửa đội, nút thách đấu trong chân sheet)', async ({ page }) => {
  test.skip(!prep().botId, 'đấu trường chưa mở với tài khoản chuẩn bị');
  const botId = prep().botId ?? '';
  await login(page, '#/arena');
  await expect(screen(page, 'arena')).toBeVisible();
  await expectTargetsBigEnough(page, ['button[data-list-item]', '[data-testid="arena-edit-team"]']);
  await page.getByTestId(`arena-bot-${botId}`).click();
  const sheet = page.getByTestId('arena-bot-sheet');
  await expect(sheet).toBeVisible();
  await expectTargetsBigEnough(page, [`[data-testid="arena-fight-${botId}"]`]);
  await expect(sheet.getByTestId(`arena-fight-${botId}`)).toBeVisible();
});

test('vùng chạm: bố trí đội (ô, bench, auto, clear, chính sách, xuất kích)', async ({ page }) => {
  await login(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  // Lệnh Thuyền Trưởng + lưới địch nằm trong <details> đóng: mở trước khi đo.
  await page.getByTestId('formation-policy-toggle').click();
  await page.getByTestId('formation-enemy-toggle').click();
  await expectTargetsBigEnough(page, [
    '[data-testid="formation-policy-toggle"]',
    '[data-testid="formation-enemy-toggle"]',
    '[data-testid^="cell-enemy-"]',
    '[data-testid^="cell-ally-"]',
    '[data-testid^="bench-"]',
    '[data-testid="formation-auto"]',
    '[data-testid="formation-clear"]',
    '[data-testid="policy-reserve"]',
    '[data-testid="policy-fortify"]',
    '[data-testid="formation-start"]',
  ]);
});

test('vùng chạm: trong trận (skill-*, ô địch đích, xác nhận, huỷ, auto, tốc độ, bỏ cuộc)', async ({ page }) => {
  await startStageBattle(page);
  await expectTargetsBigEnough(page, [
    '[data-testid^="skill-"][data-skill-btn]',
    '[data-testid="auto-toggle"]',
    '[data-testid="speed-toggle"]',
    '[data-testid="forfeit"]',
  ]);
  const panel = commandPanel(page);
  await page.locator('[data-skill-btn][data-usable="true"]').first().click();
  await expect(panel).not.toHaveAttribute('data-phase', 'idle');
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    await expectTargetsBigEnough(page, ['[data-testid^="cell-enemy-"][data-targetable]']);
    await page.locator('[data-testid^="cell-"][data-targetable]').first().click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  await expectTargetsBigEnough(page, ['[data-testid="confirm-action"]', '[data-testid="cancel-action"]']);
});

test('vùng chạm: kết quả (result-replay, result-home, result-next nếu có)', async ({ page }) => {
  await startStageBattle(page);
  await forfeitViaUi(page);
  await expect(page.getByTestId('result-actions')).toBeVisible();
  const selectors = ['[data-testid="result-replay"]', '[data-testid="result-home"]'];
  if (await page.getByTestId('result-next').isVisible().catch(() => false)) selectors.push('[data-testid="result-next"]');
  await expectTargetsBigEnough(page, selectors);
});

test('kết quả: hàng nút cố định ở đáy, không che nội dung (thưởng, thống kê) khi cuộn hết', async ({ page }) => {
  await startStageBattle(page);
  await forfeitViaUi(page);
  const actions = page.getByTestId('result-actions');
  await expect(actions).toBeVisible();
  await expect(page.getByTestId('result-rewards')).toBeVisible();
  const state = await actions.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { position: getComputedStyle(el).position, bottomGap: window.innerHeight - r.bottom, width: r.width, vw: document.documentElement.clientWidth };
  });
  expect(state.position, 'result-actions cố định').toBe('fixed');
  expect(Math.abs(state.bottomGap), 'sát đáy khung nhìn').toBeLessThanOrEqual(1);
  expect(Math.abs(state.width - state.vw), 'rộng bằng viewport').toBeLessThanOrEqual(1);

  const measure = (): Promise<{ actionsTop: number; contentBottom: number; rewardsTop: number; rewardsBottom: number }> =>
    page.evaluate(() => {
      const top = document.querySelector('[data-testid="result-actions"]')?.getBoundingClientRect().top ?? 0;
      const rewards = document.querySelector('[data-testid="result-rewards"]')?.getBoundingClientRect();
      const bodies = ['result-rewards', 'result-stats', 'result-explanation', 'result-hints', 'result-unlocked', 'result-milestones', 'result-rating']
        .map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().bottom ?? 0);
      return { actionsTop: top, contentBottom: Math.max(...bodies), rewardsTop: rewards?.top ?? 0, rewardsBottom: rewards?.bottom ?? 0 };
    });
  // Đầu trang: khối thưởng bắt đầu phía trên hàng nút (không bị chôn dưới hàng nút).
  await page.evaluate(() => window.scrollTo(0, 0));
  const atTop = await measure();
  expect(atTop.rewardsTop, 'result-rewards bắt đầu phía trên hàng nút cố định').toBeLessThan(atTop.actionsTop);
  // Cuộn hết cỡ: nội dung cuối cùng nằm phía trên hàng nút (không bị che).
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const atEnd = await measure();
  expect(atEnd.contentBottom, 'đáy nội dung cuối ≤ đỉnh hàng nút (+1px)').toBeLessThanOrEqual(atEnd.actionsTop + 1);
  await expectFits(page, 'result (cuộn hết)');
});

test('vùng chạm: chi tiết nhân vật + cài đặt (hero-levelup, setting-mute/reset/logout)', async ({ page }) => {
  await login(page, '#/roster/de_chan');
  await expect(screen(page, 'hero')).toBeVisible();
  await expectTargetsBigEnough(page, ['[data-testid="hero-levelup"]']);
  await gotoHash(page, '#/settings');
  await expect(screen(page, 'settings')).toBeVisible();
  await expectTargetsBigEnough(page, [
    '[data-testid="setting-mute"]',
    '[data-testid="setting-reset"]',
    '[data-testid="setting-logout"]',
  ]);
});

// ── Thanh điều hướng dưới ─────────────────────────────────────────────────────────────
test('thanh điều hướng dưới sát đáy ở trạm; Xuất kích nằm trên thanh nav, không chồng', async ({ page }) => {
  await login(page);
  await expect(screen(page, 'hub')).toBeVisible();
  const hub = await page.getByTestId('nav-hub').evaluate((el) => {
    const navEl = el.closest('nav') ?? el;
    return {
      itemBottomGap: window.innerHeight - el.getBoundingClientRect().bottom,
      navBottomGap: window.innerHeight - navEl.getBoundingClientRect().bottom,
    };
  });
  expect(Math.abs(hub.navBottomGap), 'thanh nav sát đáy viewport').toBeLessThanOrEqual(1);
  expect(hub.itemBottomGap, 'nav-hub sát đáy (≤ 16px)').toBeLessThanOrEqual(16);

  // Thanh dưới có ĐÚNG 5 mục, chia đều; Cài đặt là nút trên thanh trên (không thuộc thanh dưới).
  const nav = await page.evaluate(() => {
    const bar = document.querySelector('[data-testid="nav-hub"]')?.closest('nav') ?? null;
    const items = bar ? Array.from(bar.querySelectorAll<HTMLElement>('[data-testid^="nav-"]')) : [];
    const settings = document.querySelector<HTMLElement>('[data-testid="nav-settings"]');
    return {
      ids: items.map((el) => el.getAttribute('data-testid')),
      widths: items.map((el) => Math.round(el.getBoundingClientRect().width)),
      settingsInBar: !!bar && !!settings && bar.contains(settings),
      settingsInTopbar: !!settings && !!document.querySelector('[data-testid="topbar"]')?.contains(settings),
      settingsBottom: settings?.getBoundingClientRect().bottom ?? 0,
      barTop: bar?.getBoundingClientRect().top ?? 0,
    };
  });
  expect(nav.ids).toEqual(['nav-hub', 'nav-campaign', 'nav-roster', 'nav-contracts', 'nav-arena']);
  expect(Math.max(...nav.widths) - Math.min(...nav.widths), '5 ô chia đều').toBeLessThanOrEqual(2);
  expect(nav.settingsInBar, 'nav-settings không nằm trong thanh dưới').toBe(false);
  expect(nav.settingsInTopbar, 'nav-settings nằm trên thanh trên').toBe(true);
  expect(nav.settingsBottom, 'nav-settings ở nửa trên màn hình, trên thanh dưới').toBeLessThan(nav.barTop);

  await gotoHash(page, `#/formation/stage/${prep().nextStage}`);
  await expect(screen(page, 'formation')).toBeVisible();
  await page.getByTestId('formation-auto').click();
  const boxes = await page.evaluate(() => {
    const start = document.querySelector('[data-testid="formation-start"]')?.getBoundingClientRect();
    const nav = document.querySelector('[data-testid="nav-hub"]')?.closest('nav')?.getBoundingClientRect();
    return start && nav ? { startBottom: start.bottom, startTop: start.top, navTop: nav.top } : null;
  });
  expect(boxes, 'phải đo được formation-start và thanh nav').not.toBeNull();
  if (!boxes) return;
  expect(boxes.startBottom, 'formation-start nằm phía trên thanh nav').toBeLessThanOrEqual(boxes.navTop + 0.5);
});


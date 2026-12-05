/**
 * Trạng thái/hành vi mới của các màn ngoài trận, với server thật. Chỉ khẳng định theo `data-testid`,
 * ID, thuộc tính và số liệu (chữ hiển thị đã đổi chủ đề, không dựa vào chữ).
 */
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ApiSession, getCatalog } from './support/api';
import type { HeroId } from '../src/contracts/content';
import {
  apiFor,
  autoPlayToResult,
  chooseFactionViaUi,
  deploy,
  forfeitViaUi,
  gotoHash,
  expectSpeaker,
  isStageMode,
  openHubProgress,
  newCredentials,
  openLogin,
  passMentorTalk,
  registerViaUi,
  screen,
} from './support/app';
import {
  closeArenaSheet,
  closeStageDetail,
  ensureArenaTeam,
  isMobileViewport,
  lastSegment,
  openContractsTab,
  openHeroCompare,
  openRosterFilter,
  openZoneTab,
  playNextStage,
  seedAccount,
  selectArenaBot,
  selectChallenge,
  selectContract,
  signInAt,
  stripDiacritics,
  winNextStages,
} from './support/ui-states';

const textOf = async (locator: Locator): Promise<string> => ((await locator.textContent()) ?? '').trim();

function heroCardIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid^="hero-card-"]'))
      .map((el) => (el.getAttribute('data-testid') ?? '').replace('hero-card-', ''))
      .sort(),
  );
}

// ── 1. Tàu ──────────────────────────────────────────────────────────────────────────
test('tàu: việc kế tiếp, lối vào vùng biển, huy hiệu đội', async ({ page }) => {
  test.setTimeout(180_000);
  const { creds, api } = await seedAccount();
  try {
    await winNextStages(api, 1);
    expect(api.view.derived.nextStageId).toBe('z1s2');
    const upgradable = Object.values(api.view.derived.levelUp).filter((info) => info?.ok === true).length;
    expect(upgradable, 'sau khi thắng z1s1 phải có nhân vật nâng được').toBeGreaterThan(0);

    await signInAt(page, creds);
    const objective = page.getByTestId('hub-next-objective');
    await expect(objective).toBeVisible();
    const next = objective.getByTestId('hub-next-stage');
    await expect(next).toHaveAttribute('href', /\/campaign\/z1s2$/);

    // Desktop (sân khấu): các khu vực nằm ở tab "Hải trình" (bấm `hub-voyage`); `hub-next-objective` bị ẩn khi tab đó đang mở.
    await openHubProgress(page);
    const open = page.getByTestId('hub-zone-ben_day_neo');
    await expect(open).toBeVisible();
    await expect(page.locator('a[data-testid="hub-zone-ben_day_neo"][href]')).toHaveCount(1);

    const locked = page.getByTestId('hub-zone-vuon_noi');
    await expect(locked).toBeVisible();
    await expect(page.locator('a[data-testid="hub-zone-vuon_noi"]')).toHaveCount(0);
    await expect(locked).not.toHaveAttribute('href', /.*/);
    expect((await textOf(locked.locator('p'))).length, 'có chữ lý do khoá').toBeGreaterThan(0);

    await expect(page.getByTestId('hub-shortcut-roster-badge')).toBeVisible();

    await open.click();
    await expect(screen(page, 'campaign')).toBeVisible();
    await expect(page.getByTestId('stage-detail')).toBeVisible();
  } finally {
    await api.dispose();
  }
});

test('tàu: đấu băng chưa mở có lý do ở lối tắt', async ({ page }) => {
  const { creds, api } = await seedAccount();
  try {
    expect(api.view.derived.arenaUnlocked).toBe(false);
    await signInAt(page, creds);
    const reason = page.getByTestId('hub-shortcut-arena-reason');
    await expect(reason).toBeVisible();
    expect((await textOf(reason)).length).toBeGreaterThan(0);
  } finally {
    await api.dispose();
  }
});

// ── 2. Chiến dịch — lý do khoá ──────────────────────────────────────────────────────
test('chiến dịch: màn khoá có lý do, lối tới màn cần qua, chip khu, tiến độ', async ({ page }) => {
  test.setTimeout(180_000);
  const { creds, api } = await seedAccount();
  try {
    await winNextStages(api, 1);
    await signInAt(page, creds, '#/campaign/z1s4', 'campaign');
    // Mobile: chi tiết là hộp thoại (bảng trượt) ở mức trang; desktop: cột phải.
    const detail = page.getByTestId('stage-detail');
    await expect(detail).toBeVisible();
    if (isMobileViewport(page)) await expect(detail).toHaveAttribute('role', 'dialog');
    await expect(page.getByTestId('stage-detail-empty')).toHaveCount(0);

    const deploy = detail.getByTestId('stage-deploy');
    await expect(deploy).toHaveAttribute('aria-disabled', 'true');
    await deploy.click({ force: true });
    await expect(screen(page, 'campaign')).toBeVisible();
    expect(page.url()).toContain('#/campaign/z1s4');

    const reason = detail.getByTestId('stage-lock-reason');
    await expect(reason).toBeVisible();
    expect((await textOf(reason)).length).toBeGreaterThan(0);
    await expect(detail.getByTestId('stage-team-check')).toBeVisible();

    // Lối tới màn cần qua nằm trong chân chi tiết (cùng sheet / cùng panel).
    const goto = detail.getByTestId('stage-lock-goto');
    await expect(goto).toHaveAttribute('href', /\/campaign\/z1s2$/);

    // Đóng chi tiết (Esc): về `#/campaign`, hiện khối gợi ý chưa chọn màn; từ đây tab/chip khu bấm được.
    await closeStageDetail(page);
    await expect(page.getByTestId('stage-detail')).toHaveCount(0);
    await expect(page.getByTestId('stage-detail-empty')).toBeVisible();

    // Sân khấu chỉ dựng khu đang mở: khu 1 đang mở (có tiến độ), muốn xem lý do khoá khu 2 phải bấm tab khu 2.
    await expect(page.getByTestId('zone-progress-ben_day_neo')).toContainText('1/4');
    await openZoneTab(page, 'vuon_noi');
    await expect(page.getByTestId('zone-lock-reason-vuon_noi')).toBeVisible();
    expect((await textOf(page.getByTestId('zone-lock-reason-vuon_noi'))).length).toBeGreaterThan(0);

    // Bấm tab khu 3 ở MỌI khung (mobile: cuộn tới khu; sân khấu: đổi khu đang mở), như bản gốc.
    await page.getByTestId('zone-tab-vanh_dai').click();
    await expect(page.getByTestId('zone-vanh_dai')).toBeInViewport();

    // Mở lại màn khoá bằng nút màn (quay về khu 1 trước) rồi đi theo liên kết tới màn cần qua.
    await openZoneTab(page, 'ben_day_neo');
    await page.getByTestId('stage-node-z1s4').click();
    await expect.poll(() => page.url()).toMatch(/#\/campaign\/z1s4$/);
    await expect(page.getByTestId('stage-lock-goto')).toBeVisible();
    await page.getByTestId('stage-lock-goto').click();
    await expect.poll(() => page.url()).toMatch(/#\/campaign\/z1s2$/);
    await expect(page.getByTestId('stage-deploy')).not.toHaveAttribute('aria-disabled', 'true');
  } finally {
    await api.dispose();
  }
});

// ── 3. Đội — tìm, lọc, trạng thái trống, giữ khi tải lại ────────────────────────────
test('đội: tìm, lọc theo vai trò, giữ khi tải lại, tìm không dấu, lọc nâng được', async ({ page }) => {
  test.setTimeout(180_000);
  const catalog = await getCatalog();
  const { creds, api } = await seedAccount();
  try {
    await winNextStages(api, 1);
    await signInAt(page, creds, '#/roster', 'roster');
    expect(catalog.heroes.length).toBe(8);
    await expect(page.locator('[data-testid^="hero-card-"]')).toHaveCount(8);
    // Màn cũ ≥ 1200: chưa chọn ai thì cột phải có khối giữ chỗ; dưới 1200 chỉ có danh sách. Cảnh sân khấu: `#/roster` tự
    // hiện nhân vật đầu tiên nên không bao giờ có khối giữ chỗ; ô tìm + bộ lọc nằm trong popover `roster-filter-toggle`.
    const stageRoster = await isStageMode(page);
    await expect(page.getByTestId('roster-placeholder')).toHaveCount(!stageRoster && (page.viewportSize()?.width ?? 0) >= 1200 ? 1 : 0);
    await openRosterFilter(page);

    await page.getByTestId('roster-search').fill('zzzqqq-khong-khop');
    await expect(page.getByTestId('roster-empty')).toBeVisible();
    await expect(page.locator('[data-testid^="hero-card-"]')).toHaveCount(0);

    await page.getByTestId('roster-filter-clear').click();
    await expect(page.locator('[data-testid^="hero-card-"]')).toHaveCount(8);
    await expect(page.getByTestId('roster-empty')).toHaveCount(0);

    const role = catalog.heroes.find((h) => h.id === 'de_chan')?.role;
    expect(role, 'catalog có de_chan').toBeDefined();
    const expected = catalog.heroes
      .filter((h) => h.role === role)
      .map((h) => h.id)
      .sort();
    const chip = page.getByTestId(`roster-filter-role-${role}`);
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => heroCardIds(page)).toEqual(expected);

    await page.reload();
    await expect(screen(page, 'roster')).toBeVisible();
    await openRosterFilter(page);
    await expect(page.getByTestId(`roster-filter-role-${role}`)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => heroCardIds(page)).toEqual(expected);

    // Tìm không dấu: xoá lọc, lấy tên từ DOM, bỏ dấu rồi gõ.
    await page.getByTestId('roster-filter-clear').click();
    await expect(page.locator('[data-testid^="hero-card-"]')).toHaveCount(8);
    const name = await textOf(page.getByTestId('hero-card-de_chan').locator('.st-figure__name, .mt-roster__name'));
    expect(name.length).toBeGreaterThan(0);
    await page.getByTestId('roster-search').fill(stripDiacritics(name));
    await expect(page.getByTestId('hero-card-de_chan')).toBeVisible();

    // Lọc "nâng được".
    await page.getByTestId('roster-filter-clear').click();
    await page.getByTestId('roster-filter-upgradable').click();
    await expect(page.getByTestId('roster-filter-upgradable')).toHaveAttribute('aria-pressed', 'true');
    const upgradable = (Object.keys(api.view.derived.levelUp) as HeroId[])
      .filter((id) => api.view.derived.levelUp[id]?.ok === true)
      .sort();
    expect(upgradable.length).toBeGreaterThan(0);
    await expect.poll(() => heroCardIds(page)).toEqual(upgradable);
  } finally {
    await api.dispose();
  }
});

// ── 4. Chi tiết nhân vật ────────────────────────────────────────────────────────────
test('nhân vật: so sánh, chuyển nhanh, thiếu Đồng Vàng', async ({ page }) => {
  test.setTimeout(180_000);
  const catalog = await getCatalog();
  const { creds, api } = await seedAccount();
  try {
    await winNextStages(api, 1);
    await signInAt(page, creds, '#/roster/de_chan', 'hero');

    await openHeroCompare(page);
    await page.getByTestId('hero-compare-select').selectOption('tia_noi');
    const table = page.getByTestId('hero-compare-table');
    await expect(table).toBeVisible();
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(4);
    const levelOf = (id: HeroId): number => api.view.profile.roster[id]?.level ?? 1;
    const statsA = catalog.heroStats['de_chan']?.[levelOf('de_chan')];
    const statsB = catalog.heroStats['tia_noi']?.[levelOf('tia_noi')];
    expect(statsA).toBeDefined();
    expect(statsB).toBeDefined();
    const keys = ['hp', 'atk', 'def', 'spd'] as const;
    const digits = async (cell: Locator): Promise<number> => Number((await textOf(cell)).replace(/[^\d]/g, ''));
    for (const [i, key] of keys.entries()) {
      const cells = rows.nth(i).locator('td');
      expect(await digits(cells.nth(0)), `${key} của de_chan`).toBe(Math.round(statsA![key]));
      expect(await digits(cells.nth(1)), `${key} của tia_noi`).toBe(Math.round(statsB![key]));
    }

    const heroOf = (): string => lastSegment(page.url());
    expect(heroOf()).toBe('de_chan');
    await page.getByTestId('hero-next').click();
    await expect.poll(heroOf).not.toBe('de_chan');
    const afterNext = heroOf();
    await page.getByTestId('hero-prev').click();
    await expect.poll(heroOf).toBe('de_chan');
    await page.getByTestId('hero-prev').click();
    await expect.poll(heroOf).not.toBe('de_chan');
    expect(heroOf()).not.toBe(afterNext);

    // Tiêu hết Đồng Vàng rồi tải lại.
    await api.upgradeEvenly();
    await gotoHash(page, '#/roster/de_chan');
    await page.reload();
    await expect(screen(page, 'hero')).toBeVisible();
    const levelUp = page.getByTestId('hero-levelup');
    await expect(levelUp).toBeVisible();
    await expect
      .poll(async () => (await levelUp.isDisabled()) || (await levelUp.getAttribute('aria-disabled')) === 'true')
      .toBe(true);
    const reason = page.getByTestId('hero-levelup-reason');
    await expect(reason).toBeVisible();
    expect((await textOf(reason)).length).toBeGreaterThan(0);
    const earn = page.getByTestId('hero-earn-materials');
    await expect(earn).toBeVisible();
    await expect(earn.locator('a[href$="/campaign/z1s1"]').first()).toBeVisible();
  } finally {
    await api.dispose();
  }
});

test('nhân vật chưa có: không có nút nâng cấp, có trạng thái nguồn mở khoá', async ({ page }) => {
  const { creds, api } = await seedAccount();
  try {
    expect(api.view.profile.roster['khoan_tang']).toBeUndefined();
    await signInAt(page, creds, '#/roster/khoan_tang', 'hero');
    await expect(page.getByTestId('hero-source-status')).toBeVisible();
    await expect(page.getByTestId('hero-levelup')).toHaveCount(0);
  } finally {
    await api.dispose();
  }
});

// ── 5. Kết quả — mốc mới ────────────────────────────────────────────────────────────
test('kết quả: mốc màn kế, nút tiếp theo, mốc đấu băng nhất quán với máy chủ', async ({ page }) => {
  test.setTimeout(300_000);
  const { creds, api } = await seedAccount();
  await api.dispose();
  await signInAt(page, creds);
  const session = await apiFor(page);
  try {
    expect(session.view.derived.arenaUnlocked).toBe(false);
    await gotoHash(page, '#/formation/stage/z1s1');
    await deploy(page);
    await autoPlayToResult(page);
    await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
    await expect(page.getByTestId('result-milestones')).toBeVisible();
    await expect(page.getByTestId('result-milestone-stage-z1s2')).toBeVisible();
    // Thắng màn thường, còn màn kế: result-next (chính) + result-home + result-replay; không có result-back-list / result-ending.
    await expect(page.getByTestId('result-actions')).toBeVisible();
    await expect(page.getByTestId('result-next')).toBeVisible();
    await expect(page.getByTestId('result-next')).toHaveClass(/btn--primary/);
    await expect(page.getByTestId('result-home')).toBeVisible();
    await expect(page.getByTestId('result-replay')).toBeVisible();
    await expect(page.getByTestId('result-back-list')).toHaveCount(0);
    await expect(page.getByTestId('result-ending')).toHaveCount(0);
    await expect(page.getByTestId('result-rewards')).toBeVisible();

    await page.getByTestId('result-next').click();
    await expect(screen(page, 'campaign')).toBeVisible();
    await expect.poll(() => page.url()).toMatch(/#\/campaign\/z1s2$/);

    await page.getByTestId('stage-deploy').click();
    await expect(screen(page, 'formation')).toBeVisible();
    await deploy(page);
    await autoPlayToResult(page);
    const outcome = await page.getByTestId('result-outcome').getAttribute('data-outcome');
    await session.sync();
    const arenaItem = page.locator('[data-testid^="result-milestone-arena"]');
    if (outcome === 'victory') {
      await expect(page.getByTestId('result-milestones')).toBeVisible();
      const hasItem = (await arenaItem.count()) > 0;
      // Nhất quán: mục mốc Đấu băng ⇔ máy chủ báo đã mở (trước trận z1s2 chưa mở).
      expect(hasItem, 'mục mốc đấu băng ⇔ arenaUnlocked').toBe(session.view.derived.arenaUnlocked);
      test.info().annotations.push({ type: 'arena', description: `arenaUnlocked sau z1s2 = ${session.view.derived.arenaUnlocked}` });
    } else {
      await expect(page.getByTestId('result-milestones')).toHaveCount(0);
    }
  } finally {
    await session.dispose();
  }
});

test('kết quả: bỏ cuộc không có mốc', async ({ page }) => {
  test.setTimeout(180_000);
  const { creds, api } = await seedAccount();
  await api.dispose();
  await signInAt(page, creds, '#/formation/stage/z1s1', 'formation');
  await deploy(page);
  await forfeitViaUi(page);
  await expect(page.getByTestId('result-outcome')).toBeVisible();
  await expect(page.getByTestId('result-milestones')).toHaveCount(0);
  // Bỏ cuộc (màn thường): result-replay là nút chính, kèm result-home; không có result-next / result-back-list / result-ending.
  await expect(page.getByTestId('result-actions')).toBeVisible();
  await expect(page.getByTestId('result-replay')).toHaveClass(/btn--primary/);
  await expect(page.getByTestId('result-home')).toBeVisible();
  await expect(page.getByTestId('result-next')).toHaveCount(0);
  await expect(page.getByTestId('result-back-list')).toHaveCount(0);
  await expect(page.getByTestId('result-ending')).toHaveCount(0);
});

// ── 6. Chiêu mộ ─────────────────────────────────────────────────────────────────────
test('chiêu mộ: thiếu Hải Lệnh, ký thành công, tiến độ, thử thách khoá', async ({ page }) => {
  test.setTimeout(540_000);
  const catalog = await getCatalog();
  const def = catalog.contracts.find((c) => c.id === 'hd_diem_neo');
  expect(def, 'catalog có hd_diem_neo').toBeDefined();
  const cost = def!.costTokens;
  const { creds, api } = await seedAccount();
  try {
    for (let i = 0; i < 12 && !api.view.derived.availableContractIds.includes('hd_diem_neo'); i++) {
      if ((await playNextStage(api, true)) === null) break;
    }
    expect(api.view.derived.availableContractIds).toContain('hd_diem_neo');
    expect(api.view.profile.contracts).not.toContain('hd_diem_neo');

    await signInAt(page, creds, '#/contracts', 'contracts');
    await selectContract(page, 'hd_diem_neo');
    const sign = page.getByTestId('contract-sign-hd_diem_neo');
    await expect(page.getByTestId('contract-hd_diem_neo')).toHaveAttribute('data-state', 'available');

    if (api.view.profile.resources.tokens < cost) {
      await expect(sign).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('contract-short-hd_diem_neo')).toBeVisible();
      await sign.click({ force: true });
      await expect(page.getByTestId('dialog')).toHaveCount(0);

      // Kiếm thêm thẻ bằng cách đánh tiếp.
      for (let i = 0; i < 8 && api.view.profile.resources.tokens < cost; i++) {
        const stage = await playNextStage(api, true);
        if (stage === null) {
          const farm = api.catalog.stages.find((s) => (api.view.profile.stages[s.id]?.clears ?? 0) > 0);
          if (!farm) break;
          await api.playAuto('stage', farm.id);
        }
      }
      expect(api.view.profile.resources.tokens, 'đủ Hải Lệnh để ký').toBeGreaterThanOrEqual(cost);
      await page.reload();
      await expect(screen(page, 'contracts')).toBeVisible();
      // Tải lại: tab + mục chọn được nhớ theo phiên, nhưng cứ chọn lại cho chắc.
      await selectContract(page, 'hd_diem_neo');
    } else {
      test.info().annotations.push({ type: 'note', description: 'đã đủ Hải Lệnh ngay khi hợp đồng xuất hiện — bỏ qua nhánh thiếu thẻ' });
    }

    await expect(page.getByTestId('contract-sign-hd_diem_neo')).not.toHaveAttribute('aria-disabled', 'true');
    await api.sync();
    const tokensBefore = api.view.profile.resources.tokens;
    await page.getByTestId('contract-sign-hd_diem_neo').click();
    await expect(page.getByTestId('dialog')).toBeVisible();
    await page.getByTestId('dialog-confirm').click();
    await expect(page.getByTestId('contract-hd_diem_neo')).toHaveAttribute('data-state', 'signed');
    // Đã ký: không còn nút ký, có nút xem.
    await expect(page.getByTestId('contract-sign-hd_diem_neo')).toHaveCount(0);
    await expect(page.getByTestId('contract-view-hd_diem_neo')).toBeVisible();
    await expect
      .poll(async () => {
        await api.sync();
        return api.view.profile.contracts.includes('hd_diem_neo');
      })
      .toBe(true);
    expect(api.view.profile.resources.tokens).toBe(tokensBefore - cost);
    await expect(page.getByTestId('contracts-progress')).toContainText(/(^|\D)1(\D|$)/);
    // Chỉ tab đang mở có trong DOM: tab giấy không có phần thử thách.
    await expect(page.getByTestId('challenges-progress')).toHaveCount(0);

    // Thử thách (tab riêng).
    await openContractsTab(page, 'challenges');
    await expect(page.getByTestId('challenges-progress')).toBeVisible();
    await expect(page.getByTestId('contracts-progress')).toHaveCount(0);
    const lockedChallenge = catalog.challenges.find((c) => !api.view.derived.unlockedChallengeIds.includes(c.id));
    if (lockedChallenge) {
      await selectChallenge(page, lockedChallenge.id);
      await expect(page.getByTestId(`challenge-start-${lockedChallenge.id}`)).toHaveAttribute('aria-disabled', 'true');
    } else {
      test.info().annotations.push({ type: 'note', description: 'không còn thử thách khoá để kiểm' });
    }

    await gotoHash(page, '#/roster');
    await expect(page.locator('[data-testid="hero-card-diem_neo"][data-owned="true"]')).toBeVisible();
  } finally {
    await api.dispose();
  }
});

// ── 7. Đấu băng — khoá/mở ───────────────────────────────────────────────────────────
test('đấu băng: khoá khi mới, mở thì có đội, luật điểm, hạng bot, sửa đội 3 người', async ({ page }) => {
  test.setTimeout(540_000);
  const catalog = await getCatalog();
  const { creds, api } = await seedAccount();
  try {
    await signInAt(page, creds, '#/arena', 'arena');
    await expect(page.getByTestId('arena-locked')).toBeVisible();
    const next = page.getByTestId('arena-locked-next');
    await expect(next).toHaveAttribute('href', /\/campaign\/z1s1$/);
    await next.click();
    await expect.poll(() => page.url()).toMatch(/#\/campaign\/z1s1$/);

    for (let i = 0; i < 14 && !api.view.derived.arenaUnlocked; i++) {
      if ((await playNextStage(api, true)) === null) break;
    }
    expect(api.view.derived.arenaUnlocked, 'đấu băng phải mở sau khi đánh chiến dịch').toBe(true);

    await gotoHash(page, '#/arena');
    await page.reload();
    await expect(screen(page, 'arena')).toBeVisible();
    await expect(page.getByTestId('arena-my-team')).toBeVisible();
    await expect(page.getByTestId('arena-rating-rules')).toBeVisible();
    for (const bot of catalog.arenaBots) {
      const card = page.getByTestId(`arena-bot-${bot.id}`);
      await expect(card).toBeVisible();
      await expect(card.getByTestId(`arena-bot-rank-${bot.id}`)).toBeVisible();
    }
    const edit = page.getByTestId('arena-edit-team');
    await expect(edit).toHaveAttribute('href', /\/formation\/arena\/[^/]+$/);

    // Đội Đấu trường trống → nút thách đấu của băng đang chọn bị khoá (không phải liên kết); nút chính là "Sửa đội".
    const bot = catalog.arenaBots[0];
    if (!bot) throw new Error('catalog không có băng nào');
    const teamEmpty = api.view.profile.formations.arena.every((slot) => slot === null);
    if (teamEmpty) {
      await expect(page.getByTestId('arena-team-empty')).toBeVisible();
      await expect(edit).toHaveClass(/btn--primary/);
      await selectArenaBot(page, bot.id);
      const fight = page.getByTestId(`arena-fight-${bot.id}`);
      await expect(fight).toHaveAttribute('aria-disabled', 'true');
      expect(await fight.evaluate((el) => el.tagName)).not.toBe('A');
      await closeArenaSheet(page);
      await ensureArenaTeam(api);
      await page.reload();
      await expect(screen(page, 'arena')).toBeVisible();
    }
    await expect(page.getByTestId('arena-team-empty')).toHaveCount(0);

    // Có đội: chọn băng → liên kết tới bố trí Đấu trường (mobile: nằm trong bảng trượt).
    await selectArenaBot(page, bot.id);
    await expect(page.getByTestId(`arena-fight-${bot.id}`)).toHaveAttribute('href', new RegExp(`/formation/arena/${bot.id}$`));
    await closeArenaSheet(page);

    await edit.click();
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page.getByTestId('formation-count')).toContainText(/\/\s*3\b/);
  } finally {
    await api.dispose();
  }
});

// ── 8. Bố trí ───────────────────────────────────────────────────────────────────────
test('bố trí: lý do khoá, hướng dẫn phím, trạng thái lưu khớp máy chủ', async ({ page }) => {
  test.setTimeout(180_000);
  const { creds, api } = await seedAccount();
  try {
    await signInAt(page, creds, '#/formation/stage/z3s1', 'formation');
    await expect(page.getByTestId('formation-lock-reason')).toBeVisible();
    await expect(page.getByTestId('formation-start')).toHaveAttribute('aria-disabled', 'true');

    const nextStage = api.view.derived.nextStageId;
    expect(nextStage).not.toBeNull();
    await gotoHash(page, `#/formation/stage/${nextStage}`);
    // Desktop (sân khấu): gợi ý phím nằm trong bảng nổi, chỉ có sau khi bấm `formation-help-toggle`.
    if (await isStageMode(page)) {
      await expect(page.getByTestId('formation-keyboard-hint')).toHaveCount(0);
      await page.getByTestId('formation-help-toggle').click();
    }
    await expect(page.getByTestId('formation-keyboard-hint')).toBeVisible();
    await expect(page.getByTestId('formation-lock-reason')).toHaveCount(0);

    await page.getByTestId('formation-clear').click();
    await page.getByTestId('formation-auto').click();
    await expect(page.getByTestId('formation-save-status')).toBeVisible();

    const filledSlots = async (): Promise<number[]> => {
      const out: number[] = [];
      for (let i = 0; i < 6; i++) {
        const empty = await page.getByTestId(`cell-ally-${i}`).getAttribute('data-empty');
        if (empty === null) out.push(i);
      }
      return out;
    };
    const grid = await filledSlots();
    expect(grid.length).toBeGreaterThan(0);
    await expect
      .poll(async () => {
        await api.sync();
        return api.view.profile.formations.campaign.flatMap((id, i) => (id ? [i] : []));
      })
      .toEqual(grid);
    await expect(page.getByTestId('formation-save-status')).toBeVisible();

    // Lệnh Thuyền Trưởng nằm trong <details> đóng mặc định → mở bằng tóm tắt rồi mới thấy/đổi được.
    await expect(page.getByTestId('policy-reserve')).toBeHidden();
    await page.getByTestId('formation-policy-toggle').click();
    await expect(page.getByTestId('policy-reserve')).toBeVisible();
    await expect(page.getByTestId('policy-reserve')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('policy-fortify').click();
    await expect(page.getByTestId('policy-fortify')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('policy-reserve')).toHaveAttribute('aria-checked', 'false');

    // Lưới địch: < 768 nằm trong <details> đóng (mở bằng `formation-enemy-toggle`); desktop sân khấu mở sẵn và có nút
    // `formation-enemy-toggle` thu gọn (lưới bị gỡ khỏi DOM khi thu gọn); khung rộng của màn cũ không có nút.
    if (isMobileViewport(page)) {
      await expect(page.getByTestId('formation-enemy-grid')).toBeHidden();
      await page.getByTestId('formation-enemy-toggle').click();
    } else {
      const toggle = page.getByTestId('formation-enemy-toggle');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId('formation-enemy-grid')).toBeVisible();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByTestId('formation-enemy-grid')).toHaveCount(0);
      await toggle.click();
    }
    await expect(page.getByTestId('formation-enemy-grid')).toBeVisible();
    await expect(page.getByTestId('cell-enemy-0')).toBeVisible();
  } finally {
    await api.dispose();
  }
});

// ── 9. Cài đặt ──────────────────────────────────────────────────────────────────────
test('cài đặt: ngôn ngữ khoá, auto lưu lên máy chủ và giữ khi tải lại', async ({ page }) => {
  const { creds, api } = await seedAccount();
  try {
    await signInAt(page, creds);
    await page.getByTestId('nav-settings').click();
    await expect(screen(page, 'settings')).toBeVisible();
    await expect(page.getByTestId('nav-settings')).toHaveAttribute('aria-current', 'page');
    const language = page.getByTestId('setting-language');
    await expect(language).toBeDisabled();
    expect(await language.evaluate((el) => el.tagName)).toBe('SELECT');
    await expect(language.locator('option')).toHaveCount(1);

    const auto = page.getByTestId('setting-auto');
    await expect(auto).toHaveAttribute('role', 'switch');
    const before = (await auto.getAttribute('aria-checked')) === 'true';
    await auto.click();
    await expect(auto).toHaveAttribute('aria-checked', String(!before));
    await expect
      .poll(async () => {
        await api.sync();
        return api.view.profile.settings.autoBattle;
      })
      .toBe(!before);

    await page.reload();
    await expect(screen(page, 'settings')).toBeVisible();
    await expect(page.getByTestId('setting-auto')).toHaveAttribute('aria-checked', String(!before));
  } finally {
    await api.dispose();
  }
});

// ── 10. Mở đầu — bỏ qua hướng dẫn ───────────────────────────────────────────────────
test('mở đầu: bỏ qua hướng dẫn → chọn phe → vào bố trí trận đầu, không còn thẻ hướng dẫn', async ({ page }) => {
  await registerViaUi(page);
  await expect(screen(page, 'intro')).toHaveAttribute('data-step', 'common');
  await page.getByTestId('intro-skip').click();
  await expect(page.getByTestId('dialog')).toBeVisible();
  await page.getByTestId('dialog-confirm').click();
  // Chưa có phe → KHÔNG về tàu mà sang bước chọn phe.
  await expect(screen(page, 'intro')).toHaveAttribute('data-step', 'faction');
  await expectSpeaker(page, 'mentor_common');
  const api = await apiFor(page);
  try {
    await expect
      .poll(async () => {
        await api.sync();
        return `${api.view.profile.tutorial}/${api.view.profile.onboarding}/${api.view.profile.faction}`;
      })
      .toBe('done/faction/null');

    await chooseFactionViaUi(page, 'marine');
    // Đã bỏ qua hướng dẫn: ở bước mentor không còn nút bỏ qua.
    await expect(page.getByTestId('intro-skip')).toHaveCount(0);
    await passMentorTalk(page);
    // Theo mã (intro/logic.ts + MentorStep): hồ sơ chưa qua màn nào → bố trí màn đầu.
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);
    await expect
      .poll(async () => {
        await api.sync();
        return api.view.profile.onboarding;
      })
      .toBe('done');
    // Khẳng định KHÔNG bị đẩy ngược về mở đầu: cần để thời gian trôi.
    await page.waitForTimeout(1000);
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(screen(page, 'intro')).toHaveCount(0);
    expect(api.view.profile.tutorial).toBe('done');
    await gotoHash(page, '#/');
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('hub-tutorial-card')).toHaveCount(0);
  } finally {
    await api.dispose();
  }
});

// ── 11. Đăng nhập — đang tải ────────────────────────────────────────────────────────
test('đăng nhập: trạng thái đang tải khoá ô nhập', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'chỉ chạy ở desktop');
  const creds = newCredentials();
  const api = await ApiSession.register(creds.username, creds.password);
  await api.skipTutorial();
  await api.dispose();

  await page.route('**/api/auth/login', async (route) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await openLogin(page);
  await page.getByTestId('login-username').fill(creds.username);
  await page.getByTestId('login-password').fill(creds.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('login-submit')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByTestId('login-username')).toHaveJSProperty('readOnly', true);
  await expect(page.getByTestId('login-password')).toHaveJSProperty('readOnly', true);
  await expect(screen(page, 'hub')).toBeVisible();
});

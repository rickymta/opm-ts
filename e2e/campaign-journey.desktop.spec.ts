/**
 * Hành trình đầy đủ chiến dịch (chỉ desktop): màn đầu, MỘT màn boss, màn cuối + Tổng kết đi qua GIAO DIỆN thật;
 * phần giữa được tăng tốc bằng `ApiSession` (cùng token với trang). Sau khi hoàn tất vẫn chơi được:
 * thử thách, thử thách bảo vệ, đấu bot, chơi lại chiến dịch.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ApiSession } from './support/api';
import { apiFor, autoPlayToResult, deploy, gotoHash, passOnboarding, playManualTurn, registerViaUi, screen } from './support/app';
import { fightAuto, fightUntilVictory } from './support/journey';
import { selectArenaBot, selectChallenge } from './support/ui-states';

/** Từ màn Bố trí: kiểm số nhân vật không vượt giới hạn `limit`, đánh auto tới kết quả. */
async function fightWithLimit(page: Page, limit: number): Promise<void> {
  await expect(screen(page, 'formation')).toBeVisible();
  await page.getByTestId('formation-auto').click();
  await expect(page.getByTestId('formation-count')).toHaveText(new RegExp(`\\d+\\s*/\\s*${limit}$`));
  const placed = Number(((await page.getByTestId('formation-count').innerText()).match(/(\d+)\s*\//) ?? [])[1]);
  expect(placed, 'có ít nhất một nhân vật').toBeGreaterThanOrEqual(1);
  expect(placed, 'không vượt giới hạn').toBeLessThanOrEqual(limit);
  await fightAuto(page);
}

async function openBossDetail(page: Page, stageId: string): Promise<void> {
  await gotoHash(page, `#/campaign/${stageId}`);
  await expect(page.getByTestId(`stage-node-${stageId}`)).toHaveAttribute('data-boss', 'true');
  const detail = page.getByTestId('stage-detail');
  await expect(detail).toBeVisible();
  // phần boss: mô tả mẫu đòn + cách khắc chế có chữ
  const pattern = detail.getByTestId('stage-boss-pattern');
  const counter = detail.getByTestId('stage-boss-counter');
  await expect(pattern).toBeVisible();
  await expect(counter).toBeVisible();
  expect((await pattern.locator('p').innerText()).trim().length, 'mẫu đòn của boss có chữ').toBeGreaterThan(10);
  expect((await counter.locator('p').innerText()).trim().length, 'cách khắc chế có chữ').toBeGreaterThan(10);
}

test('hành trình đầy đủ: đăng ký → boss khu 1 → màn cuối → tổng kết → chơi tiếp sau khi hoàn tất', async ({ page }) => {
  test.setTimeout(600_000);
  const startedAt = Date.now();
  let api: ApiSession | null = null;
  try {
    // ── 1. UI: đăng ký → mở đầu → bố trí z1s1 → trận → thắng → về trạm ─────────────────
    await test.step('UI: đăng ký, z1s1 (một lượt tay + auto), về trạm', async () => {
      await registerViaUi(page);
      await passOnboarding(page);
      await deploy(page);
      await playManualTurn(page);
      await autoPlayToResult(page);
      await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
      await page.getByTestId('result-home').click();
      await expect(screen(page, 'hub')).toBeVisible();
      api = await apiFor(page);
    });
    if (!api) throw new Error('chưa có ApiSession');
    const session: ApiSession = api;

    // ── 2. API: tới TRƯỚC boss khu 1 ────────────────────────────────────────────────────
    await test.step('API: advanceCampaign tới trước z1s4', async () => {
      const log = await session.advanceCampaign('z1s4');
      test.info().annotations.push({ type: 'advanceCampaign → z1s4', description: JSON.stringify(log) });
      await page.reload();
      await expect(screen(page, 'hub')).toBeVisible();
      await expect(page.getByTestId('hub-next-stage')).toHaveAttribute('href', /z1s4/);
    });

    // ── 3. UI: boss khu 1 ───────────────────────────────────────────────────────────────
    await test.step('UI: boss khu 1 (z1s4) — chi tiết boss, boss-intent, thắng, khu 2 + đấu trường mở', async () => {
      await session.patchSettings({ autoBattle: false });
      await openBossDetail(page, 'z1s4');
      await page.getByTestId('stage-deploy').click();
      await expect(screen(page, 'formation')).toBeVisible();
      await page.getByTestId('formation-auto').click();
      const attempts = await fightUntilVictory(page, {
        stageId: 'z1s4',
        maxAttempts: 4,
        onFirstBattle: async () => {
          await expect(page.getByTestId('boss-intent')).toBeVisible();
        },
        between: async () => {
          await session.upgradeEvenly();
        },
      });
      test.info().annotations.push({ type: 'z1s4 (UI)', description: `${attempts} lần xuất kích` });
      expect(attempts, 'boss khu 1 không được cần quá 3 lần chơi lại').toBeLessThanOrEqual(4);

      await gotoHash(page, '#/campaign');
      await expect(screen(page, 'campaign')).toBeVisible();
      await expect(page.getByTestId('zone-vuon_noi')).not.toHaveAttribute('data-state', 'locked');
      await expect(page.getByTestId('stage-node-z2s1')).toHaveAttribute('data-state', 'open');
      await gotoHash(page, '#/arena');
      await expect(screen(page, 'arena')).toBeVisible();
      await expect(page.getByTestId('arena-locked')).toHaveCount(0);
    });

    // ── 4. API: tới trước boss cuối ─────────────────────────────────────────────────────
    await test.step('API: advanceCampaign tới trước z3s4', async () => {
      const log = await session.advanceCampaign('z3s4');
      test.info().annotations.push({ type: 'advanceCampaign → z3s4', description: JSON.stringify(log) });
      const retried = log.filter((l) => l.attempts > 1);
      test.info().annotations.push({
        type: 'màn phải chơi lại (API)',
        description: retried.length === 0 ? 'không có' : retried.map((l) => `${l.stage}×${l.attempts}`).join(', '),
      });
    });

    // ── 5. UI: màn cuối + Tổng kết ──────────────────────────────────────────────────────
    await test.step('UI: màn cuối z3s4 → result-ending → Tổng kết', async () => {
      await session.signAffordableContracts();
      await session.upgradeEvenly();
      await page.reload();
      await openBossDetail(page, 'z3s4');
      await page.getByTestId('stage-deploy').click();
      await expect(screen(page, 'formation')).toBeVisible();
      await page.getByTestId('formation-auto').click();
      const attempts = await fightUntilVictory(page, {
        stageId: 'z3s4',
        maxAttempts: 4,
        between: async () => {
          await session.playAuto('stage', 'z3s3');
          await session.signAffordableContracts();
          await session.upgradeEvenly();
        },
      });
      test.info().annotations.push({ type: 'z3s4 (UI)', description: `${attempts} lần xuất kích` });

      const ending = page.getByTestId('result-ending');
      await expect(ending).toBeVisible();
      await expect(ending, 'result-ending là nút chính').toHaveClass(/btn--primary/);
      // Vừa xong chiến dịch: result-ending (chính) + result-home; không có replay / next / back-list.
      await expect(page.getByTestId('result-actions')).toBeVisible();
      await expect(page.getByTestId('result-home')).toBeVisible();
      await expect(page.getByTestId('result-replay')).toHaveCount(0);
      await expect(page.getByTestId('result-next')).toHaveCount(0);
      await expect(page.getByTestId('result-back-list')).toHaveCount(0);
      await ending.click();
      await expect(screen(page, 'ending')).toBeVisible();

      // thống kê hành trình: các số chính > 0
      const values = await page.getByTestId('ending-stats').locator('.stat').evaluateAll((els) =>
        els.map((el) => ({
          label: el.querySelector('.stat__label')?.textContent?.trim() ?? '',
          value: el.querySelector('.stat__value')?.textContent?.trim() ?? '',
        })),
      );
      expect(values.length, 'có thống kê hành trình').toBeGreaterThanOrEqual(5);
      const numeric = values.map((v) => ({ ...v, n: Number((v.value.match(/\d+/) ?? ['0'])[0]) }));
      // trận, thắng, vòng, tỉ lệ thắng, tiến độ phải > 0 (thua/hoà có thể hợp lệ bằng 0): kiểm các số có thật sự dương
      expect(numeric.filter((v) => v.n > 0).length, `các số thống kê: ${JSON.stringify(values)}`).toBeGreaterThanOrEqual(5);
      expect(numeric[0]?.n, 'số trận').toBeGreaterThan(0);
      expect(numeric[1]?.n, 'số trận thắng').toBeGreaterThan(0);
      await expect(page.getByTestId('ending-continue')).toBeVisible();

      await session.sync();
      await expect
        .poll(async () => {
          await session.sync();
          return session.view.profile.endingSeen;
        })
        .toBe(true);
      expect(session.view.derived.campaignComplete).toBe(true);
      expect(session.view.derived.campaignProgress.cleared).toBe(12);
    });

    // ── 6. Sau khi hoàn tất vẫn chơi được ───────────────────────────────────────────────
    await test.step('UI: về trạm sau tổng kết', async () => {
      await page.getByTestId('ending-continue').click();
      await expect(screen(page, 'hub')).toBeVisible();
      await expect(page.getByTestId('hub-ending-review')).toBeVisible();
      await expect(page.getByTestId('hub-next-stage')).toHaveCount(0);
    });

    await test.step('UI: thử thách sống sót tt_song_sot_1', async () => {
      await gotoHash(page, '#/contracts');
      await expect(screen(page, 'contracts')).toBeVisible();
      await selectChallenge(page, 'tt_song_sot_1');
      await expect(page.getByTestId('challenge-tt_song_sot_1')).toHaveAttribute('data-state', 'open');
      await page.getByTestId('challenge-start-tt_song_sot_1').click();
      await expect(screen(page, 'formation')).toBeVisible();
      const def = session.catalog.challenges.find((c) => c.id === 'tt_song_sot_1');
      if (!def) throw new Error('thiếu định nghĩa tt_song_sot_1');
      await fightWithLimit(page, def.maxAllyUnits);
      await expect(page.getByTestId('result-outcome')).toBeVisible();
      // Thử thách: luôn có result-replay, result-home, result-back-list; không có result-next / result-ending.
      await expect(page.getByTestId('result-actions')).toBeVisible();
      await expect(page.getByTestId('result-replay')).toBeVisible();
      await expect(page.getByTestId('result-home')).toBeVisible();
      await expect(page.getByTestId('result-back-list')).toBeVisible();
      await expect(page.getByTestId('result-next')).toHaveCount(0);
      await expect(page.getByTestId('result-ending')).toHaveCount(0);
    });

    await test.step('UI: thử thách bảo vệ tt_bao_ve_1 — ô thiết bị bị khoá', async () => {
      await gotoHash(page, '#/contracts');
      await selectChallenge(page, 'tt_bao_ve_1');
      await expect(page.getByTestId('challenge-tt_bao_ve_1')).toHaveAttribute('data-state', 'open');
      await page.getByTestId('challenge-start-tt_bao_ve_1').click();
      await expect(screen(page, 'formation')).toBeVisible();
      await page.getByTestId('formation-auto').click();
      await page.getByTestId('formation-clear').click();
      await expect(page.getByTestId('formation-count')).toHaveText(/^0\s*\//);
      const blocked = page.locator('[data-testid^="cell-ally-"][data-blocked]');
      await expect(blocked).toHaveCount(1);
      const blockedId = (await blocked.getAttribute('data-testid')) ?? '';
      const bench = page.getByTestId('bench-de_chan');
      await expect(bench).toHaveAttribute('data-placed', 'false');
      const statusBefore = await page.getByTestId('formation-status').innerText();
      await bench.click();
      await expect(bench).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId(blockedId).click();
      await expect(bench, 'nhân vật không được đặt vào ô thiết bị').toHaveAttribute('data-placed', 'false');
      await expect(page.getByTestId('formation-count')).toHaveText(/^0\s*\//);
      await expect(page.getByTestId('formation-status')).not.toHaveText(statusBefore);
    });

    await test.step('UI: đấu bot — Bố trí 3, kết quả có xếp hạng, hồ sơ đấu trường', async () => {
      await gotoHash(page, '#/arena');
      await expect(screen(page, 'arena')).toBeVisible();
      const bot = session.catalog.arenaBots[0];
      if (!bot) throw new Error('catalog không có băng đối thủ');
      // Đội Đấu trường trống thì nút thách đấu bị khoá: đi qua "Sửa đội" → bố trí → tự xếp → quay lại.
      if ((await page.getByTestId('arena-team-empty').count()) > 0) {
        await expect(page.getByTestId(`arena-bot-${bot.id}`)).toBeVisible();
        await page.getByTestId('arena-edit-team').click();
        await expect(screen(page, 'formation')).toBeVisible();
        await page.getByTestId('formation-auto').click();
        await expect(page.getByTestId('formation-count')).toHaveText(/^[1-3]\s*\/\s*3$/);
        await expect
          .poll(async () => {
            await session.sync();
            return session.view.profile.formations.arena.some((slot) => slot !== null);
          })
          .toBe(true);
        await gotoHash(page, '#/arena');
        await expect(screen(page, 'arena')).toBeVisible();
        await expect(page.getByTestId('arena-team-empty')).toHaveCount(0);
      }
      await selectArenaBot(page, bot.id);
      await page.getByTestId(`arena-fight-${bot.id}`).click();
      await fightWithLimit(page, 3);
      await expect(page.getByTestId('result-rating')).toBeVisible();
      // Đấu trường: có result-replay, result-home, result-back-list; không có result-next / result-ending.
      await expect(page.getByTestId('result-back-list')).toBeVisible();
      await expect(page.getByTestId('result-replay')).toBeVisible();
      await expect(page.getByTestId('result-home')).toBeVisible();
      await expect(page.getByTestId('result-next')).toHaveCount(0);
      await expect(page.getByTestId('result-ending')).toHaveCount(0);
      await gotoHash(page, '#/arena');
      await expect(screen(page, 'arena')).toBeVisible();
      await expect(page.getByTestId('arena-record')).toBeVisible();
      await expect(page.getByTestId('ladder-row-player')).toBeVisible();
    });

    await test.step('UI: chơi lại chiến dịch z1s1 (thưởng chơi lại, không mở khoá mới)', async () => {
      await gotoHash(page, '#/campaign/z1s1');
      await expect(page.getByTestId('stage-detail')).toBeVisible();
      await page.getByTestId('stage-deploy').click();
      await expect(screen(page, 'formation')).toBeVisible();
      await page.getByTestId('formation-start').click();
      await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
      await autoPlayToResult(page);
      await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
      await expect(page.getByTestId('result-unlocked')).toHaveCount(0);
      await expect(page.getByTestId('result-rewards')).toBeVisible();
      // Thắng màn thường khi đã hết màn kế: result-home (chính) + result-replay; không có result-next / back-list / ending.
      await expect(page.getByTestId('result-home')).toHaveClass(/btn--primary/);
      await expect(page.getByTestId('result-replay')).toBeVisible();
      await expect(page.getByTestId('result-next')).toHaveCount(0);
      await expect(page.getByTestId('result-back-list')).toHaveCount(0);
      await expect(page.getByTestId('result-ending')).toHaveCount(0);
    });
  } finally {
    await (api as ApiSession | null)?.dispose();
    test.info().annotations.push({ type: 'thời gian hành trình', description: `${Math.round((Date.now() - startedAt) / 1000)} giây` });
  }
});

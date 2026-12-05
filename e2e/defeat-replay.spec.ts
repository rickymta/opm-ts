import { expect, test } from '@playwright/test';
import {
  apiFor,
  autoPlayToResult,
  commandPanel,
  deploy,
  forfeitViaUi,
  gotoHash,
  playManualTurn,
  registerViaUi,
  screen,
  setAuto,
} from './support/app';
import { registerToFormation } from './support/battle-extra';

test('bỏ cuộc → thua không thưởng → chơi lại đúng màn → thắng nhận thưởng lần đầu', async ({ page }) => {
  await registerToFormation(page);
  await deploy(page);

  const api = await apiFor(page);
  try {
    const before = structuredClone(api.view.profile);
    await forfeitViaUi(page);

    await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'defeat');
    const rewards = page.getByTestId('result-rewards');
    await expect(rewards).toBeVisible();
    await expect(rewards.locator('.mt-rewards__item')).toHaveCount(0);
    await expect(rewards.locator('.mt-result__reward')).toHaveCount(0);
    await expect(rewards).not.toBeEmpty();
    await expect(page.getByTestId('result-unlocked')).toHaveCount(0);
    await expect(page.getByTestId('result-next')).toHaveCount(0);
    await expect(page.getByTestId('result-replay')).toBeVisible();

    await expect
      .poll(async () => {
        await api.sync();
        return api.view.activeBattleId;
      })
      .toBeNull();
    expect(api.view.profile.resources).toEqual(before.resources);
    expect(api.view.profile.stages.z1s1?.clears ?? 0).toBe(0);
    expect(api.view.profile.stats.losses).toBe(before.stats.losses + 1);
    expect(api.view.profile.claimedTx).not.toContain('stage:z1s1:first');

    await page.getByTestId('result-replay').click();
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);

    await deploy(page);
    await autoPlayToResult(page);
    await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
    await expect(page.getByTestId('result-rewards').locator('.mt-result__reward').first()).toBeVisible();

    await api.sync();
    expect(api.view.profile.claimedTx).toContain('stage:z1s1:first');
    expect(api.view.profile.stages.z1s1?.clears).toBe(1);
    const catalog = await api.sync().then(() => api.catalog);
    const reward = catalog.stages.find((s) => s.id === 'z1s1')?.firstClearReward;
    expect(api.view.profile.resources.materials).toBe(before.resources.materials + (reward?.materials ?? 0));
  } finally {
    await api.dispose();
  }
});

test('hủy hộp bỏ cuộc (nút Hủy và phím Escape) → vẫn ở trận, đánh tay được', async ({ page }) => {
  await registerToFormation(page);
  await deploy(page);
  await setAuto(page, false);

  const forfeit = page.getByTestId('forfeit');
  const dialog = page.getByTestId('dialog');

  await forfeit.click();
  await expect(dialog).toBeVisible();
  await page.getByTestId('dialog-cancel').click();
  await expect(dialog).toBeHidden();
  await expect(screen(page, 'battle')).toBeVisible();

  await forfeit.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(screen(page, 'battle')).toBeVisible();
  await expect(commandPanel(page)).toBeVisible();

  const api = await apiFor(page);
  try {
    expect(api.view.activeBattleId).not.toBeNull();
  } finally {
    await api.dispose();
  }
  await playManualTurn(page);
  await expect(screen(page, 'battle')).toBeVisible();
});

test('thua thật với đội một người ở z1s4 (ghi chú nếu vẫn thắng)', async ({ page }) => {
  test.setTimeout(240_000);
  // Đăng ký bằng UI, rồi dùng API cùng token để dựng thế (đi tới z1s4).
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.advanceCampaign('z1s4');
    await api.patchSettings({ autoBattle: false });
    const before = structuredClone(api.view.profile);
    await page.reload();
    await gotoHash(page, '#/formation/stage/z1s4');
    await expect(screen(page, 'formation')).toBeVisible();
    await page.getByTestId('formation-clear').click();
    // đặt đúng một nhân vật
    const bench = page.locator('[data-testid^="bench-"]').first();
    await bench.click();
    await page.getByTestId('cell-ally-1').click();
    await expect(page.getByTestId('formation-count')).toContainText('1/');
    await deploy(page);
    await autoPlayToResult(page);

    const outcome = await page.getByTestId('result-outcome').getAttribute('data-outcome');
    if (outcome === 'victory') {
      test.info().annotations.push({ type: 'ghi chú', description: 'Đội một người vẫn thắng z1s4 — không kiểm nhánh thua.' });
      return;
    }
    expect(['defeat', 'draw']).toContain(outcome);
    await expect(page.getByTestId('result-rewards').locator('.mt-result__reward')).toHaveCount(0);
    await expect(page.getByTestId('result-unlocked')).toHaveCount(0);
    await expect(page.getByTestId('result-replay')).toBeVisible();
    const explanation = page.getByTestId('result-explanation');
    if ((await explanation.count()) > 0) await expect(explanation).not.toBeEmpty();
    const hints = page.getByTestId('result-hints');
    if ((await hints.count()) > 0) await expect(hints).not.toBeEmpty();
    await api.sync();
    expect(api.view.profile.claimedTx).not.toContain('stage:z1s4:first');
    expect(api.view.profile.resources).toEqual(before.resources);
  } finally {
    await api.dispose();
  }
});

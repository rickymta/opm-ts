import { expect, test } from '@playwright/test';
import { apiFor, autoPlayToResult, commandPanel, deploy, passOnboarding, playManualTurn, registerViaUi, screen, setAuto, waitForPlayerInput } from './support/app';
import { battleSnapshot } from './support/flow';

async function startManualBattle(page: import('@playwright/test').Page): Promise<void> {
  await registerViaUi(page);
  await passOnboarding(page);
  await deploy(page);
  await setAuto(page, false).catch(() => undefined);
}

test.describe('tải lại giữa trận', () => {
  test('tải lại ở #/battle → dựng lại đúng trận, chơi tiếp tới kết quả', async ({ page }) => {
    await startManualBattle(page);
    await playManualTurn(page);
    await playManualTurn(page);
    await waitForPlayerInput(page);
    const before = await battleSnapshot(page);

    const api = await apiFor(page);
    let activeId: string | null;
    try {
      activeId = api.view.activeBattleId;
    } finally {
      await api.dispose();
    }
    expect(activeId).not.toBeNull();

    await page.reload();
    await expect(screen(page, 'login')).toBeHidden();
    await expect(screen(page, 'battle')).toBeVisible();
    await waitForPlayerInput(page);
    expect(page.url()).toContain('#/battle');
    const after = await battleSnapshot(page);
    expect(after.round).toBe(before.round);
    expect(after.wave).toBe(before.wave);
    expect(after.units).toEqual(before.units);

    const api2 = await apiFor(page);
    try {
      expect(api2.view.activeBattleId).toBe(activeId);
    } finally {
      await api2.dispose();
    }

    await playManualTurn(page);
    await expect(page.getByTestId('battle-rejection')).toHaveCount(0);
    await autoPlayToResult(page);
    await expect(page.getByTestId('result-outcome')).toBeVisible();
  });

  test('tải lại ở trạm khi có trận dở → hub-continue-battle quay lại đúng trận', async ({ page }) => {
    await startManualBattle(page);
    await playManualTurn(page);
    await waitForPlayerInput(page);
    const before = await battleSnapshot(page);

    await page.evaluate(() => {
      window.location.hash = '#/';
    });
    await page.reload();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('hub-continue-battle')).toBeVisible();
    await page.getByTestId('hub-continue-battle').click();
    await expect(screen(page, 'battle')).toBeVisible();
    await waitForPlayerInput(page);
    expect(page.url()).toContain('#/battle');
    const after = await battleSnapshot(page);
    expect(after.round).toBe(before.round);
    expect(after.wave).toBe(before.wave);
    expect(after.units).toEqual(before.units);
    await expect(commandPanel(page)).toBeVisible();
  });
});

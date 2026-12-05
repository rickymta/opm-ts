import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { http } from './support/api';
import {
  apiFor,
  autoPlayToResult,
  deploy,
  gotoHash,
  resourceValue,
  screen,
  tokenOf,
} from './support/app';
import { registerToFormation } from './support/battle-extra';

async function winFirstZ1s1(page: Page): Promise<void> {
  await registerToFormation(page);
  await deploy(page);
  await autoPlayToResult(page);
  await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
}

async function rewardKinds(page: Page): Promise<string[]> {
  return page.getByTestId('result-rewards').locator('.mt-result__reward-kind').allInnerTexts();
}

test('thưởng lần đầu z1s1 chỉ một lần; chơi lại chỉ nhận thưởng chơi lại', async ({ page }) => {
  await winFirstZ1s1(page);
  const api = await apiFor(page);
  try {
    const catalog = api.catalog;
    const stage = catalog.stages.find((s) => s.id === 'z1s1');
    if (!stage) throw new Error('Thiếu z1s1 trong catalog');

    // Lần 1: giao diện + hồ sơ.
    const firstKinds = await rewardKinds(page);
    expect(firstKinds.length).toBeGreaterThan(0);
    await expect(page.getByTestId('result-rewards').locator('.mt-rewards__item--hero')).toHaveCount(1);
    await expect(page.getByTestId('result-unlocked')).toBeVisible();
    await expect.poll(async () => (await api.sync(), api.view.profile.claimedTx)).toContain('stage:z1s1:first');
    const afterFirst = structuredClone(api.view.profile);
    expect(afterFirst.resources.materials).toBeGreaterThanOrEqual(stage.firstClearReward.materials);
    expect(Object.keys(afterFirst.roster)).toContain('canh_vit');
    expect(afterFirst.claimedTx.filter((t) => t === 'stage:z1s1:first')).toHaveLength(1);
    expect(afterFirst.stages.z1s1?.clears).toBe(1);

    // Về trạm, bỏ qua hướng dẫn, vào lại z1s1 từ chiến dịch.
    await page.getByTestId('result-home').click();
    await expect(screen(page, 'hub')).toBeVisible();
    await api.skipTutorial();
    await expect(page.getByTestId('hub-tutorial-card')).toHaveCount(0);
    await gotoHash(page, '#/campaign/z1s1');
    await expect(screen(page, 'campaign')).toBeVisible();
    await page.getByTestId('stage-deploy').click();
    await deploy(page);
    await autoPlayToResult(page);

    // Lần 2.
    await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
    const rewards = page.getByTestId('result-rewards');
    await expect(rewards.locator('.mt-rewards__item--hero')).toHaveCount(0);
    await expect(page.getByTestId('result-unlocked')).toHaveCount(0);
    const secondKinds = await rewardKinds(page);
    for (const kind of firstKinds) expect(secondKinds, `nhãn thưởng lần đầu "${kind}" không được xuất hiện lại`).not.toContain(kind);

    await expect.poll(async () => (await api.sync(), api.view.profile.stages.z1s1?.clears)).toBe(2);
    const after = api.view.profile;
    const replay = stage.replayReward;
    expect(after.resources.materials - afterFirst.resources.materials).toBe(replay.materials);
    expect(after.resources.tokens - afterFirst.resources.tokens).toBe(replay.tokens);
    expect(after.claimedTx.filter((t) => t === 'stage:z1s1:first')).toHaveLength(1);
    expect(after.claimedTx.filter((t) => t.startsWith('stage:z1s1:'))).toEqual(['stage:z1s1:first']);
    expect(Object.keys(after.roster)).toHaveLength(Object.keys(afterFirst.roster).length);

    await page.getByTestId('result-home').click();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect.poll(() => resourceValue(page, 'materials')).toBe(after.resources.materials);
  } finally {
    await api.dispose();
  }
});

test('tải lại ngay ở màn kết quả không cộng thưởng thêm; reward-seen gửi lại không đổi tài nguyên', async ({ page }) => {
  await winFirstZ1s1(page);
  const api = await apiFor(page);
  try {
    await expect.poll(async () => (await api.sync(), api.view.profile.claimedTx)).toContain('stage:z1s1:first');
    const before = structuredClone(api.view.profile);

    await page.reload();
    await expect(screen(page, 'hub')).toBeVisible();
    await api.sync();
    expect(api.view.profile.resources).toEqual(before.resources);
    expect(api.view.profile.claimedTx).toEqual(before.claimedTx);
    expect(api.view.profile.stages.z1s1?.clears).toBe(1);
    await expect.poll(() => resourceValue(page, 'materials')).toBe(before.resources.materials);

    const token = await tokenOf(page);
    for (let i = 0; i < 2; i++) {
      const res = await http('POST', '/api/tutorial/reward-seen', undefined, token);
      expect(res.status, `reward-seen lần ${i + 1}`).toBeLessThan(500);
    }
    await api.sync();
    expect(api.view.profile.resources).toEqual(before.resources);
    expect(api.view.profile.claimedTx).toEqual(before.claimedTx);
    await page.reload();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect.poll(() => resourceValue(page, 'materials')).toBe(before.resources.materials);
  } finally {
    await api.dispose();
  }
});

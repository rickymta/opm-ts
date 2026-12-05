import { expect, test } from '@playwright/test';
import { getCatalog } from './support/api';
import { apiFor, autoPlayToResult, deploy, expectNoHorizontalScroll, goHub, gotoHash, openHubProgress, passOnboarding, playManualTurn, registerViaUi, resourceValue, screen, setAuto, waitForPlayerInput } from './support/app';

test('luồng đầu tiên: đăng ký → trận hướng dẫn → thưởng → tuyển → nâng cấp → tải lại → màn kế', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const mobile = testInfo.project.name === 'mobile-360';
  const noScroll = async (): Promise<void> => {
    if (mobile) await expectNoHorizontalScroll(page);
  };

  const catalog = await getCatalog();
  const z1s1 = catalog.stages.find((s) => s.id === 'z1s1');
  expect(z1s1, 'catalog có z1s1').toBeDefined();
  const reward = z1s1!.firstClearReward;
  let baseMaterials = 0;
  let baseTokens = 0;

  await test.step('đăng ký → mở đầu → bố trí z1s1', async () => {
    await registerViaUi(page);
    await expect(screen(page, 'intro')).toBeVisible();
    await passOnboarding(page);
    await expect(screen(page, 'formation')).toBeVisible();
    expect(page.url()).toContain('#/formation/stage/z1s1');
    await expect(page.getByTestId('formation-count')).toContainText('3');
    const api = await apiFor(page);
    try {
      baseMaterials = api.view.profile.resources.materials;
      baseTokens = api.view.profile.resources.tokens;
    } finally {
      await api.dispose();
    }
    await noScroll();
  });

  await test.step('trận z1s1: đánh tay một lượt, rồi auto', async () => {
    await deploy(page);
    await noScroll();
    await waitForPlayerInput(page);
    await setAuto(page, false).catch(() => undefined);
    await playManualTurn(page);
    // Sau khi gửi lệnh, bảng lệnh rời pha pending hoặc nhật ký có thêm.
    await expect(page.getByTestId('command-panel')).not.toHaveAttribute('data-phase', 'pending', { timeout: 30_000 });
    await autoPlayToResult(page);
    await noScroll();
  });

  await test.step('kết quả: thắng, thưởng lần đầu, mở Cánh Vít', async () => {
    await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', 'victory');
    const rewards = page.getByTestId('result-rewards');
    await expect(rewards).toBeVisible();
    if (reward.materials > 0) await expect(rewards).toContainText(String(reward.materials));
    if (reward.tokens > 0) await expect(rewards).toContainText(String(reward.tokens));
    const unlocked = page.getByTestId('result-unlocked');
    await expect(unlocked).toBeVisible();
    await expect(unlocked.locator('a[href$="/roster/canh_vit"]').first()).toBeVisible();
    await noScroll();
  });

  await test.step('về trạm: thẻ hướng dẫn reward → recruit, chip khớp thưởng', async () => {
    await page.getByTestId('result-home').click();
    await expect(screen(page, 'hub')).toBeVisible();
    const card = page.getByTestId('hub-tutorial-card');
    await expect(card).toHaveAttribute('data-step', 'reward');
    await expect.poll(() => resourceValue(page, 'materials')).toBe(baseMaterials + reward.materials);
    await expect.poll(() => resourceValue(page, 'tokens')).toBe(baseTokens + reward.tokens);
    await noScroll();
    await page.getByTestId('hub-tutorial-action').click();
    await expect(card).toHaveAttribute('data-step', 'recruit');
  });

  await test.step('đưa Cánh Vít vào đội hình', async () => {
    await page.getByTestId('hub-tutorial-action').click();
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page.getByTestId('formation-recruit-hint')).toBeVisible();
    await expect(page.getByTestId('formation-count')).toContainText('3');
    await page.getByTestId('bench-canh_vit').click();
    await page.locator('[data-testid^="cell-ally-"][data-empty]').first().click();
    await expect(page.getByTestId('bench-canh_vit')).toHaveAttribute('data-placed', 'true');
    await expect(page.getByTestId('formation-count')).toContainText('4');
    await noScroll();
    await goHub(page);
    await expect(page.getByTestId('hub-tutorial-card')).toHaveAttribute('data-step', 'levelUp');
  });

  let deLevel = 0;
  await test.step('nâng một cấp Đế Chân', async () => {
    await page.getByTestId('hub-tutorial-action').click();
    await expect(screen(page, 'roster')).toBeVisible();
    await page.getByTestId('hero-card-de_chan').click();
    await expect(screen(page, 'hero')).toBeVisible();
    const levelText = async (): Promise<number> =>
      Number(((await page.getByTestId('hero-level').innerText()).match(/\d+/) ?? ['0'])[0]);
    deLevel = await levelText();
    const matsBefore = await resourceValue(page, 'materials');
    await page.getByTestId('hero-levelup').click();
    await expect.poll(levelText).toBe(deLevel + 1);
    await expect.poll(() => resourceValue(page, 'materials')).toBeLessThan(matsBefore);
    deLevel += 1;
    await goHub(page);
    await expect(page.getByTestId('hub-tutorial-card')).toHaveAttribute('data-step', 'nextBattle');
    await noScroll();
  });

  await test.step('tải lại: vẫn đăng nhập, tiến độ còn nguyên', async () => {
    await page.reload();
    await expect(screen(page, 'login')).toBeHidden();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('hub-next-stage')).toHaveAttribute('href', /z1s2$/);
    // Desktop (sân khấu): tiến độ nằm ở tab "Hải trình" nên kiểm sau khi đã đọc `hub-next-stage` ở tab nhiệm vụ.
    await openHubProgress(page);
    await expect(page.getByTestId('hub-progress')).toContainText('1');
    await gotoHash(page, '#/roster/de_chan');
    await expect(page.getByTestId('hero-level')).toContainText(String(deLevel));
    await gotoHash(page, '#/formation/stage/z1s2');
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page.getByTestId('bench-canh_vit')).toHaveAttribute('data-placed', 'true');
    await goHub(page);
  });

  await test.step('đánh màn kế z1s2 qua UI', async () => {
    await page.getByTestId('hub-next-stage').click();
    await expect(page.getByTestId('stage-detail')).toBeVisible();
    await page.getByTestId('stage-deploy').click();
    await expect(screen(page, 'formation')).toBeVisible();
    await noScroll();
    await page.getByTestId('formation-start').click();
    await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
    await noScroll();
    await autoPlayToResult(page);
    const outcome = page.getByTestId('result-outcome');
    await expect(outcome).toBeVisible();
    if ((await outcome.getAttribute('data-outcome')) === 'victory') {
      await expect(page.getByTestId('result-rewards')).toContainText(/\d/);
    }
    await noScroll();
  });
});

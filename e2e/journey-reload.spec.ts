/**
 * Hành trình người dùng: đăng nhập → chiến dịch → bố trí → trận → kết quả → tải lại (server thật).
 */
import { expect, test } from '@playwright/test';
import {
  apiFor,
  autoPlayToResult,
  deploy,
  expectNoHorizontalScroll,
  loginViaUi,
  openCampaignFromHub,
  playManualTurn,
  resourceValue,
  screen,
  setAuto,
  waitForPlayerInput,
} from './support/app';
import { getCatalog } from './support/api';
import { seedAccount } from './support/ui-states';

test('hành trình: đăng nhập → chiến dịch → bố trí → trận → kết quả → tải lại', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const mobile = testInfo.project.name === 'mobile-360';
  const noScroll = async (): Promise<void> => {
    if (mobile) await expectNoHorizontalScroll(page);
  };

  const { creds, api } = await seedAccount();
  try {
    await api.playAuto('stage', 'z1s1');
  } finally {
    await api.dispose();
  }

  let materialsBefore = 0;
  await test.step('đăng nhập → tàu', async () => {
    await loginViaUi(page, creds);
    await expect(screen(page, 'hub')).toBeVisible();
    const before = await apiFor(page);
    try {
      materialsBefore = before.view.profile.resources.materials;
    } finally {
      await before.dispose();
    }
    await expect(screen(page, 'intro')).toHaveCount(0);
    await noScroll();
  });

  await test.step('chiến dịch → chi tiết z1s2', async () => {
    // Mobile: thanh nav `nav-campaign`; desktop (sân khấu): ô lối vào `hub-shortcut-campaign`.
    await openCampaignFromHub(page);
    await noScroll();
    await page.getByTestId('stage-node-z1s2').click();
    await expect(page.getByTestId('stage-detail')).toBeVisible();
    await noScroll();
  });

  await test.step('bố trí → xuất kích', async () => {
    await page.getByTestId('stage-deploy').click();
    await expect(screen(page, 'formation')).toBeVisible();
    await noScroll();
    await deploy(page);
    await noScroll();
  });

  await test.step('trận: một lượt tay rồi auto', async () => {
    await waitForPlayerInput(page);
    await setAuto(page, false).catch(() => undefined);
    await playManualTurn(page);
    await expect(page.getByTestId('command-panel')).not.toHaveAttribute('data-phase', 'pending', { timeout: 30_000 });
    await autoPlayToResult(page);
  });

  let victory = false;
  await test.step('kết quả', async () => {
    await expect(screen(page, 'result')).toBeVisible();
    const outcome = page.getByTestId('result-outcome');
    await expect(outcome).toBeVisible();
    victory = (await outcome.getAttribute('data-outcome')) === 'victory';
    await noScroll();
  });

  await test.step('nhận thưởng: dòng thưởng + Đồng Vàng theo server tăng đúng bằng thưởng', async () => {
    const rewards = page.getByTestId('result-rewards');
    await expect(rewards).toBeVisible();
    const session = await apiFor(page);
    try {
      const gained = session.view.profile.resources.materials - materialsBefore;
      if (victory) {
        const catalog = await getCatalog();
        const stage = catalog.stages.find((s) => s.id === 'z1s2');
        expect(stage, 'catalog có z1s2').toBeDefined();
        const expected = stage?.firstClearReward.materials ?? 0;
        expect(expected).toBeGreaterThan(0);
        expect(gained).toBe(expected);
        await expect(rewards).toContainText(String(expected));
      } else {
        expect(gained).toBe(0);
      }
    } finally {
      await session.dispose();
    }
    await noScroll();
  });

  await test.step('tải lại ở #/result → về tàu, vẫn đăng nhập, tiến độ khớp', async () => {
    expect(page.url()).toContain('#/result');
    await page.reload();
    await expect(screen(page, 'hub')).toBeVisible();
    // Mobile còn thanh trên của Shell; desktop ở cảnh sân khấu (không có `topbar`, thay bằng `stage`).
    if (mobile) await expect(page.getByTestId('topbar')).toBeVisible();
    else {
      await expect(page.getByTestId('stage')).toBeVisible();
      await expect(page.getByTestId('topbar')).toHaveCount(0);
    }
    await noScroll();
    const session = await apiFor(page);
    try {
      expect(session.view.derived.campaignProgress.cleared).toBeGreaterThanOrEqual(1);
      const nextStageId = session.view.derived.nextStageId;
      expect(nextStageId).not.toBeNull();
      if (victory) {
        expect(session.view.derived.campaignProgress.cleared).toBeGreaterThanOrEqual(2);
        expect(nextStageId).not.toBe('z1s2');
      }
      await expect(page.getByTestId('hub-next-stage')).toHaveAttribute('href', new RegExp(`/campaign/${nextStageId}$`));
      await expect
        .poll(() => resourceValue(page, 'materials'))
        .toBe(session.view.profile.resources.materials);
    } finally {
      await session.dispose();
    }
  });

  await test.step('tải lại ở #/campaign/z1s2 → bảng chi tiết vẫn mở đúng màn', async () => {
    await page.evaluate(() => {
      window.location.hash = '#/campaign/z1s2';
    });
    await expect(page.getByTestId('stage-detail')).toBeVisible();
    await page.reload();
    await expect(screen(page, 'campaign')).toBeVisible();
    await expect(page.getByTestId('stage-detail')).toBeVisible();
    await expect(page.getByTestId('stage-node-z1s2')).toHaveAttribute('aria-current', 'true');
    expect(page.url()).toContain('#/campaign/z1s2');
    await noScroll();
  });
});

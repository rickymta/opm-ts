import { expect, test } from '@playwright/test';
import {
  apiFor, expectNoHorizontalScroll, expectTapTarget, goHub, isStageMode, openSupplyFromHub, passOnboarding,
  registerViaUi, screen,
} from './support/app';

/**
 * Trạm Tiếp Tế (docs/DAC-TA-TRAM-TIEP-TE.md 7.5): chạy ở cả desktop (cảnh sân khấu) lẫn mobile-360 (màn đáp ứng).
 * Cần server thật ở Development (đồng hồ thử `POST /api/test/clock/advance`, lệch RIÊNG tài khoản thử).
 */
test('Trạm Tiếp Tế: khoá → quà mở cửa → thời gian trôi → rương → đầy → tải lại', async ({ page }, testInfo) => {
  test.setTimeout(420_000);
  const mobile = testInfo.project.name === 'mobile-360';
  const tid = (id: string) => page.getByTestId(id);

  await registerViaUi(page);
  await passOnboarding(page);
  const api = await apiFor(page);
  try {
    await api.skipTutorial();
    const stage = await isStageMode(page);

    // 1. Khoá
    await test.step('khoá: lý do ở sảnh và trong trạm', async () => {
      await goHub(page);
      await expect(tid('hub-shortcut-supply-reason')).toContainText('1-3');
      await openSupplyFromHub(page);
      await expect(tid('supply-locked')).toBeVisible();
      await expect(tid('supply-locked-reason')).toContainText('Quán Rượu Ven Cầu');
      const nextStage = api.view.derived.nextStageId;
      await expect(tid('supply-locked-go')).toHaveAttribute('href', new RegExp(`#/campaign/(z1s1|${nextStage})$`));
      await expect(tid('supply-collect')).toHaveCount(0);
      if (stage) await expect(tid('supply-depot')).toHaveAttribute('data-locked', 'true');
    });

    // 2. Quà mở cửa + nhận
    await api.advanceCampaign('z1s4');
    await goHub(page);
    await expect(tid('hub-shortcut-supply-badge')).toBeVisible();
    await openSupplyFromHub(page);
    const s = api.view.derived.supply;
    expect(s.unlocked).toBe(true);
    await test.step('quà mở cửa: kho đầy sẵn rồi nhận', async () => {
      await expect(tid('supply-stored')).toHaveAttribute('data-amount', String(s.capAmount));
      await expect(tid('supply-first-fill')).toBeVisible();
      if (stage) {
        await expect(tid('supply-depot')).toHaveAttribute('data-full', 'true');
        await expect(tid('supply-depot')).toHaveAttribute('data-fill-level', '5');
      }
      const m0 = api.view.profile.resources.materials;
      await tid('supply-collect').click();
      await expect(tid('supply-collect-status')).toContainText(String(s.capAmount));
      await api.until(() => api.view.profile.resources.materials === m0 + s.capAmount, 'Đồng Vàng +kho');
      await expect(tid('supply-collect')).toHaveAttribute('aria-disabled', 'true');
      await expect(tid('supply-stored')).toHaveAttribute('data-amount', '0');
    });

    // 3. Thời gian trôi
    await test.step('một giờ trôi: tích luỹ theo tốc độ rồi nhận', async () => {
      await api.advanceClock(3_600_000);
      await expect(tid('supply-stored')).toHaveAttribute('data-amount', String(s.ratePerHour), { timeout: 10_000 });
      await expect(tid('supply-full-at')).toContainText('07:00');
      const m1 = api.view.profile.resources.materials;
      await tid('supply-collect').click();
      await api.until(() => api.view.profile.resources.materials === m1 + s.ratePerHour, 'nhận phần tích luỹ');
    });

    // 8. Tải lại: trạng thái do server giữ
    await test.step('tải lại trang vẫn đúng số trong kho', async () => {
      await page.reload();
      await expect(screen(page, 'supply')).toBeVisible();
      await api.sync();
      await expect(tid('supply-stored')).toHaveAttribute('data-amount', String(api.view.derived.supply.storedAmount));
    });

    // 4. Rương
    await test.step('rương hằng ngày: mở một lần, 409 khi mở lại, qua 05:00 có rương mới', async () => {
      await expect(tid('supply-daily')).toHaveAttribute('data-state', 'available');
      await expect(tid('supply-daily-contents')).toContainText('45');
      await expect(tid('supply-daily-contents')).toContainText('1');
      const t0 = api.view.profile.resources.tokens;
      await tid('supply-daily-claim').click();
      await expect(tid('supply-daily-status')).toContainText('Đã nhận');
      await api.until(() => api.view.profile.resources.tokens === t0 + 1, 'Hải Lệnh +1');
      await expect(tid('supply-daily')).toHaveAttribute('data-state', 'claimed');
      await expect(tid('supply-daily-next')).toBeVisible();
      const again = await api.claimSupplyDaily();
      expect(again.status).toBe(409);
      expect(again.data?.code).toBe('supplyDailyClaimed');
      const sup = api.view.derived.supply;
      await api.advanceClock(Date.parse(sup.nextDailyAt!) - Date.parse(api.view.serverNow) + 1000);
      await expect(tid('supply-daily')).toHaveAttribute('data-state', 'available');
    });

    // 5. Đầy
    await test.step('kho đầy: chip cảnh báo, huy hiệu ở sảnh', async () => {
      await api.advanceClock(9 * 3_600_000);
      await expect(tid('supply-full-chip')).toBeVisible();
      if (stage) await expect(tid('supply-depot')).toHaveAttribute('data-full', 'true');
      await goHub(page);
      await expect(tid('hub-shortcut-supply-badge')).toBeVisible();
    });

    // 6. Bố cục (chỉ mobile-360)
    if (mobile) {
      await test.step('bố cục 360: không cuộn ngang, vùng chạm ≥ 44', async () => {
        await expectTapTarget(tid('hub-shortcut-supply'));
        await openSupplyFromHub(page);
        await expectNoHorizontalScroll(page);
        await expectTapTarget(tid('supply-collect'));
        await expectTapTarget(tid('supply-daily-claim'));
      });
    }

    // 7. Giảm chuyển động (chỉ desktop / cảnh)
    if (stage) {
      await test.step('giảm chuyển động: không chữ nổi, không data-anim', async () => {
        await api.patchSettings({ reducedMotion: 'on' });
        await openSupplyFromHub(page);
        await tid('supply-collect').click();
        await expect(tid('supply-collect-status')).toContainText('Đã chuyển');
        await expect(tid('supply-collect-float')).toHaveCount(0);
        await expect(tid('supply-depot')).not.toHaveAttribute('data-anim', /.+/);
      });
    }
  } finally {
    await api.dispose();
  }
});

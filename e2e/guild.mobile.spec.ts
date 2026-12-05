/**
 * Bang Hội — đường rút gọn ở mobile-360 (docs/DAC-TA-BANG-HOI.md 7.5.2): màn đáp ứng, không cuộn ngang ở mọi tab, vùng chạm ≥ 44.
 * A chuẩn bị bằng API (lập bang); B đi qua giao diện: lối tắt ở sảnh → tìm → bảng chi tiết → gia nhập → góp → nhận → boss → rời.
 */
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, expectTapTarget } from './support/app';
import { openGuildTab, seedGuildReady, uniqueGuildName } from './support/guild';
import { signInAt } from './support/ui-states';
import { GUILD_TABS } from '../src/contracts/guild';

test('Bang Hội (360): sảnh → thư mục → gia nhập → các tab không cuộn ngang → góp → nhiệm vụ → boss → rời bang có hạn chờ', async ({ page }) => {
  test.setTimeout(900_000);
  const a = await seedGuildReady();
  const b = await seedGuildReady();
  const [aApi, bApi] = [a.api, b.api];
  const tid = (id: string) => page.getByTestId(id);
  try {
    const name = uniqueGuildName();
    await aApi.createGuild({ name, emblemId: 'hai_au', motto: 'Cùng ra khơi' });
    const guildId = aApi.guildView.personal.guildId as string;
    const cfg = aApi.catalog.guild;

    await signInAt(page, b.creds, '#/');
    await expectTapTarget(tid('hub-shortcut-guild'));
    await tid('hub-shortcut-guild').click();
    await expect(tid('screen-guild')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await tid('guild-search-input').fill(name);
    await tid('guild-search-submit').click();
    await tid(`guild-dir-row-${guildId}`).click();
    await expect(tid('guild-dir-sheet')).toBeVisible();
    await expectTapTarget(tid('guild-join'));
    await tid('guild-join').click();
    await expect(tid('guild-hall')).toBeVisible({ timeout: 20_000 });
    await expect(tid('guild-member-count')).toContainText(`2/${cfg.levels[0]?.capacity ?? 15}`);

    // Dải tab cuộn ngang TRONG khối; trang không cuộn ngang ở mỗi tab.
    for (const tab of GUILD_TABS) {
      await openGuildTab(page, tab);
      await expectNoHorizontalScroll(page);
    }

    await openGuildTab(page, 'hall');
    await tid('guild-donate-small').click();
    await expectTapTarget(tid('guild-donate-submit'));
    await tid('guild-donate-submit').click();
    await expect(tid('guild-donate-done')).toBeVisible();

    await openGuildTab(page, 'quests');
    await expect(tid('guild-quest-q_donate')).toHaveAttribute('data-state', 'claimable');
    await tid('guild-quest-claim-q_donate').click();
    await expect(tid('guild-quest-q_donate')).toHaveAttribute('data-state', 'claimed');

    await openGuildTab(page, 'boss');
    await expectTapTarget(tid('guild-boss-raid'));
    await tid('guild-boss-raid').click();
    await expect(tid('guild-raid-result')).toBeVisible({ timeout: 60_000 });
    expect(Number(await tid('guild-raid-result').getAttribute('data-damage'))).toBeGreaterThan(0);

    await openGuildTab(page, 'members');
    await expectNoHorizontalScroll(page);
    await tid('guild-leave').click();
    await tid('guild-confirm-ok').click();
    await expect(tid('guild-dir-list')).toBeAttached({ timeout: 10_000 });
    // Hạn chờ nằm trong bảng chi tiết của một bang (chạm một hàng) — "24 giờ" hoặc "23 giờ 59 phút" tuỳ độ trễ vài giây.
    await expect(page.locator('[data-testid^="guild-dir-row-"]').first()).toBeVisible();
    await page.locator('[data-testid^="guild-dir-row-"]').first().click();
    // Định dạng thời gian của UI: 24 giờ hiện là "1 ngày 0 giờ" (đặc tả viết "24"); vài giây trễ thì "23 giờ 59 phút".
    await expect(tid('guild-cooldown')).toContainText(/1 ngày|23 giờ/);
    await expect(tid('guild-join')).toHaveAttribute('aria-disabled', 'true');
    await expectNoHorizontalScroll(page);
  } finally {
    await Promise.all([aApi, bApi].map((s) => s.dispose()));
  }
});

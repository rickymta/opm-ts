/**
 * Bang Hội — làm mới hằng ngày với đồng hồ thử (docs/DAC-TA-BANG-HOI.md 7.5.3, phụ lục 0.B), project desktop.
 * A lập bang, B gia nhập (API); cả hai đánh đủ lượt boss và B góp quỹ; UI của B báo hết lượt / đã góp; tua đồng hồ của
 * CẢ HAI tài khoản cùng một lượng qua mốc làm mới hằng ngày thì UI của B có lại lượt và mức góp.
 */
import { expect, test } from '@playwright/test';
import { advanceAllClocks, msUntilNextDailyReset, openGuildTab, seedGuildReady, uniqueGuildName } from './support/guild';
import { signInAt } from './support/ui-states';

test('Bang Hội: hết lượt boss + đã góp → qua mốc làm mới hằng ngày (tua đồng hồ cả hai) → lượt và mức góp trở lại', async ({ page }) => {
  test.setTimeout(900_000);
  const a = await seedGuildReady();
  const b = await seedGuildReady();
  const [aApi, bApi] = [a.api, b.api];
  const tid = (id: string) => page.getByTestId(id);
  try {
    const cfg = aApi.catalog.guild;
    await aApi.createGuild({ name: uniqueGuildName(), emblemId: 'hai_au', motto: 'Làm mới' });
    const guildId = aApi.guildView.personal.guildId as string;
    expect((await bApi.joinGuild(guildId)).status).toBe(202);

    // Cả hai đánh đủ lượt trong ngày; B góp nhỏ.
    for (const session of [aApi, bApi]) {
      for (let i = 0; i < cfg.raidsPerDay; i++) {
        const { requestId, res } = await session.raid();
        expect(res.status, `lượt ${i + 1}: ${JSON.stringify(res.data)}`).toBe(202);
        await session.untilGuild((v) => v.personal.lastRaid?.requestId === requestId, `kết quả lượt ${i + 1}`, 60_000);
      }
      expect(session.guildView.personal.today.raidsUsed).toBe(cfg.raidsPerDay);
    }
    expect((await bApi.donate('small')).status).toBe(202);
    await bApi.untilGuild((v) => v.personal.today.donationTier === 'small', 'B đã góp');

    // UI của B: boss hết lượt, đã góp.
    await signInAt(page, b.creds, '#/guild', 'guild');
    await openGuildTab(page, 'boss');
    await expect(tid('guild-boss-raid')).toHaveAttribute('aria-disabled', 'true');
    await expect(tid('guild-boss-raid-reason')).toContainText('Hết lượt hôm nay');
    await openGuildTab(page, 'hall');
    await expect(tid('guild-donate-done')).toBeVisible();

    // Tua CẢ HAI tài khoản cùng ms (tính từ view của A) rồi đồng bộ.
    const ms = msUntilNextDailyReset(aApi);
    expect(ms).toBeGreaterThan(0);
    await advanceAllClocks([aApi, bApi], ms);
    expect(aApi.guildView.gameDay, 'gameDay của A và B bằng nhau').toBe(bApi.guildView.gameDay);
    expect(aApi.guildView.personal.today.raidsUsed).toBe(0);

    // UI của B (cùng tài khoản nên đã nhận view mới qua hub): có lại lượt boss và mức góp.
    await expect(tid('guild-donate-small')).toBeVisible({ timeout: 15_000 });
    await expect(tid('guild-donate-done')).toHaveCount(0);
    await expect(tid('guild-donate-small')).not.toHaveAttribute('aria-disabled', 'true');
    await openGuildTab(page, 'boss');
    await expect(tid('guild-boss-raids-left')).toContainText(`${cfg.raidsPerDay}/${cfg.raidsPerDay}`);
    await expect(tid('guild-boss-raid')).not.toHaveAttribute('aria-disabled', 'true');
  } finally {
    await Promise.all([aApi, bApi].map((s) => s.dispose()));
  }
});

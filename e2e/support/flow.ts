import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { commandPanel, screen } from './app';

/** Tập `data-def-id` của các đơn vị còn sống theo từng phe, đọc từ DOM của màn trận. */
export async function aliveUnits(page: Page): Promise<{ ally: string[]; enemy: string[] }> {
  return page.evaluate(() => {
    const read = (side: string): string[] =>
      Array.from(document.querySelectorAll(`[data-testid^="unit-"][data-alive="true"][data-side="${side}"]`))
        .map((el) => el.getAttribute('data-def-id') ?? '')
        .sort();
    return { ally: read('ally'), enemy: read('enemy') };
  });
}

export interface BattleSnapshot {
  round: string;
  wave: string;
  units: { ally: string[]; enemy: string[] };
}

export async function battleSnapshot(page: Page): Promise<BattleSnapshot> {
  await expect(screen(page, 'battle')).toBeVisible();
  await expect(commandPanel(page)).toBeVisible();
  return {
    round: (await page.getByTestId('battle-round').innerText()).trim(),
    wave: (await page.getByTestId('battle-wave').innerText()).trim(),
    units: await aliveUnits(page),
  };
}

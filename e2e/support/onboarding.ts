/**
 * Trợ giúp riêng cho E2E luồng tân thủ theo phe (không sửa `app.ts`/`api.ts`).
 */
import { expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import type { FactionId, OnboardingStep } from '../../src/contracts/profile';
import { apiFor, deploy, dismissCoach, mentorOf, screen } from './app';
import type { MentorId } from './app';

export interface ServerOnboarding {
  faction: FactionId | null;
  onboarding: OnboardingStep;
  tutorial: string;
  cleared: number;
}

/** Hồ sơ đang lưu trên server (đồng bộ lại rồi đọc). */
export async function serverOnboarding(page: Page): Promise<ServerOnboarding> {
  const api = await apiFor(page);
  try {
    await api.sync();
    const { profile, derived } = api.view;
    return {
      faction: profile.faction,
      onboarding: profile.onboarding,
      tutorial: profile.tutorial,
      cleared: derived.campaignProgress.cleared,
    };
  } finally {
    await api.dispose();
  }
}

/** Chờ server lưu đúng phe/mốc mở đầu. */
export async function expectServer(
  page: Page,
  expected: { faction: FactionId | null; onboarding: OnboardingStep },
): Promise<void> {
  await expect
    .poll(async () => {
      const s = await serverOnboarding(page);
      return { faction: s.faction, onboarding: s.onboarding };
    })
    .toEqual(expected);
}

/** Lật tới trang cuối của hội thoại (tới khi nút cuối có testid `lastTestId` hoặc thấy `intro-page` n/n). */
export async function flipToLastPage(page: Page, lastTestId: string): Promise<void> {
  if (lastTestId === 'intro-next') {
    const intro = screen(page, 'intro');
    const step = await intro.getAttribute('data-step');
    // ở bước common nút cuối cũng là intro-next: nhận ra bằng "Trang n/n".
    const pageLabel = page.getByTestId('intro-page');
    await expect(async () => {
      const text = ((await pageLabel.textContent()) ?? '').match(/(\d+)\s*\/\s*(\d+)/);
      if (!text) throw new Error('chưa có nhãn trang');
      if (text[1] !== text[2]) {
        await page.getByTestId('intro-next').click({ timeout: 1_000 });
        throw new Error('chưa tới trang cuối');
      }
    }).toPass({ timeout: 30_000 });
    expect(await intro.getAttribute('data-step')).toBe(step);
    return;
  }
  const last = page.getByTestId(lastTestId);
  await expect(async () => {
    if (!(await last.isVisible())) await page.getByTestId('intro-next').click({ timeout: 1_000 });
    await expect(last).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/** Từ màn Bố trí đã có đội: xuất kích; đọc lớp hướng dẫn (nếu có) rồi đánh auto tới kết quả. */
export async function enterBattleAndCheckCoach(page: Page, faction: FactionId): Promise<boolean> {
  await deploy(page);
  const coach = page.getByTestId('coach');
  const seen = await coach.waitFor({ state: 'visible', timeout: 5_000 }).then(
    () => true,
    () => false,
  );
  if (seen) await expect(coach).toHaveAttribute('data-mentor', mentorOf(faction));
  await dismissCoach(page);
  return seen;
}

/** Chặn lần gọi ĐẦU của `POST /api/onboarding/faction` (lỗi 500 hoặc mất mạng), các lần sau đi tiếp. */
export async function failFactionOnce(page: Page, mode: 'http500' | 'abort'): Promise<{ calls: () => number }> {
  let calls = 0;
  await page.route('**/api/onboarding/faction', async (route: Route) => {
    calls += 1;
    if (calls > 1) {
      await route.continue();
    } else if (mode === 'abort') {
      await route.abort();
    } else {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'internal' }) });
    }
  });
  return { calls: () => calls };
}

export type { MentorId };

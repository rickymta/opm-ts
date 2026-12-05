/**
 * Luồng tân thủ THEO PHE với server thật: Coby → chọn phe (xem trước/xác nhận) → người hướng dẫn
 * của phe → trận đầu. Chỉ khẳng định theo `data-testid`, thuộc tính và số liệu.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { FactionId } from '../src/contracts/profile';
import { ApiSession } from './support/api';
import {
  apiFor,
  autoPlayToResult,
  chooseFactionViaUi,
  expectNoHorizontalScroll,
  expectSpeaker,
  expectTapTarget,
  gotoHash,
  introStep,
  loginViaUi,
  mentorOf,
  newCredentials,
  passCommonTalk,
  passMentorTalk,
  playManualTurn,
  registerViaUi,
  screen,
} from './support/app';
import { expectVisibleFocus } from './support/journey';
import { enterBattleAndCheckCoach, expectServer, failFactionOnce, flipToLastPage, serverOnboarding } from './support/onboarding';

const FACTIONS: readonly FactionId[] = ['marine', 'pirate'];
const intro = (page: Page) => screen(page, 'intro');

/** Đăng ký rồi tới bước chọn phe. */
async function toFactionStep(page: Page) {
  const creds = await registerViaUi(page);
  await passCommonTalk(page);
  await expect(intro(page)).toHaveAttribute('data-step', 'faction');
  return creds;
}

for (const faction of FACTIONS) {
  test(`${faction}: đi trọn mở đầu theo phe rồi đánh trận đầu`, async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    await registerViaUi(page);
    await expect(intro(page)).toHaveAttribute('data-step', 'common');
    await expectSpeaker(page, 'mentor_common');
    await expect(page.getByTestId('intro-speaker')).toContainText('Coby');

    // Lật trang: lùi được một trang.
    const pageLabel = page.getByTestId('intro-page');
    await expect(pageLabel).toContainText(/\b1\s*\/\s*\d+/);
    await expect(page.getByTestId('intro-prev')).toHaveCount(0);
    await page.getByTestId('intro-next').click();
    await expect(pageLabel).toContainText(/\b2\s*\/\s*\d+/);
    await page.getByTestId('intro-prev').click();
    await expect(pageLabel).toContainText(/\b1\s*\/\s*\d+/);
    await passCommonTalk(page);
    await expectSpeaker(page, 'mentor_common');

    // Xem trước: chưa lưu, người nói vẫn là Coby.
    await page.getByTestId(`faction-card-${faction}`).click();
    await expect(page.getByTestId('faction-preview')).toHaveAttribute('data-faction', faction);
    await expect(page.getByTestId(`faction-card-${faction}`)).toHaveAttribute('aria-pressed', 'true');
    await expectSpeaker(page, 'mentor_common');
    expect(await introStep(page)).toBe('faction');
    expect(await serverOnboarding(page)).toMatchObject({ faction: null, onboarding: 'faction' });

    await page.getByTestId('faction-confirm').click();
    await expect(intro(page)).toHaveAttribute('data-step', 'mentor', { timeout: 15_000 });
    await expectSpeaker(page, mentorOf(faction));
    await expectServer(page, { faction, onboarding: 'mentor' });

    await passMentorTalk(page);
    await expect(screen(page, 'formation')).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);
    await expectServer(page, { faction, onboarding: 'done' });

    const coachSeen = await enterBattleAndCheckCoach(page, faction);
    if (!coachSeen) {
      testInfo.annotations.push({ type: 'coach', description: 'Không có lớp coach ở trận đầu: bỏ qua khẳng định data-mentor của coach' });
    }
    await playManualTurn(page);
    await autoPlayToResult(page);
    await expect(page.getByTestId('result-outcome')).toBeVisible();
  });
}

test('xem trước rồi huỷ / Escape / đổi thẻ vẫn là Coby và không gửi gì lên server', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/onboarding/faction')) posts.push(req.url());
  });
  await toFactionStep(page);
  const preview = page.getByTestId('faction-preview');

  await page.getByTestId('faction-card-pirate').click();
  await expect(preview).toHaveAttribute('data-faction', 'pirate');
  await expectSpeaker(page, 'mentor_common');
  await page.getByTestId('faction-cancel').click();
  await expect(preview).toHaveCount(0);
  await expectSpeaker(page, 'mentor_common');
  await expect(intro(page)).toHaveAttribute('data-step', 'faction');

  await page.getByTestId('faction-card-marine').click();
  await expect(preview).toHaveAttribute('data-faction', 'marine');
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expectSpeaker(page, 'mentor_common');

  await page.getByTestId('faction-card-pirate').click();
  await expect(preview).toHaveAttribute('data-faction', 'pirate');
  await page.getByTestId('faction-card-marine').click();
  await expect(preview).toHaveAttribute('data-faction', 'marine');
  await expect(page.getByTestId('faction-card-pirate')).toHaveAttribute('aria-pressed', 'false');
  await expectSpeaker(page, 'mentor_common');
  await expect(intro(page)).toHaveAttribute('data-step', 'faction');

  expect(posts).toEqual([]);
  expect(await serverOnboarding(page)).toMatchObject({ faction: null, onboarding: 'faction' });
});

for (const mode of ['http500', 'abort'] as const) {
  test(`lưu phe lỗi (${mode}) → ở lại bước chọn phe → thử lại thành công`, async ({ page }) => {
    await toFactionStep(page);
    const guard = await failFactionOnce(page, mode);

    await page.getByTestId('faction-card-pirate').click();
    await expect(page.getByTestId('faction-preview')).toHaveAttribute('data-faction', 'pirate');
    await page.getByTestId('faction-confirm').click();

    await expect(page.getByTestId('faction-error')).toBeVisible();
    await expect(page.getByTestId('faction-error')).toHaveText(/\S/);
    await expect(page.getByTestId('faction-retry')).toBeVisible();
    await expect(page.getByTestId('faction-confirm')).toHaveCount(0);
    await expect(page.getByTestId('faction-cancel')).toBeVisible();
    await expect(intro(page)).toHaveAttribute('data-step', 'faction');
    await expectSpeaker(page, 'mentor_common');
    await expect(page.getByTestId('faction-preview')).toHaveAttribute('data-faction', 'pirate');
    await expect(page.getByTestId('toast')).toHaveCount(0);
    expect(guard.calls()).toBe(1);
    expect(await serverOnboarding(page)).toMatchObject({ faction: null, onboarding: 'faction' });

    await page.getByTestId('faction-retry').click();
    await expect(intro(page)).toHaveAttribute('data-step', 'mentor', { timeout: 15_000 });
    await expectSpeaker(page, 'mentor_pirate');
    await expectServer(page, { faction: 'pirate', onboarding: 'mentor' });
    expect(guard.calls()).toBe(2);
  });
}

test.describe('tải lại đúng nhánh, đúng bước', () => {
  test('(a) bước common', async ({ page }) => {
    await registerViaUi(page);
    await page.getByTestId('intro-next').click();
    await page.reload();
    await expect(intro(page)).toHaveAttribute('data-step', 'common');
    await expectSpeaker(page, 'mentor_common');
  });

  test('(b) bước faction, kể cả khi đang xem trước', async ({ page }) => {
    await toFactionStep(page);
    await page.reload();
    await expect(intro(page)).toHaveAttribute('data-step', 'faction');
    await expectSpeaker(page, 'mentor_common');
    await page.getByTestId('faction-card-marine').click();
    await expect(page.getByTestId('faction-preview')).toBeVisible();
    await page.reload();
    await expect(intro(page)).toHaveAttribute('data-step', 'faction');
    await expect(page.getByTestId('faction-card-marine')).toBeVisible();
    await expect(page.getByTestId('faction-preview')).toHaveCount(0);
    await expectSpeaker(page, 'mentor_common');
    expect(await serverOnboarding(page)).toMatchObject({ faction: null, onboarding: 'faction' });
  });

  test('(c) bước mentor sau khi chọn pirate', async ({ page }) => {
    await toFactionStep(page);
    await chooseFactionViaUi(page, 'pirate');
    await page.reload();
    await expect(intro(page)).toHaveAttribute('data-step', 'mentor');
    await expectSpeaker(page, 'mentor_pirate');
  });

  test('(d)(e) sau mentor-continue tải lại vẫn ở bố trí; thắng z1s1 → tàu có người nói của phe', async ({ page }) => {
    test.setTimeout(240_000);
    await toFactionStep(page);
    await chooseFactionViaUi(page, 'pirate');
    await passMentorTalk(page);
    await expect(screen(page, 'formation')).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);

    // Vào `#/` không quay lại lời mở đầu: hồ sơ mới chưa đánh trận được đưa tới bố trí z1s1.
    await gotoHash(page, '#/');
    await expect(screen(page, 'formation')).toBeVisible();
    await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);
    await expect(intro(page)).toHaveCount(0);

    await enterBattleAndCheckCoach(page, 'pirate');
    await autoPlayToResult(page);
    await page.getByTestId('result-home').click();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('hub-tutorial-speaker')).toHaveAttribute('data-mentor', 'mentor_pirate');
    await page.reload();
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('hub-tutorial-speaker')).toHaveAttribute('data-mentor', 'mentor_pirate');
  });
});

test.describe('đăng xuất rồi đăng nhập lại', () => {
  const logout = async (page: Page): Promise<void> => {
    await page.evaluate(() => window.localStorage.removeItem('tch.auth'));
    await page.reload();
    await expect(screen(page, 'login')).toBeVisible();
  };

  test('đã chọn marine (đang ở mentor) → quay lại đúng mentor_marine', async ({ page }) => {
    const creds = await toFactionStep(page);
    await chooseFactionViaUi(page, 'marine');
    await logout(page);
    await loginViaUi(page, creds);
    await expect(intro(page)).toHaveAttribute('data-step', 'mentor');
    await expectSpeaker(page, 'mentor_marine');
  });

  test('chưa chọn phe (đang ở faction) → quay lại bước faction, mentor_common', async ({ page }) => {
    const creds = await toFactionStep(page);
    await page.getByTestId('faction-card-pirate').click();
    await expect(page.getByTestId('faction-preview')).toBeVisible();
    await logout(page);
    await loginViaUi(page, creds);
    await expect(intro(page)).toHaveAttribute('data-step', 'faction');
    await expectSpeaker(page, 'mentor_common');
    await expect(page.getByTestId('faction-preview')).toHaveCount(0);
  });
});

test('không đổi được phe đã lưu (409), gửi lại đúng phe vẫn 202', async ({ page }) => {
  await toFactionStep(page);
  await chooseFactionViaUi(page, 'marine');
  const api = await apiFor(page);
  try {
    const other = await api.chooseFaction('pirate');
    expect(other.status).toBe(409);
    expect(other.data?.code).toBe('factionAlreadyChosen');
    const same = await api.chooseFaction('marine');
    expect(same.status).toBe(202);
    await api.sync();
    expect(api.view.profile.faction).toBe('marine');
  } finally {
    await api.dispose();
  }
  await page.reload();
  await expect(intro(page)).toHaveAttribute('data-step', 'mentor');
  await expectSpeaker(page, 'mentor_marine');
});

test('hồ sơ có tiến độ nhưng chưa chọn phe: nhắc ở tàu, chọn phe không mất tiến độ', async ({ page }) => {
  test.setTimeout(240_000);
  const creds = newCredentials('onb');
  const api = await ApiSession.register(creds.username, creds.password);
  let before: { materials: number; tokens: number };
  try {
    await api.skipTutorial({ faction: null });
    await api.playAuto('stage', 'z1s1');
    await api.sync();
    expect(api.view.profile.faction).toBeNull();
    expect(api.view.profile.onboarding).toBe('faction');
    expect(api.view.derived.campaignProgress.cleared).toBe(1);
    before = { ...api.view.profile.resources };
  } finally {
    await api.dispose();
  }

  await loginViaUi(page, creds);
  await expect(screen(page, 'hub')).toBeVisible();
  await expect(page.getByTestId('hub-choose-faction')).toBeVisible();
  for (const [hash, name] of [['#/campaign', 'campaign'], ['#/roster', 'roster']] as const) {
    await gotoHash(page, hash);
    await expect(screen(page, name)).toBeVisible();
  }
  await gotoHash(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();

  await page.getByTestId('hub-choose-faction').getByRole('link').click();
  await expect(intro(page)).toHaveAttribute('data-step', 'faction');
  await expectSpeaker(page, 'mentor_common');
  await chooseFactionViaUi(page, 'pirate');
  await expectSpeaker(page, 'mentor_pirate');
  await passMentorTalk(page);
  await expect(screen(page, 'hub')).toBeVisible();
  await expect(page.getByTestId('hub-choose-faction')).toHaveCount(0);

  const after = await serverOnboarding(page);
  expect(after).toMatchObject({ faction: 'pirate', onboarding: 'done', cleared: 1 });
  const check = await apiFor(page);
  try {
    await check.sync();
    expect(check.view.profile.resources).toMatchObject(before);
  } finally {
    await check.dispose();
  }
});

test('chọn phe ở 360px: không cuộn ngang, vùng chạm ≥ 44px, hai thẻ xếp dọc', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-360', 'chỉ chạy ở mobile-360');
  const tid = (id: string) => page.getByTestId(id);
  await registerViaUi(page);

  // common
  await expect(intro(page)).toHaveAttribute('data-step', 'common');
  await expectNoHorizontalScroll(page);
  await expectTapTarget(tid('intro-next'));
  await passCommonTalk(page);

  // faction: chưa xem trước
  await expectNoHorizontalScroll(page);
  const marine = tid('faction-card-marine');
  const pirate = tid('faction-card-pirate');
  await expectTapTarget(marine);
  await expectTapTarget(pirate);
  const mb = await marine.boundingBox();
  const pb = await pirate.boundingBox();
  const viewportWidth = page.viewportSize()?.width ?? 360;
  expect(mb && pb).toBeTruthy();
  if (mb && pb) {
    expect(pb.y, 'thẻ hải tặc nằm dưới thẻ hải quân').toBeGreaterThan(mb.y);
    for (const box of [mb, pb]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 0.5);
    }
  }

  // đang xem trước
  await pirate.click();
  await expect(tid('faction-preview')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectTapTarget(tid('faction-confirm'));
  await expectTapTarget(tid('faction-cancel'));

  // đang lỗi
  await failFactionOnce(page, 'http500');
  await tid('faction-confirm').click();
  await expect(tid('faction-error')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectTapTarget(tid('faction-retry'));
  await expectTapTarget(tid('faction-cancel'));
  await tid('faction-retry').click();

  // mentor
  await expect(intro(page)).toHaveAttribute('data-step', 'mentor', { timeout: 15_000 });
  await expectNoHorizontalScroll(page);
  if (await tid('intro-next').isVisible()) await expectTapTarget(tid('intro-next'));
  await flipToLastPage(page, 'mentor-continue');
  await expectNoHorizontalScroll(page);
  await expectTapTarget(tid('mentor-continue'));
});

test('bàn phím: Tab/Enter đi hết common → faction → mentor, focus nhìn thấy', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'chỉ chạy ở desktop');
  await registerViaUi(page);

  const focusedId = (): Promise<string | null> =>
    page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
  const tabTo = async (testId: string): Promise<void> => {
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Tab');
      if ((await focusedId()) === testId) {
        // Viền focus: outline trên phần tử, trên phần tử con (ô tile) hoặc box-shadow inset của `.st-cta` (cảnh sân khấu).
        await expectVisibleFocus(page);
        return;
      }
    }
    throw new Error(`Tab không tới được ${testId}`);
  };

  await tabTo('intro-next');
  await expect(async () => {
    if ((await introStep(page)) === 'common') await page.keyboard.press('Enter');
    await expect(intro(page)).toHaveAttribute('data-step', 'faction', { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });

  await tabTo('faction-card-pirate');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('faction-preview')).toHaveAttribute('data-faction', 'pirate');
  await tabTo('faction-confirm');
  await page.keyboard.press('Enter');
  await expect(intro(page)).toHaveAttribute('data-step', 'mentor', { timeout: 15_000 });
  await expectSpeaker(page, 'mentor_pirate');
});

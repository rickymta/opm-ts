import { expect, test } from '@playwright/test';
import { autoPlayToResult, deploy, passOnboarding, playManualTurn, registerViaUi, screen } from './support/app';

// Khói: hạ tầng E2E (API thật + client build) chạy được từ đăng ký tới hết một trận.
test('đăng ký → mở đầu → bố trí → trận (một lượt tay, rồi auto) → kết quả', async ({ page }) => {
  await registerViaUi(page);
  await passOnboarding(page);
  await deploy(page);
  await playManualTurn(page);
  await autoPlayToResult(page);
  await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', /victory|defeat|draw/);
  await expect(screen(page, 'result')).toBeVisible();
});

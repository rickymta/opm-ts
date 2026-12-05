import type { ReactElement } from 'react';
import { ConfirmDialog, t } from '../_shared/platform';
import type { SettingsController } from './useSettingsController';

/** Ba hộp xác nhận của màn Cài đặt (bỏ qua hướng dẫn, đặt lại hồ sơ bước 1 và bước 2). Dùng chung màn cũ và cảnh. */
export function SettingsDialogs({ c }: { c: SettingsController }): ReactElement {
  return (
    <>
      <ConfirmDialog
        open={c.skipOpen}
        title={t('settings.tutorial.confirmTitle')}
        message={t('settings.tutorial.confirmMessage')}
        confirmLabel={t('settings.tutorial.confirmLabel')}
        busy={c.skipBusy}
        onConfirm={() => void c.skipTutorial()}
        onCancel={() => c.setSkipOpen(false)}
      />
      <ConfirmDialog
        open={c.step === 1}
        tone="danger"
        title={t('settings.reset.step1.title')}
        message={t('settings.reset.step1.message')}
        confirmLabel={t('settings.reset.step1.confirm')}
        cancelLabel={t('common.cancel')}
        confirmTestId="reset-confirm-1"
        onConfirm={() => void c.dispatchReset('confirm')}
        onCancel={() => void c.dispatchReset('cancel')}
      />
      <ConfirmDialog
        open={c.step === 2}
        tone="danger"
        title={t('settings.reset.step2.title')}
        message={t('settings.reset.step2.message')}
        confirmLabel={t('settings.reset.step2.confirm')}
        cancelLabel={t('common.cancel')}
        busy={c.resetBusy}
        confirmTestId="reset-confirm-2"
        onConfirm={() => void c.dispatchReset('confirm')}
        onCancel={() => void c.dispatchReset('cancel')}
      />
    </>
  );
}

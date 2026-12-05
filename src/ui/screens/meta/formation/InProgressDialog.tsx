import type { ReactElement } from 'react';
import { Button, Dialog, InlineError, navigate, t } from '../_shared/platform';
import type { FormationController } from './useFormationController';

/** Hộp thoại "đang có trận dở" — dùng chung cho màn cũ và cảnh sân khấu. */
export function InProgressDialog({ c }: { c: FormationController }): ReactElement {
  return (
    <Dialog
      open={c.dialogOpen}
      onClose={() => c.setDialogOpen(false)}
      title={t('formation.inProgress.title')}
      actions={
        <>
          <Button
            variant="primary"
            onClick={() => {
              c.setDialogOpen(false);
              navigate({ name: 'battle' });
            }}
          >
            {t('formation.inProgress.continue')}
          </Button>
          <Button variant="danger" busy={c.forfeiting} onClick={() => void c.forfeit()}>
            {t('formation.inProgress.forfeit')}
          </Button>
          <Button variant="ghost" onClick={() => c.setDialogOpen(false)}>
            {t('common.cancel')}
          </Button>
        </>
      }
    >
      <p>{t('formation.inProgress.body')}</p>
      {c.dialogError ? <InlineError message={c.dialogError} /> : null}
    </Dialog>
  );
}

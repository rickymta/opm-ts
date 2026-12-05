import type { ReactElement, ReactNode } from 'react';
import { t } from '../../i18n';
import { Button } from './Button';
import { Dialog } from './Dialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  confirmTestId?: string;
  testId?: string;
}

export function ConfirmDialog({
  open, title, message, confirmLabel, cancelLabel, tone = 'default', busy = false,
  onConfirm, onCancel, confirmTestId = 'dialog-confirm', testId,
}: ConfirmDialogProps): ReactElement | null {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      tone={tone}
      testId={testId}
      actions={
        <>
          <Button variant="secondary" data-testid="dialog-cancel" data-autofocus onClick={onCancel} disabled={busy}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} data-testid={confirmTestId} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="dlg__message">{message}</p>
    </Dialog>
  );
}

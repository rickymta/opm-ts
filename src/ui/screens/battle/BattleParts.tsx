/** Phần dùng chung của màn trận cũ và cảnh sân khấu: màn chờ đồng bộ + các hộp thoại. */
import type { ReactElement } from 'react';
import { t } from '../../../i18n';
import { Button, ConfirmDialog, Dialog, LinkButton, Spinner } from '../../components';
import type { BattleController, ReadyController, WaitingController } from './useBattleController';

/** Đang đồng bộ trận: vòng xoay + (khi chậm) nút thử lại / về cảng. */
export function BattleSyncWait({ c, className }: { c: WaitingController; className: string }): ReactElement {
  return (
    <div className={className} data-testid="screen-battle">
      <h1 className="visually-hidden">{c.title}</h1>
      <div className="bt__wait" role="status">
        <Spinner size={28} />
        <p>{t('battle.syncing')}</p>
        {c.syncSlow ? (
          <div className="bt__wait-actions">
            <p className="dim">{t('battle.syncSlow')}</p>
            <Button variant="primary" icon="retry" busy={c.syncPending} onClick={c.retrySync}>{t('common.retry')}</Button>
            <LinkButton to={{ name: 'hub' }} variant="ghost" icon="back">{t('common.backToHub')}</LinkButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Hộp thoại thông tin đơn vị (khi không có cột phải), nhật ký (khổ vừa), xác nhận bỏ cuộc. */
export function BattleDialogs({ c }: { c: ReadyController }): ReactElement {
  const { wide, inspected, inspectorBody } = c;
  return (
    <>
      {!wide && inspected && inspectorBody ? (
        <Dialog open title={t(inspected.nameKey)} onClose={c.closeInspector} testId="inspector-dialog">
          {inspectorBody}
        </Dialog>
      ) : null}

      {c.logDialogOpen ? (
        <Dialog open title={t('battle.log.title')} onClose={c.closePhoneLog} testId="log-dialog">
          {c.logPanel('dialog')}
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={c.forfeitOpen}
        title={t('battle.forfeit.title')}
        message={t('battle.forfeit.message')}
        confirmLabel={t('battle.forfeit.confirm')}
        cancelLabel={t('battle.forfeit.cancel')}
        tone="danger"
        busy={c.forfeiting}
        onConfirm={() => void c.confirmForfeit()}
        onCancel={c.closeForfeit}
      />
    </>
  );
}

export type { BattleController };

import type { HeroDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { t } from '../_shared/platform';
import type { ContentIndex } from '../_shared/platform';
import { stageCode } from '../_shared/text';
import { unlockSourceView } from './logic';

/** Nguồn mở nhân vật bằng chữ (dùng chung danh sách và màn chi tiết). */
export function unlockSourceText(content: ContentIndex, hero: Pick<HeroDef, 'unlock'>): string {
  const view = unlockSourceView(hero, content);
  switch (view.kind) {
    case 'stageReward':
      return t('roster.source.stageReward', {
        code: view.stage ? stageCode(content, view.stage) : t('roster.unlock.unknownStage'),
        name: view.stage ? t(view.stage.nameKey) : view.stageId,
      });
    case 'contract':
      return t('roster.source.contract', {
        name: view.contract ? t(view.contract.nameKey) : view.contractId,
        cost: view.cost === null ? t('roster.unlock.unknownCost') : formatNumber(view.cost),
      });
    case 'starter':
      return t('roster.source.starter');
  }
}

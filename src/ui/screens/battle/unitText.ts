/** Chuỗi mô tả đơn vị / ô lưới cho aria-label và inspector (thuần, chỉ dùng `t()`). */
import type { Slot, StatusInstance } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { SceneUnit } from '../../../state/types';

export function slotPosition(slot: Slot): string {
  return t('battle.pos', {
    row: t(slot < 3 ? 'battle.pos.front' : 'battle.pos.back'),
    col: (slot % 3) + 1,
  });
}

/** "Ăn Mòn 2 vòng" (Tê Liệt không có số vòng). */
export function statusFullText(s: StatusInstance): string {
  const name = t(`status.${s.id}.name`);
  return s.id === 'stun' ? name : `${name} ${t('battle.rounds', { n: s.remaining })}`;
}

export interface CellFlags {
  active?: boolean;
  targetable?: boolean;
  inArea?: boolean;
  danger?: boolean;
  tether?: boolean;
}

/** aria-label đầy đủ của một ô. */
export function cellLabel(unit: SceneUnit | null, slot: Slot, flags: CellFlags = {}): string {
  const extras: string[] = [];
  if (flags.targetable) extras.push(t('battle.cell.targetable'));
  if (flags.inArea) extras.push(t('battle.cell.inArea'));
  if (flags.danger) extras.push(t('battle.cell.danger'));
  if (!unit) return [t('battle.cell.empty', { pos: slotPosition(slot) }), ...extras].join(', ');
  const parts: string[] = [
    t(unit.nameKey),
    t('battle.levelFull', { level: unit.level }),
    slotPosition(slot),
    t('battle.hpText', { hp: unit.hp, max: unit.maxHp }),
  ];
  if (unit.shield > 0) parts.push(t('battle.shieldText', { n: unit.shield }));
  if (!unit.alive) {
    parts.push(t('battle.ko.aria'));
  } else {
    for (const s of unit.statuses) parts.push(statusFullText(s));
    if (unit.covered) parts.push(t('battle.covered.aria'));
  }
  if (unit.isBoss) parts.push(t('battle.boss'));
  if (unit.summoned) parts.push(t('battle.summoned'));
  if (flags.tether) parts.push(t('battle.tether'));
  if (flags.active) parts.push(t('battle.active'));
  return [...parts, ...extras].join(', ');
}

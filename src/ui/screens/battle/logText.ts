/** Văn bản log tiếng Việt cho từng `LogEntry` (thuần; chỉ phụ thuộc `t()`). */
import type { BattleRules, Side, SkillDef, Slot, StatusId } from '../../../contracts/battle';
import { NEGATIVE_STATUSES } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { ContentIndex, LogEntry, UnitDirectoryEntry } from '../../../state/types';

/** Phần tối thiểu của ContentIndex mà log cần (để test không phải dựng cả chỉ mục). */
export interface LogContent {
  skill(skillId: string): SkillDef | undefined;
  catalog: { rules: Pick<BattleRules, 'energyCap'> };
}

/** Tên đơn vị đang đứng ở ô (side, slot) tại thời điểm ghi log (nếu biết). */
export type SlotNameResolver = (side: Side, slot: Slot) => string | null;

export function unitName(directory: Record<string, UnitDirectoryEntry>, uid: string | null | undefined): string {
  if (!uid) return t('log.unknownUnit');
  const entry = directory[uid];
  return entry ? t(entry.nameKey) : uid;
}

function sideName(side: Side): string {
  return side === 'ally' ? t('log.side.ally') : t('log.side.enemy');
}

function statusName(id: StatusId): string {
  return t(`status.${id}.name`);
}

function skillName(content: LogContent, skillId: string): string {
  const def = content.skill(skillId);
  return def ? t(def.nameKey) : skillId;
}

export function describeLogEntry(
  entry: LogEntry,
  directory: Record<string, UnitDirectoryEntry>,
  content: LogContent | ContentIndex,
  resolveSlot?: SlotNameResolver,
): string | null {
  const ev = entry.event;
  const name = (uid: string | null | undefined): string => unitName(directory, uid);

  switch (ev.type) {
    case 'resync':
      return t('log.resync');
    case 'battleStart':
      return t('log.battleStart');
    case 'waveStart':
      return t('log.waveStart', { wave: ev.wave, total: ev.totalWaves });
    case 'roundStart':
      return t('log.roundStart', { n: ev.round });
    case 'roundEnd':
    case 'turnStart':
      return null;
    case 'turnSkipped':
      return t(`log.skipped.${ev.reason}`, { name: name(ev.uid) });
    case 'energy': {
      const side = sideName(ev.side);
      const cap = content.catalog.rules.energyCap;
      if (ev.wasted > 0) {
        return ev.delta > 0
          ? t('log.energyWasted', { side, delta: ev.delta, wasted: ev.wasted })
          : t('log.energyFull', { side, wasted: ev.wasted });
      }
      if (ev.delta < 0) return t('log.energySpent', { side, delta: -ev.delta, value: ev.value, cap });
      if (ev.delta === 0) return null;
      return t('log.energyGain', { side, delta: ev.delta, value: ev.value, cap });
    }
    case 'policyTriggered':
      return t(`log.policy.${ev.policy}`, { side: sideName(ev.side) });
    case 'skillUsed': {
      const user = name(ev.uid);
      const skill = skillName(content, ev.skillId);
      const sideTxt = sideName(ev.targetSide);
      let target: string;
      if (ev.shape === 'self') target = t('log.target.self');
      else if (ev.shape === 'all') target = t('log.target.all', { side: sideTxt });
      else if (ev.shape === 'column' && ev.targetSlot !== null) target = t('log.target.column', { n: (ev.targetSlot % 3) + 1, side: sideTxt });
      else if (ev.shape === 'row' && ev.targetSlot !== null) target = t(ev.targetSlot < 3 ? 'log.target.rowFront' : 'log.target.rowBack', { side: sideTxt });
      else {
        const who = ev.targetSlot !== null ? resolveSlot?.(ev.targetSide, ev.targetSlot) ?? null : null;
        target = who ?? t('log.target.one', { side: sideTxt });
      }
      return t('log.skillUsed', { name: user, skill, target });
    }
    case 'skillFizzled':
      return t('log.fizzled', { name: name(ev.uid), skill: skillName(content, ev.skillId) });
    case 'damage': {
      const target = name(ev.targetUid);
      if (ev.cause === 'corrode') {
        return ev.hpLost > 0
          ? t('log.damageCorrode', { name: target, hp: ev.hpLost })
          : t('log.damageCorrodeAbsorbed', { name: target, n: ev.shieldAbsorbed });
      }
      if (ev.hpLost <= 0) return t('log.damageAbsorbed', { name: target, n: ev.shieldAbsorbed });
      return ev.shieldAbsorbed > 0
        ? t('log.damageShield', { name: target, hp: ev.hpLost, n: ev.shieldAbsorbed })
        : t('log.damage', { name: target, hp: ev.hpLost });
    }
    case 'heal': {
      const target = name(ev.targetUid);
      if (ev.cause === 'regen') return t('log.healRegen', { name: target, hp: ev.amount });
      if (!ev.sourceUid || ev.sourceUid === ev.targetUid) return t('log.healSelf', { name: target, hp: ev.amount });
      return t('log.heal', { source: name(ev.sourceUid), name: target, hp: ev.amount });
    }
    case 'shield':
      return ev.cause === 'fortify'
        ? t('log.shieldFortify', { name: name(ev.targetUid), n: ev.amount })
        : t('log.shield', { name: name(ev.targetUid), n: ev.amount });
    case 'statusApplied': {
      const negative = NEGATIVE_STATUSES.includes(ev.status);
      const key = negative ? 'log.statusBad' : 'log.statusGood';
      const base = t(key, { name: name(ev.targetUid), status: statusName(ev.status) });
      if (ev.status === 'stun') return `${base}.`;
      return `${base} (${t('log.rounds', { n: ev.remaining })}).`;
    }
    case 'statusResisted':
      return t('log.statusResisted', { name: name(ev.targetUid), status: statusName(ev.status) });
    case 'statusExpired':
      return t('log.statusExpired', { name: name(ev.targetUid), status: statusName(ev.status) });
    case 'statusCleansed':
      return t('log.statusCleansed', { name: name(ev.targetUid), list: ev.statuses.map(statusName).join(', ') });
    case 'ko':
      return t('log.ko', { name: name(ev.uid) });
    case 'summon':
      return t('log.summon', { source: name(ev.byUid), name: t(ev.unit.nameKey) });
    case 'intent': {
      if (!ev.intent) return null;
      return t('log.intent', { name: name(ev.uid), skill: skillName(content, ev.intent.skillId) });
    }
    case 'battleEnd':
      return t(`log.end.${ev.result.outcome}`);
  }
}

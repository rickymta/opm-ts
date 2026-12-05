import { describe, expect, it } from 'vitest';
import type { BattleEvent, Intent, SkillDef, UnitSnapshot } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { LogEntry, UnitDirectoryEntry } from '../../../state/types';
import { describeLogEntry, type LogContent } from './logText';

const directory: Record<string, UnitDirectoryEntry> = {
  a1: { defId: 'tia_noi', nameKey: 'hero.tia_noi.name', side: 'ally' },
  a2: { defId: 'de_chan', nameKey: 'hero.de_chan.name', side: 'ally' },
  a3: { defId: 'va_mach', nameKey: 'hero.va_mach.name', side: 'ally' },
  e1: { defId: 'kep_neo', nameKey: 'enemy.kep_neo.name', side: 'enemy' },
  e2: { defId: 'cau_truc', nameKey: 'enemy.cau_truc.name', side: 'enemy' },
};

const skills: Record<string, Partial<SkillDef>> = {
  tia_noi_skill: { id: 'tia_noi_skill', nameKey: 'skill.tia_noi_skill.name' },
  quet_cot: { id: 'quet_cot', nameKey: 'skill.quet_cot.name' },
};
const content: LogContent = {
  skill: (id) => skills[id] as SkillDef | undefined,
  catalog: { rules: { energyCap: 8 } },
};

let nextId = 1;
const entry = (event: LogEntry['event'], round = 1): LogEntry => ({ id: nextId++, round, event });
const say = (event: LogEntry['event'], resolve?: Parameters<typeof describeLogEntry>[3]): string | null =>
  describeLogEntry(entry(event), directory, content, resolve);

const N = (uid: string): string => t(directory[uid].nameKey);
const S = (id: string): string => t(`status.${id}.name`);
const snapshot: UnitSnapshot = {
  uid: 'e1', defId: 'kep_neo', nameKey: 'enemy.kep_neo.name', side: 'enemy', slot: 0, role: 'minion', level: 1,
  isBoss: false, inert: false, tags: [], maxHp: 10, hp: 10, shield: 0,
};

describe('describeLogEntry: mỗi loại sự kiện', () => {
  it('resync / battleStart / waveStart / roundStart', () => {
    expect(say({ type: 'resync' })).toBe('Đã đồng bộ lại trạng thái trận.');
    expect(say({ type: 'battleStart', allies: [], totalWaves: 2 })).toBe('Trận đấu bắt đầu.');
    expect(say({ type: 'waveStart', wave: 2, totalWaves: 2, units: [] })).toBe('Đợt 2/2 xuất hiện.');
    expect(say({ type: 'roundStart', round: 3, order: [] })).toBe('Vòng 3 bắt đầu.');
  });

  it('roundEnd và turnStart là nhiễu → null', () => {
    expect(say({ type: 'roundEnd', round: 1 })).toBeNull();
    expect(say({ type: 'turnStart', uid: 'a1', round: 1 })).toBeNull();
  });

  it('turnSkipped theo lý do', () => {
    expect(say({ type: 'turnSkipped', uid: 'e1', reason: 'stun' })).toBe(`${N('e1')} bị ${S('stun')} nên bỏ lượt.`);
    expect(say({ type: 'turnSkipped', uid: 'e1', reason: 'inert' })).toBe(`${N('e1')} không thể hành động.`);
    expect(say({ type: 'turnSkipped', uid: 'e1', reason: 'noAction' })).toBe(`${N('e1')} không còn hành động hợp lệ.`);
  });

  it('energy: cộng, cộng nhưng đầy, đã đầy, trừ, delta 0', () => {
    expect(say({ type: 'energy', side: 'ally', delta: 1, value: 5, wasted: 0, reason: 'basic' })).toBe('Sĩ Khí phe ta +1 (5/8).');
    expect(say({ type: 'energy', side: 'ally', delta: 1, value: 8, wasted: 1, reason: 'basic' })).toBe('Sĩ Khí phe ta +1 nhưng đã đầy — lãng phí 1.');
    expect(say({ type: 'energy', side: 'enemy', delta: 0, value: 8, wasted: 2, reason: 'reserve' })).toBe('Sĩ Khí phe địch đã đầy — lãng phí 2.');
    expect(say({ type: 'energy', side: 'ally', delta: -2, value: 3, wasted: 0, reason: 'skillCost' })).toBe('Sĩ Khí phe ta −2 (3/8).');
    expect(say({ type: 'energy', side: 'ally', delta: 0, value: 3, wasted: 0, reason: 'effect' })).toBeNull();
  });

  it('policyTriggered', () => {
    expect(say({ type: 'policyTriggered', side: 'ally', policy: 'fortify' })).toBe('Cố Thủ của phe ta được kích hoạt.');
    expect(say({ type: 'policyTriggered', side: 'enemy', policy: 'reserve' })).toBe('Dưỡng Sức cấp Sĩ Khí cho phe địch.');
  });

  it('skillUsed: đơn (có/không biết tên), cột, hàng, tất cả, bản thân', () => {
    const base = { type: 'skillUsed', uid: 'a1', skillId: 'tia_noi_skill', kind: 'active', targetSide: 'enemy', vfx: null } as const;
    const skill = t('skill.tia_noi_skill.name');
    expect(say({ ...base, targetSlot: 0, shape: 'single', slots: [0] }, () => N('e1'))).toBe(`${N('a1')} dùng ${skill} lên ${N('e1')}.`);
    expect(say({ ...base, targetSlot: 0, shape: 'single', slots: [0] })).toBe(`${N('a1')} dùng ${skill} lên một đơn vị của phe địch.`);
    expect(say({ ...base, targetSlot: 1, shape: 'column', slots: [1, 4] })).toBe(`${N('a1')} dùng ${skill} lên cột 2 của phe địch.`);
    expect(say({ ...base, targetSlot: 3, shape: 'row', slots: [3] })).toBe(`${N('a1')} dùng ${skill} lên hàng sau của phe địch.`);
    expect(say({ ...base, targetSlot: 0, shape: 'row', slots: [0] })).toBe(`${N('a1')} dùng ${skill} lên hàng trước của phe địch.`);
    expect(say({ ...base, targetSide: 'enemy', targetSlot: null, shape: 'all', slots: [0] })).toBe(`${N('a1')} dùng ${skill} lên toàn bộ phe địch.`);
    expect(say({ ...base, targetSide: 'ally', targetSlot: null, shape: 'self', slots: [0] })).toBe(`${N('a1')} dùng ${skill} lên chính mình.`);
  });

  it('skillFizzled', () => {
    expect(say({ type: 'skillFizzled', uid: 'e2', skillId: 'quet_cot', linkUid: 'e1' })).toBe(
      `${N('e2')} dùng ${t('skill.quet_cot.name')} nhưng bị hụt — vật dẫn đã bị hạ.`,
    );
  });

  it('damage: thường, có khiên, khiên đỡ hết, Trúng Độc', () => {
    const d = { type: 'damage', sourceUid: 'a1', targetUid: 'e1', amount: 46, shieldAbsorbed: 0, hpLost: 34, hpAfter: 10, shieldAfter: 0, cause: 'skill', marked: false } as const;
    expect(say(d)).toBe(`${N('e1')} mất 34 HP.`);
    expect(say({ ...d, shieldAbsorbed: 12 })).toBe(`${N('e1')} mất 34 HP (khiên đỡ 12).`);
    expect(say({ ...d, hpLost: 0, shieldAbsorbed: 12 })).toBe(`Khiên của ${N('e1')} đỡ hết 12 sát thương.`);
    expect(say({ ...d, sourceUid: null, cause: 'corrode', hpLost: 6 })).toBe(`${N('e1')} mất 6 HP do Trúng Độc.`);
    expect(say({ ...d, sourceUid: null, cause: 'corrode', hpLost: 0, shieldAbsorbed: 6 })).toBe(`Khiên của ${N('e1')} đỡ 6 sát thương Trúng Độc.`);
  });

  it('heal: người khác, tự hồi, Hồi Dần', () => {
    const h = { type: 'heal', sourceUid: 'a3', targetUid: 'a2', amount: 40, hpAfter: 100, cause: 'skill' } as const;
    expect(say(h)).toBe(`${N('a3')} hồi 40 HP cho ${N('a2')}.`);
    expect(say({ ...h, sourceUid: 'a2' })).toBe(`${N('a2')} hồi 40 HP.`);
    expect(say({ ...h, sourceUid: null, cause: 'regen' })).toBe(`${N('a2')} hồi 40 HP (Hồi Dần).`);
  });

  it('shield: thường và Cố Thủ', () => {
    expect(say({ type: 'shield', sourceUid: 'a3', targetUid: 'a2', amount: 30, shieldAfter: 30, cause: 'skill' })).toBe(`${N('a2')} nhận khiên 30.`);
    expect(say({ type: 'shield', sourceUid: null, targetUid: 'a2', amount: 30, shieldAfter: 30, cause: 'fortify' })).toBe(`Cố Thủ: ${N('a2')} nhận khiên 30.`);
  });

  it('statusApplied: bất lợi, có lợi, Choáng không có số vòng', () => {
    expect(say({ type: 'statusApplied', sourceUid: 'a1', targetUid: 'e1', status: 'mark', remaining: 2, value: 20 })).toBe(`${N('e1')} bị ${S('mark')} (2 vòng).`);
    expect(say({ type: 'statusApplied', sourceUid: 'a2', targetUid: 'a2', status: 'taunt', remaining: 2, value: 0 })).toBe(`${N('a2')} nhận ${S('taunt')} (2 vòng).`);
    expect(say({ type: 'statusApplied', sourceUid: 'a1', targetUid: 'e1', status: 'stun', remaining: 1, value: 0 })).toBe(`${N('e1')} bị ${S('stun')}.`);
  });

  it('statusResisted / statusExpired / statusCleansed', () => {
    expect(say({ type: 'statusResisted', targetUid: 'e1', status: 'slow' })).toBe(`${N('e1')} kháng ${S('slow')}.`);
    expect(say({ type: 'statusExpired', targetUid: 'e1', status: 'slow' })).toBe(`${S('slow')} trên ${N('e1')} đã hết.`);
    expect(say({ type: 'statusCleansed', targetUid: 'a2', statuses: ['corrode', 'slow'] })).toBe(`${N('a2')} được gỡ ${S('corrode')}, ${S('slow')}.`);
  });

  it('ko / summon', () => {
    expect(say({ type: 'ko', uid: 'e1', byUid: 'a1' })).toBe(`${N('e1')} bị hạ gục.`);
    expect(say({ type: 'summon', byUid: 'e2', unit: snapshot })).toBe(`${N('e2')} triệu hồi ${t('enemy.kep_neo.name')}.`);
  });

  it('intent: có ý định → câu; null → null', () => {
    const intent: Intent = { skillId: 'quet_cot', targetSide: 'ally', targetSlot: 0, affectedSlots: [0, 3], linkUid: null };
    expect(say({ type: 'intent', uid: 'e2', intent })).toBe(`${N('e2')} chuẩn bị ${t('skill.quet_cot.name')}.`);
    expect(say({ type: 'intent', uid: 'e2', intent: null })).toBeNull();
  });

  it('battleEnd theo kết quả', () => {
    const result = (outcome: 'victory' | 'defeat' | 'draw'): BattleEvent => ({
      type: 'battleEnd', result: { outcome, reason: 'enemiesDefeated', rounds: 4, allyScore: 1, enemyScore: 0 },
    });
    expect(say(result('victory'))).toBe('Trận kết thúc: thắng trận, vùng biển đã về tay.');
    expect(say(result('defeat'))).toBe('Trận kết thúc: băng bị đẩy lùi.');
    expect(say(result('draw'))).toBe('Trận kết thúc: bất phân thắng bại.');
  });

  it('uid lạ rơi về chính uid; thiếu uid → "Một đơn vị"', () => {
    expect(say({ type: 'ko', uid: 'zz', byUid: null })).toBe('zz bị hạ gục.');
    expect(say({ type: 'heal', sourceUid: null, targetUid: 'a2', amount: 1, hpAfter: 1, cause: 'passive' })).toBe(`${N('a2')} hồi 1 HP.`);
  });
});

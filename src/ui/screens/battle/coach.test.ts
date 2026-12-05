import { describe, expect, it } from 'vitest';
import type { BattleView, SkillOptionView, TargetOptionView } from '../../../contracts/api';
import type { SkillKind, Slot } from '../../../contracts/battle';
import type { BattleScene, LogEntry, SceneUnit, UnitDirectoryEntry } from '../../../state/types';
import { hasKey } from '../../../i18n';
import viBattle from '../../../../locales/vi/battle.json';
import type { MentorId } from '../../../state/mentor';
import { COACH_LINE_KEYS, coachLineKey, deriveProgress, frontRowTargets, pickCoachStep, type CoachInput } from './coach';
import { IDLE, type SelectionState } from './selection';

const KINDS: Record<string, SkillKind> = { basic: 'basic', beam: 'active', pulse: 'active' };

function tg(slots: Slot[], side: 'enemy' | 'ally' = 'enemy'): TargetOptionView {
  return { anchor: slots[0] ?? null, side, slots, uids: [], preview: { ok: true, lockReason: null, entries: [], energyAfter: 0 } };
}
function opt(skillId: string, o: Partial<SkillOptionView> = {}): SkillOptionView {
  return { skillId, usable: true, lockReason: null, cooldownRemaining: 0, energyShort: 0, targets: [tg([0]), tg([1]), tg([3])], ...o };
}
function unit(uid: string, side: 'ally' | 'enemy', slot: Slot, covered = false, alive = true): SceneUnit {
  return {
    uid, defId: uid, nameKey: `n.${uid}`, side, slot, role: 'striker', level: 1, isBoss: false, inert: false, summoned: false,
    tags: [], alive, maxHp: 10, hp: 10, shield: 0, statuses: [], covered, intent: null,
  };
}
function mkScene(units: SceneUnit[]): BattleScene {
  return {
    round: 1, maxRounds: 8, wave: 1, totalWaves: 1, units, activeUid: 'a0', energy: { ally: 2, enemy: 2 }, energyCap: 8,
    policies: { ally: null, enemy: null }, fortifyUsed: { ally: false, enemy: false }, objective: {}, result: null,
  };
}
function mkView(options: SkillOptionView[], over: Partial<BattleView> = {}): BattleView {
  return {
    round: 1, maxRounds: 8, wave: 1, totalWaves: 1, units: [], order: [], orderIndex: 0, activeUid: 'a0', upcoming: [],
    energy: { ally: 2, enemy: 2 }, energyCap: 8, policies: { ally: null, enemy: null }, fortifyUsed: { ally: false, enemy: false },
    objective: {}, phase: 'awaitAction', result: null, options, ...over,
  };
}
const directory: Record<string, UnitDirectoryEntry> = {
  a0: { defId: 'a0', nameKey: 'n.a0', side: 'ally' },
  e0: { defId: 'e0', nameKey: 'n.e0', side: 'enemy' },
  e3: { defId: 'e3', nameKey: 'n.e3', side: 'enemy' },
};
function used(id: number, uid: string, kind: SkillKind): LogEntry {
  return {
    id, round: 1,
    event: { type: 'skillUsed', uid, skillId: kind, kind, targetSide: 'enemy', targetSlot: 0, shape: 'single', slots: [0] } as LogEntry['event'],
  };
}
const units = [unit('a0', 'ally', 0), unit('e0', 'enemy', 0), unit('e3', 'enemy', 3, true)];

function input(over: Partial<CoachInput> = {}): CoachInput {
  return {
    mentorId: 'mentor_common', tutorial: 'battle', tutorialStage: true, dismissed: false, auto: false,
    view: mkView([opt('basic'), opt('beam', { usable: false, lockReason: 'notEnoughEnergy', energyShort: 2 })]),
    scene: mkScene(units), log: [], directory, waiting: false, selection: IDLE,
    skillKind: (id) => KINDS[id], startEnergy: 2, coverAck: false, upcomingAck: false, ...over,
  };
}
const targeting = (skillId: string): SelectionState => ({ phase: 'targeting', skillId });
const pending = (skillId: string): SelectionState => ({ phase: 'pending', skillId, target: 0, direct: false });

describe('pickCoachStep: kích hoạt', () => {
  it('chạy ở bước 1 khi mọi điều kiện đúng', () => {
    expect(pickCoachStep(input())?.id).toBe('basic');
  });
  it('không hiện khi tutorial !== battle', () => {
    expect(pickCoachStep(input({ tutorial: 'done' }))).toBeNull();
  });
  it('không hiện khi không phải màn hướng dẫn', () => {
    expect(pickCoachStep(input({ tutorialStage: false }))).toBeNull();
  });
  it('không hiện khi đã bỏ qua', () => {
    expect(pickCoachStep(input({ dismissed: true }))).toBeNull();
  });
  it('không sập khi chưa có view/scene hoặc trận đã kết thúc', () => {
    expect(pickCoachStep(input({ view: null }))).toBeNull();
    expect(pickCoachStep(input({ scene: null }))).toBeNull();
    expect(pickCoachStep(input({ view: mkView([], { phase: 'ended' }) }))).toBeNull();
  });
});

describe('bước 1: đòn thường tuyến trước', () => {
  it('idle → chọn đòn thường, chỉ nút basic', () => {
    const s = pickCoachStep(input())!;
    expect(s.textKey).toBe('coach.mentor_common.basic.pick');
    expect(s.highlight.skillId).toBe('basic');
    expect(s.needsAck).toBe(false);
  });
  it('đang nhắm bằng basic → chỉ ô địch tuyến trước từ targets', () => {
    const s = pickCoachStep(input({ selection: targeting('basic') }))!;
    expect(s.textKey).toBe('coach.mentor_common.basic.target');
    expect(s.highlight.enemyCells).toEqual([0, 1]);
  });
  it('pending → chỉ nút Xác nhận', () => {
    const s = pickCoachStep(input({ selection: pending('basic') }))!;
    expect(s.textKey).toBe('coach.mentor_common.basic.confirm');
    expect(s.highlight.confirm).toBe(true);
    expect(s.highlight.enemyCells).toEqual([]);
  });
  it('chọn kỹ năng khác basic → quay lại lời nhắc chọn đòn thường', () => {
    const s = pickCoachStep(input({ selection: targeting('beam') }))!;
    expect(s.textKey).toBe('coach.mentor_common.basic.pick');
  });
  it('frontRowTargets: chỉ slot 0–2; nếu hết tuyến trước thì lấy mọi đích', () => {
    expect(frontRowTargets(opt('basic'))).toEqual([0, 1]);
    expect(frontRowTargets(opt('basic', { targets: [tg([3]), tg([4])] }))).toEqual([3, 4]);
    expect(frontRowTargets(opt('basic', { targets: [tg([2], 'ally')] }))).toEqual([]);
    expect(frontRowTargets(undefined)).toEqual([]);
  });
  it('đang chờ → giữ lời thoại nhưng không chỉ dẫn', () => {
    const s = pickCoachStep(input({ waiting: true, selection: targeting('basic') }))!;
    expect(s.waiting).toBe(true);
    expect(s.highlight).toEqual({ skillId: null, enemyCells: [], allyCells: [], confirm: false, energy: false, upcoming: false });
  });
});

describe('bước 2: che chắn', () => {
  const afterBasic = [used(1, 'a0', 'basic')];
  it('chỉ vào đơn vị địch bị che (theo slot nhỏ nhất) và cần "Đã hiểu"', () => {
    const s = pickCoachStep(input({ log: afterBasic }))!;
    expect(s.id).toBe('cover');
    expect(s.n).toBe(2);
    expect(s.needsAck).toBe(true);
    expect(s.names.unit).toBe('n.e3');
    expect(s.highlight.enemyCells).toEqual([3]);
  });
  it('coverAck → sang bước 3', () => {
    expect(pickCoachStep(input({ log: afterBasic, coverAck: true }))!.id).toBe('skill');
  });
  it('không còn ai bị che → tự ghi nhận, đi tiếp bước 3', () => {
    const scene = mkScene([unit('a0', 'ally', 0), unit('e0', 'enemy', 0)]);
    const s = pickCoachStep(input({ log: afterBasic, scene }))!;
    expect(s.id).toBe('skill');
    expect(s.autoAckCover).toBe(true);
  });
  it('bỏ qua đơn vị địch đã bị loại', () => {
    const scene = mkScene([unit('a0', 'ally', 0), unit('e3', 'enemy', 3, true, false)]);
    expect(pickCoachStep(input({ log: afterBasic, scene }))!.autoAckCover).toBe(true);
  });
});

describe('bước 3: kỹ năng tốn điện', () => {
  const log = [used(1, 'a0', 'basic')];
  const base3 = { log, coverAck: true };
  it('đủ điện → dùng kỹ năng, chỉ nút', () => {
    const view = mkView([opt('basic'), opt('beam')]);
    const s = pickCoachStep(input({ ...base3, view }))!;
    expect(s.textKey).toBe('coach.mentor_common.skill.ready');
    expect(s.names.skill).toBe('beam');
    expect(s.highlight.skillId).toBe('beam');
  });
  it('nhắm kỹ năng → chỉ mọi ô địch hợp lệ (không giới hạn tuyến trước)', () => {
    const view = mkView([opt('basic'), opt('beam')]);
    const s = pickCoachStep(input({ ...base3, view, selection: targeting('beam') }))!;
    expect(s.textKey).toBe('coach.mentor_common.skill.target');
    expect(s.highlight.enemyCells).toEqual([0, 1, 3]);
  });
  it('pending kỹ năng → Xác nhận', () => {
    const view = mkView([opt('basic'), opt('beam')]);
    const s = pickCoachStep(input({ ...base3, view, selection: pending('beam') }))!;
    expect(s.textKey).toBe('coach.mentor_common.skill.confirm');
    expect(s.highlight.confirm).toBe(true);
  });
  it('thiếu điện → lấy energyShort nhỏ nhất, chỉ vào thanh điện', () => {
    const view = mkView([
      opt('basic'),
      opt('beam', { usable: false, lockReason: 'notEnoughEnergy', energyShort: 3 }),
      opt('pulse', { usable: false, lockReason: 'notEnoughEnergy', energyShort: 1 }),
    ]);
    const s = pickCoachStep(input({ ...base3, view }))!;
    expect(s.textKey).toBe('coach.mentor_common.skill.charge');
    expect(s.params.n).toBe(1);
    expect(s.names.skill).toBe('pulse');
    expect(s.highlight.energy).toBe(true);
  });
  it('khoá vì lý do khác → lời nhắc trung tính, không chỉ dẫn', () => {
    const view = mkView([opt('basic'), opt('beam', { usable: false, lockReason: 'onCooldown' })]);
    const s = pickCoachStep(input({ ...base3, view }))!;
    expect(s.textKey).toBe('coach.mentor_common.skill.keep');
    expect(s.highlight.energy).toBe(false);
  });
});

describe('bước 4: lượt kế tiếp và kết thúc', () => {
  const log = [used(1, 'a0', 'basic'), used(2, 'a0', 'active')];
  it('sau kỹ năng → chỉ dải lượt kế tiếp, cần "Đã hiểu"', () => {
    const s = pickCoachStep(input({ log }))!;
    expect(s.id).toBe('upcoming');
    expect(s.n).toBe(4);
    expect(s.needsAck).toBe(true);
    expect(s.highlight.upcoming).toBe(true);
  });
  it('đã dùng kỹ năng sớm → bỏ qua bước che chắn', () => {
    expect(pickCoachStep(input({ log }))!.id).toBe('upcoming');
  });
  it('upcomingAck → xong, không hiện gì nữa', () => {
    expect(pickCoachStep(input({ log, upcomingAck: true }))).toBeNull();
  });
  it('đòn của địch không tính là tiến độ', () => {
    expect(pickCoachStep(input({ log: [used(1, 'e0', 'basic')] }))!.id).toBe('basic');
  });
});

describe('suy tiến độ sau khi tải lại (log rỗng)', () => {
  const view2 = mkView([opt('basic')], { round: 2 });
  it('vòng > 1 → coi bước 1 đã xong', () => {
    expect(deriveProgress(input({ view: view2 })).basicDone).toBe(true);
    expect(pickCoachStep(input({ view: view2 }))!.id).toBe('cover');
  });
  it('điện phe ta khác điện khởi đầu → coi bước 1 đã xong', () => {
    const view = mkView([opt('basic')], { energy: { ally: 3, enemy: 2 } });
    expect(deriveProgress(input({ view })).basicDone).toBe(true);
  });
  it('trận mới nguyên → bước 1', () => {
    expect(deriveProgress(input()).basicDone).toBe(false);
  });
  it('thiếu dữ liệu không sập', () => {
    const view = { ...mkView([]), options: undefined } as unknown as BattleView;
    expect(() => pickCoachStep(input({ view }))).not.toThrow();
  });
});

describe('Auto', () => {
  it('thu gọn và không chỉ dẫn khi Auto bật', () => {
    const s = pickCoachStep(input({ auto: true }))!;
    expect(s.collapsed).toBe(true);
    expect(s.highlight.skillId).toBeNull();
  });
});

const RAW = viBattle as Record<string, string>;
const MENTORS: readonly MentorId[] = ['mentor_common', 'mentor_marine', 'mentor_pirate'];

describe('người hướng dẫn', () => {
  const afterBasic = [used(1, 'a0', 'basic')];
  const chargeView = mkView([opt('basic'), opt('beam', { usable: false, lockReason: 'notEnoughEnergy', energyShort: 2 })]);
  const readyView = mkView([opt('basic'), opt('beam')]);
  const scenarios: Record<string, Partial<CoachInput>> = {
    'basic.pick': {},
    'basic.target': { selection: targeting('basic') },
    'basic.confirm': { selection: pending('basic') },
    cover: { log: afterBasic },
    'skill.ready': { log: afterBasic, coverAck: true, view: readyView },
    'skill.target': { log: afterBasic, coverAck: true, view: readyView, selection: targeting('beam') },
    'skill.confirm': { log: afterBasic, coverAck: true, view: readyView, selection: pending('beam') },
    'skill.charge': { log: afterBasic, coverAck: true, view: chargeView },
    'skill.keep': { log: afterBasic, coverAck: true, view: mkView([opt('basic'), opt('beam', { usable: false, lockReason: 'onCooldown' })]) },
    upcoming: { log: [used(1, 'a0', 'basic'), used(2, 'a0', 'active')] },
  };

  it.each(MENTORS)('%s: mọi bước/lời nhắc dùng khoá của chính người đó', (mentorId) => {
    for (const [line, over] of Object.entries(scenarios)) {
      const s = pickCoachStep(input({ ...over, mentorId }))!;
      expect(s.mentorId).toBe(mentorId);
      expect(s.textKey).toBe(`coach.${mentorId}.${line}`);
    }
  });

  it('phe null/không có → người hướng dẫn chung do mentorIdFor; bộ chọn giữ nguyên id nhận vào', () => {
    expect(pickCoachStep(input())!.mentorId).toBe('mentor_common');
  });

  it('mọi tổ hợp coach.<mentor>.<lineKey> đều tồn tại, cùng tên mentor/tiêu đề', () => {
    for (const m of MENTORS) {
      expect(hasKey(`mentor.${m}.name`)).toBe(true);
      expect(hasKey(`mentor.${m}.title`)).toBe(true);
      for (const line of COACH_LINE_KEYS) expect(hasKey(coachLineKey(m, line)), coachLineKey(m, line)).toBe(true);
    }
  });

  it('kịch bản phủ đủ mọi khoá lời thoại (trừ auto)', () => {
    expect(Object.keys(scenarios).sort()).toEqual(COACH_LINE_KEYS.filter((k) => k !== 'auto').sort());
  });

  it('placeholder có mặt ở mọi giọng', () => {
    const need: Record<string, string[]> = {
      cover: ['{unit}'],
      'skill.ready': ['{skill}'],
      'skill.target': ['{skill}'],
      'skill.confirm': ['{skill}'],
      'skill.charge': ['{n}', '{skill}'],
    };
    for (const m of MENTORS) {
      for (const [line, ph] of Object.entries(need)) {
        const raw = RAW[coachLineKey(m, line as (typeof COACH_LINE_KEYS)[number])] ?? '';
        for (const p of ph) expect(raw, `${m}.${line}`).toContain(p);
      }
    }
  });

  it('lời thoại ≤ 100 ký tự', () => {
    for (const m of MENTORS) for (const line of COACH_LINE_KEYS) expect((RAW[coachLineKey(m, line)] ?? '').length).toBeLessThanOrEqual(100);
  });
});

import { describe, expect, it } from 'vitest';
import type { ProfileDerived } from '../../../../contracts/api';
import type { BattleOutcome, BattleEndReason } from '../../../../contracts/battle';
import type { BattleMode, BattleReport } from '../../../../contracts/profile';
import type { ContentIndex } from '../../../../state/types';
import { sideStatRows, sumGranted } from '../_shared/format';
import type { PreBattleSnapshot } from '../_shared/preBattle';
import {
  actionPlan,
  backListTarget,
  contentTitle,
  isGuidedStep,
  milestoneRoute,
  milestonesFrom,
  nextStageAfter,
  noRewardReasonKey,
  outcomeView,
  primaryAction,
  rankView,
} from './logic';

interface Over {
  mode?: BattleMode;
  contentId?: string;
  outcome?: BattleOutcome;
  reason?: BattleEndReason;
  granted?: BattleReport['granted'];
  ratingDelta?: number;
  forfeited?: boolean;
  campaignJustCompleted?: boolean;
}

function report(o: Over = {}): BattleReport {
  return {
    battleId: 'b1',
    mode: o.mode ?? 'stage',
    contentId: o.contentId ?? 'z1s1',
    runId: 'r1',
    result: {
      outcome: o.outcome ?? 'victory',
      reason: o.reason ?? 'enemiesDefeated',
      rounds: 5,
      allyScore: 0.6,
      enemyScore: 0,
    },
    stats: {
      sides: {
        ally: { damageDealt: 1200, healingDone: 30, shieldGiven: 0, energyWasted: 2, unitsLost: 1 },
        enemy: { damageDealt: 400 },
      },
      units: {},
    },
    granted: o.granted ?? [],
    unlockedHeroes: [],
    ratingDelta: o.ratingDelta ?? 0,
    forfeited: o.forfeited ?? false,
    explanation: [],
    hints: [],
    campaignJustCompleted: o.campaignJustCompleted ?? false,
  } as unknown as BattleReport;
}

const stages = [{ id: 'z1s1' }, { id: 'z1s2' }, { id: 'z1s3' }];
const content = {
  catalog: { stages },
  stages: { z1s1: stages[0] },
  challenges: { c1: { id: 'c1' } },
  bots: { b1: { id: 'b1' } },
} as unknown as ContentIndex;
const derived = (nextStageId: string | null) => ({ nextStageId }) as unknown as ProfileDerived;

const win = report({
  granted: [{ txId: 'a', kind: 'firstClear', reward: { materials: 50, tokens: 1, unlockHeroes: ['canh_vit'] } }],
});
const loss = report({ outcome: 'defeat', reason: 'alliesDefeated' });
const draw = report({ outcome: 'draw', reason: 'timeoutScore' });
const arenaLoss = report({ mode: 'arena', contentId: 'b1', outcome: 'defeat', ratingDelta: -12 });

describe('outcomeView', () => {
  it('ba kết cục có tone + biểu tượng riêng', () => {
    expect(outcomeView(win)).toMatchObject({ tone: 'ok', titleKey: 'result.outcome.victory' });
    expect(outcomeView(loss)).toMatchObject({ tone: 'danger', icon: 'close' });
    expect(outcomeView(draw)).toMatchObject({ tone: 'amber', icon: 'minus' });
  });
});

describe('nextStageAfter / primaryAction', () => {
  it('thắng, lấy màn kế do server tính', () => {
    expect(nextStageAfter(win, derived('z1s2'))).toBe('z1s2');
    expect(primaryAction(win, 'z1s2')).toBe('next');
  });
  it('server không có màn kế / trùng màn vừa đánh / thua / không phải stage → null', () => {
    expect(nextStageAfter(win, derived(null))).toBeNull();
    expect(nextStageAfter(win, derived('z1s1'))).toBeNull();
    expect(nextStageAfter(loss, derived('z1s2'))).toBeNull();
    expect(nextStageAfter(draw, derived('z1s2'))).toBeNull();
    expect(nextStageAfter(arenaLoss, derived('z1s2'))).toBeNull();
  });
  it('nút chính', () => {
    expect(primaryAction(win, null)).toBe('home');
    expect(primaryAction(loss, null)).toBe('replay');
    expect(primaryAction(draw, 'z1s2')).toBe('replay');
    expect(primaryAction(report({ campaignJustCompleted: true }), 'z1s2')).toBe('ending');
    // Đang trong luồng hướng dẫn: thắng thì về trạm để xem thẻ thưởng / người mới.
    expect(primaryAction(win, 'z1s2', true)).toBe('home');
    expect(primaryAction(loss, null, true)).toBe('replay');
    expect(isGuidedStep('reward')).toBe(true);
    expect(isGuidedStep('recruit')).toBe(true);
    expect(isGuidedStep('levelUp')).toBe(true);
    expect(isGuidedStep('battle')).toBe(false);
    expect(isGuidedStep('nextBattle')).toBe(false);
    expect(isGuidedStep('done')).toBe(false);
  });
});

describe('contentTitle', () => {
  it('tra theo chế độ, không thấy → null', () => {
    expect(contentTitle(win, content)?.kind).toBe('stage');
    expect(contentTitle(report({ mode: 'challenge', contentId: 'c1' }), content)?.kind).toBe('challenge');
    expect(contentTitle(arenaLoss, content)?.kind).toBe('bot');
    expect(contentTitle(report({ contentId: 'nope' }), content)).toBeNull();
  });
});

describe('thưởng và số liệu', () => {
  it('thắng có thưởng', () => {
    expect(sumGranted(win.granted)).toEqual({ materials: 50, tokens: 1, unlockHeroes: ['canh_vit'] });
  });
  it('thua / hoà không thưởng + lý do', () => {
    expect(sumGranted(loss.granted)).toEqual({ materials: 0, tokens: 0, unlockHeroes: [] });
    expect(noRewardReasonKey(loss)).toBe('result.noReward.defeat');
    expect(noRewardReasonKey(draw)).toBe('result.noReward.draw');
    expect(noRewardReasonKey(report({ outcome: 'defeat', forfeited: true }))).toBe('result.noReward.forfeited');
  });
  it('bỏ cuộc: lý do riêng dù kết cục nào', () => {
    for (const outcome of ['victory', 'defeat', 'draw'] as const) {
      expect(noRewardReasonKey(report({ outcome, forfeited: true }))).toBe('result.noReward.forfeited');
    }
  });
  it('không bỏ cuộc: theo kết cục', () => {
    expect(noRewardReasonKey(report({ outcome: 'victory' }))).toBe('result.noReward.victory');
    expect(noRewardReasonKey(loss)).toBe('result.noReward.defeat');
    expect(noRewardReasonKey(draw)).toBe('result.noReward.draw');
  });
  it('arena có ratingDelta âm', () => {
    expect(arenaLoss.ratingDelta).toBeLessThan(0);
  });
  it('sideStatRows đủ 5 hàng, thiếu → 0', () => {
    const rows = sideStatRows(win.stats);
    expect(rows.map((r) => r.key)).toEqual(['damageDealt', 'healingDone', 'shieldGiven', 'energyWasted', 'unitsLost']);
    expect(rows[0]).toEqual({ key: 'damageDealt', ally: 1200, enemy: 400 });
    expect(rows[4]).toEqual({ key: 'unitsLost', ally: 1, enemy: 0 });
  });
});

// ── Mốc mới ─────────────────────────────────────────────────────────────────────────
const mContent = {
  catalog: {
    stages,
    zones: [
      { id: 'zone1', index: 1, stageIds: ['z1s1', 'z1s2'] },
      { id: 'zone2', index: 2, stageIds: ['z2s1'] },
    ],
  },
  zones: { zone1: { id: 'zone1', stageIds: ['z1s1', 'z1s2'] }, zone2: { id: 'zone2', stageIds: ['z2s1'] } },
  contracts: { k1: { id: 'k1', requiresStageId: 'z1s2' }, k2: { id: 'k2', requiresStageId: 'z1s1' } },
  challenges: { c1: { id: 'c1', requiresStageId: 'z1s2' } },
  stages: {},
  bots: {},
} as unknown as ContentIndex;

const snap = (o: Partial<PreBattleSnapshot> = {}): PreBattleSnapshot => ({
  unlockedZoneIds: ['zone1'],
  availableContractIds: [],
  unlockedChallengeIds: [],
  arenaUnlocked: false,
  nextStageId: 'z1s2',
  rank: null,
  ...o,
});
const after = (o: Record<string, unknown> = {}) =>
  ({
    unlockedZoneIds: ['zone1'],
    availableContractIds: [],
    unlockedChallengeIds: [],
    arenaUnlocked: false,
    nextStageId: 'z1s2',
    ...o,
  }) as unknown as ProfileDerived;
const bossWin = report({
  contentId: 'z1s2',
  granted: [{ txId: 'a', kind: 'firstClear', reward: { materials: 1, tokens: 0, unlockHeroes: [] } }],
});

describe('milestonesFrom', () => {
  it('có bản chụp: vùng, giấy chiêu mộ, thử thách, Đấu băng, màn kế', () => {
    const d = after({
      unlockedZoneIds: ['zone1', 'zone2'],
      availableContractIds: ['k1'],
      unlockedChallengeIds: ['c1'],
      arenaUnlocked: true,
      nextStageId: 'z2s1',
    });
    expect(milestonesFrom(snap(), d, bossWin, mContent)).toEqual([
      { kind: 'zone', id: 'zone2' },
      { kind: 'contract', id: 'k1' },
      { kind: 'challenge', id: 'c1' },
      { kind: 'arena', id: 'arena' },
      { kind: 'stage', id: 'z2s1' },
    ]);
  });
  it('có bản chụp, không gì đổi → rỗng; mục đã có trước trận không tính', () => {
    expect(milestonesFrom(snap(), after(), bossWin, mContent)).toEqual([]);
    expect(
      milestonesFrom(snap({ arenaUnlocked: true, availableContractIds: ['k1'] }), after({ arenaUnlocked: true, availableContractIds: ['k1'] }), bossWin, mContent),
    ).toEqual([]);
  });
  it('màn kế trùng màn vừa đánh (đánh lại) → không tính; nextStage null → không tính', () => {
    expect(milestonesFrom(snap({ nextStageId: 'z1s1' }), after({ nextStageId: 'z1s2' }), report({ contentId: 'z1s2' }), mContent)).toEqual([]);
    expect(milestonesFrom(snap(), after({ nextStageId: null }), bossWin, mContent)).toEqual([]);
  });
  it('thua / hoà / bỏ cuộc → rỗng dù có đổi', () => {
    const d = after({ arenaUnlocked: true });
    expect(milestonesFrom(snap(), d, loss, mContent)).toEqual([]);
    expect(milestonesFrom(snap(), d, draw, mContent)).toEqual([]);
    expect(milestonesFrom(snap(), d, report({ forfeited: true }), mContent)).toEqual([]);
    expect(milestonesFrom(null, d, loss, mContent)).toEqual([]);
  });
  it('không bản chụp + firstClear boss cuối khu: giấy, thử thách, vùng kế; không bao giờ Đấu băng', () => {
    const d = after({
      unlockedZoneIds: ['zone1', 'zone2'],
      availableContractIds: ['k1', 'k2'],
      unlockedChallengeIds: ['c1'],
      arenaUnlocked: true,
    });
    expect(milestonesFrom(null, d, bossWin, mContent)).toEqual([
      { kind: 'contract', id: 'k1' },
      { kind: 'challenge', id: 'c1' },
      { kind: 'zone', id: 'zone2' },
    ]);
  });
  it('không bản chụp: chỉ mục đang mở theo derived; không có firstClear → rỗng', () => {
    expect(milestonesFrom(null, after(), bossWin, mContent)).toEqual([]);
    expect(milestonesFrom(null, after({ availableContractIds: ['k1'] }), report({ contentId: 'z1s2' }), mContent)).toEqual([]);
  });
  it('không bản chụp, màn thường (không phải boss) chỉ ra giấy theo requiresStageId', () => {
    const first = report({
      contentId: 'z1s1',
      granted: [{ txId: 'a', kind: 'firstClear', reward: { materials: 1, tokens: 0, unlockHeroes: [] } }],
    });
    expect(milestonesFrom(null, after({ availableContractIds: ['k1', 'k2'] }), first, mContent)).toEqual([
      { kind: 'contract', id: 'k2' },
    ]);
  });
  it('không bản chụp, arena / challenge → rỗng', () => {
    const w = report({
      mode: 'arena',
      contentId: 'b1',
      granted: [{ txId: 'a', kind: 'arenaFirstWin', reward: { materials: 1, tokens: 0, unlockHeroes: [] } }],
    });
    expect(milestonesFrom(null, after({ arenaUnlocked: true }), w, mContent)).toEqual([]);
  });
});

describe('milestoneRoute', () => {
  it('dẫn tới đúng nơi', () => {
    expect(milestoneRoute({ kind: 'zone', id: 'zone2' }, mContent)).toEqual({ name: 'campaign', stageId: 'z2s1' });
    expect(milestoneRoute({ kind: 'zone', id: 'none' }, mContent)).toEqual({ name: 'campaign' });
    expect(milestoneRoute({ kind: 'contract', id: 'k1' }, mContent)).toEqual({ name: 'contracts' });
    expect(milestoneRoute({ kind: 'challenge', id: 'c1' }, mContent)).toEqual({ name: 'contracts' });
    expect(milestoneRoute({ kind: 'arena', id: 'arena' }, mContent)).toEqual({ name: 'arena' });
    expect(milestoneRoute({ kind: 'stage', id: 'z2s1' }, mContent)).toEqual({ name: 'campaign', stageId: 'z2s1' });
  });
});

describe('rankView / backListTarget', () => {
  const ladder = [
    { id: 'b1', isPlayer: false, rank: 1 },
    { id: 'player', isPlayer: true, rank: 2 },
    { id: 'b2', isPlayer: false, rank: 3 },
  ] as unknown as ProfileDerived['ladder'];
  it('hạng hiện tại / tổng, hạng trước chỉ khi khác', () => {
    expect(rankView(ladder, null)).toEqual({ rank: 2, total: 3, before: null });
    expect(rankView(ladder, snap({ rank: 2 }))).toEqual({ rank: 2, total: 3, before: null });
    expect(rankView(ladder, snap({ rank: 3 }))).toEqual({ rank: 2, total: 3, before: 3 });
    expect(rankView([], null)).toBeNull();
  });
  it('nút chọn khác theo chế độ', () => {
    expect(backListTarget('arena')?.route).toEqual({ name: 'arena' });
    expect(backListTarget('challenge')?.route).toEqual({ name: 'contracts' });
    expect(backListTarget('stage')).toBeNull();
  });
});

describe('actionPlan (bảng 4.9)', () => {
  it('thắng, có màn kế: chính=next, phụ=home, ghost=đánh lại', () => {
    expect(actionPlan(win, 'z1s2', false)).toEqual({ primary: 'next', secondaryHome: true, ghostReplay: true, ghostBackList: false });
  });
  it('thắng giữa hướng dẫn hoặc không có màn kế: chính=home, không có nút phụ', () => {
    expect(actionPlan(win, 'z1s2', true)).toEqual({ primary: 'home', secondaryHome: false, ghostReplay: true, ghostBackList: false });
    expect(actionPlan(win, null, false).secondaryHome).toBe(false);
  });
  it('thua/hoà: chính=replay (không lặp ghost đánh lại), phụ=home', () => {
    expect(actionPlan(loss, null, false)).toEqual({ primary: 'replay', secondaryHome: true, ghostReplay: false, ghostBackList: false });
    expect(actionPlan(draw, null, false).primary).toBe('replay');
  });
  it('arena/thử thách có ghost về danh sách', () => {
    expect(actionPlan(arenaLoss, null, false).ghostBackList).toBe(true);
    const arenaWin = report({ mode: 'arena', contentId: 'b1' });
    expect(actionPlan(arenaWin, null, false)).toEqual({ primary: 'home', secondaryHome: false, ghostReplay: true, ghostBackList: true });
  });
  it('vừa xong chiến dịch: chỉ hồi kết + về bến cảng', () => {
    const done = report({ campaignJustCompleted: true });
    expect(actionPlan(done, 'z1s2', false)).toEqual({ primary: 'ending', secondaryHome: true, ghostReplay: false, ghostBackList: false });
  });
});

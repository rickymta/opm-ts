import { describe, expect, it } from 'vitest';
import type { ContentIndex } from '../../../../state/types';
import type { ProfileView } from '../../../../contracts/api';
import type { ChallengeDef, ContractDef, EnemyDef } from '../../../../contracts/content';
import { challengeFacts, challengeState, contractState, isRetryableCode, tokensShort, waveUnits,
  sortContracts, sortChallenges, signedCount, clearedChallengeCount, tokenSources } from './logic';

function challenge(partial: Partial<ChallengeDef>): ChallengeDef {
  return {
    id: 'c1',
    kind: 'survival',
    nameKey: 'n',
    descKey: 'd',
    ruleKey: 'r',
    requiresStageId: null,
    waves: [],
    objective: {},
    maxAllyUnits: 3,
    recommendedLevel: 5,
    enemyPolicy: null,
    ...partial,
  } as ChallengeDef;
}

describe('contractState', () => {
  it('ưu tiên đã ký, rồi có thể ký, còn lại khoá', () => {
    expect(contractState('a', ['a'], ['a'])).toBe('signed');
    expect(contractState('a', [], ['a'])).toBe('available');
    expect(contractState('a', [], [])).toBe('locked');
    expect(contractState('b', ['a'], ['a'])).toBe('locked');
  });
});

describe('challengeState', () => {
  it('theo danh sách đã mở', () => {
    expect(challengeState('x', ['x'])).toBe('open');
    expect(challengeState('x', [])).toBe('locked');
  });
});

describe('tokensShort', () => {
  it('không âm', () => {
    expect(tokensShort(5, 2)).toBe(3);
    expect(tokensShort(5, 5)).toBe(0);
    expect(tokensShort(5, 9)).toBe(0);
  });
});

describe('challengeFacts', () => {
  it('thử thách sống sót', () => {
    const f = challengeFacts(challenge({ objective: { surviveRounds: 8 }, waves: [[], []] }));
    expect(f).toEqual({ surviveRounds: 8, device: null, maxAllyUnits: 3, waveCount: 2 });
  });
  it('thử thách bảo vệ, null coi như vắng', () => {
    const f = challengeFacts(
      challenge({ objective: { surviveRounds: null, protectTag: 'device' }, device: { enemyId: 'may_phat', slot: 4, level: 3 } }),
    );
    expect(f.surviveRounds).toBeNull();
    expect(f.device).toEqual({ enemyId: 'may_phat', slot: 4, level: 3 });
  });
  it('thiết bị không có enemyId → null', () => {
    const f = challengeFacts(challenge({ device: { enemyId: null, slot: 4, level: 3 } }));
    expect(f.device).toBeNull();
  });
});

describe('waveUnits', () => {
  const enemies = { boss: { isBoss: true }, lt: { isBoss: null } } as unknown as Record<string, EnemyDef>;
  it('gắn cờ boss, đợt thiếu → rỗng', () => {
    const units = waveUnits(
      [
        { enemyId: 'boss' as never, slot: 1, level: 7 },
        { enemyId: 'lt' as never, slot: 3, level: 5 },
        { enemyId: 'lạ' as never, slot: 4, level: 2 },
      ],
      enemies,
    );
    expect(units.map((u) => u.boss)).toEqual([true, false, false]);
    expect(units[0]).toEqual({ slot: 1, defId: 'boss', level: 7, boss: true });
    expect(waveUnits(undefined, enemies)).toEqual([]);
  });
});

describe('isRetryableCode', () => {
  it('nhận diện nhóm thử lại', () => {
    expect(isRetryableCode('network')).toBe(true);
    expect(isRetryableCode('notEnoughTokens')).toBe(false);
  });
});

const ct = (id: string): ContractDef => ({ id }) as ContractDef;

describe('sortContracts', () => {
  it('ký được → khoá → đã ký, ổn định', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map(ct);
    const sorted = sortContracts(list, ['a', 'd'], ['c', 'e']);
    expect(sorted.map((c) => c.id)).toEqual(['c', 'e', 'b', 'a', 'd']);
  });
});

describe('sortChallenges', () => {
  it('mở chưa qua → mở đã qua → khoá', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => challenge({ id }));
    const clears = (id: string): number => (id === 'a' || id === 'c' ? 2 : 0);
    const sorted = sortChallenges(list, ['a', 'b', 'c'], clears);
    expect(sorted.map((c) => c.id)).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('đếm tiến độ', () => {
  it('chỉ tính mục trong catalog', () => {
    expect(signedCount([ct('a'), ct('b')], ['a', 'zz'])).toBe(1);
    const cs = [challenge({ id: 'x' }), challenge({ id: 'y' })];
    expect(clearedChallengeCount(cs, (id) => (id === 'y' ? 1 : 0))).toBe(1);
  });
});

describe('tokenSources', () => {
  const reward = (tokens: number) => ({ materials: 0, tokens, unlockHeroes: [] });
  const content = {
    catalog: {
      stages: [
        { id: 's1', firstClearReward: reward(1) },
        { id: 's2', firstClearReward: reward(0) },
        { id: 's3', firstClearReward: reward(2) },
        { id: 's4', firstClearReward: reward(3) },
      ],
      challenges: [
        { id: 'c1', firstClearReward: reward(2) },
        { id: 'c2', firstClearReward: reward(2) },
        { id: 'c3', firstClearReward: reward(0) },
      ],
    },
  } as unknown as Pick<ContentIndex, 'catalog'>;
  const view = (claimedTx: string[], next: string | null): Pick<ProfileView, 'profile' | 'derived'> =>
    ({
      profile: { claimedTx },
      derived: {
        unlockedStageIds: ['s1', 's2', 's3'],
        unlockedChallengeIds: ['c1', 'c3'],
        nextStageId: next,
      },
    }) as unknown as Pick<ProfileView, 'profile' | 'derived'>;

  it('màn kế tiếp đứng đầu, sau đó thử thách; bỏ mục đã nhận/khoá/không có Hải Lệnh', () => {
    const list = tokenSources(content, view(['stage:s1:first'], 's3'));
    expect(list).toEqual([
      { kind: 'stage', stageId: 's3', tokens: 2 },
      { kind: 'challenge', challengeId: 'c1', tokens: 2 },
    ]);
  });
  it('giữ thứ tự catalog khi không có màn kế', () => {
    const list = tokenSources(content, view([], null));
    expect(list.map((s) => (s.kind === 'stage' ? s.stageId : s.challengeId))).toEqual(['s1', 's3', 'c1']);
  });
  it('hết nguồn → rỗng', () => {
    expect(tokenSources(content, view(['stage:s1:first', 'stage:s3:first', 'challenge:c1:first'], null))).toEqual([]);
  });
});

import { challengePortrait, initialChallengeId, initialContractId, initialTab, parseTab, pickValid, stepIndex } from './logic';

describe('chọn sẵn (4.10)', () => {
  const cs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('tab: có giấy sẵn sàng → Giấy chiêu mộ, không → Thử thách', () => {
    expect(initialTab(cs, [], ['b'])).toBe('contracts');
    expect(initialTab(cs, ['b'], ['b'])).toBe('challenges');
    expect(initialTab(cs, [], [])).toBe('challenges');
    expect(initialTab([], [], [])).toBe('challenges');
  });
  it('giấy: sẵn sàng đầu tiên, không có thì mục đầu, rỗng → null', () => {
    expect(initialContractId(cs, [], ['b', 'c'])).toBe('b');
    expect(initialContractId(cs, ['a'], [])).toBe('a');
    expect(initialContractId([], [], [])).toBeNull();
  });
  it('thử thách: mở chưa qua đầu tiên, không có thì mục đầu', () => {
    const clears = (id: string): number => (id === 'a' ? 2 : 0);
    expect(initialChallengeId(cs, ['a', 'b'], clears)).toBe('b');
    expect(initialChallengeId(cs, ['a'], clears)).toBe('a');
    expect(initialChallengeId(cs, [], clears)).toBe('a');
    expect(initialChallengeId([], [], clears)).toBeNull();
  });
  it('pickValid / parseTab / stepIndex', () => {
    expect(pickValid(['a', 'b'], 'b')).toBe('b');
    expect(pickValid(['a'], 'z')).toBeNull();
    expect(pickValid(['a'], null)).toBeNull();
    expect(parseTab('challenges')).toBe('challenges');
    expect(parseTab('x')).toBeNull();
    expect(stepIndex(3, 0, -1)).toBe(0);
    expect(stepIndex(3, 2, 1)).toBe(2);
    expect(stepIndex(3, 0, 1)).toBe(1);
    expect(stepIndex(3, -1, 1)).toBe(0);
    expect(stepIndex(0, 0, 1)).toBe(-1);
  });
  it('chân dung thử thách: Đèn Hiệu → boss đợt 1 → đơn vị đầu', () => {
    const enemies = { e1: { isBoss: false }, e2: { isBoss: true } } as unknown as Record<string, EnemyDef>;
    const wave = [{ slot: 0, enemyId: 'e1', level: 1 }, { slot: 1, enemyId: 'e2', level: 1 }];
    expect(challengePortrait({ device: { enemyId: 'd', slot: 4, level: 1 }, waves: [wave] } as unknown as ChallengeDef, enemies))
      .toEqual({ defId: 'd', side: 'ally', boss: false });
    expect(challengePortrait({ device: undefined, waves: [wave] } as unknown as ChallengeDef, enemies))
      .toEqual({ defId: 'e2', side: 'enemy', boss: true });
    expect(challengePortrait({ device: undefined, waves: [[wave[0]]] } as unknown as ChallengeDef, enemies))
      .toEqual({ defId: 'e1', side: 'enemy', boss: false });
    expect(challengePortrait({ device: undefined, waves: [] } as unknown as ChallengeDef, enemies)).toBeNull();
  });
});

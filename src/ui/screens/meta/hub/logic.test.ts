import { describe, expect, it } from 'vitest';
import type { ProfileView } from '../../../../contracts/api';
import type { StageDef, ZoneDef } from '../../../../contracts/content';
import type { TutorialStep } from '../../../../contracts/profile';
import type { ContentIndex } from '../../../../state/types';
import {
  afterCampaignSuggestion,
  formationEditRoute,
  formationUnits,
  hubObjectives,
  rosterCounts,
  hubMainAction,
  factionPrompt,
  levelUpReadyCount,
  needsIntro,
  openChallengeIds,
  tutorialCard,
  zoneSummaries,
  zoneTargetStage,
} from './logic';

const reward = (unlockHeroes: string[] = []) => ({ materials: 10, tokens: 1, unlockHeroes });

function stage(id: string, zoneId: string, index: number, extra: Partial<StageDef> = {}): StageDef {
  return {
    id,
    zoneId,
    index,
    firstClearReward: reward(),
    ...extra,
  } as unknown as StageDef;
}

const stages: StageDef[] = [
  stage('z1s1', 'z1', 1, { tutorial: true, firstClearReward: reward(['canh_vit']) as StageDef['firstClearReward'] }),
  stage('z1s2', 'z1', 2),
  stage('z2s1', 'z2', 1),
];
const zones = [
  { id: 'z2', index: 2, nameKey: 'zone.z2.name', stageIds: ['z2s1'] },
  { id: 'z1', index: 1, nameKey: 'zone.z1.name', stageIds: ['z1s1', 'z1s2'] },
] as unknown as ZoneDef[];

const content = { catalog: { stages, zones } } as unknown as ContentIndex;

function view(over: {
  tutorial?: TutorialStep;
  nextStageId?: string | null;
  complete?: boolean;
  seen?: boolean;
  clears?: Record<string, number>;
  zonesOpen?: string[];
  activeBattleId?: string | null;
}): ProfileView {
  const stagesProgress: Record<string, { clears: number; bestRounds: number }> = {};
  for (const [id, clears] of Object.entries(over.clears ?? {})) stagesProgress[id] = { clears, bestRounds: 3 };
  return {
    user: { username: 'u' },
    activeBattleId: over.activeBattleId ?? null,
    profile: {
      tutorial: over.tutorial ?? 'done',
      endingSeen: over.seen ?? false,
      stages: stagesProgress,
      roster: {},
    },
    derived: {
      nextStageId: over.nextStageId === undefined ? 'z1s2' : over.nextStageId,
      campaignComplete: over.complete ?? false,
      unlockedZoneIds: over.zonesOpen ?? ['z1'],
    },
  } as unknown as ProfileView;
}

describe('tutorialCard', () => {
  it('done → không có thẻ', () => {
    expect(tutorialCard(view({ tutorial: 'done' }), content)).toBeNull();
  });
  it('battle → formation tới màn kế', () => {
    const card = tutorialCard(view({ tutorial: 'battle', nextStageId: 'z1s1' }), content);
    expect(card?.route).toEqual({ name: 'formation', mode: 'stage', contentId: 'z1s1' });
    expect(card?.heroIds).toEqual([]);
  });
  it('battle không có nextStageId → màn hướng dẫn', () => {
    const card = tutorialCard(view({ tutorial: 'battle', nextStageId: null }), content);
    expect(card?.route).toEqual({ name: 'formation', mode: 'stage', contentId: 'z1s1' });
  });
  it('reward → nhân vật mới từ màn hướng dẫn, không có route', () => {
    const card = tutorialCard(view({ tutorial: 'reward' }), content);
    expect(card?.heroIds).toEqual(['canh_vit']);
    expect(card?.stageId).toBe('z1s1');
    expect(card?.route).toBeNull();
  });
  it('recruit → formation + nhân vật mới', () => {
    const card = tutorialCard(view({ tutorial: 'recruit' }), content);
    expect(card?.heroIds).toEqual(['canh_vit']);
    expect(card?.route).toEqual({ name: 'formation', mode: 'stage', contentId: 'z1s2' });
  });
  it('levelUp → roster', () => {
    expect(tutorialCard(view({ tutorial: 'levelUp' }), content)?.route).toEqual({ name: 'roster' });
  });
  it('nextBattle → campaign có/không stageId', () => {
    expect(tutorialCard(view({ tutorial: 'nextBattle' }), content)?.route).toEqual({
      name: 'campaign',
      stageId: 'z1s2',
    });
    expect(tutorialCard(view({ tutorial: 'nextBattle', nextStageId: null }), content)?.route).toEqual({
      name: 'campaign',
    });
  });
  it('không có màn nào → về campaign', () => {
    const empty = { catalog: { stages: [], zones: [] } } as unknown as ContentIndex;
    expect(tutorialCard(view({ tutorial: 'battle', nextStageId: null }), empty)?.route).toEqual({ name: 'campaign' });
  });
});

describe('tutorialCard khi có trận dở', () => {
  it('battle / recruit / nextBattle bị ẩn', () => {
    for (const tutorial of ['battle', 'recruit', 'nextBattle'] as const) {
      expect(tutorialCard(view({ tutorial, activeBattleId: 'b1' }), content)).toBeNull();
    }
  });
  it('reward / levelUp vẫn hiện', () => {
    expect(tutorialCard(view({ tutorial: 'reward', activeBattleId: 'b1' }), content)?.step).toBe('reward');
    expect(tutorialCard(view({ tutorial: 'levelUp', activeBattleId: 'b1' }), content)?.step).toBe('levelUp');
  });
});

describe('zoneSummaries', () => {
  it('khu 0 màn → không bao giờ "cleared"', () => {
    const emptyZone = { id: 'z3', index: 3, nameKey: 'zone.z3.name', stageIds: [] } as unknown as ZoneDef;
    const c = { catalog: { stages, zones: [emptyZone] } } as unknown as ContentIndex;
    expect(zoneSummaries(c, view({ zonesOpen: ['z3'] }))[0]).toMatchObject({ cleared: 0, total: 0, status: 'open' });
    expect(zoneSummaries(c, view({ zonesOpen: [] }))[0]).toMatchObject({ total: 0, status: 'locked' });
  });
  it('sắp theo index, đếm màn đã qua, trạng thái', () => {
    const list = zoneSummaries(content, view({ clears: { z1s1: 2, z1s2: 1 }, zonesOpen: ['z1', 'z2'] }));
    expect(list.map((z) => z.zoneId)).toEqual(['z1', 'z2']);
    expect(list[0]).toMatchObject({ cleared: 2, total: 2, status: 'cleared' });
    expect(list[1]).toMatchObject({ cleared: 0, total: 1, status: 'open' });
  });
  it('khu chưa mở → locked', () => {
    const list = zoneSummaries(content, view({ clears: { z1s1: 1 } }));
    expect(list[0]).toMatchObject({ cleared: 1, status: 'open' });
    expect(list[1]?.status).toBe('locked');
  });
});

describe('formationUnits', () => {
  it('bỏ ô trống, lấy cấp từ roster', () => {
    const units = formationUnits(['de_chan', null, null, 'va_mach', null, null], {
      de_chan: { level: 3 },
    });
    expect(units).toEqual([
      { slot: 0, defId: 'de_chan', level: 3 },
      { slot: 3, defId: 'va_mach', level: undefined },
    ]);
  });
});

describe('hubMainAction', () => {
  it('có màn kế → stage', () => {
    expect(hubMainAction(view({ nextStageId: 'z1s2' }))).toEqual({ kind: 'stage', stageId: 'z1s2' });
  });
  it('hoàn tất chưa xem → ending seen=false', () => {
    expect(hubMainAction(view({ nextStageId: null, complete: true }))).toEqual({ kind: 'ending', seen: false });
  });
  it('hoàn tất đã xem', () => {
    expect(hubMainAction(view({ nextStageId: null, complete: true, seen: true }))).toEqual({
      kind: 'ending',
      seen: true,
    });
  });
  it('không gì cả → none', () => {
    expect(hubMainAction(view({ nextStageId: null }))).toEqual({ kind: 'none' });
  });
});

function extView(over: {
  unlockedStages?: string[];
  clears?: Record<string, number>;
  challenges?: string[];
  challengeClears?: Record<string, number>;
  arena?: boolean;
  levelUp?: Record<string, { ok: boolean }>;
}): ProfileView {
  const stagesProgress: Record<string, { clears: number; bestRounds: number }> = {};
  for (const [id, clears] of Object.entries(over.clears ?? {})) stagesProgress[id] = { clears, bestRounds: 3 };
  const challenges: Record<string, { clears: number; bestRounds: number }> = {};
  for (const [id, clears] of Object.entries(over.challengeClears ?? {})) challenges[id] = { clears, bestRounds: 3 };
  return {
    profile: { stages: stagesProgress, challenges },
    derived: {
      unlockedStageIds: over.unlockedStages ?? [],
      unlockedChallengeIds: over.challenges ?? [],
      arenaUnlocked: over.arena ?? false,
      levelUp: over.levelUp ?? {},
    },
  } as unknown as ProfileView;
}

const bossContent = {
  catalog: {
    stages: [
      stage('z1s1', 'z1', 1),
      stage('z1s2', 'z1', 2),
      stage('z1s3', 'z1', 3, { isBoss: true }),
      stage('z1s4', 'z1', 4),
    ],
    zones: [],
  },
} as unknown as ContentIndex;
const zone1 = { id: 'z1', index: 1, nameKey: 'k', stageIds: ['z1s1', 'z1s2', 'z1s3', 'z1s4'] } as unknown as ZoneDef;

describe('zoneTargetStage', () => {
  it('màn chưa qua đầu tiên có trong danh sách mở', () => {
    const v = extView({ unlockedStages: ['z1s1', 'z1s2'], clears: { z1s1: 1 } });
    expect(zoneTargetStage(zone1, bossContent, v)).toBe('z1s2');
  });
  it('bỏ qua màn chưa mở', () => {
    expect(zoneTargetStage(zone1, bossContent, extView({ unlockedStages: ['z1s3'] }))).toBe('z1s3');
  });
  it('đã giành hết → màn boss', () => {
    const clears = { z1s1: 1, z1s2: 1, z1s3: 1, z1s4: 1 };
    const v = extView({ unlockedStages: Object.keys(clears), clears });
    expect(zoneTargetStage(zone1, bossContent, v)).toBe('z1s3');
  });
  it('không có cờ boss → màn cuối', () => {
    const plain = { catalog: { stages: [stage('a', 'z', 1), stage('b', 'z', 2)], zones: [] } } as unknown as ContentIndex;
    const z = { id: 'z', index: 1, nameKey: 'k', stageIds: ['a', 'b'] } as unknown as ZoneDef;
    const v = extView({ unlockedStages: ['a', 'b'], clears: { a: 1, b: 1 } });
    expect(zoneTargetStage(z, plain, v)).toBe('b');
  });
  it('zoneSummaries: khu khoá không có màn đích', () => {
    const list = zoneSummaries(content, view({ zonesOpen: ['z1'] }));
    expect(list[1]?.targetStageId).toBeNull();
    expect(list[0]?.targetStageId).not.toBeNull();
  });
});

describe('thử thách / nâng cấp / gợi ý sau chiến dịch', () => {
  it('openChallengeIds loại thử thách đã qua', () => {
    const v = extView({ challenges: ['a', 'b', 'c'], challengeClears: { b: 2, c: 0 } });
    expect(openChallengeIds(v)).toEqual(['a', 'c']);
  });
  it('levelUpReadyCount đếm ok', () => {
    expect(levelUpReadyCount(extView({ levelUp: { x: { ok: true }, y: { ok: false }, z: { ok: true } } }))).toBe(2);
    expect(levelUpReadyCount(extView({}))).toBe(0);
  });
  it('afterCampaignSuggestion ưu tiên thử thách, rồi Đấu băng, rồi none', () => {
    expect(afterCampaignSuggestion(extView({ challenges: ['a'], arena: true }))).toEqual({ kind: 'challenges', count: 1 });
    expect(afterCampaignSuggestion(extView({ challenges: ['a'], challengeClears: { a: 1 }, arena: true }))).toEqual({
      kind: 'arena',
    });
    expect(afterCampaignSuggestion(extView({}))).toEqual({ kind: 'none' });
  });
});

describe('needsIntro / factionPrompt', () => {
  const v = (onboarding: string, cleared: number, activeBattleId: string | null = null) =>
    ({
      profile: { onboarding },
      derived: { campaignProgress: { cleared, total: 12 } },
      activeBattleId,
    }) as unknown as ProfileView;

  it('needsIntro: chỉ hồ sơ mới chưa xong mở đầu, không trận dở', () => {
    expect(needsIntro(v('faction', 0))).toBe(true);
    expect(needsIntro(v('common', 0))).toBe(true);
    expect(needsIntro(v('mentor', 0))).toBe(true);
    expect(needsIntro(v('done', 0))).toBe(false);
    expect(needsIntro(v('faction', 2))).toBe(false);
    expect(needsIntro(v('faction', 0, 'b1'))).toBe(false);
  });
  it('factionPrompt: hồ sơ cũ có tiến độ', () => {
    expect(factionPrompt(v('faction', 2))).toBe('choose');
    expect(factionPrompt(v('mentor', 2))).toBe('greet');
    expect(factionPrompt(v('done', 2))).toBeNull();
    expect(factionPrompt(v('common', 2))).toBeNull();
    expect(factionPrompt(v('faction', 0))).toBeNull();
  });
});

describe('hubObjectives / formationEditRoute (4.3)', () => {
  it('formationEditRoute: có màn kế → màn bố trí; không → roster', () => {
    const base = { derived: { nextStageId: 'z1s2' } } as unknown as ProfileView;
    expect(formationEditRoute(base)).toEqual({ name: 'formation', mode: 'stage', contentId: 'z1s2' });
    const none = { derived: { nextStageId: null } } as unknown as ProfileView;
    expect(formationEditRoute(none)).toEqual({ name: 'roster' });
  });

  it('rosterCounts đếm hồ sơ và nội dung', () => {
    const content = { heroes: { a: {}, b: {}, c: {} } } as unknown as ContentIndex;
    const view = { profile: { roster: { a: {}, b: {} } } } as unknown as ProfileView;
    expect(rosterCounts(content, view)).toEqual({ owned: 2, total: 3 });
  });

  it('hubObjectives: trận dở đứng đầu, màn kế vẫn có trong danh sách', () => {
    const content = { catalog: { stages: [] } } as unknown as ContentIndex;
    const view = {
      activeBattleId: 'b1',
      profile: { tutorial: 'done', onboarding: 'done', endingSeen: false },
      derived: { nextStageId: 'z1s2', campaignComplete: false, campaignProgress: { cleared: 1, total: 3 } },
    } as unknown as ProfileView;
    expect(hubObjectives(view, content).map((o) => o.kind)).toEqual(['battle', 'stage']);
  });

  it('hubObjectives: hồi kết chưa xem → ending; đã xem → gợi ý hoặc rỗng', () => {
    const content = { catalog: { stages: [] } } as unknown as ContentIndex;
    const mk = (seen: boolean, arena: boolean) =>
      ({
        activeBattleId: null,
        profile: { tutorial: 'done', onboarding: 'done', endingSeen: seen, challenges: {} },
        derived: {
          nextStageId: null,
          campaignComplete: true,
          arenaUnlocked: arena,
          unlockedChallengeIds: [],
          campaignProgress: { cleared: 3, total: 3 },
        },
      }) as unknown as ProfileView;
    expect(hubObjectives(mk(false, true), content).map((o) => o.kind)).toEqual(['ending']);
    expect(hubObjectives(mk(true, true), content).map((o) => o.kind)).toEqual(['suggestion']);
    expect(hubObjectives(mk(true, false), content)).toEqual([]);
  });

  it('hubObjectives: nhắc phe đứng trước thẻ hướng dẫn và màn kế', () => {
    const content = { catalog: { stages } } as unknown as ContentIndex;
    const view = {
      activeBattleId: null,
      profile: { tutorial: 'levelUp', onboarding: 'faction', endingSeen: false },
      derived: { nextStageId: 'z1s2', campaignComplete: false, campaignProgress: { cleared: 1, total: 3 } },
    } as unknown as ProfileView;
    expect(hubObjectives(view, content).map((o) => o.kind)).toEqual(['faction', 'tutorial', 'stage']);
  });
});

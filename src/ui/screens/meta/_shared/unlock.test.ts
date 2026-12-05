import { describe, expect, it } from 'vitest';
import type { ProfileView } from '../../../../contracts/api';
import type { StageDef, StageId, ZoneDef, ZoneId } from '../../../../contracts/content';
import type { ContentIndex } from '../../../../state/types';
import { lockTargetStage, requirementLockReason, stageLockReason, zoneLockReason } from './unlock';

const STAGE_IDS: StageId[] = ['z1s1', 'z1s2', 'z1s3', 'z1s4', 'z2s1', 'z2s2'];

function stage(id: StageId): StageDef {
  return { id, zoneId: id.startsWith('z1') ? 'ben_day_neo' : 'vuon_noi', index: Number(id.slice(-1)) } as StageDef;
}

const zones: ZoneDef[] = [
  { id: 'ben_day_neo', index: 1, stageIds: ['z1s1', 'z1s2', 'z1s3', 'z1s4'], bossId: 'cau_truc' } as ZoneDef,
  { id: 'vuon_noi', index: 2, stageIds: ['z2s1', 'z2s2'], bossId: 'tim_re' } as ZoneDef,
];

const content = {
  catalog: { stages: STAGE_IDS.map(stage), zones },
  stages: Object.fromEntries(STAGE_IDS.map((id) => [id, stage(id)])),
  zones: Object.fromEntries(zones.map((zone) => [zone.id, zone])),
} as unknown as ContentIndex;

function view(clearedIds: StageId[], unlockedStages: StageId[], unlockedZones: ZoneId[], next: StageId | null) {
  return {
    profile: { stages: Object.fromEntries(clearedIds.map((id) => [id, { clears: 1, bestRounds: 5 }])) },
    derived: { unlockedStageIds: unlockedStages, unlockedZoneIds: unlockedZones, nextStageId: next },
  } as unknown as Pick<ProfileView, 'profile' | 'derived'>;
}

describe('lý do khoá để hiển thị', () => {
  const fresh = view([], ['z1s1'], ['ben_day_neo'], 'z1s1');
  const mid = view(['z1s1', 'z1s2'], ['z1s1', 'z1s2', 'z1s3'], ['ben_day_neo'], 'z1s3');

  it('màn đang mở thì không có lý do khoá', () => {
    expect(stageLockReason('z1s1', content, fresh)).toBeNull();
    expect(stageLockReason('z1s3', content, mid)).toBeNull();
  });

  it('màn khoá: cần qua màn liền trước trong chiến dịch (kể cả qua ranh giới khu)', () => {
    expect(stageLockReason('z1s2', content, fresh)).toEqual({ kind: 'stage', stageId: 'z1s1' });
    expect(stageLockReason('z1s4', content, mid)).toEqual({ kind: 'stage', stageId: 'z1s3' });
    expect(stageLockReason('z2s1', content, mid)).toEqual({ kind: 'stage', stageId: 'z1s4' });
  });

  it('màn liền trước đã qua mà server vẫn khoá → câu chung, không bịa luật', () => {
    const odd = view(['z1s1'], ['z1s1'], ['ben_day_neo'], null);
    expect(stageLockReason('z1s2', content, odd)).toEqual({ kind: 'server' });
    expect(stageLockReason('khong_co', content, fresh)).toEqual({ kind: 'server' });
  });

  it('khu khoá: cần hạ boss ở màn cuối của khu trước', () => {
    expect(zoneLockReason('ben_day_neo', content, fresh)).toBeNull();
    expect(zoneLockReason('vuon_noi', content, mid)).toEqual({
      kind: 'boss',
      stageId: 'z1s4',
      bossId: 'cau_truc',
      zoneId: 'ben_day_neo',
    });
  });

  it('boss khu trước đã hạ mà khu vẫn khoá, hoặc khu lạ → câu chung', () => {
    const odd = view(['z1s1', 'z1s2', 'z1s3', 'z1s4'], ['z1s1', 'z1s2', 'z1s3', 'z1s4'], ['ben_day_neo'], null);
    expect(zoneLockReason('vuon_noi', content, odd)).toEqual({ kind: 'server' });
    expect(zoneLockReason('khu_la', content, fresh)).toEqual({ kind: 'server' });
  });

  it('nội dung có màn yêu cầu (chiêu mộ, thử thách)', () => {
    expect(requirementLockReason('z1s2', fresh)).toEqual({ kind: 'stage', stageId: 'z1s2' });
    expect(requirementLockReason('z1s2', mid)).toEqual({ kind: 'server' });
    expect(requirementLockReason(null, fresh)).toEqual({ kind: 'server' });
  });

  it('màn nên dẫn tới: màn yêu cầu nếu đang mở, không thì màn đang mở của server', () => {
    expect(lockTargetStage({ kind: 'stage', stageId: 'z1s3' }, mid)).toBe('z1s3');
    expect(lockTargetStage({ kind: 'stage', stageId: 'z1s4' }, mid)).toBe('z1s3');
    expect(lockTargetStage({ kind: 'server' }, mid)).toBe('z1s3');
    expect(lockTargetStage({ kind: 'server' }, view([], [], [], null))).toBeNull();
  });
});

import { useCallback, useEffect, useReducer } from 'react';
import type { BattleView } from '../../../contracts/api';
import type { BattleScene, BattleState, ContentIndex } from '../../../state/types';
import type { TutorialStep } from '../../../contracts/profile';
import type { MentorId } from '../../../state/mentor';
import { pickCoachStep, type CoachStep } from './coach';
import type { SelectionState } from './selection';

/** Trạng thái sống qua việc rời/vào lại màn trận (không lưu profile, không localStorage). */
const dismissedBattles = new Set<string>();
const acks = new Map<string, { cover: boolean; upcoming: boolean }>();

function ackFor(battleId: string): { cover: boolean; upcoming: boolean } {
  let a = acks.get(battleId);
  if (!a) {
    a = { cover: false, upcoming: false };
    acks.set(battleId, a);
  }
  return a;
}

export interface UseCoachArgs {
  battle: BattleState;
  view: BattleView | null;
  scene: BattleScene | null;
  content: ContentIndex;
  tutorial: TutorialStep;
  /** Từ phe đã lưu trên server: `mentorIdFor(profile.profile)`. */
  mentorId: MentorId;
  auto: boolean;
  locked: boolean;
  selection: SelectionState;
}

export interface CoachApi {
  step: CoachStep | null;
  next: () => void;
  skip: () => void;
}

export function useCoach(a: UseCoachArgs): CoachApi {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const { battle, view, scene, content, tutorial, mentorId, auto, locked, selection } = a;
  const battleId = battle.battleId;
  const tutorialStage = battle.mode === 'stage' && content.stages[battle.contentId ?? '']?.tutorial === true;
  const flags = battleId ? ackFor(battleId) : { cover: false, upcoming: false };

  const step = battleId
    ? pickCoachStep({
        mentorId,
        tutorial,
        tutorialStage,
        dismissed: dismissedBattles.has(battleId),
        auto,
        view,
        scene,
        log: battle.log,
        directory: battle.directory,
        waiting: locked,
        selection,
        skillKind: (id) => content.skill(id)?.kind,
        startEnergy: content.catalog.rules.startEnergy ?? 2,
        coverAck: flags.cover,
        upcomingAck: flags.upcoming,
      })
    : null;

  const autoAckCover = step?.autoAckCover === true;
  useEffect(() => {
    if (!battleId || !autoAckCover) return;
    ackFor(battleId).cover = true;
    bump();
  }, [battleId, autoAckCover]);

  const stepId = step?.id;
  const next = useCallback((): void => {
    if (!battleId) return;
    const f = ackFor(battleId);
    if (stepId === 'cover') f.cover = true;
    else if (stepId === 'upcoming') f.upcoming = true;
    bump();
  }, [battleId, stepId]);

  const skip = useCallback((): void => {
    if (!battleId) return;
    dismissedBattles.add(battleId);
    bump();
  }, [battleId]);

  return { step, next, skip };
}

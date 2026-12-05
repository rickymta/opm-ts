/**
 * Bộ điều khiển DUY NHẤT của màn Kết quả: báo cáo trận, bản chụp trước trận, về trạm khi không còn báo cáo,
 * âm thanh kết quả một lần, focus vào tiêu đề, kế hoạch nút và các mốc mới. Màn cũ (`ResultScreen`, điện thoại/dọc)
 * và cảnh sân khấu (`ResultScene`, ngang) dùng chung hook này; hai bên chỉ khác phần VẼ.
 */
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { BattleReport } from '../../../../contracts/profile';
import { sideStatRows } from '../_shared/format';
import type { SideStatRow } from '../_shared/format';
import { audio, navigate, t, useBattle, useContentIndex, useGame, useProfileView } from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { claimResultSound, clearPreBattle, readPreBattle } from '../_shared/preBattle';
import type { PreBattleSnapshot } from '../_shared/preBattle';
import { stageCode } from '../_shared/text';
import {
  actionPlan,
  backListTarget,
  contentTitle,
  isGuidedStep,
  milestonesFrom,
  nextStageAfter,
  outcomeView,
  rankView,
} from './logic';
import type { ActionPlan, ContentTitle, Milestone, OutcomeView, RankView } from './logic';
import type { ContentIndex } from '../../../../state/types';
import type { HeroDef } from '../../../../contracts/content';

export function titleText(title: ContentTitle, content: ContentIndex): string | null {
  if (!title) return null;
  switch (title.kind) {
    case 'stage':
      return t('result.contentStage', { code: stageCode(content, title.stage), name: t(title.stage.nameKey) });
    case 'challenge':
      return t(title.challenge.nameKey);
    case 'bot':
      return t(title.bot.nameKey);
  }
}

export function milestoneText(m: Milestone, content: ContentIndex): string {
  switch (m.kind) {
    case 'zone':
      return t('result.milestone.zone', { name: t(content.zones[m.id]?.nameKey ?? m.id) });
    case 'contract':
      return t('result.milestone.contract', { name: t(content.contracts[m.id]?.nameKey ?? m.id) });
    case 'challenge':
      return t('result.milestone.challenge', { name: t(content.challenges[m.id]?.nameKey ?? m.id) });
    case 'arena':
      return t('result.milestone.arena');
    case 'stage': {
      const stage = content.stages[m.id];
      return stage
        ? t('result.milestone.stage', { code: stageCode(content, stage), name: t(stage.nameKey) })
        : t('result.milestone.stageUnknown');
    }
  }
}

export interface ResultData {
  report: BattleReport;
  content: ContentIndex;
  outcome: OutcomeView;
  title: string | null;
  nextStageId: string | null;
  plan: ActionPlan;
  rows: SideStatRow[];
  delta: number;
  ratingIcon: IconName;
  ratingKey: string;
  currentRating: number;
  milestones: Milestone[];
  rank: RankView | null;
  backList: ReturnType<typeof backListTarget>;
  unlocked: HeroDef[];
  replayRoute: Route;
  /** Rời màn tới `route` (xoá bản chụp + báo cáo). */
  go: (route: Route) => void;
}

export interface ResultController {
  headingRef: RefObject<HTMLHeadingElement | null>;
  hasReport: boolean;
  /** null khi chưa có báo cáo (đang về trạm). */
  data: ResultData | null;
}

export function useResultController(): ResultController {
  const game = useGame();
  const battle = useBattle();
  const content = useContentIndex();
  const view = useProfileView();
  const current = battle.report;
  const leaving = useRef(false);
  const lastReport = useRef(current);
  if (current) lastReport.current = current;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasReport = current !== null;
  // Bản chụp trước trận: đọc một lần khi có báo cáo (rời màn sẽ xoá bản chụp trong bộ nhớ).
  const preBattle = useRef<PreBattleSnapshot | null | undefined>(undefined);
  if (preBattle.current === undefined && current) preBattle.current = readPreBattle(current.mode, current.contentId);

  // Tải lại trang → không còn báo cáo: về trạm.
  useEffect(() => {
    if (!current && !leaving.current) navigate({ name: 'hub' }, { replace: true });
  }, [current]);

  // Âm thanh kết quả: đúng một lần.
  useEffect(() => {
    if (current && claimResultSound(current.battleId)) audio.play(current.result.outcome);
  }, [current]);

  // Focus vào tiêu đề kết quả khi vào màn. Khung ứng dụng đưa focus về `main` ở effect cha (chạy sau), nên hoãn một nhịp.
  useEffect(() => {
    if (!hasReport) return undefined;
    const id = window.setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(id);
  }, [hasReport]);

  // Đang rời màn: báo cáo đã bị xoá khỏi store — vẫn vẽ khung cuối thay vì `null` (tránh nháy trắng).
  const report = current ?? lastReport.current;
  if (!report) return { headingRef, hasReport, data: null };

  const go = (route: Route): void => {
    leaving.current = true;
    clearPreBattle();
    navigate(route, { replace: true });
    game.battle.clearFinished();
  };

  const nextStageId = nextStageAfter(report, view.derived);
  const delta = report.ratingDelta;
  const data: ResultData = {
    report,
    content,
    outcome: outcomeView(report),
    title: titleText(contentTitle(report, content), content),
    nextStageId,
    plan: actionPlan(report, nextStageId, isGuidedStep(view.profile.tutorial)),
    rows: sideStatRows(report.stats),
    delta,
    ratingIcon: delta > 0 ? 'chevronUp' : delta < 0 ? 'chevronDown' : 'minus',
    ratingKey: delta > 0 ? 'result.rating.up' : delta < 0 ? 'result.rating.down' : 'result.rating.same',
    currentRating: view.profile.arena.rating,
    milestones: milestonesFrom(preBattle.current ?? null, view.derived, report, content),
    rank: report.mode === 'arena' ? rankView(view.derived.ladder, preBattle.current ?? null) : null,
    backList: backListTarget(report.mode),
    unlocked: report.unlockedHeroes.flatMap((id) => {
      const hero = content.heroes[id];
      return hero ? [hero] : [];
    }),
    replayRoute: { name: 'formation', mode: report.mode, contentId: report.contentId },
    go,
  };
  return { headingRef, hasReport, data };
}

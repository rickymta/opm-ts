/**
 * Logic dùng chung của Trạm Tiếp Tế (màn đáp ứng `SupplyScreen` + cảnh `SupplyScene`): số trong kho
 * chạy theo giờ server, nhận kho, mở rương hằng ngày và thông báo kết quả. Chỉ VẼ khác nhau ở hai nơi.
 * Mọi con số lấy từ `derived.supply` + giờ server (docs/DAC-TA-TRAM-TIEP-TE.md mục 5.4).
 */
import { useEffect, useRef, useState } from 'react';
import type { ProfileView } from '../../../../contracts/api';
import type { ContentIndex } from '../../../../state/types';
import { useServerNow } from '../../../../state/hooks';
import { formatNumber } from '../_shared/format';
import { audio, t, useContentIndex, useGame, usePending, usePrefs, useProfileView } from '../_shared/platform';
import type { Route } from '../_shared/platform';
import { errorText, stageCode } from '../_shared/text';
import { lockReasonText, lockTargetStage, requirementLockReason } from '../_shared/unlock';
import {
  collectGain, dailyAvailableAt, dailyGain, failureAction, fillLevel, formatDurationSpoken, formatHhMm, msUntilDaily,
  msUntilFull, storedAt,
} from './logic';
import type { CollectSnapshot, DailySnapshot } from './logic';

export interface SupplyOutcome {
  kind: 'ok' | 'error';
  text: string;
  /** Tăng mỗi lần, làm key để chạy lại hoạt ảnh. */
  seq: number;
  amount?: number;
}

export interface SupplyController {
  view: ProfileView;
  content: ContentIndex;
  motionReduced: boolean;
  unlocked: boolean;
  lockText: string;
  lockTarget: Route | null;
  lockGoLabel: string;
  stored: number;
  cap: number;
  rate: number;
  capHours: number;
  /** stored / cap, 0..1 (cap 0 → 0). */
  fill: number;
  fillLevel: 0 | 1 | 2 | 3 | 4 | 5;
  isFull: boolean;
  firstFill: boolean;
  fullInText: string | null;
  fullInSpoken: string | null;
  canCollect: boolean;
  collecting: boolean;
  collect(): Promise<void>;
  collectOutcome: SupplyOutcome | null;
  daily: {
    available: boolean;
    materials: number;
    tokens: number;
    nextInText: string | null;
    nextInSpoken: string | null;
    claiming: boolean;
    claim(): Promise<void>;
    outcome: SupplyOutcome | null;
  };
}

export function useSupplyController(): SupplyController {
  const game = useGame();
  const view = useProfileView();
  const content = useContentIndex();
  const prefs = usePrefs();
  const now = useServerNow(1000);
  const d = view.derived.supply;
  const { profile } = view;

  const collecting = usePending('collectSupply');
  const claiming = usePending('claimSupplyDaily');
  const [collectOutcome, setCollectOutcome] = useState<SupplyOutcome | null>(null);
  const [dailyOutcome, setDailyOutcome] = useState<SupplyOutcome | null>(null);
  const seq = useRef(0);
  const collectSnap = useRef<CollectSnapshot | null>(null);
  const dailySnap = useRef<DailySnapshot | null>(null);

  // Lượng đã nhận CHÍNH XÁC = chênh lệch Đồng Vàng giữa hai bản hồ sơ (server đẩy hub chạy nền, không dựa vào thứ tự 202/hub).
  const count = profile.supply.collectCount;
  const day = profile.supply.lastDailyDay;
  const materials = profile.resources.materials;
  const tokens = profile.resources.tokens;
  useEffect(() => {
    const snap = collectSnap.current;
    const amount = snap ? collectGain(snap, count, materials) : null;
    if (amount === null) return;
    collectSnap.current = null;
    seq.current += 1;
    setCollectOutcome({ kind: 'ok', text: t('supply.collectOk', { amount: formatNumber(amount) }), amount, seq: seq.current });
    audio.play('reward');
  }, [count, materials]);
  useEffect(() => {
    const snap = dailySnap.current;
    const gain = snap ? dailyGain(snap, day, materials, tokens) : null;
    if (!gain) return;
    dailySnap.current = null;
    const gotMaterials = gain.materials;
    const gotTokens = gain.tokens;
    seq.current += 1;
    setDailyOutcome({
      kind: 'ok',
      text: t('supply.daily.ok', { materials: formatNumber(gotMaterials), tokens: formatNumber(gotTokens) }),
      seq: seq.current,
      amount: gotMaterials,
    });
    audio.play('reward');
  }, [day, materials, tokens]);

  const unlocked = d.unlocked;
  const reason = requirementLockReason(d.requiredStageId, view);
  const lockText = lockReasonText(reason, content);
  const targetStageId = lockTargetStage(reason, view);
  const targetStage = targetStageId ? content.stages[targetStageId] : undefined;
  const lockTarget: Route | null = targetStageId ? { name: 'campaign', stageId: targetStageId } : null;
  const lockGoLabel = targetStage ? t('supply.locked.go', { code: stageCode(content, targetStage) }) : '';

  const stored = storedAt(d, now);
  const cap = d.capAmount;
  const isFull = cap > 0 && stored >= cap;
  const untilFull = isFull ? null : msUntilFull(d, now);
  const untilDaily = msUntilDaily(d, now);

  const failWith = (set: (o: SupplyOutcome) => void, code: Parameters<typeof errorText>[0]): void => {
    seq.current += 1;
    set({ kind: 'error', text: errorText(code), seq: seq.current });
  };

  const collect = async (): Promise<void> => {
    collectSnap.current = { count, materials };
    setCollectOutcome(null);
    const result = await game.commands.collectSupply();
    if (result.ok) return;
    collectSnap.current = null;
    const action = failureAction(result.code, 'supplyEmpty');
    // 'sync': đã nhận rồi (hoặc kho chưa kịp có gì) → lấy trạng thái thật, không báo lỗi.
    if (action === 'sync') void game.commands.sync();
    else if (action === 'show') failWith(setCollectOutcome, result.code);
  };

  const claim = async (): Promise<void> => {
    dailySnap.current = { day, materials, tokens };
    setDailyOutcome(null);
    const result = await game.commands.claimSupplyDaily();
    if (result.ok) return;
    dailySnap.current = null;
    const action = failureAction(result.code, 'supplyDailyClaimed');
    if (action === 'sync') void game.commands.sync();
    else if (action === 'show') failWith(setDailyOutcome, result.code);
  };

  return {
    view, content, motionReduced: prefs.motionReduced,
    unlocked, lockText, lockTarget, lockGoLabel,
    stored, cap, rate: d.ratePerHour, capHours: d.capHours,
    fill: cap > 0 ? Math.min(1, stored / cap) : 0,
    fillLevel: fillLevel(stored, cap),
    isFull,
    firstFill: unlocked && d.accrualStartAt === null,
    fullInText: untilFull === null ? null : formatHhMm(untilFull),
    fullInSpoken: untilFull === null ? null : formatDurationSpoken(untilFull),
    canCollect: unlocked && stored >= 1 && !collecting,
    collecting,
    collect,
    collectOutcome,
    daily: {
      available: dailyAvailableAt(d, now),
      materials: d.dailyCrate.materials,
      tokens: d.dailyCrate.tokens,
      nextInText: untilDaily === null ? null : formatHhMm(untilDaily),
      nextInSpoken: untilDaily === null ? null : formatDurationSpoken(untilDaily),
      claiming,
      claim,
      outcome: dailyOutcome,
    },
  };
}

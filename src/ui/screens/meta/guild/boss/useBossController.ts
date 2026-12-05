/**
 * Controller của tab BOSS BANG — một controller cho `BossScenePanel` và `BossScreenPanel`.
 * ĐÚNG LUẬT `requestId` (docs/DAC-TA-BANG-HOI.md 5.2, 6.4 "Luồng đánh"): sinh `requestId` MỖI LẦN bấm nút chính khi chưa có lượt đang chờ,
 * GIỮ NGUYÊN khi gửi lại (toast "Thử lại" của `gameCommands` gửi lại đúng closure; bấm lại sau lỗi mạng cũng dùng lại id),
 * chỉ bỏ đi khi `personal.lastRaid.requestId` khớp (kết quả về) hoặc server từ chối bằng lỗi nghiệp vụ.
 * `guildBossChanged` → toast `guild.boss.changed` + dòng báo cạnh nút (`bossChanged`, hết khi bấm đánh lại), không phải lỗi.
 * Thêm: lý do khoá (hết lượt / chưa có đội), đội ra trận, hộ vệ, khoảnh khắc boss gục + boss mới (`moment`), âm kết cục,
 * thưởng chờ nhận (nhận qua `claimGuildReward`, toast `guild.claim.ok`) và đếm ngược.
 */
import { useEffect, useRef, useState } from 'react';
import { useServerNow } from '../../../../../state/hooks';
import { audio, t, useGame, usePending, useProfileView } from '../../_shared/platform';
import { errorText, isRetryable } from '../../_shared/text';
import { formationEditRoute } from '../../hub/logic';
import { useGuildAction } from '../useGuildAction';
import { useGuildHall } from '../useGuildController';
import { formatDuration, msUntil, newRequestId } from '../logic';
import { bossReplaced, hpFraction, isHpLow, raidBlock, splitEscorts, teamUnits } from './logic';

/** Khoảnh khắc boss gục: băng rôn + boss mới hiện dần; tự tắt sau ngần này ms. */
const MOMENT_MS = 9_000;

export interface BossMoment {
  fellName: string;
  fellTier: number;
  killerName: string | null;
  nextName: string;
  nextTier: number;
}

export function useBossController() {
  const game = useGame();
  const ctx = useGuildHall();
  const { hall, personal, config, view } = ctx;
  const profile = useProfileView();
  const now = useServerNow(30_000);
  const raiding = usePending('raidGuildBoss');
  const action = useGuildAction();
  const claimAction = useGuildAction();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimedNote, setClaimedNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bossChanged, setBossChanged] = useState(false);
  const [moment, setMoment] = useState<BossMoment | null>(null);
  const requestId = useRef<string | null>(null);

  const nameOf = (bossId: string): string => {
    const def = config.bosses.find((b) => b.id === bossId);
    return def ? t(def.nameKey) : bossId;
  };

  const lastRaid = personal.lastRaid;
  useEffect(() => {
    if (requestId.current !== null && lastRaid?.requestId === requestId.current) requestId.current = null;
  }, [lastRaid]);

  // boss đổi khi đang xem (mình hoặc người khác kết liễu) → băng rôn + boss mới hiện dần
  const prevBossId = useRef<string | null>(hall.boss.id);
  const momentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bossId = hall.boss.id;
  useEffect(() => {
    const before = prevBossId.current;
    prevBossId.current = bossId;
    if (!bossReplaced(before, bossId)) return;
    const fell = game.guild.get().view?.hall?.boss.lastDefeated ?? null;
    const next = game.guild.get().view?.hall?.boss ?? null;
    if (!next) return;
    setMoment({
      fellName: fell ? nameOf(fell.bossId) : '',
      fellTier: fell?.tier ?? 0,
      killerName: fell?.killerName ?? null,
      nextName: nameOf(next.bossId),
      nextTier: next.tier,
    });
    setBossChanged(false);
    if (momentTimer.current !== null) clearTimeout(momentTimer.current);
    momentTimer.current = setTimeout(() => {
      momentTimer.current = null;
      setMoment(null);
    }, MOMENT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossId]);
  useEffect(() => () => {
    if (momentTimer.current !== null) clearTimeout(momentTimer.current);
  }, []);

  const raidsLeft = Math.max(0, personal.today.raidsMax - personal.today.raidsUsed);
  const campaign = profile.profile.formations.campaign;
  const team = teamUnits(campaign, profile.profile.roster);
  const block = raidBlock(raidsLeft, team.length);
  const resetMs = msUntil(view.nextDailyResetAt, now);
  const resetText = formatDuration(resetMs);
  const reason = block === 'noRaids'
    ? t('guild.boss.noRaids', { time: resetText })
    : block === 'needTeam'
      ? t('guild.boss.needTeam')
      : null;
  const bossDef = config.bosses.find((b) => b.id === hall.boss.bossId) ?? null;
  const inFlight = raiding || action.busy;

  return {
    ...ctx,
    boss: hall.boss,
    bossDef,
    bossName: bossDef ? t(bossDef.nameKey) : hall.boss.bossId,
    hpFraction: hpFraction(hall.boss.hpLeft, hall.boss.hpMax),
    hpLow: isHpLow(hall.boss.hpLeft, hall.boss.hpMax),
    escorts: bossDef ? splitEscorts(bossDef.escorts) : { left: [], right: [] },
    raidsLeft,
    resetText,
    team,
    teamPower: profile.derived.teamPower.campaign,
    teamRoute: formationEditRoute(profile),
    lastRaid,
    lastRaidBossName: lastRaid ? nameOf(lastRaid.bossId) : '',
    ranking: hall.boss.ranking,
    myRank: hall.boss.myRank,
    lastDefeatedText: hall.boss.lastDefeated
      ? t('guild.boss.lastDefeated', {
          boss: nameOf(hall.boss.lastDefeated.bossId),
          tier: hall.boss.lastDefeated.tier,
          name: hall.boss.lastDefeated.killerName ?? '—',
        })
      : null,
    reason,
    /** Boss vừa bị người khác hạ khi lượt của mình đang bay: báo cạnh nút, vẫn đánh lại được. */
    bossChanged,
    canRaid: reason === null && !inFlight,
    raiding: inFlight,
    moment,
    dismissMoment: () => {
      if (momentTimer.current !== null) clearTimeout(momentTimer.current);
      momentTimer.current = null;
      setMoment(null);
    },
    error,
    raid: async () => {
      if (reason !== null) return;
      setError(null);
      setBossChanged(false);
      if (requestId.current === null) requestId.current = newRequestId();
      const id = requestId.current;
      const result = await game.commands.raidGuildBoss(id);
      if (result.ok) {
        const landed = game.guild.get().view?.personal.lastRaid ?? null;
        if (landed?.requestId === id) requestId.current = null;
        audio.play(landed?.outcome === 'victory' ? 'victory' : landed?.outcome === 'draw' ? 'draw' : 'defeat');
      } else if (result.code === 'guildBossChanged') {
        requestId.current = null;
        setBossChanged(true);
        game.toasts.push({ kind: 'info', message: t('guild.boss.changed') });
      } else if (!isRetryable(result.code)) {
        requestId.current = null;
        setError(errorText(result.code));
      }
    },
    // ── thưởng chờ nhận (6.5) ──
    claimables: personal.claimables.map((c) => ({
      ...c,
      bossName: nameOf(c.bossId),
      expiresText: formatDuration(msUntil(c.expiresAt, now)),
      expired: msUntil(c.expiresAt, now) <= 0,
    })),
    claimingId,
    claimError: claimAction.error,
    /** Vừa nhận xong một thưởng: chữ xác nhận cạnh danh sách (thanh tài nguyên đã cập nhật qua hồ sơ). */
    claimedNote,
    claim: (id: string) => {
      if (claimingId !== null) return Promise.resolve();
      setClaimingId(id);
      setClaimedNote(false);
      return claimAction
        .run(() => game.commands.claimGuildReward(id), () => {
          setClaimedNote(true);
          game.toasts.push({ kind: 'success', message: t('guild.claim.ok') });
        })
        .then(() => undefined)
        .finally(() => setClaimingId(null));
    },
  };
}

export type BossController = ReturnType<typeof useBossController>;

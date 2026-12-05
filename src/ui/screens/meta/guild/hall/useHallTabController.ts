/**
 * Controller của tab SẢNH BANG (cờ phướn, bảng tin, thiết lập, góp quỹ, thưởng chờ nhận, "Hôm nay") — MỘT controller cho
 * `HallScenePanel` và `HallScreenPanel` (docs/DAC-TA-BANG-HOI.md 6.4–6.7). Mọi luật hiển thị nằm ở đây hoặc `hall/logic.ts`:
 * lỗi bảng tin tại chỗ, khoá nút góp quỹ, đếm ngược làm mới (`useServerNow(30000)`), toast + dấu hiệu lên cấp khi push về,
 * nút chính chuyển sang "Tới Boss bang" khi đã góp và còn lượt.
 */
import { useEffect, useRef, useState } from 'react';
import type { GuildDonationTier, GuildEmblemId } from '../../../../../contracts/guild';
import { useServerNow } from '../../../../../state/hooks';
import { claimableQuestCount, raidsLeft } from '../../../../../state/guildStore';
import { formatNumber } from '../../_shared/format';
import { t, useGame, useProfileView } from '../../_shared/platform';
import type { Route } from '../../_shared/platform';
import { useGuildAction } from '../useGuildAction';
import { useGuildHall } from '../useGuildController';
import { activityText, formatDuration, msUntil } from '../logic';
import { canEditSettings, canManage } from '../members/logic';
import { bossIsPrimary, checkMotto, checkNotice, donateBlock, levelFraction, shortOf } from './logic';
import { useOpenToggle } from './useOpenToggle';

const LEVEL_UP_FLASH_MS = 5000;

export interface HallClaimable {
  id: string;
  /** "{boss} bậc {tier} — {guild}" (chuỗi thuần). */
  title: string;
  contribution: number;
  materials: number;
  tokens: number;
  /** "Hết hạn sau {time}". */
  expiresText: string;
}

export function useHallTabController() {
  const game = useGame();
  const ctx = useGuildHall();
  const { hall, personal, config, view, role } = ctx;
  const now = useServerNow(30_000);
  const materials = useProfileView().profile.resources.materials;

  // ── góp quỹ ──
  const [pickedTier, setPickedTier] = useState<GuildDonationTier | null>(null);
  const donateAction = useGuildAction();
  const donatedToday = personal.today.donationTier !== null;
  const tier: GuildDonationTier = pickedTier ?? 'small';
  const def = config.donations.find((d) => d.tier === tier) ?? config.donations[0]!;
  const block = donateBlock(donatedToday, materials, def);
  const resetMs = msUntil(view.nextDailyResetAt, now);
  const resetText = formatDuration(resetMs);
  const tiers = config.donations.map((d) => ({
    tier: d.tier,
    name: t(`guild.donate.tier.${d.tier}`),
    cost: d.materials,
    costText: t('guild.donate.cost', { n: formatNumber(d.materials) }),
    gainText: t('guild.donate.gain', { xp: d.guildXp, ch: d.contribution }),
    short: shortOf(materials, d),
    shortText: t('guild.donate.short', { n: formatNumber(shortOf(materials, d)) }),
    selected: d.tier === tier,
    done: donatedToday && personal.today.donationTier === d.tier,
  }));

  // ── thưởng chờ nhận ──
  const claimAction = useGuildAction();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const bossName = (bossId: string): string => {
    const b = config.bosses.find((x) => x.id === bossId);
    return b ? t(b.nameKey) : bossId;
  };
  const claimables: HallClaimable[] = personal.claimables.map((c) => ({
    id: c.id,
    title: t('guild.claim.item', { boss: bossName(c.bossId), tier: c.tier, guild: c.guildName }),
    contribution: c.contribution,
    materials: c.materials,
    tokens: c.tokens,
    expiresText: t('guild.claim.expires', { time: formatDuration(msUntil(c.expiresAt, now)) }),
  }));

  // ── bảng tin ──
  const noticeAction = useGuildAction();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState('');
  const noticeCheck = checkNotice(noticeDraft, hall.notice, config.noticeMaxLength, config.noticeMaxLines);
  const noticeProblemText = noticeCheck.problem === 'length'
    ? t('guild.notice.error.length', { max: config.noticeMaxLength })
    : noticeCheck.problem === 'lines'
      ? t('guild.notice.error.lines', { lines: config.noticeMaxLines })
      : noticeCheck.problem === 'blocked'
        ? t('error.guildTextInvalid')
        : null;

  // ── thiết lập bang (mở/đóng: Thuyền trưởng + Phó bang; khẩu hiệu, huy hiệu: Thuyền trưởng) ──
  const openToggle = useOpenToggle();
  const settingsAction = useGuildAction();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mottoDraft, setMottoDraft] = useState('');
  const [emblemDraft, setEmblemDraft] = useState<GuildEmblemId>(hall.emblemId);
  const mottoCheck = checkMotto(mottoDraft, hall.motto, config.mottoMaxLength);
  const emblemChanged = emblemDraft !== hall.emblemId;
  const canSaveSettings = canEditSettings(role) && mottoCheck.problem === null && (mottoCheck.changed || emblemChanged);

  // ── lên cấp (push) ──
  const prevLevel = useRef(hall.level);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  useEffect(() => {
    if (hall.level > prevLevel.current) {
      game.toasts.push({ kind: 'success', message: t('guild.toast.levelUp', { level: hall.level }) });
      setLevelUp(hall.level);
    }
    prevLevel.current = hall.level;
  }, [hall.level, game]);
  useEffect(() => {
    if (levelUp === null) return undefined;
    const id = setTimeout(() => setLevelUp(null), LEVEL_UP_FLASH_MS);
    return () => clearTimeout(id);
  }, [levelUp]);

  // ── "Hôm nay" ──
  const left = raidsLeft(view);
  const claimableQuests = claimableQuestCount(view);
  const bossRoute: Route = { name: 'guild', tab: 'boss' };
  const questsRoute: Route = { name: 'guild', tab: 'quests' };
  const bossPrimary = bossIsPrimary(donatedToday, left);

  return {
    ...ctx,
    now,
    // banner
    xpText: hall.nextLevelXp === null
      ? t('guild.hall.xpMax', { xp: formatNumber(hall.xp) })
      : t('guild.hall.xp', { xp: formatNumber(hall.xp), next: formatNumber(hall.nextLevelXp) }),
    xpFraction: levelFraction(hall),
    levelUp,
    levelUpText: levelUp === null ? null : t('guild.toast.levelUp', { level: levelUp }),
    canManage: canManage(role),
    canEditSettings: canEditSettings(role),
    openToggle,
    // góp quỹ
    materials,
    materialsText: t('guild.donate.balance', { n: formatNumber(materials) }),
    tiers,
    tier,
    setTier: setPickedTier,
    donatedToday,
    donatedTier: personal.today.donationTier,
    donateBlock: block,
    canDonate: block === null,
    donating: donateAction.busy,
    donateError: donateAction.error,
    resetText,
    doneText: personal.today.donationTier
      ? t('guild.donate.done', { tier: t(`guild.donate.tier.${personal.today.donationTier}`), time: resetText })
      : null,
    shortText: block === 'short' ? t('guild.donate.short', { n: formatNumber(shortOf(materials, def)) }) : null,
    donate: () =>
      donateAction.run(
        () => game.commands.donateGuild(tier),
        () => game.toasts.push({ kind: 'success', message: t('guild.donate.ok', { ch: def.contribution }) }),
      ).then((result) => {
        // 5.2: bản lặp nhận "đã góp" mà view đã phản ánh đúng thì coi là xong.
        if (!result.ok && result.code === 'guildDonationLimit' && game.guild.get().view?.personal.today.donationTier != null) donateAction.clear();
        return result;
      }),
    // thưởng chờ nhận
    claimables,
    claimingId,
    claimError: claimAction.error,
    claim: async (id: string) => {
      setClaimingId(id);
      await claimAction.run(
        () => game.commands.claimGuildReward(id),
        () => game.toasts.push({ kind: 'success', message: t('guild.claim.ok') }),
      );
      setClaimingId(null);
    },
    // bảng tin
    noticeText: hall.notice,
    noticeEditedText: hall.noticeEditedBy
      ? t('guild.notice.edited', {
        name: hall.noticeEditedBy,
        time: hall.noticeEditedAt ? activityText(hall.noticeEditedAt, now) : '',
      }).replace(/ · $/, '')
      : null,
    noticeOpen,
    noticeDraft,
    setNoticeDraft,
    noticeCheck,
    noticeProblemText,
    noticeBusy: noticeAction.busy,
    noticeError: noticeAction.error,
    openNotice: () => {
      noticeAction.clear();
      setNoticeDraft(hall.notice);
      setNoticeOpen(true);
    },
    closeNotice: () => {
      if (!noticeAction.busy) setNoticeOpen(false);
    },
    saveNotice: () => {
      if (!noticeCheck.canSave) return Promise.resolve(null);
      return noticeAction.run(
        () => game.commands.updateGuildSettings({ notice: noticeCheck.text }),
        () => {
          setNoticeOpen(false);
          game.toasts.push({ kind: 'success', message: t('guild.notice.saved') });
        },
      );
    },
    // thiết lập
    settingsOpen,
    mottoDraft,
    setMottoDraft,
    mottoCheck,
    emblemDraft,
    setEmblemDraft,
    emblemIds: config.emblems,
    canSaveSettings,
    settingsBusy: settingsAction.busy,
    settingsError: settingsAction.error,
    openSettings: () => {
      settingsAction.clear();
      openToggle.clear();
      setMottoDraft(hall.motto);
      setEmblemDraft(hall.emblemId);
      setSettingsOpen(true);
    },
    closeSettings: () => {
      if (!settingsAction.busy) setSettingsOpen(false);
    },
    saveSettings: () => {
      if (!canSaveSettings) return Promise.resolve(null);
      return settingsAction.run(
        () => game.commands.updateGuildSettings({
          ...(mottoCheck.changed ? { motto: mottoCheck.text } : {}),
          ...(emblemChanged ? { emblemId: emblemDraft } : {}),
        }),
        () => {
          setSettingsOpen(false);
          game.toasts.push({ kind: 'success', message: t('guild.settings.saved') });
        },
      );
    },
    // hôm nay
    wallet: personal.contribution,
    walletText: formatNumber(personal.contribution),
    raidsText: t('guild.today.raids', { n: left, max: personal.today.raidsMax }),
    raidsLeft: left,
    questsText: t('guild.today.quests', { n: claimableQuests }),
    claimableQuests,
    guildTodayText: t('guild.today.guild', {
      donations: hall.today.donations, raids: hall.today.raids, damage: formatNumber(hall.today.damage),
    }),
    resetLine: t('guild.today.reset', { time: resetText }),
    bossRoute,
    questsRoute,
    bossPrimary,
  };
}

export type HallTabController = ReturnType<typeof useHallTabController>;

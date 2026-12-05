/**
 * Logic DUY NHẤT của cụm Thuỷ thủ đoàn: bộ lọc + danh sách, thông tin thẻ, nhớ vị trí cuộn, và toàn bộ trạng thái/hành động
 * của hồ sơ nhân vật (nâng cấp, chỉ số, so sánh, chuyển nhanh, nguồn mở khoá). Màn cũ (`RosterList`, `HeroScreen`,
 * điện thoại/dọc) và cảnh sân khấu (`RosterScene`, ngang) dùng chung; hai bên chỉ khác phần VẼ.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction, UIEvent } from 'react';
import type { LevelUpInfo } from '../../../../contracts/api';
import type { UnitRole } from '../../../../contracts/battle';
import type { HeroDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { audio, t, useContentIndex, useGame, usePending, useProfileView } from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { errorText, isRetryable } from '../_shared/text';
import { lockReasonText, requirementLockReason, stageLockReason } from '../_shared/unlock';
import {
  DEFAULT_FILTER,
  availableRoles,
  bestFarmStage,
  compareRows,
  deserializeFilter,
  filterHeroes,
  formationSlotOf,
  isFilterActive,
  levelUpView,
  serializeFilter,
  splitRoster,
  statRows,
  unlockSourceView,
} from './logic';
import type { RosterFilter } from './logic';

/** Khoá `sessionStorage` của bộ lọc — dùng chung giữa `#/roster` và `#/roster/<id>`. */
export const FILTER_KEY = 'tch.rosterFilter';

function loadFilter(validRoles: readonly string[]): RosterFilter {
  try {
    return deserializeFilter(window.sessionStorage.getItem(FILTER_KEY), validRoles);
  } catch {
    return { ...DEFAULT_FILTER };
  }
}

function saveFilter(filter: RosterFilter): void {
  try {
    if (isFilterActive(filter)) window.sessionStorage.setItem(FILTER_KEY, serializeFilter(filter));
    else window.sessionStorage.removeItem(FILTER_KEY);
  } catch {
    /* bỏ qua: lưu trạng thái lọc chỉ là tiện ích */
  }
}

export interface RosterModel {
  filter: RosterFilter;
  setFilter: Dispatch<SetStateAction<RosterFilter>>;
  roles: UnitRole[];
  owned: HeroDef[];
  missing: HeroDef[];
  /** Số thuỷ thủ đã có / tổng (không lọc). */
  ownedTotal: number;
  total: number;
  /** Số nâng cấp được / chưa có (không lọc) — dùng cho khối giữ chỗ. */
  upgradableTotal: number;
  missingTotal: number;
  shown: number;
}

/** Bộ lọc + danh sách đã lọc. Một chỗ giữ trạng thái cho cả danh sách lẫn phần thông báo quanh nó. */
export function useRosterModel(): RosterModel {
  const content = useContentIndex();
  const { profile, derived } = useProfileView();
  const heroes = content.catalog.heroes;
  const roles = availableRoles(heroes);
  const [filter, setFilter] = useState<RosterFilter>(() => loadFilter(roles));
  useEffect(() => {
    saveFilter(filter);
  }, [filter]);
  const { owned: ownedAll, missing: missingAll } = splitRoster(heroes, profile.roster);
  const levelUps: Readonly<Record<string, LevelUpInfo | undefined>> = derived.levelUp;
  const ctx = { text: (key: string): string => t(key), canLevel: (id: string): boolean => levelUps[id]?.ok === true };
  const owned = filterHeroes(ownedAll, filter, ctx);
  const missing = filterHeroes(missingAll, filter, ctx);
  return {
    filter,
    setFilter,
    roles,
    owned,
    missing,
    ownedTotal: ownedAll.length,
    total: heroes.length,
    upgradableTotal: ownedAll.filter((h) => levelUps[h.id]?.ok === true).length,
    missingTotal: missingAll.length,
    shown: owned.length + missing.length,
  };
}

export interface RosterCardView {
  level: number;
  canLevel: boolean;
  nextCost: number | null;
  inCampaign: boolean;
  inArena: boolean;
  isNew: boolean;
  /** Chỉ dẫn "nâng một cấp" (hướng dẫn đầu game) nhấp nháy ở thẻ nâng được. */
  pulse: boolean;
}

/** Thông tin hiển thị của một thẻ thuỷ thủ đã có (cấp, nâng được, giá, vị trí trong đội). */
export function useRosterCardView(): (hero: HeroDef) => RosterCardView {
  const { profile, derived } = useProfileView();
  const tutorial = profile.tutorial;
  const campaignSlots: readonly (string | null)[] = profile.formations.campaign;
  const arenaSlots: readonly (string | null)[] = profile.formations.arena;
  return (hero) => {
    const levelInfo = derived.levelUp[hero.id];
    const canLevel = levelInfo?.ok === true;
    const inCampaign = campaignSlots.includes(hero.id);
    return {
      level: profile.roster[hero.id]?.level ?? 1,
      canLevel,
      nextCost: levelInfo?.cost ?? null,
      inCampaign,
      inArena: arenaSlots.includes(hero.id),
      isNew: tutorial === 'recruit' && hero.unlock.type !== 'starter' && !inCampaign,
      pulse: canLevel && tutorial === 'levelUp',
    };
  };
}

// Vị trí cuộn của danh sách giữ qua các lần đổi route (RosterScreen ↔ HeroScreen dựng lại danh sách).
let savedListScroll = 0;
let savedStripScroll = 0;

/**
 * Khôi phục vị trí cuộn, rồi bảo đảm mục đang xem (`aria-current="page"` hoặc `data-current="true"`) nằm trong khung nhìn
 * (chỉ cuộn bên trong khung). `axis` 'x' cho dải ngang của cảnh sân khấu. Trả về `onScroll` để nhớ vị trí.
 */
export function useRosterListScroll(
  scrollRef: RefObject<HTMLDivElement | null>,
  currentHeroId: string | undefined,
  axis: 'x' | 'y' = 'y',
): (e: UIEvent<HTMLDivElement>) => void {
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const current = box.querySelector<HTMLElement>('[aria-current="page"], [data-current="true"]');
    if (axis === 'x') {
      box.scrollLeft = savedStripScroll;
      if (current && box.scrollWidth > box.clientWidth) {
        const left = current.offsetParent === box ? current.offsetLeft : current.offsetLeft - box.offsetLeft;
        if (left < box.scrollLeft) box.scrollLeft = left - 8;
        else if (left + current.offsetWidth > box.scrollLeft + box.clientWidth) {
          box.scrollLeft = left + current.offsetWidth - box.clientWidth + 8;
        }
      }
      return;
    }
    box.scrollTop = savedListScroll;
    if (current && box.scrollHeight > box.clientHeight) {
      // `offsetTop` tính theo `offsetParent`: khung cuộn có định vị thì tính thẳng, không thì trừ lệch khung.
      const top = current.offsetParent === box ? current.offsetTop : current.offsetTop - box.offsetTop;
      if (top < box.scrollTop) box.scrollTop = top;
      else if (top + current.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = top + current.offsetHeight - box.clientHeight;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHeroId]);
  return (e) => {
    if (axis === 'x') savedStripScroll = e.currentTarget.scrollLeft;
    else savedListScroll = e.currentTarget.scrollTop;
  };
}

/** Thuỷ thủ trước/sau (vòng quanh danh sách) của `heroId` — dùng cho nút chuyển nhanh. */
export function pagerHeroes(heroList: readonly HeroDef[], heroId: string): { prevHero?: HeroDef; nextHero?: HeroDef } {
  const heroIndex = heroList.findIndex((h) => h.id === heroId);
  const ok = heroList.length > 1 && heroIndex >= 0;
  return {
    prevHero: ok ? heroList[(heroIndex - 1 + heroList.length) % heroList.length] : undefined,
    nextHero: ok ? heroList[(heroIndex + 1) % heroList.length] : undefined,
  };
}

/** Chuỗi hiển thị một chỉ số (hoặc "—"). */
export function statValue(value: number | null): string {
  return value === null ? t('roster.stats.none') : formatNumber(value);
}

/** Toàn bộ trạng thái + hành động của hồ sơ một thuỷ thủ. `compareId` do màn giữ (còn nguyên khi đổi nhân vật). */
export function useHeroController(hero: HeroDef, compareId: string, focusName = true) {
  const content = useContentIndex();
  const profileView = useProfileView();
  const { profile, derived } = profileView;
  const { commands } = useGame();
  const pending = usePending('levelUp');
  const reasonId = useId();
  const nameId = useId();
  const compareSelectId = useId();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const nameRef = useRef<HTMLHeadingElement | null>(null);
  // Đổi thuỷ thủ (bấm mục danh sách / phân trang): focus vào tên, không bắt người dùng Tab lại qua danh sách.
  // Hoãn một nhịp để thắng bước đưa focus về `main` khi App đổi route.
  useEffect(() => {
    if (!focusName) return undefined;
    const id = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [hero.id, focusName]);

  const ownedEntry = profile.roster[hero.id];
  const owned = ownedEntry !== undefined;
  const level = ownedEntry?.level ?? 0;
  const maxLevel = content.catalog.balance.maxLevel;
  const materials = profile.resources.materials;
  const info = derived.levelUp[hero.id];
  const view = levelUpView(info, materials, level, maxLevel);
  const atMax = owned && level >= maxLevel;

  const currentStats = content.heroStats(hero.id, owned ? level : 1);
  const showNext = owned && level < maxLevel;
  const nextStats = showNext ? content.heroStats(hero.id, level + 1) : undefined;
  const rows = statRows(currentStats, nextStats);
  const hasNext = showNext && nextStats !== undefined;

  const source = unlockSourceView(hero, content);
  const slot = formationSlotOf(profile.formations.campaign, hero.id);

  const reasonText =
    view.reason === 'maxLevel'
      ? t('roster.levelup.reason.maxLevel')
      : view.reason === 'notEnoughMaterials'
        ? t('roster.levelup.reason.notEnoughMaterials', {
            cost: view.cost === null ? t('roster.unlock.unknownCost') : formatNumber(view.cost),
            have: formatNumber(materials),
            short: formatNumber(view.short),
          })
        : null;

  const farmStage = view.reason === 'notEnoughMaterials' ? bestFarmStage(content.catalog.stages, profile) : null;
  const repeatWin = content.catalog.balance.arena.repeatWinMaterials;

  const heroList = content.catalog.heroes;
  const { prevHero, nextHero } = pagerHeroes(heroList, hero.id);

  // Trạng thái hiện tại của nguồn mở (nhân vật chưa có).
  let sourceStatus: string | null = null;
  let sourceStatusIcon: IconName = 'lock';
  if (!owned && source.kind === 'contract') {
    if ((derived.availableContractIds as readonly string[]).includes(source.contractId)) {
      sourceStatus = t('roster.source.contractAvailable');
      sourceStatusIcon = 'unlock';
    } else if (source.contract) {
      sourceStatus = lockReasonText(requirementLockReason(source.contract.requiresStageId, profileView), content);
    }
  } else if (!owned && source.kind === 'stageReward') {
    const lock = stageLockReason(source.stageId, content, profileView);
    if (lock) sourceStatus = lockReasonText(lock, content);
  }

  const compareHero: HeroDef | undefined = compareId !== '' ? content.heroes[compareId] : undefined;
  const compareLevel = compareHero ? (profile.roster[compareHero.id]?.level ?? 1) : 1;
  const myCompareLevel = owned ? level : 1;
  const compareTable = compareHero
    ? compareRows(content.heroStats(hero.id, myCompareLevel), content.heroStats(compareHero.id, compareLevel))
    : [];

  const levelUp = async (): Promise<void> => {
    setError(null);
    setDone(false);
    const r = await commands.levelUp(hero.id);
    if (r.ok) {
      audio.play('levelUp');
      setDone(true);
    } else if (!isRetryable(r.code)) {
      setError(errorText(r.code));
    }
  };

  let unlockLink: { to: Route; label: string } | null = null;
  if (source.kind === 'stageReward') {
    unlockLink = { to: { name: 'campaign', stageId: source.stageId }, label: t('roster.source.goStage') };
  } else if (source.kind === 'contract') {
    unlockLink = { to: { name: 'contracts' }, label: t('roster.source.goContract') };
  }

  const rowIcon: IconName = hero.recommendedRow === 'front' ? 'shield' : 'target';
  const rowLabel = hero.recommendedRow === 'front' ? t('roster.hero.rowFront') : t('roster.hero.rowBack');

  return {
    content, profile, derived, pending, reasonId, nameId, compareSelectId, error, done, nameRef,
    owned, level, maxLevel, materials, info, view, atMax, rows, hasNext, source, slot, reasonText, farmStage, repeatWin,
    heroList, prevHero, nextHero, sourceStatus, sourceStatusIcon, compareHero, compareLevel, myCompareLevel, compareTable,
    levelUp, unlockLink, rowIcon, rowLabel,
  };
}

export type HeroController = ReturnType<typeof useHeroController>;

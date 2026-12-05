/**
 * Logic dùng chung của màn Chiêu mộ (màn cũ responsive + cảnh sân khấu): tab, lựa chọn (lưu
 * sessionStorage), ký giấy (xác nhận / bận / kết quả), điều hướng bàn phím và focus tab.
 * Chỉ VẼ khác nhau ở `ContractsScreen` và `ContractsScene`.
 */
import { useEffect, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChallengeDef, ContractDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { audio, t, useContentIndex, useGame, usePending, useProfileView } from '../_shared/platform';
import { errorText, unitName } from '../_shared/text';
import {
  challengeState,
  clearedChallengeCount,
  contractState,
  initialChallengeId,
  initialContractId,
  initialTab,
  isRetryableCode,
  parseTab,
  pickValid,
  signedCount,
  sortChallenges,
  sortContracts,
  stepIndex,
  tokenSources,
  tokensShort,
} from './logic';
import type { ContractsTab } from './logic';

const TAB_KEY = 'bsb.contracts.tab';
const SEL_KEY = 'bsb.contracts.sel.';

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    /* sessionStorage bị chặn: bỏ qua, màn vẫn chạy */
  }
}

/** Chọn sẵn tab trước khi mở màn Chiêu mộ (vd. từ toà nhà ở sảnh); màn đọc lại khi dựng. */
export function preselectContractsTab(tab: ContractsTab): void {
  writeSession(TAB_KEY, tab);
}

export function noop(): void {
  /* nút khoá: chỉ để tới được lý do */
}

export interface SignOutcome {
  kind: 'ok' | 'error';
  text: string;
}

export function useContractsController(accordion: boolean) {
  const content = useContentIndex();
  const { profile, derived } = useProfileView();
  const game = useGame();
  const signing = usePending('signContract');
  const tabsId = useId();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [signingId, setSigningId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, SignOutcome>>({});

  const view = { profile, derived };
  const clearsOf = (id: string): number => profile.challenges[id]?.clears ?? 0;
  const contracts = sortContracts(content.catalog.contracts, profile.contracts, derived.availableContractIds);
  const challenges = sortChallenges(content.catalog.challenges, derived.unlockedChallengeIds, clearsOf);
  const contractIds = contracts.map((c) => c.id);
  const challengeIds = challenges.map((c) => c.id);
  const earn = tokenSources(content, view)[0];
  const anySigning = signingId !== null || signing;
  const tokens = profile.resources.tokens;
  const confirming = confirmId ? content.contracts[confirmId] : undefined;

  // Lựa chọn ban đầu: lấy từ sessionStorage (nếu còn hợp lệ), không thì theo quy tắc của đặc tả 4.10.
  // Chốt MỘT lần khi vào màn (không nhảy theo dữ liệu về sau, vd. sau khi ký).
  const [tab, setTab] = useState<ContractsTab>(
    () => parseTab(readSession(TAB_KEY)) ?? initialTab(contracts, profile.contracts, derived.availableContractIds),
  );
  const [sel, setSel] = useState<Record<ContractsTab, string | null>>(() => ({
    contracts:
      pickValid(contractIds, readSession(`${SEL_KEY}contracts`)) ??
      initialContractId(contracts, profile.contracts, derived.availableContractIds),
    challenges:
      pickValid(challengeIds, readSession(`${SEL_KEY}challenges`)) ??
      initialChallengeId(challenges, derived.unlockedChallengeIds, clearsOf),
  }));

  useEffect(() => {
    writeSession(TAB_KEY, tab);
  }, [tab]);
  useEffect(() => {
    writeSession(`${SEL_KEY}contracts`, sel.contracts);
    writeSession(`${SEL_KEY}challenges`, sel.challenges);
  }, [sel]);

  const activeIds = tab === 'contracts' ? contractIds : challengeIds;
  // `null` chỉ do thu gọn accordion ở mobile; từ 768 trở lên luôn có một mục được chọn.
  const selectedId =
    sel[tab] === null && accordion ? null : (pickValid(activeIds, sel[tab]) ?? activeIds[0] ?? null);

  const activate = (id: string): void => {
    setSel((prev) => ({ ...prev, [tab]: accordion && selectedId === id ? null : id }));
  };

  const signedTotal = signedCount(content.catalog.contracts, profile.contracts);
  const clearedTotal = clearedChallengeCount(content.catalog.challenges, clearsOf);

  const confirmShort = confirming ? tokensShort(confirming.costTokens, tokens) : 0;
  const confirmMessage = confirming
    ? t('contracts.confirm.message', {
        name: unitName(content, confirming.heroId),
        cost: formatNumber(confirming.costTokens),
        tokens: formatNumber(tokens),
      }) + (confirmShort > 0 ? ` ${t('contracts.confirm.short', { n: formatNumber(confirmShort) })}` : '')
    : '';

  const sign = async (contract: ContractDef): Promise<void> => {
    setSigningId(contract.id);
    const result = await game.commands.signContract(contract.id);
    setSigningId(null);
    setConfirmId(null);
    if (result.ok) {
      audio.play('unlockHero');
      setOutcomes((prev) => ({
        ...prev,
        [contract.id]: { kind: 'ok', text: t('contracts.signedOk', { name: unitName(content, contract.heroId) }) },
      }));
    } else if (!isRetryableCode(result.code)) {
      setOutcomes((prev) => ({ ...prev, [contract.id]: { kind: 'error', text: errorText(result.code) } }));
    }
  };

  const requestSign = (contract: ContractDef): void => {
    setOutcomes((prev) => {
      if (!(contract.id in prev)) return prev;
      const { [contract.id]: _dropped, ...rest } = prev;
      return rest;
    });
    setConfirmId(contract.id);
  };

  const tabIds: Record<ContractsTab, string> = { contracts: `${tabsId}-t1`, challenges: `${tabsId}-t2` };
  const panelId = `${tabsId}-panel`;
  const focusTab = (next: ContractsTab): void => {
    setTab(next);
    requestAnimationFrame(() => document.getElementById(tabIds[next])?.focus());
  };
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    focusTab(tab === 'contracts' ? 'challenges' : 'contracts');
  };

  const contractRows = contracts.map((contract) => {
    const state = contractState(contract.id, profile.contracts, derived.availableContractIds);
    return { contract, state, short: state === 'available' ? tokensShort(contract.costTokens, tokens) : 0 };
  });

  const onListKey = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-list-item]'));
    const from = buttons.findIndex((b) => b === document.activeElement);
    const next = stepIndex(buttons.length, from, e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) return;
    e.preventDefault();
    buttons[next]?.focus();
  };

  return {
    content, profile, derived, view, tokens, earn,
    contracts, challenges, contractRows, clearsOf,
    tab, setTab, tabsId, tabIds, panelId, onTabKey, isContracts: tab === 'contracts',
    selectedId, activate,
    signedTotal, clearedTotal,
    signingId, anySigning, outcomes, confirming, confirmMessage,
    requestSign, sign, cancelConfirm: () => setConfirmId(null),
    onListKey,
    challengeStateOf: (c: ChallengeDef) => challengeState(c.id, derived.unlockedChallengeIds),
  };
}

export type ContractsController = ReturnType<typeof useContractsController>;

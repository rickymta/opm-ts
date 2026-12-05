/**
 * Bộ điều khiển DUY NHẤT của màn Mở đầu: bước theo hồ sơ đã lưu (giới thiệu → chọn phe → người dẫn phe → rời màn),
 * hội thoại nhiều trang, máy trạng thái chọn phe (xem trước / xác nhận / lỗi / thử lại), bỏ qua hướng dẫn.
 * Màn cũ (`IntroScreen`, điện thoại/dọc) và cảnh sân khấu (`IntroScene`, ngang) dùng chung các hook này;
 * hai bên chỉ khác phần VẼ. Luật chuyển bước nằm ở `logic.ts`.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import type { FactionId } from '../../../../contracts/profile';
import {
  hasKey,
  navigate,
  t,
  useContentIndex,
  useGame,
  useMentorId,
  usePending,
  useProfileView,
} from '../_shared/platform';
import type { IconName, MentorId, Route } from '../_shared/platform';
import { errorText, isRetryable } from '../_shared/text';
import {
  FACTION_INITIAL,
  canSkipIntro,
  clampPage,
  dialogKeys,
  factionReducer,
  introView,
  pickStartStageId,
} from './logic';
import type { FactionState, IntroStep, IntroView, LeaveTarget } from './logic';

export const FACTIONS: readonly FactionId[] = ['marine', 'pirate'];
export const FACTION_ICON: Record<FactionId, IconName> = { marine: 'shield', pirate: 'skull' };
export const COMMON_PREFIX = `intro.common`;

export function leaveRoute(target: LeaveTarget, stageId: string | null): Route {
  if (target === 'battle') return { name: 'battle' };
  if (target === 'start' && stageId) return { name: 'formation', mode: 'stage', contentId: stageId };
  return { name: 'hub' };
}

export interface IntroModel {
  profile: ReturnType<typeof useProfileView>['profile'];
  view: IntroView;
  step: IntroStep;
  mentorId: MentorId;
  stageId: string | null;
  /** Khung hội thoại nhận focus khi đổi bước. */
  sceneRef: RefObject<HTMLDivElement | null>;
  title: string;
  leaveFresh: LeaveTarget;
  canSkip: boolean;
  /** Lời báo trình đọc màn hình khi người nói đổi sau lưu phe. */
  takeover: string;
}

/** Trạng thái cấp màn: bước hiển thị, người nói, điều hướng khi `done`, thông báo tiếp quản, focus khi đổi bước. */
export function useIntroModel(): IntroModel {
  const content = useContentIndex();
  const { profile, derived, activeBattleId } = useProfileView();
  const mentorId = useMentorId();
  const view = introView(profile, derived, activeBattleId);
  const stageId = pickStartStageId(derived.nextStageId, content.catalog.stages);
  const sceneRef = useRef<HTMLDivElement>(null);
  const firstStep = useRef(true);
  const { step, leaveTo } = view;

  // Bước `done` không ở lại: điều hướng theo hồ sơ (hồ sơ mới chưa đánh → bố trí màn bắt đầu, tránh vòng lặp với App).
  useEffect(() => {
    if (step === 'leave' && leaveTo) navigate(leaveRoute(leaveTo, stageId), { replace: true });
  }, [step, leaveTo, stageId]);

  // Người nói đổi sau khi lưu phe: báo cho trình đọc màn hình (không báo ở lần dựng đầu).
  const lastMentor = useRef(mentorId);
  const [takeover, setTakeover] = useState('');
  useEffect(() => {
    if (lastMentor.current === mentorId) return;
    lastMentor.current = mentorId;
    setTakeover(t('intro.mentor.takeover', { name: t(`mentor.${mentorId}.name`) }));
  }, [mentorId]);

  // Đổi bước (nút cũ biến mất): đưa focus về khung hội thoại.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    sceneRef.current?.focus({ preventScroll: true });
  }, [step]);

  const title =
    step === 'faction' ? t('intro.faction.title') : step === 'mentor' ? t('intro.mentor.title') : t('intro.title');
  const leaveFresh: LeaveTarget = activeBattleId != null ? 'battle' : 'start';
  const canSkip = canSkipIntro(view, profile.tutorial);
  return { profile, view, step, mentorId, stageId, sceneRef, title, leaveFresh, canSkip, takeover };
}

export interface PagedDialogState {
  total: number;
  current: number;
  isLast: boolean;
  text: string;
  flip: (delta: number) => void;
  /** Gắn vào vùng chứa nút: `flip` đưa focus tới phần tử `[data-next]` trong đó. */
  actionsRef: RefObject<HTMLDivElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}

/** Hội thoại nhiều trang: trang hiện tại, lật bằng nút hoặc phím ←/→. */
export function usePagedDialog(keys: string[]): PagedDialogState {
  const [page, setPage] = useState(0);
  const actionsRef = useRef<HTMLDivElement>(null);
  const total = keys.length;
  const current = clampPage(page, total);
  const isLast = current >= total - 1;
  const key = keys[current];
  const text = key ? t(key) : '';

  const flip = (delta: number): void => {
    setPage(clampPage(current + delta, total));
    actionsRef.current?.querySelector<HTMLElement>('[data-next]')?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowRight' && !isLast) {
      event.preventDefault();
      flip(1);
    } else if (event.key === 'ArrowLeft' && current > 0) {
      event.preventDefault();
      flip(-1);
    }
  };
  return { total, current, isLast, text, flip, actionsRef, onKeyDown };
}

export interface StepAction {
  keys: string[];
  busy: boolean;
  error: string | null;
  /** Trang cuối bấm → gọi lệnh lên máy chủ. */
  run: () => Promise<void>;
}

/** Bước giới thiệu: gửi `onboardingCommonSeen`; chờ hồ sơ về `onboarding === 'faction'` mới đổi bước. */
export function useCommonSeen(): StepAction {
  const game = useGame();
  const busy = usePending('onboardingCommonSeen');
  const [error, setError] = useState<string | null>(null);
  const keys = dialogKeys(COMMON_PREFIX, hasKey);
  const run = async (): Promise<void> => {
    setError(null);
    const result = await game.commands.onboardingCommonSeen();
    // Không đổi bước ở client: chờ hồ sơ về `onboarding === 'faction'`. Lỗi thử-lại-được đã có toast.
    if (!result.ok && !isRetryable(result.code)) setError(errorText(result.code));
  };
  return { keys, busy, error, run };
}

/** Bước người dẫn phe: gửi `onboardingMentorSeen` rồi rời màn (hồ sơ cũ về tàu, hồ sơ mới tới trận đầu). */
export function useMentorProceed(props: {
  faction: FactionId | null;
  returning: boolean;
  leaveFresh: LeaveTarget;
  stageId: string | null;
}): StepAction {
  const game = useGame();
  const busy = usePending('onboardingMentorSeen');
  const [error, setError] = useState<string | null>(null);
  const { faction, returning } = props;
  const keys = faction
    ? returning
      ? [`intro.mentor.${faction}.returning`]
      : dialogKeys(`intro.mentor.${faction}`, hasKey)
    : [];
  const run = async (): Promise<void> => {
    setError(null);
    const result = await game.commands.onboardingMentorSeen();
    if (result.ok) {
      navigate(returning ? { name: 'hub' } : leaveRoute(props.leaveFresh, props.stageId), { replace: true });
    } else if (!isRetryable(result.code)) {
      setError(errorText(result.code));
    }
  };
  return { keys, busy, error, run };
}

export interface FactionChoice {
  state: FactionState;
  preview: FactionId | null;
  status: FactionState['status'];
  errorCode: FactionState['errorCode'];
  sending: boolean;
  choose: (id: FactionId) => void;
  submit: () => Promise<void>;
  cancel: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  refs: Record<FactionId, RefObject<HTMLButtonElement | null>>;
}

/** Máy trạng thái chọn phe: xem trước, gửi, lỗi + thử lại, huỷ (Esc), trả focus về thẻ vừa xem. */
export function useFactionChoice(): FactionChoice {
  const game = useGame();
  const [state, dispatch] = useReducer(factionReducer, FACTION_INITIAL);
  const sendingRef = useRef(false);
  const marineRef = useRef<HTMLButtonElement>(null);
  const pirateRef = useRef<HTMLButtonElement>(null);
  const refs: Record<FactionId, RefObject<HTMLButtonElement | null>> = { marine: marineRef, pirate: pirateRef };
  const { preview, status, errorCode } = state;
  const sending = status === 'sending';

  // Lưu lỗi: nút Xác nhận bị thay bằng nút Thử lại → đưa focus tới đó để người dùng bàn phím không bị rơi về body.
  useEffect(() => {
    if (status !== 'error') return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[data-testid="faction-retry"]')?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [status]);

  const submit = async (): Promise<void> => {
    if (preview === null || sendingRef.current) return;
    sendingRef.current = true;
    dispatch({ type: 'submit' });
    const result = await game.commands.chooseFaction(preview);
    sendingRef.current = false;
    if (result.ok) {
      // Chờ hồ sơ về (`faction` + `onboarding = 'mentor'`): màn tự chuyển, người nói đổi sang người của phe.
      dispatch({ type: 'succeeded' });
      return;
    }
    dispatch({ type: 'failed', code: result.code });
    if (result.code === 'factionAlreadyChosen') void game.commands.sync();
  };
  const cancel = (): void => {
    if (sending) return;
    const last = preview;
    dispatch({ type: 'cancel' });
    if (last) refs[last].current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape' && preview !== null && !sending) {
      event.preventDefault();
      cancel();
    }
  };
  return {
    state, preview, status, errorCode, sending,
    choose: (id) => dispatch({ type: 'preview', id }),
    submit, cancel, onKeyDown, refs,
  };
}

export interface SkipIntro {
  busy: boolean;
  open: boolean;
  error: string | null;
  begin: () => void;
  close: () => void;
  confirm: () => Promise<void>;
}

/** Bỏ qua hướng dẫn: hộp xác nhận + lệnh `tutorialSkip`. */
export function useSkipIntro(): SkipIntro {
  const game = useGame();
  const busy = usePending('tutorialSkip');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async (): Promise<void> => {
    const result = await game.commands.tutorialSkip();
    setOpen(false);
    // Thành công: màn tự theo hồ sơ (chưa có phe → chọn phe; đã có phe → về tàu).
    setError(!result.ok && !isRetryable(result.code) ? errorText(result.code) : null);
  };
  return {
    busy, open, error,
    begin: () => {
      setError(null);
      setOpen(true);
    },
    close: () => setOpen(false),
    confirm,
  };
}

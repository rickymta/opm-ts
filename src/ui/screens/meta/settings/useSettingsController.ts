import { useId, useRef, useState } from 'react';
import {
  audio,
  getLocale,
  navigate,
  setLocale,
  t,
  useContentIndex,
  useGame,
  usePending,
  usePrefs,
  useProfileView,
} from '../_shared/platform';
import { errorText, isRetryable } from '../_shared/text';
import { canChangeLocale, parseLocale, resetStep, volumeToPercent } from './logic';
import type { ResetAction, ResetStep } from './logic';

/**
 * Logic của màn Cài đặt, dùng chung cho màn cũ (SettingsScreen) và cảnh sân khấu (SettingsScene):
 * tuỳ chọn lưu qua `game.prefs`, âm lượng "kéo tức thì – lưu khi thả", đặt lại hồ sơ hai bước, bỏ qua hướng dẫn, đăng xuất.
 */
export function useSettingsController() {
  const game = useGame();
  const content = useContentIndex();
  const { settings, motionReduced } = usePrefs();
  const { profile, user } = useProfileView();
  const skipBusy = usePending('tutorialSkip');
  const resetBusy = usePending('resetProfile');
  const ids = { volume: useId(), motion: useId(), speed: useId(), log: useId(), mute: useId(), lang: useId(), auto: useId() };

  const [step, setStep] = useState<ResetStep>(0);
  const resetRunning = useRef(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [skipError, setSkipError] = useState<string | null>(null);
  const [, setLocaleTick] = useState(0);
  const locale = getLocale();
  const localeChangeable = canChangeLocale();

  const savedPercent = volumeToPercent(settings.volume);
  const [dragPercent, setDragPercent] = useState<number | null>(null);
  const percent = dragPercent ?? savedPercent;

  const commitVolume = (): void => {
    if (dragPercent === null) return;
    if (dragPercent !== savedPercent) game.prefs.set({ volume: dragPercent / 100 });
    setDragPercent(null);
  };

  const changeVolume = (v: number): void => {
    setDragPercent(v);
    audio.setVolume(v / 100);
  };

  const changeLocale = (value: string): void => {
    const next = parseLocale(value);
    if (next === null) return;
    setLocale(next);
    setLocaleTick((n) => n + 1);
  };

  const dispatchReset = async (action: ResetAction): Promise<void> => {
    if (resetRunning.current) return;
    const next = resetStep(step, action);
    setStep(next.step);
    if (action === 'open') setResetError(null);
    if (!next.execute) return;
    resetRunning.current = true;
    const result = await game.commands.resetProfile();
    resetRunning.current = false;
    setStep(resetStep(next.step, 'finish', true).step);
    if (result.ok) {
      game.toasts.push({ kind: 'success', message: t('settings.reset.done') });
      navigate({ name: 'hub' }, { replace: true });
    } else {
      // Lỗi thử-lại-được đã có toast của nền tảng.
      setResetError(isRetryable(result.code) ? null : errorText(result.code));
    }
  };

  const skipTutorial = async (): Promise<void> => {
    const result = await game.commands.tutorialSkip();
    if (result.ok) {
      setSkipOpen(false);
      setSkipError(null);
    } else {
      setSkipOpen(false);
      setSkipError(isRetryable(result.code) ? null : errorText(result.code));
    }
  };

  return {
    game, content, settings, motionReduced, profile, user, skipBusy, resetBusy, ids,
    step, skipOpen, setSkipOpen, resetError, skipError, locale, localeChangeable,
    percent, commitVolume, changeVolume, changeLocale, dispatchReset, skipTutorial,
  };
}

export type SettingsController = ReturnType<typeof useSettingsController>;

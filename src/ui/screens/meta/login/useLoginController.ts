import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { t, useAuth, useGame } from '../_shared/platform';
import { errorText } from '../_shared/text';
import { loginDraft } from './loginDraft';
import { RATE_LIMIT_LOCK_SECONDS, canRetry, focusFieldFor, locksSubmit, validateCredentials } from './logic';
import type { AuthMode, CredentialIssue, FieldName } from './logic';

/**
 * Logic của màn đăng nhập/đăng ký, dùng chung cho màn cũ (LoginScreen) và cảnh tiêu đề (LoginScene):
 * kiểm tra phía client, gửi, focus vào ô lỗi, khoá nút gửi khi bị giới hạn tốc độ, thử lại.
 */
export function useLoginController() {
  const game = useGame();
  const auth = useAuth();
  const { mode, username, password, showPassword, cooldownUntil } = useSyncExternalStore(loginDraft.subscribe, loginDraft.get);
  const [, setTick] = useState(0);
  const cooldown = loginDraft.cooldownRemaining();
  const [localIssue, setLocalIssue] = useState<CredentialIssue | null>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const lastSubmit = useRef<{ mode: AuthMode; username: string; password: string } | null>(null);
  const ids = { user: useId(), pass: useId(), userHint: useId(), passHint: useId() };
  const busy = auth.status === 'authenticating';
  const isRegister = mode === 'register';

  const focusField = (field: FieldName | null): void => {
    if (field === 'username') usernameRef.current?.focus();
    else if (field === 'password') passwordRef.current?.focus();
  };

  // Xoá bản nháp khi auth thành authenticated hoặc đăng xuất/hết phiên (xem loginDraft.ts).
  useEffect(() => {
    const sync = (): void => loginDraft.onAuthStatus(game.auth.get().status);
    sync();
    return game.auth.subscribe(sync);
  }, [game]);

  // Sau lỗi từ server: đưa focus về trường liên quan; lỗi giới hạn tốc độ MỚI thì bắt đầu khoá (mốc còn nguyên khi dựng lại → không khởi động lại).
  const serverError = auth.error;
  useEffect(() => {
    if (serverError) focusField(focusFieldFor(serverError));
    if (locksSubmit(serverError)) {
      if (loginDraft.get().cooldownUntil === 0) loginDraft.startCooldown(RATE_LIMIT_LOCK_SECONDS);
    } else if (loginDraft.get().cooldownUntil !== 0) {
      loginDraft.set({ cooldownUntil: 0 });
    }
  }, [serverError]);

  // Nhịp cập nhật số giây còn lại; timer được dọn khi hết khoá hoặc unmount.
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return undefined;
    const timer = window.setInterval(() => {
      setTick((n) => n + 1);
      if (loginDraft.cooldownRemaining() === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const send = async (attempt: { mode: AuthMode; username: string; password: string }): Promise<void> => {
    lastSubmit.current = attempt;
    const ok =
      attempt.mode === 'login'
        ? await game.auth.login(attempt.username, attempt.password)
        : await game.auth.register(attempt.username, attempt.password);
    if (ok) {
      lastSubmit.current = null;
      loginDraft.reset();
    }
  };

  const submitCurrent = (): void => {
    if (busy || cooldown > 0) return;
    const issue = validateCredentials(mode, username, password);
    if (issue) {
      setLocalIssue(issue);
      game.auth.clearError();
      focusField(issue === 'fieldRequired' ? (username.length === 0 ? 'username' : 'password') : focusFieldFor(issue));
      return;
    }
    setLocalIssue(null);
    void send({ mode, username, password });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    submitCurrent();
  };

  const clearErrors = (): void => {
    lastSubmit.current = null;
    setLocalIssue(null);
    if (auth.error) game.auth.clearError();
  };

  const toggleMode = (): void => {
    loginDraft.set({ cooldownUntil: 0, mode: isRegister ? 'login' : 'register', password: '' });
    lastSubmit.current = null;
    clearErrors();
  };

  const retry = (): void => {
    if (busy || cooldown > 0) return;
    const last = lastSubmit.current;
    if (last) void send(last);
    else submitCurrent();
  };

  const changeUsername = (value: string): void => {
    loginDraft.set({ username: value });
    clearErrors();
  };

  const changePassword = (value: string): void => {
    loginDraft.set({ password: value });
    clearErrors();
  };

  const toggleShowPassword = (): void => loginDraft.set({ showPassword: !showPassword });

  const errorMessage = localIssue
    ? localIssue === 'fieldRequired'
      ? t('auth.fieldRequired')
      : errorText(localIssue)
    : auth.error
      ? errorText(auth.error)
      : null;

  const activeIssue = localIssue ?? auth.error;
  const invalidField = activeIssue ? focusFieldFor(activeIssue) : null;
  const onRetry = !localIssue && canRetry(auth.error) ? retry : undefined;

  return {
    auth, ids, usernameRef, passwordRef, busy, isRegister, username, password, showPassword, cooldown,
    errorMessage, invalidField, onRetry, onSubmit, toggleMode, changeUsername, changePassword, toggleShowPassword,
  };
}

export type LoginController = ReturnType<typeof useLoginController>;

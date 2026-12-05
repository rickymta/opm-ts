import type { ReactElement } from 'react';
import { Button, GameMark, Icon, InlineError, t } from '../_shared/platform';
import { Notice, cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { useLoginController } from './useLoginController';
import './LoginScreen.css';

export function LoginScreen(): ReactElement {
  const c = useLoginController();
  const {
    auth, ids, usernameRef, passwordRef, busy, isRegister, username, password, showPassword, cooldown,
    errorMessage, invalidField, onRetry, onSubmit, toggleMode, changeUsername, changePassword, toggleShowPassword,
  } = c;
  const bp = useBreakpoint();
  const markSize = bp === 'desktop' ? 120 : bp === 'mid' ? 96 : 72;

  return (
    <main className="mt-login" data-testid="screen-login">
      <div className="mt-login__layout">
        <header className="mt-login__brand">
          <GameMark size={markSize} />
          <h1 className="mt-login__title">{t('app.title')}</h1>
          <p className="mt-login__tagline">{t('app.tagline')}</p>
          <p className="mt-login__intro dim">{t('login.intro')}</p>
        </header>

        <div className="mt-login__card">
        {auth.notice === 'sessionExpired' ? (
          <Notice tone="amber" role="status">
            {t('auth.sessionExpired')}
          </Notice>
        ) : null}

        <form className="mt-login__form" data-testid="login-form" noValidate onSubmit={onSubmit}>
          <h2 className="mt-login__form-title">{isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}</h2>

          <div className="mt-login__field">
            <label htmlFor={ids.user}>{t('auth.username')}</label>
            <div className="mt-login__box">
            <input
              ref={usernameRef}
              id={ids.user}
              data-testid="login-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
              value={username}
              aria-describedby={isRegister ? ids.userHint : undefined}
              aria-invalid={invalidField === 'username' ? true : undefined}
              readOnly={busy}
              onChange={(e) => changeUsername(e.target.value)}
            />
            {invalidField === 'username' ? <Icon name="warning" size={16} /> : null}
            </div>
            {isRegister ? (
              <p id={ids.userHint} className="mt-login__hint">
                {t('auth.usernameHint')}
              </p>
            ) : null}
          </div>

          <div className="mt-login__field">
            <label htmlFor={ids.pass}>{t('auth.password')}</label>
            <div className="mt-login__pw">
              <div className="mt-login__box">
              <input
                ref={passwordRef}
                id={ids.pass}
                data-testid="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                aria-describedby={isRegister ? ids.passHint : undefined}
                aria-invalid={invalidField === 'password' ? true : undefined}
                readOnly={busy}
                onChange={(e) => changePassword(e.target.value)}
              />
              {invalidField === 'password' ? <Icon name="warning" size={16} /> : null}
              </div>
              <button
                type="button"
                className="mt-login__eye"
                aria-pressed={showPassword}
                aria-label={t('auth.showPassword')}
                title={t('auth.showPassword')}
                onClick={toggleShowPassword}
              >
                <Icon name="eye" size={20} />
              </button>
            </div>
            {isRegister ? (
              <p id={ids.passHint} className="mt-login__hint">
                {t('auth.passwordHint')}
              </p>
            ) : null}
          </div>

          <p role="status" className="visually-hidden">
            {busy ? (isRegister ? t('login.status.registering') : t('login.status.loggingIn')) : ''}
          </p>

          <div
            className={cx('mt-login__error', errorMessage === null && cooldown === 0 && 'is-empty')}
            data-testid="login-error-slot"
          >
            {errorMessage !== null ? (
              <InlineError
                testId="login-error"
                message={errorMessage}
                onRetry={onRetry}
              />
            ) : null}
            {cooldown > 0 ? (
              <p className="mt-login__cooldown" data-testid="login-cooldown">
                {t('login.rateLimited.wait', { n: cooldown })}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            block
            busy={busy}
            disabled={cooldown > 0}
            data-testid="login-submit"
          >
            {isRegister ? t('auth.submitRegister') : t('auth.submitLogin')}
          </Button>
          <Button
            variant="ghost"
            block
            data-testid="login-toggle-mode"
            disabled={busy}
            onClick={toggleMode}
          >
            {isRegister ? t('auth.toLogin') : t('auth.toRegister')}
          </Button>
        </form>
        </div>
      </div>
    </main>
  );
}

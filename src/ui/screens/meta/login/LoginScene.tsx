import type { ReactElement } from 'react';
import { SceneHudMute, StageBackdrop } from '../../../stage';
import { GameMark, Icon, InlineError, t } from '../_shared/platform';
import { Notice } from '../_shared/ui';
import { useLoginController } from './useLoginController';
import './LoginScene.css';

/** Hình bóng đằng xa trên đường chân trời: ngọn hải đăng trên mỏm đá và một thuyền buồm (SVG thuần). */
function Horizon(): ReactElement {
  return (
    <div className="lg-horizon" aria-hidden="true">
      <svg className="lg-ship" viewBox="0 0 160 110" width="160" height="110" focusable="false">
        <g className="lg-sil">
          <path d="M14 82h132l-18 20H34z" />
          <path d="M80 8v76" stroke="#0b2b3a" strokeWidth="4" />
          <path d="M76 12C52 28 38 52 34 78h42z" />
          <path d="M86 20c20 14 32 36 38 58H86z" />
          <path d="M80 8l16 5-16 5z" />
        </g>
      </svg>
      <svg className="lg-light" viewBox="0 0 150 150" width="150" height="150" focusable="false">
        <g className="lg-sil">
          <path d="M0 150c10-16 28-24 44-26 14-2 26-2 40 0 18 3 40 10 66 26z" />
          <path d="M56 124l8-62h22l8 62z" />
          <rect x="52" y="52" width="50" height="10" rx="2" />
          <rect x="60" y="30" width="34" height="22" rx="3" />
          <path d="M56 30l21-20 21 20z" />
        </g>
        <path className="lg-light__glow" d="M77 41L0 24v34zM77 41l73-17v34z" />
        <rect x="66" y="34" width="22" height="14" rx="2" className="lg-light__lamp" />
      </svg>
    </div>
  );
}

/** Màn tiêu đề: logo lớn bên trái, "thẻ thuyền trưởng" (biểu mẫu đăng nhập/đăng ký) bên phải trên nền biển ban ngày. */
export function LoginScene(): ReactElement {
  const {
    auth, ids, usernameRef, passwordRef, busy, isRegister, username, password, showPassword, cooldown,
    errorMessage, invalidField, onRetry, onSubmit, toggleMode, changeUsername, changePassword, toggleShowPassword,
  } = useLoginController();
  const locked = busy || cooldown > 0;

  return (
    <div className="lg-scene" data-testid="screen-login">
      <StageBackdrop kind="sea" tone="day" />
      <Horizon />

      <div className="sf__cluster lg-hud">
        <SceneHudMute />
      </div>

      <header className="lg-brand">
        <div className="lg-medal"><GameMark size={96} /></div>
        <h1 className="lg-title">{t('app.title')}</h1>
        <p className="lg-tagline st-outline">{t('app.tagline')}</p>
      </header>
      <p className="lg-intro st-outline">{t('login.intro')}</p>

      <div className="st-frame st-frame--paper lg-card">
        <h2 className="st-plate st-window__title">{isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}</h2>

        {auth.notice === 'sessionExpired' ? (
          <Notice tone="amber" role="status">
            {t('auth.sessionExpired')}
          </Notice>
        ) : null}

        <form className="lg-form" data-testid="login-form" noValidate onSubmit={onSubmit}>
          <div className="lg-field">
            <label htmlFor={ids.user}>{t('auth.username')}</label>
            <div className="lg-box">
              <input
                className="st-input"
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
              {invalidField === 'username' ? <Icon name="warning" size={22} /> : null}
            </div>
            {isRegister ? <p id={ids.userHint} className="lg-hint">{t('auth.usernameHint')}</p> : null}
          </div>

          <div className="lg-field">
            <label htmlFor={ids.pass}>{t('auth.password')}</label>
            <div className="lg-pw">
              <div className="lg-box">
                <input
                  className="st-input"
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
                {invalidField === 'password' ? <Icon name="warning" size={22} /> : null}
              </div>
              <button
                type="button"
                className="lg-eye"
                aria-pressed={showPassword}
                aria-label={t('auth.showPassword')}
                title={t('auth.showPassword')}
                onClick={toggleShowPassword}
              >
                <Icon name="eye" size={24} />
              </button>
            </div>
            {isRegister ? <p id={ids.passHint} className="lg-hint">{t('auth.passwordHint')}</p> : null}
          </div>

          <p role="status" className="visually-hidden">
            {busy ? (isRegister ? t('login.status.registering') : t('login.status.loggingIn')) : ''}
          </p>

          <div className={`lg-error${errorMessage === null && cooldown === 0 ? ' is-empty' : ''}`} data-testid="login-error-slot">
            {errorMessage !== null ? <InlineError testId="login-error" message={errorMessage} onRetry={onRetry} /> : null}
            {cooldown > 0 ? (
              <p className="lg-cooldown" data-testid="login-cooldown">
                {t('login.rateLimited.wait', { n: cooldown })}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            className="st-cta btn--primary lg-cta"
            data-testid="login-submit"
            disabled={locked}
            aria-disabled={locked ? 'true' : undefined}
            aria-busy={busy ? 'true' : undefined}
          >
            <span className="st-cta__inner">
              <Icon name={busy ? 'hourglass' : isRegister ? 'user' : 'key'} size={32} />
              <span className="st-cta__label">{isRegister ? t('auth.submitRegister') : t('auth.submitLogin')}</span>
            </span>
          </button>
          <button
            type="button"
            className="st-btn st-btn--ghost st-btn--block"
            data-testid="login-toggle-mode"
            disabled={busy}
            onClick={toggleMode}
          >
            {isRegister ? t('auth.toLogin') : t('auth.toRegister')}
          </button>
        </form>
      </div>
    </div>
  );
}

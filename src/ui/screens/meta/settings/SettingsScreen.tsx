import type { ReactElement } from 'react';
import { Button, Icon, InlineError, Panel, t } from '../_shared/platform';
import { IconTag, ScreenFrame, cx } from '../_shared/ui';
import { localeOptions, parseBattleSpeed, parseReducedMotion } from './logic';
import { SettingsDialogs } from './SettingsDialogs';
import { useSettingsController } from './useSettingsController';
import './SettingsScreen.css';

/** Công tắc 52 × 32 trong vùng chạm 44; trạng thái luôn có chữ Bật/Tắt (không chỉ màu). */
function Switch(props: { checked: boolean; labelledBy: string; testId: string; onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-labelledby={props.labelledBy}
      className={cx('mt-settings__switch', props.checked && 'is-on')}
      data-testid={props.testId}
      onClick={props.onClick}
    >
      <span className="mt-settings__track" aria-hidden="true">
        <span className="mt-settings__thumb" />
      </span>
      <span className="mt-settings__switch-text">{props.checked ? t('settings.switch.on') : t('settings.switch.off')}</span>
    </button>
  );
}

export function SettingsScreen(): ReactElement {
  const c = useSettingsController();
  const {
    game, content, settings, motionReduced, profile, user, skipBusy, resetBusy, ids,
    setSkipOpen, resetError, skipError, locale, localeChangeable, percent, commitVolume, changeVolume, changeLocale, dispatchReset,
  } = c;

  return (
    <ScreenFrame name="settings" title={t('settings.title')} className="mt-settings">
      <div className="mt-layout">
      <div className="mt-settings__col">
      <Panel title={t('settings.audio.title')}>
        <div className="mt-settings__group">
          <div className="mt-settings__row">
            <div className="mt-settings__text">
              <span id={ids.mute} className="mt-settings__label">{t('settings.mute.label')}</span>
              <span className="mt-settings__desc">{t('settings.mute.desc')}</span>
            </div>
            <Switch
              checked={settings.muted}
              labelledBy={ids.mute}
              testId="setting-mute"
              onClick={() => game.prefs.set({ muted: !settings.muted })}
            />
          </div>
          <div className="mt-settings__row mt-settings__row--stack">
            <div className="mt-settings__text">
              <label htmlFor={ids.volume} className="mt-settings__label">{t('settings.volume.label')}</label>
              <span className="mt-settings__desc">{t('settings.volume.desc')}</span>
            </div>
            <div className="mt-settings__slider">
              <input
                id={ids.volume}
                data-testid="setting-volume"
                type="range"
                min={0}
                max={100}
                step={5}
                value={percent}
                aria-valuetext={t('settings.volume.valueText', { n: percent })}
                onChange={(e) => changeVolume(Number(e.target.value))}
                onPointerUp={commitVolume}
                onKeyUp={commitVolume}
                onBlur={commitVolume}
              />
              <span className="num mt-settings__value" aria-hidden="true">
                {t('settings.volume.value', { n: percent })}
              </span>
            </div>
            {settings.muted ? (
              <p className="mt-settings__note">
                <Icon name="info" size={14} /> {t('settings.volume.mutedNote')}
              </p>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel title={t('settings.motion.title')}>
        <div className="mt-settings__group">
          <div className="mt-settings__row mt-settings__row--stack">
            <div className="mt-settings__text">
              <label htmlFor={ids.motion} className="mt-settings__label">{t('settings.motion.label')}</label>
              <span className="mt-settings__desc">{t('settings.motion.desc')}</span>
            </div>
            <select
              id={ids.motion}
              data-testid="setting-motion"
              className="mt-settings__select"
              value={settings.reducedMotion}
              onChange={(e) => game.prefs.set({ reducedMotion: parseReducedMotion(e.target.value) })}
            >
              <option value="system">{t('settings.motion.system')}</option>
              <option value="on">{t('settings.motion.on')}</option>
              <option value="off">{t('settings.motion.off')}</option>
            </select>
            <IconTag icon={motionReduced ? 'pause' : 'play'} tone={motionReduced ? 'amber' : 'signal'}>
              {motionReduced ? t('settings.motion.nowReduced') : t('settings.motion.nowFull')}
            </IconTag>
          </div>
        </div>
      </Panel>

      <Panel title={t('settings.language.title')}>
        <div className="mt-settings__group">
          <div className="mt-settings__row mt-settings__row--stack">
            <div className="mt-settings__text">
              <label htmlFor={ids.lang} className="mt-settings__label">{t('settings.language.label')}</label>
              <span className="mt-settings__desc">{t('settings.language.desc')}</span>
            </div>
            <select
              id={ids.lang}
              data-testid="setting-language"
              className="mt-settings__select"
              value={locale}
              disabled={!localeChangeable}
              onChange={(e) => changeLocale(e.target.value)}
            >
              {localeOptions().map((option) => (
                <option key={option.id} value={option.id}>{t(option.nameKey)}</option>
              ))}
            </select>
            {!localeChangeable ? (
              <p className="mt-settings__note mt-settings__note--info">
                <Icon name="info" size={14} /> {t('settings.language.only')}
              </p>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel title={t('settings.battle.title')}>
        <div className="mt-settings__group">
          <div className="mt-settings__row mt-settings__row--stack">
            <div className="mt-settings__text">
              <label htmlFor={ids.speed} className="mt-settings__label">{t('settings.speed.label')}</label>
              <span className="mt-settings__desc">{t('settings.speed.desc')}</span>
            </div>
            <select
              id={ids.speed}
              data-testid="setting-speed"
              className="mt-settings__select"
              value={settings.battleSpeed}
              onChange={(e) => game.prefs.set({ battleSpeed: parseBattleSpeed(e.target.value) })}
            >
              <option value="normal">{t('settings.speed.normal')}</option>
              <option value="fast">{t('settings.speed.fast')}</option>
            </select>
          </div>
          <div className="mt-settings__row">
            <div className="mt-settings__text">
              <span id={ids.auto} className="mt-settings__label">{t('settings.auto.label')}</span>
              <span className="mt-settings__desc">{t('settings.auto.desc')}</span>
            </div>
            <Switch
              checked={settings.autoBattle}
              labelledBy={ids.auto}
              testId="setting-auto"
              onClick={() => game.prefs.set({ autoBattle: !settings.autoBattle })}
            />
          </div>
          <div className="mt-settings__row">
            <div className="mt-settings__text">
              <span id={ids.log} className="mt-settings__label">{t('settings.log.label')}</span>
              <span className="mt-settings__desc">{t('settings.log.desc')}</span>
            </div>
            <Switch
              checked={settings.logCollapsed}
              labelledBy={ids.log}
              testId="setting-log"
              onClick={() => game.prefs.set({ logCollapsed: !settings.logCollapsed })}
            />
          </div>
        </div>
      </Panel>

      <Panel title={t('settings.tutorial.title')}>
        <div className="mt-settings__group">
          {profile.tutorial !== 'done' ? (
            <div className="mt-settings__row mt-settings__row--stack">
              <p className="mt-settings__desc">{t('settings.tutorial.desc')}</p>
              <Button
                icon="skip"
                data-testid="setting-skip-tutorial"
                busy={skipBusy}
                onClick={() => setSkipOpen(true)}
              >
                {t('settings.tutorial.skip')}
              </Button>
              {skipError ? <InlineError message={skipError} /> : null}
            </div>
          ) : (
            <IconTag icon="check" tone="ok">
              {t('settings.tutorial.done')}
            </IconTag>
          )}
        </div>
      </Panel>

      <Panel title={t('settings.account.title')}>
        <div className="mt-settings__group">
          <div className="mt-settings__row">
            <div className="mt-settings__text">
              <span className="mt-settings__label">{t('settings.account.name')}</span>
              <span className="mt-settings__desc num">{user.username}</span>
            </div>
            <Button icon="logout" data-testid="setting-logout" onClick={() => game.auth.logout()}>
              {t('auth.logout')}
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title={t('settings.danger.title')} tone="danger">
        <div className="mt-settings__group">
          <p className="mt-settings__desc">{t('settings.danger.desc')}</p>
          <div>
            <Button
              variant="danger"
              icon="trash"
              data-testid="setting-reset"
              busy={resetBusy}
              onClick={() => void dispatchReset('open')}
            >
              {t('settings.reset.button')}
            </Button>
          </div>
          {resetError ? <InlineError message={resetError} /> : null}
        </div>
      </Panel>

      <p className="mt-settings__version mt-faint">{t('settings.version', { version: content.catalog.version })}</p>
      </div>
      </div>

      <SettingsDialogs c={c} />
    </ScreenFrame>
  );
}

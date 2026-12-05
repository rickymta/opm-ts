import type { ReactElement, ReactNode } from 'react';
import { SceneFrame, StageSwitch } from '../../../stage';
import { Icon, InlineError, t } from '../_shared/platform';
import { localeOptions, parseBattleSpeed, parseReducedMotion } from './logic';
import { SettingsDialogs } from './SettingsDialogs';
import { useSettingsController } from './useSettingsController';
import './SettingsScene.css';

function Section({ title, tone, children }: { title: string; tone?: 'danger'; children: ReactNode }): ReactElement {
  return (
    <section className={`sts-sec${tone ? ` sts-sec--${tone}` : ''}`}>
      <h2 className="st-h2 st-h2--rule sts-sec__title">{title}</h2>
      <div className="sts-sec__body">{children}</div>
    </section>
  );
}

function Text({ label, desc, id, htmlFor }: { label: string; desc: ReactNode; id?: string; htmlFor?: string }): ReactElement {
  return (
    <div className="sts-text">
      {htmlFor ? <label htmlFor={htmlFor} className="sts-label">{label}</label> : <span id={id} className="sts-label">{label}</span>}
      <span className="sts-desc">{desc}</span>
    </div>
  );
}

/** Cảnh Cài đặt: cửa sổ game giữa sân khấu, hai cột hàng cài đặt trên nền bến cảng tối. */
export function SettingsScene(): ReactElement {
  const c = useSettingsController();
  const {
    game, content, settings, motionReduced, profile, user, skipBusy, resetBusy, ids,
    setSkipOpen, resetError, skipError, locale, localeChangeable, percent, commitVolume, changeVolume, changeLocale, dispatchReset,
  } = c;

  return (
    <SceneFrame name="settings" title={t('settings.title')} backdrop="harbor" tone="dusk" resources={false} className="sts-scene">
      <div className="st-window sts-window">
        <div className="st-plate st-window__title">{t('settings.stage.plate')}</div>
        <div className="sts-body st-scroll">
          <div className="sts-cols">
            <div className="sts-col">
              <Section title={t('settings.audio.title')}>
                <div className="st-row sts-row">
                  <Text id={ids.mute} label={t('settings.mute.label')} desc={t('settings.mute.desc')} />
                  <StageSwitch
                    checked={settings.muted}
                    aria-labelledby={ids.mute}
                    onLabel={t('settings.switch.on')}
                    offLabel={t('settings.switch.off')}
                    testId="setting-mute"
                    onChange={(next) => game.prefs.set({ muted: next })}
                  />
                </div>
                <div className="st-row sts-row sts-row--stack">
                  <Text htmlFor={ids.volume} label={t('settings.volume.label')} desc={t('settings.volume.desc')} />
                  <div className="sts-slider">
                    <input
                      id={ids.volume}
                      data-testid="setting-volume"
                      className="st-range sts-range"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={percent}
                      style={{ ['--pct' as string]: `${percent}%` }}
                      aria-valuetext={t('settings.volume.valueText', { n: percent })}
                      onChange={(e) => changeVolume(Number(e.target.value))}
                      onPointerUp={commitVolume}
                      onKeyUp={commitVolume}
                      onBlur={commitVolume}
                    />
                    <span className="num sts-value" aria-hidden="true">{t('settings.volume.value', { n: percent })}</span>
                  </div>
                  {settings.muted ? (
                    <p className="sts-note"><Icon name="info" size={16} /> {t('settings.volume.mutedNote')}</p>
                  ) : null}
                </div>
              </Section>

              <Section title={t('settings.motion.title')}>
                <div className="st-row sts-row">
                  <Text htmlFor={ids.motion} label={t('settings.motion.label')} desc={t('settings.motion.desc')} />
                  <select
                    id={ids.motion}
                    data-testid="setting-motion"
                    className="st-select sts-select"
                    value={settings.reducedMotion}
                    onChange={(e) => game.prefs.set({ reducedMotion: parseReducedMotion(e.target.value) })}
                  >
                    <option value="system">{t('settings.motion.system')}</option>
                    <option value="on">{t('settings.motion.on')}</option>
                    <option value="off">{t('settings.motion.off')}</option>
                  </select>
                </div>
                <span className={`st-chip ${motionReduced ? 'st-chip--warn' : 'st-chip--ok'} sts-chip`}>
                  <Icon name={motionReduced ? 'pause' : 'play'} size={18} />
                  {motionReduced ? t('settings.motion.nowReduced') : t('settings.motion.nowFull')}
                </span>
              </Section>

              <Section title={t('settings.language.title')}>
                <div className="st-row sts-row">
                  <Text htmlFor={ids.lang} label={t('settings.language.label')} desc={t('settings.language.desc')} />
                  <select
                    id={ids.lang}
                    data-testid="setting-language"
                    className="st-select sts-select"
                    value={locale}
                    disabled={!localeChangeable}
                    onChange={(e) => changeLocale(e.target.value)}
                  >
                    {localeOptions().map((option) => (
                      <option key={option.id} value={option.id}>{t(option.nameKey)}</option>
                    ))}
                  </select>
                </div>
                {!localeChangeable ? (
                  <p className="sts-note sts-note--lock"><Icon name="lock" size={16} /> {t('settings.language.only')}</p>
                ) : null}
              </Section>
            </div>

            <div className="sts-col">
              <Section title={t('settings.battle.title')}>
                <div className="st-row sts-row">
                  <Text htmlFor={ids.speed} label={t('settings.speed.label')} desc={t('settings.speed.desc')} />
                  <select
                    id={ids.speed}
                    data-testid="setting-speed"
                    className="st-select sts-select"
                    value={settings.battleSpeed}
                    onChange={(e) => game.prefs.set({ battleSpeed: parseBattleSpeed(e.target.value) })}
                  >
                    <option value="normal">{t('settings.speed.normal')}</option>
                    <option value="fast">{t('settings.speed.fast')}</option>
                  </select>
                </div>
                <div className="st-row sts-row">
                  <Text id={ids.auto} label={t('settings.auto.label')} desc={t('settings.auto.desc')} />
                  <StageSwitch
                    checked={settings.autoBattle}
                    aria-labelledby={ids.auto}
                    onLabel={t('settings.switch.on')}
                    offLabel={t('settings.switch.off')}
                    testId="setting-auto"
                    onChange={(next) => game.prefs.set({ autoBattle: next })}
                  />
                </div>
                <div className="st-row sts-row">
                  <Text id={ids.log} label={t('settings.log.label')} desc={t('settings.log.desc')} />
                  <StageSwitch
                    checked={settings.logCollapsed}
                    aria-labelledby={ids.log}
                    onLabel={t('settings.switch.on')}
                    offLabel={t('settings.switch.off')}
                    testId="setting-log"
                    onChange={(next) => game.prefs.set({ logCollapsed: next })}
                  />
                </div>
              </Section>

              <Section title={t('settings.tutorial.title')}>
                {profile.tutorial !== 'done' ? (
                  <div className="st-row sts-row">
                    <p className="sts-desc sts-grow">{t('settings.tutorial.desc')}</p>
                    <button
                      type="button"
                      className="st-btn st-btn--sm"
                      data-testid="setting-skip-tutorial"
                      aria-busy={skipBusy || undefined}
                      disabled={skipBusy}
                      onClick={() => setSkipOpen(true)}
                    >
                      <Icon name="skip" size={20} />
                      {t('settings.tutorial.skip')}
                    </button>
                  </div>
                ) : (
                  <span className="st-chip st-chip--ok sts-chip"><Icon name="check" size={18} />{t('settings.tutorial.done')}</span>
                )}
                {skipError ? <InlineError message={skipError} /> : null}
              </Section>

              <Section title={t('settings.account.title')}>
                <div className="st-row sts-row">
                  <Text label={t('settings.account.name')} desc={<span className="num sts-user">{user.username}</span>} />
                  <button type="button" className="st-btn st-btn--sm" data-testid="setting-logout" onClick={() => game.auth.logout()}>
                    <Icon name="logout" size={20} />
                    {t('auth.logout')}
                  </button>
                </div>
              </Section>

              <Section title={t('settings.danger.title')} tone="danger">
                <div className="st-row sts-row sts-row--danger">
                  <p className="sts-desc sts-grow">{t('settings.danger.desc')}</p>
                  <button
                    type="button"
                    className="st-btn st-btn--sm st-btn--danger"
                    data-testid="setting-reset"
                    aria-busy={resetBusy || undefined}
                    disabled={resetBusy}
                    onClick={() => void dispatchReset('open')}
                  >
                    <Icon name="trash" size={20} />
                    {t('settings.reset.button')}
                  </button>
                </div>
                {resetError ? <InlineError message={resetError} /> : null}
              </Section>
            </div>
          </div>
          <p className="sts-version">{t('settings.version', { version: content.catalog.version })}</p>
        </div>
      </div>
      <SettingsDialogs c={c} />
    </SceneFrame>
  );
}

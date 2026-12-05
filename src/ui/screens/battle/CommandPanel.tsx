import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react';
import type { BattleView, SkillOptionView, TargetOptionView } from '../../../contracts/api';
import type { SkillDef, TargetShape } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { BattleScene, BattleState, ContentIndex, SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import { Button, EnergyPips, LinkButton } from '../../components';
import { useGame, usePrefs } from '../../../state/hooks';
import type { CoachHighlight } from './coach';
import { PreviewPanel } from './PreviewPanel';
import { selectedSkillId, type SelectionState } from './selection';
import './Command.css';

export interface CommandPanelProps {
  desktop: boolean;
  scene: BattleScene;
  view: BattleView;
  content: ContentIndex;
  battle: BattleState;
  /** Đang gửi lệnh (chặn cục bộ ngay khi bấm, trước khi store cập nhật). */
  busy: boolean;
  /** Mất kết nối: tạm dừng ra lệnh. */
  offline?: boolean;
  /** Trận đã kết thúc (lớp phủ kết thúc đang hiện): mọi nút vô hiệu. */
  ended?: boolean;
  selection: SelectionState;
  previewTarget: TargetOptionView | null;
  previewPinned: boolean;
  /** `viaKeyboard`: kích hoạt bằng Enter/Space (không phải chuột/chạm). */
  onSelectSkill: (skillId: string, viaKeyboard: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** Nhật ký (điện thoại) đặt ở mép trên bảng. */
  logSlot: ReactNode;
  logOpen: boolean;
  onToggleLog: () => void;
  onForfeit: () => void;
  onHeight: (px: number) => void;
  /** Dải huấn luyện (điện thoại) đặt ở đầu bảng; null khi không có. */
  coachSlot?: ReactNode;
  /** Chỉ dẫn hiện tại của huấn luyện viên (null = không chỉ gì). */
  coachHighlight?: CoachHighlight | null;
}

export function lockText(opt: SkillOptionView): string | null {
  switch (opt.lockReason) {
    case null:
      return null;
    case 'notEnoughEnergy':
      return t('lock.notEnoughEnergy', { n: opt.energyShort });
    case 'onCooldown':
      return t('lock.onCooldown', { n: opt.cooldownRemaining });
    default:
      return t(`lock.${opt.lockReason}`);
  }
}

export function costText(def: SkillDef | undefined): string {
  if (!def) return '0';
  if (def.cost > 0) return t('battle.cost.spend', { n: def.cost });
  if (def.energyGain > 0) return t('battle.cost.gain', { n: def.energyGain });
  return '0';
}

export interface CommandStatus {
  text: string;
  alert: boolean;
}

/** Dòng trạng thái: cảnh báo > lý do khoá > gợi ý bước kế (điện thoại dùng chuỗi ngắn, không bị cắt). */
export function deriveCommandStatus(p: {
  desktop: boolean;
  offline: boolean;
  busy: boolean;
  locked: boolean;
  auto: boolean;
  battle: BattleState;
  view: BattleView;
  selection: SelectionState;
}): CommandStatus {
  const { desktop, offline, busy, locked, auto, battle, view, selection } = p;
  const hint = (long: string, short: string): string => (desktop ? long : short);
  if (offline) return { text: t('battle.status.offline'), alert: false };
  if (battle.rejection) {
    const r = battle.rejection;
    return { text: r.lockReason ? t(`lock.${r.lockReason}`) : t(`error.${r.code}`), alert: true };
  }
  if (battle.inFlight || busy) return { text: t('battle.status.inFlight'), alert: false };
  if (battle.playing) return { text: t('battle.status.playing'), alert: false };
  if (battle.finished || view.phase === 'ended') return { text: t('battle.status.ended'), alert: false };
  if (locked) return { text: t('battle.status.wait'), alert: false };
  if (selection.phase === 'targeting') return { text: hint(t('battle.hint.target'), t('battle.hint.targetShort')), alert: false };
  if (selection.phase === 'pending') return { text: hint(t('battle.hint.confirm'), t('battle.hint.confirmShort')), alert: false };
  if (auto) return { text: t('battle.status.auto'), alert: false };
  return { text: hint(t('battle.hint.choose'), t('battle.hint.chooseShort')), alert: false };
}

export interface SkillDescriptor {
  opt: SkillOptionView;
  def: SkillDef | undefined;
  name: string;
  usable: boolean;
  reason: string | null;
  shape: TargetShape | null;
  pierce: boolean;
  kind: string;
  cd: number;
  aria: string;
}

/** Dữ liệu hiển thị + aria-label đầy đủ của một nút kỹ năng. */
export function describeSkill(opt: SkillOptionView, index: number, content: ContentIndex, locked: boolean): SkillDescriptor {
  const def = content.skill(opt.skillId);
  const name = def ? t(def.nameKey) : opt.skillId;
  const usable = opt.usable && !locked;
  const reason = lockText(opt);
  const shape = def?.targeting?.shape ?? null;
  const pierce = !!def?.targeting?.pierce;
  const kind = def ? t(`battle.kind.${def.kind}`) : '';
  const cd = def?.cooldown ?? 0;
  const aria = [
    `${index + 1}. ${name}`,
    kind,
    `${costText(def)} ${t('battle.energyWord')}`,
    shape ? t(`shape.${shape}`) : '',
    pierce ? t('shape.pierce') : '',
    cd > 0 ? t('battle.cooldown', { n: cd }) : '',
    !opt.usable && reason ? reason : '',
  ].filter(Boolean).join(', ');
  return { opt, def, name, usable, reason, shape, pierce, kind, cd, aria };
}

export function CommandPanel(props: CommandPanelProps): ReactElement {
  const { desktop, scene, view, content, battle, busy, offline = false, ended = false, selection, previewTarget, previewPinned, onSelectSkill, onConfirm, onCancel, logSlot, logOpen, onToggleLog, onForfeit, onHeight, coachSlot, coachHighlight } = props;
  const game = useGame();
  const prefs = usePrefs().settings;
  const rootRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const report = (): void => onHeight(Math.ceil(el.getBoundingClientRect().height));
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight]);

  const locked = battle.locked || busy || offline;
  const previewBad = previewTarget !== null && !previewTarget.preview.ok;
  const actor: SceneUnit | undefined =
    scene.units.find((u) => u.uid === scene.activeUid) ?? scene.units.find((u) => u.uid === view.activeUid);
  const optionUnit = scene.units.find((u) => u.uid === view.activeUid);
  const passives = (optionUnit ? content.unitDef(optionUnit.defId)?.skills ?? [] : []).filter((s) => s.kind === 'passive');
  const selected = selectedSkillId(selection);
  const chosen = selected ? view.options.find((o) => o.skillId === selected) : undefined;
  const chosenDef = chosen ? content.skill(chosen.skillId) : undefined;
  const chosenName = chosenDef ? t(chosenDef.nameKey) : chosen?.skillId ?? '';
  const chosenShape = chosenDef?.targeting?.shape ?? null;
  const auto = prefs.autoBattle;
  const fast = prefs.battleSpeed === 'fast';

  const status = deriveCommandStatus({ desktop, offline, busy, locked, auto, battle, view, selection });

  const actorIsEnemy = actor?.side === 'enemy';

  return (
    <section
      ref={rootRef}
      className="bt-cmd"
      data-testid="command-panel"
      data-phase={selection.phase}
      data-locked={locked ? '' : undefined}
      aria-busy={battle.inFlight || battle.playing || busy}
      inert={ended ? true : undefined}
      data-coach-focus={coachHighlight?.energy ? 'energy' : undefined}
      aria-label={t('battle.command')}
    >
      {coachSlot}
      {logSlot ? <div className="bt-cmd__log" data-hide-line="">{logSlot}</div> : null}
      <div className="bt-cmd__inner">
        <div className="bt-cmd__row">
          <span className="bt-cmd__unit">
            {actor ? <Portrait defId={actor.defId} size="xs" side={actor.side} boss={actor.isBoss} /> : null}
            <span className="bt-cmd__name">{actor ? t(actor.nameKey) : ''}</span>
            {actor ? (
              <span className="bt-cmd__turn">
                {actorIsEnemy ? t('battle.turn.enemy') : t('battle.active')}
              </span>
            ) : null}
          </span>
          {status.alert ? (
            <p className="bt-cmd__status bt-cmd__status--alert" role="alert" data-testid="battle-rejection">
              <Icon name="warning" size={14} />
              {status.text}
            </p>
          ) : (
            <p className="bt-cmd__status" role="status" data-testid="battle-status" title={status.text}>{status.text}</p>
          )}
          <EnergyPips value={scene.energy.ally} cap={scene.energyCap} side="ally" label={t('battle.energy.ally')} size={desktop ? 'md' : 'sm'} showLabel={desktop} testId="energy-ally" />
        </div>

        <div className="bt-cmd__skillsbox">
          {!desktop && chosen ? (
            <div className="bt-cmd__chosen" data-testid="skill-chosen" role="group" aria-label={t('battle.skill.chosen', { name: chosenName })} data-dim={locked ? '' : undefined}>
              <span className="bt-cmd__chosen-info">
                <Icon name="check" size={16} />
                <span className="bt-cmd__chosen-name">{t('battle.skill.chosenShort', { name: chosenName })}</span>
                <span className="bt-skill__cost num">
                  <Icon name="energy" size={12} />
                  {costText(chosenDef)}
                </span>
                {chosenShape ? (
                  <span className="bt-skill__shape">
                    <Icon name={chosenShape} size={12} />
                    <span className="bt-skill__shape-text">{t(`shape.${chosenShape}`)}</span>
                  </span>
                ) : null}
                {chosenDef?.targeting?.pierce ? <Icon name="pierce" size={12} className="bt-skill__pierce" title={t('shape.pierce')} /> : null}
              </span>
              <Button variant="secondary" icon="back" data-testid="skill-change" aria-keyshortcuts="Escape" aria-label={t('battle.skill.change')} onClick={onCancel}>
                {t('battle.skill.changeShort')}
              </Button>
            </div>
          ) : (
          <div className="bt-cmd__skills" role="group" aria-label={t('battle.skills')} data-dim={locked ? '' : undefined}>
            {view.options.map((opt, i) => {
              const { def, name, usable, reason, shape, pierce, kind, cd, aria } = describeSkill(opt, i, content, locked);
              const isSel = selected === opt.skillId;
              return (
                <div className="bt-skill-wrap" key={opt.skillId}>
                  <button
                    type="button"
                    className="bt-skill"
                    data-testid={`skill-${opt.skillId}`}
                    data-skill-btn=""
                    data-usable={usable ? 'true' : 'false'}
                    data-kind={def?.kind}
                    data-selected={isSel ? '' : undefined}
                    data-reason={reason && !opt.usable ? '' : undefined}
                    data-coach-target={coachHighlight?.skillId === opt.skillId ? '' : undefined}
                    aria-disabled={!usable}
                    aria-pressed={isSel}
                    aria-label={aria}
                    aria-keyshortcuts={i < 4 ? String(i + 1) : undefined}
                    title={name}
                    onClick={(e) => {
                      if (usable) onSelectSkill(opt.skillId, e.detail === 0);
                    }}
                  >
                    <span className="bt-skill__key" aria-hidden="true">{i + 1}</span>
                    {isSel ? <Icon name="check" size={16} className="bt-skill__check" /> : null}
                    <span className="bt-skill__name" aria-hidden="true">{name}</span>
                    <span className="bt-skill__kind" aria-hidden="true">{kind}</span>
                    <span className="bt-skill__meta" aria-hidden="true">
                      <span className="bt-skill__cost num">
                        <Icon name="energy" size={12} />
                        {costText(def)}
                      </span>
                      {shape ? (
                        <span className="bt-skill__shape">
                          <Icon name={shape} size={12} />
                          <span className="bt-skill__shape-text">{t(`shape.${shape}`)}</span>
                        </span>
                      ) : null}
                      {pierce ? <Icon name="pierce" size={12} className="bt-skill__pierce" title={t('shape.pierce')} /> : null}
                      {cd > 0 ? (
                        <span className="bt-skill__cd num">
                          <Icon name="hourglass" size={12} />
                          {cd}
                        </span>
                      ) : null}
                    </span>
                    {reason && !opt.usable ? (
                      <span className="bt-skill__reason" data-testid="skill-lock-reason" aria-hidden="true">
                        <Icon name="lock" size={12} />
                        {reason}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
          )}
          {battle.playing ? (
            <div className="bt-cmd__skipwrap">
              <Button size="sm" variant="secondary" icon="skip" data-testid="skip-playback" onClick={() => game.battle.skipPlayback()}>
                {t('battle.skip')}
              </Button>
            </div>
          ) : null}
        </div>

        {desktop || (selection.phase !== 'idle' && previewTarget) ? (
          <div className="bt-cmd__slot">
            {selection.phase !== 'idle' ? (
              <div className="bt-cmd__act">
                {previewTarget ? (
                  <PreviewPanel target={previewTarget} units={scene.units} directory={battle.directory} energyCap={scene.energyCap} pinned={previewPinned} compact />
                ) : (
                  <p className="bt-cmd__hint" aria-hidden="true">
                    <Icon name="target" size={14} />
                    {t('battle.hint.target')}
                  </p>
                )}
                {selection.phase === 'pending' ? (
                  <div className="bt-cmd__confirm">
                    <Button variant="primary" icon="check" data-testid="confirm-action" aria-keyshortcuts="Enter" disabled={locked || previewBad} aria-disabled={locked || previewBad} data-coach-target={coachHighlight?.confirm ? '' : undefined} onClick={onConfirm}>
                      {t('battle.confirm')}
                    </Button>
                    <Button variant="ghost" icon="close" data-testid="cancel-action" aria-keyshortcuts="Escape" onClick={onCancel}>
                      {t('battle.cancel')}
                    </Button>
                  </div>
                ) : desktop ? (
                  <div className="bt-cmd__confirm">
                    <Button variant="secondary" icon="back" data-testid="skill-change" aria-keyshortcuts="Escape" onClick={onCancel}>
                      {t('battle.skill.change')}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : passives.length > 0 ? (
              <p className="bt-cmd__passives">
                <Icon name="info" size={14} />
                {passives.map((p, i) => (
                  <span key={p.id} title={t(p.descKey)}>
                    {i > 0 ? ' · ' : ''}
                    {t('battle.passive', { name: t(p.nameKey) })}
                  </span>
                ))}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="bt-tools" role="group" aria-label={t('battle.tools')}>
          <Button
            variant="secondary"
            icon={auto ? 'check' : 'auto'}
            data-testid="auto-toggle"
            aria-pressed={auto}
            onClick={() => game.prefs.set({ autoBattle: !auto })}
          >
            <span className="bt-tool__lbl">{t('battle.auto', { state: t(auto ? 'battle.on' : 'battle.off') })}</span>
          </Button>
          <Button
            icon="fast"
            data-testid="speed-toggle"
            data-speed={fast ? 'fast' : 'normal'}
            onClick={() => game.prefs.set({ battleSpeed: fast ? 'normal' : 'fast' })}
          >
            <span className="bt-tool__lbl">{t('battle.speed', { value: t(fast ? 'battle.speed.fast' : 'battle.speed.normal') })}</span>
          </Button>
          <Button icon="book" data-testid="log-toggle" aria-expanded={logOpen} onClick={onToggleLog}>
            <span className="bt-tool__lbl">{t('battle.log.toggle')}</span>
          </Button>
          <Button variant="danger" icon="flag" data-testid="forfeit" onClick={onForfeit}>
            <span className="bt-tool__lbl">{t('battle.forfeit')}</span>
          </Button>
          <LinkButton to={{ name: 'hub' }} variant="ghost" icon="back" data-testid="back-to-hub">
            <span className="bt-tool__lbl">{t('battle.toHub')}</span>
          </LinkButton>
        </div>
      </div>
    </section>
  );
}

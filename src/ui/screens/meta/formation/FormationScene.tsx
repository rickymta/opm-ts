/**
 * Cảnh Bố trí đội trên "cửa sổ game" (sân khấu 1600 × 900–1000, viewport ngang).
 * Logic dùng chung với màn cũ qua `useFormationController`; ở đây chỉ VẼ. Khung cảnh (tiêu đề, cụm
 * mute/cài đặt/bến cảng/quay lại) là `SceneFrame`; nhân vật dùng `StageFigure`; popover dùng `StagePopover`.
 * Thân cảnh chỉ `position: absolute`, đơn vị là px thiết kế (cả sân khấu co giãn bằng transform).
 */
import { useId, useState } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';
import type { Slot } from '../../../../contracts/battle';
import { EmptyState, Icon, LinkButton, SlotGrid, audio, formatRoute, t } from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { formationErrorText, errorText, policyDesc, policyName, rowName, slotPositionText } from '../_shared/text';
import { cx } from '../_shared/ui';
import { formatNumber } from '../_shared/format';
import { rowOf } from '../_shared/grid';
import {
  SceneFrame,
  StageBadge,
  StageCta,
  StageFigure,
  StagePill,
  StagePopover,
  StageRoleBadge,
  StageRoundButton,
} from '../../../stage';
import { InProgressDialog } from './InProgressDialog';
import { slotOfHero } from './logic';
import type { FormationContext } from './logic';
import { POLICIES, START_REASON_ID, THREAT_ICON, useFormationContext, useFormationController } from './useFormationController';
import type { FormationController } from './useFormationController';
import './FormationScene.css';

const KBD_SR_ID = 'mt-formation-kbd';

export function FormationScene(): ReactElement {
  const ctx = useFormationContext();
  if (!ctx) return <EmptyScene />;
  return <SceneBody key={`${ctx.mode}/${ctx.contentId}`} ctx={ctx} />;
}

/** Route không hợp lệ / nội dung không có trong danh mục. */
function EmptyScene(): ReactElement {
  return (
    <SceneFrame
      name="formation"
      title={t('formation.title')}
      back={{ to: { name: 'hub' }, label: t('common.backToHub') }}
      resources={false}
      backdrop={<Backdrop />}
    >
      <div className="fs-scene">
        <div className="fs-empty st-panel">
          <EmptyState
            icon="info"
            title={t('formation.empty.title')}
            action={
              <LinkButton to={{ name: 'hub' }} variant="primary">
                {t('formation.empty.back')}
              </LinkButton>
            }
          >
            {t('formation.empty.body')}
          </EmptyState>
        </div>
      </div>
    </SceneFrame>
  );
}

/** Nền: tường phòng hải đồ + sàn phối cảnh (CSS thuần, nguyên bản). */
function Backdrop(): ReactElement {
  return (
    <div className="fs-bg" aria-hidden="true">
      <div className="fs-bg__wall">
        <div className="fs-bg__ribs" />
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="fs-bg__port" style={{ left: 760 + i * 150 }}>
            <i className="fs-bg__sea" />
          </span>
        ))}
        <span className="fs-bg__beam" />
        <span className="fs-bg__lamp" style={{ left: 330 }} />
        <span className="fs-bg__lamp" style={{ left: 800 }} />
        <span className="fs-bg__lamp" style={{ left: 1270 }} />
      </div>
      <div className="fs-bg__floor">
        <div className="fs-bg__grid" />
      </div>
      <div className="fs-bg__plate" />
      <div className="fs-bg__vignette" />
    </div>
  );
}

function Note(props: {
  tone?: 'danger' | 'amber' | 'ok';
  icon?: IconName;
  role?: 'alert' | 'status';
  testId?: string;
  pulse?: boolean;
  children: ReactNode;
}): ReactElement {
  const tone = props.tone ?? 'amber';
  const icon: IconName = props.icon ?? (tone === 'ok' ? 'check' : 'warning');
  return (
    <div className={cx('fs-note', `fs-note--${tone}`, props.pulse && 'mt-pulse')} role={props.role} data-testid={props.testId}>
      <Icon name={icon} size={22} className="fs-note__icon" />
      <div className="fs-note__body">{props.children}</div>
    </div>
  );
}

function NoteLink({ to, children }: { to: Route; children: ReactNode }): ReactElement {
  return (
    <a className="fs-note__link" href={formatRoute(to)} onClick={() => audio.play('tap')}>
      {children}
    </a>
  );
}

function SceneBody({ ctx }: { ctx: FormationContext }): ReactElement {
  const c: FormationController = useFormationController(ctx);
  const {
    content, rules, benchHeroes, levelOf, nameOf, slots, policy, selection, canRemove, selectedSlot, status, statusSeq,
    threatOn, threats, unknownThreat, covered, count, enemyBySlot, newcomers, newcomerIds, subtitle, backLabel,
    lockText, lockLinkTo, lockGoText, startReason, enemySummary, saveStatus, joinList, startDisabled, startBusy,
    serverError, afterForfeit, rootRef, errorsRef, radioRefs, view,
  } = c;
  const headingId = useId();
  const [enemyOpen, setEnemyOpen] = useState(true);

  const onRootKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => c.onKeyDown(e);

  const heroOf = (id: string) => content.catalog.heroes.find((h) => h.id === id);
  const front = slots.slice(0, 3).filter((x) => x != null).length;
  const back = slots.slice(3).filter((x) => x != null).length;

  // ── Nội dung bệ đứng ──
  const renderAlly = (slot: Slot): ReactElement => {
    const heroId = slots[slot];
    const kind = c.allyKind(slot);
    const isSelected = selection?.type === 'slot' && selection.slot === slot;
    const isCovered = covered.includes(slot);
    const checkChip = isSelected ? (
      <span className="fs-fig__check" aria-hidden="true">
        <Icon name="check" size={20} />
      </span>
    ) : null;

    if (kind === 'blocked' && ctx.device) {
      return (
        <span className="fs-pad mt-formation__cell mt-formation__cell--ally fs-pad--tall" data-kind="blocked" data-testid={`formation-slot-${slot}`}>
          <span className="fs-pad__disc" />
          <span className="fs-fig" aria-hidden="true">
            <StageFigure defId={ctx.device.enemyId} w={116} tall />
          </span>
          <span className="fs-fig__lock" aria-hidden="true">
            <Icon name="lock" size={22} />
          </span>
          <span className="fs-tag">
            <span className="mt-formation__name st-outline">{t('role.device')}</span>
            <span className="fs-tag__sub st-outline">{t('formation.cell.blockedBy')}</span>
          </span>
          {checkChip}
        </span>
      );
    }
    if (heroId != null) {
      const role = heroOf(heroId)?.role;
      return (
        <span className="fs-pad mt-formation__cell mt-formation__cell--ally fs-pad--tall" data-kind="hero" data-testid={`formation-slot-${slot}`}>
          <span className="fs-pad__disc" />
          <span className="fs-fig" aria-hidden="true">
            <StageFigure defId={heroId} w={116} tall side="ally" level={levelOf(heroId)} role={role} />
          </span>
          {isCovered ? (
            <span className="fs-fig__cover" aria-hidden="true">
              <Icon name="cover" size={22} />
            </span>
          ) : null}
          {checkChip}
          <span className="fs-tag">
            <span className="mt-formation__name st-outline">{nameOf(heroId)}</span>
          </span>
          {isCovered ? <span className="visually-hidden">{t('formation.covered')}</span> : null}
        </span>
      );
    }
    if (kind === 'full') {
      return (
        <span className="fs-pad mt-formation__cell mt-formation__cell--empty mt-formation__cell--full" data-kind="full" data-testid={`formation-slot-${slot}`}>
          <span className="fs-pad__disc" />
          <span className="fs-pad__hint st-outline">
            <Icon name="lock" size={20} />
            <span>{t('formation.cell.full', { limit: rules.limit })}</span>
          </span>
          {checkChip}
        </span>
      );
    }
    return (
      <span className="fs-pad mt-formation__cell mt-formation__cell--empty" data-kind="empty" data-testid={`formation-slot-${slot}`}>
        <span className="fs-pad__disc" />
        <span className="fs-pad__hint st-outline">
          <Icon name="plus" size={28} />
          <span>{rowName(rowOf(slot))}</span>
        </span>
        {checkChip}
      </span>
    );
  };

  const renderEnemy = (slot: Slot): ReactElement | null => {
    const unit = enemyBySlot.get(slot);
    if (!unit) return null;
    const boss = content.enemies[unit.defId]?.isBoss === true;
    return (
      <span className="fs-eu">
        <StageFigure defId={unit.defId} w={44} side="enemy" boss={boss} />
        <span className="fs-eu__text">
          <span className="num fs-eu__lv">{t('common.levelShort', { level: unit.level })}</span>
          {boss ? <StageRoleBadge role="boss" /> : null}
        </span>
      </span>
    );
  };

  // ── Thông báo ──
  const notices: ReactElement[] = [];
  if (ctx.locked) {
    notices.push(
      <Note key="lock" tone="danger" role="alert" testId="formation-lock-reason">
        <span>{lockText}</span> <NoteLink to={lockLinkTo}>{lockGoText}</NoteLink>
      </Note>,
    );
  }
  if (view.activeBattleId != null) {
    notices.push(
      <Note key="active" tone="amber" role="status">
        <span>{t('formation.activeBattle.text')}</span> <NoteLink to={{ name: 'battle' }}>{t('formation.activeBattle.go')}</NoteLink>
      </Note>,
    );
  }
  if (newcomers.length > 0) {
    notices.push(
      <Note key="recruit" tone="amber" icon="star" testId="formation-recruit-hint" pulse>
        {t('formation.recruit.hint', { name: joinList(newcomers.map((h) => nameOf(h.id))) })}
      </Note>,
    );
  }
  if (afterForfeit) {
    notices.push(
      <Note key="forfeit" tone="ok" role="status">
        {t('formation.forfeited')}
      </Note>,
    );
  }
  if (serverError?.kind === 'formation') {
    notices.push(
      <div key="errors" ref={errorsRef} tabIndex={-1} role="alert" className="fs-note fs-note--danger" data-testid="formation-errors">
        <Icon name="warning" size={22} className="fs-note__icon" />
        <div className="fs-note__body">
          <strong>{t('formation.errors.title')}</strong>
          <ul className="fs-note__list">
            {serverError.codes.length === 0 ? (
              <li>{errorText('formationInvalid')}</li>
            ) : (
              serverError.codes.map((code, i) => <li key={`${code}-${i}`}>{formationErrorText(code)}</li>)
            )}
          </ul>
        </div>
      </div>,
    );
  }
  if (serverError?.kind === 'locked') {
    notices.push(
      <Note key="locked" tone="danger" role="alert">
        <span>{errorText('locked')}</span> <NoteLink to={ctx.back}>{t('formation.back.link')}</NoteLink>
      </Note>,
    );
  }
  if (serverError?.kind === 'timeout') {
    notices.push(
      <Note key="timeout" tone="danger" role="alert">
        {t('formation.launchTimeout')}
      </Note>,
    );
  }
  if (serverError?.kind === 'code') {
    notices.push(
      <Note key="code" tone="danger" role="alert">
        {errorText(serverError.code)}
      </Note>,
    );
  }

  const teamPower = ctx.mode === 'arena' ? view.derived.teamPower.arena : view.derived.teamPower.campaign;
  const policyLabel = t('formation.stage.labelValue', { label: t('formation.policy.title'), value: policyName(policy) });
  const threatLabel =
    threats.length > 0
      ? t('formation.stage.labelValue', { label: t('formation.threat.title'), value: threats.length })
      : t('formation.threat.title');

  const subtitleChips = (
    <>
      <span className="st-chip st-chip--brass">{subtitle}</span>
      {ctx.recommendedLevel !== null ? (
        <span className="st-chip">
          <Icon name="star" size={18} />
          {t('formation.info.recommended', { level: ctx.recommendedLevel })}
        </span>
      ) : null}
      <span className="st-chip">
        <Icon name="flag" size={18} />
        {t('formation.info.waves', { count: ctx.waves })}
      </span>
      {ctx.enemyPolicy ? (
        <span className="st-chip">
          <Icon name={ctx.enemyPolicy} size={18} />
          {t('formation.info.enemyPolicy', { name: policyName(ctx.enemyPolicy) })}
        </span>
      ) : null}
      {ctx.kind === null ? (
        <span className="st-chip st-chip--info" data-testid="formation-not-saved">
          <Icon name="info" size={18} />
          {t('formation.info.notSaved')}
        </span>
      ) : null}
    </>
  );

  return (
    <>
      <SceneFrame
        name="formation"
        title={t('formation.title')}
        subtitle={subtitleChips}
        back={{ to: ctx.back, label: backLabel }}
        resources={false}
        backdrop={<Backdrop />}
        data-locked={ctx.locked ? 'true' : undefined}
        onKeyDown={onRootKeyDown}
      >
        <div className="fs-scene" ref={rootRef}>
          {/* 7. Thông báo (cùng vị trí neo của toast: giữa-trên, dưới dải đầu) */}
          {notices.length > 0 ? <div className="fs-notices">{notices}</div> : null}

          {/* 4. Cột trái */}
          <div className="fs-lc">
            <div className="fs-lc__item">
              <StagePopover
                title={t('formation.policy.title')}
                width={400}
                className="fs-pa fs-pa--policy"
                trigger={(p) => (
                  <StageRoundButton
                    size="lg"
                    icon={policy}
                    label={policyLabel}
                    caption={policyName(policy)}
                    testId="formation-policy-toggle"
                    aria-expanded={p['aria-expanded']}
                    aria-controls={p['aria-controls']}
                    aria-haspopup={p['aria-haspopup']}
                    onClick={p.onClick}
                  />
                )}
              >
                <p className="fs-dim">{t('formation.policy.intro')}</p>
                <div className="fs-radios" role="radiogroup" aria-label={t('formation.policy.label')} onKeyDown={c.onPolicyKey}>
                  {POLICIES.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={policy === id}
                      tabIndex={policy === id ? 0 : -1}
                      className="st-row fs-radio"
                      data-testid={`policy-${id}`}
                      ref={(el) => {
                        radioRefs.current[id] = el;
                      }}
                      onClick={() => c.changePolicy(id)}
                    >
                      <span className="fs-radio__head">
                        <Icon name={id} size={26} />
                        <strong>{policyName(id)}</strong>
                      </span>
                      <span className="fs-radio__desc">{policyDesc(id, content.catalog.rules)}</span>
                    </button>
                  ))}
                </div>
              </StagePopover>
            </div>

            <div className="fs-counts">
              <span className="st-chip fs-count" title={t('formation.stage.rowCount', { row: rowName('front'), count: front })}>
                <Icon name="shield" size={22} />
                <span className="num" aria-hidden="true">{front}/3</span>
                <span className="visually-hidden">{t('formation.stage.rowCount', { row: rowName('front'), count: front })}</span>
              </span>
              <span className="st-chip fs-count" title={t('formation.stage.rowCount', { row: rowName('back'), count: back })}>
                <Icon name="target" size={22} />
                <span className="num" aria-hidden="true">{back}/3</span>
                <span className="visually-hidden">{t('formation.stage.rowCount', { row: rowName('back'), count: back })}</span>
              </span>
            </div>

            <div className="fs-lc__item">
              <StagePopover
                title={t('formation.threat.title')}
                width={460}
                className="fs-pa fs-pa--threat"
                trigger={(p) => (
                  <>
                    <StageRoundButton
                      icon="warning"
                      label={threatLabel}
                      caption={t('formation.threat.title')}
                      testId="formation-threat-toggle"
                      aria-expanded={p['aria-expanded']}
                      aria-controls={p['aria-controls']}
                      aria-haspopup={p['aria-haspopup']}
                      onClick={p.onClick}
                    />
                    {threats.length > 0 ? <StageBadge className="fs-lc__badge">{threats.length}</StageBadge> : null}
                  </>
                )}
              >
                <div className="fs-threatbody st-scroll">
                  {threats.length === 0 ? (
                    <p>{unknownThreat ? t('formation.threat.unknown') : t('formation.threat.none')}</p>
                  ) : (
                    <ul className="fs-threats">
                      {threats.map((info) => {
                        const on = threatOn.includes(info.kind);
                        const kindName = t(`formation.threat.${info.kind}.name`);
                        return (
                          <li key={info.kind} className="fs-threat">
                            <div className="fs-threat__head">
                              <span className="fs-threat__name">
                                <Icon name={THREAT_ICON[info.kind]} size={24} />
                                <strong>{kindName}</strong>
                              </span>
                              <button
                                type="button"
                                className="st-chip st-chip--toggle fs-threat__toggle"
                                aria-pressed={on}
                                aria-label={t('formation.threat.toggleLabel', {
                                  action: t(`formation.threat.${info.kind}.toggle`),
                                  name: kindName,
                                })}
                                data-testid={`formation-threat-${info.kind}`}
                                onClick={() => c.toggleThreat(info.kind)}
                              >
                                <Icon name={on ? 'check' : 'eye'} size={18} />
                                {t(`formation.threat.${info.kind}.toggle`)}
                              </button>
                            </div>
                            <p>{t('formation.threat.by', { names: joinList(info.unitIds.map(nameOf)) })}</p>
                            <p className="fs-dim">{t(`formation.threat.${info.kind}.desc`)}</p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {!unknownThreat && ctx.waves > 1 ? <p className="fs-dim">{t('formation.threat.laterWaves')}</p> : null}
                  <p className="fs-dim">{t('formation.threat.note')}</p>
                </div>
              </StagePopover>
            </div>

            <div className="fs-lc__item">
              <StagePopover
                title={t('formation.legend.title')}
                width={400}
                className="fs-pa fs-pa--help"
                trigger={(p) => (
                  <StageRoundButton
                    size="sm"
                    icon="info"
                    label={t('formation.stage.help')}
                    caption={t('formation.legend.title')}
                    testId="formation-help-toggle"
                    aria-expanded={p['aria-expanded']}
                    aria-controls={p['aria-controls']}
                    aria-haspopup={p['aria-haspopup']}
                    onClick={p.onClick}
                  />
                )}
              >
                <ul className="fs-legend">
                  <li><Icon name="cover" size={22} />{t('formation.legend.covered')}</li>
                  <li><Icon name="warning" size={22} />{t('formation.legend.danger')}</li>
                  <li><Icon name="lock" size={22} />{t('formation.legend.blocked')}</li>
                </ul>
                <p className="fs-dim">{t('formation.coverRule')}</p>
                <p className="fs-dim" data-testid="formation-keyboard-hint">{t('formation.keyboardHint')}</p>
              </StagePopover>
            </div>
          </div>

          {/* 4e. Sức mạnh đội */}
          <div className="fs-power">
            <StagePill icon="attack" label={t('hub.power.title')} value={formatNumber(teamPower)} testId="formation-power" />
          </div>

          {/* 5. Sân đứng */}
          <div className="fs-ally" role="group" aria-label={t('formation.ally.title')} aria-describedby={KBD_SR_ID}>
            <SlotGrid
              side="ally"
              orientation="horizontal"
              label={t('formation.ally.title')}
              renderCell={renderAlly}
              cellProps={c.allyCell}
              onActivate={(slot) => c.tap({ type: 'slot', slot })}
              testId="formation-grid"
            />
          </div>
          <p id={KBD_SR_ID} className="visually-hidden">
            {t('formation.keyboardHint')}
          </p>

          {/* 6. Bảng địch */}
          <aside className="fs-enemy st-frame st-frame--dark st-frame--sm">
            <button
              type="button"
              className="fs-enemy__head"
              data-testid="formation-enemy-toggle"
              aria-expanded={enemyOpen}
              aria-controls="fs-enemy-body"
              onClick={() => setEnemyOpen((v) => !v)}
            >
              <span className="fs-enemy__text">
                <strong className="st-outline">{t('formation.enemy.title', { total: ctx.waves })}</strong>
                <small>{enemySummary}</small>
              </span>
              <Icon name={enemyOpen ? 'minus' : 'plus'} size={26} />
            </button>
            <div id="fs-enemy-body" className="fs-enemy__body" hidden={!enemyOpen}>
              {enemyOpen ? (
                <SlotGrid
                  side="enemy"
                  orientation="horizontal"
                  showRowLabels
                  label={t('formation.enemy.title', { total: ctx.waves })}
                  renderCell={renderEnemy}
                  cellProps={c.enemyCell}
                  testId="formation-enemy-grid"
                />
              ) : null}
            </div>
          </aside>

          {/* 8. Dải trạng thái */}
          <div className="fs-status st-strip">
            <span className="fs-status__count st-outline">
              {t('formation.stage.deployed')}:{' '}
              <span className="num" data-testid="formation-count" aria-label={t('formation.countLabel', { count, limit: ctx.limit })}>
                {t('formation.count', { count, limit: ctx.limit })}
              </span>
            </span>
            <p className="fs-status__msg" role="status" aria-live="polite" data-testid="formation-status" title={status}>
              <span key={statusSeq}>{status}</span>
            </p>
            {saveStatus ? (
              <span className="fs-status__save" role="status" data-testid="formation-save-status">
                {saveStatus === 'saving' ? t('formation.save.saving') : t('formation.save.saved')}
              </span>
            ) : null}
          </div>

          {/* 9. Dải dự bị */}
          <section className="fs-roster" aria-labelledby={`${headingId}-bench`}>
            <h2 id={`${headingId}-bench`} className="visually-hidden">
              {t('formation.bench.title')}
            </h2>
            {benchHeroes.length === 0 ? (
              <p className="fs-roster__none">{t('formation.bench.none')}</p>
            ) : (
              <ul className="fs-roster__list st-scroll">
                {benchHeroes.map((hero) => {
                  const at = slotOfHero(slots, hero.id);
                  const pressed = selection?.type === 'bench' && selection.heroId === hero.id;
                  const isNew = newcomerIds.has(hero.id);
                  const preferRow = t('formation.bench.prefers', { row: rowName(hero.recommendedRow) });
                  return (
                    <li key={hero.id}>
                      <button
                        type="button"
                        className={cx('fs-card', isNew && 'mt-pulse')}
                        aria-pressed={pressed}
                        data-placed={at !== null ? 'true' : 'false'}
                        data-hero={hero.id}
                        data-testid={`bench-${hero.id}`}
                        title={
                          at !== null
                            ? `${nameOf(hero.id)} · ${t('formation.bench.placedAt', { position: slotPositionText(at) })}`
                            : `${nameOf(hero.id)} · ${t('formation.bench.reserve')}`
                        }
                        onClick={() => c.tap({ type: 'bench', heroId: hero.id })}
                      >
                        <StageFigure
                          defId={hero.id}
                          w={64}
                          tall
                          side="ally"
                          level={levelOf(hero.id)}
                          tags={
                            <>
                              {isNew ? <StageBadge label={t('common.new')}>{t('common.new')}</StageBadge> : null}
                              <span className="fs-card__row" title={preferRow} aria-hidden="true">
                                <Icon name={hero.recommendedRow === 'front' ? 'shield' : 'target'} size={16} />
                              </span>
                            </>
                          }
                        >
                          <StageRoleBadge role={hero.role} className="fs-card__role" />
                        </StageFigure>
                        <span className="fs-card__name mt-formation__benchname">{nameOf(hero.id)}</span>
                        {at !== null ? (
                          <span className="fs-card__in">
                            <Icon name="check" size={16} />
                            {t('formation.bench.inTeam')}
                          </span>
                        ) : (
                          <span className="fs-card__res">{t('formation.bench.reserve')}</span>
                        )}
                        <span className="visually-hidden">{preferRow}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 10. Hành động */}
          <div className="fs-actions" role="group" aria-label={t('formation.action.group')}>
            <div className="fs-tools">
              {canRemove && selectedSlot !== null ? (
                <StageRoundButton
                  icon="minus"
                  label={t('formation.action.remove')}
                  caption={t('formation.action.remove')}
                  testId="formation-remove"
                  onClick={() => c.removeSlot(selectedSlot)}
                />
              ) : null}
              <StageRoundButton
                icon="auto"
                label={t('formation.action.auto')}
                caption={t('formation.action.auto')}
                testId="formation-auto"
                onClick={c.arrange}
              />
              <StageRoundButton
                icon="trash"
                label={t('formation.action.clear')}
                caption={t('formation.action.clear')}
                testId="formation-clear"
                disabled={count === 0}
                onClick={c.clearAll}
              />
            </div>
            {startReason ? (
              <p id={START_REASON_ID} className="fs-reason st-outline">
                {startReason}
              </p>
            ) : null}
            <StageCta
              className="btn--primary fs-start"
              icon="battle"
              testId="formation-start"
              disabled={startDisabled}
              busy={startBusy}
              silent={startDisabled}
              aria-describedby={startReason ? START_REASON_ID : undefined}
              onClick={c.onStart}
            >
              {t('formation.action.start')}
            </StageCta>
          </div>
        </div>
      </SceneFrame>

      <InProgressDialog c={c} />
    </>
  );
}

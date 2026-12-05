import type { ReactElement } from 'react';
import type { Slot } from '../../../../contracts/battle';
import {
  Button,
  EmptyState,
  GridGroup,
  Icon,
  InlineError,
  LinkButton,
  Panel,
  Portrait,
  RoleBadge,
  SlotGrid,
  t,
} from '../_shared/platform';
import { IconTag, Notice, ScreenFrame, cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { useRowTop } from '../_shared/useRowTop';
import { errorText, formationErrorText, policyDesc, policyName, rowName, slotPositionText } from '../_shared/text';
import { slotOfHero } from './logic';
import type { FormationContext } from './logic';
import { InProgressDialog } from './InProgressDialog';
import {
  KEYBOARD_HINT_ID,
  POLICIES,
  START_REASON_ID,
  THREAT_ICON,
  useFormationContext,
  useFormationController,
} from './useFormationController';
import './FormationScreen.css';

export function FormationScreen(): ReactElement {
  const ctx = useFormationContext();

  if (!ctx) {
    return (
      <ScreenFrame
        name="formation"
        title={t('formation.title')}
        back={{ to: { name: 'hub' }, label: t('common.backToHub') }}
      >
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
      </ScreenFrame>
    );
  }
  return <FormationBody key={`${ctx.mode}/${ctx.contentId}`} ctx={ctx} />;
}

function FormationBody({ ctx }: { ctx: FormationContext }): ReactElement {
  const c = useFormationController(ctx);
  const {
    content, view, rules, benchHeroes, levelOf, nameOf, slots, policy, selection, selectedSlot, canRemove,
    status, statusSeq, threatOn, threats, unknownThreat, covered, count, enemyBySlot, newcomers, newcomerIds,
    subtitle, backLabel, lockText, lockLinkTo, lockGoText, startReason, enemySummary, saveStatus, joinList,
    startDisabled, startBusy, serverError, afterForfeit, rootRef, errorsRef, radioRefs,
    tap, removeSlot, arrange, clearAll, changePolicy, onPolicyKey, onKeyDown, toggleThreat, onStart,
    allyKind, allyCell, enemyCell,
  } = c;
  const bp = useBreakpoint();
  const layoutRef = useRowTop<HTMLDivElement>();
  const isMobile = bp === 'mobile';
  const startReasonId = START_REASON_ID;
  const keyboardHintId = KEYBOARD_HINT_ID;

  const renderAlly = (slot: Slot): ReactElement => {
    const heroId = slots[slot];
    const kind = allyKind(slot);
    const isSelected = selection?.type === 'slot' && selection.slot === slot;
    const checkMark = isSelected ? <Icon name="check" size={16} className="mt-formation__check" /> : null;
    if (kind === 'blocked' && ctx.device) {
      return (
        <span className="mt-formation__cell mt-formation__cell--ally" data-testid={`formation-slot-${slot}`}>
          <Portrait defId={ctx.device.enemyId} size="md" side="ally" />
          <span className="mt-formation__celltext">
            <span className="mt-formation__name">{t('role.device')}</span>
            <span className="mt-formation__reasonline">
              <Icon name="lock" size={16} />
              {t('formation.cell.blockedBy')}
            </span>
          </span>
          {checkMark}
        </span>
      );
    }
    if (heroId != null) {
      return (
        <span className="mt-formation__cell mt-formation__cell--ally" data-testid={`formation-slot-${slot}`}>
          <Portrait defId={heroId} size="md" side="ally" />
          <span className="mt-formation__celltext">
            <span className="mt-formation__name">{nameOf(heroId)}</span>
            <span className="mt-formation__lv num">{t('common.levelShort', { level: levelOf(heroId) })}</span>
            {covered.includes(slot) ? <span className="mt-formation__covered">{t('formation.covered')}</span> : null}
          </span>
          {checkMark}
        </span>
      );
    }
    if (kind === 'full') {
      return (
        <span
          className="mt-formation__cell mt-formation__cell--empty mt-formation__cell--full"
          data-testid={`formation-slot-${slot}`}
        >
          <span className="mt-formation__reasonline">
            <Icon name="lock" size={16} />
            {t('formation.cell.full', { limit: rules.limit })}
          </span>
          {checkMark}
        </span>
      );
    }
    return (
      <span className="mt-formation__cell mt-formation__cell--empty" data-testid={`formation-slot-${slot}`}>
        <Icon name="plus" size={20} />
        <span className="mt-formation__name">{t('common.empty')}</span>
        {checkMark}
      </span>
    );
  };

  const renderEnemy = (slot: Slot): ReactElement | null => {
    const unit = enemyBySlot.get(slot);
    if (!unit) return null;
    return (
      <span className="mt-formation__cell mt-formation__cell--enemy">
        <Portrait defId={unit.defId} size="sm" side="enemy" boss={content.enemies[unit.defId]?.isBoss === true} />
        <span className="mt-formation__lv num">{t('common.levelShort', { level: unit.level })}</span>
      </span>
    );
  };

  const enemyGrid = (
    <SlotGrid
      side="enemy"
      orientation={bp === 'desktop' ? 'horizontal' : 'vertical'}
      showRowLabels
      label={t('formation.enemy.title', { total: ctx.waves })}
      renderCell={renderEnemy}
      cellProps={enemyCell}
      testId="formation-enemy-grid"
    />
  );

  return (
    <ScreenFrame
      name="formation"
      title={t('formation.title')}
      subtitle={subtitle}
      back={{ to: ctx.back, label: backLabel }}
    >
      <div className="mt-formation" ref={rootRef} onKeyDown={onKeyDown} data-locked={ctx.locked ? 'true' : undefined}>
        {ctx.locked ? (
          <Notice tone="danger" role="alert" testId="formation-lock-reason">
            <span>{lockText}</span>{' '}
            <LinkButton to={lockLinkTo} size="sm" variant="secondary" icon="forward">
              {lockGoText}
            </LinkButton>
          </Notice>
        ) : null}
        {view.activeBattleId != null ? (
          <Notice tone="amber" role="status">
            <span>{t('formation.activeBattle.text')}</span>
            <span>
              <LinkButton to={{ name: 'battle' }} size="sm" variant="secondary">
                {t('formation.activeBattle.go')}
              </LinkButton>
            </span>
          </Notice>
        ) : null}
        {newcomers.length > 0 ? (
          <Notice tone="amber" testId="formation-recruit-hint">
            {t('formation.recruit.hint', { name: joinList(newcomers.map((h) => nameOf(h.id))) })}
          </Notice>
        ) : null}
        {afterForfeit ? (
          <Notice tone="ok" role="status">
            {t('formation.forfeited')}
          </Notice>
        ) : null}

        <div className="mt-formation__layout mt-layout" ref={layoutRef}>
          <div className="mt-formation__main">
            <div className="mt-row mt-formation__info">
              {ctx.recommendedLevel !== null ? (
                <IconTag icon="star" tone="signal">
                  {t('formation.info.recommended', { level: ctx.recommendedLevel })}
                </IconTag>
              ) : null}
              <IconTag icon="flag">{t('formation.info.waves', { count: ctx.waves })}</IconTag>
              {ctx.enemyPolicy ? (
                <IconTag icon={ctx.enemyPolicy} tone="amber">
                  {t('formation.info.enemyPolicy', { name: policyName(ctx.enemyPolicy) })}
                </IconTag>
              ) : null}
              {ctx.kind === null ? (
                <IconTag icon="info" testId="formation-not-saved">
                  {t('formation.info.notSaved')}
                </IconTag>
              ) : null}
            </div>

            <GridGroup className="mt-formation__grids">
              <div className="mt-formation__side mt-formation__side--ally">
                <div className="mt-formation__sidehead">
                  <h2 className="mt-formation__sidetitle">{t('formation.ally.title')}</h2>
                  <span className="mt-formation__counts">
                    {saveStatus ? (
                      <span className="mt-small mt-faint" role="status" data-testid="formation-save-status">
                        {saveStatus === 'saving' ? t('formation.save.saving') : t('formation.save.saved')}
                      </span>
                    ) : null}
                    <span
                      className="num mt-formation__count"
                      data-testid="formation-count"
                      aria-label={t('formation.countLabel', { count, limit: ctx.limit })}
                    >
                      {t('formation.count', { count, limit: ctx.limit })}
                    </span>
                  </span>
                </div>
                <div role="group" aria-label={t('formation.ally.title')} aria-describedby={keyboardHintId}>
                  <SlotGrid
                    side="ally"
                    orientation={isMobile ? 'vertical' : 'horizontal'}
                    showRowLabels
                    label={t('formation.ally.title')}
                    renderCell={renderAlly}
                    cellProps={allyCell}
                    onActivate={(slot) => tap({ type: 'slot', slot })}
                    testId="formation-grid"
                  />
                </div>
              </div>

              <div className="mt-formation__controls">
                <p className="mt-formation__status" role="status" aria-live="polite" data-testid="formation-status">
                  <span key={statusSeq}>{status}</span>
                </p>
                <div className="mt-formation__toolrow">
                  {canRemove && selectedSlot !== null ? (
                    <Button
                      icon="trash"
                      variant="secondary"
                      data-testid="formation-remove"
                      onClick={() => removeSlot(selectedSlot)}
                    >
                      {t('formation.action.remove')}
                    </Button>
                  ) : null}
                  {/* Công cụ xếp nhanh nằm cạnh lưới; chân ghim chỉ giữ nút Ra khơi. */}
                  <Button size="sm" variant="secondary" icon="auto" data-testid="formation-auto" onClick={arrange}>
                    {t('formation.action.auto')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="trash"
                    data-testid="formation-clear"
                    disabled={count === 0}
                    onClick={clearAll}
                  >
                    {t('formation.action.clear')}
                  </Button>
                </div>
                <div className="mt-formation__legend" aria-label={t('formation.legend.title')} role="group">
                  <span className="mt-formation__legenditem">
                    <Icon name="cover" size={16} />
                    {t('formation.legend.covered')}
                  </span>
                  <span className="mt-formation__legenditem">
                    <Icon name="warning" size={16} />
                    {t('formation.legend.danger')}
                  </span>
                  <span className="mt-formation__legenditem">
                    <Icon name="lock" size={16} />
                    {t('formation.legend.blocked')}
                  </span>
                </div>
                <p id={keyboardHintId} className="mt-faint mt-small" data-testid="formation-keyboard-hint">
                  {t('formation.keyboardHint')}
                </p>
                <p className="mt-faint mt-small">{t('formation.coverRule')}</p>
              </div>

              {isMobile ? (
                <details className="mt-formation__side mt-formation__side--enemy mt-formation__enemydet">
                  <summary className="mt-formation__summary" data-testid="formation-enemy-toggle">
                    <span className="mt-formation__sidetitle">{t('formation.enemy.title', { total: ctx.waves })}</span>
                    <span className="mt-faint mt-small">{enemySummary}</span>
                  </summary>
                  {enemyGrid}
                </details>
              ) : (
                <div className="mt-formation__side mt-formation__side--enemy">
                  <h2 className="mt-formation__sidetitle">{t('formation.enemy.title', { total: ctx.waves })}</h2>
                  {enemyGrid}
                </div>
              )}
            </GridGroup>
          </div>

          <div className="mt-formation__aside">
          <div className="mt-formation__side-col">
            <Panel title={t('formation.bench.title')}>
              {benchHeroes.length === 0 ? (
                <p className="mt-faint">{t('formation.bench.none')}</p>
              ) : (
                <ul className="mt-formation__bench">
                  {benchHeroes.map((hero) => {
                    const at = slotOfHero(slots, hero.id);
                    const pressed = selection?.type === 'bench' && selection.heroId === hero.id;
                    const isNew = newcomerIds.has(hero.id);
                    return (
                      <li key={hero.id}>
                        <button
                          type="button"
                          className={cx('mt-formation__benchbtn', isNew && 'mt-pulse')}
                          aria-pressed={pressed}
                          data-placed={at !== null ? 'true' : 'false'}
                          data-hero={hero.id}
                          data-testid={`bench-${hero.id}`}
                          onClick={() => tap({ type: 'bench', heroId: hero.id })}
                        >
                          <Portrait defId={hero.id} size="sm" side="ally" />
                          {pressed ? <Icon name="check" size={16} className="mt-formation__benchcheck" /> : null}
                          <span className="mt-formation__benchinfo">
                            <span className="mt-formation__benchname">{nameOf(hero.id)}</span>
                            <span className="mt-row mt-formation__benchtags">
                              <span className="num">{t('common.levelShort', { level: levelOf(hero.id) })}</span>
                              <RoleBadge role={hero.role} />
                              <IconTag icon={hero.recommendedRow === 'front' ? 'shield' : 'target'}>
                                {t('formation.bench.prefers', { row: rowName(hero.recommendedRow) })}
                              </IconTag>
                              {at !== null ? (
                                <IconTag icon="check" tone="signal">
                                  {t('formation.bench.inTeam')}
                                </IconTag>
                              ) : null}
                              {isNew ? (
                                <IconTag icon="star" tone="amber">
                                  {t('common.new')}
                                </IconTag>
                              ) : null}
                            </span>
                            <span className="mt-faint mt-small">
                              {at !== null
                                ? t('formation.bench.placedAt', { position: slotPositionText(at) })
                                : t('formation.bench.reserve')}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel>
              <details className="mt-formation__details" open={threats.length > 0}>
                <summary className="mt-formation__summary" data-testid="formation-threat-toggle">
                  <strong className="mt-formation__summarytitle">{t('formation.threat.title')}</strong>
                </summary>
                <div className="mt-formation__detailsbody">
              {threats.length === 0 ? (
                <p>{unknownThreat ? t('formation.threat.unknown') : t('formation.threat.none')}</p>
              ) : (
                <ul className="mt-formation__threats">
                  {threats.map((info) => {
                    const on = threatOn.includes(info.kind);
                    const kindName = t(`formation.threat.${info.kind}.name`);
                    return (
                      <li key={info.kind} className="mt-formation__threat">
                        <div className="mt-row mt-row--between">
                          <span className="mt-formation__threatname">
                            <Icon name={THREAT_ICON[info.kind]} size={20} />
                            <strong>{kindName}</strong>
                          </span>
                          <Button
                            size="sm"
                            icon={on ? 'check' : 'eye'}
                            variant="secondary"
                            aria-pressed={on}
                            aria-label={t('formation.threat.toggleLabel', {
                              action: t(`formation.threat.${info.kind}.toggle`),
                              name: kindName,
                            })}
                            data-testid={`formation-threat-${info.kind}`}
                            onClick={() => toggleThreat(info.kind)}
                          >
                            {t(`formation.threat.${info.kind}.toggle`)}
                          </Button>
                        </div>
                        <p className="mt-small">{t('formation.threat.by', { names: joinList(info.unitIds.map(nameOf)) })}</p>
                        <p className="mt-faint mt-small">{t(`formation.threat.${info.kind}.desc`)}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
              {!unknownThreat && ctx.waves > 1 ? (
                <p className="mt-faint mt-small mt-formation__note">{t('formation.threat.laterWaves')}</p>
              ) : null}
              <p className="mt-faint mt-small mt-formation__note">{t('formation.threat.note')}</p>
                </div>
              </details>
            </Panel>

            <Panel>
              <details className="mt-formation__details">
                <summary className="mt-formation__summary" data-testid="formation-policy-toggle">
                  <strong className="mt-formation__summarytitle">{t('formation.policy.title')}</strong>
                  <span className="mt-small mt-formation__summarynow">
                    <Icon name={policy} size={16} />
                    {policyName(policy)}
                  </span>
                </summary>
                <div className="mt-formation__detailsbody">
              <p className="mt-faint mt-small">{t('formation.policy.intro')}</p>
              <div
                className="mt-formation__policies"
                role="radiogroup"
                aria-label={t('formation.policy.label')}
                onKeyDown={onPolicyKey}
              >
                {POLICIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={policy === id}
                    tabIndex={policy === id ? 0 : -1}
                    className="mt-formation__policy"
                    data-testid={`policy-${id}`}
                    ref={(el) => {
                      radioRefs.current[id] = el;
                    }}
                    onClick={() => changePolicy(id)}
                  >
                    <span className="mt-formation__policyhead">
                      <Icon name={id} size={20} />
                      <strong>{policyName(id)}</strong>
                    </span>
                    <span className="mt-small">{policyDesc(id, content.catalog.rules)}</span>
                  </button>
                ))}
              </div>
                </div>
              </details>
            </Panel>

            {serverError?.kind === 'formation' ? (
              <div
                ref={errorsRef}
                tabIndex={-1}
                role="alert"
                className="mt-formation__errors"
                data-testid="formation-errors"
              >
                <strong>{t('formation.errors.title')}</strong>
                <ul>
                  {serverError.codes.length === 0 ? (
                    <li>{errorText('formationInvalid')}</li>
                  ) : (
                    serverError.codes.map((code, i) => <li key={`${code}-${i}`}>{formationErrorText(code)}</li>)
                  )}
                </ul>
              </div>
            ) : null}
            {serverError?.kind === 'locked' ? (
              <div className="mt-stack">
                <InlineError message={errorText('locked')} />
                <div>
                  <LinkButton to={ctx.back} variant="ghost" size="sm" icon="back">
                    {t('formation.back.link')}
                  </LinkButton>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-formation__bar" role="group" aria-label={t('formation.action.group')}>
            {serverError?.kind === 'timeout' ? <InlineError message={t('formation.launchTimeout')} /> : null}
            {serverError?.kind === 'code' ? <InlineError message={errorText(serverError.code)} /> : null}
            {startReason ? (
              <p id={startReasonId} className="mt-formation__reason mt-small">
                {startReason}
              </p>
            ) : null}
            <div className="mt-formation__buttons">
              <Button
                variant="primary"
                size="lg"
                icon="battle"
                block
                className="mt-formation__start"
                data-testid="formation-start"
                aria-disabled={startDisabled ? 'true' : undefined}
                silent={startDisabled}
                busy={startBusy}
                aria-describedby={startReason ? startReasonId : undefined}
                onClick={onStart}
              >
                {t('formation.action.start')}
              </Button>
            </div>
          </div>
          </div>
        </div>
      </div>

      <InProgressDialog c={c} />
    </ScreenFrame>
  );
}

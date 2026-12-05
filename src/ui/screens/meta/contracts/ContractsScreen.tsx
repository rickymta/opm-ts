import { useId } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';
import type { ChallengeDef, ContractDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { lockReasonText, lockTargetStage, requirementLockReason } from '../_shared/unlock';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineError,
  LinkButton,
  Meter,
  Panel,
  Portrait,
  ResourceChip,
  RoleBadge,
  t,
  useContentIndex,
  useProfileView,
} from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import { resourceName, rowName, slotPositionText, stageCode, unitName } from '../_shared/text';
import { IconTag, MiniGrid, Notice, RewardList, ScreenFrame, cx } from '../_shared/ui';
import type { Tone } from '../_shared/ui';
import {
  challengeFacts,
  challengePortrait,
  challengeState,
  contractState,
  tokensShort,
  waveUnits,
} from './logic';
import { noop, useContractsController } from './useContractsController';
import type { SignOutcome } from './useContractsController';
import type { TokenSource } from './logic';
import './ContractsScreen.css';

export function ContractsScreen(): ReactElement {
  const breakpoint = useBreakpoint();
  const accordion = breakpoint === 'mobile';
  const {
    content, profile, derived, tokens, earn, contractRows, challenges, clearsOf, tab, setTab, tabIds, panelId, onTabKey,
    selectedId, activate, signedTotal, clearedTotal, signingId, anySigning, outcomes, confirming, confirmMessage,
    requestSign, sign, cancelConfirm, onListKey,
  } = useContractsController(accordion);

  const renderContractDetail = (contract: ContractDef, heading: 'h2' | 'h4'): ReactElement => (
    <ContractDetail
      contract={contract}
      state={contractState(contract.id, profile.contracts, derived.availableContractIds)}
      tokens={tokens}
      earn={earn}
      busy={signingId === contract.id}
      otherBusy={anySigning && signingId !== contract.id}
      outcome={outcomes[contract.id]}
      heading={heading}
      onSign={() => requestSign(contract)}
    />
  );

  const renderChallengeDetail = (challenge: ChallengeDef, heading: 'h2' | 'h4'): ReactElement => (
    <ChallengeDetail challenge={challenge} unlockedIds={derived.unlockedChallengeIds} heading={heading} />
  );

  const items: ReactElement[] =
    tab === 'contracts'
      ? contractRows.map(({ contract, state, short }) => {
          const selected = selectedId === contract.id;
          return (
            <ListItem
              key={contract.id}
              testId={`contract-${contract.id}`}
              state={state}
              selected={selected}
              accordion={accordion}
              panelId={`${panelId}-${contract.id}`}
              tabbable={selected}
              onActivate={() => activate(contract.id)}
              detail={accordion && selected ? renderContractDetail(contract, 'h4') : null}
            >
              <ContractItemBody contract={contract} state={state} short={short} />
            </ListItem>
          );
        })
      : challenges.map((challenge) => {
          const selected = selectedId === challenge.id;
          const state = challengeState(challenge.id, derived.unlockedChallengeIds);
          return (
            <ListItem
              key={challenge.id}
              testId={`challenge-${challenge.id}`}
              state={state}
              kind={challenge.kind}
              selected={selected}
              accordion={accordion}
              panelId={`${panelId}-${challenge.id}`}
              tabbable={selected}
              onActivate={() => activate(challenge.id)}
              detail={accordion && selected ? renderChallengeDetail(challenge, 'h4') : null}
            >
              <ChallengeItemBody challenge={challenge} state={state} clears={clearsOf(challenge.id)} />
            </ListItem>
          );
        });

  const selectedContract = tab === 'contracts' && selectedId ? content.contracts[selectedId] : undefined;
  const selectedChallenge = tab === 'challenges' && selectedId ? content.challenges[selectedId] : undefined;
  const detail =
    !accordion && selectedContract
      ? renderContractDetail(selectedContract, 'h2')
      : !accordion && selectedChallenge
        ? renderChallengeDetail(selectedChallenge, 'h2')
        : null;

  const isContracts = tab === 'contracts';
  const progress = isContracts ? (
    <ProgressLine
      testId="contracts-progress"
      label={t('contracts.progress.signed', { signed: signedTotal, total: content.catalog.contracts.length })}
      value={signedTotal}
      max={content.catalog.contracts.length}
    />
  ) : (
    <ProgressLine
      testId="challenges-progress"
      label={t('contracts.progress.cleared', { n: clearedTotal, total: content.catalog.challenges.length })}
      value={clearedTotal}
      max={content.catalog.challenges.length}
    />
  );

  return (
    <ScreenFrame
      name="contracts"
      title={t('contracts.title')}
      subtitle={t('contracts.subtitle')}
      actions={<ResourceChip kind="tokens" value={tokens} />}
    >
      <div className="mt-ct__tabs" role="tablist" aria-label={t('contracts.tabs.label')} onKeyDown={onTabKey}>
        <button
          type="button"
          role="tab"
          id={tabIds.contracts}
          className={cx('mt-ct__tab', isContracts && 'is-active')}
          aria-selected={isContracts}
          aria-controls={panelId}
          tabIndex={isContracts ? 0 : -1}
          data-testid="contracts-tab-contracts"
          onClick={() => setTab('contracts')}
        >
          {t('contracts.tab.contracts', { signed: signedTotal, total: content.catalog.contracts.length })}
        </button>
        <button
          type="button"
          role="tab"
          id={tabIds.challenges}
          className={cx('mt-ct__tab', !isContracts && 'is-active')}
          aria-selected={!isContracts}
          aria-controls={panelId}
          tabIndex={!isContracts ? 0 : -1}
          data-testid="contracts-tab-challenges"
          onClick={() => setTab('challenges')}
        >
          {t('contracts.tab.challenges', { n: clearedTotal, total: content.catalog.challenges.length })}
        </button>
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={isContracts ? tabIds.contracts : tabIds.challenges}
        className={cx('mt-ct__panel', !accordion && 'mt-layout')}
      >
        <div className="mt-ct__listcol">
          <div className="mt-ct__listhead">
            {progress}
            <p className="mt-faint mt-small">{t(isContracts ? 'contracts.contracts.desc' : 'contracts.challenges.desc')}</p>
          </div>
          {items.length === 0 ? (
            <EmptyState icon="info" title={t(isContracts ? 'contracts.empty.title' : 'contracts.challengeEmpty.title')}>
              {t(isContracts ? 'contracts.empty.text' : 'contracts.challengeEmpty.text')}
            </EmptyState>
          ) : (
            <ul
              className="mt-ct__list"
              aria-label={t(isContracts ? 'contracts.list.contracts' : 'contracts.list.challenges')}
              onKeyDown={onListKey}
            >
              {items}
            </ul>
          )}
        </div>
        {detail ? (
          <div className="mt-ct__detailcol">
            <Panel as="section" className="mt-ct__detailpanel">
              {detail}
            </Panel>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming !== undefined}
        title={t('contracts.confirm.title')}
        message={confirmMessage}
        confirmLabel={t('contracts.sign')}
        busy={anySigning}
        onConfirm={() => {
          if (confirming) void sign(confirming);
        }}
        onCancel={cancelConfirm}
      />
    </ScreenFrame>
  );
}

function ProgressLine(props: { testId: string; label: string; value: number; max: number }): ReactElement {
  return (
    <div className="mt-ct__progress" data-testid={props.testId}>
      <Meter value={props.value} max={props.max} label={props.label} showValue={false} tone="ok" />
    </div>
  );
}

// ── Mục danh sách ────────────────────────────────────────────────────────────────────
/**
 * Một mục danh sách. ≥ 768: nút chọn (một điểm dừng Tab — mục đang chọn; mũi tên đổi mục,
 * Enter chọn), `aria-current` khi chọn. < 768: tiêu đề accordion (`aria-expanded`), chi tiết
 * mở ngay dưới mục.
 */
function ListItem(props: {
  testId: string;
  state: string;
  kind?: string;
  selected: boolean;
  accordion: boolean;
  panelId: string;
  tabbable: boolean;
  onActivate: () => void;
  detail: ReactNode;
  children: ReactNode;
}): ReactElement {
  const { selected, accordion } = props;
  return (
    <li className={cx('mt-ct__entry', selected && 'is-selected')}>
      <button
        type="button"
        className="mt-ct__item"
        data-testid={props.testId}
        data-state={props.state}
        data-kind={props.kind}
        data-list-item=""
        aria-current={!accordion && selected ? 'true' : undefined}
        aria-expanded={accordion ? selected : undefined}
        aria-controls={accordion && selected ? props.panelId : undefined}
        tabIndex={accordion || props.tabbable ? 0 : -1}
        onClick={props.onActivate}
      >
        {props.children}
        <span className="mt-ct__item-mark" aria-hidden="true">
          {accordion ? <Icon name={selected ? 'chevronUp' : 'chevronDown'} size={20} /> : selected ? <Icon name="check" size={16} /> : null}
        </span>
      </button>
      {props.detail ? (
        <div id={props.panelId} className="mt-ct__inline">
          {props.detail}
        </div>
      ) : null}
    </li>
  );
}

function ContractItemBody(props: { contract: ContractDef; state: 'signed' | 'available' | 'locked'; short: number }): ReactElement {
  const { contract, state, short } = props;
  const tag: { icon: IconName; tone: Tone; label: string } =
    state === 'signed'
      ? { icon: 'check', tone: 'ok', label: t('contracts.state.signed') }
      : state === 'locked'
        ? { icon: 'lock', tone: 'default', label: t('contracts.state.locked') }
        : short > 0
          ? { icon: 'warning', tone: 'amber', label: t('contracts.state.short') }
          : { icon: 'unlock', tone: 'signal', label: t('contracts.state.available') };
  return (
    <>
      <span className="mt-ct__item-portrait">
        <Portrait defId={contract.heroId} size="sm" dimmed={state === 'locked'} />
      </span>
      <span className="mt-ct__item-main">
        <span className="mt-ct__item-name">{t(contract.nameKey)}</span>
        <span className="mt-ct__item-sub">
          <Icon name="tokens" size={14} />
          {t('contracts.item.price', { cost: formatNumber(contract.costTokens) })}
        </span>
      </span>
      <span className="mt-ct__item-tag">
        <IconTag icon={tag.icon} tone={tag.tone}>
          {tag.label}
        </IconTag>
      </span>
    </>
  );
}

function ChallengeItemBody(props: { challenge: ChallengeDef; state: 'open' | 'locked'; clears: number }): ReactElement {
  const { challenge, state, clears } = props;
  const content = useContentIndex();
  const art = challengePortrait(challenge, content.enemies);
  const tag: { icon: IconName; tone: Tone; label: string } =
    state === 'locked'
      ? { icon: 'lock', tone: 'default', label: t('common.locked') }
      : clears > 0
        ? { icon: 'check', tone: 'ok', label: t('contracts.item.cleared', { n: clears }) }
        : { icon: 'unlock', tone: 'signal', label: t('contracts.state.available') };
  return (
    <>
      <span className="mt-ct__item-portrait">
        {art ? (
          <Portrait defId={art.defId} size="sm" side={art.side} boss={art.boss} dimmed={state === 'locked'} />
        ) : (
          <Icon name={challenge.kind === 'survival' ? 'hourglass' : 'shield'} size={24} />
        )}
      </span>
      <span className="mt-ct__item-main">
        <span className="mt-ct__item-name">{t(challenge.nameKey)}</span>
        <span className="mt-ct__item-sub">
          {t('contracts.item.challengeLine', {
            kind: t(`contracts.kind.${challenge.kind}`),
            level: t('common.recommendedLevel', { level: challenge.recommendedLevel }),
          })}
        </span>
      </span>
      <span className="mt-ct__item-tag">
        <IconTag icon={tag.icon} tone={tag.tone}>
          {tag.label}
        </IconTag>
      </span>
    </>
  );
}

// ── Chi tiết giấy chiêu mộ (nội dung cũ của ContractCard, bỏ phần đầu thẻ đã lên danh sách) ──
function ContractDetail(props: {
  contract: ContractDef;
  state: 'signed' | 'available' | 'locked';
  tokens: number;
  earn: TokenSource | undefined;
  busy: boolean;
  otherBusy: boolean;
  outcome: SignOutcome | undefined;
  heading: 'h2' | 'h4';
  onSign: () => void;
}): ReactElement {
  const { contract, state, tokens, earn, busy, otherBusy, outcome, onSign } = props;
  const Heading = props.heading;
  const content = useContentIndex();
  const reasonId = useId();
  const hero = content.heroes[contract.heroId];
  const stage = contract.requiresStageId ? content.stages[contract.requiresStageId] : undefined;
  const short = tokensShort(contract.costTokens, tokens);
  const { profile, derived } = useProfileView();
  const { nextStageId } = derived;
  const view = { profile, derived };
  const reason = requirementLockReason(contract.requiresStageId, view);
  const targetStage = state === 'locked' ? lockTargetStage(reason, view) : null;
  const targetDef = targetStage ? content.stages[targetStage] : undefined;
  const heroName = unitName(content, contract.heroId);
  const blocked = short > 0 || otherBusy;

  return (
    <article
      className={cx('mt-ct__detail', `is-${state}`)}
      data-testid={`contract-detail-${contract.id}`}
      aria-busy={busy || undefined}
    >
      <header className="mt-ct__dhead">
        <Portrait defId={contract.heroId} size="lg" dimmed={state === 'locked'} />
        <div className="mt-ct__dtitles">
          <Heading className="mt-ct__dname">{heroName}</Heading>
          <p className="mt-ct__dsub">{t(contract.nameKey)}</p>
          <div className="mt-row">
            {hero ? <RoleBadge role={hero.role} /> : null}
            {hero ? <IconTag icon="flag">{rowName(hero.recommendedRow)}</IconTag> : null}
            {state === 'signed' ? (
              <IconTag icon="check" tone="ok">
                {t('contracts.state.signed')}
              </IconTag>
            ) : state === 'locked' ? (
              <IconTag icon="lock">{t('contracts.state.locked')}</IconTag>
            ) : null}
          </div>
        </div>
      </header>
      <p className="mt-ct__desc">{t(contract.descKey)}</p>
      <dl className="mt-kv">
        <dt>{t('contracts.condition')}</dt>
        <dd>
          {stage
            ? t('contracts.requires', { code: stageCode(content, stage), name: t(stage.nameKey) })
            : t('contracts.requiresNone')}
        </dd>
      </dl>
      {state !== 'signed' ? (
        <div className="mt-ct__price">
          <span className="mt-faint mt-small">{t('contracts.cost')}</span>
          <span className="mt-ct__price-line">
            <Icon name="tokens" size={24} />
            <span className="mt-ct__price-num num">{formatNumber(contract.costTokens)}</span>
            <span>{resourceName('tokens')}</span>
          </span>
          <span className="mt-small mt-ct__have">{t('contracts.have', { n: formatNumber(tokens) })}</span>
        </div>
      ) : null}

      {state !== 'signed' ? (
        <LinkButton variant="ghost" size="sm" to={{ name: 'hero', heroId: contract.heroId }} className="mt-ct__sublink">
          {t('contracts.viewHero')}
        </LinkButton>
      ) : null}

      <div className="mt-ct__actions">
        {state === 'available' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              busy={busy}
              silent={blocked}
              aria-disabled={blocked ? 'true' : undefined}
              data-testid={`contract-sign-${contract.id}`}
              aria-describedby={short > 0 ? reasonId : undefined}
              onClick={blocked ? noop : onSign}
            >
              {t('contracts.signCost', { cost: formatNumber(contract.costTokens) })}
            </Button>
            {short > 0 ? (
              <>
                <span id={reasonId} className="mt-ct__short" data-testid={`contract-short-${contract.id}`}>
                  <Icon name="warning" size={14} /> {t('contracts.short', { n: formatNumber(short) })}
                </span>
                <div className="mt-ct__need">
                  <Meter
                    value={Math.min(tokens, contract.costTokens)}
                    max={contract.costTokens}
                    label={resourceName('tokens')}
                    tone="amber"
                  />
                  {earn ? (
                    <LinkButton
                      variant="secondary"
                      size="sm"
                      data-testid={`contract-earn-${contract.id}`}
                      to={
                        earn.kind === 'stage'
                          ? { name: 'campaign', stageId: earn.stageId }
                          : { name: 'formation', mode: 'challenge', contentId: earn.challengeId }
                      }
                    >
                      {earn.kind === 'stage'
                        ? t('contracts.earn.stage', { code: stageCode(content, content.stages[earn.stageId]), n: earn.tokens })
                        : t('contracts.earn.challenge', {
                            name: content.challenges[earn.challengeId]
                              ? t(content.challenges[earn.challengeId]!.nameKey)
                              : earn.challengeId,
                            n: earn.tokens,
                          })}
                    </LinkButton>
                  ) : (
                    <span className="mt-faint mt-small" data-testid={`contract-earn-${contract.id}`}>
                      {t('contracts.earn.none')}
                    </span>
                  )}
                </div>
              </>
            ) : null}
          </>
        ) : null}
        {state === 'locked' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              silent
              locked
              reason={lockReasonText(reason, content)}
              data-testid={`contract-sign-${contract.id}`}
              onClick={noop}
            >
              {t('contracts.signCost', { cost: formatNumber(contract.costTokens) })}
            </Button>
            {targetStage && targetDef ? (
              <LinkButton variant="secondary" size="sm" to={{ name: 'campaign', stageId: targetStage }}>
                {t('contracts.lockGo', { code: stageCode(content, targetDef) })}
              </LinkButton>
            ) : null}
          </>
        ) : null}
        {state === 'signed' ? (
          <LinkButton
            variant="primary"
            size="lg"
            data-testid={`contract-view-${contract.id}`}
            to={{ name: 'hero', heroId: contract.heroId }}
          >
            {t('contracts.viewSigned', { name: heroName })}
          </LinkButton>
        ) : null}
        {outcome?.kind === 'ok' ? (
          <Notice tone="ok" role="status">
            <span>{outcome.text}</span>
            {nextStageId ? (
              <LinkButton
                variant="secondary"
                size="sm"
                data-testid={`contract-team-${contract.id}`}
                to={{ name: 'formation', mode: 'stage', contentId: nextStageId }}
              >
                {t('contracts.toTeam')}
              </LinkButton>
            ) : null}
          </Notice>
        ) : null}
        {outcome?.kind === 'error' ? <InlineError message={outcome.text} /> : null}
      </div>
    </article>
  );
}

// ── Chi tiết thử thách (nội dung cũ của ChallengeCard) ───────────────────────────────
function ChallengeDetail(props: {
  challenge: ChallengeDef;
  unlockedIds: readonly string[];
  heading: 'h2' | 'h4';
}): ReactElement {
  const { challenge, unlockedIds } = props;
  const Heading = props.heading;
  const content = useContentIndex();
  const { profile, derived } = useProfileView();
  const state = challengeState(challenge.id, unlockedIds);
  const facts = challengeFacts(challenge);
  const progress = profile.challenges[challenge.id];
  const clears = progress?.clears ?? 0;
  const wavesUnits = challenge.waves.map((wave) => waveUnits(wave, content.enemies));
  const units = wavesUnits[0] ?? [];
  const laterWaves = wavesUnits.slice(1);
  const view = { profile, derived };
  const reason = requirementLockReason(challenge.requiresStageId, view);
  const targetStage = state === 'locked' ? lockTargetStage(reason, view) : null;
  const targetDef = targetStage ? content.stages[targetStage] : undefined;
  const claimed = profile.claimedTx.includes(`challenge:${challenge.id}:first`);
  const survival = challenge.kind === 'survival';

  return (
    <article className={cx('mt-ct__detail', `is-${state}`)} data-testid={`challenge-detail-${challenge.id}`}>
      <div className="mt-row">
        <IconTag icon={survival ? 'hourglass' : 'shield'} tone="signal">
          {t(`contracts.kind.${challenge.kind}`)}
        </IconTag>
        <IconTag icon={state === 'open' ? 'unlock' : 'lock'} tone={state === 'open' ? 'signal' : 'default'}>
          {state === 'open' ? t('contracts.state.available') : t('common.locked')}
        </IconTag>
      </div>
      <Heading className="mt-ct__dname">{t(challenge.nameKey)}</Heading>
      <p className="mt-ct__desc">{t(challenge.descKey)}</p>
      <div className="mt-ct__rule">
        <span className="mt-ct__rule-label">{t('contracts.rule')}</span>
        <p>{t(challenge.ruleKey)}</p>
      </div>
      <ul className="mt-ct__facts">
        {facts.surviveRounds !== null ? (
          <li>
            <Icon name="hourglass" size={14} /> {t('contracts.surviveRounds', { n: facts.surviveRounds })}
          </li>
        ) : null}
        <li>
          <Icon name="user" size={14} /> {t('contracts.maxAlly', { n: facts.maxAllyUnits })}
        </li>
        <li>
          <Icon name="star" size={14} /> {t('common.recommendedLevel', { level: challenge.recommendedLevel })}
        </li>
        <li>
          <Icon name="skull" size={14} /> {t('contracts.waves', { n: facts.waveCount })}
        </li>
      </ul>
      {facts.device ? (
        <div className="mt-row mt-ct__device">
          <Portrait defId={facts.device.enemyId} size="sm" side="ally" />
          <div className="mt-ct__device-text">
            <strong>{t('contracts.device')}</strong>
            <span>
              {t('contracts.deviceLine', {
                name: unitName(content, facts.device.enemyId),
                slot: t('contracts.deviceSlot', { position: slotPositionText(facts.device.slot) }),
              })}
            </span>
          </div>
        </div>
      ) : null}
      {units.length > 0 ? (
        <div className="mt-ct__preview">
          <span className="mt-faint mt-small">{t('contracts.wavePreview')}</span>
          <MiniGrid side="enemy" units={units} label={t('common.wave', { n: 1 })} />
          {laterWaves.length > 0 ? (
            <details className="mt-ct__waves">
              <summary>{t('contracts.moreWaves', { n: laterWaves.length })}</summary>
              <div className="mt-ct__waves-body">
                {laterWaves.map((wave, i) => (
                  <div key={i + 2} className="mt-ct__preview">
                    <span className="mt-faint mt-small">{t('common.wave', { n: i + 2 })}</span>
                    <MiniGrid side="enemy" units={wave} label={t('common.wave', { n: i + 2 })} />
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      ) : null}
      <div className="mt-ct__rewards">
        <div>
          <div className="mt-row">
            <span className="mt-faint mt-small">{t('common.firstClear')}</span>
            {claimed ? (
              <IconTag icon="check" tone="ok" testId={`challenge-claimed-${challenge.id}`}>
                {t('contracts.claimed')}
              </IconTag>
            ) : null}
          </div>
          <RewardList reward={challenge.firstClearReward} />
        </div>
        <div>
          <span className="mt-faint mt-small">{t('contracts.replayReward')}</span>
          <RewardList reward={challenge.replayReward} />
        </div>
      </div>
      <div className="mt-row">
        <span className="num">{t('contracts.clears', { n: clears })}</span>
        {clears >= 1 ? (
          <IconTag icon="check" tone="ok">
            {t('contracts.best', { n: progress?.bestRounds ?? 0 })}
          </IconTag>
        ) : null}
      </div>
      <div className="mt-ct__actions">
        {state === 'open' ? (
          <LinkButton
            variant="primary"
            size="lg"
            data-testid={`challenge-start-${challenge.id}`}
            to={{ name: 'formation', mode: 'challenge', contentId: challenge.id }}
          >
            {t('contracts.start')}
          </LinkButton>
        ) : (
          <>
            <Button
              variant="primary"
              size="lg"
              silent
              locked
              reason={lockReasonText(reason, content)}
              data-testid={`challenge-start-${challenge.id}`}
              onClick={noop}
            >
              {t('contracts.start')}
            </Button>
            {targetStage && targetDef ? (
              <LinkButton variant="secondary" size="sm" to={{ name: 'campaign', stageId: targetStage }}>
                {t('contracts.lockGo', { code: stageCode(content, targetDef) })}
              </LinkButton>
            ) : null}
          </>
        )}
      </div>
    </article>
  );
}

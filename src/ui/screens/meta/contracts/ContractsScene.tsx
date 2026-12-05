/**
 * Cảnh Chiêu mộ trên "cửa sổ game" (sân khấu 1600 × 900–1000): bảng việc của quán bến cảng.
 * Logic dùng chung với màn cũ qua `useContractsController`; ở đây chỉ VẼ: tab đồng thau, bảng gỗ
 * ghim giấy chiêu mộ / thông báo thử thách, và khung chi tiết bên phải. Chỉ `position: absolute`,
 * đơn vị là px thiết kế.
 */
import { useId, useRef } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { ChallengeDef, ContractDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { lockReasonText, lockTargetStage, requirementLockReason } from '../_shared/unlock';
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineError,
  Portrait,
  audio,
  formatRoute,
  t,
  useContentIndex,
} from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { resourceName, roleName, rowName, skillKindName, slotPositionText, stageCode, unitName } from '../_shared/text';
import { MiniGrid, RewardList, cx } from '../_shared/ui';
import { portraitSourceOf } from '../../../art/Portrait';
import { SceneFrame, StageCta, StageTabPanel, StageTabs, useScrollFade } from '../../../stage';
import { challengeFacts, challengePortrait, tokensShort, waveUnits } from './logic';
import type { TokenSource } from './logic';
import { noop, useContractsController } from './useContractsController';
import type { ContractsController, SignOutcome } from './useContractsController';
import type { ContractsTab } from './logic';
import './ContractsScene.css';

type ChipTone = 'ok' | 'warn' | 'lock' | 'info' | 'brass';

function Chip(props: { icon?: IconName; tone?: ChipTone; children: ReactNode }): ReactElement {
  return (
    <span className={cx('st-chip', props.tone && `st-chip--${props.tone}`)}>
      {props.icon ? <Icon name={props.icon} size={18} /> : null}
      {props.children}
    </span>
  );
}

/** Thanh tiến độ khung đồng của kit (`st-meter`), có nhãn đọc màn hình. */
function KitMeter(props: { value: number; max: number; label: string; className?: string }): ReactElement {
  const ratio = props.max > 0 ? Math.max(0, Math.min(1, props.value / props.max)) : 0;
  return (
    <span
      className={cx('st-meter', props.className)}
      role="progressbar"
      aria-label={props.label}
      aria-valuenow={props.value}
      aria-valuemin={0}
      aria-valuemax={props.max}
      style={{ '--value': ratio } as CSSProperties}
    />
  );
}

function GoLink(props: { to: Route; testId?: string; icon?: IconName; children: ReactNode }): ReactElement {
  return (
    <a className="st-btn st-btn--sm ct-golink" href={formatRoute(props.to)} data-testid={props.testId} onClick={() => audio.play('tap')}>
      {props.icon ? <Icon name={props.icon} size={20} /> : null}
      {props.children}
    </a>
  );
}

/** Chân dung dựng đứng: ảnh toàn thân giữ tỉ lệ 2:3, chân dung SVG vuông. */
function Standing(props: { defId: string; size: 'paper' | 'detail'; dimmed?: boolean }): ReactElement {
  const tall = portraitSourceOf(props.defId) === 'image';
  return (
    <span className={cx('ct-art', `ct-art--${props.size}`, tall && 'ct-art--tall')} aria-hidden="true">
      <Portrait defId={props.defId} size="lg" side="ally" dimmed={props.dimmed} />
    </span>
  );
}

export function ContractsScene(): ReactElement {
  const c = useContractsController(false);
  const {
    content, derived, tokens, contractRows, challenges, clearsOf, isContracts, tabsId, tab, setTab,
    selectedId, activate, signedTotal, clearedTotal, confirming, confirmMessage, anySigning, sign, cancelConfirm, onListKey,
  } = c;
  const total = content.catalog.contracts.length;
  const challengeTotal = content.catalog.challenges.length;
  const waiting = derived.availableContractIds.length;
  const openCount = derived.unlockedChallengeIds.length;
  const listCount = isContracts ? contractRows.length : challenges.length;

  const selectedContract = isContracts && selectedId ? content.contracts[selectedId] : undefined;
  const selectedChallenge = !isContracts && selectedId ? content.challenges[selectedId] : undefined;

  const subtitle = (
    <>
      <span className="st-chip st-chip--brass">
        <Icon name="tokens" size={18} />
        {t('contracts.stage.chipPapers', { n: waiting })}
      </span>
      <span className="st-chip st-chip--info">
        <Icon name="flag" size={18} />
        {t('contracts.stage.chipChallenges', { n: openCount })}
      </span>
    </>
  );

  const progressLabel = isContracts
    ? t('contracts.progress.signed', { signed: signedTotal, total })
    : t('contracts.progress.cleared', { n: clearedTotal, total: challengeTotal });

  return (
    <SceneFrame name="contracts" title={t('contracts.title')} subtitle={subtitle} backdrop="cabin">
      {/* 2. Tab đồng thau (kit StageTabs) */}
      <StageTabs
        className="ct-tabs"
        idBase={tabsId}
        label={t('contracts.tabs.label')}
        value={tab}
        onChange={(id) => setTab(id as ContractsTab)}
        tabs={[
          {
            id: 'contracts',
            icon: 'tokens',
            label: t('contracts.tab.contracts', { signed: signedTotal, total }),
            testId: 'contracts-tab-contracts',
          },
          {
            id: 'challenges',
            icon: 'flag',
            label: t('contracts.tab.challenges', { n: clearedTotal, total: challengeTotal }),
            testId: 'contracts-tab-challenges',
          },
        ]}
      />
      <div className="ct-progress" data-testid={isContracts ? 'contracts-progress' : 'challenges-progress'}>
        <span className="ct-progress__label st-outline">{progressLabel}</span>
        <KitMeter
          value={isContracts ? signedTotal : clearedTotal}
          max={isContracts ? total : challengeTotal}
          label={progressLabel}
        />
      </div>

      {/* 3. Bảng việc */}
      <StageTabPanel idBase={tabsId} id={tab} value={tab} className="ct-panel">
      <div className="ct-board">
        <i className="ct-nail ct-nail--tl" aria-hidden="true" />
        <i className="ct-nail ct-nail--tr" aria-hidden="true" />
        <i className="ct-nail ct-nail--bl" aria-hidden="true" />
        <i className="ct-nail ct-nail--br" aria-hidden="true" />
        <p className="ct-board__desc st-outline">{t(isContracts ? 'contracts.contracts.desc' : 'contracts.challenges.desc')}</p>
        <div className="ct-board__field st-scroll">
          {listCount === 0 ? (
            <div className="ct-board__empty st-paper st-paper--note">
              <EmptyState icon="info" title={t(isContracts ? 'contracts.empty.title' : 'contracts.challengeEmpty.title')}>
                {t(isContracts ? 'contracts.empty.text' : 'contracts.challengeEmpty.text')}
              </EmptyState>
            </div>
          ) : (
            <ul
              className="ct-grid"
              aria-label={t(isContracts ? 'contracts.list.contracts' : 'contracts.list.challenges')}
              onKeyDown={onListKey}
            >
              {isContracts
                ? contractRows.map(({ contract, state, short }) => (
                    <li key={contract.id} className="ct-slot">
                      <ContractPaper
                        c={c}
                        contract={contract}
                        state={state}
                        short={short}
                        selected={selectedId === contract.id}
                        onActivate={() => activate(contract.id)}
                      />
                    </li>
                  ))
                : challenges.map((challenge) => (
                    <li key={challenge.id} className="ct-slot">
                      <ChallengePaper
                        c={c}
                        challenge={challenge}
                        clears={clearsOf(challenge.id)}
                        selected={selectedId === challenge.id}
                        onActivate={() => activate(challenge.id)}
                      />
                    </li>
                  ))}
            </ul>
          )}
          <Decor />
        </div>
      </div>
      </StageTabPanel>

      {/* 4. Chi tiết */}
      <section className="ct-detail st-frame st-frame--paper" aria-label={t('contracts.stage.detail')}>
        {selectedContract ? (
          <ContractDetail key={selectedContract.id} c={c} contract={selectedContract} />
        ) : selectedChallenge ? (
          <ChallengeDetail key={selectedChallenge.id} c={c} challenge={selectedChallenge} />
        ) : (
          <div className="ct-detail__empty">
            <Icon name="info" size={32} />
            <p>{t('contracts.stage.pickHint')}</p>
          </div>
        )}
      </section>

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
    </SceneFrame>
  );
}

/** Đồ trang trí cuối bảng: mảnh hải đồ ghim đinh và cuộn dây thừng (thuần CSS/SVG, không đọc được). */
function Decor(): ReactElement {
  return (
    <div className="ct-decor" aria-hidden="true">
      <span className="ct-scrap st-paper st-paper--note">
        <svg viewBox="0 0 220 120" width="220" height="120">
          <path d="M10 92 C40 70 60 104 92 80 S150 50 176 36" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
          <path d="M168 26 l16 16 M184 26 l-16 16" stroke="#b4472f" strokeWidth="5" strokeLinecap="round" />
          <path d="M20 22 h34 M20 34 h22" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".5" />
          <circle cx="62" cy="44" r="14" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M62 28 l5 16 -5 16 -5 -16 z" fill="currentColor" opacity=".7" />
        </svg>
      </span>
      <span className="ct-coil" />
      <span className="ct-hook" />
    </div>
  );
}

// ── Giấy ghim trên bảng ──────────────────────────────────────────────────────────────
function ContractPaper(props: {
  c: ContractsController;
  contract: ContractDef;
  state: 'signed' | 'available' | 'locked';
  short: number;
  selected: boolean;
  onActivate: () => void;
}): ReactElement {
  const { c, contract, state, short, selected } = props;
  const content = useContentIndex();
  const hero = content.heroes[contract.heroId];
  const reason = state === 'locked' ? lockReasonText(requirementLockReason(contract.requiresStageId, c.view), content) : null;
  const stateChip =
    state === 'signed' ? (
      <Chip icon="check" tone="ok">{t('contracts.state.signed')}</Chip>
    ) : state === 'locked' ? (
      <Chip icon="lock" tone="lock">{t('contracts.state.locked')}</Chip>
    ) : short > 0 ? (
      <Chip icon="warning" tone="warn">{t('contracts.state.short')}</Chip>
    ) : (
      <Chip icon="unlock" tone="info">{t('contracts.state.available')}</Chip>
    );
  return (
    <button
      type="button"
      className={cx('ct-paper st-paper st-paper--note ct-paper--contract', `is-${state}`)}
      data-testid={`contract-${contract.id}`}
      data-state={state}
      data-list-item=""
      aria-current={selected ? 'true' : undefined}
      tabIndex={selected ? 0 : -1}
      onClick={props.onActivate}
    >
      <Standing defId={contract.heroId} size="paper" dimmed={state === 'locked'} />
      <span className="ct-paper__main">
        <span className="ct-paper__name">{t(contract.nameKey)}</span>
        <span className="ct-paper__hero">{unitName(content, contract.heroId)}</span>
        <span className="ct-paper__chips">
          {hero ? (
            <Chip icon={hero.role}>{roleName(hero.role)}</Chip>
          ) : null}
          {stateChip}
        </span>
        <span className="ct-paper__price">
          <Icon name="tokens" size={22} />
          <span className="num">{t('contracts.item.price', { cost: formatNumber(contract.costTokens) })}</span>
        </span>
        {reason ? (
          <span className="ct-paper__reason">
            <Icon name="lock" size={18} />
            {reason}
          </span>
        ) : null}
      </span>
      {state === 'signed' ? (
        <span className="ct-stamp ct-stamp--ok" aria-hidden="true">
          {t('contracts.state.signed')}
        </span>
      ) : null}
      {selected ? (
        <span className="ct-paper__mark" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
      ) : null}
    </button>
  );
}

function ChallengePaper(props: {
  c: ContractsController;
  challenge: ChallengeDef;
  clears: number;
  selected: boolean;
  onActivate: () => void;
}): ReactElement {
  const { c, challenge, clears, selected } = props;
  const content = useContentIndex();
  const state = c.challengeStateOf(challenge);
  const facts = challengeFacts(challenge);
  const art = challengePortrait(challenge, content.enemies);
  const survival = challenge.kind === 'survival';
  const reason = state === 'locked' ? lockReasonText(requirementLockReason(challenge.requiresStageId, c.view), content) : null;
  return (
    <button
      type="button"
      className={cx('ct-paper st-paper st-paper--note ct-paper--challenge', `is-${state}`)}
      data-testid={`challenge-${challenge.id}`}
      data-state={state}
      data-kind={challenge.kind}
      data-list-item=""
      aria-current={selected ? 'true' : undefined}
      tabIndex={selected ? 0 : -1}
      onClick={props.onActivate}
    >
      <span className="ct-paper__head">
        <span className={cx('ct-seal', survival ? 'ct-seal--survive' : 'ct-seal--protect')} aria-hidden="true">
          <Icon name={survival ? 'hourglass' : 'shield'} size={40} />
        </span>
        <span className="ct-paper__name">{t(challenge.nameKey)}</span>
        {art ? (
          <span className="ct-paper__enemy" aria-hidden="true">
            <Portrait defId={art.defId} size="md" side={art.side} boss={art.boss} dimmed={state === 'locked'} />
          </span>
        ) : null}
      </span>
      <span className="ct-paper__chips">
        <Chip icon={survival ? 'hourglass' : 'shield'} tone="info">{t(`contracts.kind.${challenge.kind}`)}</Chip>
        {state === 'locked' ? <Chip icon="lock" tone="lock">{t('common.locked')}</Chip> : <Chip icon="unlock" tone="brass">{t('contracts.state.available')}</Chip>}
      </span>
      <span className="ct-paper__facts">
        <Chip icon="user">{t('contracts.maxAlly', { n: facts.maxAllyUnits })}</Chip>
        {facts.surviveRounds !== null ? <Chip icon="hourglass">{t('contracts.surviveRounds', { n: facts.surviveRounds })}</Chip> : null}
        <Chip icon="star">{t('common.recommendedLevel', { level: challenge.recommendedLevel })}</Chip>
      </span>
      <span className="ct-paper__rewards">
        <span className="ct-paper__label">{t('common.firstClear')}</span>
        <RewardList reward={challenge.firstClearReward} />
        {clears > 0 ? (
          <span className="ct-stamp ct-stamp--ok ct-stamp--flow" aria-hidden="true">
            {t('contracts.item.cleared', { n: clears })}
          </span>
        ) : null}
      </span>
      {reason ? (
        <span className="ct-paper__reason">
          <Icon name="lock" size={18} />
          {reason}
        </span>
      ) : null}
      {selected ? (
        <span className="ct-paper__mark" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
      ) : null}
    </button>
  );
}

// ── Chi tiết giấy chiêu mộ ───────────────────────────────────────────────────────────
function ContractDetail(props: { c: ContractsController; contract: ContractDef }): ReactElement {
  const { c, contract } = props;
  const { content, tokens, earn, view, derived } = c;
  const state = c.contractRows.find((r) => r.contract.id === contract.id)?.state ?? 'locked';
  const busy = c.signingId === contract.id;
  const otherBusy = c.anySigning && !busy;
  const outcome: SignOutcome | undefined = c.outcomes[contract.id];
  const reasonId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollFade(scrollRef, contract.id);
  const hero = content.heroes[contract.heroId];
  const stage = contract.requiresStageId ? content.stages[contract.requiresStageId] : undefined;
  const short = tokensShort(contract.costTokens, tokens);
  const reason = requirementLockReason(contract.requiresStageId, view);
  const targetStage = state === 'locked' ? lockTargetStage(reason, view) : null;
  const targetDef = targetStage ? content.stages[targetStage] : undefined;
  const heroName = unitName(content, contract.heroId);
  const blocked = short > 0 || otherBusy;
  const lockText = lockReasonText(reason, content);

  return (
    <article className={cx('ct-article', `is-${state}`)} data-testid={`contract-detail-${contract.id}`} aria-busy={busy || undefined}>
      <div className="ct-article__scroll st-scroll st-scroll--fade" ref={scrollRef}>
        <header className="ct-dhead">
          <Standing defId={contract.heroId} size="detail" dimmed={state === 'locked'} />
          <div className="ct-dhead__text">
            <h2 className="ct-dname">{heroName}</h2>
            <p className="ct-dsub">{t(contract.nameKey)}</p>
            {hero ? <p className="ct-dtitle">{t(hero.titleKey)}</p> : null}
            <div className="ct-chips">
              {hero ? <Chip icon={hero.role} tone="brass">{roleName(hero.role)}</Chip> : null}
              {hero ? <Chip icon="flag">{rowName(hero.recommendedRow)}</Chip> : null}
              {state === 'signed' ? <Chip icon="check" tone="ok">{t('contracts.state.signed')}</Chip> : null}
              {state === 'locked' ? <Chip icon="lock" tone="lock">{t('contracts.state.locked')}</Chip> : null}
            </div>
          </div>
        </header>
        {state !== 'signed' ? (
          <div className="ct-price">
            <div className="st-stat">
              <span className="st-stat__label">{t('contracts.cost')}</span>
              <span className="st-stat__value">
                <Icon name="tokens" size={24} />
                <span className="num ct-price__num">{formatNumber(contract.costTokens)}</span>
                {resourceName('tokens')}
              </span>
            </div>
            <p className="ct-price__have">{t('contracts.have', { n: formatNumber(tokens) })}</p>
            {state === 'available' && short > 0 ? (
              <KitMeter value={Math.min(tokens, contract.costTokens)} max={contract.costTokens} label={resourceName('tokens')} />
            ) : null}
          </div>
        ) : null}
        <div className="ct-note">
          <p>{t(contract.descKey)}</p>
          {hero ? <p className="dim">{t(hero.loreKey)}</p> : null}
        </div>
        {hero && hero.skills.length > 0 ? (
          <ul className="ct-skills" aria-label={t('roster.skills.title')}>
            {hero.skills.map((skill) => (
              <li key={skill.id} className="ct-skill">
                <Icon name={skill.kind === 'passive' ? 'shield' : skill.kind === 'basic' ? 'attack' : 'energy'} size={20} />
                <strong>{t(skill.nameKey)}</strong>
                <span className="ct-skill__kind">{skillKindName(skill.kind)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="ct-kv">
          <dt>{t('contracts.condition')}</dt>
          <dd>
            {stage
              ? t('contracts.requires', { code: stageCode(content, stage), name: t(stage.nameKey) })
              : t('contracts.requiresNone')}
          </dd>
        </dl>
        {state !== 'signed' ? (
          <GoLink to={{ name: 'hero', heroId: contract.heroId }} icon="user">
            {t('contracts.viewHero')}
          </GoLink>
        ) : null}
      </div>

      <footer className="ct-article__foot">
        {state === 'available' ? (
          <>
            <StageCta
              className="btn--primary ct-cta" size="sm"
              icon="tokens"
              testId={`contract-sign-${contract.id}`}
              busy={busy}
              disabled={blocked}
              silent={blocked}
              aria-describedby={short > 0 ? reasonId : undefined}
              onClick={blocked ? noop : () => c.requestSign(contract)}
            >
              {t('contracts.signCost', { cost: formatNumber(contract.costTokens) })}
            </StageCta>
            {short > 0 ? (
              <div className="ct-foot__row">
                <span id={reasonId} className="ct-short" data-testid={`contract-short-${contract.id}`}>
                  <Icon name="warning" size={20} /> {t('contracts.short', { n: formatNumber(short) })}
                </span>
                <EarnLink contractId={contract.id} earn={earn} c={c} />
              </div>
            ) : null}
          </>
        ) : null}
        {state === 'locked' ? (
          <>
            <StageCta
              className="btn--primary ct-cta" size="sm"
              icon="lock"
              testId={`contract-sign-${contract.id}`}
              disabled
              silent
              aria-describedby={reasonId}
              onClick={noop}
            >
              {t('contracts.signCost', { cost: formatNumber(contract.costTokens) })}
            </StageCta>
            <div className="ct-foot__row">
              <span id={reasonId} className="ct-short">
                <Icon name="lock" size={20} /> {lockText}
              </span>
              {targetStage && targetDef ? (
                <GoLink to={{ name: 'campaign', stageId: targetStage }} icon="forward">
                  {t('contracts.lockGo', { code: stageCode(content, targetDef) })}
                </GoLink>
              ) : null}
            </div>
          </>
        ) : null}
        {state === 'signed' ? (
          <StageCta
            className="btn--primary ct-cta" size="sm"
            icon="user"
            testId={`contract-view-${contract.id}`}
            to={{ name: 'hero', heroId: contract.heroId }}
          >
            {t('contracts.viewSigned', { name: heroName })}
          </StageCta>
        ) : null}
        {outcome?.kind === 'ok' ? (
          <div className="ct-outcome ct-outcome--ok" role="status">
            <Icon name="check" size={22} />
            <span>{outcome.text}</span>
            {derived.nextStageId ? (
              <GoLink to={{ name: 'formation', mode: 'stage', contentId: derived.nextStageId }} testId={`contract-team-${contract.id}`} icon="forward">
                {t('contracts.toTeam')}
              </GoLink>
            ) : null}
          </div>
        ) : null}
        {outcome?.kind === 'error' ? <InlineError message={outcome.text} /> : null}
      </footer>
    </article>
  );
}

function EarnLink(props: { contractId: string; earn: TokenSource | undefined; c: ContractsController }): ReactElement {
  const { contractId, earn, c } = props;
  const { content } = c;
  if (!earn) {
    return (
      <span className="ct-faint" data-testid={`contract-earn-${contractId}`}>
        {t('contracts.earn.none')}
      </span>
    );
  }
  const challenge = earn.kind === 'challenge' ? content.challenges[earn.challengeId] : undefined;
  return (
    <GoLink
      testId={`contract-earn-${contractId}`}
      icon="forward"
      to={
        earn.kind === 'stage'
          ? { name: 'campaign', stageId: earn.stageId }
          : { name: 'formation', mode: 'challenge', contentId: earn.challengeId }
      }
    >
      {earn.kind === 'stage'
        ? t('contracts.earn.stage', { code: stageCode(content, content.stages[earn.stageId]!), n: earn.tokens })
        : t('contracts.earn.challenge', { name: challenge ? t(challenge.nameKey) : earn.challengeId, n: earn.tokens })}
    </GoLink>
  );
}

// ── Chi tiết thử thách ───────────────────────────────────────────────────────────────
function ChallengeDetail(props: { c: ContractsController; challenge: ChallengeDef }): ReactElement {
  const { c, challenge } = props;
  const { content, profile, view } = c;
  const reasonId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollFade(scrollRef, challenge.id);
  const state = c.challengeStateOf(challenge);
  const facts = challengeFacts(challenge);
  const progress = profile.challenges[challenge.id];
  const clears = progress?.clears ?? 0;
  const wavesUnits = challenge.waves.map((wave) => waveUnits(wave, content.enemies));
  const units = wavesUnits[0] ?? [];
  const laterWaves = wavesUnits.slice(1);
  const reason = requirementLockReason(challenge.requiresStageId, view);
  const targetStage = state === 'locked' ? lockTargetStage(reason, view) : null;
  const targetDef = targetStage ? content.stages[targetStage] : undefined;
  const claimed = profile.claimedTx.includes(`challenge:${challenge.id}:first`);
  const survival = challenge.kind === 'survival';

  return (
    <article className={cx('ct-article', `is-${state}`)} data-testid={`challenge-detail-${challenge.id}`}>
      <div className="ct-article__scroll st-scroll st-scroll--fade" ref={scrollRef}>
        <header className="ct-dhead ct-dhead--challenge">
          <span className={cx('ct-seal ct-seal--big', survival ? 'ct-seal--survive' : 'ct-seal--protect')} aria-hidden="true">
            <Icon name={survival ? 'hourglass' : 'shield'} size={64} />
          </span>
          <div className="ct-dhead__text">
            <h2 className="ct-dname">{t(challenge.nameKey)}</h2>
            <div className="ct-chips">
              <Chip icon={survival ? 'hourglass' : 'shield'} tone="info">{t(`contracts.kind.${challenge.kind}`)}</Chip>
              {state === 'open' ? <Chip icon="unlock" tone="brass">{t('contracts.state.available')}</Chip> : <Chip icon="lock" tone="lock">{t('common.locked')}</Chip>}
            </div>
          </div>
        </header>
        <div className="ct-rewards">
          <div>
            <div className="ct-rewards__head">
              <span className="ct-faint">{t('common.firstClear')}</span>
              {claimed ? (
                <span data-testid={`challenge-claimed-${challenge.id}`} className="st-chip st-chip--ok">
                  <Icon name="check" size={18} />
                  {t('contracts.claimed')}
                </span>
              ) : null}
            </div>
            <RewardList reward={challenge.firstClearReward} />
          </div>
          <div>
            <span className="ct-faint">{t('contracts.replayReward')}</span>
            <RewardList reward={challenge.replayReward} />
          </div>
        </div>
        <div className="ct-note">
          <p>{t(challenge.descKey)}</p>
          <hr className="st-rule" />
          <p className="ct-note__label">{t('contracts.rule')}</p>
          <p>{t(challenge.ruleKey)}</p>
        </div>
        <ul className="ct-facts">
          {facts.surviveRounds !== null ? (
            <li><Icon name="hourglass" size={20} /> {t('contracts.surviveRounds', { n: facts.surviveRounds })}</li>
          ) : null}
          <li><Icon name="user" size={20} /> {t('contracts.maxAlly', { n: facts.maxAllyUnits })}</li>
          <li><Icon name="star" size={20} /> {t('common.recommendedLevel', { level: challenge.recommendedLevel })}</li>
          <li><Icon name="skull" size={20} /> {t('contracts.waves', { n: facts.waveCount })}</li>
        </ul>
        {facts.device ? (
          <div className="ct-device">
            <Portrait defId={facts.device.enemyId} size="sm" side="ally" />
            <div>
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
          <div className="ct-preview">
            <span className="ct-faint">{t('contracts.wavePreview')}</span>
            <MiniGrid side="enemy" units={units} label={t('common.wave', { n: 1 })} />
            {laterWaves.length > 0 ? (
              <details className="ct-waves">
                <summary>{t('contracts.moreWaves', { n: laterWaves.length })}</summary>
                {laterWaves.map((wave, i) => (
                  <div key={i + 2} className="ct-preview">
                    <span className="ct-faint">{t('common.wave', { n: i + 2 })}</span>
                    <MiniGrid side="enemy" units={wave} label={t('common.wave', { n: i + 2 })} />
                  </div>
                ))}
              </details>
            ) : null}
          </div>
        ) : null}
        <div className="ct-chips">
          <span className="num">{t('contracts.clears', { n: clears })}</span>
          {clears >= 1 ? <Chip icon="check" tone="ok">{t('contracts.best', { n: progress?.bestRounds ?? 0 })}</Chip> : null}
        </div>
      </div>

      <footer className="ct-article__foot">
        {state === 'open' ? (
          <StageCta
            className="btn--primary ct-cta" size="sm"
            icon="play"
            testId={`challenge-start-${challenge.id}`}
            to={{ name: 'formation', mode: 'challenge', contentId: challenge.id }}
          >
            {t('contracts.start')}
          </StageCta>
        ) : (
          <>
            <StageCta
              className="btn--primary ct-cta" size="sm"
              icon="lock"
              testId={`challenge-start-${challenge.id}`}
              disabled
              silent
              aria-describedby={reasonId}
              onClick={noop}
            >
              {t('contracts.start')}
            </StageCta>
            <div className="ct-foot__row">
              <span id={reasonId} className="ct-short">
                <Icon name="lock" size={20} /> {lockReasonText(reason, content)}
              </span>
              {targetStage && targetDef ? (
                <GoLink to={{ name: 'campaign', stageId: targetStage }} icon="forward">
                  {t('contracts.lockGo', { code: stageCode(content, targetDef) })}
                </GoLink>
              ) : null}
            </div>
          </>
        )}
      </footer>
    </article>
  );
}

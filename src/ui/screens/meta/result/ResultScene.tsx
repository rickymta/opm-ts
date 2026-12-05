/**
 * Cảnh Kết quả trên "cửa sổ game" (sân khấu 1600 × 900–1000): băng rôn kết cục ở giữa phía trên, ghi chú ghim
 * lý do + thống kê bên trái, khay đồng thau chứa thưởng và nhân vật mới ở giữa, mốc mới bên phải, thanh nút đáy.
 * Logic dùng chung với màn cũ qua `useResultController`; ở đây chỉ VẼ (chỉ `position: absolute`, px thiết kế).
 */
import { useId, useRef } from 'react';
import type { ReactElement, RefObject } from 'react';
import { formatNumber, rewardParts } from '../_shared/format';
import { Icon, formatRoute, audio, t, useContentIndex } from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import { resourceName, unitName } from '../_shared/text';
import { cx } from '../_shared/ui';
import { SceneFrame, StageCta, StageFigure, useScrollFade } from '../../../stage';
import { milestoneIcon, milestoneRoute, noRewardReasonKey } from './logic';
import { milestoneText, useResultController } from './useResultController';
import type { ResultData } from './useResultController';
import './ResultScene.css';

const OUTCOME_TONE = { victory: 'day', draw: 'dusk', defeat: 'night' } as const;
const RIBBON = { ok: 'st-ribbon--ok', danger: 'st-ribbon--warn', amber: 'st-ribbon--neutral' } as const;

export function ResultScene(): ReactElement | null {
  const { headingRef, data } = useResultController();
  if (!data) return null;
  return <Body data={data} headingRef={headingRef} />;
}

function Body({ data, headingRef }: { data: ResultData; headingRef: RefObject<HTMLHeadingElement | null> }): ReactElement {
  const { report, outcome, plan, go, replayRoute, backList, nextStageId } = data;
  const win = report.result.outcome === 'victory';
  const tone = OUTCOME_TONE[report.result.outcome];

  const primary = ((): ReactElement => {
    switch (plan.primary) {
      case 'ending':
        return <StageCta icon="flag" className="btn--primary" testId="result-ending" onClick={() => go({ name: 'ending' })}>{t('result.ending')}</StageCta>;
      case 'next':
        return (
          <StageCta icon="forward" className="btn--primary" testId="result-next" onClick={() => go({ name: 'campaign', stageId: nextStageId ?? '' })}>
            {t('result.next')}
          </StageCta>
        );
      case 'replay':
        return <StageCta icon="retry" className="btn--primary" testId="result-replay" onClick={() => go(replayRoute)}>{t('result.retry')}</StageCta>;
      case 'home':
        return <StageCta icon="hub" className="btn--primary" testId="result-home" onClick={() => go({ name: 'hub' })}>{t('result.home')}</StageCta>;
    }
  })();

  const press = (fn: () => void) => (): void => {
    audio.play('tap');
    fn();
  };

  return (
    <SceneFrame name="result" title={t('result.title')} back={null} home={false} backdrop="deck" tone={tone} className="rs">
      {win ? <div className="rs-rays" aria-hidden="true" /> : null}
      <OutcomeBlock data={data} headingRef={headingRef} ribbon={RIBBON[outcome.tone]} />
      <LeftCluster data={data} />
      <CentreCluster data={data} />
      <RightCluster data={data} />

      <div className="rs-actions" data-testid="result-actions">
        {plan.ghostBackList && backList ? (
          <button type="button" className="st-btn st-btn--lg" data-testid="result-back-list" onClick={press(() => go(backList.route))}>
            <Icon name="back" size={22} />
            {t(backList.labelKey)}
          </button>
        ) : null}
        {plan.ghostReplay ? (
          <button type="button" className="st-btn st-btn--lg" data-testid="result-replay" onClick={press(() => go(replayRoute))}>
            <Icon name="retry" size={22} />
            {t('result.replay')}
          </button>
        ) : null}
        {plan.secondaryHome ? (
          <button type="button" className="st-btn st-btn--lg" data-testid="result-home" onClick={press(() => go({ name: 'hub' }))}>
            <Icon name="hub" size={22} />
            {t('result.home')}
          </button>
        ) : null}
        {primary}
      </div>
    </SceneFrame>
  );
}

/** Băng rôn kết cục + dòng tên trận / lý do / điểm Đấu trường (đỉnh giữa). */
function OutcomeBlock({ data, headingRef, ribbon }: { data: ResultData; headingRef: RefObject<HTMLHeadingElement | null>; ribbon: string }): ReactElement {
  const { report, outcome, title, delta, ratingIcon, ratingKey, currentRating, rank } = data;
  return (
    <div className="rs-outcome" data-testid="result-outcome" data-outcome={report.result.outcome}>
      <div className={cx('st-ribbon', ribbon, 'rs-ribbon')}>
        <Icon name={outcome.icon} size={44} />
        <h2 className="rs-ribbon__title" ref={headingRef} tabIndex={-1}>
          {t(outcome.titleKey)}
        </h2>
      </div>
      <p className="rs-outcome__line st-outline">
        {title ? <strong className="rs-outcome__name">{title}</strong> : null}
        <span>{t(`result.reason.${report.result.reason}`)}</span>
        {report.forfeited ? (
          <span className="st-chip st-chip--warn">
            <Icon name="flag" size={18} />
            {t('result.forfeited')}
          </span>
        ) : null}
      </p>
      <p className="rs-outcome__sum st-outline num">
        {t('result.summaryLine', {
          rounds: t('common.rounds', { n: report.result.rounds }),
          ally: Math.round(report.result.allyScore * 100),
          enemy: Math.round(report.result.enemyScore * 100),
        })}
      </p>
      {report.mode === 'arena' ? (
        <div className="rs-rating" data-testid="result-rating" data-delta={delta > 0 ? 'up' : delta < 0 ? 'down' : 'same'}>
          <span className="rs-rating__mark" aria-hidden="true">
            <Icon name={ratingIcon} size={34} />
          </span>
          <span className="rs-rating__text">
            <strong>{t(ratingKey, { delta: formatNumber(Math.abs(delta)) })}</strong>
            <span className="num">{t('result.rating.current', { rating: formatNumber(currentRating) })}</span>
            {rank ? (
              <span className="num" data-testid="result-rank">
                {rank.before !== null
                  ? t('result.rating.rankFrom', { rank: rank.rank, total: rank.total, before: rank.before })
                  : t('result.rating.rank', { rank: rank.rank, total: rank.total })}
              </span>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** TRÁI: ghi chú ghim (vì sao + gợi ý) và số liệu hai phe. */
function LeftCluster({ data }: { data: ResultData }): ReactElement {
  const { report, rows } = data;
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollable = useScrollFade(scrollRef, report);
  const has = report.explanation.length > 0 || report.hints.length > 0;
  const whyId = useId();
  return (
    <div className="rs-left">
      {has ? (
        <div className="st-paper st-paper--note rs-note">
          <div
            ref={scrollRef}
            className="rs-note__scroll st-scroll st-scroll--fade"
            tabIndex={scrollable ? 0 : undefined}
            role={scrollable ? 'region' : undefined}
            aria-labelledby={scrollable ? whyId : undefined}
          >
            {report.explanation.length > 0 ? (
              <section data-testid="result-explanation" className="rs-note__sec">
                <h3 id={whyId} className="rs-note__title st-h2">{t('result.explanation')}</h3>
                <ul className="rs-note__list">
                  {report.explanation.map((e, i) => (
                    <li key={`${e.key}-${i}`}>{t(e.key, e.params)}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            {report.hints.length > 0 ? (
              <section data-testid="result-hints" className="rs-note__sec">
                <h3 className="rs-note__title st-h2">{t('result.hints')}</h3>
                <ul className="rs-note__list rs-note__list--hints">
                  {report.hints.map((h, i) => (
                    <li key={`${h.key}-${i}`}>
                      <Icon name="info" size={20} />
                      <span>{t(h.key, h.params)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="st-frame st-frame--dark st-frame--sm rs-stats" aria-label={t('result.stats.caption')}>
        <h3 className="rs-stats__title st-h2">{t('result.stats.title')}</h3>
        <div role="table" data-testid="result-stats" aria-label={t('result.stats.caption')}>
          <div role="row" className="st-stat rs-stat rs-stat--head">
            <span role="columnheader" className="st-stat__label">{t('result.stats.metric')}</span>
            <span className="st-stat__value">
              <span role="columnheader" className="rs-stat__col rs-stat__col--ally">{t('common.ally')}</span>
              <span role="columnheader" className="rs-stat__col rs-stat__col--enemy">{t('common.enemy')}</span>
            </span>
          </div>
          {rows.map((row) => (
            <div role="row" className="st-stat rs-stat" key={row.key}>
              <span role="rowheader" className="st-stat__label">{t(`result.stat.${row.key}`)}</span>
              <span className="st-stat__value">
                <span role="cell" className="rs-stat__col rs-stat__col--ally num">{formatNumber(row.ally)}</span>
                <span role="cell" className="rs-stat__col rs-stat__col--enemy num">{formatNumber(row.enemy)}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function RewardToken({ kind, amount }: { kind: 'materials' | 'tokens'; amount: number }): ReactElement {
  return (
    <li className={cx('rs-token', `rs-token--${kind}`, `mt-rewards__item--${kind}`)}>
      <span className="rs-token__coin" aria-hidden="true">
        <Icon name={kind} size={44} />
      </span>
      <span className="rs-token__amt st-num-lg">{formatNumber(amount)}</span>
      <span className="rs-token__name">{resourceName(kind)}</span>
    </li>
  );
}

/** GIỮA: khay đồng thau chứa thưởng + nhân vật mới đứng trên bệ. */
function CentreCluster({ data }: { data: ResultData }): ReactElement {
  const { report, unlocked } = data;
  const content = useContentIndex();
  const rewardsHeadingId = useId();
  return (
    <div className={cx('rs-centre', unlocked.length === 0 && 'rs-centre--solo')}>
      <section className="rs-tray" data-testid="result-rewards" aria-labelledby={rewardsHeadingId}>
        <h2 id={rewardsHeadingId} className="st-plate rs-tray__plate">{t('result.rewards')}</h2>
        {report.granted.length > 0 ? (
          <ul className="rs-tray__lines">
            {report.granted.map((line) => (
              <li key={line.txId} className="mt-result__reward rs-line">
                <span className="mt-result__reward-kind st-chip st-chip--brass">{t(`result.rewardKind.${line.kind}`)}</span>
                <ul className="rs-tokens">
                  {rewardParts(line.reward).map((part) =>
                    part.kind === 'hero' ? (
                      <li key={`hero-${part.heroId}`} className="rs-token rs-token--hero mt-rewards__item--hero">
                        <span className="rs-token__coin" aria-hidden="true">
                          <Icon name="user" size={44} />
                        </span>
                        <span className="rs-token__amt rs-token__amt--name">{t('meta.reward.hero', { name: unitName(content, part.heroId) })}</span>
                      </li>
                    ) : (
                      <RewardToken key={part.kind} kind={part.kind} amount={part.amount} />
                    ),
                  )}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rs-tray__none">
            <Icon name="gift" size={40} />
            <p className="rs-tray__none-title">{t('result.noRewards')}</p>
            <p className="rs-tray__none-why">{t(noRewardReasonKey(report))}</p>
          </div>
        )}
      </section>

      {unlocked.length > 0 ? (
        <section className="rs-unlocked" data-testid="result-unlocked" aria-label={t('result.unlocked')}>
          <div className="rs-unlocked__row">
            {unlocked.map((hero) => (
              <article key={hero.id} className="rs-hero">
                <div className="rs-hero__fig">
                  <span className="rs-hero__glow" aria-hidden="true" />
                  <StageFigure defId={hero.id} w={132} frame="frame" side="ally" role={hero.role} tall />
                  <span className="rs-hero__stand" aria-hidden="true" />
                </div>
                <div className="rs-hero__info">
                  <h2 className="rs-unlocked__head st-h2 st-outline">{t('result.unlocked')}</h2>
                  <h3 className="st-plate rs-hero__plate">{t(hero.nameKey)}</h3>
                  <p className="rs-hero__title st-outline">{t(hero.titleKey)}</p>
                  <a className="st-btn st-btn--sm" href={formatRoute({ name: 'hero', heroId: hero.id })} onClick={() => audio.play('tap')}>
                    <Icon name="user" size={22} />
                    {t('result.viewHero')}
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** PHẢI: mốc mới (hàng mực) hoặc lời nhắc hồi kết. */
function RightCluster({ data }: { data: ResultData }): ReactElement {
  const { milestones, plan, content, report } = data;
  const headId = useId();
  const campaignDone = plan.primary === 'ending';
  return (
    <div className="rs-right">
      {milestones.length > 0 ? (
        <section className="st-paper rs-miles" data-testid="result-milestones" aria-labelledby={headId}>
          <h2 id={headId} className="rs-miles__title st-h2">
            <Icon name="flag" size={26} />
            {t('result.milestones.title')}
          </h2>
          <ul className="rs-miles__list st-scroll">
            {milestones.map((m) => {
              const route = milestoneRoute(m, content);
              const icon: IconName = milestoneIcon(m.kind);
              return (
                <li key={`${m.kind}-${m.id}`} className="rs-mile" data-testid={`result-milestone-${m.kind}-${m.id}`}>
                  <span className="rs-mile__icon" aria-hidden="true">
                    <Icon name={icon} size={28} />
                  </span>
                  <span className="rs-mile__text">{milestoneText(m, content)}</span>
                  {route ? (
                    <a className="st-btn st-btn--sm" href={formatRoute(route)} onClick={() => audio.play('tap')}>
                      {t(`result.milestone.go.${m.kind}`)}
                      <Icon name="forward" size={20} />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : campaignDone ? (
        <div className="st-paper st-paper--note rs-done">
          <Icon name="flag" size={44} />
          <p>{t('result.stage.campaignDone')}</p>
        </div>
      ) : (
        <div className="st-paper st-paper--note rs-quiet">
          <Icon name={report.result.outcome === 'victory' ? 'campaign' : 'target'} size={40} />
          <p>{t(report.result.outcome === 'victory' ? 'result.stage.noMilestones' : 'result.stage.tryAgain')}</p>
        </div>
      )}
    </div>
  );
}

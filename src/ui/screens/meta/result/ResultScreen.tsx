import { useEffect, useId, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { formatNumber } from '../_shared/format';
import { Button, Icon, LinkButton, Panel, Portrait, RoleBadge, t } from '../_shared/platform';
import { IconTag, RewardList, ScreenFrame, cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { milestoneIcon, milestoneRoute, noRewardReasonKey } from './logic';
import { milestoneText, useResultController } from './useResultController';
import './ResultScreen.css';

export function ResultScreen(): ReactElement | null {
  const { headingRef, hasReport, data } = useResultController();
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const [tableOverflow, setTableOverflow] = useState(false);
  const rewardsHeadingId = useId();
  const mobile = useBreakpoint() === 'mobile';

  // Bảng thống kê tràn ngang → cho cuộn bằng bàn phím (tabIndex 0).
  useEffect(() => {
    const el = tableWrapRef.current;
    if (!el) return undefined;
    const check = (): void => setTableOverflow(el.scrollWidth > el.clientWidth + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasReport]);

  if (!data) return null;
  const {
    report, content, outcome, title, nextStageId, plan, rows, delta, ratingIcon, ratingKey, currentRating,
    milestones, rank, backList, unlocked, replayRoute, go,
  } = data;

  const primaryButton = ((): ReactElement => {
    switch (plan.primary) {
      case 'ending':
        return (
          <Button variant="primary" size="lg" icon="flag" onClick={() => go({ name: 'ending' })} data-testid="result-ending">
            {t('result.ending')}
          </Button>
        );
      case 'next':
        return (
          <Button
            variant="primary"
            size="lg"
            icon="forward"
            onClick={() => go({ name: 'campaign', stageId: nextStageId ?? '' })}
            data-testid="result-next"
          >
            {t('result.next')}
          </Button>
        );
      case 'replay':
        return (
          <Button variant="primary" size="lg" icon="retry" onClick={() => go(replayRoute)} data-testid="result-replay">
            {t('result.retry')}
          </Button>
        );
      case 'home':
        return (
          <Button variant="primary" size="lg" icon="hub" onClick={() => go({ name: 'hub' })} data-testid="result-home">
            {t('result.home')}
          </Button>
        );
    }
  })();

  return (
    <ScreenFrame name="result" title={t('result.title')} className="mt-result">
      <div className="mt-layout mt-result__body">
        <div className={cx('mt-result__summary', `mt-result__summary--${outcome.tone}`)}>
          <div className="mt-result__outcome" data-testid="result-outcome" data-outcome={report.result.outcome}>
            <Icon name={outcome.icon} size={mobile ? 40 : 48} />
            <div className="mt-result__outcome-text">
              <h2 className="mt-result__headline" ref={headingRef} tabIndex={-1}>
                {t(outcome.titleKey)}
              </h2>
              {title ? <p className="mt-result__content">{title}</p> : null}
              <p>{t(`result.reason.${report.result.reason}`)}</p>
              {report.forfeited ? (
                <p>
                  <IconTag icon="flag" tone="amber">
                    {t('result.forfeited')}
                  </IconTag>
                </p>
              ) : null}
              <p className="mt-small dim">
                <span className="num">
                  {t('result.summaryLine', {
                    rounds: t('common.rounds', { n: report.result.rounds }),
                    ally: Math.round(report.result.allyScore * 100),
                    enemy: Math.round(report.result.enemyScore * 100),
                  })}
                </span>
              </p>
            </div>
          </div>

          <section className="mt-result__rewards-block" data-testid="result-rewards" aria-labelledby={rewardsHeadingId}>
            <h2 id={rewardsHeadingId} className="mt-result__block-title">
              {t('result.rewards')}
            </h2>
            {report.granted.length > 0 ? (
              <ul className="mt-result__rewards">
                {report.granted.map((line) => (
                  <li key={line.txId} className="mt-result__reward">
                    <span className="mt-result__reward-kind">{t(`result.rewardKind.${line.kind}`)}</span>
                    <RewardList reward={line.reward} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-stack">
                <p>{t('result.noRewards')}</p>
                <p className="dim">{t(noRewardReasonKey(report))}</p>
              </div>
            )}
          </section>
        </div>

        <div className="mt-result__actions" data-testid="result-actions">
          <div className="mt-result__primary">{primaryButton}</div>
          {plan.secondaryHome ? (
            <div className="mt-result__secondary">
              <Button variant="secondary" size="lg" icon="hub" onClick={() => go({ name: 'hub' })} data-testid="result-home">
                {t('result.home')}
              </Button>
            </div>
          ) : null}
          {plan.ghostReplay || (plan.ghostBackList && backList) ? (
            <div className="mt-result__ghosts">
              {plan.ghostReplay ? (
                <Button variant="ghost" size="md" icon="retry" onClick={() => go(replayRoute)} data-testid="result-replay">
                  {t('result.replay')}
                </Button>
              ) : null}
              {plan.ghostBackList && backList ? (
                <Button variant="ghost" size="md" icon="back" onClick={() => go(backList.route)} data-testid="result-back-list">
                  {t(backList.labelKey)}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {unlocked.length > 0 ? (
          <Panel tone="amber" title={t('result.unlocked')} testId="result-unlocked">
            <div className="mt-stack">
              {unlocked.map((hero) => (
                <article key={hero.id} className="mt-result__hero">
                  <Portrait defId={hero.id} size="lg" />
                  <div className="mt-result__hero-text">
                    <h3 className="mt-result__hero-name">{t(hero.nameKey)}</h3>
                    <p className="dim mt-small">{t(hero.titleKey)}</p>
                    <RoleBadge role={hero.role} />
                    <p className="mt-small">{t(hero.loreKey)}</p>
                    <div>
                      <LinkButton to={{ name: 'hero', heroId: hero.id }} size="sm" icon="user">
                        {t('result.viewHero')}
                      </LinkButton>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Panel>
        ) : null}

        {milestones.length > 0 ? (
          <Panel tone="amber" title={t('result.milestones.title')} testId="result-milestones">
            <ul className="mt-result__milestones">
              {milestones.map((m) => {
                const route = milestoneRoute(m, content);
                return (
                  <li key={`${m.kind}-${m.id}`} className="mt-result__milestone" data-testid={`result-milestone-${m.kind}-${m.id}`}>
                    <IconTag icon={milestoneIcon(m.kind)} tone="amber">
                      {milestoneText(m, content)}
                    </IconTag>
                    {route ? (
                      <LinkButton to={route} size="sm" icon="forward">
                        {t(`result.milestone.go.${m.kind}`)}
                      </LinkButton>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Panel>
        ) : null}

        {report.mode === 'arena' ? (
          <Panel title={t('result.rating.title')} testId="result-rating">
            <div className="mt-row">
              <IconTag icon={ratingIcon} tone={delta > 0 ? 'ok' : delta < 0 ? 'danger' : 'default'}>
                {t(ratingKey, { delta: formatNumber(Math.abs(delta)) })}
              </IconTag>
              <span className="num">{t('result.rating.current', { rating: formatNumber(currentRating) })}</span>
              {rank ? (
                <span className="num" data-testid="result-rank">
                  {rank.before !== null
                    ? t('result.rating.rankFrom', { rank: rank.rank, total: rank.total, before: rank.before })
                    : t('result.rating.rank', { rank: rank.rank, total: rank.total })}
                </span>
              ) : null}
            </div>
          </Panel>
        ) : null}

        {report.explanation.length > 0 || report.hints.length > 0 ? (
          <div className="mt-result__duo">
            {report.explanation.length > 0 ? (
              <Panel title={t('result.explanation')} testId="result-explanation">
                <ul className="mt-result__list">
                  {report.explanation.map((e, i) => (
                    <li key={`${e.key}-${i}`}>{t(e.key, e.params)}</li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            {report.hints.length > 0 ? (
              <Panel title={t('result.hints')} testId="result-hints">
                <ul className="mt-result__list mt-result__list--hints">
                  {report.hints.map((h, i) => (
                    <li key={`${h.key}-${i}`}>
                      <Icon name="info" size={16} />
                      <span>{t(h.key, h.params)}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
        ) : null}

        <Panel title={t('result.stats.title')}>
          <div
            className="mt-result__table-wrap"
            ref={tableWrapRef}
            tabIndex={tableOverflow ? 0 : undefined}
            role={tableOverflow ? 'region' : undefined}
            aria-label={tableOverflow ? t('result.stats.caption') : undefined}
          >
            <table className="mt-result__table" data-testid="result-stats">
              <caption className="visually-hidden">{t('result.stats.caption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('result.stats.metric')}</th>
                  <th scope="col" className="num">
                    {t('common.ally')}
                  </th>
                  <th scope="col" className="num">
                    {t('common.enemy')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{t(`result.stat.${row.key}`)}</th>
                    <td className="num">{formatNumber(row.ally)}</td>
                    <td className="num">{formatNumber(row.enemy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </ScreenFrame>
  );
}

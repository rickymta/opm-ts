import type { ReactElement } from 'react';
import { InlineError, LinkButton, Panel, Portrait, Stat, t } from '../_shared/platform';
import { IconTag, Notice, ScreenFrame } from '../_shared/ui';
import { formatNumber } from '../_shared/format';
import { unitName } from '../_shared/text';
import { useEndingController } from './useEndingController';
import './EndingScreen.css';

export function EndingScreen(): ReactElement {
  const { content, complete, title, paragraphs, stats, cleared, total, arenaUnlocked, pending, seenError } = useEndingController();

  if (!complete) {
    return (
      <ScreenFrame name="ending" title={title} className="mt-ending">
        <div className="mt-layout">
        <div className="mt-ending__col">
        <Notice tone="amber" role="status">
          {t('ending.notComplete')}
        </Notice>
        <div className="mt-ending__cta">
          <LinkButton to={{ name: 'hub' }} variant="primary" size="lg">
            {t('common.backToHub')}
          </LinkButton>
        </div>
        </div>
        </div>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame name="ending" title={title} className="mt-ending">
      <div className="mt-layout">
      <div className="mt-ending__col">
      <div className="mt-ending__story">
        {paragraphs.map((text, index) => (
          <p key={index} className="mt-ending__para">
            {text}
          </p>
        ))}
      </div>

      <Panel title={t('ending.statsTitle')}>
        <div className="mt-ending__stats" data-testid="ending-stats">
          <Stat label={t('ending.stat.battles')} value={formatNumber(stats.battles)} />
          <Stat label={t('ending.stat.wins')} value={formatNumber(stats.wins)} />
          <Stat label={t('ending.stat.losses')} value={formatNumber(stats.losses)} />
          <Stat label={t('ending.stat.draws')} value={formatNumber(stats.draws)} />
          <Stat label={t('ending.stat.winRate')} value={t('ending.percent', { n: stats.winRate })} />
          <Stat label={t('ending.stat.rounds')} value={formatNumber(stats.totalRounds)} />
          <Stat
            label={t('ending.stat.progress')}
            value={t('ending.progressValue', { cleared: formatNumber(cleared), total: formatNumber(total) })}
          />
        </div>
        <div className="mt-ending__fav">
          <h3 className="mt-ending__fav-title">{t('ending.stat.favorite')}</h3>
          {stats.favorite ? (
            <div className="mt-ending__fav-body">
              <Portrait defId={stats.favorite.heroId} size="lg" />
              <div>
                <p className="mt-ending__fav-name">{unitName(content, stats.favorite.heroId)}</p>
                <p className="mt-ending__fav-count dim">
                  {t('ending.favoriteCount', { n: formatNumber(stats.favorite.count) })}
                </p>
              </div>
            </div>
          ) : (
            <p className="dim">{t('ending.favoriteNone')}</p>
          )}
        </div>
      </Panel>

      <div className="mt-ending__cta">
        <LinkButton to={{ name: 'hub' }} variant="primary" size="lg" data-testid="ending-continue">
          {t('ending.continue')}
        </LinkButton>
        <LinkButton to={{ name: 'contracts' }} icon="flag">
          {t('ending.toContracts')}
        </LinkButton>
        <LinkButton to={{ name: 'arena' }} icon="attack">
          {t('ending.toArena')}
        </LinkButton>
        {!arenaUnlocked ? (
          <IconTag icon="lock" tone="amber">
            {t('common.locked')}
          </IconTag>
        ) : null}
        <LinkButton to={{ name: 'campaign' }} icon="retry">
          {t('ending.replay')}
        </LinkButton>
      </div>
      {seenError ? <InlineError message={seenError} /> : null}
      {pending ? <span className="visually-hidden" role="status">{t('common.loading')}</span> : null}
      </div>
      </div>
    </ScreenFrame>
  );
}

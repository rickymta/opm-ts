/**
 * Cảnh Hồi kết trên "cửa sổ game" (sân khấu 1600 × 900–1000): cuộn giấy dài ở giữa (cuộn nội bộ) chứa lời kết và
 * hành trình của băng, hải đăng + thuyền nhỏ trên đường chân trời, các nút căn giữa dưới cuộn giấy.
 * Logic dùng chung với màn cũ qua `useEndingController`; ở đây chỉ VẼ (chỉ `position: absolute`, px thiết kế).
 */
import { useRef } from 'react';
import type { ReactElement } from 'react';
import { Icon, InlineError, Stat, audio, formatRoute, t } from '../_shared/platform';
import type { Route } from '../_shared/platform';
import { formatNumber } from '../_shared/format';
import { unitName } from '../_shared/text';
import { SceneFrame, StageCta, StageFigure, useScrollFade } from '../../../stage';
import { useEndingController } from './useEndingController';
import './EndingScene.css';

/** Hải đăng trên mỏm đá + thuyền buồm nhỏ, hình bóng nguyên bản (SVG) đặt trên đường chân trời. */
function Horizon(): ReactElement {
  return (
    <div className="en-horizon" aria-hidden="true">
      <svg className="en-ship" viewBox="0 0 200 170" focusable="false">
        <path d="M100 8 V118" stroke="#1b1a2c" strokeWidth="5" />
        <path d="M104 14 C150 40 154 86 150 112 H104 Z" fill="#1b1a2c" />
        <path d="M96 30 C62 50 54 84 56 108 H96 Z" fill="#1b1a2c" />
        <path d="M22 118 H178 L158 146 H44 Z" fill="#1b1a2c" />
        <path d="M100 8 L124 14 L100 20 Z" fill="#1b1a2c" />
      </svg>
      <svg className="en-light" viewBox="0 0 240 420" focusable="false">
        <defs>
          <linearGradient id="en-beam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffe9a8" stopOpacity=".7" />
            <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="en-beam" d="M120 74 L560 22 L560 126 Z" fill="url(#en-beam)" />
        <path d="M0 420 Q30 360 70 346 H180 Q214 362 240 420 Z" fill="#1b1a2c" />
        <path d="M92 346 L104 120 H136 L148 346 Z" fill="#1b1a2c" />
        <path d="M84 120 H156 L146 104 H94 Z" fill="#1b1a2c" />
        <rect x="100" y="70" width="40" height="34" fill="#ffd77a" stroke="#1b1a2c" strokeWidth="6" />
        <path d="M96 70 L120 36 L144 70 Z" fill="#1b1a2c" />
        <circle cx="120" cy="30" r="6" fill="#1b1a2c" />
      </svg>
    </div>
  );
}

export function EndingScene(): ReactElement {
  const { content, complete, title, paragraphs, stats, cleared, total, arenaUnlocked, pending, seenError } = useEndingController();
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollable = useScrollFade(scrollRef, complete);
  const tap = (): void => audio.play('tap');
  const link = (to: Route): string => formatRoute(to);

  return (
    <SceneFrame name="ending" title={title} back={null} resources={false} backdrop="sea" tone="dusk" className="en">
      <Horizon />
      <div className="st-paper st-paper--scroll en-scroll">
        <div
          ref={scrollRef}
          className="en-scroll__body st-scroll st-scroll--fade"
          tabIndex={scrollable ? 0 : undefined}
          role={scrollable ? 'region' : undefined}
          aria-label={scrollable ? title : undefined}
        >
          {complete ? (
            <>
              <div className="en-story">
                {paragraphs.map((text, index) => (
                  <p key={index} className="en-story__para">
                    {text}
                  </p>
                ))}
              </div>
              <hr className="st-rule" />
              <section aria-label={t('ending.statsTitle')}>
                <h3 className="en-scroll__sub st-h2 st-h2--rule">{t('ending.statsTitle')}</h3>
                <div className="en-stats" data-testid="ending-stats">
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
                <div className="en-fav">
                  <h3 className="en-fav__title st-h3">{t('ending.stat.favorite')}</h3>
                  {stats.favorite ? (
                    <div className="en-fav__body">
                      <StageFigure defId={stats.favorite.heroId} w={56} frame="frame" side="ally" tall />
                      <div>
                        <p className="en-fav__name">{unitName(content, stats.favorite.heroId)}</p>
                        <p className="en-fav__count">{t('ending.favoriteCount', { n: formatNumber(stats.favorite.count) })}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="en-fav__none">{t('ending.favoriteNone')}</p>
                  )}
                </div>
              </section>
            </>
          ) : (
            <div className="en-incomplete" role="status">
              <Icon name="flag" size={48} />
              <p>{t('ending.notComplete')}</p>
            </div>
          )}
        </div>
      </div>

      <div className="en-actions">
        {complete ? (
          <>
            <a className="st-btn st-btn--lg" href={link({ name: 'campaign' })} onClick={tap}>
              <Icon name="retry" size={22} />
              {t('ending.replay')}
            </a>
            <a className="st-btn st-btn--lg" href={link({ name: 'arena' })} onClick={tap}>
              <Icon name="attack" size={22} />
              {t('ending.toArena')}
              {!arenaUnlocked ? (
                <span className="st-chip st-chip--lock">
                  <Icon name="lock" size={18} />
                  {t('common.locked')}
                </span>
              ) : null}
            </a>
            <a className="st-btn st-btn--lg" href={link({ name: 'contracts' })} onClick={tap}>
              <Icon name="flag" size={22} />
              {t('ending.toContracts')}
            </a>
            <StageCta to={{ name: 'hub' }} icon="hub" className="btn--primary" testId="ending-continue">
              {t('ending.continue')}
            </StageCta>
          </>
        ) : (
          <StageCta to={{ name: 'hub' }} icon="hub" className="btn--primary">
            {t('common.backToHub')}
          </StageCta>
        )}
      </div>
      {seenError ? (
        <div className="en-error">
          <InlineError message={seenError} />
        </div>
      ) : null}
      {pending ? (
        <span className="visually-hidden" role="status">
          {t('common.loading')}
        </span>
      ) : null}
    </SceneFrame>
  );
}

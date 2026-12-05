/**
 * Tab NHẬT KÝ trên "cửa sổ game" (`guild-panel-log`; thân tab left 24, right 24, top 190, bottom 24): giấy hải đồ cuộn trong `.st-scroll`,
 * dòng gom theo ngày game, "Xem cũ hơn" ở cuối, trạng thái trống. Không có nút chính. Logic ở `useLogController`; ở đây chỉ VẼ.
 */
import { useId, useRef } from 'react';
import type { ReactElement } from 'react';
import { useScrollFade } from '../../../../stage';
import { Icon, t } from '../../_shared/platform';
import { LogIcon } from './LogParts';
import { useLogController } from './useLogController';
import './LogScene.css';

export function LogScene(): ReactElement {
  const c = useLogController();
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const overflow = useScrollFade(scrollRef, c.count);
  return (
    <section className="gl-chart st-paper" aria-labelledby={titleId} data-testid="guild-log" data-count={c.count}>
      <header className="gl-chart__head">
        <h2 className="st-h2 st-h2--rule" id={titleId}>{t('guild.log.title')}</h2>
      </header>
      <div
        className="gl-scroll st-scroll st-scroll--fade"
        ref={scrollRef}
        tabIndex={overflow ? 0 : undefined}
        role={overflow ? 'region' : undefined}
        aria-label={overflow ? t('guild.log.title') : undefined}
      >
        {c.empty ? (
          <p className="gl-empty" data-testid="guild-log-empty"><Icon name="book" size={40} />{t('guild.log.empty')}</p>
        ) : (
          <div className="gl-days">
            {c.groups.map((group) => (
              <section key={group.key} className="gl-day" data-testid={`guild-log-day-${group.key}`}>
                <h3 className="gl-day__title st-h3">
                  <span>{group.label}</span>
                  {group.label !== group.date ? <span className="gl-day__date">{group.date}</span> : null}
                </h3>
                <ol className="gl-lines">
                  {group.lines.map((line) => (
                    <li key={line.id} className="gl-line" data-kind={line.kind} data-testid={`guild-log-entry-${line.id}`}>
                      <time className="gl-line__time" dateTime={line.stamp}>{line.clock}</time>
                      <span className="gl-line__icon"><LogIcon kind={line.kind} /></span>
                      <span className="gl-line__text">{line.text}</span>
                      <span className="gl-line__rel">{line.relative}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
        {c.failed ? <p className="gl-error" role="alert" data-testid="guild-log-error"><Icon name="warning" size={22} />{c.failedText}</p> : null}
        {c.hasMore ? (
          <div className="gl-more">
            <button
              type="button"
              className="st-btn"
              aria-disabled={c.loading || undefined}
              aria-busy={c.loading || undefined}
              onClick={() => {
                if (!c.loading) c.loadMore();
              }}
              data-testid="guild-log-more"
            >
              <Icon name={c.failed ? 'retry' : 'chevronDown'} size={22} />
              {c.loading ? t('guild.loading') : t('guild.log.more')}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

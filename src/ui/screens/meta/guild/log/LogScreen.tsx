/**
 * Tab NHẬT KÝ trên màn đáp ứng: các ngày game (tiêu đề + dòng), "Xem cũ hơn", trạng thái trống. CÙNG controller với `LogScene`;
 * vùng chạm ≥ 44px, không cuộn ngang (360px).
 */
import type { ReactElement } from 'react';
import { Button, EmptyState, Panel, t } from '../../_shared/platform';
import { LogIcon } from './LogParts';
import { useLogController } from './useLogController';
import './LogScreen.css';

export function LogScreen(): ReactElement {
  const c = useLogController();
  return (
    <Panel title={t('guild.log.title')} testId="guild-log">
      {c.empty ? (
        <div data-testid="guild-log-empty"><EmptyState icon="book" title={t('guild.log.empty')} /></div>
      ) : (
        <div className="gl-r-days" data-count={c.count}>
          {c.groups.map((group) => (
            <section key={group.key} className="gl-r-day" data-testid={`guild-log-day-${group.key}`}>
              <h3 className="gl-r-day__title">
                {group.label}
                {group.label !== group.date ? <span className="gl-r-day__date">{group.date}</span> : null}
              </h3>
              <ol className="gl-r-lines">
                {group.lines.map((line) => (
                  <li key={line.id} className="gl-r-line" data-kind={line.kind} data-testid={`guild-log-entry-${line.id}`}>
                    <span className="gl-r-line__icon"><LogIcon kind={line.kind} size={18} /></span>
                    <span className="gl-r-line__main">
                      <span className="gl-r-line__text">{line.text}</span>
                      <span className="gl-r-line__meta"><time dateTime={line.stamp}>{line.clock}</time> · {line.relative}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
      {c.failed ? <p className="gl-r-error" role="alert" data-testid="guild-log-error">{c.failedText}</p> : null}
      {c.hasMore ? (
        <Button variant="secondary" icon={c.failed ? 'retry' : 'chevronDown'} block busy={c.loading} onClick={c.loadMore} data-testid="guild-log-more">
          {t('guild.log.more')}
        </Button>
      ) : null}
    </Panel>
  );
}

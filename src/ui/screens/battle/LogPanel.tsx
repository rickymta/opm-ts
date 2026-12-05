import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import type { Side, Slot } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { BattleScene, ContentIndex, LogEntry, UnitDirectoryEntry } from '../../../state/types';
import { IconButton } from '../../components';
import { describeLogEntry } from './logText';
import './Log.css';

export interface LogPanelProps {
  entries: readonly LogEntry[];
  directory: Record<string, UnitDirectoryEntry>;
  content: ContentIndex;
  scene: BattleScene | null;
  /** Chỉ hiện dòng mới nhất. */
  collapsed: boolean;
  /** 'dock' = ngăn kéo trên bảng điều khiển (điện thoại); 'rail' = cột phải (≥ 1200); 'dialog' = trong Dialog (768–1199). */
  variant: 'dock' | 'rail' | 'dialog';
  onClose?: () => void;
  /** Nút mở rộng trên thanh mảnh (desktop, đang thu gọn). */
  onToggle?: () => void;
}

interface Line {
  id: number;
  round: number;
  text: string;
}

export function LogPanel({ entries, directory, content, scene, collapsed, variant, onClose, onToggle }: LogPanelProps): ReactElement {
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  // Văn bản của mỗi dòng chốt một lần khi nó xuất hiện (tên đích theo ô tại thời điểm đó).
  const cache = useRef(new Map<number, string | null>());
  const lines = useMemo<Line[]>(() => {
    const resolve = (side: Side, slot: Slot): string | null => {
      const u = sceneRef.current?.units.find((x) => x.side === side && x.slot === slot && x.alive);
      return u ? t(u.nameKey) : null;
    };
    const out: Line[] = [];
    for (const e of entries) {
      let text = cache.current.get(e.id);
      if (text === undefined) {
        text = describeLogEntry(e, directory, content, resolve);
        cache.current.set(e.id, text);
      }
      if (text) out.push({ id: e.id, round: e.round, text });
    }
    return out;
  }, [entries, directory, content]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines.length, collapsed]);

  const onScroll = (): void => {
    const el = scrollRef.current;
    if (el) stick.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
  };

  const visible = collapsed ? lines.slice(-1) : lines;
  let prevRound: number | null = null;

  const bar = collapsed && variant === 'rail';
  return (
    <section className="bt-log" data-variant={variant} data-collapsed={collapsed ? '' : undefined} data-bar={bar ? '' : undefined} aria-label={t('battle.log.title')}>
      {bar ? <h2 className="bt-log__bartitle">{t('battle.log.title')}</h2> : null}
      {!collapsed && variant !== 'dialog' ? (
        <header className="bt-log__head">
          <h2 className="bt-log__title">{t('battle.log.title')}</h2>
          {onClose ? <IconButton icon="close" label={t('battle.log.close')} onClick={onClose} /> : null}
          {variant === 'rail' && onToggle ? <IconButton icon="chevronUp" label={t('battle.log.collapse')} aria-expanded onClick={onToggle} /> : null}
        </header>
      ) : null}
      <div
        ref={scrollRef}
        className="bt-log__scroll"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        data-testid="battle-log"
        tabIndex={collapsed ? undefined : 0}
        onScroll={onScroll}
      >
        {visible.length === 0 ? <p className="bt-log__empty">{t('battle.log.empty')}</p> : null}
        <ol className="bt-log__list">
          {visible.map((l) => {
            const head = !collapsed && l.round !== prevRound;
            prevRound = l.round;
            return (
              <li key={l.id} className="bt-log__item">
                {head ? <span className="bt-log__round num">{t('battle.log.round', { n: l.round })}</span> : null}
                <span className="bt-log__text">{l.text}</span>
              </li>
            );
          })}
        </ol>
      </div>
      {bar && onToggle ? <IconButton icon="chevronDown" label={t('battle.log.expand')} aria-expanded={false} onClick={onToggle} /> : null}
    </section>
  );
}

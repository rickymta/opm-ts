/**
 * Thư mục bang trên MÀN ĐÁP ỨNG (dọc / không khớp `STAGE_QUERY`): một cột — ô tìm + "chỉ bang đang nhận người", (thưởng chờ nhận),
 * danh sách hàng ≥ 44 px, "Xem thêm", "Lập bang mới". Chạm một bang mở `BottomSheet` chi tiết với nút chính "Gia nhập" ghim ở chân sheet.
 * Cùng controller với cảnh; hộp thoại lập bang dùng chung. Chữ người chơi viết (tên, khẩu hiệu) chỉ là nút văn bản.
 */
import { useState } from 'react';
import type { ReactElement } from 'react';
import type { GuildDirectoryEntry } from '../../../../../contracts/guild';
import { BottomSheet, Button, EmptyState, Icon, InlineError, Spinner, t } from '../../_shared/platform';
import { IconTag } from '../../_shared/ui';
import { GuildEmblem } from '../GuildEmblem';
import { GuildClaimables } from './GuildClaimables';
import { GuildCreateDialog } from './GuildCreateDialog';
import { useGuildDirectoryController } from './useGuildDirectoryController';
import type { GuildDirectoryController } from './useGuildDirectoryController';
import './GuildDirectoryScreen.css';

function StateTag({ entry }: { entry: Pick<GuildDirectoryEntry, 'open' | 'memberCount' | 'capacity'> }): ReactElement {
  if (!entry.open) return <IconTag icon="lock" tone="default">{t('guild.dir.closed')}</IconTag>;
  if (entry.memberCount >= entry.capacity) return <IconTag icon="user" tone="danger">{t('guild.dir.full')}</IconTag>;
  return <IconTag icon="unlock" tone="ok">{t('guild.dir.open')}</IconTag>;
}

function SheetBody({ c }: { c: GuildDirectoryController }): ReactElement | null {
  const { selected, publicView } = c;
  if (!selected) return null;
  return (
    <div className="gd-rdetail" data-testid="guild-dir-detail">
      <div className="gd-rdetail__head">
        <GuildEmblem emblemId={selected.emblemId} size={96} />
        <div className="gd-rdetail__title">
          <h3 className="gd-rdetail__name">{selected.name}</h3>
          <div className="gd-rdetail__tags">
            <IconTag icon="star" tone="amber">{t('guild.dir.level', { level: selected.level })}</IconTag>
            <StateTag entry={selected} />
          </div>
        </div>
      </div>
      {selected.motto ? <p className="gd-rdetail__motto">“{selected.motto}”</p> : null}
      <ul className="gd-rfacts">
        <li><Icon name="user" size={18} />{t('guild.dir.members', { n: selected.memberCount, max: selected.capacity })}</li>
        <li><Icon name="guild" size={18} />{t('guild.dir.leader', { name: selected.leaderName })}</li>
        {publicView ? (
          <>
            <li><Icon name="shield" size={18} />{publicView.officerNames.length > 0 ? t('guild.dir.officers', { names: publicView.officerNames.join(', ') }) : t('guild.dir.noOfficers')}</li>
            <li><Icon name="book" size={18} />{t('guild.dir.created', { date: new Date(publicView.createdAt).toLocaleDateString('vi-VN') })}</li>
            <li><Icon name="boss" size={18} />{t('guild.dir.boss', { tier: publicView.bossTier })}</li>
          </>
        ) : c.detailLoading ? (
          <li role="status"><Spinner size={16} />{t('guild.dir.loading')}</li>
        ) : null}
      </ul>
      {c.cooldownText ? (
        <p className="gd-rreason" data-testid="guild-cooldown">
          <Icon name="hourglass" size={18} />
          {c.joinBlock === 'cooldown' ? <span id="gd-rjoin-reason" data-testid="guild-join-reason">{c.cooldownText}</span> : c.cooldownText}
        </p>
      ) : null}
      {c.joinReason && c.joinBlock !== 'cooldown' ? (
        <p className="gd-rreason" id="gd-rjoin-reason" data-testid="guild-join-reason"><Icon name="lock" size={18} />{c.joinReason}</p>
      ) : null}
      {c.joinError ? <p className="gd-rreason gd-rreason--err" role="alert" data-testid="guild-action-error"><Icon name="warning" size={18} />{c.joinError}</p> : null}
    </div>
  );
}

export function GuildDirectoryScreenPanel(): ReactElement {
  const c = useGuildDirectoryController();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { directory } = c;
  const empty = directory.status === 'ready' && c.items.length === 0;
  const selected = c.selected;
  return (
    <section className="gd-rdir" aria-label={t('guild.dir.title')} data-testid="guild-directory">
      <h2 className="gd-rdir__title">{t('guild.dir.title')}</h2>
      <form
        className="gd-rsearch"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          c.submitSearch();
        }}
      >
        <div className="gd-rsearch__row">
          <input
            type="search"
            className="gd-rinput"
            maxLength={16}
            value={c.q}
            aria-label={t('guild.dir.search.label')}
            placeholder={t('guild.dir.search.placeholder')}
            autoComplete="off"
            onChange={(e) => c.setQ(e.target.value)}
            data-testid="guild-search-input"
          />
          <Button type="submit" variant="secondary" icon="search" data-testid="guild-search-submit">{t('guild.dir.search.submit')}</Button>
        </div>
        <label className="gd-ronly">
          <input type="checkbox" checked={c.onlyOpen} onChange={(e) => c.setOnlyOpen(e.target.checked)} data-testid="guild-only-open" />
          <span>{t('guild.dir.onlyOpen')}</span>
        </label>
      </form>

      <GuildClaimables c={c} layout="page" />

      <ul className="gd-rlist" aria-label={t('guild.dir.list')} data-testid="guild-dir-list">
        {c.items.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              className="gd-rrow"
              aria-current={entry.id === c.selectedId ? 'true' : undefined}
              onClick={() => {
                c.select(entry.id);
                setSheetOpen(true);
              }}
              data-testid={`guild-dir-row-${entry.id}`}
            >
              <GuildEmblem emblemId={entry.emblemId} size={48} />
              <span className="gd-rrow__main">
                <span className="gd-rrow__name">{entry.name}</span>
                <span className="gd-rrow__meta">{t('guild.dir.level', { level: entry.level })} · {t('guild.dir.members', { n: entry.memberCount, max: entry.capacity })}</span>
                <span className="gd-rrow__motto">{entry.motto}</span>
              </span>
              <StateTag entry={entry} />
            </button>
          </li>
        ))}
      </ul>
      {directory.status === 'loading' && c.items.length === 0 ? (
        <p className="gd-rnote" role="status" data-testid="guild-dir-loading"><Spinner size={18} />{t('guild.dir.loading')}</p>
      ) : null}
      {empty ? (
        <div data-testid="guild-dir-empty"><EmptyState icon="search" title={t('guild.dir.empty.title')}>{t('guild.dir.empty.text')}</EmptyState></div>
      ) : null}
      {directory.status === 'error' ? <InlineError message={t('guild.dir.error')} onRetry={c.retry} testId="guild-dir-error" /> : null}
      {directory.hasMore ? (
        <Button variant="secondary" block busy={directory.status === 'loading'} onClick={c.loadMore} data-testid="guild-dir-more">{t('guild.dir.more')}</Button>
      ) : null}

      <Button
        variant={empty && !c.createOpen ? 'primary' : 'secondary'}
        icon="plus"
        block
        onClick={c.openCreate}
        data-testid="guild-create-open"
      >
        {t('guild.dir.create')}
      </Button>

      <BottomSheet
        open={sheetOpen && selected !== null}
        onClose={() => setSheetOpen(false)}
        title={selected?.name ?? t('guild.dir.title')}
        testId="guild-dir-sheet"
        footer={selected ? (
          <Button
            variant="primary"
            icon="guild"
            busy={c.joinBusy}
            aria-disabled={c.joinBlock !== null ? 'true' : undefined}
            aria-describedby={c.joinReason ? 'gd-rjoin-reason' : undefined}
            onClick={() => {
              if (c.joinBlock === null) void c.join().then(() => setSheetOpen(false));
            }}
            data-testid="guild-join"
          >
            {t('guild.dir.join', { name: selected.name })}
          </Button>
        ) : undefined}
      >
        <SheetBody c={c} />
      </BottomSheet>
      <GuildCreateDialog c={c} layout="page" />
    </section>
  );
}

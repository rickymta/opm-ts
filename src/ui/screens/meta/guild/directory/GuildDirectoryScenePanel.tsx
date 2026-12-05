/**
 * Thư mục bang trên cảnh (docs/DAC-TA-BANG-HOI.md 6.3, nền `sea` tông `dusk` do `GuildScene` đặt): trái = ô tìm + công tắc "chỉ bang
 * đang nhận người" + danh sách hàng `.st-row` cao 96 (huy hiệu 64); phải = (dải thưởng chờ nhận nếu có) + khung giấy chi tiết bang với chân khung:
 * nút phụ "Lập bang mới" trên nút chính "Gia nhập {tên}" (đổi thành "Lập bang mới" làm nút chính khi chưa chọn bang). Không nhận props.
 * Chữ do người chơi viết (tên, khẩu hiệu, tên thuyền trưởng) chỉ là nút văn bản React. Logic ở `useGuildDirectoryController`.
 */
import { useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import type { GuildDirectoryEntry } from '../../../../../contracts/guild';
import { StageCta, StageSwitch, useScrollFade } from '../../../../stage';
import { Icon, t } from '../../_shared/platform';
import { GuildEmblem } from '../GuildEmblem';
import { GuildClaimables } from './GuildClaimables';
import { GuildCreateDialog } from './GuildCreateDialog';
import { useGuildDirectoryController } from './useGuildDirectoryController';
import type { GuildDirectoryController } from './useGuildDirectoryController';
import './GuildDirectory.css';

/** Chip trạng thái nhận người: đóng cửa → đủ người → đang nhận (đúng thứ tự khoá "Gia nhập"). */
export function OpenChip({ entry }: { entry: Pick<GuildDirectoryEntry, 'open' | 'memberCount' | 'capacity'> }): ReactElement {
  if (!entry.open) return <span className="st-chip st-chip--lock" data-state="closed"><Icon name="lock" size={18} />{t('guild.dir.closed')}</span>;
  if (entry.memberCount >= entry.capacity) return <span className="st-chip st-chip--warn" data-state="full"><Icon name="user" size={18} />{t('guild.dir.full')}</span>;
  return <span className="st-chip st-chip--ok" data-state="open"><Icon name="unlock" size={18} />{t('guild.dir.open')}</span>;
}

function Row({ c, entry, tabbable, onKey }: { c: GuildDirectoryController; entry: GuildDirectoryEntry; tabbable: boolean; onKey: (e: KeyboardEvent<HTMLButtonElement>) => void }): ReactElement {
  return (
    <li>
      <button
        type="button"
        className="st-row gd-row"
        aria-current={entry.id === c.selectedId ? 'true' : undefined}
        tabIndex={tabbable ? 0 : -1}
        onClick={() => c.select(entry.id)}
        onKeyDown={onKey}
        data-testid={`guild-dir-row-${entry.id}`}
      >
        <GuildEmblem emblemId={entry.emblemId} size={64} />
        <span className="gd-row__main">
          <span className="gd-row__head">
            <span className="gd-row__name">{entry.name}</span>
            <span className="st-chip st-chip--brass">{t('guild.dir.level', { level: entry.level })}</span>
          </span>
          <span className="gd-row__motto">{entry.motto || '—'}</span>
          <span className="gd-row__leader">{t('guild.dir.leader', { name: entry.leaderName })}</span>
        </span>
        <span className="gd-row__side">
          <span className="gd-row__count num">{t('guild.dir.members', { n: entry.memberCount, max: entry.capacity })}</span>
          <OpenChip entry={entry} />
        </span>
      </button>
    </li>
  );
}

function ListZone({ c }: { c: GuildDirectoryController }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useScrollFade(ref, c.items.length);
  const { directory } = c;
  const focusId = c.selectedId ?? c.items[0]?.id ?? null;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const id = c.moveSelection(e.key);
    if (!id) return;
    e.preventDefault();
    ref.current?.querySelector<HTMLElement>(`[data-testid="guild-dir-row-${id}"]`)?.focus();
  };
  const loadingFirst = directory.status === 'loading' && c.items.length === 0;
  return (
    <div ref={ref} className="st-scroll st-scroll--fade gd-dir__scroll">
      {c.items.length > 0 ? (
        <ul className="gd-list" aria-label={t('guild.dir.list')} data-testid="guild-dir-list">
          {c.items.map((entry) => <Row key={entry.id} c={c} entry={entry} tabbable={entry.id === focusId} onKey={onKey} />)}
        </ul>
      ) : (
        <ul className="gd-list" aria-label={t('guild.dir.list')} data-testid="guild-dir-list" />
      )}
      {loadingFirst ? (
        <p className="gd-note" role="status" data-testid="guild-dir-loading"><Icon name="hourglass" size={26} />{t('guild.dir.loading')}</p>
      ) : null}
      {directory.status === 'ready' && c.items.length === 0 ? (
        <div className="gd-empty" data-testid="guild-dir-empty">
          <Icon name="search" size={44} />
          <p className="gd-empty__title">{t('guild.dir.empty.title')}</p>
          <p className="gd-empty__text">{t('guild.dir.empty.text')}</p>
        </div>
      ) : null}
      {directory.status === 'error' ? (
        <div className="gd-error" role="alert" data-testid="guild-dir-error">
          <p><Icon name="warning" size={26} />{t('guild.dir.error')}</p>
          <button type="button" className="st-btn" onClick={c.retry} data-testid="guild-dir-retry"><Icon name="retry" size={22} />{t('common.retry')}</button>
        </div>
      ) : null}
      {directory.hasMore ? (
        <button
          type="button"
          className="st-btn gd-more"
          aria-disabled={directory.status === 'loading' ? 'true' : undefined}
          aria-busy={directory.status === 'loading' ? 'true' : undefined}
          onClick={() => {
            if (directory.status !== 'loading') c.loadMore();
          }}
          data-testid="guild-dir-more"
        >
          {t('guild.dir.more')}
        </button>
      ) : null}
    </div>
  );
}

function Facts({ c }: { c: GuildDirectoryController }): ReactElement | null {
  const { selected, publicView } = c;
  if (!selected) return null;
  const date = publicView ? new Date(publicView.createdAt).toLocaleDateString('vi-VN') : '';
  return (
    <ul className="gd-facts">
      <li><Icon name="user" size={22} />{t('guild.dir.members', { n: selected.memberCount, max: selected.capacity })}</li>
      <li><Icon name="guild" size={22} />{t('guild.dir.leader', { name: selected.leaderName })}</li>
      {publicView ? (
        <>
          <li><Icon name="shield" size={22} />{publicView.officerNames.length > 0 ? t('guild.dir.officers', { names: publicView.officerNames.join(', ') }) : t('guild.dir.noOfficers')}</li>
          <li><Icon name="book" size={22} />{t('guild.dir.created', { date })}</li>
          <li><Icon name="boss" size={22} />{t('guild.dir.boss', { tier: publicView.bossTier })}</li>
        </>
      ) : c.detailLoading ? (
        <li className="gd-facts__loading" role="status"><Icon name="hourglass" size={22} />{t('guild.dir.loading')}</li>
      ) : null}
    </ul>
  );
}

function Detail({ c }: { c: GuildDirectoryController }): ReactElement {
  const { selected } = c;
  const createBtn = c.createIsPrimary ? (
    <StageCta size="sm" icon="plus" className="btn--primary" onClick={c.openCreate} testId="guild-create-open">{t('guild.dir.create')}</StageCta>
  ) : (
    <button type="button" className="st-btn gd-create" onClick={c.openCreate} data-testid="guild-create-open"><Icon name="plus" size={22} />{t('guild.dir.create')}</button>
  );
  return (
    <section className="st-frame st-frame--paper gd-detail" aria-label={selected?.name ?? t('guild.dir.none')} data-testid="guild-dir-detail">
      <div className="gd-detail__body">
        {selected ? (
          <>
            <div className="gd-detail__head">
              <GuildEmblem emblemId={selected.emblemId} size={160} />
              <div className="gd-detail__title">
                <h2 className="gd-detail__name">{selected.name}</h2>
                <div className="gd-detail__chips">
                  <span className="st-chip st-chip--brass">{t('guild.dir.level', { level: selected.level })}</span>
                  <OpenChip entry={selected} />
                </div>
                {selected.motto ? <p className="st-paper st-paper--note gd-detail__motto">“{selected.motto}”</p> : null}
              </div>
            </div>
            <Facts c={c} />
          </>
        ) : (
          <div className="gd-detail__empty">
            <Icon name="guild" size={64} />
            <p>{t('guild.dir.none')}</p>
          </div>
        )}
      </div>
      <div className="gd-detail__foot">
        {c.cooldownText ? (
          <p className="gd-cooldown" data-testid="guild-cooldown">
            <Icon name="hourglass" size={22} />
            {selected && c.joinBlock === 'cooldown' ? <span id="gd-join-reason" data-testid="guild-join-reason">{c.cooldownText}</span> : c.cooldownText}
          </p>
        ) : null}
        {selected ? (
          <>
            <StageCta
              size="sm"
              icon="guild"
              className={c.createOpen ? 'gd-join' : 'btn--primary gd-join'}
              disabled={c.joinBlock !== null}
              busy={c.joinBusy}
              onClick={() => void c.join()}
              aria-describedby={c.joinReason ? 'gd-join-reason' : undefined}
              testId="guild-join"
            >
              {t('guild.dir.join', { name: selected.name })}
            </StageCta>
            {createBtn}
            {c.joinReason && c.joinBlock !== 'cooldown' ? (
              <p className="gd-reason" id="gd-join-reason" data-testid="guild-join-reason"><Icon name="lock" size={20} />{c.joinReason}</p>
            ) : null}
            {c.joinError ? <p className="gd-reason gd-reason--err" role="alert" data-testid="guild-action-error"><Icon name="warning" size={20} />{c.joinError}</p> : null}
          </>
        ) : createBtn}
      </div>
    </section>
  );
}

export function GuildDirectoryScenePanel(): ReactElement {
  const c = useGuildDirectoryController();
  const hasClaims = c.claimables.length > 0;
  return (
    <div className="gd-dir" data-testid="guild-directory" data-claims={hasClaims ? 'true' : undefined}>
      <form
        className="st-panel gd-dir__search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          c.submitSearch();
        }}
      >
        <label htmlFor="gd-search" className="visually-hidden">{t('guild.dir.search.label')}</label>
        <input
          id="gd-search"
          type="search"
          className="st-input gd-search"
          maxLength={16}
          value={c.q}
          placeholder={t('guild.dir.search.placeholder')}
          autoComplete="off"
          onChange={(e) => c.setQ(e.target.value)}
          data-testid="guild-search-input"
        />
        <button type="submit" className="st-btn" data-testid="guild-search-submit">{t('guild.dir.search.submit')}</button>
        <StageSwitch
          checked={c.onlyOpen}
          onChange={c.setOnlyOpen}
          label={t('guild.dir.onlyOpen')}
          onLabel={t('guild.dir.onlyOpen')}
          offLabel={t('guild.dir.onlyOpen')}
          className="gd-only"
          testId="guild-only-open"
        />
      </form>
      <div className="gd-dir__list"><ListZone c={c} /></div>
      {hasClaims ? <div className="gd-dir__claims"><GuildClaimables c={c} layout="stage" /></div> : null}
      <div className="gd-dir__side"><Detail c={c} /></div>
      <GuildCreateDialog c={c} layout="stage" />
    </div>
  );
}

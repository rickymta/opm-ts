/**
 * Hộp thoại "Lập bang mới" (`GuildCreateDialog`, docs/DAC-TA-BANG-HOI.md 6.3) — dùng chung cho cảnh và màn đáp ứng (`layout`).
 * Render qua `Dialog` (portal): ở chế độ sân khấu tự có dáng cửa sổ game. Tên (kiểm tại chỗ + xem trước tên chuẩn hoá), bộ chọn huy hiệu
 * (`radiogroup`, mũi tên di chuyển), khẩu hiệu có bộ đếm, ghi chú an toàn, dòng phí + số ĐV đang có (thiếu → san hô), lỗi server cạnh ô.
 * testid: `guild-create-dialog`, `guild-create-name`, `guild-create-name-error`, `guild-create-emblem-<id>`, `guild-create-motto`,
 * `guild-create-cost`, `guild-create-submit`, `dialog-cancel`, `guild-action-error`. Không logic: mọi thứ ở `useGuildDirectoryController`.
 */
import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { Button, Dialog, Icon, t } from '../../_shared/platform';
import { GuildEmblem } from '../GuildEmblem';
import { gridKeyTarget } from './directoryLogic';
import type { GuildDirectoryController } from './useGuildDirectoryController';
import './GuildCreateDialog.css';

export function GuildCreateDialog({ c, layout }: { c: GuildDirectoryController; layout: 'stage' | 'page' }): ReactElement {
  const ids = useId();
  const nameId = `${ids}-name`;
  const hintId = `${ids}-hint`;
  const errId = `${ids}-err`;
  const mottoId = `${ids}-motto`;
  const mottoErrId = `${ids}-motto-err`;
  const emblemsRef = useRef<HTMLDivElement>(null);
  const stage = layout === 'stage';
  const inputClass = stage ? 'st-input' : 'gd-cd__input';
  const cols = stage ? 6 : 4;
  const blocked = c.createBlock !== null;

  const onEmblemKey = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const target = gridKeyTarget(e.key, index, c.emblems.length, cols);
    if (target === null) return;
    e.preventDefault();
    const next = c.emblems[target];
    if (!next) return;
    c.setEmblem(next);
    emblemsRef.current?.querySelector<HTMLElement>(`[data-emblem-id="${next}"]`)?.focus();
  };

  return (
    <Dialog
      open={c.createOpen}
      onClose={c.closeCreate}
      title={t('guild.create.title')}
      testId="guild-create-dialog"
      actions={(
        <>
          <Button variant="secondary" onClick={c.closeCreate} data-testid="dialog-cancel">{t('common.cancel')}</Button>
          <Button
            variant="primary"
            busy={c.createBusy}
            aria-disabled={blocked ? 'true' : undefined}
            onClick={() => {
              if (!blocked) void c.submitCreate();
            }}
            data-testid="guild-create-submit"
          >
            {t('guild.create.submit')}
          </Button>
        </>
      )}
    >
      <form
        className={`gd-cd gd-cd--${layout}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) void c.submitCreate();
        }}
      >
        <div className="gd-cd__field">
          <label className="gd-cd__label" htmlFor={nameId}>{t('guild.create.name')}</label>
          <div className="gd-cd__row">
            <input
              id={nameId}
              type="text"
              className={inputClass}
              maxLength={c.nameMax}
              value={c.draft.name}
              autoComplete="off"
              spellCheck={false}
              data-autofocus=""
              aria-invalid={c.nameError ? 'true' : undefined}
              aria-describedby={`${hintId} ${errId}`}
              onChange={(e) => c.setName(e.target.value)}
              onBlur={c.blurName}
              data-testid="guild-create-name"
            />
            <span className="gd-cd__counter" aria-hidden="true">{t('guild.create.counter', { n: c.draft.name.length, max: c.nameMax })}</span>
          </div>
          <p className="gd-cd__hint" id={hintId}>{t('guild.create.nameHint', { min: c.nameMin, max: c.nameMax })}</p>
          <div id={errId} aria-live="polite">
            {c.nameError ? (
              <p className="gd-cd__error" data-testid="guild-create-name-error"><Icon name="warning" size={18} />{c.nameError}</p>
            ) : c.namePreview ? (
              <p className="gd-cd__preview" data-testid="guild-create-name-preview">{t('guild.create.preview', { name: c.namePreview })}</p>
            ) : null}
          </div>
        </div>

        <div className="gd-cd__field">
          <span className="gd-cd__label" id={`${ids}-emblem`}>{t('guild.create.emblem')}</span>
          <div ref={emblemsRef} className="gd-cd__emblems" role="radiogroup" aria-labelledby={`${ids}-emblem`}>
            {c.emblems.map((id, index) => {
              const on = id === c.draft.emblemId;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  className="gd-cd__emblem"
                  aria-checked={on}
                  aria-label={t(`guildEmblem.${id}.name`)}
                  tabIndex={on ? 0 : -1}
                  data-emblem-id={id}
                  data-testid={`guild-create-emblem-${id}`}
                  onClick={() => c.setEmblem(id)}
                  onKeyDown={(e) => onEmblemKey(e, index)}
                >
                  <GuildEmblem emblemId={id} size={48} />
                </button>
              );
            })}
          </div>
          <p className="gd-cd__emblemname">{t(`guildEmblem.${c.draft.emblemId}.name`)}</p>
        </div>

        <div className="gd-cd__field">
          <label className="gd-cd__label" htmlFor={mottoId}>{t('guild.create.motto')}</label>
          <div className="gd-cd__row">
            <input
              id={mottoId}
              type="text"
              className={inputClass}
              maxLength={c.mottoMax}
              value={c.draft.motto}
              autoComplete="off"
              aria-invalid={c.mottoError ? 'true' : undefined}
              aria-describedby={mottoErrId}
              onChange={(e) => c.setMotto(e.target.value)}
              data-testid="guild-create-motto"
            />
            <span className="gd-cd__counter" aria-hidden="true">{t('guild.create.counter', { n: c.draft.motto.length, max: c.mottoMax })}</span>
          </div>
          <div id={mottoErrId} aria-live="polite">
            {c.mottoError ? <p className="gd-cd__error" data-testid="guild-create-motto-error"><Icon name="warning" size={18} />{c.mottoError}</p> : null}
          </div>
        </div>

        <p className="gd-cd__note"><Icon name="info" size={18} />{t('guild.create.textNote')}</p>

        <div className="gd-cd__cost" data-testid="guild-create-cost" data-short={c.short > 0 ? 'true' : undefined}>
          <p className="gd-cd__costline"><Icon name="materials" size={20} />{c.costText}</p>
          {c.shortText ? <p className="gd-cd__short"><Icon name="warning" size={18} />{c.shortText}</p> : null}
          {c.cooldownText ? <p className="gd-cd__short" data-testid="guild-create-cooldown"><Icon name="hourglass" size={18} />{c.cooldownText}</p> : null}
        </div>

        <div aria-live="polite">
          {c.createGeneralError ? (
            <p className="gd-cd__error" role="alert" data-testid="guild-action-error"><Icon name="warning" size={18} />{c.createGeneralError}</p>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}

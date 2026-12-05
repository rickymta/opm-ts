/**
 * Hộp thoại của tab SẢNH BANG dùng chung cho cảnh và màn đáp ứng: sửa bảng tin (6.4) và thiết lập bang (khẩu hiệu, huy hiệu, mở/đóng).
 * Chữ người chơi viết chỉ ra qua nút văn bản / ô nhập (giá trị), không bao giờ HTML. `layout` chỉ đổi lớp kiểu của ô nhập.
 */
import { useId } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import type { GuildEmblemId } from '../../../../../contracts/guild';
import { Button, Dialog, t } from '../../_shared/platform';
import { GuildEmblem } from '../GuildEmblem';
import { GuildSwitch } from './GuildSwitch';
import type { HallTabController } from './useHallTabController';

export type DialogLayout = 'stage' | 'page';

export function NoticeDialog({ c, layout }: { c: HallTabController; layout: DialogLayout }): ReactElement | null {
  const fieldId = useId();
  const hintId = useId();
  const { noticeCheck } = c;
  const over = noticeCheck.problem !== null;
  return (
    <Dialog
      open={c.noticeOpen}
      onClose={c.closeNotice}
      title={t('guild.notice.edit')}
      testId="guild-notice-dialog"
      actions={
        <>
          <Button variant="secondary" onClick={c.closeNotice} disabled={c.noticeBusy} data-testid="guild-notice-cancel">{t('common.cancel')}</Button>
          <Button
            variant="primary"
            busy={c.noticeBusy}
            disabled={!noticeCheck.canSave}
            onClick={() => void c.saveNotice()}
            data-testid="guild-notice-save"
          >
            {t('guild.notice.save')}
          </Button>
        </>
      }
    >
      <div className="gh-dlg">
        <label className="gh-dlg__label" htmlFor={fieldId}>{t('guild.notice.label')}</label>
        <textarea
          id={fieldId}
          className={layout === 'stage' ? 'st-input gh-dlg__area' : 'gh-dlg__area'}
          rows={6}
          maxLength={c.config.noticeMaxLength}
          value={c.noticeDraft}
          onChange={(e) => c.setNoticeDraft(e.target.value)}
          aria-invalid={over || undefined}
          aria-describedby={hintId}
          data-testid="guild-notice-input"
          data-autofocus
        />
        <p id={hintId} className={`gh-dlg__count${over ? ' is-over' : ''}`} data-testid="guild-notice-counter">
          {t('guild.notice.counter', { n: noticeCheck.chars, max: c.config.noticeMaxLength, lines: c.config.noticeMaxLines })}
        </p>
        {c.noticeProblemText ? <p className="gh-dlg__error" role="alert" data-testid="guild-notice-problem">{c.noticeProblemText}</p> : null}
        {c.noticeError ? <p className="gh-dlg__error" role="alert" data-testid="guild-action-error">{c.noticeError}</p> : null}
      </div>
    </Dialog>
  );
}

export function SettingsDialog({ c, layout }: { c: HallTabController; layout: DialogLayout }): ReactElement | null {
  const mottoId = useId();
  const emblemLabelId = useId();
  const openLabelId = useId();
  const onEmblemKey = (e: KeyboardEvent<HTMLButtonElement>, id: GuildEmblemId): void => {
    const ids = c.emblemIds;
    const at = ids.indexOf(id);
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (at + 1) % ids.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (at - 1 + ids.length) % ids.length;
    if (next < 0) return;
    e.preventDefault();
    const target = ids[next]!;
    c.setEmblemDraft(target);
    document.querySelector<HTMLButtonElement>(`[data-testid="guild-settings-emblem-${target}"]`)?.focus();
  };
  return (
    <Dialog
      open={c.settingsOpen}
      onClose={c.closeSettings}
      title={t('guild.settings.title')}
      testId="guild-settings-dialog"
      actions={
        <>
          <Button variant="secondary" onClick={c.closeSettings} disabled={c.settingsBusy} data-testid="guild-settings-cancel">{t('common.close')}</Button>
          {c.canEditSettings ? (
            <Button variant="primary" busy={c.settingsBusy} disabled={!c.canSaveSettings} onClick={() => void c.saveSettings()} data-testid="guild-settings-save">
              {t('guild.settings.save')}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="gh-dlg">
        <div className="gh-dlg__switch">
          <span id={openLabelId} className="gh-dlg__label">{t('guild.open.label')}</span>
          <GuildSwitch
            layout={layout}
            checked={c.hall.open}
            busy={c.openToggle.busy}
            labelledBy={openLabelId}
            onLabel={t('guild.open.on')}
            offLabel={t('guild.open.off')}
            onChange={(next) => void c.openToggle.setOpen(next)}
            testId="guild-open-switch"
          />
        </div>
        {c.openToggle.error ? <p className="gh-dlg__error" role="alert" data-testid="guild-action-error">{c.openToggle.error}</p> : null}
        {c.canEditSettings ? (
          <>
            <label className="gh-dlg__label" htmlFor={mottoId}>{t('guild.create.motto')}</label>
            <input
              id={mottoId}
              type="text"
              className={layout === 'stage' ? 'st-input' : undefined}
              maxLength={c.config.mottoMaxLength}
              value={c.mottoDraft}
              onChange={(e) => c.setMottoDraft(e.target.value)}
              aria-invalid={c.mottoCheck.problem !== null || undefined}
              data-testid="guild-settings-motto"
            />
            <p className={`gh-dlg__count${c.mottoCheck.problem ? ' is-over' : ''}`}>
              {t('guild.create.counter', { n: c.mottoCheck.chars, max: c.config.mottoMaxLength })}
            </p>
            <p id={emblemLabelId} className="gh-dlg__label">{t('guild.create.emblem')}</p>
            <div className="gh-emblems" role="radiogroup" aria-labelledby={emblemLabelId}>
              {c.emblemIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  className="gh-emblem"
                  aria-checked={c.emblemDraft === id}
                  aria-label={t(`guildEmblem.${id}.name`)}
                  tabIndex={c.emblemDraft === id ? 0 : -1}
                  onClick={() => c.setEmblemDraft(id)}
                  onKeyDown={(e) => onEmblemKey(e, id)}
                  data-testid={`guild-settings-emblem-${id}`}
                >
                  <GuildEmblem emblemId={id} size={48} />
                </button>
              ))}
            </div>
            {c.settingsError ? <p className="gh-dlg__error" role="alert" data-testid="guild-action-error">{c.settingsError}</p> : null}
          </>
        ) : (
          <p className="gh-dlg__note" data-testid="guild-settings-leader-only">{t('guild.settings.leaderOnly')}</p>
        )}
      </div>
    </Dialog>
  );
}

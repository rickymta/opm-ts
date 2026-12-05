/**
 * Dải "Thưởng chờ nhận" (docs/DAC-TA-BANG-HOI.md 6.5) ở thư mục: mỗi mục là rương SVG + "{boss} bậc {tier} — {guild}", phần thưởng
 * (CH, ĐV, HL), "Hết hạn sau {thời gian}" và nút "Nhận". `layout`: `stage` = khung tối cao ~120 trong cảnh, `page` = thẻ trong trang.
 * testid: `guild-claimables`, `guild-claimable-<id>`, `guild-claimable-claim-<id>`, `guild-claimable-error`.
 */
import type { ReactElement } from 'react';
import type { GuildClaimable } from '../../../../../contracts/guild';
import { formatNumber } from '../../_shared/format';
import { Button, Icon, t, useContentIndex } from '../../_shared/platform';
import { formatDuration, msUntil } from '../logic';
import type { GuildDirectoryController } from './useGuildDirectoryController';

/** Rương gỗ nắp hé, ánh đồng thau bên trong (nguyên bản). */
export function ChestArt({ size = 48 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false" className="gd-chest">
      <path d="M8 22 L14 12 H34 L40 22 Z" fill="var(--brass-hi, #efc56e)" opacity=".85" />
      <path d="M7 22 C7 14 14 9 24 9 C34 9 41 14 41 22 Z" fill="#8a5a2c" stroke="var(--ink, #1b2a33)" strokeWidth="2.4" strokeLinejoin="round" transform="rotate(-6 24 22) translate(0 -3)" />
      <rect x="7" y="22" width="34" height="19" rx="2" fill="#a2683a" stroke="var(--ink, #1b2a33)" strokeWidth="2.4" />
      <path d="M7 29 H41" stroke="var(--ink, #1b2a33)" strokeWidth="2" opacity=".55" />
      <rect x="20" y="22" width="8" height="19" fill="var(--brass, #c9973f)" stroke="var(--ink, #1b2a33)" strokeWidth="2" />
      <circle cx="24" cy="29" r="2.4" fill="var(--ink, #1b2a33)" />
    </svg>
  );
}

function RewardChips({ item }: { item: GuildClaimable }): ReactElement {
  return (
    <ul className="gd-claim__rewards">
      <li><Icon name="guild" size={18} />{t('guild.members.col.contribution')} {formatNumber(item.contribution)}</li>
      {item.materials > 0 ? <li><Icon name="materials" size={18} />{formatNumber(item.materials)}</li> : null}
      {item.tokens > 0 ? <li><Icon name="tokens" size={18} />{formatNumber(item.tokens)}</li> : null}
    </ul>
  );
}

export function GuildClaimables({ c, layout }: { c: GuildDirectoryController; layout: 'stage' | 'page' }): ReactElement | null {
  const content = useContentIndex();
  if (c.claimables.length === 0) return null;
  const bossName = (bossId: string): string => {
    const def = content.catalog.guild.bosses.find((b) => b.id === bossId);
    return def ? t(def.nameKey) : bossId;
  };
  const stage = layout === 'stage';
  return (
    <section
      className={stage ? 'st-frame st-frame--dark st-frame--sm gd-claims' : 'panel panel--default gd-claims gd-claims--page'}
      aria-label={t('guild.claim.title')}
      data-testid="guild-claimables"
    >
      <h2 className={stage ? 'st-h2' : 'gd-claims__title'}>{t('guild.claim.title')}</h2>
      <ul className="gd-claims__list">
        {c.claimables.map((item) => (
          <li key={item.id} className="gd-claim" data-testid={`guild-claimable-${item.id}`}>
            <ChestArt size={stage ? 44 : 40} />
            <div className="gd-claim__body">
              <p className="gd-claim__name">{t('guild.claim.item', { boss: bossName(item.bossId), tier: item.tier, guild: item.guildName })}</p>
              <RewardChips item={item} />
              <p className="gd-claim__exp">{t('guild.claim.expires', { time: formatDuration(msUntil(item.expiresAt, c.now)) })}</p>
            </div>
            {stage ? (
              <button
                type="button"
                className="st-btn st-btn--sm"
                aria-disabled={c.claimingId !== null ? 'true' : undefined}
                onClick={() => {
                  if (c.claimingId === null) void c.claim(item.id);
                }}
                data-testid={`guild-claimable-claim-${item.id}`}
              >
                {t('guild.claim.button')}
              </button>
            ) : (
              <Button variant="secondary" size="md" busy={c.claimingId === item.id} onClick={() => void c.claim(item.id)} data-testid={`guild-claimable-claim-${item.id}`}>
                {t('guild.claim.button')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {c.claimError ? <p className="gd-claims__error" role="alert" data-testid="guild-claimable-error">{c.claimError}</p> : null}
    </section>
  );
}

/**
 * Controller của tab CỬA HÀNG — một controller cho `ShopScenePanel` và `ShopScreenPanel`.
 * 5 món (tên, giá, đã đổi/hạn mức, trạng thái `available | short | soldOut | locked`), chọn sẵn món mua được đầu tiên
 * (không có → món đầu), đếm ngược hạn mức tuần (`msUntil(view.nextWeeklyResetAt)`), lý do khoá của món đang chọn,
 * và mua món đang chọn QUA `ConfirmDialog` (lệnh `buyGuildOffer` KHÔNG an toàn khi gửi lại: chỉ gửi sau khi xác nhận,
 * khoá nút trong lúc đang gửi, không có thử lại tự động). Thành công: toast `guild.shop.ok` + dòng xác nhận `bought`.
 */
import { useState } from 'react';
import type { GuildConfig } from '../../../../../contracts/content';
import { useServerNow } from '../../../../../state/hooks';
import { formatNumber } from '../../_shared/format';
import { t, useGame, useProfileView } from '../../_shared/platform';
import { useGuildAction } from '../useGuildAction';
import { useGuildHall } from '../useGuildController';
import { formatDuration, msUntil } from '../logic';
import { defaultOfferId, offerIcon, offerLeft, offerState } from './logic';
import type { OfferState } from './logic';

export type { OfferState } from './logic';

export interface OfferRow {
  def: GuildConfig['shop'][number];
  bought: number;
  left: number;
  state: OfferState;
  /** Điểm Cống Hiến còn thiếu (0 nếu đủ). */
  shortBy: number;
  name: string;
  icon: 'materials' | 'tokens';
  /** Lý do không đổi được (chữ); null khi mua được. */
  reason: string | null;
}

export function useShopController() {
  const game = useGame();
  const ctx = useGuildHall();
  const { personal, hall, config, view } = ctx;
  const profile = useProfileView();
  const now = useServerNow(30_000);
  const action = useGuildAction();
  const rows: OfferRow[] = config.shop.map((def) => {
    const bought = personal.shop.find((s) => s.offerId === def.id)?.bought ?? 0;
    const shortBy = Math.max(0, def.costContribution - personal.contribution);
    const state = offerState(def, bought, hall.level, personal.contribution);
    const reason = state === 'locked'
      ? t('guild.shop.lockedLevel', { level: def.requiredLevel })
      : state === 'soldOut'
        ? t('guild.shop.soldOut')
        : state === 'short'
          ? t('guild.shop.short', { n: formatNumber(shortBy) })
          : null;
    return { def, bought, left: offerLeft(def.weeklyLimit, bought), state, shortBy, name: t(def.nameKey), icon: offerIcon(def.reward), reason };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [bought, setBought] = useState<{ seq: number; text: string } | null>(null);
  const selectedId = chosen && rows.some((r) => r.def.id === chosen)
    ? chosen
    : defaultOfferId(rows.map((r) => ({ id: r.def.id, state: r.state })));
  const selected = rows.find((r) => r.def.id === selectedId) ?? null;
  const resetMs = msUntil(view.nextWeeklyResetAt, now);
  const res = profile.profile.resources;

  const buy = (): Promise<void> => {
    if (!selected || selected.state !== 'available' || action.busy) return Promise.resolve();
    const row = selected;
    return action
      .run(() => game.commands.buyGuildOffer(row.def.id), () => {
        game.toasts.push({ kind: 'success', message: t('guild.shop.ok', { item: row.name }) });
        const left = Math.max(0, personal.contribution - row.def.costContribution);
        setBought((prev) => ({ seq: (prev?.seq ?? 0) + 1, text: t('guild.shop.afterBuy', { item: row.name, n: formatNumber(left) }) }));
      })
      .then(() => setConfirming(false));
  };

  return {
    ...ctx,
    rows,
    selected,
    select: (id: string) => {
      setChosen(id);
      setBought(null);
      action.clear();
    },
    points: personal.contribution,
    resetMs,
    resetText: formatDuration(resetMs),
    /** Tài nguyên hiện có (cập nhật theo hồ sơ sau khi đổi). */
    materials: res.materials,
    tokens: res.tokens,
    buying: action.busy,
    error: action.error,
    /** Dòng xác nhận sau lần đổi thành công gần nhất (null khi chưa có hoặc đã đổi món khác). */
    bought,
    confirming,
    /** Bấm "Đổi": mở hộp xác nhận (chưa gửi lệnh). */
    askBuy: () => {
      if (!selected || selected.state !== 'available') return;
      action.clear();
      setBought(null);
      setConfirming(true);
    },
    cancelBuy: () => {
      if (!action.busy) setConfirming(false);
    },
    /** Bấm xác nhận trong hộp: gửi lệnh mua đúng MỘT lần. */
    buy,
    confirmText: selected ? t('guild.shop.confirm', { cost: formatNumber(selected.def.costContribution), item: selected.name }) : '',
  };
}

export type ShopController = ReturnType<typeof useShopController>;

/**
 * Trạm Tiếp Tế giả: bản TS ĐÚNG công thức 2.1–2.5 của docs/DAC-TA-TRAM-TIEP-TE.md (số nguyên,
 * không dùng double cho phần chia). Giờ lấy từ đồng hồ mock (`now()` ở index.ts).
 */
import type { ApiError, SupplyDerived } from '../../contracts/api';
import type { Profile } from '../../contracts/profile';
import { ApiFailure } from '../transport';
import { BALANCE, STAGES } from './content';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const MAX_RESOURCE = 999_999_999;
const RING = 16;

const failure = (status: number, code: ApiError['code'], extra: Partial<ApiError> = {}): ApiFailure =>
  new ApiFailure(status, code, { code, ...extra });

const isCleared = (p: Profile, id: string): boolean => (p.stages[id as keyof Profile['stages']]?.clears ?? 0) > 0;
const clearedCount = (p: Profile): number => STAGES.filter((s) => isCleared(p, s.id)).length;

export const supplyUnlocked = (p: Profile): boolean => isCleared(p, BALANCE.supply.unlockStageId);
export const ratePerHour = (p: Profile): number => BALANCE.supply.baseRatePerHour + BALANCE.supply.ratePerClearedStage * clearedCount(p);
export const capAmount = (p: Profile): number => ratePerHour(p) * BALANCE.supply.capHours;

/** ceil(units · HOUR_MS / rate) bằng số nguyên. */
const msForUnits = (units: number, rate: number): number => Math.floor((units * HOUR_MS + rate - 1) / rate);

const formatUtc = (ms: number): string => new Date(ms).toISOString();
const gameDay = (ms: number): string => new Date(ms + BALANCE.dailyResetUtcOffsetMinutes * MINUTE_MS).toISOString().slice(0, 10);
const nextDailyResetMs = (ms: number): number => {
  const off = BALANCE.dailyResetUtcOffsetMinutes * MINUTE_MS;
  const shifted = ms + off;
  return Math.floor(shifted / DAY_MS) * DAY_MS + DAY_MS - off;
};

function storedAt(p: Profile, nowMs: number): number {
  if (!supplyUnlocked(p)) return 0;
  const cap = capAmount(p);
  const anchor = p.supply.accrualStartAt;
  if (anchor === null) return cap;
  const elapsed = Math.max(0, nowMs - Date.parse(anchor));
  return Math.min(cap, Math.floor((ratePerHour(p) * elapsed) / HOUR_MS));
}

export function deriveSupply(p: Profile, nowMs: number): SupplyDerived {
  const unlocked = supplyUnlocked(p);
  if (!unlocked) {
    return {
      unlocked: false, requiredStageId: BALANCE.supply.unlockStageId, ratePerHour: 0, capAmount: 0, capHours: BALANCE.supply.capHours,
      storedAmount: 0, accrualStartAt: null, fullAt: null, isFull: false, dailyAvailable: false, nextDailyAt: null,
      dailyCrate: { materials: 0, tokens: 0 },
    };
  }
  const rate = ratePerHour(p);
  const cap = capAmount(p);
  const stored = storedAt(p, nowMs);
  const anchor = p.supply.accrualStartAt;
  const isFull = stored >= cap;
  const last = p.supply.lastDailyDay;
  return {
    unlocked: true,
    requiredStageId: BALANCE.supply.unlockStageId,
    ratePerHour: rate,
    capAmount: cap,
    capHours: BALANCE.supply.capHours,
    storedAmount: stored,
    accrualStartAt: anchor,
    fullAt: anchor === null || isFull ? null : formatUtc(Date.parse(anchor) + msForUnits(cap, rate)),
    isFull,
    dailyAvailable: last === null || last < gameDay(nowMs),
    nextDailyAt: formatUtc(nextDailyResetMs(nowMs)),
    dailyCrate: { materials: rate * BALANCE.supply.dailyCrateRateHours, tokens: BALANCE.supply.dailyCrateTokens },
  };
}

function ring(p: Profile, tx: string): void {
  p.supply.recentTx.push(tx);
  while (p.supply.recentTx.length > RING) p.supply.recentTx.shift();
}

/** Nhận kho; ném 403 locked / 409 supplyEmpty. Trả lượng đã nhận. Sửa `p` tại chỗ. */
export function collect(p: Profile, nowMs: number): number {
  if (!supplyUnlocked(p)) throw failure(403, 'locked', { detail: 'supply' });
  const stored = storedAt(p, nowMs);
  if (stored < 1) throw failure(409, 'supplyEmpty');
  const cap = capAmount(p);
  p.resources.materials = Math.min(MAX_RESOURCE, p.resources.materials + stored);
  p.supply.collectCount += 1;
  ring(p, `supply:collect:${p.supply.collectCount}`);
  if (p.supply.accrualStartAt === null || stored >= cap) p.supply.accrualStartAt = formatUtc(nowMs);
  else p.supply.accrualStartAt = formatUtc(Date.parse(p.supply.accrualStartAt) + msForUnits(stored, ratePerHour(p)));
  return stored;
}

/** Mở rương hằng ngày; ném 403 locked / 409 supplyDailyClaimed. */
export function claimDaily(p: Profile, nowMs: number): { materials: number; tokens: number } {
  if (!supplyUnlocked(p)) throw failure(403, 'locked', { detail: 'supply' });
  const day = gameDay(nowMs);
  if (p.supply.lastDailyDay !== null && p.supply.lastDailyDay >= day) throw failure(409, 'supplyDailyClaimed');
  const materials = ratePerHour(p) * BALANCE.supply.dailyCrateRateHours;
  const tokens = BALANCE.supply.dailyCrateTokens;
  p.resources.materials = Math.min(MAX_RESOURCE, p.resources.materials + materials);
  p.resources.tokens = Math.min(MAX_RESOURCE, p.resources.tokens + tokens);
  p.supply.lastDailyDay = day;
  ring(p, `supply:daily:${day}`);
  return { materials, tokens };
}

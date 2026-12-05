/**
 * Trợ giúp chuỗi cho các màn meta. Nhãn dùng chung lấy ở `common.json` (`error.<code>`,
 * `formationError.<code>`, `role.<role>`, `policy.<id>.*`, `res.*`, `stat.*`, `common.*`);
 * phần riêng của meta nằm ở `meta.*` trong `meta.json`.
 */
import { allKeys, hasKey, t } from '../../../../i18n';
import { RETRYABLE_CODES } from '../../../../api/transport';
import type { ClientErrorCode } from '../../../../api/transport';
import type { BattleRules, PolicyId, SkillKind, Slot, TargetingDef, UnitRole } from '../../../../contracts/battle';
import type { StageDef } from '../../../../contracts/content';
import type { FormationErrorCode } from '../../../../contracts/profile';
import type { ContentIndex } from '../../../../state/types';
import { colOf, rowOf } from './grid';
import type { GridRow } from './grid';

/**
 * Lỗi thử-lại-được (`network`/`saveFailed`/`internal`): nền tảng đã tự hiện toast kèm nút
 * "Thử lại" cho lệnh đó → màn KHÔNG hiện thêm lỗi trong trang.
 */
export function isRetryable(code: ClientErrorCode): boolean {
  return RETRYABLE_CODES.includes(code);
}

/** Lỗi theo mã bằng chữ; mã lạ → câu chung. */
export function errorText(code: ClientErrorCode): string {
  return hasKey(`error.${code}`) ? t(`error.${code}`) : t('meta.error.unknown');
}

export function formationErrorText(code: FormationErrorCode): string {
  return hasKey(`formationError.${code}`) ? t(`formationError.${code}`) : t('meta.error.unknown');
}

export function roleName(role: UnitRole): string {
  return t(`role.${role}`);
}

export function policyName(policy: PolicyId): string {
  return t(`policy.${policy}.name`);
}

/** Mô tả + điều kiện kích hoạt của Chính sách Trạm, số lấy từ luật server gửi (`catalog.rules`). */
export function policyDesc(policy: PolicyId, rules: BattleRules): string {
  return t(`policy.${policy}.desc`, {
    amount: rules.reserveAmount,
    threshold: rules.fortifyThreshold,
    pct: rules.fortifyShieldPct,
  });
}

export function resourceName(kind: 'materials' | 'tokens'): string {
  return t(`res.${kind}`);
}

export function statName(stat: 'hp' | 'atk' | 'def' | 'spd'): string {
  return t(`stat.${stat}`);
}

export function levelText(level: number): string {
  return t('common.level', { level });
}

export function rowName(row: GridRow): string {
  return row === 'front' ? t('common.frontRow') : t('common.backRow');
}

/** "Tuyến trước, cột 2". */
export function slotPositionText(slot: Slot): string {
  return t('meta.slot.position', { row: rowName(rowOf(slot)), col: colOf(slot) + 1 });
}

export function skillKindName(kind: SkillKind): string {
  return t(`meta.skillKind.${kind}`);
}

/** Khoá mô tả phạm vi của một kỹ năng (`meta.range.*`). */
export function rangeKey(targeting: TargetingDef | null | undefined): string {
  if (!targeting) return 'meta.range.none';
  if (targeting.side === 'self' || targeting.shape === 'self') return 'meta.range.self';
  const base = `meta.range.${targeting.side}.${targeting.shape}`;
  const pierces =
    targeting.side === 'enemy' && targeting.pierce && (targeting.shape === 'single' || targeting.shape === 'row');
  return pierces ? `${base}.pierce` : base;
}

export function rangeText(targeting: TargetingDef | null | undefined): string {
  return t(rangeKey(targeting));
}

/** Tên nhân vật/địch theo `defId` (không có trong nội dung → trả về id). */
export function unitName(content: ContentIndex, defId: string): string {
  const def = content.unitDef(defId);
  return def ? t(def.nameKey) : defId;
}

/** Mã màn kiểu sơ đồ: "2-3" = khu 2, màn 3. */
export function stageCode(content: ContentIndex, stage: StageDef): string {
  const zone = content.zones[stage.zoneId];
  return zone ? `${zone.index}-${stage.index}` : t('meta.stage.codeUnknown', { index: stage.index });
}

/**
 * Các đoạn của một mẩu truyện: `<prefix>.body` tách theo dòng; nếu không có thì gom mọi khoá
 * `<prefix>.*` khác `.title` theo thứ tự tên (vd. `.p1`, `.p2`). Rỗng khi nội dung chưa có.
 */
export function storyParagraphs(prefix: string): string[] {
  const split = (text: string): string[] =>
    text
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  if (hasKey(`${prefix}.body`)) return split(t(`${prefix}.body`));
  const keys = allKeys()
    .filter((key) => key.startsWith(`${prefix}.`) && key !== `${prefix}.title`)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return keys.flatMap((key) => split(t(key)));
}

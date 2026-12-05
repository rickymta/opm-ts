/**
 * HỢP ĐỒNG KIỂU CỦA ENGINE CHIẾN ĐẤU — nguồn sự thật duy nhất cho luật trận.
 *
 * Engine chạy trên SERVER (C#, dự án `server/src/TramCongHuong.Engine`, thư viện thuần không
 * phụ thuộc ASP.NET/EF). Tệp này mô tả đúng HÌNH DẠNG JSON của mô hình engine (camelCase, enum
 * là chuỗi camelCase, union phân biệt bằng trường `type`) và toàn bộ LUẬT mà engine C# phải
 * hiện thực. Client KHÔNG tự tính luật: chỉ hiển thị `BattleView` + phát `BattleEvent` do
 * server gửi (xem `api.ts`). Trường tuỳ chọn có thể đến dưới dạng `null` hoặc vắng mặt —
 * client coi hai trường hợp như nhau.
 * Mọi nội dung (nhân vật, kỹ năng, màn) đi vào engine qua `BattleSetup`.
 * `BattleState` là dữ liệu thuần, tuần tự hoá JSON được (lưu vào PostgreSQL jsonb).
 * Mỗi hành động trả về TRẠNG THÁI MỚI + DANH SÁCH SỰ KIỆN; không sửa trạng thái đầu vào.
 *
 * ── LƯỚI ────────────────────────────────────────────────────────────────────────────
 * Mỗi phe có 2 hàng × 3 cột. slot = row * 3 + col.
 *   row 0 = TUYẾN TRƯỚC (slot 0,1,2) · row 1 = TUYẾN SAU (slot 3,4,5) · col = slot % 3.
 * Cột c của phe này đối diện cột c của phe kia.
 *
 * ── CHE CHẮN & CHỌN ĐÍCH ───────────────────────────────────────────────────────────
 * Một đơn vị tuyến sau ĐƯỢC CHE khi còn đồng đội SỐNG cùng cột ở tuyến trước.
 * Kỹ năng nhắm phe địch:
 *  - single, không pierce: đích hợp lệ = đơn vị sống KHÔNG được che, hoặc đang mang `mark`.
 *    Nếu trong số đó có đơn vị mang `taunt` thì chỉ được chọn các đơn vị `taunt`.
 *  - single, pierce: mọi đơn vị địch còn sống (bỏ qua che chắn và taunt).
 *  - column: chọn một cột còn địch sống; trúng mọi đơn vị sống của cột (cả hai tuyến).
 *    Neo (targetSlot) = slot tuyến trước của cột (0,1,2).
 *  - row: trúng mọi đơn vị sống của một hàng. Không pierce: chỉ chọn được tuyến trước nếu
 *    tuyến trước còn địch sống, ngược lại chọn tuyến sau. Pierce: chọn hàng nào còn địch.
 *    Neo = 0 (tuyến trước) hoặc 3 (tuyến sau).
 *  - all: mọi đơn vị địch còn sống. Neo = null.
 * Kỹ năng nhắm phe mình (`side: 'ally'`): mọi đồng đội còn sống, không xét che chắn.
 * `side: 'self'` / `shape: 'self'`: chính người dùng. Neo = null.
 * Đơn vị `inert` (thiết bị) vẫn là đích hợp lệ và vẫn che được cột.
 *
 * ── LƯỢT ───────────────────────────────────────────────────────────────────────────
 * Đầu mỗi vòng: sắp các đơn vị SỐNG theo SPD hiệu dụng giảm dần; hoà → slot nhỏ trước;
 * vẫn hoà → phe `ally` trước `enemy`. Thứ tự được chốt cho cả vòng: SPD đổi sau khi lập
 * lịch chỉ có tác dụng từ vòng sau. Mỗi đơn vị đi tối đa một lần mỗi vòng. Đơn vị bị loại
 * trước lượt thì bị bỏ qua. Đơn vị được triệu hồi giữa vòng chờ tới vòng sau.
 * Đơn vị `stun` hoặc `inert` tự bỏ lượt (engine phát `turnSkipped`); `stun` bị tiêu khi bỏ lượt.
 * Sau `applyAction`, `state.activeUid` luôn trỏ tới đơn vị cần ra quyết định kế tiếp,
 * hoặc `null` khi trận đã kết thúc.
 *
 * ── ĐIỆN LƯỚI ──────────────────────────────────────────────────────────────────────
 * Mỗi phe có một bể điện chung: bắt đầu `rules.startEnergy` (2), trần `rules.energyCap` (8).
 * Đòn thường (`kind: 'basic'`) tạo `energyGain` (1). Kỹ năng `active` tiêu `cost` (2–4) và có
 * thể có `cooldown`. Kỹ năng `scripted` (boss/thiết bị địch) không tốn điện, chỉ dùng qua kịch bản.
 * Hồi chiêu N: dùng ở vòng r thì dùng lại được từ vòng r + N + 1 (`cooldowns[skillId]` lưu
 * vòng đầu tiên dùng lại được).
 * Chính sách Trạm (chọn trước trận, mỗi phe một):
 *  - `reserve` (Dự Trữ): +`reserveAmount` điện khi BẮT ĐẦU mỗi vòng chẵn.
 *  - `fortify` (Gia Cố): lần ĐẦU TIÊN trong trận bể điện của phe đạt ≥ `fortifyThreshold` (5),
 *    mọi đơn vị sống ở tuyến trước của phe nhận khiên = `fortifyShieldPct`% HP tối đa của chính nó.
 *
 * ── CÔNG THỨC ──────────────────────────────────────────────────────────────────────
 * sát thương trước khiên = max(1, floor(ATK × hệ số × 100 / (100 + DEF)))
 *   ATK, DEF là chỉ số hiệu dụng (đã tính atkUp/defUp/defDown; DEF không âm).
 *   hệ số = power × max(0.1, 1 + Σ bonus%/100 của người đánh) × max(0.1, 1 + Σ taken%/100 của người chịu)
 *   — các modifier cùng phía CỘNG DỒN rồi mới nhân (mark, nội tại modifier, bonusVsStatus), đúng như
 *   engine C# hiện thực. Không có chí mạng, không có dao động ngẫu nhiên.
 * Khiên trừ trước HP. Hồi máu không vượt HP tối đa. Khiên của một đơn vị không vượt
 * `rules.shieldCapPct`% HP tối đa.
 *
 * ── THỨ TỰ XỬ LÝ MỘT HÀNH ĐỘNG (định nghĩa tại MỘT nơi trong engine C#: `BattleResolver`) ─────────────────
 *  1. Kiểm tra hợp lệ (lượt, điện, hồi chiêu, đích). Không hợp lệ → trả lỗi, trạng thái giữ nguyên.
 *  2. Trừ điện, đặt hồi chiêu, phát `skillUsed`. Nếu kỹ năng có `channel` mà thiết bị dẫn đã
 *     bị loại → phát `skillFizzled`, áp `onFizzle` lên người dùng, bỏ qua bước 3.
 *  3. Áp từng effect theo thứ tự khai báo; trong mỗi effect, đích theo slot tăng dần.
 *     Mỗi thay đổi phát một sự kiện mang giá trị SAU thay đổi.
 *  4. Cộng điện từ `energyGain`; kiểm tra kích hoạt `fortify`.
 *  5. Xử lý knock-out: HP ≤ 0 → `alive = false`, xoá trạng thái/khiên/ý định, phát `ko`,
 *     rồi chạy nội tại `onKill` của người hạ gục.
 *  6. Kiểm tra kết thúc trận (xem dưới). Nếu phe địch hết đơn vị sống và còn đợt →
 *     CHUYỂN ĐỢT: vòng hiện tại kết thúc ngay (chạy bước 8 phần cuối vòng), xoá đơn vị địch
 *     đã bị loại, triển khai đợt mới (`waveStart`), rồi bắt đầu vòng mới. Điện, trạng thái,
 *     hồi chiêu của hai phe giữ nguyên qua chuyển đợt.
 *  7. Chuyển con trỏ lượt tới đơn vị sống kế tiếp chưa đi (tự bỏ lượt stun/inert).
 *  8. Hết lượt trong vòng → CUỐI VÒNG theo thứ tự: (a) `corrode` gây sát thương, `regen` hồi;
 *     (b) nội tại `roundEnd`; (c) xử lý knock-out + kiểm tra kết thúc; (d) giảm thời lượng
 *     mọi trạng thái 1 (trừ `stun`), hết thì phát `statusExpired`; (e) phát `roundEnd`;
 *     (f) kiểm tra mục tiêu `surviveRounds` và giới hạn `maxRounds`.
 *     Rồi ĐẦU VÒNG: round + 1 → điện `reserve` → nội tại `roundStart` → lập thứ tự lượt
 *     (`roundStart`) → lập ý định cho đơn vị có kịch bản chưa có ý định.
 *
 * ── KẾT THÚC TRẬN ──────────────────────────────────────────────────────────────────
 *  - Phe địch hết đơn vị sống và không còn đợt → `victory` / `enemiesDefeated`.
 *  - Phe ta hết đơn vị sống KHÔNG inert → `defeat` / `alliesDefeated`.
 *  - `objective.protectTag`: đơn vị phe ta mang tag đó bị loại → `defeat` / `deviceDestroyed`.
 *  - `objective.surviveRounds = N`: kết thúc vòng N mà phe ta chưa thua → `victory` / `survived`.
 *  - Hết `maxRounds` (15): điểm mỗi phe = tổng (HP / HP tối đa) của đơn vị sống ÷ số slot đã
 *    triển khai ban đầu (phe địch tính mọi đợt; đợt chưa ra tính đầy HP; đơn vị triệu hồi
 *    không tính vào mẫu số nhưng HP của chúng vẫn cộng vào tử số, tối đa điểm là 1).
 *    Điểm cao hơn thắng; bằng nhau (chênh < 1e-9) → `draw`. Lý do: `timeoutScore`.
 */

export type Side = 'ally' | 'enemy';
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export type PolicyId = 'reserve' | 'fortify';

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

export type UnitRole =
  | 'tank'
  | 'striker'
  | 'healer'
  | 'support'
  | 'controller'
  | 'minion'
  | 'boss'
  | 'device';

// ── Trạng thái ──────────────────────────────────────────────────────────────────────
/**
 * mark    Đánh Dấu  — chịu thêm `value`% sát thương; mất che chắn (bị nhắm như tuyến trước).
 * slow    Giảm Tốc  — SPD giảm `value`% (có tác dụng khi lập lịch vòng sau).
 * taunt   Che Chắn  — buộc đòn single không pierce của địch nhắm vào mình.
 * stun    Tê Liệt   — bỏ lượt kế tiếp; bị tiêu khi bỏ lượt, không giảm theo vòng.
 * corrode Ăn Mòn    — cuối vòng chịu `value` sát thương (qua khiên như thường).
 * regen   Hồi Dần   — cuối vòng hồi `value` HP.
 * atkUp / defUp / defDown — ATK/DEF ± `value`%.
 * Áp lại cùng trạng thái: thời lượng = max, value = max (không cộng dồn).
 */
export type StatusId =
  | 'mark'
  | 'slow'
  | 'taunt'
  | 'stun'
  | 'corrode'
  | 'regen'
  | 'atkUp'
  | 'defUp'
  | 'defDown';

export const NEGATIVE_STATUSES: readonly StatusId[] = ['mark', 'slow', 'stun', 'corrode', 'defDown'];
export const POSITIVE_STATUSES: readonly StatusId[] = ['taunt', 'regen', 'atkUp', 'defUp'];

export interface StatusInstance {
  id: StatusId;
  /** Số lần "cuối vòng" còn lại trước khi hết (stun: luôn 1, tiêu khi bỏ lượt). */
  remaining: number;
  value: number;
  sourceUid: string | null;
}

// ── Kỹ năng ─────────────────────────────────────────────────────────────────────────
export type TargetSide = 'enemy' | 'ally' | 'self';
export type TargetShape = 'single' | 'column' | 'row' | 'all' | 'self';

export interface TargetingDef {
  side: TargetSide;
  shape: TargetShape;
  /** Chỉ có nghĩa với side 'enemy' + shape single/row: bỏ qua che chắn và taunt. */
  pierce: boolean;
}

/**
 * Ai nhận một effect. Mặc định 'targets' = các đơn vị trong vùng đã chọn của kỹ năng.
 * "Ally"/"Enemy" tính tương đối theo phe của người dùng kỹ năng / chủ nội tại.
 *  - lowestHpAlly / lowestHpEnemy: tỷ lệ HP thấp nhất (hoà → slot nhỏ), chỉ đơn vị sống.
 *  - highestAtkEnemy: ATK hiệu dụng cao nhất (hoà → slot nhỏ).
 *  - frontAllies: đồng đội sống ở tuyến trước (gồm cả mình nếu đứng trước).
 */
export type EffectSelector =
  | 'targets'
  | 'self'
  | 'allAllies'
  | 'frontAllies'
  | 'lowestHpAlly'
  | 'allEnemies'
  | 'highestAtkEnemy'
  | 'lowestHpEnemy';

export type EffectDef =
  | {
      type: 'damage';
      /** Hệ số kỹ năng trong công thức. */
      power: number;
      to?: EffectSelector | null;
      /** +pct% sát thương nếu đích mang trạng thái này. */
      bonusVsStatus?: { status: StatusId | null; pct: number };
    }
  | {
      type: 'heal';
      /** Lượng hồi = floor(ATK người dùng × atkScale) + floor(HP tối đa người nhận × pctMaxHp / 100). */
      atkScale?: number | null;
      pctMaxHp?: number | null;
      to?: EffectSelector | null;
    }
  | {
      type: 'shield';
      /** Lượng khiên = floor(ATK người dùng × atkScale) + floor(HP tối đa người nhận × pctMaxHp / 100). */
      atkScale?: number | null;
      pctMaxHp?: number | null;
      to?: EffectSelector | null;
    }
  | {
      type: 'status';
      status: StatusId;
      /** Số vòng (xem StatusInstance.remaining). */
      duration: number;
      /** Giá trị cố định (%, hoặc điểm với corrode/regen). Thiếu → dùng mặc định trong rules. */
      value?: number | null;
      /** corrode/regen: value = floor(ATK người dùng × valueAtkScale). */
      valueAtkScale?: number | null;
      /** Xác suất 0..1 (mặc định 1). Dùng RNG có seed của trận. */
      chance?: number | null;
      to?: EffectSelector | null;
    }
  | {
      type: 'cleanse';
      /** Gỡ tối đa `count` trạng thái bất lợi (mặc định: tất cả). */
      count?: number | null;
      to?: EffectSelector | null;
    }
  | {
      type: 'energy';
      /** Cộng (âm = trừ) điện cho phe `side` tính theo người dùng. */
      amount: number;
      side: 'own' | 'opponent';
    }
  | {
      type: 'summon';
      /** Khoá trong `BattleSetup.summonTemplates`. */
      templateId: string;
      /** Số đơn vị; lấp slot trống của phe người dùng, tuyến trước trước, slot nhỏ trước. */
      count: number;
    };

export interface PassiveCondition {
  /** Chủ nội tại đang đứng tuyến trước / tuyến sau. */
  selfInFront?: boolean | null;
  selfInBack?: boolean | null;
  selfHpBelowPct?: number | null;
  /** Chỉ dùng cho modifier sát thương: xét đơn vị còn lại (đích khi đánh, người đánh khi chịu). */
  otherHasStatus?: StatusId | null;
  otherHpBelowPct?: number | null;
  otherHpAbovePct?: number | null;
  otherInBack?: boolean | null;
  otherShielded?: boolean | null;
  /** Còn đồng đội sống (khác mình) mang tag này. */
  allyWithTagAlive?: string | null;
}

export type PassiveDef =
  | {
      type: 'trigger';
      /**
       * roundStart / roundEnd: mỗi vòng, khi chủ nội tại còn sống.
       * waveStart: khi trận bắt đầu và mỗi lần một đợt địch mới ra.
       * onKill: khi chủ nội tại hạ gục một đơn vị.
       */
      on: 'roundStart' | 'roundEnd' | 'waveStart' | 'onKill';
      condition?: PassiveCondition | null;
      /** Mỗi effect PHẢI có `to` khác 'targets' (hoặc là energy). */
      effects: EffectDef[];
    }
  | {
      type: 'modifier';
      /** damageDealtPct / damageTakenPct / healDonePct: cộng `value`% khi điều kiện đúng. */
      stat: 'damageDealtPct' | 'damageTakenPct' | 'healDonePct';
      value: number;
      condition?: PassiveCondition | null;
    };

/**
 * Kỹ năng "dẫn qua thiết bị": khi lập ý định, engine chọn một đồng đội sống mang `linkTag`
 * (slot nhỏ trước sau khi xáo bằng RNG của trận) và nhắm CỘT đối diện của thiết bị đó.
 * Khi tới lượt, nếu thiết bị dẫn đã bị loại → kỹ năng hụt, `onFizzle` áp lên người dùng.
 * Nếu lúc lập ý định không còn thiết bị nào → dùng `fallbackSkillId` của bước kịch bản.
 */
export interface ChannelDef {
  linkTag: string;
  onFizzle: EffectDef[];
}

export type SkillKind = 'basic' | 'active' | 'passive' | 'scripted';

export interface SkillDef {
  id: string;
  kind: SkillKind;
  /** Khoá bản địa hoá. */
  nameKey: string;
  descKey: string;
  /** Điện tiêu: basic/passive/scripted = 0; active = 2..4. */
  cost: number;
  /** Điện tạo ra sau khi dùng: basic = 1, còn lại 0. */
  energyGain: number;
  /** 0 = không hồi chiêu. */
  cooldown: number;
  /** null với passive. */
  targeting: TargetingDef | null;
  effects: EffectDef[];
  passives?: PassiveDef[] | null;
  channel?: ChannelDef | null;
  /** Gợi ý cho renderer chọn VFX/âm thanh. */
  vfx?: 'strike' | 'beam' | 'spin' | 'drill' | 'wave' | 'mist' | 'heal' | 'shield' | 'sweep' | 'spore' | 'pulse' | 'slam' | null;
}

// ── Kịch bản boss / thiết bị ────────────────────────────────────────────────────────
export interface ScriptStep {
  skillId: string;
  /** Dùng khi `skillId` không có đích hợp lệ / không còn thiết bị dẫn / không còn slot triệu hồi. */
  fallbackSkillId?: string | null;
}

/** Đơn vị có kịch bản đi theo `pattern` lặp vòng và luôn công bố ý định trước một lượt. */
export interface ScriptDef {
  pattern: ScriptStep[];
}

export interface Intent {
  skillId: string;
  /** Phe bị nhắm (phe của đích). */
  targetSide: Side;
  /** Neo đã chọn (xem quy ước neo ở đầu tệp). */
  targetSlot: Slot | null;
  /** Các slot sẽ bị ảnh hưởng theo trạng thái lúc lập ý định (để vẽ vùng cảnh báo). */
  affectedSlots: Slot[];
  /** Thiết bị dẫn (nếu kỹ năng có channel). */
  linkUid: string | null;
}

// ── AI ──────────────────────────────────────────────────────────────────────────────
/**
 * balanced   — cân bằng: hồi khi đồng đội < 50% HP, dùng kỹ năng sát thương khi đủ điện.
 * aggressive — dồn sát thương vào đích dễ hạ nhất, hiếm khi giữ điện.
 * defensive  — ưu tiên khiên/hồi/taunt, giữ điện cho kỹ năng phòng thủ.
 * control    — ưu tiên mark/slow/stun lên đích nguy hiểm trước rồi mới gây sát thương.
 * `focusTag`: ưu tiên nhắm đơn vị địch mang tag này khi nhắm được (vd. 'device').
 */
export interface AiProfile {
  style: 'balanced' | 'aggressive' | 'defensive' | 'control';
  focusTag?: string | null;
}

// ── Thiết lập trận ──────────────────────────────────────────────────────────────────
export interface UnitTemplate {
  /** ID nội dung (hero/enemy id). Không được trùng trong đội phe ta. */
  defId: string;
  nameKey: string;
  role: UnitRole;
  level: number;
  /** Chỉ số đã tính theo cấp. */
  stats: Stats;
  skills: SkillDef[];
  tags: string[];
  script?: ScriptDef | null;
  isBoss?: boolean | null;
  /** Không bao giờ hành động (thiết bị cần bảo vệ). */
  inert?: boolean | null;
}

export interface UnitPlacement extends UnitTemplate {
  slot: Slot;
}

export interface ObjectiveDef {
  /** Thắng khi kết thúc vòng này mà chưa thua. */
  surviveRounds?: number | null;
  /** Thua khi đơn vị phe ta mang tag này bị loại. */
  protectTag?: string | null;
}

export interface BattleRules {
  maxRounds: number;
  startEnergy: number;
  energyCap: number;
  reserveAmount: number;
  fortifyThreshold: number;
  fortifyShieldPct: number;
  /** Trần khiên theo % HP tối đa. */
  shieldCapPct: number;
  /** Số đơn vị tối đa phe ta được triển khai (6 chiến dịch, 3 đấu trường). */
  maxAllyUnits: number;
  /** Giá trị mặc định của trạng thái khi effect không khai báo `value`. */
  statusDefaults: Record<StatusId, number>;
}

export interface TeamSetup {
  units: UnitPlacement[];
  policy: PolicyId | null;
  ai: AiProfile;
}

export interface BattleSetup {
  /** Seed RNG: cùng setup + cùng chuỗi hành động ⇒ cùng kết quả. */
  seed: number;
  ally: TeamSetup;
  enemy: {
    /** Ít nhất một đợt, mỗi đợt ít nhất một đơn vị. */
    waves: UnitPlacement[][];
    policy: PolicyId | null;
    ai: AiProfile;
  };
  summonTemplates?: Record<string, UnitTemplate> | null;
  rules?: Partial<BattleRules> | null;
  objective?: ObjectiveDef | null;
}

export type SetupErrorCode =
  | 'noAllyUnits'
  | 'tooManyAllyUnits'
  | 'noEnemyWaves'
  | 'emptyWave'
  | 'invalidSlot'
  | 'duplicateSlot'
  | 'duplicateUnitId'
  | 'unknownSummonTemplate'
  | 'missingBasicSkill';

export interface SetupError {
  code: SetupErrorCode;
  /** Chi tiết cho log/kiểm thử (không hiển thị cho người chơi). */
  detail: string;
}

// ── Trạng thái trận ─────────────────────────────────────────────────────────────────
export interface BattleUnit {
  /** Duy nhất trong trận, ổn định theo seed (vd. "a1", "e4", "e7"). */
  uid: string;
  defId: string;
  nameKey: string;
  side: Side;
  slot: Slot;
  role: UnitRole;
  level: number;
  tags: string[];
  isBoss: boolean;
  inert: boolean;
  /** Được triệu hồi giữa trận (không tính vào mẫu số điểm hết giờ). */
  summoned: boolean;
  maxHp: number;
  hp: number;
  shield: number;
  /** Chỉ số gốc (chưa tính trạng thái). */
  atk: number;
  def: number;
  spd: number;
  alive: boolean;
  statuses: StatusInstance[];
  /** skillId → vòng đầu tiên dùng lại được. */
  cooldowns: Record<string, number>;
  skills: SkillDef[];
  script: ScriptDef | null;
  scriptIndex: number;
  intent: Intent | null;
}

export interface SideState {
  energy: number;
  policy: PolicyId | null;
  fortifyUsed: boolean;
  ai: AiProfile;
}

export interface UnitBattleStats {
  defId: string;
  side: Side;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  shieldGiven: number;
  kills: number;
  skillsUsed: number;
  knockedOut: boolean;
}

export interface SideBattleStats {
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  shieldGiven: number;
  shieldAbsorbed: number;
  energyGained: number;
  energySpent: number;
  /** Điện bị lãng phí do chạm trần. */
  energyWasted: number;
  skillsUsed: number;
  basicsUsed: number;
  unitsLost: number;
  /** Số lần kỹ năng channel của phe này bị hụt. */
  fizzles: number;
  statusesApplied: Partial<Record<StatusId, number>>;
}

export interface BattleStats {
  sides: Record<Side, SideBattleStats>;
  /** Theo uid. */
  units: Record<string, UnitBattleStats>;
}

export type BattleOutcome = 'victory' | 'defeat' | 'draw';
export type BattleEndReason =
  | 'enemiesDefeated'
  | 'alliesDefeated'
  | 'deviceDestroyed'
  | 'survived'
  | 'timeoutScore';

export interface BattleResult {
  /** Theo góc nhìn phe `ally`. */
  outcome: BattleOutcome;
  reason: BattleEndReason;
  rounds: number;
  /** Điểm HP còn lại 0..1 của mỗi phe (luôn tính, kể cả khi không hết giờ). */
  allyScore: number;
  enemyScore: number;
}

export interface BattleState {
  rules: BattleRules;
  objective: ObjectiveDef;
  rngState: number;
  /** Bắt đầu từ 1. */
  round: number;
  /** Đợt hiện tại, bắt đầu từ 1. */
  wave: number;
  totalWaves: number;
  pendingWaves: UnitPlacement[][];
  /** Mọi đơn vị đang trên sân (kể cả đã bị loại của đợt hiện tại). */
  units: BattleUnit[];
  /** Thứ tự uid của vòng hiện tại (chốt lúc đầu vòng). */
  order: string[];
  /** Vị trí trong `order` của đơn vị đang chờ quyết định. */
  orderIndex: number;
  activeUid: string | null;
  sides: Record<Side, SideState>;
  phase: 'awaitAction' | 'ended';
  result: BattleResult | null;
  summonTemplates: Record<string, UnitTemplate>;
  nextUidSeq: number;
  /** Số slot triển khai ban đầu của mỗi phe (địch: mọi đợt). */
  initialDeployed: Record<Side, number>;
  stats: BattleStats;
}

// ── Hành động ───────────────────────────────────────────────────────────────────────
export interface BattleAction {
  actorUid: string;
  skillId: string;
  /** Neo theo quy ước ở đầu tệp; null với all/self. */
  targetSlot: Slot | null;
}

export type LockReason =
  | 'battleOver'
  | 'notYourTurn'
  | 'unknownSkill'
  | 'passiveSkill'
  | 'scriptedOnly'
  | 'notEnoughEnergy'
  | 'onCooldown'
  | 'noValidTarget'
  | 'invalidTarget';

export interface TargetOption {
  /** Neo gửi trong BattleAction.targetSlot. */
  anchor: Slot | null;
  /** Phe của các đơn vị bị ảnh hưởng. */
  side: Side;
  /** Slot có đơn vị sống sẽ bị ảnh hưởng. */
  slots: Slot[];
  uids: string[];
}

export interface SkillOption {
  skill: SkillDef;
  usable: boolean;
  /** Lý do khoá đầu tiên gặp (null khi dùng được). */
  lockReason: LockReason | null;
  /** Số vòng còn phải chờ (0 = sẵn sàng). */
  cooldownRemaining: number;
  /** Thiếu bao nhiêu điện (0 = đủ). */
  energyShort: number;
  targets: TargetOption[];
}

export interface PreviewEntry {
  uid: string;
  side: Side;
  slot: Slot;
  /** Sát thương trước khiên, phần khiên đỡ, HP mất. */
  damage: number;
  shieldAbsorbed: number;
  hpLost: number;
  lethal: boolean;
  heal: number;
  shield: number;
  /** Trạng thái chắc chắn áp (chance = 1) và có thể áp (chance < 1). */
  statuses: StatusId[];
  possibleStatuses: StatusId[];
}

export interface ActionPreview {
  ok: boolean;
  lockReason: LockReason | null;
  entries: PreviewEntry[];
  /** Điện của phe người dùng sau hành động (chưa tính nội tại onKill). */
  energyAfter: number;
}

export type ActionResult =
  | { ok: true; state: BattleState; events: BattleEvent[] }
  | { ok: false; error: LockReason; state: BattleState; events: [] };

// ── Sự kiện (cho renderer phát hoạt ảnh) ───────────────────────────────────────────
/** Ảnh chụp tối thiểu của một đơn vị để renderer dựng sân. */
export interface UnitSnapshot {
  uid: string;
  defId: string;
  nameKey: string;
  side: Side;
  slot: Slot;
  role: UnitRole;
  level: number;
  isBoss: boolean;
  inert: boolean;
  tags: string[];
  maxHp: number;
  hp: number;
  shield: number;
}

export type EnergyReason = 'basic' | 'skillCost' | 'reserve' | 'effect';

export type BattleEvent =
  | { type: 'battleStart'; allies: UnitSnapshot[]; totalWaves: number }
  | { type: 'waveStart'; wave: number; totalWaves: number; units: UnitSnapshot[] }
  | { type: 'roundStart'; round: number; order: string[] }
  | { type: 'roundEnd'; round: number }
  | { type: 'turnStart'; uid: string; round: number }
  /** noAction: đơn vị có kịch bản nhưng không còn hành động/đích hợp lệ nào. */
  | { type: 'turnSkipped'; uid: string; reason: 'stun' | 'inert' | 'noAction' }
  | { type: 'energy'; side: Side; delta: number; value: number; wasted: number; reason: EnergyReason }
  | { type: 'policyTriggered'; side: Side; policy: PolicyId }
  | {
      type: 'skillUsed';
      uid: string;
      skillId: string;
      kind: SkillKind;
      targetSide: Side;
      targetSlot: Slot | null;
      shape: TargetShape;
      /** Slot bị ảnh hưởng thực tế. */
      slots: Slot[];
      vfx: SkillDef['vfx'] | null;
    }
  | { type: 'skillFizzled'; uid: string; skillId: string; linkUid: string | null }
  | {
      type: 'damage';
      sourceUid: string | null;
      targetUid: string;
      /** Sát thương trước khiên. */
      amount: number;
      shieldAbsorbed: number;
      hpLost: number;
      hpAfter: number;
      shieldAfter: number;
      cause: 'skill' | 'corrode';
      /** Đích đang bị đánh dấu khi trúng đòn. */
      marked: boolean;
    }
  | { type: 'heal'; sourceUid: string | null; targetUid: string; amount: number; hpAfter: number; cause: 'skill' | 'regen' | 'passive' }
  | { type: 'shield'; sourceUid: string | null; targetUid: string; amount: number; shieldAfter: number; cause: 'skill' | 'passive' | 'fortify' }
  | { type: 'statusApplied'; sourceUid: string | null; targetUid: string; status: StatusId; remaining: number; value: number }
  | { type: 'statusResisted'; targetUid: string; status: StatusId }
  | { type: 'statusExpired'; targetUid: string; status: StatusId }
  | { type: 'statusCleansed'; targetUid: string; statuses: StatusId[] }
  | { type: 'ko'; uid: string; byUid: string | null }
  | { type: 'summon'; byUid: string; unit: UnitSnapshot }
  | { type: 'intent'; uid: string; intent: Intent | null }
  | { type: 'battleEnd'; result: BattleResult };

export interface UpcomingTurn {
  uid: string;
  /** Vòng mà lượt này thuộc về. */
  round: number;
  /** true nếu là dự đoán cho vòng sau (theo SPD hiệu dụng hiện tại). */
  projected: boolean;
}

// ── API công khai mà engine C# PHẢI có (lớp tĩnh `BattleEngine`, tên PascalCase tương ứng) ──────────────────────────────
/**
 *  DEFAULT_RULES: BattleRules
 *  validateSetup(setup: BattleSetup): SetupError[]
 *  createBattle(setup: BattleSetup): { state: BattleState; events: BattleEvent[] }   // ném EngineSetupError nếu setup lỗi
 *  getActiveUnit(state): BattleUnit | null
 *  getUnit(state, uid): BattleUnit | undefined
 *  getSkillOptions(state, uid): SkillOption[]            // mọi kỹ năng không passive của đơn vị
 *  getLegalActions(state): BattleAction[]                // của đơn vị đang tới lượt
 *  previewAction(state, action): ActionPreview           // chạy cùng bộ giải với applyAction trên bản sao
 *  applyAction(state, action): ActionResult
 *  chooseAction(state): BattleAction                     // AI dùng chung cho auto, địch, bot; đơn vị có kịch bản trả về ý định
 *  getUpcomingTurns(state, count): UpcomingTurn[]
 *  effectiveStats(unit): { atk: number; def: number; spd: number }
 *  isCovered(state, unit): boolean
 *  computeDamage(atk: number, power: number, def: number): number
 *  anchorForSlot(shape: TargetShape, slot: Slot): Slot | null
 *  snapshotUnit(unit): UnitSnapshot
 *  runAutoBattle(setup, opts?: { maxActions?: number }): { state: BattleState; events: BattleEvent[]; actions: BattleAction[] }
 *  createRng(seed) / nextRandom(rngState) — RNG có seed (mulberry32)
 */
export type EngineApiDoc = never;

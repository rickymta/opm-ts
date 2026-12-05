using TramCongHuong.Api.Auth;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Game;

// Kiểu trên dây của tầng API — khớp src/contracts/api.ts. Phần còn lại (Profile, ProfileDerived, BattleView,
// BattleReport…) lấy thẳng từ thư viện TramCongHuong.Game / Engine.

/// <summary>Đẩy qua hub `profileUpdated`.</summary>
/// <summary>`ServerNow`: giờ server (UTC, <see cref="GameCalendar.UtcFormat"/>) lúc dựng view — client dùng để ước độ lệch đồng hồ.</summary>
public sealed record ProfileView(UserInfo User, Profile Profile, ProfileDerived Derived, string? ActiveBattleId, string ServerNow);

/// <summary>Đẩy qua hub `battleUpdated`.</summary>
public sealed record BattleUpdate(string BattleId, BattleMode Mode, string ContentId, string RunId, int BaseSeq, int Seq,
    IReadOnlyList<BattleEvent> Events, BattleView View);

/// <summary>Đẩy qua hub `battleEnded`.</summary>
public sealed record BattleEnded(string BattleId, BattleReport Report);

// ── Body của từng lệnh (mọi trường nullable để tự kiểm và trả `validation` có `detail`) ─────────────
public sealed record StartBattleRequest(BattleMode? Mode, string? ContentId, string?[]? Slots, PolicyId? Policy);
public sealed record BattleActionRequest(int? ExpectedSeq, bool? Auto, string? SkillId, int? TargetSlot);
public sealed record SetFormationRequest(string?[]? Slots);
public sealed record SetPolicyRequest(PolicyId? Policy);
public sealed record ResetProfileRequest(bool? Confirm);
public sealed record ChooseFactionRequest(FactionId? Faction);

using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

// TÀI LIỆU HỒ SƠ — hình dạng JSON khớp src/contracts/profile.ts (qua EngineJson.Options).
// Lớp khả biến; các hàm miền (Rewards, Roster, BattleRecorder…) là THUẦN: sao chép rồi trả hồ sơ mới.

public enum TutorialStep { Battle, Reward, Recruit, LevelUp, NextBattle, Done }
/// <summary>Phe người chơi chọn ở phần tân thủ. Trong hồ sơ: null = chưa chọn (kể cả hồ sơ cũ trước v3).</summary>
public enum FactionId { Marine, Pirate }
/// <summary>Phần mở đầu của tân thủ, trước và độc lập với <see cref="TutorialStep"/> (quy tắc: xem lớp <see cref="Onboarding"/>).</summary>
public enum OnboardingStep { Common, Faction, Mentor, Done }
public enum ReducedMotion { System, On, Off }
public enum BattleSpeed { Normal, Fast }
public enum BattleMode { Stage, Challenge, Arena }
public enum FormationKind { Campaign, Arena }
public enum FormationErrorCode { NotOwned, DuplicateHero, TooManyUnits, EmptyTeam, SlotBlocked, InvalidSlot }
public enum GrantKind { FirstClear, Replay, ArenaFirstWin, ArenaRepeat, SupplyCollect, SupplyDaily }

public sealed class Resources
{
    public int Materials { get; set; }
    public int Tokens { get; set; }
}

public sealed class RosterEntry
{
    public int Level { get; set; } = 1;
}

public sealed class Formations
{
    /// <summary>Đúng 6 phần tử, index = slot lưới; null = trống.</summary>
    public string?[] Campaign { get; set; } = new string?[6];
    public string?[] Arena { get; set; } = new string?[6];
}

public sealed class Policies
{
    public PolicyId Campaign { get; set; } = PolicyId.Reserve;
    public PolicyId Arena { get; set; } = PolicyId.Reserve;
}

public sealed class StageProgress
{
    public int Clears { get; set; }
    public int BestRounds { get; set; }
}

public sealed class BotRecord
{
    public int Wins { get; set; }
    public int Losses { get; set; }
    public int Draws { get; set; }
}

public sealed class ArenaRecord
{
    public int Rating { get; set; }
    public int Wins { get; set; }
    public int Losses { get; set; }
    public int Draws { get; set; }
    public Dictionary<string, BotRecord> Bots { get; set; } = [];
}

public sealed class Settings
{
    public bool Muted { get; set; }
    public double Volume { get; set; } = 0.7;
    public ReducedMotion ReducedMotion { get; set; } = ReducedMotion.System;
    public BattleSpeed BattleSpeed { get; set; } = BattleSpeed.Normal;
    public bool AutoBattle { get; set; }
    public bool LogCollapsed { get; set; } = true;
}

/// <summary>`SettingsPatch = Partial&lt;Settings&gt;`: trường null/vắng = giữ nguyên.</summary>
public sealed class SettingsPatch
{
    public bool? Muted { get; set; }
    public double? Volume { get; set; }
    public ReducedMotion? ReducedMotion { get; set; }
    public BattleSpeed? BattleSpeed { get; set; }
    public bool? AutoBattle { get; set; }
    public bool? LogCollapsed { get; set; }
}

public sealed class ProfileStats
{
    public int Battles { get; set; }
    public int Wins { get; set; }
    public int Losses { get; set; }
    public int Draws { get; set; }
    public int TotalRounds { get; set; }
    public Dictionary<string, int> HeroUsage { get; set; } = [];
}

public sealed class Profile
{
    public const int CurrentVersion = 4;
    public const int RecentRunTxCapacity = 64;

    public int Version { get; set; } = CurrentVersion;
    public Resources Resources { get; set; } = new();
    /// <summary>heroId → cấp.</summary>
    public Dictionary<string, RosterEntry> Roster { get; set; } = [];
    public Formations Formations { get; set; } = new();
    public Policies Policies { get; set; } = new();
    public Dictionary<string, StageProgress> Stages { get; set; } = [];
    public List<string> Contracts { get; set; } = [];
    public Dictionary<string, StageProgress> Challenges { get; set; } = [];
    public ArenaRecord Arena { get; set; } = new();
    /// <summary>`stage:&lt;id&gt;:first`, `challenge:&lt;id&gt;:first`, `arena:&lt;botId&gt;:first`, `contract:&lt;id&gt;` — vĩnh viễn.</summary>
    public List<string> ClaimedTx { get; set; } = [];
    /// <summary>`run:&lt;runId&gt;:replay|arena|recorded` — vòng đệm tối đa 64.</summary>
    public List<string> RecentRunTx { get; set; } = [];
    public int NextRunSeq { get; set; } = 1;
    public TutorialStep Tutorial { get; set; } = TutorialStep.Battle;
    /// <summary>Phe đã lưu; null = chưa chọn. Không ảnh hưởng luật trận, thưởng hay mở khoá.</summary>
    public FactionId? Faction { get; set; }
    /// <summary>Mốc của phần mở đầu tân thủ.</summary>
    public OnboardingStep Onboarding { get; set; } = OnboardingStep.Common;
    public bool EndingSeen { get; set; }
    public Settings Settings { get; set; } = new();
    public ProfileStats Stats { get; set; } = new();
    /// <summary>Trạm Tiếp Tế: mốc tích luỹ, ngày rương gần nhất, bộ đếm nhận, vòng đệm giao dịch.</summary>
    public SupplyState Supply { get; set; } = new();
}

/// <summary>Khối hồ sơ của Trạm Tiếp Tế. Mốc lưu dạng chuỗi (<see cref="GameCalendar.UtcFormat"/>) để JSON cố định.</summary>
public sealed class SupplyState
{
    public const int RecentTxCapacity = 16;
    /// <summary>Mốc tích luỹ (UTC); null = chưa từng nhận (kho coi như đầy khi đã mở).</summary>
    public string? AccrualStartAt { get; set; }
    /// <summary>Ngày game `yyyy-MM-dd` của lần mở rương gần nhất.</summary>
    public string? LastDailyDay { get; set; }
    public int CollectCount { get; set; }
    /// <summary>`supply:collect:&lt;n&gt;` / `supply:daily:&lt;yyyy-MM-dd&gt;` — vòng đệm tối đa 16.</summary>
    public List<string> RecentTx { get; set; } = [];
}

// ── Báo cáo trận ────────────────────────────────────────────────────────────────────
public sealed record GrantedReward(string TxId, GrantKind Kind, Reward Reward);

/// <summary>Một dòng i18n: khoá + tham số (chuỗi hoặc số).</summary>
public sealed record I18nLine(string Key, Dictionary<string, object> Params)
{
    public I18nLine(string key) : this(key, []) { }
}

public sealed record BattleReport
{
    public string BattleId { get; init; } = "";
    public BattleMode Mode { get; init; }
    public string ContentId { get; init; } = "";
    public string RunId { get; init; } = "";
    public BattleResult Result { get; init; } = new();
    public BattleStats Stats { get; init; } = new();
    public IReadOnlyList<GrantedReward> Granted { get; init; } = [];
    public IReadOnlyList<string> UnlockedHeroes { get; init; } = [];
    public int RatingDelta { get; init; }
    public bool Forfeited { get; init; }
    public IReadOnlyList<I18nLine> Explanation { get; init; } = [];
    public IReadOnlyList<I18nLine> Hints { get; init; } = [];
    public bool CampaignJustCompleted { get; init; }
}

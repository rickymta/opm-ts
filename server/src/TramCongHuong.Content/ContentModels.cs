using System.Text.Json.Serialization;
using TramCongHuong.Engine;

namespace TramCongHuong.Content;

// HÌNH DẠNG NỘI DUNG — khớp src/contracts/content.ts (camelCase qua EngineJson.Options). Record bất biến.
// ID (hero/enemy/stage/zone…) là chuỗi; danh sách ID cố định nằm ở ContentIds.

public sealed record Reward
{
    public int Materials { get; init; }
    public int Tokens { get; init; }
    public IReadOnlyList<string> UnlockHeroes { get; init; } = [];
    public Reward() { }
    public Reward(int materials, int tokens, params string[] unlockHeroes) { Materials = materials; Tokens = tokens; UnlockHeroes = unlockHeroes; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(StarterUnlock), "starter")]
[JsonDerivedType(typeof(StageRewardUnlock), "stageReward")]
[JsonDerivedType(typeof(ContractUnlock), "contract")]
public abstract record UnlockSource;
public sealed record StarterUnlock : UnlockSource;
public sealed record StageRewardUnlock(string StageId) : UnlockSource;
public sealed record ContractUnlock(string ContractId) : UnlockSource;

public enum RecommendedRow { Front, Back }
public enum ChallengeKind { Survival, Protect }

public sealed record HeroDef
{
    public string Id { get; init; } = "";
    public string NameKey { get; init; } = "";
    public string TitleKey { get; init; } = "";
    public string LoreKey { get; init; } = "";
    public UnitRole Role { get; init; }
    public Stats BaseStats { get; init; } = new();
    /// <summary>Đúng thứ tự: [đòn thường, kỹ năng tốn điện, nội tại].</summary>
    public IReadOnlyList<SkillDef> Skills { get; init; } = [];
    public IReadOnlyList<string> Tags { get; init; } = [];
    public UnlockSource Unlock { get; init; } = new StarterUnlock();
    public RecommendedRow RecommendedRow { get; init; }
}

public sealed record EnemyDef
{
    public string Id { get; init; } = "";
    public string NameKey { get; init; } = "";
    public string DescKey { get; init; } = "";
    public UnitRole Role { get; init; }
    public Stats BaseStats { get; init; } = new();
    public IReadOnlyList<SkillDef> Skills { get; init; } = [];
    public IReadOnlyList<string> Tags { get; init; } = [];
    public ScriptDef? Script { get; init; }
    public bool? IsBoss { get; init; }
    public bool? Inert { get; init; }
    public string? PatternKey { get; init; }
    public string? CounterKey { get; init; }
}

public sealed record EnemyPlacement(string EnemyId, int Slot, int Level);

public sealed record ZoneDef
{
    public string Id { get; init; } = "";
    public int Index { get; init; }
    public string NameKey { get; init; } = "";
    public string StoryIntroKey { get; init; } = "";
    public string StoryOutroKey { get; init; } = "";
    /// <summary>Lưu `<key>`; chuỗi ở `mechanic.<key>.name|desc`.</summary>
    public IReadOnlyList<string> MechanicKeys { get; init; } = [];
    public IReadOnlyList<string> StageIds { get; init; } = [];
    public string BossId { get; init; } = "";
}

public sealed record BattleHints(string MechanicKey, string DefeatKey);

public sealed record SummonRef(string? EnemyId, int Level);

public sealed record StageDef
{
    public string Id { get; init; } = "";
    public string ZoneId { get; init; } = "";
    public int Index { get; init; }
    public string NameKey { get; init; } = "";
    public string BriefingKey { get; init; } = "";
    public bool IsBoss { get; init; }
    public bool? Tutorial { get; init; }
    public string Archetype { get; init; } = "";
    public string ArchetypeKey { get; init; } = "";
    public IReadOnlyList<IReadOnlyList<EnemyPlacement>> Waves { get; init; } = [];
    public IReadOnlyList<SummonRef> Summons { get; init; } = [];
    public int RecommendedLevel { get; init; }
    public PolicyId? EnemyPolicy { get; init; }
    public AiProfile EnemyAi { get; init; } = new();
    public Reward FirstClearReward { get; init; } = new();
    public Reward ReplayReward { get; init; } = new();
    public BattleHints Hints { get; init; } = new("", "");
}

public sealed record ContractDef
{
    public string Id { get; init; } = "";
    public string HeroId { get; init; } = "";
    public int CostTokens { get; init; }
    public string? RequiresStageId { get; init; }
    public string NameKey { get; init; } = "";
    public string DescKey { get; init; } = "";
}

public sealed record DeviceRef(string? EnemyId, int Slot, int Level);

public sealed record ChallengeDef
{
    public string Id { get; init; } = "";
    public ChallengeKind Kind { get; init; }
    public string NameKey { get; init; } = "";
    public string DescKey { get; init; } = "";
    public string RuleKey { get; init; } = "";
    public string? RequiresStageId { get; init; }
    public IReadOnlyList<IReadOnlyList<EnemyPlacement>> Waves { get; init; } = [];
    public IReadOnlyList<SummonRef> Summons { get; init; } = [];
    public ObjectiveDef Objective { get; init; } = new();
    public DeviceRef? Device { get; init; }
    public int MaxAllyUnits { get; init; }
    public int RecommendedLevel { get; init; }
    public PolicyId? EnemyPolicy { get; init; }
    public AiProfile EnemyAi { get; init; } = new();
    public Reward FirstClearReward { get; init; } = new();
    public Reward ReplayReward { get; init; } = new();
    public BattleHints Hints { get; init; } = new("", "");
}

public sealed record BotMember(string HeroId, int Slot, int Level);

public sealed record ArenaBotDef
{
    public string Id { get; init; } = "";
    public string NameKey { get; init; } = "";
    public string StyleKey { get; init; } = "";
    public int Rating { get; init; }
    public IReadOnlyList<BotMember> Team { get; init; } = [];
    public PolicyId Policy { get; init; }
    public AiProfile Ai { get; init; } = new();
    public Reward FirstWinReward { get; init; } = new();
    public BattleHints Hints { get; init; } = new("", "");
}

public sealed record StartingResources(int Materials, int Tokens);

public sealed record ArenaBalance
{
    public int StartRating { get; init; }
    public int WinDelta { get; init; }
    public int LossDelta { get; init; }
    public int DrawDelta { get; init; }
    public int MaxAllyUnits { get; init; }
    public int RepeatWinMaterials { get; init; }
}

public sealed record CampaignBalance(int MaxAllyUnits);

/// <summary>Cấu hình Trạm Tiếp Tế (kho Đồng Vàng tự tích luỹ + rương hằng ngày).</summary>
public sealed record SupplyBalance
{
    public string UnlockStageId { get; init; } = "";
    public int BaseRatePerHour { get; init; }
    public int RatePerClearedStage { get; init; }
    public int CapHours { get; init; }
    public int DailyCrateRateHours { get; init; }
    public int DailyCrateTokens { get; init; }
}

public sealed record BalanceConfig
{
    public int MaxLevel { get; init; }
    public double HeroGrowthPctPerLevel { get; init; }
    public double EnemyGrowthPctPerLevel { get; init; }
    /// <summary>LevelUpCost[n] = Vật Liệu để từ cấp n lên n+1 (chỉ số 0 không dùng).</summary>
    public IReadOnlyList<int> LevelUpCost { get; init; } = [];
    public StartingResources StartingResources { get; init; } = new(0, 0);
    public ArenaBalance Arena { get; init; } = new();
    public CampaignBalance Campaign { get; init; } = new(6);
    public BattleRulesPatch Rules { get; init; } = new();
    /// <summary>Độ dịch (phút) từ UTC tới mốc đổi ngày game: ngày game = ngày của (utc + độ dịch). 120 = 05:00 giờ Việt Nam.</summary>
    public int DailyResetUtcOffsetMinutes { get; init; }
    public SupplyBalance Supply { get; init; } = new();
}

public enum GuildDonationTier { Small, Medium, Large }
public enum GuildQuestCounter { StageWins, ArenaWins, ChallengeClears, Donations, Raids }

/// <summary>Cấu hình Bang Hội (docs/DAC-TA-BANG-HOI.md 3.6); mọi con số của mục 2 nằm ở đây và lộ ra client qua `ContentCatalog.guild`.</summary>
public sealed record GuildConfig
{
    public string UnlockStageId { get; init; } = "";
    public int CreateCostMaterials { get; init; }
    public int NameMinLength { get; init; }
    public int NameMaxLength { get; init; }
    public int MottoMaxLength { get; init; }
    public int NoticeMaxLength { get; init; }
    public int NoticeMaxLines { get; init; }
    public int MaxOfficers { get; init; }
    public int LeaveCooldownHours { get; init; }
    public int KickCooldownHours { get; init; }
    public int DonationsPerDay { get; init; }
    public int RaidsPerDay { get; init; }
    public int ClaimableExpiryDays { get; init; }
    /// <summary>
    /// Trần THƯỞNG HẠ BOSS có tài nguyên mỗi NGƯỜI mỗi TUẦN game (theo tuần game của người nhận): sau trần, lượt hạ boss vẫn tính cho bang
    /// nhưng người đó không được tạo thêm thưởng chờ nhận trong tuần. Giữ trần ĐV/tuần của bảng 2.12 (thiết kế: ≤ 4 lần hạ boss/tuần).
    /// </summary>
    public int MaxKillRewardsPerWeek { get; init; } = 4;
    public IReadOnlyList<string> Emblems { get; init; } = [];
    public IReadOnlyList<GuildLevelDef> Levels { get; init; } = [];
    public IReadOnlyList<GuildDonationDef> Donations { get; init; } = [];
    public IReadOnlyList<GuildQuestDef> Quests { get; init; } = [];
    public GuildRaidRewardDef RaidReward { get; init; } = new(5, 1000, 25, 5);
    /// <summary>Thứ tự = chu kỳ; sau phần tử cuối lặp lại phần tử cuối.</summary>
    public IReadOnlyList<GuildBossDef> Bosses { get; init; } = [];
    public IReadOnlyList<GuildShopOfferDef> Shop { get; init; } = [];
}

public sealed record GuildLevelDef(int Level, long XpRequired, int Capacity);
public sealed record GuildDonationDef(GuildDonationTier Tier, int Materials, int GuildXp, int Contribution);
public sealed record GuildQuestDef(string Id, GuildQuestCounter Counter, int Target, int Contribution, int GuildXp, string NameKey, string DescKey);
public sealed record GuildRaidRewardDef(int BaseContribution, int DamagePerContribution, int MaxContribution, int GuildXp);

public sealed record GuildBossDef
{
    public string Id { get; init; } = "";
    public int Tier { get; init; }
    public string NameKey { get; init; } = "";
    public string DescKey { get; init; } = "";
    public string EnemyId { get; init; } = "";
    public int Level { get; init; }
    public int BossSlot { get; init; }
    public int HpPerMember { get; init; }
    /// <summary>
    /// Trần máu của boss TRONG TRẬN mô phỏng một lượt: `máu trong trận = min(máu chung còn lại, BattleHpCap)`. Cần vì kỹ năng hồi máu theo
    /// % máu tối đa (vd. Tim Rễ hồi 4–6 %/vòng) sẽ vượt xa sát thương của đội khi máu trận bằng cả máu chung → sát thương ròng 0. Khi máu chung
    /// ≤ trần thì đúng như đặc tả (máu trận = máu chung còn lại). Cũng chặn sát thương tối đa một lượt = trần.
    /// </summary>
    public int BattleHpCap { get; init; } = 8_000;
    public int MinMemberFactor { get; init; } = 5;
    public int MaxMemberFactor { get; init; } = 30;
    public IReadOnlyList<EnemyPlacement> Escorts { get; init; } = [];
    public IReadOnlyList<SummonRef> Summons { get; init; } = [];
    public PolicyId? EnemyPolicy { get; init; }
    public AiProfile EnemyAi { get; init; } = new();
    /// <summary>ĐV/HL; `UnlockHeroes` phải rỗng.</summary>
    public Reward KillReward { get; init; } = new();
    public int KillContribution { get; init; }
}

public sealed record GuildShopOfferDef(string Id, string NameKey, int CostContribution, Reward Reward, int WeeklyLimit, int RequiredLevel);

/// <summary>Toàn bộ nội dung. `GameContent.Bundle` là dữ liệu thật; test bơm bản hỏng vào ContentValidator.</summary>
public sealed record ContentBundle
{
    public IReadOnlyList<HeroDef> Heroes { get; init; } = [];
    public IReadOnlyList<EnemyDef> Enemies { get; init; } = [];
    public IReadOnlyList<ZoneDef> Zones { get; init; } = [];
    public IReadOnlyList<StageDef> Stages { get; init; } = [];
    public IReadOnlyList<ContractDef> Contracts { get; init; } = [];
    public IReadOnlyList<ChallengeDef> Challenges { get; init; } = [];
    public IReadOnlyList<ArenaBotDef> ArenaBots { get; init; } = [];
    public BalanceConfig Balance { get; init; } = new();
    public GuildConfig Guild { get; init; } = new();
}

/// <summary>ID cố định — đúng theo src/contracts/content.ts.</summary>
public static class ContentIds
{
    public static readonly IReadOnlyList<string> Heroes =
        ["de_chan", "tia_noi", "va_mach", "canh_vit", "diem_neo", "do_song", "mu_suong", "khoan_tang"];
    public static readonly IReadOnlyList<string> StarterHeroes = ["de_chan", "tia_noi", "va_mach"];
    public static readonly IReadOnlyList<string> Zones = ["ben_day_neo", "vuon_noi", "vanh_dai"];
    public static readonly IReadOnlyList<string> Stages =
        ["z1s1", "z1s2", "z1s3", "z1s4", "z2s1", "z2s2", "z2s3", "z2s4", "z3s1", "z3s2", "z3s3", "z3s4"];
    public static readonly IReadOnlyList<string> Enemies =
    [
        "kep_neo", "tru_chan", "bo_sac", "sung_dinh", "cau_truc",
        "day_leo", "bau_bao_tu", "ong_tho", "tuong_re", "mam_non", "tim_re",
        "tu_phong", "may_ham", "linh_vanh_dai", "coc_phat_xung", "bao_vanh_dai",
        "may_phat",
    ];
}

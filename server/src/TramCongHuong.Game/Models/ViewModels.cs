using TramCongHuong.Engine;

namespace TramCongHuong.Game;

// PHẦN SERVER SUY RA CHO CLIENT — khớp `ProfileDerived`, `BattleView`… trong src/contracts/api.ts.

public sealed record LadderEntry
{
    public string Id { get; init; } = "";
    public string? NameKey { get; init; }
    public bool IsPlayer { get; init; }
    public int Rating { get; init; }
    public int Rank { get; init; }
    public int Wins { get; init; }
    public int Losses { get; init; }
}

public enum LevelUpBlock { MaxLevel, NotEnoughMaterials }

public sealed record LevelUpInfo(int? Cost, bool Ok, LevelUpBlock? Reason);

public sealed record CampaignProgress(int Cleared, int Total);
public sealed record TeamPower(int Campaign, int Arena);

public sealed record SupplyDailyCrate(int Materials, int Tokens);

/// <summary>Phần suy ra của Trạm Tiếp Tế tại một thời điểm (xem docs/DAC-TA-TRAM-TIEP-TE.md 3.6).</summary>
public sealed record SupplyDerived
{
    public bool Unlocked { get; init; }
    public string RequiredStageId { get; init; } = "";
    public int RatePerHour { get; init; }
    public int CapAmount { get; init; }
    public int CapHours { get; init; }
    public int StoredAmount { get; init; }
    public string? AccrualStartAt { get; init; }
    public string? FullAt { get; init; }
    public bool IsFull { get; init; }
    public bool DailyAvailable { get; init; }
    public string? NextDailyAt { get; init; }
    public SupplyDailyCrate DailyCrate { get; init; } = new(0, 0);
}

public sealed record ProfileDerived
{
    public IReadOnlyList<string> UnlockedZoneIds { get; init; } = [];
    public IReadOnlyList<string> UnlockedStageIds { get; init; } = [];
    public string? NextStageId { get; init; }
    public bool CampaignComplete { get; init; }
    public CampaignProgress CampaignProgress { get; init; } = new(0, 0);
    public IReadOnlyList<string> AvailableContractIds { get; init; } = [];
    public IReadOnlyList<string> UnlockedChallengeIds { get; init; } = [];
    public bool ArenaUnlocked { get; init; }
    public IReadOnlyList<LadderEntry> Ladder { get; init; } = [];
    public IReadOnlyDictionary<string, LevelUpInfo> LevelUp { get; init; } = new Dictionary<string, LevelUpInfo>();
    public TeamPower TeamPower { get; init; } = new(0, 0);
    public SupplyDerived Supply { get; init; } = new();
}

public sealed record UnitView
{
    public string Uid { get; init; } = "";
    public string DefId { get; init; } = "";
    public string NameKey { get; init; } = "";
    public Side Side { get; init; }
    public int Slot { get; init; }
    public UnitRole Role { get; init; }
    public int Level { get; init; }
    public bool IsBoss { get; init; }
    public bool Inert { get; init; }
    public bool Summoned { get; init; }
    public IReadOnlyList<string> Tags { get; init; } = [];
    public bool Alive { get; init; }
    public int MaxHp { get; init; }
    public int Hp { get; init; }
    public int Shield { get; init; }
    /// <summary>Chỉ số HIỆU DỤNG.</summary>
    public int Atk { get; init; }
    public int Def { get; init; }
    public int Spd { get; init; }
    public IReadOnlyList<StatusInstance> Statuses { get; init; } = [];
    public bool Covered { get; init; }
    public IReadOnlyList<string> SkillIds { get; init; } = [];
    /// <summary>skillId → số vòng còn phải chờ (0 = sẵn sàng).</summary>
    public IReadOnlyDictionary<string, int> Cooldowns { get; init; } = new Dictionary<string, int>();
    public Intent? Intent { get; init; }
}

public sealed record TargetOptionView
{
    public int? Anchor { get; init; }
    public Side Side { get; init; }
    public IReadOnlyList<int> Slots { get; init; } = [];
    public IReadOnlyList<string> Uids { get; init; } = [];
    public ActionPreview Preview { get; init; } = new();
}

public sealed record SkillOptionView
{
    public string SkillId { get; init; } = "";
    public bool Usable { get; init; }
    public LockReason? LockReason { get; init; }
    public int CooldownRemaining { get; init; }
    public int EnergyShort { get; init; }
    public IReadOnlyList<TargetOptionView> Targets { get; init; } = [];
}

public sealed record BattleView
{
    public int Round { get; init; }
    public int MaxRounds { get; init; }
    public int Wave { get; init; }
    public int TotalWaves { get; init; }
    public IReadOnlyList<UnitView> Units { get; init; } = [];
    public IReadOnlyList<string> Order { get; init; } = [];
    public int OrderIndex { get; init; }
    public string? ActiveUid { get; init; }
    public IReadOnlyList<UpcomingTurn> Upcoming { get; init; } = [];
    public SideMap<int> Energy { get; init; } = new(0, 0);
    public int EnergyCap { get; init; }
    public SideMap<PolicyId?> Policies { get; init; } = new(null, null);
    public SideMap<bool> FortifyUsed { get; init; } = new(false, false);
    public ObjectiveDef Objective { get; init; } = new();
    public BattlePhase Phase { get; init; }
    public BattleResult? Result { get; init; }
    public IReadOnlyList<SkillOptionView> Options { get; init; } = [];
}

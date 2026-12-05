namespace TramCongHuong.Engine;

// TRẠNG THÁI TRẬN (lớp khả biến, chỉ BattleResolver sửa trên bản sao). JSON khớp src/contracts/battle.ts.

/// <summary>`Record&lt;Side, T&gt;` → JSON `{ "ally": …, "enemy": … }`.</summary>
public sealed class SideMap<T>
{
    public T Ally { get; set; } = default!;
    public T Enemy { get; set; } = default!;
    public SideMap() { }
    public SideMap(T ally, T enemy) { Ally = ally; Enemy = enemy; }
    public T this[Side side]
    {
        get => side == Side.Ally ? Ally : Enemy;
        set { if (side == Side.Ally) Ally = value; else Enemy = value; }
    }
}

public sealed class StatusInstance
{
    public StatusId Id { get; set; }
    public int Remaining { get; set; }
    public int Value { get; set; }
    public string? SourceUid { get; set; }
    public StatusInstance Clone() => new() { Id = Id, Remaining = Remaining, Value = Value, SourceUid = SourceUid };
}

public sealed class BattleUnit
{
    public string Uid { get; set; } = "";
    public string DefId { get; set; } = "";
    public string NameKey { get; set; } = "";
    public Side Side { get; set; }
    public int Slot { get; set; }
    public UnitRole Role { get; set; }
    public int Level { get; set; }
    public IReadOnlyList<string> Tags { get; set; } = [];
    public bool IsBoss { get; set; }
    public bool Inert { get; set; }
    public bool Summoned { get; set; }
    public int MaxHp { get; set; }
    public int Hp { get; set; }
    public int Shield { get; set; }
    public int Atk { get; set; }
    public int Def { get; set; }
    public int Spd { get; set; }
    public bool Alive { get; set; }
    public List<StatusInstance> Statuses { get; set; } = [];
    public Dictionary<string, int> Cooldowns { get; set; } = [];
    public IReadOnlyList<SkillDef> Skills { get; set; } = [];
    public ScriptDef? Script { get; set; }
    public int ScriptIndex { get; set; }
    public Intent? Intent { get; set; }

    public BattleUnit Clone() => new()
    {
        Uid = Uid, DefId = DefId, NameKey = NameKey, Side = Side, Slot = Slot, Role = Role, Level = Level, Tags = Tags,
        IsBoss = IsBoss, Inert = Inert, Summoned = Summoned, MaxHp = MaxHp, Hp = Hp, Shield = Shield, Atk = Atk, Def = Def,
        Spd = Spd, Alive = Alive, Statuses = Statuses.ConvertAll(s => s.Clone()), Cooldowns = new Dictionary<string, int>(Cooldowns),
        Skills = Skills, Script = Script, ScriptIndex = ScriptIndex, Intent = Intent,
    };
}

public sealed class SideState
{
    public int Energy { get; set; }
    public PolicyId? Policy { get; set; }
    public bool FortifyUsed { get; set; }
    public AiProfile Ai { get; set; } = new();
    public SideState Clone() => new() { Energy = Energy, Policy = Policy, FortifyUsed = FortifyUsed, Ai = Ai };
}

public sealed class UnitBattleStats
{
    public string DefId { get; set; } = "";
    public Side Side { get; set; }
    public int DamageDealt { get; set; }
    public int DamageTaken { get; set; }
    public int HealingDone { get; set; }
    public int ShieldGiven { get; set; }
    public int Kills { get; set; }
    public int SkillsUsed { get; set; }
    public bool KnockedOut { get; set; }
    public UnitBattleStats Clone() => (UnitBattleStats)MemberwiseClone();
}

public sealed class SideBattleStats
{
    public int DamageDealt { get; set; }
    public int DamageTaken { get; set; }
    public int HealingDone { get; set; }
    public int ShieldGiven { get; set; }
    public int ShieldAbsorbed { get; set; }
    public int EnergyGained { get; set; }
    public int EnergySpent { get; set; }
    public int EnergyWasted { get; set; }
    public int SkillsUsed { get; set; }
    public int BasicsUsed { get; set; }
    public int UnitsLost { get; set; }
    public int Fizzles { get; set; }
    public Dictionary<StatusId, int> StatusesApplied { get; set; } = [];
    public SideBattleStats Clone()
    {
        var c = (SideBattleStats)MemberwiseClone();
        c.StatusesApplied = new Dictionary<StatusId, int>(StatusesApplied);
        return c;
    }
}

public sealed class BattleStats
{
    public SideMap<SideBattleStats> Sides { get; set; } = new(new SideBattleStats(), new SideBattleStats());
    public Dictionary<string, UnitBattleStats> Units { get; set; } = [];
    public BattleStats Clone()
    {
        var c = new BattleStats { Sides = new SideMap<SideBattleStats>(Sides.Ally.Clone(), Sides.Enemy.Clone()) };
        foreach (var kv in Units) c.Units[kv.Key] = kv.Value.Clone();
        return c;
    }
}

public sealed record BattleResult
{
    public BattleOutcome Outcome { get; init; }
    public BattleEndReason Reason { get; init; }
    public int Rounds { get; init; }
    public double AllyScore { get; init; }
    public double EnemyScore { get; init; }
}

public sealed class BattleState
{
    public BattleRules Rules { get; set; } = new();
    public ObjectiveDef Objective { get; set; } = new();
    public uint RngState { get; set; }
    public int Round { get; set; }
    public int Wave { get; set; }
    public int TotalWaves { get; set; }
    public List<IReadOnlyList<UnitPlacement>> PendingWaves { get; set; } = [];
    public List<BattleUnit> Units { get; set; } = [];
    public List<string> Order { get; set; } = [];
    public int OrderIndex { get; set; }
    public string? ActiveUid { get; set; }
    public SideMap<SideState> Sides { get; set; } = new(new SideState(), new SideState());
    public BattlePhase Phase { get; set; }
    public BattleResult? Result { get; set; }
    public IReadOnlyDictionary<string, UnitTemplate> SummonTemplates { get; set; } = new Dictionary<string, UnitTemplate>();
    public int NextUidSeq { get; set; }
    public SideMap<int> InitialDeployed { get; set; } = new(0, 0);
    public BattleStats Stats { get; set; } = new();

    /// <summary>Sao chép sâu mọi phần khả biến; phần bất biến (luật, định nghĩa kỹ năng, đợt chờ) dùng chung.</summary>
    public BattleState Clone() => new()
    {
        Rules = Rules, Objective = Objective, RngState = RngState, Round = Round, Wave = Wave, TotalWaves = TotalWaves,
        PendingWaves = [.. PendingWaves], Units = Units.ConvertAll(u => u.Clone()), Order = [.. Order], OrderIndex = OrderIndex,
        ActiveUid = ActiveUid, Sides = new SideMap<SideState>(Sides.Ally.Clone(), Sides.Enemy.Clone()), Phase = Phase,
        Result = Result, SummonTemplates = SummonTemplates, NextUidSeq = NextUidSeq,
        InitialDeployed = new SideMap<int>(InitialDeployed.Ally, InitialDeployed.Enemy), Stats = Stats.Clone(),
    };
}

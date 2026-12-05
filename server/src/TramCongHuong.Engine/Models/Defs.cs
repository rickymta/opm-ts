using System.Text.Json.Serialization;

namespace TramCongHuong.Engine;

// ĐỊNH NGHĨA BẤT BIẾN (record, chỉ `init`): dùng chung giữa các bản sao BattleState mà không cần sao chép.
// Hình dạng JSON khớp src/contracts/battle.ts.

public sealed record Stats
{
    public int Hp { get; init; }
    public int Atk { get; init; }
    public int Def { get; init; }
    public int Spd { get; init; }
    public Stats() { }
    public Stats(int hp, int atk, int def, int spd) { Hp = hp; Atk = atk; Def = def; Spd = spd; }
}

public sealed record TargetingDef
{
    public TargetSide Side { get; init; }
    public TargetShape Shape { get; init; }
    public bool Pierce { get; init; }
    public TargetingDef() { }
    public TargetingDef(TargetSide side, TargetShape shape, bool pierce = false) { Side = side; Shape = shape; Pierce = pierce; }
}

public sealed record BonusVsStatus
{
    public StatusId? Status { get; init; }
    public double Pct { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(DamageEffect), "damage")]
[JsonDerivedType(typeof(HealEffect), "heal")]
[JsonDerivedType(typeof(ShieldEffect), "shield")]
[JsonDerivedType(typeof(StatusEffect), "status")]
[JsonDerivedType(typeof(CleanseEffect), "cleanse")]
[JsonDerivedType(typeof(EnergyEffect), "energy")]
[JsonDerivedType(typeof(SummonEffect), "summon")]
public abstract record EffectDef;

public sealed record DamageEffect : EffectDef
{
    public double Power { get; init; }
    public EffectSelector? To { get; init; }
    public BonusVsStatus? BonusVsStatus { get; init; }
}

public sealed record HealEffect : EffectDef
{
    public double? AtkScale { get; init; }
    public double? PctMaxHp { get; init; }
    public EffectSelector? To { get; init; }
}

public sealed record ShieldEffect : EffectDef
{
    public double? AtkScale { get; init; }
    public double? PctMaxHp { get; init; }
    public EffectSelector? To { get; init; }
}

public sealed record StatusEffect : EffectDef
{
    public StatusId Status { get; init; }
    public int Duration { get; init; }
    public int? Value { get; init; }
    public double? ValueAtkScale { get; init; }
    public double? Chance { get; init; }
    public EffectSelector? To { get; init; }
}

public sealed record CleanseEffect : EffectDef
{
    public int? Count { get; init; }
    public EffectSelector? To { get; init; }
}

public sealed record EnergyEffect : EffectDef
{
    public int Amount { get; init; }
    public EnergySide Side { get; init; }
}

public sealed record SummonEffect : EffectDef
{
    public string TemplateId { get; init; } = "";
    public int Count { get; init; } = 1;
}

public sealed record PassiveCondition
{
    public bool? SelfInFront { get; init; }
    public bool? SelfInBack { get; init; }
    public double? SelfHpBelowPct { get; init; }
    public StatusId? OtherHasStatus { get; init; }
    public double? OtherHpBelowPct { get; init; }
    public double? OtherHpAbovePct { get; init; }
    public bool? OtherInBack { get; init; }
    public bool? OtherShielded { get; init; }
    public string? AllyWithTagAlive { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(TriggerPassive), "trigger")]
[JsonDerivedType(typeof(ModifierPassive), "modifier")]
public abstract record PassiveDef;

public sealed record TriggerPassive : PassiveDef
{
    public PassiveTrigger On { get; init; }
    public PassiveCondition? Condition { get; init; }
    public IReadOnlyList<EffectDef> Effects { get; init; } = [];
}

public sealed record ModifierPassive : PassiveDef
{
    public ModifierStat Stat { get; init; }
    public double Value { get; init; }
    public PassiveCondition? Condition { get; init; }
}

public sealed record ChannelDef
{
    public string LinkTag { get; init; } = "";
    public IReadOnlyList<EffectDef> OnFizzle { get; init; } = [];
}

public sealed record SkillDef
{
    public string Id { get; init; } = "";
    public SkillKind Kind { get; init; }
    public string NameKey { get; init; } = "";
    public string DescKey { get; init; } = "";
    public int Cost { get; init; }
    public int EnergyGain { get; init; }
    public int Cooldown { get; init; }
    public TargetingDef? Targeting { get; init; }
    public IReadOnlyList<EffectDef> Effects { get; init; } = [];
    public IReadOnlyList<PassiveDef>? Passives { get; init; }
    public ChannelDef? Channel { get; init; }
    public SkillVfx? Vfx { get; init; }
}

public sealed record ScriptStep
{
    public string SkillId { get; init; } = "";
    public string? FallbackSkillId { get; init; }
    public ScriptStep() { }
    public ScriptStep(string skillId, string? fallbackSkillId = null) { SkillId = skillId; FallbackSkillId = fallbackSkillId; }
}

public sealed record ScriptDef
{
    public IReadOnlyList<ScriptStep> Pattern { get; init; } = [];
}

public sealed record Intent
{
    public string SkillId { get; init; } = "";
    public Side TargetSide { get; init; }
    public int? TargetSlot { get; init; }
    public IReadOnlyList<int> AffectedSlots { get; init; } = [];
    public string? LinkUid { get; init; }
}

public sealed record AiProfile
{
    public AiStyle Style { get; init; } = AiStyle.Balanced;
    public string? FocusTag { get; init; }
    public AiProfile() { }
    public AiProfile(AiStyle style, string? focusTag = null) { Style = style; FocusTag = focusTag; }
}

public record UnitTemplate
{
    public string DefId { get; init; } = "";
    public string NameKey { get; init; } = "";
    public UnitRole Role { get; init; }
    public int Level { get; init; } = 1;
    public Stats Stats { get; init; } = new();
    public IReadOnlyList<SkillDef> Skills { get; init; } = [];
    public IReadOnlyList<string> Tags { get; init; } = [];
    public ScriptDef? Script { get; init; }
    public bool? IsBoss { get; init; }
    public bool? Inert { get; init; }
}

public sealed record UnitPlacement : UnitTemplate
{
    public int Slot { get; init; }

    public static UnitPlacement From(UnitTemplate t, int slot) => new()
    {
        DefId = t.DefId, NameKey = t.NameKey, Role = t.Role, Level = t.Level, Stats = t.Stats, Skills = t.Skills,
        Tags = t.Tags, Script = t.Script, IsBoss = t.IsBoss, Inert = t.Inert, Slot = slot,
    };
}

public sealed record ObjectiveDef
{
    public int? SurviveRounds { get; init; }
    public string? ProtectTag { get; init; }
}

public sealed record BattleRules
{
    public int MaxRounds { get; init; } = 15;
    public int StartEnergy { get; init; } = 2;
    public int EnergyCap { get; init; } = 8;
    public int ReserveAmount { get; init; } = 1;
    public int FortifyThreshold { get; init; } = 5;
    public int FortifyShieldPct { get; init; } = 20;
    public int ShieldCapPct { get; init; } = 60;
    public int MaxAllyUnits { get; init; } = 6;
    public IReadOnlyDictionary<StatusId, int> StatusDefaults { get; init; } = DefaultStatusValues;

    public static readonly IReadOnlyDictionary<StatusId, int> DefaultStatusValues = new Dictionary<StatusId, int>
    {
        [StatusId.Mark] = 25, [StatusId.Slow] = 30, [StatusId.Taunt] = 0, [StatusId.Stun] = 0, [StatusId.Corrode] = 10,
        [StatusId.Regen] = 10, [StatusId.AtkUp] = 20, [StatusId.DefUp] = 30, [StatusId.DefDown] = 25,
    };

    /// <summary>Trộn một bản ghi đè một phần lên luật này (trường null = giữ nguyên; statusDefaults trộn theo khoá).</summary>
    public BattleRules Merge(BattleRulesPatch? p)
    {
        if (p is null) return this;
        var status = new Dictionary<StatusId, int>(DefaultStatusValues);
        foreach (var kv in StatusDefaults) status[kv.Key] = kv.Value;
        if (p.StatusDefaults is not null) foreach (var kv in p.StatusDefaults) status[kv.Key] = kv.Value;
        return new BattleRules
        {
            MaxRounds = p.MaxRounds ?? MaxRounds,
            StartEnergy = p.StartEnergy ?? StartEnergy,
            EnergyCap = p.EnergyCap ?? EnergyCap,
            ReserveAmount = p.ReserveAmount ?? ReserveAmount,
            FortifyThreshold = p.FortifyThreshold ?? FortifyThreshold,
            FortifyShieldPct = p.FortifyShieldPct ?? FortifyShieldPct,
            ShieldCapPct = p.ShieldCapPct ?? ShieldCapPct,
            MaxAllyUnits = p.MaxAllyUnits ?? MaxAllyUnits,
            StatusDefaults = status,
        };
    }
}

/// <summary>`Partial&lt;BattleRules&gt;`: trường null = không ghi đè.</summary>
public sealed record BattleRulesPatch
{
    public int? MaxRounds { get; init; }
    public int? StartEnergy { get; init; }
    public int? EnergyCap { get; init; }
    public int? ReserveAmount { get; init; }
    public int? FortifyThreshold { get; init; }
    public int? FortifyShieldPct { get; init; }
    public int? ShieldCapPct { get; init; }
    public int? MaxAllyUnits { get; init; }
    public IReadOnlyDictionary<StatusId, int>? StatusDefaults { get; init; }
}

public sealed record TeamSetup
{
    public IReadOnlyList<UnitPlacement> Units { get; init; } = [];
    public PolicyId? Policy { get; init; }
    public AiProfile Ai { get; init; } = new();
}

public sealed record EnemySetup
{
    public IReadOnlyList<IReadOnlyList<UnitPlacement>> Waves { get; init; } = [];
    public PolicyId? Policy { get; init; }
    public AiProfile Ai { get; init; } = new();
}

public sealed record BattleSetup
{
    public uint Seed { get; init; }
    public TeamSetup Ally { get; init; } = new();
    public EnemySetup Enemy { get; init; } = new();
    public IReadOnlyDictionary<string, UnitTemplate>? SummonTemplates { get; init; }
    public BattleRulesPatch? Rules { get; init; }
    public ObjectiveDef? Objective { get; init; }
}

public sealed record SetupError(SetupErrorCode Code, string Detail);

public sealed class EngineSetupException(IReadOnlyList<SetupError> errors)
    : Exception("Thiết lập trận không hợp lệ: " + string.Join("; ", errors.Select(e => $"{e.Code}: {e.Detail}")))
{
    public IReadOnlyList<SetupError> Errors { get; } = errors;
}

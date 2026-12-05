using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>Hàm dựng nhỏ để khai báo kỹ năng/effect gọn. Chỉ dùng nội bộ trong thư viện nội dung.</summary>
internal static class D
{
    // ── Nhắm đích ──
    public static readonly TargetingDef EnemySingle = new(TargetSide.Enemy, TargetShape.Single);
    public static readonly TargetingDef EnemySinglePierce = new(TargetSide.Enemy, TargetShape.Single, true);
    public static readonly TargetingDef EnemyColumn = new(TargetSide.Enemy, TargetShape.Column);
    public static readonly TargetingDef EnemyRow = new(TargetSide.Enemy, TargetShape.Row);
    public static readonly TargetingDef EnemyAll = new(TargetSide.Enemy, TargetShape.All);
    public static readonly TargetingDef AllySingle = new(TargetSide.Ally, TargetShape.Single);
    public static readonly TargetingDef SelfSelf = new(TargetSide.Self, TargetShape.Self);

    // ── Effect ──
    public static DamageEffect Dmg(double power, EffectSelector? to = null, StatusId? bonusStatus = null, double bonusPct = 0) => new()
    {
        Power = power,
        To = to,
        BonusVsStatus = bonusStatus is null ? null : new BonusVsStatus { Status = bonusStatus, Pct = bonusPct },
    };

    public static HealEffect Heal(double? atkScale = null, double? pctMaxHp = null, EffectSelector? to = null) =>
        new() { AtkScale = atkScale, PctMaxHp = pctMaxHp, To = to };

    public static ShieldEffect Shield(double? atkScale = null, double? pctMaxHp = null, EffectSelector? to = null) =>
        new() { AtkScale = atkScale, PctMaxHp = pctMaxHp, To = to };

    public static StatusEffect Status(StatusId id, int duration, int? value = null, double? valueAtkScale = null,
        double? chance = null, EffectSelector? to = null) =>
        new() { Status = id, Duration = duration, Value = value, ValueAtkScale = valueAtkScale, Chance = chance, To = to };

    public static CleanseEffect Cleanse(EffectSelector? to = null, int? count = null) => new() { To = to, Count = count };
    public static EnergyEffect Energy(int amount, EnergySide side = EnergySide.Own) => new() { Amount = amount, Side = side };
    public static SummonEffect Summon(string templateId, int count) => new() { TemplateId = templateId, Count = count };

    // ── Nội tại ──
    public static ModifierPassive Mod(ModifierStat stat, double value, PassiveCondition? cond = null) =>
        new() { Stat = stat, Value = value, Condition = cond };

    public static TriggerPassive Trig(PassiveTrigger on, PassiveCondition? cond, params EffectDef[] effects) =>
        new() { On = on, Condition = cond, Effects = effects };

    // ── Kỹ năng ──
    static string Name(string id) => $"skill.{id}.name";
    static string Desc(string id) => $"skill.{id}.desc";

    /// <summary>Đòn thường: cost 0, +1 điện, đánh một mục tiêu địch.</summary>
    public static SkillDef Basic(string id, double power, bool pierce = false, SkillVfx vfx = SkillVfx.Strike, params EffectDef[] extra) => new()
    {
        Id = id, Kind = SkillKind.Basic, NameKey = Name(id), DescKey = Desc(id), Cost = 0, EnergyGain = 1, Cooldown = 0,
        Targeting = pierce ? EnemySinglePierce : EnemySingle,
        Effects = [Dmg(power), .. extra],
        Vfx = vfx,
    };

    public static SkillDef Active(string id, int cost, int cooldown, TargetingDef targeting, SkillVfx vfx, params EffectDef[] effects) => new()
    {
        Id = id, Kind = SkillKind.Active, NameKey = Name(id), DescKey = Desc(id), Cost = cost, EnergyGain = 0, Cooldown = cooldown,
        Targeting = targeting, Effects = effects, Vfx = vfx,
    };

    public static SkillDef Passive(string id, params PassiveDef[] passives) => new()
    {
        Id = id, Kind = SkillKind.Passive, NameKey = Name(id), DescKey = Desc(id), Cost = 0, EnergyGain = 0, Cooldown = 0,
        Targeting = null, Effects = [], Passives = passives,
    };

    public static SkillDef Scripted(string id, TargetingDef targeting, SkillVfx vfx, ChannelDef? channel, params EffectDef[] effects) => new()
    {
        Id = id, Kind = SkillKind.Scripted, NameKey = Name(id), DescKey = Desc(id), Cost = 0, EnergyGain = 0, Cooldown = 0,
        Targeting = targeting, Effects = effects, Channel = channel, Vfx = vfx,
    };

    public static ScriptDef Script(params ScriptStep[] steps) => new() { Pattern = steps };
}

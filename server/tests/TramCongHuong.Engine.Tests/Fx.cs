using TramCongHuong.Engine;

namespace TramCongHuong.Engine.Tests;

/// <summary>Fixture tự dựng cho bộ kiểm thử engine (không dùng dự án Content).</summary>
internal static class Fx
{
    // ── Nhắm đích ────────────────────────────────────────────────────────────────
    public static readonly TargetingDef Foe = new(TargetSide.Enemy, TargetShape.Single);
    public static readonly TargetingDef FoePierce = new(TargetSide.Enemy, TargetShape.Single, true);
    public static readonly TargetingDef FoeColumn = new(TargetSide.Enemy, TargetShape.Column);
    public static readonly TargetingDef FoeRow = new(TargetSide.Enemy, TargetShape.Row);
    public static readonly TargetingDef FoeRowPierce = new(TargetSide.Enemy, TargetShape.Row, true);
    public static readonly TargetingDef FoeAll = new(TargetSide.Enemy, TargetShape.All);
    public static readonly TargetingDef Friend = new(TargetSide.Ally, TargetShape.Single);
    public static readonly TargetingDef Me = new(TargetSide.Self, TargetShape.Self);

    // ── Hiệu ứng ─────────────────────────────────────────────────────────────────
    public static DamageEffect Dmg(double power, EffectSelector? to = null) => new() { Power = power, To = to };
    public static HealEffect Heal(double? atkScale = null, double? pct = null, EffectSelector? to = null) => new() { AtkScale = atkScale, PctMaxHp = pct, To = to };
    public static ShieldEffect Shield(double? atkScale = null, double? pct = null, EffectSelector? to = null) => new() { AtkScale = atkScale, PctMaxHp = pct, To = to };
    public static StatusEffect St(StatusId id, int duration, int? value = null, double? chance = null, EffectSelector? to = null, double? scale = null)
        => new() { Status = id, Duration = duration, Value = value, Chance = chance, To = to, ValueAtkScale = scale };
    public static CleanseEffect Cleanse(int? count = null, EffectSelector? to = null) => new() { Count = count, To = to };
    public static EnergyEffect Energy(int amount, EnergySide side = EnergySide.Own) => new() { Amount = amount, Side = side };
    public static SummonEffect Summon(string template, int count = 1) => new() { TemplateId = template, Count = count };

    // ── Kỹ năng ──────────────────────────────────────────────────────────────────
    public static SkillDef Basic(string id = "basic", double power = 1.0, params EffectDef[] extra) => new()
    {
        Id = id, Kind = SkillKind.Basic, NameKey = id, DescKey = id, Cost = 0, EnergyGain = 1, Targeting = Foe,
        Effects = [new DamageEffect { Power = power }, .. extra],
    };

    public static SkillDef BasicWith(params EffectDef[] effects) => new()
    {
        Id = "basic", Kind = SkillKind.Basic, NameKey = "basic", DescKey = "basic", Cost = 0, EnergyGain = 1, Targeting = Foe, Effects = effects,
    };

    public static SkillDef Active(string id, int cost, TargetingDef targeting, int cooldown = 0, params EffectDef[] effects) => new()
    {
        Id = id, Kind = SkillKind.Active, NameKey = id, DescKey = id, Cost = cost, EnergyGain = 0, Cooldown = cooldown, Targeting = targeting, Effects = effects,
    };

    public static SkillDef Scripted(string id, TargetingDef targeting, int cooldown = 0, params EffectDef[] effects) => new()
    {
        Id = id, Kind = SkillKind.Scripted, NameKey = id, DescKey = id, Cost = 0, EnergyGain = 0, Cooldown = cooldown, Targeting = targeting, Effects = effects,
    };

    public static SkillDef Passive(string id, params PassiveDef[] passives) => new()
    {
        Id = id, Kind = SkillKind.Passive, NameKey = id, DescKey = id, Targeting = null, Passives = passives,
    };

    public static ModifierPassive Mod(ModifierStat stat, double value, PassiveCondition? cond = null) => new() { Stat = stat, Value = value, Condition = cond };
    public static TriggerPassive Trig(PassiveTrigger on, PassiveCondition? cond = null, params EffectDef[] effects) => new() { On = on, Condition = cond, Effects = effects };

    // ── Đơn vị ───────────────────────────────────────────────────────────────────
    public static UnitPlacement Unit(string id, int slot, int hp, int atk, int def, int spd, params SkillDef[] skills) => new()
    {
        DefId = id, NameKey = $"unit.{id}", Role = UnitRole.Striker, Level = 1, Stats = new Stats(hp, atk, def, spd), Slot = slot, Skills = skills,
    };

    /// <summary>Đơn vị có đòn thường chuẩn (id "basic", power 1) cộng kỹ năng thêm.</summary>
    public static UnitPlacement Hero(string id, int slot, int hp = 1000, int atk = 100, int def = 0, int spd = 100, params SkillDef[] extra)
        => Unit(id, slot, hp, atk, def, spd, [Basic(), .. extra]);

    /// <summary>Thiết bị / bù nhìn: inert, không có kỹ năng.</summary>
    public static UnitPlacement Dummy(string id, int slot, int hp = 1000, int def = 0, int spd = 1, params string[] tags) => new()
    {
        DefId = id, NameKey = $"unit.{id}", Role = UnitRole.Device, Level = 1, Stats = new Stats(hp, 0, def, spd), Slot = slot,
        Skills = [], Tags = tags, Inert = true,
    };

    // ── Setup ────────────────────────────────────────────────────────────────────
    public static BattleSetup Setup(UnitPlacement[] allies, UnitPlacement[] wave, uint seed = 1) => SetupW(allies, [wave], seed);

    public static BattleSetup SetupW(UnitPlacement[] allies, UnitPlacement[][] waves, uint seed = 1) => new()
    {
        Seed = seed,
        Ally = new TeamSetup { Units = allies },
        Enemy = new EnemySetup { Waves = waves.Select(w => (IReadOnlyList<UnitPlacement>)w).ToList() },
    };

    /// <summary>Ally a0 (kỹ năng thêm) đấu một bù nhìn inert e1 ở slot 0 (HP rất lớn).</summary>
    public static BattleSetup Solo(params SkillDef[] extra) => Setup([Hero("hero", 0, 1000, 100, 0, 100, extra)], [Dummy("dummy", 0, 100000)]);

    public static BattleSetup WithRules(this BattleSetup s, BattleRulesPatch p) => s with { Rules = p };
    public static BattleSetup WithObjective(this BattleSetup s, ObjectiveDef o) => s with { Objective = o };
    public static BattleSetup AllyPolicy(this BattleSetup s, PolicyId p) => s with { Ally = s.Ally with { Policy = p } };
    public static BattleSetup EnemyPolicy(this BattleSetup s, PolicyId p) => s with { Enemy = s.Enemy with { Policy = p } };

    public static StatusInstance Stat(StatusId id, int remaining = 2, int value = 0, string? source = null)
        => new() { Id = id, Remaining = remaining, Value = value, SourceUid = source };

    public static string Json<T>(T v) => EngineJson.Serialize(v);

    public static int IndexOf<T>(this IReadOnlyList<BattleEvent> events, Func<T, bool>? pred = null) where T : BattleEvent
    {
        for (int i = 0; i < events.Count; i++)
            if (events[i] is T t && (pred is null || pred(t))) return i;
        return -1;
    }
}

/// <summary>Bọc một trận đang chạy: giữ state hiện tại + nhật ký sự kiện.</summary>
internal sealed class Sim
{
    public BattleState S;
    public readonly List<BattleEvent> Log = [];
    public readonly IReadOnlyList<BattleEvent> Start;

    public Sim(BattleSetup setup)
    {
        var st = BattleEngine.CreateBattle(setup);
        S = st.State;
        Start = st.Events;
        Log.AddRange(st.Events);
    }

    public BattleUnit U(string uid) => BattleEngine.GetUnit(S, uid) ?? throw new InvalidOperationException($"không có đơn vị {uid}");
    public BattleUnit Def(string defId) => S.Units.First(u => u.DefId == defId);
    public BattleUnit At(Side side, int slot) => S.Units.First(u => u.Side == side && u.Slot == slot && u.Alive);
    public BattleUnit Active => BattleEngine.GetActiveUnit(S) ?? throw new InvalidOperationException("không có đơn vị đang tới lượt");

    public IReadOnlyList<BattleEvent> Apply(BattleAction a)
    {
        var r = BattleEngine.ApplyAction(S, a);
        Assert.True(r.Ok, $"ApplyAction({a}) bị từ chối: {r.Error}");
        S = r.State;
        Log.AddRange(r.Events);
        return r.Events;
    }

    public IReadOnlyList<BattleEvent> Do(string skillId, int? slot = null) => Apply(new BattleAction(S.ActiveUid!, skillId, slot));
    public IReadOnlyList<BattleEvent> Auto() => Apply(BattleEngine.ChooseAction(S));

    public SkillOption Option(string uid, string skillId) => BattleEngine.GetSkillOptions(S, uid).Single(o => o.Skill.Id == skillId);
    /// <summary>Neo hợp lệ của một kỹ năng (null → -1).</summary>
    public int[] Anchors(string uid, string skillId) => Option(uid, skillId).Targets.Select(t => t.Anchor ?? -1).ToArray();

    public void Kill(Side side, int slot)
    {
        var u = At(side, slot);
        u.Hp = 0;
        u.Alive = false;
    }
}

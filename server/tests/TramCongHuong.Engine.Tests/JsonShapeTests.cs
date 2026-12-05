using System.Text.Json;
using System.Text.Json.Nodes;
using TramCongHuong.Engine;

namespace TramCongHuong.Engine.Tests;

/// <summary>Hình dạng JSON phải khớp src/contracts/battle.ts: camelCase, enum chuỗi camelCase, union theo "type".</summary>
public class JsonShapeTests
{
    private static JsonNode Node<T>(T value) => JsonNode.Parse(EngineJson.Serialize(value))!;

    [Fact]
    public void EffectDef_is_discriminated_by_type_and_writes_nulls()
    {
        IReadOnlyList<EffectDef> effects =
        [
            new DamageEffect { Power = 1.5, BonusVsStatus = new BonusVsStatus { Status = StatusId.Mark, Pct = 30 } },
            new HealEffect { AtkScale = 2, PctMaxHp = 10, To = EffectSelector.LowestHpAlly },
            new ShieldEffect { PctMaxHp = 22, To = EffectSelector.Self },
            new StatusEffect { Status = StatusId.DefDown, Duration = 2, Chance = 0.5 },
            new CleanseEffect(),
            new EnergyEffect { Amount = -1, Side = EnergySide.Opponent },
            new SummonEffect { TemplateId = "mam_non", Count = 2 },
        ];
        var arr = Node(effects).AsArray();
        Assert.Equal(["damage", "heal", "shield", "status", "cleanse", "energy", "summon"], arr.Select(n => n!["type"]!.GetValue<string>()));
        Assert.Equal(1.5, arr[0]!["power"]!.GetValue<double>());
        Assert.True(arr[0]!.AsObject().ContainsKey("to"));
        Assert.Null(arr[0]!["to"]);
        Assert.Equal("mark", arr[0]!["bonusVsStatus"]!["status"]!.GetValue<string>());
        Assert.Equal("lowestHpAlly", arr[1]!["to"]!.GetValue<string>());
        Assert.Equal("defDown", arr[3]!["status"]!.GetValue<string>());
        Assert.Equal("opponent", arr[5]!["side"]!.GetValue<string>());
        Assert.Equal("mam_non", arr[6]!["templateId"]!.GetValue<string>());

        var back = EngineJson.Deserialize<IReadOnlyList<EffectDef>>(arr.ToJsonString())!;
        Assert.IsType<DamageEffect>(back[0]);
        Assert.IsType<SummonEffect>(back[6]);
        Assert.Equal(StatusId.DefDown, ((StatusEffect)back[3]).Status);
    }

    [Fact]
    public void PassiveDef_is_discriminated_by_type()
    {
        IReadOnlyList<PassiveDef> passives =
        [
            new TriggerPassive { On = PassiveTrigger.OnKill, Effects = [new EnergyEffect { Amount = 1, Side = EnergySide.Own }] },
            new ModifierPassive { Stat = ModifierStat.DamageTakenPct, Value = -15, Condition = new PassiveCondition { SelfInFront = true } },
        ];
        var arr = Node(passives).AsArray();
        Assert.Equal("trigger", arr[0]!["type"]!.GetValue<string>());
        Assert.Equal("onKill", arr[0]!["on"]!.GetValue<string>());
        Assert.Equal("energy", arr[0]!["effects"]![0]!["type"]!.GetValue<string>());
        Assert.Equal("modifier", arr[1]!["type"]!.GetValue<string>());
        Assert.Equal("damageTakenPct", arr[1]!["stat"]!.GetValue<string>());
        Assert.True(arr[1]!["condition"]!["selfInFront"]!.GetValue<bool>());
        var back = EngineJson.Deserialize<IReadOnlyList<PassiveDef>>(arr.ToJsonString())!;
        Assert.IsType<TriggerPassive>(back[0]);
        Assert.IsType<ModifierPassive>(back[1]);
    }

    [Fact]
    public void Type_discriminator_may_come_out_of_order()
    {
        var e = EngineJson.Deserialize<EffectDef>("""{"power":2,"type":"damage"}""");
        Assert.Equal(2, Assert.IsType<DamageEffect>(e).Power);
    }

    [Fact]
    public void BattleEvent_union_uses_type_and_camelCase_enums()
    {
        IReadOnlyList<BattleEvent> events =
        [
            new EnergyEvent(Side.Enemy, -3, 1, 0, EnergyReason.SkillCost),
            new SkillUsedEvent("a1", "x_skill", SkillKind.Active, Side.Enemy, 0, TargetShape.Column, [0, 3], SkillVfx.Spin),
            new DamageEvent("a1", "e1", 50, 10, 40, 60, 0, DamageCause.Skill, true),
            new TurnSkippedEvent("e2", TurnSkipReason.NoAction),
            new StatusAppliedEvent(null, "e1", StatusId.AtkUp, 2, 20),
            new ShieldEvent(null, "a0", 30, 30, ShieldCause.Fortify),
            new IntentEvent("e3", null),
            new BattleEndEvent(new BattleResult { Outcome = BattleOutcome.Draw, Reason = BattleEndReason.TimeoutScore, Rounds = 15 }),
        ];
        var arr = Node(events).AsArray();
        Assert.Equal(["energy", "skillUsed", "damage", "turnSkipped", "statusApplied", "shield", "intent", "battleEnd"],
            arr.Select(n => n!["type"]!.GetValue<string>()));
        Assert.Equal("enemy", arr[0]!["side"]!.GetValue<string>());
        Assert.Equal("skillCost", arr[0]!["reason"]!.GetValue<string>());
        Assert.Equal("column", arr[1]!["shape"]!.GetValue<string>());
        Assert.Equal("spin", arr[1]!["vfx"]!.GetValue<string>());
        Assert.Equal(0, arr[1]!["targetSlot"]!.GetValue<int>());
        Assert.Equal(40, arr[2]!["hpLost"]!.GetValue<int>());
        Assert.True(arr[2]!["marked"]!.GetValue<bool>());
        Assert.Equal("noAction", arr[3]!["reason"]!.GetValue<string>());
        Assert.Equal("atkUp", arr[4]!["status"]!.GetValue<string>());
        Assert.Null(arr[4]!["sourceUid"]);
        Assert.Equal("fortify", arr[5]!["cause"]!.GetValue<string>());
        Assert.True(arr[6]!.AsObject().ContainsKey("intent"));
        Assert.Equal("timeoutScore", arr[7]!["result"]!["reason"]!.GetValue<string>());
        Assert.Equal("draw", arr[7]!["result"]!["outcome"]!.GetValue<string>());

        var back = EngineJson.Deserialize<IReadOnlyList<BattleEvent>>(arr.ToJsonString())!;
        Assert.Equal(events.Count, back.Count);
        Assert.IsType<SkillUsedEvent>(back[1]);
    }

    [Fact]
    public void BattleState_roundtrips_with_side_records_and_enum_dictionary_keys()
    {
        var setup = SmokeSetup();
        var (state, events) = BattleEngine.CreateBattle(setup);
        Assert.NotEmpty(events);
        var json = EngineJson.Serialize(state);
        var node = JsonNode.Parse(json)!;

        // Record<Side, …> → { "ally": …, "enemy": … }
        Assert.Equal(["ally", "enemy"], node["sides"]!.AsObject().Select(kv => kv.Key));
        Assert.Equal(["ally", "enemy"], node["initialDeployed"]!.AsObject().Select(kv => kv.Key));
        Assert.Equal(["ally", "enemy"], node["stats"]!["sides"]!.AsObject().Select(kv => kv.Key));
        Assert.Equal(2, node["sides"]!["ally"]!["energy"]!.GetValue<int>());
        Assert.Equal("reserve", node["sides"]!["ally"]!["policy"]!.GetValue<string>());
        Assert.Equal("balanced", node["sides"]!["enemy"]!["ai"]!["style"]!.GetValue<string>());
        Assert.Equal("awaitAction", node["phase"]!.GetValue<string>());
        Assert.Null(node["result"]);
        // khoá dictionary kiểu enum cũng là camelCase
        var statusDefaults = node["rules"]!["statusDefaults"]!.AsObject();
        Assert.Equal(25, statusDefaults["mark"]!.GetValue<int>());
        Assert.Equal(20, statusDefaults["atkUp"]!.GetValue<int>());
        Assert.Equal(25, statusDefaults["defDown"]!.GetValue<int>());
        // đơn vị
        var unit = node["units"]![0]!;
        Assert.Equal("a1", unit["uid"]!.GetValue<string>());
        Assert.Equal("ally", unit["side"]!.GetValue<string>());
        Assert.Equal("tank", unit["role"]!.GetValue<string>());
        Assert.Equal("basic", unit["skills"]![0]!["kind"]!.GetValue<string>());
        Assert.Equal("single", unit["skills"]![0]!["targeting"]!["shape"]!.GetValue<string>());
        Assert.Equal("damage", unit["skills"]![0]!["effects"]![0]!["type"]!.GetValue<string>());
        Assert.True(unit.AsObject().ContainsKey("intent"));
        Assert.True(node["stats"]!["units"]!.AsObject().ContainsKey("a1"));

        var back = EngineJson.Deserialize<BattleState>(json)!;
        Assert.Equal(json, EngineJson.Serialize(back));

        // statusesApplied: Partial<Record<StatusId, number>>
        state.Stats.Sides.Ally.StatusesApplied[StatusId.DefDown] = 2;
        Assert.Equal(2, Node(state.Stats)["sides"]!["ally"]!["statusesApplied"]!["defDown"]!.GetValue<int>());
    }

    [Fact]
    public void Auto_battle_smoke_runs_to_an_end_and_state_json_roundtrips_midway()
    {
        var run = BattleEngine.RunAutoBattle(SmokeSetup());
        Assert.Equal(BattlePhase.Ended, run.State.Phase);
        Assert.NotNull(run.State.Result);
        Assert.IsType<BattleEndEvent>(run.Events[^1]);
        // Tiếp tục từ trạng thái đã tuần tự hoá cho cùng kết quả (lưu jsonb giữa các lệnh).
        var (state, _) = BattleEngine.CreateBattle(SmokeSetup());
        int n = 0;
        while (state.Phase == BattlePhase.AwaitAction)
        {
            state = EngineJson.Deserialize<BattleState>(EngineJson.Serialize(state))!;
            var r = BattleEngine.ApplyAction(state, BattleEngine.ChooseAction(state));
            Assert.True(r.Ok);
            state = r.State;
            Assert.True(++n < 2000);
        }
        Assert.Equal(EngineJson.Serialize(run.State), EngineJson.Serialize(state));
    }

    internal static SkillDef Basic(string id, double power = 1.0) => new()
    {
        Id = id, Kind = SkillKind.Basic, NameKey = $"skill.{id}.name", DescKey = $"skill.{id}.desc", Cost = 0, EnergyGain = 1,
        Targeting = new TargetingDef(TargetSide.Enemy, TargetShape.Single), Effects = [new DamageEffect { Power = power }], Vfx = SkillVfx.Strike,
    };

    internal static UnitPlacement Unit(string id, int slot, int hp, int atk, int def, int spd, UnitRole role = UnitRole.Striker, params SkillDef[] extra) => new()
    {
        DefId = id, NameKey = $"unit.{id}", Role = role, Level = 1, Stats = new Stats(hp, atk, def, spd), Slot = slot,
        Skills = [Basic($"{id}_basic"), .. extra],
    };

    private static BattleSetup SmokeSetup() => new()
    {
        Seed = 12345,
        Ally = new TeamSetup
        {
            Policy = PolicyId.Reserve,
            Units =
            [
                Unit("tank", 1, 500, 40, 50, 80, UnitRole.Tank, new SkillDef
                {
                    Id = "tank_skill", Kind = SkillKind.Active, Cost = 2, Cooldown = 2, Targeting = new TargetingDef(TargetSide.Enemy, TargetShape.Single),
                    Effects = [new DamageEffect { Power = 1.1 }, new ShieldEffect { PctMaxHp = 22, To = EffectSelector.Self }, new StatusEffect { Status = StatusId.Taunt, Duration = 2, To = EffectSelector.Self }],
                }),
                Unit("gun", 3, 300, 90, 20, 110, UnitRole.Striker, new SkillDef
                {
                    Id = "gun_skill", Kind = SkillKind.Active, Cost = 3, Targeting = new TargetingDef(TargetSide.Enemy, TargetShape.Single),
                    Effects = [new DamageEffect { Power = 2.3 }],
                    Passives = [new TriggerPassive { On = PassiveTrigger.OnKill, Effects = [new EnergyEffect { Amount = 1, Side = EnergySide.Own }] }],
                }),
                Unit("medic", 5, 320, 60, 30, 95, UnitRole.Healer, new SkillDef
                {
                    Id = "medic_skill", Kind = SkillKind.Active, Cost = 2, Targeting = new TargetingDef(TargetSide.Ally, TargetShape.Single),
                    Effects = [new HealEffect { AtkScale = 2, PctMaxHp = 10 }, new CleanseEffect()],
                }),
            ],
        },
        Enemy = new EnemySetup
        {
            Policy = PolicyId.Fortify,
            Waves =
            [
                [Unit("grunt", 0, 260, 55, 20, 90), Unit("grunt", 1, 260, 55, 20, 90), Unit("spitter", 4, 200, 60, 15, 100, UnitRole.Striker, new SkillDef
                {
                    Id = "spit", Kind = SkillKind.Active, Cost = 2, Targeting = new TargetingDef(TargetSide.Enemy, TargetShape.Single, pierce: true),
                    Effects = [new DamageEffect { Power = 1.2 }, new StatusEffect { Status = StatusId.Corrode, Duration = 2, ValueAtkScale = 0.3, Chance = 0.5 }],
                })],
                [Unit("brute", 1, 600, 60, 40, 70, UnitRole.Tank), Unit("grunt", 3, 260, 55, 20, 90)],
            ],
        },
    };
}

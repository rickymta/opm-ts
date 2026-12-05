using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 12: ValidateSetup, DefaultRules, tiện ích lưới, RNG.</summary>
public class SetupAndRulesTests
{
    private static BattleSetup Valid() => Setup([Hero("a", 0), Hero("b", 1)], [Hero("g", 0), Hero("h", 1)]);
    private static IReadOnlyList<SetupErrorCode> Codes(BattleSetup s) => BattleEngine.ValidateSetup(s).Select(e => e.Code).ToList();

    [Fact]
    public void A_valid_setup_has_no_errors_and_creates_a_battle()
    {
        Assert.Empty(BattleEngine.ValidateSetup(Valid()));
        Assert.NotNull(BattleEngine.CreateBattle(Valid()).State);
    }

    [Fact]
    public void No_ally_units_is_reported_for_an_empty_team_and_for_a_team_of_only_inert_units()
    {
        Assert.Contains(SetupErrorCode.NoAllyUnits, Codes(Setup([], [Hero("g", 0)])));
        Assert.Contains(SetupErrorCode.NoAllyUnits, Codes(Setup([Dummy("beacon", 0)], [Hero("g", 0)])));
    }

    [Fact]
    public void Too_many_ally_units_counts_only_non_inert_units_against_the_limit()
    {
        var four = new[] { Hero("a", 0), Hero("b", 1), Hero("c", 2), Hero("d", 3) };
        var limit3 = new BattleRulesPatch { MaxAllyUnits = 3 };
        Assert.Contains(SetupErrorCode.TooManyAllyUnits, Codes(Setup(four, [Hero("g", 0)]).WithRules(limit3)));
        // 3 đơn vị hành động + 1 thiết bị inert: không vượt giới hạn 3
        var withDevice = new[] { Hero("a", 0), Hero("b", 1), Hero("c", 2), Dummy("beacon", 3) };
        Assert.DoesNotContain(SetupErrorCode.TooManyAllyUnits, Codes(Setup(withDevice, [Hero("g", 0)]).WithRules(limit3)));
        // mặc định 6: đủ 6 slot vẫn hợp lệ
        var six = Enumerable.Range(0, 6).Select(i => Hero($"h{i}", i)).ToArray();
        Assert.Empty(BattleEngine.ValidateSetup(Setup(six, [Hero("g", 0)])));
    }

    [Fact]
    public void Enemy_waves_are_required_and_must_not_be_empty()
    {
        Assert.Contains(SetupErrorCode.NoEnemyWaves, Codes(SetupW([Hero("a", 0)], [])));
        var empty = Codes(SetupW([Hero("a", 0)], [[Hero("g", 0)], []]));
        Assert.Contains(SetupErrorCode.EmptyWave, empty);
        Assert.DoesNotContain(SetupErrorCode.NoEnemyWaves, empty);
    }

    [Theory]
    [InlineData(6)]
    [InlineData(-1)]
    [InlineData(99)]
    public void Slot_must_be_between_zero_and_five(int slot)
    {
        Assert.Contains(SetupErrorCode.InvalidSlot, Codes(Setup([Hero("a", slot)], [Hero("g", 0)])));
        Assert.Contains(SetupErrorCode.InvalidSlot, Codes(Setup([Hero("a", 0)], [Hero("g", slot)])));
        Assert.Contains(SetupErrorCode.InvalidSlot, Codes(SetupW([Hero("a", 0)], [[Hero("g", 0)], [Hero("h", slot)]])));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(5)]
    public void Slots_zero_to_five_are_accepted(int slot)
        => Assert.DoesNotContain(SetupErrorCode.InvalidSlot, Codes(Setup([Hero("a", slot)], [Hero("g", slot)])));

    [Fact]
    public void Two_units_in_the_same_slot_of_one_side_or_wave_are_a_duplicateSlot()
    {
        Assert.Contains(SetupErrorCode.DuplicateSlot, Codes(Setup([Hero("a", 1), Hero("b", 1)], [Hero("g", 0)])));
        Assert.Contains(SetupErrorCode.DuplicateSlot, Codes(Setup([Hero("a", 0)], [Hero("g", 2), Hero("h", 2)])));
        // cùng slot ở hai đợt khác nhau, hoặc giữa hai phe thì hợp lệ
        Assert.Empty(BattleEngine.ValidateSetup(SetupW([Hero("a", 0)], [[Hero("g", 0)], [Hero("h", 0)]])));
    }

    [Fact]
    public void Ally_team_cannot_repeat_a_defId_but_enemies_can()
    {
        Assert.Contains(SetupErrorCode.DuplicateUnitId, Codes(Setup([Hero("same", 0), Hero("same", 1)], [Hero("g", 0)])));
        Assert.Empty(BattleEngine.ValidateSetup(Setup([Hero("a", 0)], [Hero("grunt", 0), Hero("grunt", 1)])));
    }

    [Fact]
    public void Summon_effect_must_point_to_a_known_template()
    {
        var caller = Active("call", 2, Me, 0, Summon("ghost"));
        var setup = Setup([Hero("a", 0, 1000, 100, 0, 100, caller)], [Hero("g", 0)]);
        Assert.Contains(SetupErrorCode.UnknownSummonTemplate, Codes(setup));
        var withTemplate = setup with { SummonTemplates = new Dictionary<string, UnitTemplate> { ["ghost"] = Scenarios.Minion() } };
        Assert.Empty(BattleEngine.ValidateSetup(withTemplate));
        // cũng kiểm tra ở kẻ địch
        var enemyCaller = Setup([Hero("a", 0)], [Hero("g", 0, 1000, 100, 0, 100, Scripted("c", Me, 0, Summon("x")))]);
        Assert.Contains(SetupErrorCode.UnknownSummonTemplate, Codes(enemyCaller));
    }

    [Fact]
    public void Acting_units_without_script_need_a_basic_skill()
    {
        var noBasic = Unit("a", 0, 100, 10, 0, 10, Active("only", 2, Foe, 0, Dmg(1)));
        Assert.Contains(SetupErrorCode.MissingBasicSkill, Codes(Setup([noBasic], [Hero("g", 0)])));
        Assert.Contains(SetupErrorCode.MissingBasicSkill, Codes(Setup([Hero("a", 0)], [noBasic with { DefId = "e", Slot = 0 }])));
        // inert và đơn vị có kịch bản được miễn
        Assert.DoesNotContain(SetupErrorCode.MissingBasicSkill, Codes(Setup([Hero("a", 0), Dummy("beacon", 1)], [Hero("g", 0)])));
        var scripted = Scenarios.Boss(1, 100, 10, 10, [new ScriptStep("slam")], Scenarios.Slam());
        Assert.DoesNotContain(SetupErrorCode.MissingBasicSkill, Codes(Setup([Hero("a", 0)], [scripted])));
        // mẫu triệu hồi cũng phải có đòn thường
        var badTemplate = new UnitTemplate { DefId = "m", Stats = new Stats(10, 1, 0, 1), Skills = [] };
        var s = Valid() with { SummonTemplates = new Dictionary<string, UnitTemplate> { ["m"] = badTemplate } };
        Assert.Contains(SetupErrorCode.MissingBasicSkill, Codes(s));
    }

    [Fact]
    public void CreateBattle_throws_EngineSetupException_carrying_every_error()
    {
        var bad = SetupW([Hero("a", 0), Hero("a", 0)], []);
        var ex = Assert.Throws<EngineSetupException>(() => BattleEngine.CreateBattle(bad));
        var codes = ex.Errors.Select(e => e.Code).ToList();
        Assert.Contains(SetupErrorCode.DuplicateSlot, codes);
        Assert.Contains(SetupErrorCode.DuplicateUnitId, codes);
        Assert.Contains(SetupErrorCode.NoEnemyWaves, codes);
        Assert.All(ex.Errors, e => Assert.False(string.IsNullOrWhiteSpace(e.Detail)));
    }

    // ── Luật mặc định ─────────────────────────────────────────────────────────────
    [Fact]
    public void DefaultRules_have_the_documented_values()
    {
        var r = BattleEngine.DefaultRules;
        Assert.Equal(15, r.MaxRounds);
        Assert.Equal(2, r.StartEnergy);
        Assert.Equal(8, r.EnergyCap);
        Assert.Equal(1, r.ReserveAmount);
        Assert.Equal(5, r.FortifyThreshold);
        Assert.Equal(20, r.FortifyShieldPct);
        Assert.Equal(60, r.ShieldCapPct);
        Assert.Equal(6, r.MaxAllyUnits);
        var expected = new Dictionary<StatusId, int>
        {
            [StatusId.Mark] = 25, [StatusId.Slow] = 30, [StatusId.Taunt] = 0, [StatusId.Stun] = 0, [StatusId.Corrode] = 10,
            [StatusId.Regen] = 10, [StatusId.AtkUp] = 20, [StatusId.DefUp] = 30, [StatusId.DefDown] = 25,
        };
        Assert.Equal(expected.Count, r.StatusDefaults.Count);
        foreach (var (k, v) in expected) Assert.Equal(v, r.StatusDefaults[k]);
    }

    [Fact]
    public void Rule_patch_overrides_only_the_given_fields()
    {
        var sim = new Sim(Valid().WithRules(new BattleRulesPatch { MaxRounds = 3, StatusDefaults = new Dictionary<StatusId, int> { [StatusId.Mark] = 40 } }));
        Assert.Equal(3, sim.S.Rules.MaxRounds);
        Assert.Equal(8, sim.S.Rules.EnergyCap);
        Assert.Equal(40, sim.S.Rules.StatusDefaults[StatusId.Mark]);
        Assert.Equal(30, sim.S.Rules.StatusDefaults[StatusId.Slow]);
        // luật mặc định dùng chung không bị ghi đè
        Assert.Equal(15, BattleEngine.DefaultRules.MaxRounds);
        Assert.Equal(25, BattleEngine.DefaultRules.StatusDefaults[StatusId.Mark]);
        Assert.Equal(15, new Sim(Valid()).S.Rules.MaxRounds);
    }

    [Fact]
    public void Initial_deployment_counts_every_slot_of_every_wave()
    {
        var sim = new Sim(SetupW([Hero("a", 0), Hero("b", 1), Dummy("beacon", 2)], [[Hero("g", 0), Hero("h", 1)], [Hero("i", 2)]]));
        Assert.Equal(3, sim.S.InitialDeployed.Ally);
        Assert.Equal(3, sim.S.InitialDeployed.Enemy);
    }

    // ── Lưới ──────────────────────────────────────────────────────────────────────
    [Theory]
    [InlineData(TargetShape.Single, 0, 0)]
    [InlineData(TargetShape.Single, 4, 4)]
    [InlineData(TargetShape.Column, 0, 0)]
    [InlineData(TargetShape.Column, 3, 0)]
    [InlineData(TargetShape.Column, 4, 1)]
    [InlineData(TargetShape.Column, 5, 2)]
    [InlineData(TargetShape.Row, 1, 0)]
    [InlineData(TargetShape.Row, 2, 0)]
    [InlineData(TargetShape.Row, 3, 3)]
    [InlineData(TargetShape.Row, 5, 3)]
    public void AnchorForSlot_maps_slots_to_anchors(TargetShape shape, int slot, int expected)
        => Assert.Equal(expected, BattleEngine.AnchorForSlot(shape, slot));

    [Theory]
    [InlineData(TargetShape.All)]
    [InlineData(TargetShape.Self)]
    public void AnchorForSlot_is_null_for_all_and_self(TargetShape shape)
    {
        for (int slot = 0; slot < 6; slot++) Assert.Null(BattleEngine.AnchorForSlot(shape, slot));
    }

    [Fact]
    public void IsCovered_requires_a_living_unit_directly_in_front_in_the_same_column()
    {
        var sim = new Sim(Setup([Hero("a0", 0), Hero("a3", 3), Hero("a4", 4), Hero("a2", 2), Hero("a5", 5)], [Hero("g", 0)]));
        Assert.False(BattleEngine.IsCovered(sim.S, sim.U("a0")));  // tuyến trước không bao giờ bị che
        Assert.False(BattleEngine.IsCovered(sim.S, sim.U("a2")));
        Assert.True(BattleEngine.IsCovered(sim.S, sim.U("a3")));   // a0 che a3
        Assert.False(BattleEngine.IsCovered(sim.S, sim.U("a4")));  // cột 1 không có ai ở trước
        Assert.True(BattleEngine.IsCovered(sim.S, sim.U("a5")));   // a2 che a5
        sim.U("a0").Alive = false;
        Assert.False(BattleEngine.IsCovered(sim.S, sim.U("a3")));
        sim.U("a2").Hp = 0;
        Assert.False(BattleEngine.IsCovered(sim.S, sim.U("a5")));
    }

    [Fact]
    public void EffectiveStats_apply_status_percentages_with_floor()
    {
        var sim = new Sim(Setup([Unit("a", 0, 100, 55, 33, 77, Basic())], [Dummy("d", 0)]));
        var u = sim.U("a0");
        var plain = BattleEngine.EffectiveStats(u);
        Assert.Equal((55, 33, 77), (plain.Atk, plain.Def, plain.Spd));
        u.Statuses.Add(Stat(StatusId.AtkUp, 2, 20));
        u.Statuses.Add(Stat(StatusId.Slow, 2, 30));
        u.Statuses.Add(Stat(StatusId.DefUp, 2, 30));
        var e = BattleEngine.EffectiveStats(u);
        Assert.Equal((66, 42, 53), (e.Atk, e.Def, e.Spd)); // def = floor(33 × 1.3) = 42
    }

    [Fact]
    public void SnapshotUnit_mirrors_the_unit()
    {
        var sim = new Sim(Setup([Hero("a", 2, 321, 10, 0, 10)], [Dummy("d", 0, 50, 0, 1, "device")]));
        var u = sim.U("a2");
        u.Shield = 7;
        var snap = BattleEngine.SnapshotUnit(u);
        Assert.Equal(("a2", "a", Side.Ally, 2, 321, 321, 7, false), (snap.Uid, snap.DefId, snap.Side, snap.Slot, snap.MaxHp, snap.Hp, snap.Shield, snap.Inert));
        var dummy = BattleEngine.SnapshotUnit(sim.U("e1"));
        Assert.True(dummy.Inert);
        Assert.Equal(["device"], dummy.Tags);
    }

    // ── RNG mulberry32 ────────────────────────────────────────────────────────────
    [Theory]
    [InlineData(0u, 0.26642920868471265, 0.00032974570058286190, 0.22327202744781971)]
    [InlineData(1u, 0.62707394058816135, 0.0027357211802154779, 0.52744703995995224)]
    [InlineData(12345u, 0.97972826776094735, 0.30675226449966431, 0.48420542152598500)]
    [InlineData(4294967295u, 0.89642261411063373, 0.18947825673967600, 0.71565267816185951)]
    public void Mulberry32_matches_reference_values(uint seed, double v1, double v2, double v3)
    {
        uint state = BattleEngine.CreateRng(seed);
        foreach (var expected in new[] { v1, v2, v3 })
        {
            var (value, next) = BattleEngine.NextRandom(state);
            Assert.Equal(expected, value, 12);
            state = next;
        }
    }

    [Fact]
    public void Rng_is_deterministic_per_seed_in_unit_interval_and_roughly_uniform()
    {
        for (uint seed = 0; seed < 5; seed++)
        {
            uint a = BattleEngine.CreateRng(seed), b = BattleEngine.CreateRng(seed);
            for (int i = 0; i < 200; i++)
            {
                var (va, na) = BattleEngine.NextRandom(a);
                var (vb, nb) = BattleEngine.NextRandom(b);
                Assert.Equal(va, vb);
                Assert.Equal(na, nb);
                Assert.InRange(va, 0.0, 1.0);
                Assert.True(va < 1.0);
                a = na;
                b = nb;
            }
        }
        uint s = BattleEngine.CreateRng(2024);
        double sum = 0;
        int below = 0;
        const int n = 10000;
        for (int i = 0; i < n; i++)
        {
            var (v, next) = BattleEngine.NextRandom(s);
            sum += v;
            if (v < 0.5) below++;
            s = next;
        }
        Assert.InRange(sum / n, 0.48, 0.52);
        Assert.InRange(below, 4700, 5300);
        Assert.NotEqual(BattleEngine.NextRandom(1).Value, BattleEngine.NextRandom(2).Value);
    }

    [Fact]
    public void Next_does_not_mutate_anything_and_state_advances()
    {
        uint st = BattleEngine.CreateRng(7);
        var first = BattleEngine.NextRandom(st);
        var again = BattleEngine.NextRandom(st);
        Assert.Equal(first, again);
        Assert.NotEqual(st, first.State);
    }
}

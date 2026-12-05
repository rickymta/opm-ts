using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 3: điện lưới, hồi chiêu, chính sách Trạm.</summary>
public class EnergyTests
{
    [Fact]
    public void Both_sides_start_with_two_energy()
    {
        var sim = new Sim(Solo());
        Assert.Equal(2, sim.S.Sides.Ally.Energy);
        Assert.Equal(2, sim.S.Sides.Enemy.Energy);
    }

    [Fact]
    public void Basic_attack_gains_one_energy_after_its_effects()
    {
        var sim = new Sim(Solo());
        var ev = sim.Do("basic", 0);
        var energy = ev.OfType<EnergyEvent>().Single();
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 3, 0, EnergyReason.Basic), energy);
        Assert.True(ev.IndexOf<DamageEvent>() < ev.IndexOf<EnergyEvent>());
        Assert.Equal(3, sim.S.Sides.Ally.Energy);
        Assert.Equal(1, sim.S.Stats.Sides.Ally.EnergyGained);
        Assert.Equal(1, sim.S.Stats.Sides.Ally.BasicsUsed);
    }

    [Fact]
    public void Energy_is_capped_at_eight_and_overflow_is_reported_as_wasted()
    {
        var sim = new Sim(Solo());
        sim.S.Sides.Ally.Energy = 7;
        var e1 = sim.Do("basic", 0).OfType<EnergyEvent>().Single();
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 8, 0, EnergyReason.Basic), e1);
        var e2 = sim.Do("basic", 0).OfType<EnergyEvent>().Single(); // đã đầy: vẫn phát sự kiện, delta 0 + wasted 1
        Assert.Equal(new EnergyEvent(Side.Ally, 0, 8, 1, EnergyReason.Basic), e2);
        Assert.Equal(8, sim.S.Sides.Ally.Energy);
        Assert.Equal(1, sim.S.Stats.Sides.Ally.EnergyWasted);
        for (int i = 0; i < 5; i++) sim.Do("basic", 0);
        Assert.Equal(8, sim.S.Sides.Ally.Energy);
        Assert.Equal(6, sim.S.Stats.Sides.Ally.EnergyWasted);
    }

    [Fact]
    public void Custom_energy_cap_is_respected()
    {
        var sim = new Sim(Solo().WithRules(new BattleRulesPatch { EnergyCap = 3, StartEnergy = 5 }));
        Assert.Equal(3, sim.S.Sides.Ally.Energy); // khởi đầu cũng bị kẹp trần
        var e = sim.Do("basic", 0).OfType<EnergyEvent>().Single();
        Assert.Equal(new EnergyEvent(Side.Ally, 0, 3, 1, EnergyReason.Basic), e);
    }

    [Fact]
    public void Active_skill_spends_its_cost_before_it_is_used_and_gains_no_energy()
    {
        var sim = new Sim(Solo(Active("big", 3, Foe, 0, Dmg(1))));
        sim.S.Sides.Ally.Energy = 5;
        var ev = sim.Do("big", 0);
        var energy = Assert.Single(ev.OfType<EnergyEvent>());
        Assert.Equal(new EnergyEvent(Side.Ally, -3, 2, 0, EnergyReason.SkillCost), energy);
        Assert.True(ev.IndexOf<EnergyEvent>() < ev.IndexOf<SkillUsedEvent>());
        Assert.Equal(2, sim.S.Sides.Ally.Energy);
        Assert.Equal(3, sim.S.Stats.Sides.Ally.EnergySpent);
        Assert.Equal(1, sim.S.Stats.Sides.Ally.SkillsUsed);
    }

    [Fact]
    public void Insufficient_energy_locks_the_skill_with_energyShort_and_apply_is_rejected()
    {
        var sim = new Sim(Solo(Active("big", 4, Foe, 0, Dmg(1))));
        var opt = sim.Option("a0", "big");
        Assert.False(opt.Usable);
        Assert.Equal(LockReason.NotEnoughEnergy, opt.LockReason);
        Assert.Equal(2, opt.EnergyShort);
        string before = Json(sim.S);
        var r = BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "big", 0));
        Assert.False(r.Ok);
        Assert.Equal(LockReason.NotEnoughEnergy, r.Error);
        Assert.Same(sim.S, r.State);
        Assert.Equal(before, Json(sim.S));
        Assert.DoesNotContain(BattleEngine.GetLegalActions(sim.S), a => a.SkillId == "big");

        sim.Do("basic", 0);
        Assert.Equal(1, sim.Option("a0", "big").EnergyShort);
        sim.Do("basic", 0);
        opt = sim.Option("a0", "big");
        Assert.True(opt.Usable);
        Assert.Equal(0, opt.EnergyShort);
        Assert.Null(opt.LockReason);
    }

    [Fact]
    public void Cooldown_N_used_in_round_r_is_ready_again_from_round_r_plus_N_plus_1()
    {
        var sim = new Sim(Solo(Active("cd", 2, Foe, 2, Dmg(1))));
        Assert.Empty(sim.U("a0").Cooldowns);
        sim.S.Sides.Ally.Energy = 8;
        sim.Do("cd", 0); // vòng 1
        Assert.Equal(4, sim.U("a0").Cooldowns["cd"]);
        Assert.False(sim.U("a0").Cooldowns.ContainsKey("basic"));

        sim.S.Sides.Ally.Energy = 8;
        var r2 = sim.Option("a0", "cd"); // vòng 2
        Assert.Equal(2, sim.S.Round);
        Assert.Equal(2, r2.CooldownRemaining);
        Assert.Equal(LockReason.OnCooldown, r2.LockReason);
        sim.Do("basic", 0);

        sim.S.Sides.Ally.Energy = 8;
        var r3 = sim.Option("a0", "cd"); // vòng 3
        Assert.Equal(1, r3.CooldownRemaining);
        Assert.False(r3.Usable);
        var rejected = BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "cd", 0));
        Assert.False(rejected.Ok);
        Assert.Equal(LockReason.OnCooldown, rejected.Error);
        sim.Do("basic", 0);

        sim.S.Sides.Ally.Energy = 8;
        var r4 = sim.Option("a0", "cd"); // vòng 4: dùng lại được
        Assert.Equal(4, sim.S.Round);
        Assert.Equal(0, r4.CooldownRemaining);
        Assert.True(r4.Usable);
        sim.Do("cd", 0);
        Assert.Equal(7, sim.U("a0").Cooldowns["cd"]);
    }

    [Fact]
    public void Lock_reasons_follow_the_documented_order()
    {
        var allies = new[]
        {
            Hero("fast", 0, 1000, 100, 0, 100,
                Active("big", 4, Foe, 3, Dmg(1)),
                Active("far", 0, Foe, 0, Dmg(1)),
                Passive("pas", Mod(ModifierStat.DamageDealtPct, 10)),
                Scripted("scr", Foe, 0, Dmg(1))),
            Hero("slow", 1, 1000, 100, 0, 50),
        };
        var sim = new Sim(Setup(allies, [Dummy("dummy", 0, 100000)]));

        // notYourTurn
        var r = BattleEngine.ApplyAction(sim.S, new BattleAction("a1", "basic", 0));
        Assert.Equal(LockReason.NotYourTurn, r.Error);
        Assert.Equal(LockReason.NotYourTurn, BattleEngine.ApplyAction(sim.S, new BattleAction("zzz", "basic", 0)).Error);
        // unknownSkill
        Assert.Equal(LockReason.UnknownSkill, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "nope", 0)).Error);
        // passiveSkill / scriptedOnly
        Assert.Equal(LockReason.PassiveSkill, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "pas", null)).Error);
        Assert.Equal(LockReason.ScriptedOnly, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "scr", 0)).Error);
        Assert.Equal(LockReason.ScriptedOnly, sim.Option("a0", "scr").LockReason);
        Assert.DoesNotContain(BattleEngine.GetSkillOptions(sim.S, "a0"), o => o.Skill.Id == "pas"); // passive không liệt kê
        // onCooldown thắng notEnoughEnergy
        sim.S.Sides.Ally.Energy = 0;
        sim.U("a0").Cooldowns["big"] = 3;
        Assert.Equal(LockReason.OnCooldown, sim.Option("a0", "big").LockReason);
        Assert.Equal(LockReason.OnCooldown, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "big", 0)).Error);
        sim.U("a0").Cooldowns.Clear();
        // notEnoughEnergy thắng noValidTarget
        sim.At(Side.Enemy, 0).Alive = false;
        Assert.Equal(LockReason.NotEnoughEnergy, sim.Option("a0", "big").LockReason);
        Assert.Equal(LockReason.NoValidTarget, sim.Option("a0", "far").LockReason);
        Assert.Equal(LockReason.NoValidTarget, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "far", 0)).Error);
        sim.S.Sides.Ally.Energy = 8;
        Assert.Equal(LockReason.NoValidTarget, sim.Option("a0", "big").LockReason);
        Assert.Empty(BattleEngine.GetLegalActions(sim.S));
    }

    [Fact]
    public void Invalid_target_is_last_and_preview_reports_the_same_lock_reason()
    {
        var sim = new Sim(Solo());
        var p = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "basic", 4));
        Assert.False(p.Ok);
        Assert.Equal(LockReason.InvalidTarget, p.LockReason);
        Assert.Empty(p.Entries);
        var p2 = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "nope", 0));
        Assert.Equal(LockReason.UnknownSkill, p2.LockReason);
    }

    [Fact]
    public void Battle_over_beats_every_other_lock_reason()
    {
        var sim = new Sim(Setup([Hero("a", 0), Hero("b", 1, spd: 10)], [Dummy("d", 0, 1)]));
        sim.Do("basic", 0);
        Assert.Equal(BattlePhase.Ended, sim.S.Phase);
        Assert.Null(sim.S.ActiveUid);
        Assert.Equal(LockReason.BattleOver, BattleEngine.ApplyAction(sim.S, new BattleAction("a1", "basic", 0)).Error);
        Assert.Equal(LockReason.BattleOver, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "nope", 0)).Error);
        Assert.Empty(BattleEngine.GetLegalActions(sim.S));
        Assert.Equal(LockReason.BattleOver, BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "basic", 0)).LockReason);
        Assert.All(BattleEngine.GetSkillOptions(sim.S, "a0"), o => Assert.Equal(LockReason.BattleOver, o.LockReason));
    }

    // ── Chính sách Dự Trữ ─────────────────────────────────────────────────────────
    [Fact]
    public void Reserve_adds_energy_at_the_start_of_even_rounds_only()
    {
        var sim = new Sim(Solo().AllyPolicy(PolicyId.Reserve));
        Assert.DoesNotContain(sim.Start, e => e is EnergyEvent);
        Assert.Equal(2, sim.S.Sides.Ally.Energy);

        var r1 = sim.Do("basic", 0); // kết thúc vòng 1 → vòng 2 có reserve
        int reserve = r1.IndexOf<EnergyEvent>(e => e.Reason == EnergyReason.Reserve);
        int roundStart = r1.IndexOf<RoundStartEvent>(e => e.Round == 2);
        Assert.True(reserve >= 0 && reserve < roundStart, "reserve phải được cộng trước roundStart của vòng chẵn");
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 4, 0, EnergyReason.Reserve), r1.OfType<EnergyEvent>().Single(e => e.Reason == EnergyReason.Reserve));
        Assert.Equal(4, sim.S.Sides.Ally.Energy);

        var r2 = sim.Do("basic", 0); // vòng 2 → vòng 3: không reserve
        Assert.DoesNotContain(r2, e => e is EnergyEvent { Reason: EnergyReason.Reserve });
        var r3 = sim.Do("basic", 0); // vòng 3 → vòng 4: có reserve
        Assert.Single(r3.OfType<EnergyEvent>(), e => e.Reason == EnergyReason.Reserve);
        Assert.Equal(2, sim.Log.OfType<EnergyEvent>().Count(e => e.Reason == EnergyReason.Reserve));
        Assert.DoesNotContain(sim.Log, e => e is EnergyEvent { Side: Side.Enemy });
    }

    [Fact]
    public void Reserve_amount_is_configurable_and_overflow_is_wasted()
    {
        var sim = new Sim(Solo().AllyPolicy(PolicyId.Reserve).WithRules(new BattleRulesPatch { ReserveAmount = 2 }));
        sim.S.Sides.Ally.Energy = 6;
        var ev = sim.Do("basic", 0); // 6 +1 (basic) = 7 → reserve +2 chỉ nhận được 1
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 8, 1, EnergyReason.Reserve), ev.OfType<EnergyEvent>().Single(e => e.Reason == EnergyReason.Reserve));
        sim.S.Sides.Ally.Energy = 8;
        sim.Do("basic", 0);
        sim.Do("basic", 0); // vòng 4
        Assert.Contains(sim.Log, e => e is EnergyEvent { Reason: EnergyReason.Reserve, Delta: 0, Wasted: 2, Value: 8 });
    }

    // ── Chính sách Gia Cố ─────────────────────────────────────────────────────────
    private static Sim FortifyTeam() => new(Setup(
        [Hero("f0", 0, 100, 100, 0, 100), Hero("f1", 1, 200, 100, 0, 90), Hero("b3", 3, 100, 100, 0, 80)],
        [Dummy("dummy", 0, 100000)]).AllyPolicy(PolicyId.Fortify));

    [Fact]
    public void Fortify_shields_only_front_row_allies_by_percent_of_their_own_max_hp_exactly_once()
    {
        var sim = FortifyTeam();
        sim.S.Sides.Ally.Energy = 4;
        var ev = sim.Do("basic", 0); // 4 → 5 = ngưỡng
        int energy = ev.IndexOf<EnergyEvent>();
        int policy = ev.IndexOf<PolicyTriggeredEvent>();
        Assert.True(energy >= 0 && policy > energy);
        Assert.Equal(new PolicyTriggeredEvent(Side.Ally, PolicyId.Fortify), ev[policy]);
        var shields = ev.OfType<ShieldEvent>().ToList();
        Assert.Equal(2, shields.Count);
        Assert.Equal(new ShieldEvent(null, "a0", 20, 20, ShieldCause.Fortify), shields[0]);
        Assert.Equal(new ShieldEvent(null, "a1", 40, 40, ShieldCause.Fortify), shields[1]);
        Assert.Equal(0, sim.U("a3").Shield);
        Assert.True(sim.S.Sides.Ally.FortifyUsed);

        sim.S.Sides.Ally.Energy = 4;
        var ev2 = sim.Do("basic", 0); // a1 đạt ngưỡng lần nữa: không kích hoạt lại
        Assert.DoesNotContain(ev2, e => e is PolicyTriggeredEvent);
        Assert.DoesNotContain(ev2, e => e is ShieldEvent);
        sim.S.Sides.Ally.Energy = 4;
        sim.Do("basic", 0);
        Assert.Single(sim.Log.OfType<PolicyTriggeredEvent>());
        Assert.Equal(2, sim.Log.OfType<ShieldEvent>().Count(e => e.Cause == ShieldCause.Fortify));
    }

    [Fact]
    public void Fortify_is_checked_whenever_energy_rises_including_energy_effects()
    {
        var sim = new Sim(Setup(
            [Hero("f0", 0, 100, 100, 0, 100, Active("gen", 0, Me, 0, Energy(3)))],
            [Dummy("dummy", 0, 100000)]).AllyPolicy(PolicyId.Fortify));
        Assert.Equal(2, sim.S.Sides.Ally.Energy);
        var ev = sim.Do("gen");
        Assert.Equal(new EnergyEvent(Side.Ally, 3, 5, 0, EnergyReason.Effect), ev.OfType<EnergyEvent>().Single());
        Assert.Single(ev.OfType<PolicyTriggeredEvent>());
        Assert.Equal(20, sim.U("a0").Shield);
    }

    [Fact]
    public void Fortify_is_not_triggered_below_threshold_and_respects_custom_threshold()
    {
        var sim = FortifyTeam();
        sim.S.Sides.Ally.Energy = 3;
        var ev = sim.Do("basic", 0); // 4 < 5
        Assert.DoesNotContain(ev, e => e is PolicyTriggeredEvent);
        Assert.False(sim.S.Sides.Ally.FortifyUsed);

        var sim2 = new Sim(FortifyTeamSetup().WithRules(new BattleRulesPatch { FortifyThreshold = 3, FortifyShieldPct = 50 }));
        var ev2 = sim2.Do("basic", 0); // 2 → 3
        Assert.Single(ev2.OfType<PolicyTriggeredEvent>());
        Assert.Equal(50, sim2.U("a0").Shield);
        Assert.Equal(100, sim2.U("a1").Shield);
    }

    private static BattleSetup FortifyTeamSetup() => Setup(
        [Hero("f0", 0, 100, 100, 0, 100), Hero("f1", 1, 200, 100, 0, 90), Hero("b3", 3, 100, 100, 0, 80)],
        [Dummy("dummy", 0, 100000)]).AllyPolicy(PolicyId.Fortify);

    [Fact]
    public void Fortify_skips_dead_front_units_and_gives_shield_to_a_new_front_row_unit_only_when_alive()
    {
        var sim = FortifyTeam();
        sim.Kill(Side.Ally, 1);
        sim.S.Sides.Ally.Energy = 4;
        var ev = sim.Do("basic", 0);
        var shields = ev.OfType<ShieldEvent>().ToList();
        Assert.Single(shields);
        Assert.Equal("a0", shields[0].TargetUid);
    }
}

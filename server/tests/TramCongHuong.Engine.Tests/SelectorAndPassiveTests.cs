using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Bổ sung nhóm 4/5/6: bộ chọn người nhận effect, nội tại trigger, điện đối phương, thống kê.</summary>
public class SelectorAndPassiveTests
{
    // ── Bộ chọn người nhận effect ─────────────────────────────────────────────────
    private static Sim AllySide(params EffectDef[] effects)
    {
        var sim = new Sim(Setup(
            [Hero("a0", 0, 1000, 100, 0, 300, Active("x", 0, Me, 0, effects)), Hero("a1", 1, 600, 10, 0, 50), Hero("a3", 3, 1000, 10, 0, 40)],
            [Dummy("d", 0, 100000)]));
        sim.U("a0").Hp = 500;
        sim.U("a1").Hp = 300;
        sim.U("a3").Hp = 100;
        return sim;
    }

    [Fact]
    public void LowestHpAlly_picks_the_lowest_hp_ratio_and_breaks_ties_by_smaller_slot()
    {
        var sim = AllySide(Heal(null, 50, EffectSelector.LowestHpAlly));
        var h = sim.Do("x").OfType<HealEvent>().Single();
        Assert.Equal(("a3", 500, 600), (h.TargetUid, h.Amount, h.HpAfter)); // 10% < 50%

        var tie = AllySide(Heal(null, 10, EffectSelector.LowestHpAlly));
        tie.U("a3").Hp = 1000; // a0 = 500/1000 và a1 = 300/600 cùng 50%
        Assert.Equal("a0", tie.Do("x").OfType<HealEvent>().Single().TargetUid);
    }

    [Fact]
    public void FrontAllies_and_AllAllies_select_in_slot_order()
    {
        var front = AllySide(Shield(null, 10, EffectSelector.FrontAllies));
        var shields = front.Do("x").OfType<ShieldEvent>().ToList();
        Assert.Equal(["a0", "a1"], shields.Select(s => s.TargetUid));
        Assert.Equal([100, 60], shields.Select(s => s.Amount));

        var all = AllySide(Heal(null, 10, EffectSelector.AllAllies));
        var heals = all.Do("x").OfType<HealEvent>().ToList();
        Assert.Equal(["a0", "a1", "a3"], heals.Select(s => s.TargetUid));
        Assert.Equal([100, 60, 100], heals.Select(s => s.Amount));
    }

    [Fact]
    public void FrontAllies_excludes_dead_units_and_includes_the_user_when_in_front()
    {
        var sim = AllySide(Shield(null, 10, EffectSelector.FrontAllies));
        sim.Kill(Side.Ally, 1);
        Assert.Equal(["a0"], sim.Do("x").OfType<ShieldEvent>().Select(s => s.TargetUid));
    }

    private static Sim EnemySide(params EffectDef[] effects) => new(Setup(
        [Hero("a0", 0, 1000, 100, 0, 300, Active("x", 0, Me, 0, effects))],
        [Hero("g0", 0, 1000, 50, 0, 10), Hero("g1", 1, 1000, 80, 0, 9), Hero("g2", 2, 1000, 80, 0, 8)]));

    [Fact]
    public void AllEnemies_hits_every_living_enemy_in_slot_order_regardless_of_targeting()
    {
        var sim = EnemySide(Dmg(1.0, EffectSelector.AllEnemies));
        var d = sim.Do("x").OfType<DamageEvent>().ToList();
        Assert.Equal(["e1", "e2", "e3"], d.Select(x => x.TargetUid));
        Assert.All(d, x => Assert.Equal(100, x.Amount));
    }

    [Fact]
    public void HighestAtkEnemy_uses_effective_atk_and_breaks_ties_by_smaller_slot()
    {
        var sim = EnemySide(Dmg(1.0, EffectSelector.HighestAtkEnemy));
        Assert.Equal("e2", sim.Do("x").OfType<DamageEvent>().Single().TargetUid); // g1 và g2 cùng 80 ⇒ slot nhỏ hơn

        var buffed = EnemySide(Dmg(1.0, EffectSelector.HighestAtkEnemy));
        buffed.U("e1").Statuses.Add(Stat(StatusId.AtkUp, 2, 100)); // 50 → 100 hiệu dụng
        Assert.Equal("e1", buffed.Do("x").OfType<DamageEvent>().Single().TargetUid);
    }

    [Fact]
    public void LowestHpEnemy_uses_hp_ratio_and_breaks_ties_by_smaller_slot()
    {
        var sim = EnemySide(Dmg(1.0, EffectSelector.LowestHpEnemy));
        sim.U("e1").Hp = 900;
        sim.U("e2").Hp = 200;
        sim.U("e3").Hp = 200;
        Assert.Equal("e2", sim.Do("x").OfType<DamageEvent>().Single().TargetUid);
    }

    // ── Nội tại trigger ───────────────────────────────────────────────────────────
    [Fact]
    public void RoundStart_passive_runs_before_the_roundStart_event_every_round_including_round_one()
    {
        var sim = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 100, Passive("p", Trig(PassiveTrigger.RoundStart, null, Energy(1))))], [Dummy("d", 0, 100000)]));
        int energy = sim.Start.IndexOf<EnergyEvent>();
        int roundStart = sim.Start.IndexOf<RoundStartEvent>();
        Assert.True(energy >= 0 && energy < roundStart);
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 3, 0, EnergyReason.Effect), sim.Start[energy]);
        var r1 = sim.Do("basic", 0); // +1 đòn thường, vòng 2: +1 nội tại
        Assert.Equal(5, sim.S.Sides.Ally.Energy);
        Assert.True(r1.IndexOf<EnergyEvent>(e => e.Reason == EnergyReason.Effect) < r1.IndexOf<RoundStartEvent>(e => e.Round == 2));
    }

    [Fact]
    public void RoundEnd_passive_runs_after_corrode_and_before_status_expiry_and_the_roundEnd_event()
    {
        var sim = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 100, Passive("p", Trig(PassiveTrigger.RoundEnd, null, Shield(null, 10, EffectSelector.Self))))], [Dummy("d", 0, 100000)]));
        sim.U("a0").Statuses.Add(Stat(StatusId.Corrode, 1, 30));
        var ev = sim.Do("basic", 0);
        int corrode = ev.IndexOf<DamageEvent>(d => d.Cause == DamageCause.Corrode);
        int shield = ev.IndexOf<ShieldEvent>(s => s.Cause == ShieldCause.Passive);
        int expired = ev.IndexOf<StatusExpiredEvent>(s => s.Status == StatusId.Corrode);
        int roundEnd = ev.IndexOf<RoundEndEvent>();
        Assert.True(0 <= corrode && corrode < shield && shield < expired && expired < roundEnd, $"{corrode} {shield} {expired} {roundEnd}");
    }

    [Fact]
    public void Trigger_conditions_are_evaluated_each_time()
    {
        var cond = new PassiveCondition { SelfHpBelowPct = 50 };
        var sim = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 100, Passive("p", Trig(PassiveTrigger.RoundStart, cond, Heal(null, 10, EffectSelector.Self))))], [Dummy("d", 0, 100000)]));
        sim.U("a0").Hp = 400;
        var r1 = sim.Do("basic", 0); // vòng 2 bắt đầu: HP 400 < 50% ⇒ hồi 100
        var h = r1.OfType<HealEvent>().Single();
        Assert.Equal(("a0", 100, 500, HealCause.Passive), (h.TargetUid, h.Amount, h.HpAfter, h.Cause));
        var r2 = sim.Do("basic", 0); // vòng 3: 500/1000 không còn < 50%
        Assert.DoesNotContain(r2, e => e is HealEvent);
    }

    // ── Điện qua effect ───────────────────────────────────────────────────────────
    [Fact]
    public void Energy_effect_can_drain_the_opponent_but_emits_nothing_when_the_delta_is_zero()
    {
        var sim = new Sim(Solo(Active("drain", 0, Me, 0, Energy(-1, EnergySide.Opponent))));
        var ev = sim.Do("drain");
        Assert.Equal(new EnergyEvent(Side.Enemy, -1, 1, 0, EnergyReason.Effect), ev.OfType<EnergyEvent>().Single());
        Assert.Equal(1, sim.S.Sides.Enemy.Energy);
        sim.S.Sides.Enemy.Energy = 0;
        Assert.DoesNotContain(sim.Do("drain"), e => e is EnergyEvent);
        Assert.Equal(0, sim.S.Sides.Enemy.Energy);
    }

    [Fact]
    public void Energy_effect_can_feed_the_opponent_and_own_drain_is_clamped_at_zero()
    {
        var sim = new Sim(Solo(Active("gift", 0, Me, 0, Energy(3, EnergySide.Opponent)), Active("burn", 0, Me, 0, Energy(-5))));
        Assert.Equal(new EnergyEvent(Side.Enemy, 3, 5, 0, EnergyReason.Effect), sim.Do("gift").OfType<EnergyEvent>().Single());
        Assert.Equal(new EnergyEvent(Side.Ally, -2, 0, 0, EnergyReason.Effect), sim.Do("burn").OfType<EnergyEvent>().Single());
        Assert.Equal(0, sim.S.Sides.Ally.Energy);
    }

    [Fact]
    public void Enemy_side_gets_reserve_and_fortify_policies_too()
    {
        var sim = new Sim(Solo().EnemyPolicy(PolicyId.Reserve));
        var ev = sim.Do("basic", 0);
        Assert.Equal(new EnergyEvent(Side.Enemy, 1, 3, 0, EnergyReason.Reserve), ev.OfType<EnergyEvent>().Single(e => e.Side == Side.Enemy));

        var fort = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 50)], [Hero("g", 0, 100, 10, 0, 200)]).EnemyPolicy(PolicyId.Fortify));
        fort.S.Sides.Enemy.Energy = 4;
        var e = fort.Do("basic", 0); // địch (nhanh hơn) đi trước
        Assert.Single(e.OfType<PolicyTriggeredEvent>(), p => p.Side == Side.Enemy);
        Assert.Equal(20, fort.U("e1").Shield);
        Assert.Equal(0, fort.U("a0").Shield);
    }

    // ── Thống kê / thứ tự kết thúc ────────────────────────────────────────────────
    [Fact]
    public void Stats_count_statuses_applied_per_side_and_damage_per_unit()
    {
        var sim = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 100, Active("hex", 0, Foe, 0, Dmg(1), St(StatusId.Slow, 2), St(StatusId.Mark, 2)))], [Dummy("d", 0, 100000)]));
        sim.Do("hex", 0);
        var side = sim.S.Stats.Sides.Ally;
        Assert.Equal(1, side.StatusesApplied[StatusId.Slow]);
        Assert.Equal(1, side.StatusesApplied[StatusId.Mark]);
        Assert.Equal(100, side.DamageDealt);
        Assert.Equal(100, sim.S.Stats.Sides.Enemy.DamageTaken);
        Assert.Equal(100, sim.S.Stats.Units["a0"].DamageDealt);
        Assert.Equal(100, sim.S.Stats.Units["e1"].DamageTaken);
        Assert.Equal(1, sim.S.Stats.Units["a0"].SkillsUsed);
    }

    [Fact]
    public void Device_destruction_defeats_even_when_the_last_enemy_falls_in_the_same_action()
    {
        var setup = Setup(
            [Hero("a", 0, 100000, 100, 0, 100, Active("storm", 0, Foe, 0, Dmg(10), Dmg(10, EffectSelector.AllAllies))), Dummy("beacon", 1, 50, 0, 1, "device")],
            [Dummy("d", 0, 10)]).WithObjective(new ObjectiveDef { ProtectTag = "device" });
        var sim = new Sim(setup);
        var end = sim.Do("storm", 0).OfType<BattleEndEvent>().Single().Result;
        Assert.Equal(BattleOutcome.Defeat, end.Outcome);
        Assert.Equal(BattleEndReason.DeviceDestroyed, end.Reason);
    }
}

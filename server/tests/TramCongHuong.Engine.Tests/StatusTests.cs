using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 5: trạng thái.</summary>
public class StatusTests
{
    /// <summary>Ally a0 (ATK 100) với kỹ năng "apply" (tác dụng lên bù nhìn e1 HP 100000) + đòn thường để trôi vòng.</summary>
    private static Sim OnDummy(params EffectDef[] applyEffects)
        => new(Setup([Hero("hero", 0, 1000, 100, 0, 100, Active("apply", 0, Foe, 0, applyEffects))], [Dummy("dummy", 0, 100000)]));

    private static Sim OnSelf(params EffectDef[] effects)
        => new(Setup([Hero("hero", 0, 1000, 100, 0, 100, Active("self", 0, Me, 0, effects))], [Dummy("dummy", 0, 100000)]));

    [Fact]
    public void Status_without_value_uses_rules_defaults()
    {
        foreach (var (id, def) in new[] { (StatusId.Mark, 25), (StatusId.Slow, 30), (StatusId.DefDown, 25) })
        {
            var sim = OnDummy(St(id, 2));
            var e = sim.Do("apply", 0).OfType<StatusAppliedEvent>().Single();
            Assert.Equal(new StatusAppliedEvent("a0", "e1", id, 2, def), e);
        }
        foreach (var (id, def) in new[] { (StatusId.AtkUp, 20), (StatusId.DefUp, 30), (StatusId.Regen, 10), (StatusId.Corrode, 10) })
        {
            var sim = OnSelf(St(id, 3));
            var e = sim.Do("self").OfType<StatusAppliedEvent>().Single();
            Assert.Equal(new StatusAppliedEvent("a0", "a0", id, 3, def), e);
        }
    }

    [Fact]
    public void Explicit_value_overrides_defaults_and_rule_patch_changes_defaults()
    {
        var sim = OnDummy(St(StatusId.Mark, 2, 40));
        Assert.Equal(40, sim.Do("apply", 0).OfType<StatusAppliedEvent>().Single().Value);

        var patched = new Sim(Setup([Hero("hero", 0, 1000, 100, 0, 100, Active("apply", 0, Foe, 0, St(StatusId.Slow, 2)))], [Dummy("dummy", 0, 100000)])
            .WithRules(new BattleRulesPatch { StatusDefaults = new Dictionary<StatusId, int> { [StatusId.Slow] = 55 } }));
        Assert.Equal(55, patched.Do("apply", 0).OfType<StatusAppliedEvent>().Single().Value);
    }

    [Fact]
    public void Mark_increases_damage_taken_and_shows_on_the_damage_event()
    {
        var sim = new Sim(Setup([Hero("hero", 0, 1000, 100, 0, 100, Active("apply", 0, Foe, 0, St(StatusId.Mark, 2)))], [Dummy("dummy", 0, 100000)]));
        sim.Do("apply", 0);
        var d = sim.Do("basic", 0).OfType<DamageEvent>().Single();
        Assert.True(d.Marked);
        Assert.Equal(125, d.Amount);
    }

    [Fact]
    public void Status_duration_ticks_down_at_round_end_and_expires_with_an_event()
    {
        var sim = new Sim(Setup([Hero("hero", 0, 1000, 100, 0, 100, Active("apply", 0, Foe, 0, St(StatusId.Mark, 2)))], [Dummy("dummy", 0, 100000)]));
        var r1 = sim.Do("apply", 0);
        Assert.Equal(1, sim.U("e1").Statuses.Single().Remaining);
        Assert.DoesNotContain(r1, e => e is StatusExpiredEvent);
        var r2 = sim.Do("basic", 0);
        Assert.Empty(sim.U("e1").Statuses);
        var exp = r2.IndexOf<StatusExpiredEvent>(e => e.TargetUid == "e1" && e.Status == StatusId.Mark);
        Assert.True(exp >= 0);
        Assert.True(exp < r2.IndexOf<RoundEndEvent>(), "hết hạn xảy ra trước roundEnd");
    }

    [Fact]
    public void AtkUp_and_DefUp_change_effective_stats_while_active()
    {
        var sim = OnSelf(St(StatusId.AtkUp, 2), St(StatusId.DefUp, 2));
        sim.Do("self");
        var e = BattleEngine.EffectiveStats(sim.U("a0"));
        Assert.Equal(120, e.Atk);
        Assert.Equal(0, e.Def); // DEF gốc 0
        Assert.Equal(100, e.Spd);
    }

    [Fact]
    public void Corrode_ticks_at_the_end_of_round_r_r1_r2_for_a_three_round_status()
    {
        var sim = OnDummy(St(StatusId.Corrode, 3, 30));
        var e1 = sim.Do("apply", 0); // vòng 1
        var e2 = sim.Do("basic", 0); // vòng 2
        var e3 = sim.Do("basic", 0); // vòng 3
        var e4 = sim.Do("basic", 0); // vòng 4: hết
        foreach (var ev in new[] { e1, e2, e3 })
        {
            var d = ev.OfType<DamageEvent>().Single(x => x.Cause == DamageCause.Corrode);
            Assert.Equal(30, d.Amount);
            Assert.Equal("e1", d.TargetUid);
            Assert.Equal("a0", d.SourceUid);
            Assert.False(d.Marked);
            Assert.True(ev.IndexOf<DamageEvent>(x => x.Cause == DamageCause.Corrode) < ev.IndexOf<RoundEndEvent>());
        }
        Assert.DoesNotContain(e4, e => e is DamageEvent { Cause: DamageCause.Corrode });
        Assert.Contains(e3, e => e is StatusExpiredEvent { Status: StatusId.Corrode });
        Assert.DoesNotContain(e2, e => e is StatusExpiredEvent);
        Assert.Empty(sim.U("e1").Statuses);
    }

    [Fact]
    public void Corrode_goes_through_shield_like_any_damage()
    {
        var sim = OnDummy(St(StatusId.Corrode, 1, 30));
        sim.U("e1").Shield = 20;
        var d = sim.Do("apply", 0).OfType<DamageEvent>().Single();
        Assert.Equal(new DamageEvent("a0", "e1", 30, 20, 10, 99990, 0, DamageCause.Corrode, false), d);
    }

    [Fact]
    public void Corrode_and_regen_value_can_scale_with_the_source_atk()
    {
        var sim = new Sim(Setup([Hero("hero", 0, 1000, 55, 0, 100, Active("apply", 0, Foe, 0, St(StatusId.Corrode, 1, null, null, null, 0.3)))], [Dummy("dummy", 0, 100000)]));
        var ev = sim.Do("apply", 0);
        Assert.Equal(16, ev.OfType<StatusAppliedEvent>().Single().Value); // floor(55 × 0.3)
        Assert.Equal(16, ev.OfType<DamageEvent>().Single().Amount);
    }

    [Fact]
    public void Regen_heals_at_round_end_capped_by_max_hp_and_expires()
    {
        var sim = OnSelf(St(StatusId.Regen, 2, 15));
        sim.U("a0").Hp = 100;
        var r1 = sim.Do("self");
        var h1 = r1.OfType<HealEvent>().Single();
        Assert.Equal(new HealEvent("a0", "a0", 15, 115, HealCause.Regen), h1);
        Assert.True(r1.IndexOf<HealEvent>() < r1.IndexOf<RoundEndEvent>());
        var r2 = sim.Do("basic", 0);
        Assert.Equal(130, r2.OfType<HealEvent>().Single().HpAfter);
        Assert.Contains(r2, e => e is StatusExpiredEvent { Status: StatusId.Regen });
        var r3 = sim.Do("basic", 0);
        Assert.DoesNotContain(r3, e => e is HealEvent);
        Assert.Equal(130, sim.U("a0").Hp);
    }

    [Fact]
    public void Regen_near_full_hp_only_reports_the_real_amount_and_nothing_at_full()
    {
        var sim = OnSelf(St(StatusId.Regen, 3, 15));
        sim.U("a0").Hp = 995;
        var h = sim.Do("self").OfType<HealEvent>().Single();
        Assert.Equal(5, h.Amount);
        Assert.Equal(1000, h.HpAfter);
        Assert.DoesNotContain(sim.Do("basic", 0), e => e is HealEvent);
    }

    [Fact]
    public void Reapplying_a_status_takes_the_max_duration_and_max_value_without_stacking()
    {
        var sim = OnDummy(St(StatusId.Mark, 2));
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 3, 40));
        var e = sim.Do("apply", 0).OfType<StatusAppliedEvent>().Single();
        Assert.Equal(3, e.Remaining);
        Assert.Equal(40, e.Value);
        Assert.Single(sim.U("e1").Statuses);

        var sim2 = OnDummy(St(StatusId.Mark, 2));
        sim2.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 1, 10));
        var e2 = sim2.Do("apply", 0).OfType<StatusAppliedEvent>().Single();
        Assert.Equal(2, e2.Remaining);
        Assert.Equal(25, e2.Value);
        Assert.Single(sim2.U("e1").Statuses);
    }

    [Fact]
    public void Cleanse_removes_every_negative_status_and_keeps_positive_ones()
    {
        var sim = OnSelf(Cleanse());
        var u = sim.U("a0");
        u.Statuses.AddRange([Stat(StatusId.Mark), Stat(StatusId.AtkUp, 2, 20), Stat(StatusId.Slow, 2, 30), Stat(StatusId.Corrode, 2, 0), Stat(StatusId.DefDown, 2, 25), Stat(StatusId.Taunt)]);
        var ev = sim.Do("self");
        var c = ev.OfType<StatusCleansedEvent>().Single();
        Assert.Equal("a0", c.TargetUid);
        Assert.Equal([StatusId.Mark, StatusId.Slow, StatusId.Corrode, StatusId.DefDown], c.Statuses);
        Assert.Equal([StatusId.AtkUp, StatusId.Taunt], sim.U("a0").Statuses.Select(s => s.Id));
    }

    [Fact]
    public void Cleanse_count_limits_how_many_negative_statuses_go()
    {
        var sim = OnSelf(Cleanse(2));
        sim.U("a0").Statuses.AddRange([Stat(StatusId.Mark), Stat(StatusId.AtkUp, 2, 20), Stat(StatusId.Slow, 2, 30), Stat(StatusId.DefDown, 2, 25)]);
        var c = sim.Do("self").OfType<StatusCleansedEvent>().Single();
        Assert.Equal([StatusId.Mark, StatusId.Slow], c.Statuses);
        Assert.Equal([StatusId.AtkUp, StatusId.DefDown], sim.U("a0").Statuses.Select(s => s.Id).Order());
    }

    [Fact]
    public void Cleanse_without_negative_status_emits_nothing()
    {
        var sim = OnSelf(Cleanse());
        sim.U("a0").Statuses.Add(Stat(StatusId.AtkUp, 2, 20));
        Assert.DoesNotContain(sim.Do("self"), e => e is StatusCleansedEvent);
        Assert.Single(sim.U("a0").Statuses);
    }

    [Fact]
    public void Stun_applied_always_has_remaining_one_and_stays_until_the_unit_skips()
    {
        var sim = OnDummy(St(StatusId.Stun, 5));
        var e = sim.Do("apply", 0).OfType<StatusAppliedEvent>().Single();
        Assert.Equal(1, e.Remaining);
    }

    // ── Chance theo seed ──────────────────────────────────────────────────────────
    private static Sim Chancy(uint seed, double chance) => new(Setup(
        [Hero("hero", 0, 1000, 100, 0, 100, Active("weaken", 0, Foe, 0, St(StatusId.Slow, 2, 30, chance)))],
        [Dummy("dummy", 0, 100000)], seed));

    [Fact]
    public void Chance_below_one_rolls_the_battle_rng_and_misses_emit_statusResisted()
    {
        bool sawApplied = false, sawResisted = false;
        for (uint seed = 0; seed < 40; seed++)
        {
            var sim = Chancy(seed, 0.5);
            uint before = sim.S.RngState;
            var (roll, next) = BattleEngine.NextRandom(before);
            var ev = sim.Do("weaken", 0);
            bool applied = ev.Any(e => e is StatusAppliedEvent);
            bool resisted = ev.Any(e => e is StatusResistedEvent { TargetUid: "e1", Status: StatusId.Slow });
            Assert.True(applied ^ resisted, $"seed {seed}: phải có đúng một trong trúng/trượt");
            Assert.Equal(roll < 0.5, applied);
            Assert.Equal(next, sim.S.RngState);
            sawApplied |= applied;
            sawResisted |= resisted;
            Assert.Equal(applied, sim.U("e1").Statuses.Any(s => s.Id == StatusId.Slow));
        }
        Assert.True(sawApplied, "qua nhiều seed phải có lần trúng");
        Assert.True(sawResisted, "qua nhiều seed phải có lần trượt");
    }

    [Fact]
    public void Same_seed_gives_the_same_chance_outcome()
    {
        for (uint seed = 0; seed < 20; seed++)
            Assert.Equal(Json(Chancy(seed, 0.5).Do("weaken", 0)), Json(Chancy(seed, 0.5).Do("weaken", 0)));
    }

    [Fact]
    public void Chance_zero_always_resists_and_certain_statuses_do_not_consume_rng()
    {
        for (uint seed = 0; seed < 10; seed++)
        {
            var sim = Chancy(seed, 0.0);
            Assert.Contains(sim.Do("weaken", 0), e => e is StatusResistedEvent);
        }
        var certain = OnDummy(St(StatusId.Slow, 2, 30));
        uint rng = certain.S.RngState;
        certain.Do("apply", 0);
        Assert.Equal(rng, certain.S.RngState);
        var explicitOne = Chancy(5, 1.0);
        rng = explicitOne.S.RngState;
        Assert.Contains(explicitOne.Do("weaken", 0), e => e is StatusAppliedEvent);
        Assert.Equal(rng, explicitOne.S.RngState);
    }

    [Fact]
    public void Each_target_of_an_area_skill_rolls_separately_in_slot_order()
    {
        var sim = new Sim(Setup(
            [Hero("hero", 0, 1000, 100, 0, 100, Active("fog", 0, FoeAll, 0, St(StatusId.Slow, 2, 30, 0.5)))],
            [Dummy("d0", 0), Dummy("d1", 1), Dummy("d2", 2)], 7));
        var (r0, s0) = BattleEngine.NextRandom(sim.S.RngState);
        var (r1, s1) = BattleEngine.NextRandom(s0);
        var (r2, s2) = BattleEngine.NextRandom(s1);
        var ev = sim.Do("fog");
        Assert.Equal(s2, sim.S.RngState);
        var hit = ev.OfType<StatusAppliedEvent>().Select(e => e.TargetUid).ToHashSet();
        Assert.Equal(r0 < 0.5, hit.Contains("e1"));
        Assert.Equal(r1 < 0.5, hit.Contains("e2"));
        Assert.Equal(r2 < 0.5, hit.Contains("e3"));
    }

    [Fact]
    public void A_unit_dropped_to_zero_hp_does_not_receive_later_effects_of_the_same_action()
    {
        var sim = new Sim(Setup(
            [Hero("hero", 0, 1000, 100, 0, 100, Active("finisher", 0, Foe, 0, Dmg(5), St(StatusId.Slow, 2, 30), Heal(null, 100)))],
            [Dummy("weak", 0, 1), Dummy("other", 1, 1000)]));
        var ev = sim.Do("finisher", 0);
        Assert.DoesNotContain(ev, e => e is StatusAppliedEvent);
        Assert.DoesNotContain(ev, e => e is HealEvent);
        Assert.Contains(ev, e => e is KoEvent { Uid: "e1" });
    }
}

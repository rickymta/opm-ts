using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 4: công thức sát thương, khiên, hồi máu.</summary>
public class DamageTests
{
    // ── ComputeDamage thuần ───────────────────────────────────────────────────────
    [Theory]
    [InlineData(100, 1.0, 0, 100)]
    [InlineData(100, 1.0, 100, 50)]
    [InlineData(50, 1.5, 25, 60)]
    [InlineData(37, 1.0, 50, 24)]     // 24.67 → floor
    [InlineData(200, 0.5, 0, 100)]
    [InlineData(120, 2.0, 20, 200)]
    [InlineData(10, 0.1, 500, 1)]     // tối thiểu 1
    [InlineData(1, 1.0, 1000, 1)]
    [InlineData(0, 1.0, 0, 1)]
    public void ComputeDamage_matches_floor_atk_power_100_over_100_plus_def_with_min_one(int atk, double power, int def, int expected)
        => Assert.Equal(expected, BattleEngine.ComputeDamage(atk, power, def));

    // ── Trong trận ────────────────────────────────────────────────────────────────
    private static Sim Arena(UnitPlacement attacker, UnitPlacement? target = null) => new(Setup([attacker], [target ?? Dummy("t", 0, 1000)]));
    private static UnitPlacement Atk(params SkillDef[] extra) => Hero("atk", 0, 1000, 100, 0, 100, extra);
    private static DamageEvent Hit(Sim sim) => sim.Do("basic", 0).OfType<DamageEvent>().Single();

    [Fact]
    public void Plain_hit_uses_power_and_target_defense()
    {
        var d = Hit(Arena(Atk()));
        Assert.Equal(100, d.Amount);
        Assert.Equal(0, d.ShieldAbsorbed);
        Assert.Equal(100, d.HpLost);
        Assert.Equal(900, d.HpAfter);
        Assert.Equal("a0", d.SourceUid);
        Assert.Equal("e1", d.TargetUid);
        Assert.Equal(DamageCause.Skill, d.Cause);
        Assert.False(d.Marked);

        Assert.Equal(150, Hit(Arena(Unit("atk", 0, 1000, 100, 0, 100, Basic("basic", 1.5)))).Amount);
        Assert.Equal(50, Hit(Arena(Atk(), Dummy("t", 0, 1000, 100))).Amount);
    }

    [Fact]
    public void Damage_dealt_modifiers_and_bonusVsStatus_add_up_inside_one_group()
    {
        var passive = Passive("p", Mod(ModifierStat.DamageDealtPct, 50));
        var bonusBasic = BasicWith(new DamageEffect { Power = 1, BonusVsStatus = new BonusVsStatus { Status = StatusId.Slow, Pct = 50 } });
        var attacker = Unit("atk", 0, 1000, 100, 0, 100, bonusBasic, passive);

        var noStatus = Arena(attacker);
        Assert.Equal(150, Hit(noStatus).Amount); // chỉ có passive: ×1.5

        var slowed = Arena(attacker);
        slowed.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Slow, 2, 30));
        Assert.Equal(200, Hit(slowed).Amount); // cộng dồn trong nhóm: 1 + 0.5 + 0.5 = 2.0 (không phải 2.25)

        var onlyBonus = Arena(Unit("atk", 0, 1000, 100, 0, 100, bonusBasic));
        Assert.Equal(100, Hit(onlyBonus).Amount);
        var onlyBonusSlowed = Arena(Unit("atk", 0, 1000, 100, 0, 100, bonusBasic));
        onlyBonusSlowed.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Slow, 2, 30));
        Assert.Equal(150, Hit(onlyBonusSlowed).Amount);
    }

    [Fact]
    public void Mark_adds_its_value_to_damage_taken_and_is_flagged_on_the_event()
    {
        var sim = Arena(Atk());
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 2, 25));
        var d = Hit(sim);
        Assert.Equal(125, d.Amount);
        Assert.True(d.Marked);

        var strong = Arena(Atk());
        strong.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 2, 50));
        Assert.Equal(150, Hit(strong).Amount);
    }

    [Fact]
    public void Mark_and_damageTaken_modifiers_share_one_additive_group()
    {
        var target = Dummy("t", 0, 1000) with { Skills = [Passive("p", Mod(ModifierStat.DamageTakenPct, 25))] };
        var sim = Arena(Atk(), target);
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 2, 25));
        Assert.Equal(150, Hit(sim).Amount); // 1 + (25 + 25)/100 = 1.5, không phải 1.5625
        Assert.Equal(125, Hit(Arena(Atk(), target)).Amount); // chỉ modifier chịu thêm 25%
    }

    [Fact]
    public void Dealt_group_and_taken_group_multiply_each_other()
    {
        var sim = Arena(Atk(Passive("p", Mod(ModifierStat.DamageDealtPct, 50))));
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 2, 25));
        Assert.Equal(187, Hit(sim).Amount); // 100 × 1.5 × 1.25 = 187.5 → 187
    }

    [Fact]
    public void Each_modifier_group_has_a_multiplier_floor_of_zero_point_one()
    {
        Assert.Equal(10, Hit(Arena(Atk(Passive("p", Mod(ModifierStat.DamageDealtPct, -200))))).Amount);
        var target = Dummy("t", 0, 1000) with { Skills = [Passive("p", Mod(ModifierStat.DamageTakenPct, -150))] };
        Assert.Equal(10, Hit(Arena(Atk(), target)).Amount);
    }

    [Fact]
    public void Damage_is_at_least_one()
    {
        var weak = Unit("atk", 0, 1000, 1, 0, 100, Basic());
        Assert.Equal(1, Hit(Arena(weak, Dummy("t", 0, 1000, 1000))).Amount);
        var zero = Unit("atk", 0, 1000, 0, 0, 100, Basic());
        Assert.Equal(1, Hit(Arena(zero)).Amount);
    }

    [Fact]
    public void Effective_atk_and_def_include_atkUp_defUp_and_defDown()
    {
        var up = Arena(Atk());
        up.U("a0").Statuses.Add(Stat(StatusId.AtkUp, 2, 20));
        Assert.Equal(120, Hit(up).Amount);

        var defDown = Arena(Atk(), Dummy("t", 0, 1000, 100));
        defDown.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.DefDown, 2, 25));
        Assert.Equal(57, Hit(defDown).Amount); // def 75 → 10000/175 = 57.14

        var defUp = Arena(Atk(), Dummy("t", 0, 1000, 100));
        defUp.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.DefUp, 2, 30));
        Assert.Equal(43, Hit(defUp).Amount); // def 130 → 10000/230 = 43.48

        var both = Arena(Atk(), Dummy("t", 0, 1000, 100));
        both.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.DefUp, 2, 30));
        both.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.DefDown, 2, 25));
        Assert.Equal(48, Hit(both).Amount); // def 105 → 10000/205 = 48.78
    }

    [Fact]
    public void Effective_stats_floor_and_clamp_at_zero()
    {
        var sim = Arena(Unit("atk", 0, 1000, 55, 33, 77, Basic()));
        var u = sim.U("a0");
        u.Statuses.Add(Stat(StatusId.AtkUp, 2, 20));
        u.Statuses.Add(Stat(StatusId.DefUp, 2, 30));
        u.Statuses.Add(Stat(StatusId.DefDown, 2, 25));
        u.Statuses.Add(Stat(StatusId.Slow, 2, 30));
        var e = BattleEngine.EffectiveStats(u);
        Assert.Equal(66, e.Atk);   // 55 × 1.2
        Assert.Equal(34, e.Def);   // 33 × 1.05 = 34.65 → 34
        Assert.Equal(53, e.Spd);   // 77 × 0.7 = 53.9 → 53
        u.Statuses.RemoveAll(s => s.Id == StatusId.DefUp);
        u.Statuses.First(s => s.Id == StatusId.DefDown).Value = 300;
        Assert.Equal(0, BattleEngine.EffectiveStats(u).Def); // DEF không âm
    }

    // ── Điều kiện nội tại: ≥ cho otherHpAbovePct, < cho các ngưỡng còn lại ───────────
    private static int HitWithPassive(PassiveCondition cond, Action<Sim>? tweak = null, UnitPlacement? attacker = null)
    {
        var atk = attacker ?? Atk();
        atk = atk with { Skills = [.. atk.Skills, Passive("p", Mod(ModifierStat.DamageDealtPct, 100, cond))] };
        var sim = Arena(atk);
        tweak?.Invoke(sim);
        return Hit(sim).Amount;
    }

    [Fact]
    public void OtherHpAbovePct_is_inclusive()
    {
        var cond = new PassiveCondition { OtherHpAbovePct = 50 };
        Assert.Equal(200, HitWithPassive(cond, s => s.At(Side.Enemy, 0).Hp = 500));
        Assert.Equal(100, HitWithPassive(cond, s => s.At(Side.Enemy, 0).Hp = 499));
        Assert.Equal(200, HitWithPassive(cond));
    }

    [Fact]
    public void OtherHpBelowPct_is_strict()
    {
        var cond = new PassiveCondition { OtherHpBelowPct = 50 };
        Assert.Equal(100, HitWithPassive(cond, s => s.At(Side.Enemy, 0).Hp = 500));
        Assert.Equal(200, HitWithPassive(cond, s => s.At(Side.Enemy, 0).Hp = 499));
    }

    [Fact]
    public void SelfHpBelowPct_is_strict()
    {
        var cond = new PassiveCondition { SelfHpBelowPct = 50 };
        Assert.Equal(100, HitWithPassive(cond, s => s.U("a0").Hp = 500));
        Assert.Equal(200, HitWithPassive(cond, s => s.U("a0").Hp = 499));
        Assert.Equal(100, HitWithPassive(cond));
    }

    [Fact]
    public void Other_passive_conditions_status_shield_position()
    {
        Assert.Equal(200, HitWithPassive(new PassiveCondition { OtherHasStatus = StatusId.Slow }, s => s.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Slow))));
        Assert.Equal(100, HitWithPassive(new PassiveCondition { OtherHasStatus = StatusId.Slow }));
        Assert.Equal(200, HitWithPassive(new PassiveCondition { OtherShielded = true }, s => s.At(Side.Enemy, 0).Shield = 1)); // sát thương trước khiên vẫn là 200
        Assert.Equal(100, HitWithPassive(new PassiveCondition { OtherShielded = true }));
        Assert.Equal(200, HitWithPassive(new PassiveCondition { SelfInFront = true }));
        Assert.Equal(100, HitWithPassive(new PassiveCondition { SelfInBack = true }));
        Assert.Equal(100, HitWithPassive(new PassiveCondition { OtherInBack = true }));
        // người đánh ở tuyến sau, đích ở tuyến sau (không bị che vì tuyến trước trống)
        var back = Hero("atk", 3);
        var sim = new Sim(Setup([back with { Skills = [.. back.Skills, Passive("p", Mod(ModifierStat.DamageDealtPct, 100, new PassiveCondition { SelfInBack = true, OtherInBack = true }))] }],
            [Dummy("t", 5, 1000)]));
        Assert.Equal(200, sim.Do("basic", 5).OfType<DamageEvent>().Single().Amount);
    }

    [Fact]
    public void AllyWithTagAlive_requires_another_living_ally_with_the_tag()
    {
        var cond = new PassiveCondition { AllyWithTagAlive = "buddy" };
        var atk = Atk(Passive("p", Mod(ModifierStat.DamageDealtPct, 100, cond)));
        var alone = new Sim(Setup([atk], [Dummy("t", 0, 1000)]));
        Assert.Equal(100, Hit(alone).Amount);
        var buddy = Hero("buddy", 1, spd: 10) with { Tags = ["buddy"] };
        var withBuddy = new Sim(Setup([atk, buddy], [Dummy("t", 0, 1000)]));
        Assert.Equal(200, Hit(withBuddy).Amount);
        var dead = new Sim(Setup([atk, buddy], [Dummy("t", 0, 1000)]));
        dead.Kill(Side.Ally, 1);
        Assert.Equal(100, Hit(dead).Amount);
    }

    // ── Khiên ─────────────────────────────────────────────────────────────────────
    [Fact]
    public void Shield_absorbs_damage_before_hp()
    {
        var sim = Arena(Atk());
        sim.At(Side.Enemy, 0).Shield = 30;
        var d = Hit(sim);
        Assert.Equal(100, d.Amount);
        Assert.Equal(30, d.ShieldAbsorbed);
        Assert.Equal(70, d.HpLost);
        Assert.Equal(930, d.HpAfter);
        Assert.Equal(0, d.ShieldAfter);

        var big = Arena(Atk());
        big.At(Side.Enemy, 0).Shield = 250;
        var d2 = Hit(big);
        Assert.Equal(100, d2.ShieldAbsorbed);
        Assert.Equal(0, d2.HpLost);
        Assert.Equal(1000, d2.HpAfter);
        Assert.Equal(150, d2.ShieldAfter);
        Assert.Equal(100, big.S.Stats.Sides.Enemy.ShieldAbsorbed);
    }

    [Fact]
    public void Hp_lost_never_exceeds_remaining_hp_but_amount_is_pre_shield_damage()
    {
        var sim = Arena(Atk(), Dummy("t", 0, 40));
        var d = Hit(sim);
        Assert.Equal(100, d.Amount);
        Assert.Equal(40, d.HpLost);
        Assert.Equal(0, d.HpAfter);
    }

    private static Sim SelfCaster(SkillDef skill, int hp = 200, int atk = 100, BattleRulesPatch? rules = null)
    {
        var setup = Setup([Hero("c", 0, hp, atk, 0, 100, skill)], [Dummy("t", 0, 100000)]);
        if (rules is not null) setup = setup.WithRules(rules);
        return new Sim(setup);
    }

    [Fact]
    public void Shield_is_capped_at_sixty_percent_of_max_hp()
    {
        var sim = SelfCaster(Active("sh", 0, Me, 0, Shield(null, 100)), 200);
        var s1 = sim.Do("sh").OfType<ShieldEvent>().Single();
        Assert.Equal(new ShieldEvent("a0", "a0", 120, 120, ShieldCause.Skill), s1);
        Assert.Equal(120, sim.U("a0").Shield);
        var ev2 = sim.Do("sh"); // đã chạm trần: không phát sự kiện
        Assert.DoesNotContain(ev2, e => e is ShieldEvent);
        Assert.Equal(120, sim.U("a0").Shield);
    }

    [Fact]
    public void Shield_only_adds_the_part_below_the_cap_and_cap_is_configurable()
    {
        var sim = SelfCaster(Active("sh", 0, Me, 0, Shield(null, 50)), 200);
        sim.U("a0").Shield = 100;
        var s = sim.Do("sh").OfType<ShieldEvent>().Single();
        Assert.Equal(20, s.Amount);
        Assert.Equal(120, s.ShieldAfter);

        var sim2 = SelfCaster(Active("sh", 0, Me, 0, Shield(null, 100)), 200, rules: new BattleRulesPatch { ShieldCapPct = 30 });
        Assert.Equal(60, sim2.Do("sh").OfType<ShieldEvent>().Single().ShieldAfter);
    }

    [Fact]
    public void Shield_amount_is_floor_atk_times_scale_plus_floor_percent_of_max_hp()
    {
        var sim = SelfCaster(Active("sh", 0, Me, 0, Shield(1.5, 10)), 250, 55);
        var s = sim.Do("sh").OfType<ShieldEvent>().Single();
        Assert.Equal(82 + 25, s.Amount); // floor(55 × 1.5) + floor(250 × 10 / 100)
    }

    // ── Hồi máu ───────────────────────────────────────────────────────────────────
    [Fact]
    public void Heal_never_exceeds_max_hp_and_only_the_real_amount_is_reported()
    {
        var sim = SelfCaster(Active("hl", 0, Me, 0, Heal(null, 100)), 200);
        sim.U("a0").Hp = 150;
        var h = sim.Do("hl").OfType<HealEvent>().Single();
        Assert.Equal(new HealEvent("a0", "a0", 50, 200, HealCause.Skill), h);
        Assert.Equal(200, sim.U("a0").Hp);
        Assert.Equal(50, sim.S.Stats.Sides.Ally.HealingDone);
    }

    [Fact]
    public void Heal_at_full_hp_emits_no_event()
    {
        var sim = SelfCaster(Active("hl", 0, Me, 0, Heal(null, 100)), 200);
        var ev = sim.Do("hl");
        Assert.DoesNotContain(ev, e => e is HealEvent);
        Assert.Equal(0, sim.S.Stats.Sides.Ally.HealingDone);
    }

    [Fact]
    public void Heal_amount_is_floor_atk_times_scale_plus_floor_percent_of_max_hp()
    {
        var sim = SelfCaster(Active("hl", 0, Me, 0, Heal(2.0, 10)), 200, 60);
        sim.U("a0").Hp = 10;
        var h = sim.Do("hl").OfType<HealEvent>().Single();
        Assert.Equal(140, h.Amount); // 120 + 20
        Assert.Equal(150, h.HpAfter);
    }

    [Fact]
    public void HealDonePct_modifier_scales_the_healing()
    {
        var sim = new Sim(Setup([Hero("c", 0, 1000, 50, 0, 100, Active("hl", 0, Me, 0, Heal(2.0)), Passive("p", Mod(ModifierStat.HealDonePct, 50)))],
            [Dummy("t", 0, 100000)]));
        sim.U("a0").Hp = 10;
        Assert.Equal(150, sim.Do("hl").OfType<HealEvent>().Single().Amount); // floor(50×2) × 1.5
    }

    [Fact]
    public void Heal_targets_a_chosen_ally_and_a_cleansing_heal_orders_events_by_effect()
    {
        var healer = Hero("healer", 0, 1000, 100, 0, 100, Active("hl", 0, Friend, 0, Heal(null, 20)));
        var hurt = Hero("hurt", 1, 500, 10, 0, 50);
        var sim = new Sim(Setup([healer, hurt], [Dummy("t", 0, 100000)]));
        sim.U("a1").Hp = 100;
        var ev = sim.Do("hl", 1);
        var h = ev.OfType<HealEvent>().Single();
        Assert.Equal(("a0", "a1", 100, 200), (h.SourceUid, h.TargetUid, h.Amount, h.HpAfter));
    }
}

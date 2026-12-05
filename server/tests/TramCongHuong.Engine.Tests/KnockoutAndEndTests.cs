using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 6: knock-out, onKill, thắng/thua.</summary>
public class KnockoutAndEndTests
{
    [Fact]
    public void Knockout_clears_shield_statuses_and_intent_and_emits_ko_with_the_killer()
    {
        var sim = new Sim(Setup([Hero("a", 0)], [Dummy("weak", 0, 10), Dummy("other", 1, 1000)]));
        var victim = sim.U("e1");
        victim.Shield = 5;
        victim.Statuses.Add(Stat(StatusId.Mark, 2, 25));
        victim.Statuses.Add(Stat(StatusId.Slow, 2, 30));
        var ev = sim.Do("basic", 0);
        var d = ev.OfType<DamageEvent>().Single();
        Assert.Equal(5, d.ShieldAbsorbed);
        Assert.Equal(10, d.HpLost); // HP mất không vượt HP còn lại
        Assert.Equal(0, d.HpAfter);
        Assert.True(ev.IndexOf<DamageEvent>() < ev.IndexOf<KoEvent>());
        Assert.Equal(new KoEvent("e1", "a0"), ev.OfType<KoEvent>().Single());
        victim = sim.U("e1"); // ApplyAction trả bản sao mới
        Assert.False(victim.Alive);
        Assert.Equal(0, victim.Hp);
        Assert.Equal(0, victim.Shield);
        Assert.Empty(victim.Statuses);
        Assert.Null(victim.Intent);
        Assert.Equal(1, sim.S.Stats.Sides.Enemy.UnitsLost);
        Assert.True(sim.S.Stats.Units["e1"].KnockedOut);
        Assert.Equal(1, sim.S.Stats.Units["a0"].Kills);
    }

    [Fact]
    public void OnKill_passive_runs_after_the_ko_event_for_the_killer_only()
    {
        var hero = Hero("a", 0, 1000, 100, 0, 100, Passive("p", Trig(PassiveTrigger.OnKill, null, Energy(1))));
        var sim = new Sim(Setup([hero, Hero("b", 1, spd: 10)], [Dummy("weak", 0, 10), Dummy("other", 1, 1000)]));
        var noKill = sim.Do("basic", 1); // không hạ gục ai: không có onKill (b chưa đi)
        Assert.DoesNotContain(noKill, e => e is EnergyEvent { Reason: EnergyReason.Effect });

        var sim2 = new Sim(Setup([hero, Hero("b", 1, spd: 10)], [Dummy("weak", 0, 10), Dummy("other", 1, 1000)]));
        var ev = sim2.Do("basic", 0);
        var energy = ev.OfType<EnergyEvent>().ToList();
        Assert.Equal(2, energy.Count);
        Assert.Equal(EnergyReason.Basic, energy[0].Reason);
        Assert.Equal(new EnergyEvent(Side.Ally, 1, 4, 0, EnergyReason.Effect), energy[1]);
        Assert.True(ev.IndexOf<KoEvent>() < ev.IndexOf<EnergyEvent>(e => e.Reason == EnergyReason.Effect), "onKill chạy sau ko");
        Assert.Equal(4, sim2.S.Sides.Ally.Energy);
    }

    [Fact]
    public void OnKill_can_heal_the_killer_via_self_selector_and_is_credited_for_dot_kills()
    {
        var hero = Hero("a", 0, 1000, 100, 0, 100,
            Active("poison", 0, Foe, 0, St(StatusId.Corrode, 3, 30)),
            Passive("p", Trig(PassiveTrigger.OnKill, null, Heal(null, 10, EffectSelector.Self))));
        var sim = new Sim(Setup([hero], [Dummy("weak", 0, 10), Dummy("other", 1, 1000)]));
        sim.U("a0").Hp = 500;
        var ev = sim.Do("poison", 0);
        // corrode cuối vòng hạ gục e1: ghi công cho người gây trạng thái (a0)
        Assert.Equal(new KoEvent("e1", "a0"), ev.OfType<KoEvent>().Single());
        var heal = ev.OfType<HealEvent>().Single();
        Assert.Equal(("a0", "a0", 100, 600, HealCause.Passive), (heal.SourceUid, heal.TargetUid, heal.Amount, heal.HpAfter, heal.Cause));
    }

    [Fact]
    public void Killing_the_last_enemy_wins_and_ends_the_battle()
    {
        var sim = new Sim(Setup([Hero("a", 0), Hero("b", 1, spd: 10)], [Dummy("d", 0, 10)]));
        var ev = sim.Do("basic", 0);
        var end = Assert.IsType<BattleEndEvent>(ev[^1]);
        Assert.Equal(BattleOutcome.Victory, end.Result.Outcome);
        Assert.Equal(BattleEndReason.EnemiesDefeated, end.Result.Reason);
        Assert.Equal(1, end.Result.Rounds);
        Assert.Equal(BattlePhase.Ended, sim.S.Phase);
        Assert.Null(sim.S.ActiveUid);
        Assert.Equal(end.Result, sim.S.Result);
        Assert.Single(ev.OfType<BattleEndEvent>());
        Assert.DoesNotContain(ev, e => e is TurnStartEvent);
        Assert.Equal(0, end.Result.EnemyScore);
        Assert.Equal(1.0, end.Result.AllyScore, 9);
    }

    [Fact]
    public void Losing_every_acting_ally_is_a_defeat_alliesDefeated()
    {
        var sim = new Sim(Setup([Hero("a", 0, 1, 10, 0, 50)], [Hero("foe", 0, 1000, 100, 0, 200)]));
        Assert.Equal("e1", sim.S.ActiveUid);
        var ev = sim.Do("basic", 0);
        var end = ev.OfType<BattleEndEvent>().Single();
        Assert.Equal(BattleOutcome.Defeat, end.Result.Outcome);
        Assert.Equal(BattleEndReason.AlliesDefeated, end.Result.Reason);
        Assert.Contains(ev, e => e is KoEvent { Uid: "a0", ByUid: "e1" });
    }

    [Fact]
    public void Defeat_conditions_are_checked_before_victory_when_both_happen_at_once()
    {
        var suicidal = Active("blast", 0, Foe, 0, Dmg(10), Dmg(10, EffectSelector.Self));
        var sim = new Sim(Setup([Hero("a", 0, 50, 100, 0, 100, suicidal)], [Dummy("d", 0, 10)]));
        var ev = sim.Do("blast", 0);
        Assert.Contains(ev, e => e is KoEvent { Uid: "a0" });
        Assert.Contains(ev, e => e is KoEvent { Uid: "e1" });
        var end = ev.OfType<BattleEndEvent>().Single();
        Assert.Equal(BattleOutcome.Defeat, end.Result.Outcome);
        Assert.Equal(BattleEndReason.AlliesDefeated, end.Result.Reason);
    }

    [Fact]
    public void Protected_device_destroyed_is_a_defeat_even_if_other_allies_live()
    {
        var setup = Setup(
            [Hero("a", 0, 1000, 100, 0, 50), Dummy("beacon", 1, 50, 0, 1, "device")],
            [Hero("foe", 0, 1000, 100, 0, 200)]).WithObjective(new ObjectiveDef { ProtectTag = "device" });
        var sim = new Sim(setup);
        Assert.Equal([0, 1], sim.Anchors("e1", "basic"));
        var ev = sim.Do("basic", 1); // phá thiết bị
        Assert.Contains(ev, e => e is KoEvent { Uid: "a1" });
        var end = ev.OfType<BattleEndEvent>().Single();
        Assert.Equal(BattleOutcome.Defeat, end.Result.Outcome);
        Assert.Equal(BattleEndReason.DeviceDestroyed, end.Result.Reason);
        Assert.True(sim.U("a0").Alive);
    }

    [Fact]
    public void Device_loss_without_protect_objective_is_just_a_lost_unit()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, 1000, 100, 0, 50), Dummy("beacon", 1, 50, 0, 1, "device")],
            [Hero("foe", 0, 1000, 100, 0, 200)]));
        var ev = sim.Do("basic", 1);
        Assert.Contains(ev, e => e is KoEvent { Uid: "a1" });
        Assert.DoesNotContain(ev, e => e is BattleEndEvent);
        Assert.Equal(BattlePhase.AwaitAction, sim.S.Phase);
    }

    [Fact]
    public void Only_inert_allies_left_is_a_defeat_alliesDefeated()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, 1, 10, 0, 50), Dummy("beacon", 1, 5000, 0, 1, "device")],
            [Hero("foe", 0, 1000, 100, 0, 200)]));
        var ev = sim.Do("basic", 0);
        var end = ev.OfType<BattleEndEvent>().Single();
        Assert.Equal(BattleOutcome.Defeat, end.Result.Outcome);
        Assert.Equal(BattleEndReason.AlliesDefeated, end.Result.Reason);
        Assert.True(sim.U("a1").Alive);
    }

    [Fact]
    public void Deviceless_inert_allies_do_not_prevent_the_loss_when_no_objective_is_set_and_enemy_inert_does_not_prevent_win()
    {
        // thiết bị phe địch (inert) vẫn phải bị hạ để thắng
        var sim = new Sim(Setup([Hero("a", 0)], [Dummy("d0", 0, 10), Dummy("d1", 1, 10)]));
        var first = sim.Do("basic", 0);
        Assert.DoesNotContain(first, e => e is BattleEndEvent);
        var second = sim.Do("basic", 1);
        Assert.Equal(BattleEndReason.EnemiesDefeated, second.OfType<BattleEndEvent>().Single().Result.Reason);
    }

    [Fact]
    public void Scores_are_always_reported_on_the_result()
    {
        var sim = new Sim(Setup([Hero("a", 0, 1000, 100, 0, 50)], [Hero("foe", 0, 100, 100, 0, 200)]));
        sim.Do("basic", 0); // foe đánh a0 trước: -100
        var ev = sim.Do("basic", 0); // a0 hạ foe
        var r = ev.OfType<BattleEndEvent>().Single().Result;
        Assert.Equal(0.9, r.AllyScore, 9);
        Assert.Equal(0.0, r.EnemyScore, 9);
    }
}

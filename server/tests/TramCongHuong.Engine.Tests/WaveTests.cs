using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 7: chuyển đợt.</summary>
public class WaveTests
{
    private static BattleSetup TwoWaves() => SetupW(
        [Hero("a", 0, 1000, 100, 0, 100), Hero("b", 1, 1000, 100, 0, 50)],
        [[Dummy("w1", 0, 1)], [Dummy("w2", 1, 1000)]]);

    [Fact]
    public void Creating_a_battle_emits_start_wave_round_and_turn_events_in_order()
    {
        var sim = new Sim(TwoWaves());
        var types = sim.Start.Select(e => e.GetType()).ToList();
        Assert.Equal(typeof(BattleStartEvent), types[0]);
        Assert.Equal(typeof(WaveStartEvent), types[1]);
        Assert.Equal(typeof(RoundStartEvent), types[2]);
        Assert.Equal(typeof(TurnStartEvent), types[3]);
        Assert.Equal(4, types.Count);
        var start = (BattleStartEvent)sim.Start[0];
        Assert.Equal(2, start.TotalWaves);
        Assert.Equal(["a0", "a1"], start.Allies.Select(u => u.Uid));
        var wave = (WaveStartEvent)sim.Start[1];
        Assert.Equal((1, 2), (wave.Wave, wave.TotalWaves));
        Assert.Equal(["e1"], wave.Units.Select(u => u.Uid));
        Assert.Equal(1, sim.S.Round);
        Assert.Equal(1, sim.S.Wave);
        Assert.Equal(2, sim.S.TotalWaves);
        Assert.Single(sim.S.PendingWaves);
    }

    [Fact]
    public void Clearing_a_wave_ends_the_round_immediately_deploys_the_next_wave_and_starts_a_new_round()
    {
        var sim = new Sim(TwoWaves());
        var ev = sim.Do("basic", 0);
        int ko = ev.IndexOf<KoEvent>();
        int roundEnd = ev.IndexOf<RoundEndEvent>(e => e.Round == 1);
        int waveStart = ev.IndexOf<WaveStartEvent>(e => e.Wave == 2);
        int roundStart = ev.IndexOf<RoundStartEvent>(e => e.Round == 2);
        Assert.True(ko >= 0 && ko < roundEnd && roundEnd < waveStart && waveStart < roundStart, "ko < roundEnd < waveStart < roundStart");
        Assert.DoesNotContain(ev, e => e is BattleEndEvent);
        Assert.Equal(2, sim.S.Round);
        Assert.Equal(2, sim.S.Wave);
        Assert.Empty(sim.S.PendingWaves);
        Assert.Equal("a0", sim.S.ActiveUid);
        // đơn vị địch đã bị loại bị xoá, đơn vị mới có uid tiếp theo
        Assert.DoesNotContain(sim.S.Units, u => u.Uid == "e1");
        var fresh = Assert.Single(sim.S.Units, u => u.Side == Side.Enemy);
        Assert.Equal("e2", fresh.Uid);
        Assert.Equal(1, fresh.Slot);
        var ws = (WaveStartEvent)ev[waveStart];
        Assert.Equal(["e2"], ws.Units.Select(u => u.Uid));
    }

    [Fact]
    public void Units_that_had_not_acted_yet_do_not_act_in_the_cut_short_round()
    {
        var sim = new Sim(TwoWaves());
        var ev = sim.Do("basic", 0);
        Assert.DoesNotContain(ev, e => e is TurnStartEvent { Uid: "a1", Round: 1 });
        var rs = ev.OfType<RoundStartEvent>().Single(e => e.Round == 2);
        Assert.Equal(["a0", "a1", "e2"], rs.Order);
    }

    [Fact]
    public void Energy_statuses_and_cooldowns_carry_over_but_statuses_still_tick_down()
    {
        var sim = new Sim(TwoWaves());
        sim.U("a0").Cooldowns["x"] = 5;
        sim.U("a0").Statuses.Add(Stat(StatusId.DefUp, 3, 30));
        sim.U("a1").Statuses.Add(Stat(StatusId.Corrode, 2, 7));
        sim.S.Sides.Ally.Energy = 4;
        var ev = sim.Do("basic", 0);
        Assert.Equal(5, sim.S.Sides.Ally.Energy);
        Assert.Equal(5, sim.U("a0").Cooldowns["x"]);
        Assert.Equal(2, sim.U("a0").Statuses.Single(s => s.Id == StatusId.DefUp).Remaining); // phần cuối vòng đã chạy
        // corrode của a1 chạy ở "cuối vòng" lúc chuyển đợt
        var d = ev.OfType<DamageEvent>().Single(x => x.Cause == DamageCause.Corrode);
        Assert.Equal(("a1", 7, 993), (d.TargetUid, d.Amount, d.HpAfter));
        Assert.Equal(1, sim.U("a1").Statuses.Single(s => s.Id == StatusId.Corrode).Remaining);
    }

    [Fact]
    public void Battle_continues_until_the_final_wave_is_cleared_and_round_counter_is_not_reset()
    {
        var sim = new Sim(SetupW(
            [Hero("a", 0, 1000, 100, 0, 100)],
            [[Dummy("w1", 0, 1)], [Dummy("w2", 0, 1)], [Dummy("w3", 0, 1)]]));
        sim.Do("basic", 0);
        Assert.Equal((2, 2), (sim.S.Round, sim.S.Wave));
        sim.Do("basic", 0);
        Assert.Equal((3, 3), (sim.S.Round, sim.S.Wave));
        Assert.Equal(BattlePhase.AwaitAction, sim.S.Phase);
        var ev = sim.Do("basic", 0);
        var end = ev.OfType<BattleEndEvent>().Single();
        Assert.Equal(BattleEndReason.EnemiesDefeated, end.Result.Reason);
        Assert.Equal(3, end.Result.Rounds);
        Assert.Equal(["e1", "e2", "e3"], sim.Log.OfType<WaveStartEvent>().SelectMany(w => w.Units.Select(u => u.Uid)));
    }

    [Fact]
    public void Wave_start_passive_fires_for_the_new_wave_with_the_same_ordering()
    {
        var ps = Passive("p", Trig(PassiveTrigger.WaveStart, null, Shield(null, 10, EffectSelector.Self)));
        var w1 = Dummy("sw", 0, 10);
        var w2 = Dummy("sw2", 1, 100) with { Skills = [ps] };
        var sim = new Sim(SetupW([Hero("a", 0)], [[w1], [w2]]));
        Assert.DoesNotContain(sim.Start, e => e is ShieldEvent); // đợt 1 không có nội tại
        var ev = sim.Do("basic", 0);
        int wave = ev.IndexOf<WaveStartEvent>(e => e.Wave == 2);
        int shield = ev.IndexOf<ShieldEvent>();
        int round = ev.IndexOf<RoundStartEvent>(e => e.Round == 2);
        Assert.True(wave >= 0 && shield > wave && shield < round, "waveStart → nội tại waveStart → roundStart");
        var s = ev.OfType<ShieldEvent>().Single();
        Assert.Equal(new ShieldEvent("e2", "e2", 10, 10, ShieldCause.Passive), s);
    }

    [Fact]
    public void Initial_wave_passive_shield_is_applied_in_create_events()
    {
        var ps = Passive("p", Trig(PassiveTrigger.WaveStart, null, Shield(null, 10, EffectSelector.Self)));
        var w1 = Dummy("sw", 0, 100) with { Skills = [ps] };
        var sim = new Sim(SetupW([Hero("a", 0)], [[w1]]));
        int wave = sim.Start.IndexOf<WaveStartEvent>();
        int shield = sim.Start.IndexOf<ShieldEvent>();
        int round = sim.Start.IndexOf<RoundStartEvent>();
        Assert.True(wave < shield && shield < round);
        Assert.Equal(10, sim.U("e1").Shield);
    }

    [Fact]
    public void Wave_cleared_by_end_of_round_corrode_transitions_once_with_a_single_roundEnd()
    {
        var setup = SetupW(
            [Hero("a", 0, 1000, 1, 0, 100, Active("poison", 0, Foe, 0, St(StatusId.Corrode, 3, 30)))],
            [[Dummy("w1", 0, 20)], [Dummy("w2", 1, 1000)]]);
        var sim = new Sim(setup);
        var ev = sim.Do("poison", 0);
        int dot = ev.IndexOf<DamageEvent>(d => d.Cause == DamageCause.Corrode);
        int ko = ev.IndexOf<KoEvent>();
        int roundEnd = ev.IndexOf<RoundEndEvent>();
        int wave = ev.IndexOf<WaveStartEvent>(w => w.Wave == 2);
        int round2 = ev.IndexOf<RoundStartEvent>(r => r.Round == 2);
        Assert.True(0 <= dot && dot < ko && ko < roundEnd && roundEnd < wave && wave < round2, $"{dot} {ko} {roundEnd} {wave} {round2}");
        Assert.Single(ev.OfType<RoundEndEvent>());
        Assert.Equal(2, sim.S.Round);
        Assert.Equal(2, sim.S.Wave);
        Assert.Equal(BattlePhase.AwaitAction, sim.S.Phase);
    }
}

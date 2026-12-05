using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 1: thứ tự lượt.</summary>
public class TurnOrderTests
{
    private static IReadOnlyList<string> OrderOfRound(IEnumerable<BattleEvent> log, int round)
        => log.OfType<RoundStartEvent>().Single(e => e.Round == round).Order;

    [Fact]
    public void Order_is_sorted_by_effective_spd_descending()
    {
        var sim = new Sim(Setup([Hero("h0", 0, spd: 100), Hero("h1", 1, spd: 120)], [Hero("g", 0, spd: 110)]));
        Assert.Equal(["a1", "e1", "a0"], OrderOfRound(sim.Log, 1));
        Assert.Equal(["a1", "e1", "a0"], sim.S.Order);
        Assert.Equal("a1", sim.S.ActiveUid);
    }

    [Fact]
    public void Spd_tie_breaks_by_smaller_slot_then_ally_before_enemy()
    {
        var sim = new Sim(Setup(
            [Hero("h0", 0, spd: 100), Hero("h1", 1, spd: 100)],
            [Hero("g0", 0, spd: 100), Hero("g1", 1, spd: 100)]));
        // slot 0: ally trước enemy; slot 1: ally trước enemy; slot nhỏ trước slot lớn.
        Assert.Equal(["a0", "e1", "a1", "e2"], sim.S.Order);
    }

    [Fact]
    public void Spd_tie_prefers_smaller_slot_even_across_sides()
    {
        // enemy slot 0 phải đi trước ally slot 1 khi cùng SPD
        var sim = new Sim(Setup([Hero("h1", 1, spd: 100)], [Hero("g0", 0, spd: 100)]));
        Assert.Equal(["e1", "a1"], sim.S.Order);
    }

    [Fact]
    public void Higher_spd_in_higher_slot_still_goes_first()
    {
        var sim = new Sim(Setup([Hero("h0", 0, spd: 100), Hero("h2", 2, spd: 101)], [Hero("g", 0, spd: 50)]));
        Assert.Equal(["a2", "a0", "e1"], sim.S.Order);
    }

    [Fact]
    public void Each_unit_takes_at_most_one_turn_per_round()
    {
        var setup = Setup([Hero("h0", 0, 100000, 10, spd: 100), Hero("h1", 1, 100000, 10, spd: 90)],
                [Hero("g0", 0, 100000, 10, spd: 95), Hero("g1", 1, 100000, 10, spd: 85)])
            .WithRules(new BattleRulesPatch { MaxRounds = 5 });
        var run = BattleEngine.RunAutoBattle(setup);
        var turns = run.Events.OfType<TurnStartEvent>().ToList();
        Assert.Equal(20, turns.Count); // 4 đơn vị × 5 vòng, không ai chết/stun
        foreach (var g in turns.GroupBy(t => (t.Round, t.Uid))) Assert.Single(g);
        foreach (var round in Enumerable.Range(1, 5))
        {
            var order = OrderOfRound(run.Events, round);
            Assert.Equal(order.Distinct().Count(), order.Count);
            Assert.Equal(order, turns.Where(t => t.Round == round).Select(t => t.Uid));
        }
    }

    [Fact]
    public void Slow_applied_after_scheduling_only_changes_next_round()
    {
        var sim = new Sim(Setup(
            [Unit("a", 0, 10000, 10, 0, 150, Basic("basic", 1.0, St(StatusId.Slow, 3, 50)))],
            [Hero("fast", 0, 10000, 1, spd: 120), Hero("slow", 1, 10000, 1, spd: 100)]));
        Assert.Equal(["a0", "e1", "e2"], sim.S.Order);
        sim.Do("basic", 0); // làm chậm e1 (SPD hiệu dụng 120 → 60)
        Assert.Equal(60, BattleEngine.EffectiveStats(sim.U("e1")).Spd);
        Assert.Equal(["a0", "e1", "e2"], sim.S.Order); // thứ tự vòng 1 đã chốt
        Assert.Equal("e1", sim.S.ActiveUid);
        sim.Auto(); // e1
        sim.Auto(); // e2 → hết vòng 1
        Assert.Equal(2, sim.S.Round);
        Assert.Equal(["a0", "e2", "e1"], OrderOfRound(sim.Log, 2));
    }

    [Fact]
    public void Unit_removed_before_its_turn_is_skipped()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, spd: 150)],
            [Hero("doomed", 0, 1, 10, spd: 120), Hero("other", 1, 100000, 10, spd: 100)]));
        var ev = sim.Do("basic", 0);
        Assert.Contains(ev, e => e is KoEvent { Uid: "e1" });
        Assert.DoesNotContain(ev, e => e is TurnStartEvent { Uid: "e1" });
        Assert.Equal("e2", sim.S.ActiveUid);
        Assert.Contains("e1", sim.S.Order); // vẫn nằm trong thứ tự nhưng bị bỏ qua
    }

    [Fact]
    public void Stun_skips_the_turn_then_is_consumed()
    {
        var sim = new Sim(Setup(
            [Unit("a", 0, 10000, 10, 0, 150, Basic("basic", 1.0, St(StatusId.Stun, 1)))],
            [Hero("stunned", 0, 10000, 1, spd: 120), Hero("other", 1, 10000, 1, spd: 100)]));
        var ev = sim.Do("basic", 0);
        int skip = ev.IndexOf<TurnSkippedEvent>(e => e.Uid == "e1" && e.Reason == TurnSkipReason.Stun);
        Assert.True(skip >= 0, "thiếu turnSkipped(stun)");
        Assert.IsType<StatusExpiredEvent>(ev[skip + 1]);
        Assert.Equal(new StatusExpiredEvent("e1", StatusId.Stun), ev[skip + 1]);
        Assert.DoesNotContain(ev, e => e is TurnStartEvent { Uid: "e1" });
        Assert.Equal("e2", sim.S.ActiveUid);
        Assert.DoesNotContain(sim.U("e1").Statuses, s => s.Id == StatusId.Stun);
    }

    [Fact]
    public void Stun_does_not_tick_down_with_rounds_and_is_consumed_on_the_next_skipped_turn()
    {
        var sim = new Sim(Setup([Hero("a", 0, 100000, 10, spd: 150), Hero("b", 1, 100000, 10, spd: 100)], [Hero("g", 0, 100000, 10, spd: 50)]));
        sim.Auto(); // a0 đã đi trong vòng 1
        sim.U("a0").Statuses.Add(Stat(StatusId.Stun, 1));
        sim.Auto(); // a1
        var ev = sim.Auto(); // e1 → hết vòng 1
        int roundEnd = ev.IndexOf<RoundEndEvent>(e => e.Round == 1);
        int roundStart = ev.IndexOf<RoundStartEvent>(e => e.Round == 2);
        int expired = ev.IndexOf<StatusExpiredEvent>(e => e.TargetUid == "a0" && e.Status == StatusId.Stun);
        Assert.True(roundEnd >= 0 && roundStart > roundEnd);
        Assert.True(expired > roundStart, "stun không được hết hạn ở cuối vòng");
        Assert.True(ev.IndexOf<TurnSkippedEvent>(e => e.Uid == "a0" && e.Reason == TurnSkipReason.Stun) is var s && s > roundStart && s < expired);
        Assert.Equal("a1", sim.S.ActiveUid);
    }

    [Fact]
    public void Inert_units_skip_their_turn_without_turnStart()
    {
        var sim = new Sim(Setup([Hero("a", 0, spd: 100)], [Dummy("dev", 0, 5000, 0, 50)]));
        Assert.DoesNotContain(sim.Start, e => e is TurnStartEvent { Uid: "e1" });
        var ev = sim.Auto();
        Assert.Contains(ev, e => e is TurnSkippedEvent { Uid: "e1", Reason: TurnSkipReason.Inert });
        Assert.DoesNotContain(ev, e => e is TurnStartEvent { Uid: "e1" });
        Assert.Contains("e1", OrderOfRound(sim.Log, 1)); // inert nằm trong thứ tự
    }

    [Fact]
    public void Upcoming_turns_skip_inert_and_mark_next_round_as_projected()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, spd: 100), Hero("b", 1, spd: 90)],
            [Hero("g", 0, spd: 95), Dummy("dev", 1, 1000, 0, 200)]));
        var up = BattleEngine.GetUpcomingTurns(sim.S, 5);
        Assert.Equal(["a0", "e1", "a1", "a0", "e1"], up.Select(t => t.Uid));
        Assert.Equal([1, 1, 1, 2, 2], up.Select(t => t.Round));
        Assert.Equal([false, false, false, true, true], up.Select(t => t.Projected));
        Assert.Empty(BattleEngine.GetUpcomingTurns(sim.S, 0));
        sim.Auto();
        Assert.Equal(["e1"], BattleEngine.GetUpcomingTurns(sim.S, 1).Select(t => t.Uid));
    }

    [Fact]
    public void Upcoming_turns_skip_dead_units_and_project_with_current_slow()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, spd: 100), Hero("b", 1, spd: 90)],
            [Hero("g", 0, spd: 95), Hero("h", 1, 100000, 10, spd: 10)]));
        sim.U("a0").Statuses.Add(Stat(StatusId.Slow, 3, 50));
        var up = BattleEngine.GetUpcomingTurns(sim.S, 8);
        // vòng 1 giữ nguyên lịch đã chốt (a0 trước), vòng 2 dự đoán với SPD đã bị chậm (a0 = 50)
        Assert.Equal(["a0", "e1", "a1", "e2"], up.Take(4).Select(t => t.Uid));
        Assert.Equal(["e1", "a1", "a0", "e2"], up.Skip(4).Take(4).Select(t => t.Uid));
        Assert.All(up.Skip(4), t => Assert.True(t.Projected));
        sim.Kill(Side.Ally, 1);
        Assert.DoesNotContain(BattleEngine.GetUpcomingTurns(sim.S, 8), t => t.Uid == "a1");
    }
}

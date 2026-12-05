using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 8: giới hạn vòng, điểm HP, surviveRounds.</summary>
public class RoundLimitTests
{
    private static BattleRulesPatch Max(int n) => new() { MaxRounds = n };

    [Fact]
    public void Timeout_with_higher_hp_score_is_a_victory_by_timeoutScore()
    {
        var setup = Setup([Hero("a", 0)], [Dummy("d", 0, 1000)]).WithRules(Max(2));
        var sim = new Sim(setup);
        sim.Do("basic", 0);
        Assert.Equal(BattlePhase.AwaitAction, sim.S.Phase);
        var ev = sim.Do("basic", 0);
        Assert.True(ev.IndexOf<RoundEndEvent>(e => e.Round == 2) < ev.IndexOf<BattleEndEvent>());
        var r = ev.OfType<BattleEndEvent>().Single().Result;
        Assert.Equal(BattleOutcome.Victory, r.Outcome);
        Assert.Equal(BattleEndReason.TimeoutScore, r.Reason);
        Assert.Equal(2, r.Rounds);
        Assert.Equal(1.0, r.AllyScore, 9);
        Assert.Equal(0.8, r.EnemyScore, 9);
        Assert.Equal(BattlePhase.Ended, sim.S.Phase);
    }

    [Fact]
    public void Timeout_with_lower_hp_score_is_a_defeat()
    {
        var setup = Setup([Hero("a", 0, 1000, 10, 0, 100)], [Hero("foe", 0, 1000, 100, 0, 50)]).WithRules(Max(2));
        var run = BattleEngine.RunAutoBattle(setup);
        var r = run.State.Result!;
        Assert.Equal(BattleOutcome.Defeat, r.Outcome);
        Assert.Equal(BattleEndReason.TimeoutScore, r.Reason);
        Assert.Equal(2, r.Rounds);
        Assert.Equal(0.8, r.AllyScore, 9);   // 2 đòn × 100
        Assert.Equal(0.98, r.EnemyScore, 9); // 2 đòn × 10
    }

    [Fact]
    public void Timeout_with_equal_hp_scores_is_a_draw()
    {
        var setup = Setup([Hero("a", 0, 1000, 100, 0, 100)], [Hero("foe", 0, 1000, 100, 0, 50)]).WithRules(Max(2));
        var run = BattleEngine.RunAutoBattle(setup);
        var r = run.State.Result!;
        Assert.Equal(BattleOutcome.Draw, r.Outcome);
        Assert.Equal(BattleEndReason.TimeoutScore, r.Reason);
        Assert.Equal(r.AllyScore, r.EnemyScore, 9);
        Assert.Equal(0.8, r.AllyScore, 9);
    }

    [Fact]
    public void Unspawned_waves_count_as_full_hp_in_the_enemy_score()
    {
        var setup = SetupW([Hero("a", 0)], [[Dummy("w1", 0, 1000)], [Dummy("w2", 0, 1000)], [Dummy("w3", 0, 1000)]]).WithRules(Max(2));
        var sim = new Sim(setup);
        Assert.Equal(3, sim.S.InitialDeployed.Enemy);
        sim.Do("basic", 0);
        var r = sim.Do("basic", 0).OfType<BattleEndEvent>().Single().Result;
        Assert.Equal(BattleEndReason.TimeoutScore, r.Reason);
        Assert.Equal((0.8 + 2) / 3, r.EnemyScore, 9);
        Assert.Equal(BattleOutcome.Victory, r.Outcome);
    }

    [Fact]
    public void Summoned_units_add_to_the_numerator_but_not_to_the_denominator_and_score_is_capped_at_one()
    {
        var sim = new Sim(Setup([Hero("a", 0, 100, 10, 0, 100)], [Dummy("d", 0, 100)]));
        sim.U("a0").Hp = 20; // 0.2
        Assert.Equal(0.2, BattleEngine.ComputeScores(sim.S).Ally, 9);
        sim.S.Units.Add(new BattleUnit { Uid = "s9", DefId = "minion", Side = Side.Ally, Slot = 4, Summoned = true, MaxHp = 100, Hp = 50, Alive = true });
        Assert.Equal(0.7, BattleEngine.ComputeScores(sim.S).Ally, 9); // (0.2 + 0.5) / 1 slot ban đầu
        sim.S.Units.Add(new BattleUnit { Uid = "s10", DefId = "minion", Side = Side.Ally, Slot = 5, Summoned = true, MaxHp = 100, Hp = 100, Alive = true });
        Assert.Equal(1.0, BattleEngine.ComputeScores(sim.S).Ally, 9); // 1.7 → kẹp 1
        Assert.Equal(1.0, BattleEngine.ComputeScores(sim.S).Enemy, 9);
    }

    [Fact]
    public void Dead_units_contribute_zero_to_the_score()
    {
        var sim = new Sim(Setup([Hero("a", 0), Hero("b", 1)], [Dummy("d", 0, 100)]));
        sim.Kill(Side.Ally, 1);
        Assert.Equal(0.5, BattleEngine.ComputeScores(sim.S).Ally, 9);
    }

    [Fact]
    public void Default_round_limit_is_fifteen_rounds()
    {
        var setup = Setup([Hero("a", 0, 1000, 1, 0, 100)], [Dummy("d", 0, 1_000_000)]);
        var run = BattleEngine.RunAutoBattle(setup);
        Assert.Equal(15, run.Actions.Count);
        var r = run.State.Result!;
        Assert.Equal(15, r.Rounds);
        Assert.Equal(BattleEndReason.TimeoutScore, r.Reason);
        Assert.Equal(BattleOutcome.Victory, r.Outcome); // địch mất HP, ta còn nguyên
        Assert.Equal(15, run.Events.OfType<RoundEndEvent>().Count());
        Assert.IsType<BattleEndEvent>(run.Events[^1]);
    }

    [Fact]
    public void SurviveRounds_wins_at_the_end_of_that_round_if_the_allies_have_not_lost()
    {
        var setup = Setup([Hero("a", 0)], [Dummy("d", 0, 1_000_000)]).WithObjective(new ObjectiveDef { SurviveRounds = 3 });
        var sim = new Sim(setup);
        sim.Do("basic", 0);
        sim.Do("basic", 0);
        Assert.Equal(BattlePhase.AwaitAction, sim.S.Phase);
        var ev = sim.Do("basic", 0);
        var r = ev.OfType<BattleEndEvent>().Single().Result;
        Assert.Equal(BattleOutcome.Victory, r.Outcome);
        Assert.Equal(BattleEndReason.Survived, r.Reason);
        Assert.Equal(3, r.Rounds);
        Assert.True(ev.IndexOf<RoundEndEvent>(e => e.Round == 3) < ev.IndexOf<BattleEndEvent>());
    }

    [Fact]
    public void SurviveRounds_is_checked_before_the_round_limit()
    {
        var setup = Setup([Hero("a", 0)], [Dummy("d", 0, 1_000_000)]).WithRules(Max(3)).WithObjective(new ObjectiveDef { SurviveRounds = 3 });
        var run = BattleEngine.RunAutoBattle(setup);
        Assert.Equal(BattleEndReason.Survived, run.State.Result!.Reason);
    }

    [Fact]
    public void SurviveRounds_does_not_save_allies_who_were_already_defeated()
    {
        var setup = Setup([Hero("a", 0, 1, 10, 0, 50)], [Hero("foe", 0, 1000, 100, 0, 200)]).WithObjective(new ObjectiveDef { SurviveRounds = 3 });
        var run = BattleEngine.RunAutoBattle(setup);
        Assert.Equal(BattleOutcome.Defeat, run.State.Result!.Outcome);
        Assert.Equal(BattleEndReason.AlliesDefeated, run.State.Result!.Reason);
        Assert.Equal(1, run.State.Result!.Rounds);
    }

    [Fact]
    public void Clearing_all_enemies_before_the_survive_round_is_still_a_normal_victory()
    {
        var setup = Setup([Hero("a", 0)], [Dummy("d", 0, 10)]).WithObjective(new ObjectiveDef { SurviveRounds = 3 });
        var run = BattleEngine.RunAutoBattle(setup);
        Assert.Equal(BattleEndReason.EnemiesDefeated, run.State.Result!.Reason);
    }
}

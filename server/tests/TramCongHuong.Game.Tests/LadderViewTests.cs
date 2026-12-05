using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class LadderTests
{
    [Fact]
    public void Ladder_sorted_and_player_ranked()
    {
        var p = T.Fresh();
        var ladder = ArenaLadder.Build(p);
        Assert.Equal(GameContent.ArenaBots.Count + 1, ladder.Count);
        Assert.Equal(Enumerable.Range(1, ladder.Count), ladder.Select(e => e.Rank));
        Assert.True(ladder.Zip(ladder.Skip(1)).All(x => x.First.Rating >= x.Second.Rating));
        var me = ladder.Single(e => e.IsPlayer);
        Assert.Equal("player", me.Id);
        Assert.Null(me.NameKey);
        Assert.Equal(GameContent.Balance.Arena.StartRating, me.Rating);
        Assert.Equal(ladder.Count, me.Rank); // 1000 < bot thấp nhất 1050
        Assert.All(ladder.Where(e => !e.IsPlayer), e => Assert.NotNull(e.NameKey));
    }

    [Fact]
    public void Tie_puts_bot_above_player_and_bot_record_is_inverted()
    {
        var p = T.Fresh();
        var bot = GameContent.ArenaBots[1];
        p.Arena.Rating = bot.Rating;
        p.Arena.Wins = 4; p.Arena.Losses = 1;
        p.Arena.Bots[bot.Id] = new BotRecord { Wins = 3, Losses = 2 };
        var ladder = ArenaLadder.Build(p);
        var me = ladder.Single(e => e.IsPlayer);
        var b = ladder.Single(e => e.Id == bot.Id);
        Assert.True(b.Rank < me.Rank);
        Assert.Equal(b.Rank + 1, me.Rank);
        Assert.Equal(2, b.Wins);
        Assert.Equal(3, b.Losses);
        Assert.Equal(4, me.Wins);
        Assert.Equal(1, me.Losses);
        p.Arena.Rating = 5000;
        Assert.Equal(1, ArenaLadder.Build(p).Single(e => e.IsPlayer).Rank);
    }

    [Fact]
    public void Derived_fields()
    {
        var p = T.WithResources(T.Fresh(), 45, 0);
        var d = ProfileDerivedBuilder.Build(p, T.Now);
        Assert.Equal(["ben_day_neo"], d.UnlockedZoneIds);
        Assert.Equal(["z1s1"], d.UnlockedStageIds);
        Assert.Equal("z1s1", d.NextStageId);
        Assert.False(d.CampaignComplete);
        Assert.Equal(new CampaignProgress(0, 12), d.CampaignProgress);
        Assert.Empty(d.AvailableContractIds);
        Assert.Empty(d.UnlockedChallengeIds);
        Assert.False(d.ArenaUnlocked);
        Assert.Equal(3, d.LevelUp.Count);
        Assert.True(d.LevelUp["de_chan"].Ok);
        Assert.Equal(40, d.LevelUp["de_chan"].Cost);
        Assert.Equal(d.TeamPower.Campaign, d.TeamPower.Arena);
        Assert.True(d.TeamPower.Campaign > 0);
        Assert.Equal(GameContent.ArenaBots.Count + 1, d.Ladder.Count);

        var full = T.ClearedUpTo(T.WithResources(T.Fresh(), 0, 0), "z3s4");
        full.Roster["de_chan"].Level = GameContent.Balance.MaxLevel;
        var d2 = ProfileDerivedBuilder.Build(full, T.Now);
        Assert.True(d2.CampaignComplete);
        Assert.Null(d2.NextStageId);
        Assert.Equal(LevelUpBlock.MaxLevel, d2.LevelUp["de_chan"].Reason);
        Assert.Equal(LevelUpBlock.NotEnoughMaterials, d2.LevelUp["tia_noi"].Reason);
        Assert.True(d2.ArenaUnlocked);
        Assert.Equal(GameContent.Challenges.Count, d2.UnlockedChallengeIds.Count);
    }
}

public class BattleViewTests
{
    static BattleState Z1s1()
    {
        var p = T.Fresh();
        var setup = BattleSetupBuilder.Build(p, BattleMode.Stage, "z1s1", p.Formations.Campaign, PolicyId.Reserve, 11);
        return BattleEngine.CreateBattle(setup).State;
    }

    [Fact]
    public void View_of_live_battle()
    {
        var state = Z1s1();
        var v = BattleViewBuilder.Build(state);
        Assert.Equal(state.Rules.MaxRounds, v.MaxRounds);
        Assert.Equal(state.Units.Count, v.Units.Count);
        Assert.Equal(state.ActiveUid, v.ActiveUid);
        Assert.Equal(BattlePhase.AwaitAction, v.Phase);
        Assert.Null(v.Result);
        Assert.Equal(state.Order, v.Order);
        Assert.Equal(BattleEngine.GetUpcomingTurns(state, 8).Count, v.Upcoming.Count);
        Assert.Equal(state.Sides.Ally.Energy, v.Energy.Ally);
        Assert.Equal(state.Rules.EnergyCap, v.EnergyCap);
        Assert.Equal(PolicyId.Reserve, v.Policies.Ally);
        Assert.False(v.FortifyUsed.Ally);
        // đơn vị
        foreach (var u in v.Units)
        {
            var src = state.Units.Single(x => x.Uid == u.Uid);
            var eff = BattleEngine.EffectiveStats(src);
            Assert.Equal((eff.Atk, eff.Def, eff.Spd), (u.Atk, u.Def, u.Spd));
            Assert.Equal(src.Alive && BattleEngine.IsCovered(state, src), u.Covered);
            Assert.Equal(src.Skills.Select(s => s.Id), u.SkillIds);
            Assert.DoesNotContain(src.Skills.Where(s => s.Kind == SkillKind.Passive).Select(s => s.Id), id => u.Cooldowns.ContainsKey(id));
            Assert.Equal(src.Skills.Count(s => s.Kind != SkillKind.Passive), u.Cooldowns.Count);
        }
    }

    [Fact]
    public void Options_have_engine_previews_for_every_target()
    {
        var state = Z1s1();
        var v = BattleViewBuilder.Build(state);
        Assert.NotEmpty(v.Options);
        var engineOptions = BattleEngine.GetSkillOptions(state, state.ActiveUid!);
        Assert.Equal(engineOptions.Select(o => o.Skill.Id), v.Options.Select(o => o.SkillId));
        foreach (var o in v.Options)
        {
            var src = engineOptions.Single(x => x.Skill.Id == o.SkillId);
            Assert.Equal(src.Usable, o.Usable);
            Assert.Equal(src.LockReason, o.LockReason);
            Assert.Equal(src.Targets.Count, o.Targets.Count);
            foreach (var t in o.Targets)
            {
                var expected = BattleEngine.PreviewAction(state, new BattleAction(state.ActiveUid!, o.SkillId, t.Anchor));
                Assert.Equal(expected.Ok, t.Preview.Ok);
                Assert.Equal(expected.Entries.Count, t.Preview.Entries.Count);
                if (o.Usable) Assert.True(t.Preview.Ok);
                else Assert.False(t.Preview.Ok);
            }
        }
        Assert.Contains(v.Options, o => o.Usable && o.Targets.Any(t => t.Preview.Entries.Count > 0));
    }

    [Fact]
    public void Cooldown_counts_rounds_remaining()
    {
        var state = Z1s1();
        var unit = state.Units.First(u => u.Skills.Any(s => s.Kind != SkillKind.Passive));
        var skill = unit.Skills.First(s => s.Kind != SkillKind.Passive);
        unit.Cooldowns[skill.Id] = state.Round + 3;
        var v = BattleViewBuilder.Build(state);
        Assert.Equal(3, v.Units.Single(u => u.Uid == unit.Uid).Cooldowns[skill.Id]);
        unit.Cooldowns[skill.Id] = state.Round - 5;
        Assert.Equal(0, BattleViewBuilder.Build(state).Units.Single(u => u.Uid == unit.Uid).Cooldowns[skill.Id]);
    }

    [Fact]
    public void Ended_battle_has_no_options_and_has_result()
    {
        var p = T.Fresh();
        var setup = BattleSetupBuilder.Build(p, BattleMode.Stage, "z1s1", p.Formations.Campaign, PolicyId.Reserve, 2);
        var end = BattleEngine.RunAutoBattle(setup).State;
        Assert.Equal(BattlePhase.Ended, end.Phase);
        var v = BattleViewBuilder.Build(end);
        Assert.Empty(v.Options);
        Assert.Equal(BattlePhase.Ended, v.Phase);
        Assert.NotNull(v.Result);
        Assert.Empty(v.Upcoming);
        Assert.All(v.Units.Where(u => !u.Alive), u => Assert.False(u.Covered));
    }

    [Fact]
    public void Locked_skill_preview_is_not_ok_and_cooldown_reported()
    {
        var state = Z1s1();
        state.Sides.Ally.Energy = 0;
        var active = state.Units.Single(u => u.Uid == state.ActiveUid);
        Assert.Equal(Side.Ally, active.Side);
        var v = BattleViewBuilder.Build(state);
        var costly = v.Options.FirstOrDefault(o => o.EnergyShort > 0);
        Assert.NotNull(costly);
        Assert.False(costly!.Usable);
        Assert.Equal(LockReason.NotEnoughEnergy, costly.LockReason);
        Assert.All(costly.Targets, t => Assert.False(t.Preview.Ok));
    }
}

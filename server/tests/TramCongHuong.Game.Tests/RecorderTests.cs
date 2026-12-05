using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class RecorderTests
{
    static readonly string[] Trio = ["de_chan", "tia_noi", "va_mach"];

    static RecordResult Rec(Profile p, BattleMode mode, string id, string run, BattleResult r, BattleStats? s = null, bool forfeit = false)
        => BattleRecorder.Record(p, T.Ctx(mode, id, run, forfeit), r, s ?? T.Stats(Trio));

    [Fact]
    public void First_stage_win_grants_first_clear_once()
    {
        var p = T.Fresh();
        var r = Rec(p, BattleMode.Stage, "z1s1", "r1", T.Win(6));
        var stage = GameContent.StageById["z1s1"];
        Assert.False(r.AlreadyRecorded);
        var g = Assert.Single(r.Report.Granted);
        Assert.Equal(GrantKind.FirstClear, g.Kind);
        Assert.Equal("stage:z1s1:first", g.TxId);
        Assert.Equal(stage.FirstClearReward.Materials, r.Profile.Resources.Materials);
        Assert.Equal(stage.FirstClearReward.Tokens, r.Profile.Resources.Tokens);
        Assert.Equal(["canh_vit"], r.Report.UnlockedHeroes);
        Assert.True(r.Profile.Roster.ContainsKey("canh_vit"));
        Assert.Equal(1, r.Profile.Stages["z1s1"].Clears);
        Assert.Equal(6, r.Profile.Stages["z1s1"].BestRounds);
        Assert.Contains("stage:z1s1:first", r.Profile.ClaimedTx);
        Assert.Contains("run:r1:recorded", r.Profile.RecentRunTx);
        // hồ sơ đầu vào không đổi
        Assert.Equal(0, p.Resources.Materials);
        Assert.Empty(p.Stages);
    }

    [Fact]
    public void Same_run_recorded_twice_does_not_double_pay()
    {
        var p = T.Fresh();
        var r1 = Rec(p, BattleMode.Stage, "z1s1", "r1", T.Win());
        var r2 = Rec(r1.Profile, BattleMode.Stage, "z1s1", "r1", T.Win());
        Assert.True(r2.AlreadyRecorded);
        Assert.Same(r1.Profile, r2.Profile);
        Assert.Empty(r2.Report.Granted);
        Assert.Empty(r2.Report.UnlockedHeroes);
        Assert.Equal(0, r2.Report.RatingDelta);
        Assert.Equal(ProfileJson.Serialize(r1.Profile), ProfileJson.Serialize(r2.Profile));
        Assert.Equal(1, r2.Profile.Stats.Battles);
    }

    [Fact]
    public void Replay_win_gets_replay_reward_per_run()
    {
        var stage = GameContent.StageById["z1s1"];
        var p = Rec(T.Fresh(), BattleMode.Stage, "z1s1", "r1", T.Win(8)).Profile;
        int m0 = p.Resources.Materials;
        var r2 = Rec(p, BattleMode.Stage, "z1s1", "r2", T.Win(4));
        var g = Assert.Single(r2.Report.Granted);
        Assert.Equal(GrantKind.Replay, g.Kind);
        Assert.Equal("run:r2:replay", g.TxId);
        Assert.Equal(m0 + stage.ReplayReward.Materials, r2.Profile.Resources.Materials);
        Assert.Equal(2, r2.Profile.Stages["z1s1"].Clears);
        Assert.Equal(4, r2.Profile.Stages["z1s1"].BestRounds);
        var r3 = Rec(r2.Profile, BattleMode.Stage, "z1s1", "r3", T.Win(9));
        Assert.Equal("run:r3:replay", Assert.Single(r3.Report.Granted).TxId);
        Assert.Equal(m0 + 2 * stage.ReplayReward.Materials, r3.Profile.Resources.Materials);
        Assert.Equal(4, r3.Profile.Stages["z1s1"].BestRounds);
        Assert.Empty(r3.Report.UnlockedHeroes);
        Assert.Single(r3.Profile.ClaimedTx.Where(x => x == "stage:z1s1:first"));
    }

    [Theory]
    [InlineData(BattleOutcome.Defeat, false)]
    [InlineData(BattleOutcome.Draw, false)]
    [InlineData(BattleOutcome.Defeat, true)]
    public void Loss_draw_forfeit_give_no_reward(BattleOutcome outcome, bool forfeit)
    {
        var res = outcome == BattleOutcome.Draw ? T.Draw() : T.Loss();
        foreach (var (mode, id) in new[] { (BattleMode.Stage, "z1s1"), (BattleMode.Challenge, "tt_song_sot_1"), (BattleMode.Arena, "bot_bua_ta") })
        {
            var p = T.Fresh();
            var r = Rec(p, mode, id, "r1", res, forfeit: forfeit);
            Assert.Empty(r.Report.Granted);
            Assert.Equal(0, r.Profile.Resources.Materials);
            Assert.Equal(0, r.Profile.Resources.Tokens);
            Assert.Empty(r.Profile.ClaimedTx);
            Assert.Empty(r.Profile.Stages);
            Assert.Empty(r.Profile.Challenges);
            Assert.Equal(forfeit, r.Report.Forfeited);
            Assert.Equal(1, r.Profile.Stats.Battles);
            Assert.Equal(outcome == BattleOutcome.Draw ? 1 : 0, r.Profile.Stats.Draws);
            Assert.Equal(outcome == BattleOutcome.Defeat ? 1 : 0, r.Profile.Stats.Losses);
            Assert.Contains("run:r1:recorded", r.Profile.RecentRunTx);
        }
    }

    [Fact]
    public void Forfeited_victory_flag_still_gives_nothing()
    {
        var r = Rec(T.Fresh(), BattleMode.Stage, "z1s1", "r1", T.Win(), forfeit: true);
        Assert.Empty(r.Report.Granted);
        Assert.Empty(r.Profile.Stages);
    }

    [Fact]
    public void Stats_hero_usage_and_rounds()
    {
        var r = Rec(T.Fresh(), BattleMode.Stage, "z1s1", "r1", T.Win(7), T.Stats("de_chan", "tia_noi"));
        Assert.Equal(1, r.Profile.Stats.Battles);
        Assert.Equal(1, r.Profile.Stats.Wins);
        Assert.Equal(7, r.Profile.Stats.TotalRounds);
        Assert.Equal(1, r.Profile.Stats.HeroUsage["de_chan"]);
        Assert.Equal(1, r.Profile.Stats.HeroUsage["tia_noi"]);
        Assert.False(r.Profile.Stats.HeroUsage.ContainsKey("kep_neo"));
        var r2 = Rec(r.Profile, BattleMode.Stage, "z1s1", "r2", T.Loss(3), T.Stats("de_chan"));
        Assert.Equal(2, r2.Profile.Stats.HeroUsage["de_chan"]);
        Assert.Equal(10, r2.Profile.Stats.TotalRounds);
        Assert.Equal(1, r2.Profile.Stats.Losses);
    }

    [Fact]
    public void Challenge_first_then_replay()
    {
        var c = GameContent.ChallengeById["tt_song_sot_1"];
        var r1 = Rec(T.Fresh(), BattleMode.Challenge, c.Id, "r1", T.Res(BattleOutcome.Victory, BattleEndReason.Survived, 5));
        var g = Assert.Single(r1.Report.Granted);
        Assert.Equal("challenge:tt_song_sot_1:first", g.TxId);
        Assert.Equal(GrantKind.FirstClear, g.Kind);
        Assert.Equal(c.FirstClearReward.Materials, r1.Profile.Resources.Materials);
        Assert.Equal(1, r1.Profile.Challenges[c.Id].Clears);
        var r2 = Rec(r1.Profile, BattleMode.Challenge, c.Id, "r2", T.Res(BattleOutcome.Victory, BattleEndReason.Survived, 5));
        Assert.Equal(GrantKind.Replay, Assert.Single(r2.Report.Granted).Kind);
        Assert.Equal(c.FirstClearReward.Materials + c.ReplayReward.Materials, r2.Profile.Resources.Materials);
        Assert.Equal(2, r2.Profile.Challenges[c.Id].Clears);
        Assert.False(r2.Report.CampaignJustCompleted);
    }

    [Fact]
    public void Arena_rating_rewards_and_records()
    {
        var bot = GameContent.ArenaBotById["bot_bua_ta"];
        var a = GameContent.Balance.Arena;
        var win = T.Win();
        var r1 = Rec(T.Fresh(), BattleMode.Arena, bot.Id, "r1", win);
        Assert.Equal(a.WinDelta, r1.Report.RatingDelta);
        Assert.Equal(a.StartRating + a.WinDelta, r1.Profile.Arena.Rating);
        Assert.Equal(GrantKind.ArenaFirstWin, Assert.Single(r1.Report.Granted).Kind);
        Assert.Equal(bot.FirstWinReward.Materials, r1.Profile.Resources.Materials);
        Assert.Equal(bot.FirstWinReward.Tokens, r1.Profile.Resources.Tokens);
        Assert.Contains("arena:bot_bua_ta:first", r1.Profile.ClaimedTx);
        Assert.Equal(1, r1.Profile.Arena.Wins);
        Assert.Equal(1, r1.Profile.Arena.Bots[bot.Id].Wins);

        var r2 = Rec(r1.Profile, BattleMode.Arena, bot.Id, "r2", win);
        var g = Assert.Single(r2.Report.Granted);
        Assert.Equal(GrantKind.ArenaRepeat, g.Kind);
        Assert.Equal("run:r2:arena", g.TxId);
        Assert.Equal(a.RepeatWinMaterials, g.Reward.Materials);
        Assert.Equal(0, g.Reward.Tokens);
        Assert.Equal(bot.FirstWinReward.Materials + a.RepeatWinMaterials, r2.Profile.Resources.Materials);
        Assert.Equal(bot.FirstWinReward.Tokens, r2.Profile.Resources.Tokens);

        var r3 = Rec(r2.Profile, BattleMode.Arena, bot.Id, "r3", T.Loss());
        Assert.Equal(a.LossDelta, r3.Report.RatingDelta);
        Assert.Empty(r3.Report.Granted);
        Assert.Equal(1, r3.Profile.Arena.Losses);
        Assert.Equal(1, r3.Profile.Arena.Bots[bot.Id].Losses);
        var r4 = Rec(r3.Profile, BattleMode.Arena, bot.Id, "r4", T.Draw());
        Assert.Equal(a.DrawDelta, r4.Report.RatingDelta);
        Assert.Equal(1, r4.Profile.Arena.Draws);
        Assert.Equal(1, r4.Profile.Arena.Bots[bot.Id].Draws);
        var r5 = Rec(r4.Profile, BattleMode.Arena, bot.Id, "r5", T.Win(), forfeit: true);
        Assert.Equal(a.LossDelta, r5.Report.RatingDelta);
        Assert.Equal(2, r5.Profile.Arena.Losses);
    }

    [Fact]
    public void Arena_rating_never_negative_and_delta_is_actual()
    {
        var p = T.Fresh();
        p.Arena.Rating = 5;
        var r = Rec(p, BattleMode.Arena, "bot_bua_ta", "r1", T.Loss());
        Assert.Equal(0, r.Profile.Arena.Rating);
        Assert.Equal(-5, r.Report.RatingDelta);
        var r2 = Rec(r.Profile, BattleMode.Arena, "bot_bua_ta", "r2", T.Loss());
        Assert.Equal(0, r2.Profile.Arena.Rating);
        Assert.Equal(0, r2.Report.RatingDelta);
    }

    [Fact]
    public void Campaign_just_completed_exactly_once()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z3s3");
        var last = GameContent.Stages[^1].Id;
        var early = Rec(p, BattleMode.Stage, "z3s3", "r1", T.Win());
        Assert.False(early.Report.CampaignJustCompleted);
        var r1 = Rec(p, BattleMode.Stage, last, "r2", T.Win());
        Assert.True(r1.Report.CampaignJustCompleted);
        Assert.Equal(GrantKind.FirstClear, Assert.Single(r1.Report.Granted).Kind);
        var r2 = Rec(r1.Profile, BattleMode.Stage, last, "r3", T.Win());
        Assert.False(r2.Report.CampaignJustCompleted);
        Assert.False(Rec(p, BattleMode.Stage, last, "r4", T.Loss()).Report.CampaignJustCompleted);
    }

    [Fact]
    public void Tutorial_transitions_in_recorder()
    {
        var p = T.Fresh();
        Assert.Equal(TutorialStep.Battle, Rec(p, BattleMode.Stage, "z1s1", "r1", T.Loss()).Profile.Tutorial);
        Assert.Equal(TutorialStep.Reward, Rec(p, BattleMode.Stage, "z1s1", "r1", T.Win()).Profile.Tutorial);
        var other = T.Cleared(p, "z1s1");
        other.Tutorial = TutorialStep.Battle;
        Assert.Equal(TutorialStep.Battle, Rec(other, BattleMode.Stage, "z1s2", "r1", T.Win()).Profile.Tutorial);
        foreach (var (mode, id, res) in new[] { (BattleMode.Stage, "z1s2", T.Win()), (BattleMode.Arena, "bot_bua_ta", T.Loss()), (BattleMode.Challenge, "tt_song_sot_1", T.Draw()) })
        {
            var q = T.Cleared(p, "z1s1");
            q.Tutorial = TutorialStep.NextBattle;
            Assert.Equal(TutorialStep.Done, Rec(q, mode, id, "r1", res).Profile.Tutorial);
        }
    }

    [Fact]
    public void Unlocked_heroes_only_when_new()
    {
        var p = T.WithHeroes(T.Fresh(), "canh_vit");
        var r = Rec(p, BattleMode.Stage, "z1s1", "r1", T.Win());
        Assert.Empty(r.Report.UnlockedHeroes);
        var r2 = Rec(T.ClearedUpTo(T.Fresh(), "z1s3"), BattleMode.Stage, "z1s4", "r1", T.Win());
        Assert.Equal(["do_song"], r2.Report.UnlockedHeroes);
    }

    [Fact]
    public void Ring_buffer_trimmed_after_many_runs()
    {
        var p = T.Fresh();
        for (int i = 1; i <= 70; i++) p = Rec(p, BattleMode.Arena, "bot_bua_ta", $"r{i}", T.Win()).Profile;
        Assert.True(p.RecentRunTx.Count <= 64);
        Assert.Contains("run:r70:recorded", p.RecentRunTx);
    }

    [Fact]
    public void Forfeit_result_from_state()
    {
        var p = T.Fresh();
        var state = BattleEngine.CreateBattle(BattleSetupBuilder.Build(p, BattleMode.Stage, "z1s1", p.Formations.Campaign, PolicyId.Reserve, 1)).State;
        var r = BattleRecorder.ForfeitResult(state);
        Assert.Equal(BattleOutcome.Defeat, r.Outcome);
        Assert.Equal(BattleEndReason.AlliesDefeated, r.Reason);
        Assert.Equal(Math.Max(1, state.Round), r.Rounds);
        var (a, e) = BattleEngine.ComputeScores(state);
        Assert.Equal(a, r.AllyScore);
        Assert.Equal(e, r.EnemyScore);
        state.Round = 4;
        Assert.Equal(4, BattleRecorder.ForfeitResult(state).Rounds);
    }

    // ── Giải thích ─────────────────────────────────────────────────────────────────
    static BattleReport Report(BattleResult res, BattleStats? stats = null, bool forfeit = false, BattleMode mode = BattleMode.Stage, string id = "z1s1", Profile? p = null)
        => BattleRecorder.Record(p ?? T.Fresh(), T.Ctx(mode, id, "r1", forfeit), res, stats ?? T.Stats(Trio)).Report;

    [Theory]
    [InlineData(BattleOutcome.Victory, BattleEndReason.EnemiesDefeated, "explain.victory.enemiesDefeated")]
    [InlineData(BattleOutcome.Victory, BattleEndReason.Survived, "explain.victory.survived")]
    [InlineData(BattleOutcome.Victory, BattleEndReason.TimeoutScore, "explain.victory.timeoutScore")]
    [InlineData(BattleOutcome.Defeat, BattleEndReason.AlliesDefeated, "explain.defeat.alliesDefeated")]
    [InlineData(BattleOutcome.Defeat, BattleEndReason.DeviceDestroyed, "explain.defeat.deviceDestroyed")]
    [InlineData(BattleOutcome.Defeat, BattleEndReason.TimeoutScore, "explain.defeat.timeoutScore")]
    [InlineData(BattleOutcome.Draw, BattleEndReason.TimeoutScore, "explain.draw.timeoutScore")]
    public void Explanation_first_line_per_reason(BattleOutcome o, BattleEndReason reason, string key)
    {
        var rep = Report(T.Res(o, reason, 9, 0.834, 0.5));
        Assert.Equal(key, rep.Explanation[0].Key);
        Assert.InRange(rep.Explanation.Count, 1, 3);
        Assert.Equal(["explain.stat.damage", "explain.stat.energy"], rep.Explanation.Skip(1).Select(l => l.Key));
        if (key.EndsWith("timeoutScore"))
        {
            Assert.Equal(83, rep.Explanation[0].Params["allyPct"]);
            Assert.Equal(50, rep.Explanation[0].Params["enemyPct"]);
        }
        else Assert.Equal(9, rep.Explanation[0].Params["rounds"]);
    }

    [Fact]
    public void Forfeit_explanation_and_stat_params()
    {
        var stats = T.Stats(Trio);
        stats.Sides.Ally.DamageDealt = 120; stats.Sides.Ally.DamageTaken = 80;
        stats.Sides.Ally.EnergyGained = 9; stats.Sides.Ally.EnergySpent = 6; stats.Sides.Ally.EnergyWasted = 1;
        stats.Sides.Ally.UnitsLost = 2;
        var rep = Report(T.Loss(3), stats, forfeit: true);
        Assert.Equal("explain.forfeit", rep.Explanation[0].Key);
        Assert.Equal(3, rep.Explanation[0].Params["rounds"]);
        Assert.Equal(120, rep.Explanation[1].Params["dealt"]);
        Assert.Equal(80, rep.Explanation[1].Params["taken"]);
        Assert.Equal(9, rep.Explanation[2].Params["gained"]);
        Assert.Equal(6, rep.Explanation[2].Params["spent"]);
        Assert.Equal(1, rep.Explanation[2].Params["wasted"]);
        var d = Report(T.Loss(4), stats);
        Assert.Equal(2, d.Explanation[0].Params["unitsLost"]);
    }

    static string[] HintKeys(BattleReport r) => r.Hints.Select(h => h.Key).ToArray();

    [Fact]
    public void Hints_always_have_mechanic_and_defeat_when_not_won()
    {
        var stage = GameContent.StageById["z1s1"];
        var win = Report(T.Win());
        Assert.Equal(stage.Hints.MechanicKey, win.Hints[0].Key);
        Assert.DoesNotContain(stage.Hints.DefeatKey, HintKeys(win));
        foreach (var res in new[] { T.Loss(), T.Draw() })
        {
            var h = HintKeys(Report(res));
            Assert.Equal(stage.Hints.MechanicKey, h[0]);
            Assert.Equal(stage.Hints.DefeatKey, h[1]);
        }
        Assert.Equal(stage.Hints.DefeatKey, HintKeys(Report(T.Loss(), forfeit: true))[1]);
        var bot = GameContent.ArenaBotById["bot_bua_ta"];
        Assert.Equal(bot.Hints.MechanicKey, Report(T.Win(), mode: BattleMode.Arena, id: bot.Id).Hints[0].Key);
        var ch = GameContent.ChallengeById["tt_bao_ve_1"];
        Assert.Equal([ch.Hints.MechanicKey, ch.Hints.DefeatKey], HintKeys(Report(T.Loss(), mode: BattleMode.Challenge, id: ch.Id)).Take(2));
    }

    static bool Has(BattleReport r, string key) => HintKeys(r).Contains(key);

    [Fact]
    public void Generic_hints_by_numbers()
    {
        // lãng phí điện
        var s = T.Stats(Trio); s.Sides.Ally.EnergyWasted = 3;
        var r = Report(T.Win(), s);
        Assert.True(Has(r, "hint.generic.energyWasted"));
        Assert.Equal(3, r.Hints.Single(h => h.Key == "hint.generic.energyWasted").Params["wasted"]);
        s.Sides.Ally.EnergyWasted = 2;
        Assert.False(Has(Report(T.Win(), s), "hint.generic.energyWasted"));

        // không dùng kỹ năng
        s = T.Stats(Trio); s.Sides.Ally.SkillsUsed = 0;
        Assert.True(Has(Report(T.Win(5), s), "hint.generic.noSkills"));
        Assert.False(Has(Report(T.Win(1), s), "hint.generic.noSkills"));
        s.Sides.Ally.SkillsUsed = 1;
        Assert.False(Has(Report(T.Win(5), s), "hint.generic.noSkills"));

        // đủ VL để nâng cấp khi thua
        var rich = T.WithResources(T.Fresh(), 40, 0);
        Assert.True(Has(Report(T.Loss(), p: rich), "hint.generic.levelUpAvailable"));
        Assert.True(Has(Report(T.Draw(), p: rich), "hint.generic.levelUpAvailable"));
        Assert.False(Has(Report(T.Win(), p: rich), "hint.generic.levelUpAvailable"));
        Assert.False(Has(Report(T.Loss(), p: T.WithResources(T.Fresh(), 39, 0)), "hint.generic.levelUpAvailable"));
        // hero chưa ra trận không tính
        Assert.False(Has(Report(T.Loss(), T.Stats("ghost_hero"), p: rich), "hint.generic.levelUpAvailable"));

        // địch hồi máu
        s = T.Stats(Trio); s.Sides.Ally.DamageDealt = 100; s.Sides.Enemy.HealingDone = 15;
        r = Report(T.Loss(), s);
        Assert.Equal(15, r.Hints.Single(h => h.Key == "hint.generic.enemyHealing").Params["healed"]);
        s.Sides.Enemy.HealingDone = 14;
        Assert.False(Has(Report(T.Loss(), s), "hint.generic.enemyHealing"));
        s.Sides.Enemy.HealingDone = 50;
        Assert.False(Has(Report(T.Win(), s), "hint.generic.enemyHealing"));
        s.Sides.Ally.DamageDealt = 0; s.Sides.Enemy.HealingDone = 0;
        Assert.False(Has(Report(T.Loss(), s), "hint.generic.enemyHealing"));

        // làm hụt đòn dẫn
        s = T.Stats(Trio); s.Sides.Enemy.Fizzles = 2;
        Assert.Equal(2, Report(T.Win(), s).Hints.Single(h => h.Key == "hint.generic.fizzled").Params["count"]);
        Assert.False(Has(Report(T.Win()), "hint.generic.fizzled"));

        // hết giờ không thắng
        Assert.True(Has(Report(T.Draw()), "hint.generic.timeout"));
        Assert.True(Has(Report(T.Res(BattleOutcome.Defeat, BattleEndReason.TimeoutScore)), "hint.generic.timeout"));
        Assert.False(Has(Report(T.Res(BattleOutcome.Victory, BattleEndReason.TimeoutScore)), "hint.generic.timeout"));

        // mất đơn vị khi thắng
        s = T.Stats(Trio); s.Sides.Ally.UnitsLost = 2;
        Assert.Equal(2, Report(T.Win(), s).Hints.Single(h => h.Key == "hint.generic.unitsLost").Params["count"]);
        s.Sides.Ally.UnitsLost = 1;
        Assert.False(Has(Report(T.Win(), s), "hint.generic.unitsLost"));
        s.Sides.Ally.UnitsLost = 3;
        Assert.False(Has(Report(T.Loss(), s), "hint.generic.unitsLost"));
    }

    [Fact]
    public void Hints_are_capped_and_unique()
    {
        var s = T.Stats(Trio);
        s.Sides.Ally.EnergyWasted = 9; s.Sides.Ally.SkillsUsed = 0; s.Sides.Ally.DamageDealt = 100;
        s.Sides.Enemy.HealingDone = 99; s.Sides.Enemy.Fizzles = 3;
        var r = Report(T.Draw(), s, p: T.WithResources(T.Fresh(), 500, 0));
        Assert.True(r.Hints.Count <= 5);
        Assert.Equal(r.Hints.Count, r.Hints.Select(h => h.Key).Distinct().Count());
    }

    // ── report.json ────────────────────────────────────────────────────────────────
    static Dictionary<string, string> LoadReport()
    {
        var path = Path.Combine(T.RepoRoot(), "locales", "vi", "report.json");
        var node = JsonNode.Parse(File.ReadAllText(path))!.AsObject();
        return node.ToDictionary(kv => kv.Key, kv => (string)kv.Value!);
    }

    [Fact]
    public void Report_json_has_every_key_the_code_can_emit_with_exact_params()
    {
        var json = LoadReport();
        foreach (var (key, provided) in BattleRecorder.ReportKeyParams)
        {
            Assert.True(json.TryGetValue(key, out var text), $"thiếu khoá {key}");
            Assert.False(string.IsNullOrWhiteSpace(text));
            var used = Regex.Matches(text!, @"\{(\w+)\}").Select(m => m.Groups[1].Value).Distinct().ToList();
            foreach (var u in used) Assert.True(provided.Contains(u), $"{key}: tham số {{{u}}} không được mã cung cấp");
        }
        foreach (var key in new[]
        {
            "report.title.victory", "report.title.defeat", "report.title.draw", "report.section.rewards", "report.section.explanation",
            "report.section.hints", "report.grant.firstClear", "report.grant.replay", "report.grant.arenaFirstWin", "report.grant.arenaRepeat",
        })
            Assert.True(json.ContainsKey(key), $"thiếu khoá {key}");
        Assert.All(json.Keys, k => Assert.StartsWith(k.Split('.')[0], k));
    }

    [Fact]
    public void Report_json_covers_keys_actually_generated()
    {
        var json = LoadReport();
        var seen = new HashSet<string>();
        void Collect(BattleReport r)
        {
            foreach (var l in r.Explanation.Concat(r.Hints))
            {
                if (!l.Key.StartsWith("explain.") && !l.Key.StartsWith("hint.generic.")) continue;
                Assert.True(json.ContainsKey(l.Key), l.Key);
                Assert.True(BattleRecorder.ReportKeyParams.ContainsKey(l.Key), $"{l.Key} chưa khai báo trong ReportKeyParams");
                Assert.Equal(BattleRecorder.ReportKeyParams[l.Key].OrderBy(x => x), l.Params.Keys.OrderBy(x => x));
                seen.Add(l.Key);
            }
        }
        var s = T.Stats(Trio);
        s.Sides.Ally.EnergyWasted = 5; s.Sides.Ally.SkillsUsed = 0; s.Sides.Ally.DamageDealt = 100; s.Sides.Enemy.HealingDone = 60;
        s.Sides.Enemy.Fizzles = 1; s.Sides.Ally.UnitsLost = 2;
        var rich = T.WithResources(T.Fresh(), 500, 0);
        foreach (var o in new[] { BattleOutcome.Victory, BattleOutcome.Defeat, BattleOutcome.Draw })
            foreach (var reason in Enum.GetValues<BattleEndReason>())
                foreach (var forfeit in new[] { false, true })
                    foreach (var stats in new[] { s, T.Stats(Trio) })
                        Collect(Report(T.Res(o, reason, 6, 0.4, 0.6), stats, forfeit, p: rich));
        foreach (var key in BattleRecorder.ReportKeyParams.Keys) Assert.Contains(key, seen);
    }
}

using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

public sealed record BattleContext(string BattleId, BattleMode Mode, string ContentId, string RunId, bool Forfeited);

public sealed record RecordResult(Profile Profile, BattleReport Report, bool AlreadyRecorded);

public static class BattleRecorder
{
    /// <summary>Ghi nhận một trận đã kết thúc; idempotent theo `run:&lt;runId&gt;:recorded` (gọi lần hai → AlreadyRecorded,
    /// hồ sơ không đổi, báo cáo không có thưởng).</summary>
    public static RecordResult Record(Profile profile, BattleContext battle, BattleResult result, BattleStats stats)
    {
        var recordedTx = $"run:{battle.RunId}:recorded";
        // Bỏ cuộc luôn là thua, bất kể kết quả truyền vào.
        if (battle.Forfeited && result.Outcome != BattleOutcome.Defeat) result = result with { Outcome = BattleOutcome.Defeat };
        if (WasRecorded(profile, battle.RunId, recordedTx))
            return new RecordResult(profile, BuildReport(profile, battle, result, stats, [], [], 0, false), true);

        var p = ProfileJson.Clone(profile);
        var tutorialBefore = p.Tutorial;
        bool win = result.Outcome == BattleOutcome.Victory && !battle.Forfeited;

        // thống kê
        p.Stats.Battles += 1;
        switch (result.Outcome)
        {
            case BattleOutcome.Victory: p.Stats.Wins += 1; break;
            case BattleOutcome.Defeat: p.Stats.Losses += 1; break;
            default: p.Stats.Draws += 1; break;
        }
        p.Stats.TotalRounds += result.Rounds;
        foreach (var u in stats.Units.Values)
            if (u.Side == Side.Ally && GameContent.HeroById.ContainsKey(u.DefId))
                p.Stats.HeroUsage[u.DefId] = p.Stats.HeroUsage.GetValueOrDefault(u.DefId) + 1;

        var granted = new List<GrantedReward>();
        var unlocked = new List<string>();
        int ratingDelta = 0;
        bool campaignCompleted = false;

        void Pay(string tx, Reward reward, GrantKind kind, RewardScope scope)
        {
            var g = Rewards.Grant(p, tx, reward, scope);
            if (!g.Granted) return;
            p = g.Profile;
            granted.Add(new GrantedReward(tx, kind, reward));
            unlocked.AddRange(g.UnlockedHeroes);
        }

        switch (battle.Mode)
        {
            case BattleMode.Stage when GameContent.StageById.TryGetValue(battle.ContentId, out var stage):
                if (win)
                {
                    var prog = Bump(p.Stages, stage.Id, result.Rounds, out bool firstTime);
                    var firstTx = $"stage:{stage.Id}:first";
                    if (!Rewards.IsClaimed(p, firstTx)) Pay(firstTx, stage.FirstClearReward, GrantKind.FirstClear, RewardScope.Milestone);
                    else Pay($"run:{battle.RunId}:replay", stage.ReplayReward, GrantKind.Replay, RewardScope.Run);
                    campaignCompleted = firstTime && GameContent.Stages.Count > 0 && GameContent.Stages[^1].Id == stage.Id;
                }
                break;

            case BattleMode.Challenge when GameContent.ChallengeById.TryGetValue(battle.ContentId, out var ch):
                if (win)
                {
                    Bump(p.Challenges, ch.Id, result.Rounds, out _);
                    var firstTx = $"challenge:{ch.Id}:first";
                    if (!Rewards.IsClaimed(p, firstTx)) Pay(firstTx, ch.FirstClearReward, GrantKind.FirstClear, RewardScope.Milestone);
                    else Pay($"run:{battle.RunId}:replay", ch.ReplayReward, GrantKind.Replay, RewardScope.Run);
                }
                break;

            case BattleMode.Arena when GameContent.ArenaBotById.TryGetValue(battle.ContentId, out var bot):
            {
                var ab = GameContent.Balance.Arena;
                int delta = result.Outcome switch
                {
                    BattleOutcome.Victory when !battle.Forfeited => ab.WinDelta,
                    BattleOutcome.Draw => ab.DrawDelta,
                    _ => ab.LossDelta,
                };
                int before = p.Arena.Rating;
                p.Arena.Rating = Math.Max(0, before + delta);
                ratingDelta = p.Arena.Rating - before;
                if (!p.Arena.Bots.TryGetValue(bot.Id, out var rec)) p.Arena.Bots[bot.Id] = rec = new BotRecord();
                if (win) { p.Arena.Wins += 1; rec.Wins += 1; }
                else if (result.Outcome == BattleOutcome.Draw && !battle.Forfeited) { p.Arena.Draws += 1; rec.Draws += 1; }
                else { p.Arena.Losses += 1; rec.Losses += 1; }
                if (win)
                {
                    var firstTx = $"arena:{bot.Id}:first";
                    if (!Rewards.IsClaimed(p, firstTx)) Pay(firstTx, bot.FirstWinReward, GrantKind.ArenaFirstWin, RewardScope.Milestone);
                    else Pay($"run:{battle.RunId}:arena", new Reward(ab.RepeatWinMaterials, 0), GrantKind.ArenaRepeat, RewardScope.Run);
                }
                break;
            }
        }

        // hướng dẫn
        if (battle.Mode == BattleMode.Stage && battle.ContentId == "z1s1" && win) Tutorial.AdvanceInPlace(p, TutorialStep.Battle, TutorialStep.Reward);
        if (tutorialBefore == TutorialStep.NextBattle) Tutorial.AdvanceInPlace(p, TutorialStep.NextBattle, TutorialStep.Done);

        p = Rewards.Grant(p, recordedTx, new Reward(), RewardScope.Run).Profile;

        var report = BuildReport(p, battle, result, stats, granted, unlocked.Distinct().ToList(), ratingDelta, campaignCompleted);
        return new RecordResult(p, report, false);
    }

    /// <summary>Đã ghi nhận lượt này chưa. Vòng đệm chỉ giữ 64 giao dịch gần nhất, nên khi đệm đã đầy, một runId có số
    /// thứ tự nhỏ hơn mọi lượt còn trong đệm chắc chắn đã được ghi nhận rồi bị đẩy ra — vẫn coi là đã ghi.</summary>
    static bool WasRecorded(Profile profile, string runId, string recordedTx)
    {
        if (profile.RecentRunTx.Contains(recordedTx)) return true;
        if (profile.RecentRunTx.Count < Profile.RecentRunTxCapacity || Rewards.RunSeq(runId) is not int seq) return false;
        int? oldest = null;
        foreach (var tx in profile.RecentRunTx)
            if (Rewards.RunSeqOfTx(tx) is int s && (oldest is null || s < oldest)) oldest = s;
        return oldest is int o && seq < o;
    }

    static StageProgress Bump(Dictionary<string, StageProgress> dict, string id, int rounds, out bool firstTime)
    {
        if (!dict.TryGetValue(id, out var prog)) dict[id] = prog = new StageProgress();
        firstTime = prog.Clears == 0;
        prog.Clears += 1;
        prog.BestRounds = prog.BestRounds == 0 ? rounds : Math.Min(prog.BestRounds, rounds);
        return prog;
    }

    /// <summary>Kết quả tổng hợp cho trận bị bỏ cuộc: defeat / alliesDefeated, rounds = state.Round, điểm theo state.</summary>
    public static BattleResult ForfeitResult(BattleState state)
    {
        var (ally, enemy) = BattleEngine.ComputeScores(state);
        return new BattleResult
        {
            Outcome = BattleOutcome.Defeat, Reason = BattleEndReason.AlliesDefeated,
            Rounds = Math.Max(1, state.Round), AllyScore = ally, EnemyScore = enemy,
        };
    }

    // ── Báo cáo ────────────────────────────────────────────────────────────────────
    static BattleReport BuildReport(Profile after, BattleContext battle, BattleResult result, BattleStats stats,
        IReadOnlyList<GrantedReward> granted, IReadOnlyList<string> unlocked, int ratingDelta, bool campaignCompleted)
        => new()
        {
            BattleId = battle.BattleId, Mode = battle.Mode, ContentId = battle.ContentId, RunId = battle.RunId,
            Result = result, Stats = stats, Granted = granted, UnlockedHeroes = unlocked, RatingDelta = ratingDelta,
            Forfeited = battle.Forfeited, Explanation = Explain(battle, result, stats), Hints = BuildHints(after, battle, result, stats),
            CampaignJustCompleted = campaignCompleted,
        };

    static int Pct(double score) => (int)Math.Clamp(Math.Round(score * 100, MidpointRounding.AwayFromZero), 0, 100);

    static I18nLine Line(string key, params (string Name, object Value)[] ps)
        => new(key, ps.ToDictionary(x => x.Name, x => x.Value));

    internal static IReadOnlyList<I18nLine> Explain(BattleContext battle, BattleResult result, BattleStats stats)
    {
        var ally = stats.Sides.Ally;
        var scores = new (string, object)[] { ("allyPct", Pct(result.AllyScore)), ("enemyPct", Pct(result.EnemyScore)) };
        I18nLine first;
        if (battle.Forfeited) first = Line("explain.forfeit", ("rounds", result.Rounds));
        else
        {
            first = result.Outcome switch
            {
                BattleOutcome.Victory => result.Reason switch
                {
                    BattleEndReason.Survived => Line("explain.victory.survived", ("rounds", result.Rounds)),
                    BattleEndReason.TimeoutScore => Line("explain.victory.timeoutScore", scores),
                    _ => Line("explain.victory.enemiesDefeated", ("rounds", result.Rounds)),
                },
                BattleOutcome.Draw => Line("explain.draw.timeoutScore", scores),
                _ => result.Reason switch
                {
                    BattleEndReason.DeviceDestroyed => Line("explain.defeat.deviceDestroyed", ("rounds", result.Rounds)),
                    BattleEndReason.TimeoutScore => Line("explain.defeat.timeoutScore", scores),
                    _ => Line("explain.defeat.alliesDefeated", ("rounds", result.Rounds), ("unitsLost", ally.UnitsLost)),
                },
            };
        }
        return
        [
            first,
            Line("explain.stat.damage", ("dealt", ally.DamageDealt), ("taken", ally.DamageTaken)),
            Line("explain.stat.energy", ("gained", ally.EnergyGained), ("spent", ally.EnergySpent), ("wasted", ally.EnergyWasted)),
        ];
    }

    const int MaxHintLines = 5;

    internal static IReadOnlyList<I18nLine> BuildHints(Profile after, BattleContext battle, BattleResult result, BattleStats stats)
    {
        var hints = new List<I18nLine>();
        BattleHints? content = battle.Mode switch
        {
            BattleMode.Stage => GameContent.StageById.GetValueOrDefault(battle.ContentId)?.Hints,
            BattleMode.Challenge => GameContent.ChallengeById.GetValueOrDefault(battle.ContentId)?.Hints,
            BattleMode.Arena => GameContent.ArenaBotById.GetValueOrDefault(battle.ContentId)?.Hints,
            _ => null,
        };
        bool win = result.Outcome == BattleOutcome.Victory && !battle.Forfeited;
        if (content is not null && !string.IsNullOrEmpty(content.MechanicKey)) hints.Add(new I18nLine(content.MechanicKey));
        if (!win && content is not null && !string.IsNullOrEmpty(content.DefeatKey)) hints.Add(new I18nLine(content.DefeatKey));

        var ally = stats.Sides.Ally;
        var enemy = stats.Sides.Enemy;
        var generic = new List<I18nLine>();

        if (!win)
        {
            var fielded = stats.Units.Values.Where(u => u.Side == Side.Ally && after.Roster.ContainsKey(u.DefId)).Select(u => u.DefId);
            if (fielded.Any(id => Roster.GetLevelUpInfo(after, id).Ok)) generic.Add(new I18nLine("hint.generic.levelUpAvailable"));
        }
        if (enemy.Fizzles > 0) generic.Add(Line("hint.generic.fizzled", ("count", enemy.Fizzles)));
        if (!win && enemy.HealingDone > 0 && enemy.HealingDone >= 0.15 * ally.DamageDealt)
            generic.Add(Line("hint.generic.enemyHealing", ("healed", enemy.HealingDone)));
        if (ally.EnergyWasted >= 3) generic.Add(Line("hint.generic.energyWasted", ("wasted", ally.EnergyWasted)));
        if (ally.SkillsUsed == 0 && result.Rounds >= 2) generic.Add(new I18nLine("hint.generic.noSkills"));
        if (!win && result.Outcome != BattleOutcome.Victory && result.Reason == BattleEndReason.TimeoutScore && !battle.Forfeited)
            generic.Add(new I18nLine("hint.generic.timeout"));
        if (win && ally.UnitsLost >= 2) generic.Add(Line("hint.generic.unitsLost", ("count", ally.UnitsLost)));

        foreach (var g in generic)
            if (hints.Count < MaxHintLines) hints.Add(g);
        return hints;
    }

    /// <summary>Mọi khoá i18n do báo cáo có thể sinh ra, kèm danh sách tham số mã cung cấp (dùng cho test đối chiếu report.json).</summary>
    public static IReadOnlyDictionary<string, string[]> ReportKeyParams { get; } = new Dictionary<string, string[]>
    {
        ["explain.victory.enemiesDefeated"] = ["rounds"],
        ["explain.victory.survived"] = ["rounds"],
        ["explain.victory.timeoutScore"] = ["allyPct", "enemyPct"],
        ["explain.defeat.alliesDefeated"] = ["rounds", "unitsLost"],
        ["explain.defeat.deviceDestroyed"] = ["rounds"],
        ["explain.defeat.timeoutScore"] = ["allyPct", "enemyPct"],
        ["explain.draw.timeoutScore"] = ["allyPct", "enemyPct"],
        ["explain.forfeit"] = ["rounds"],
        ["explain.stat.damage"] = ["dealt", "taken"],
        ["explain.stat.energy"] = ["gained", "spent", "wasted"],
        ["hint.generic.energyWasted"] = ["wasted"],
        ["hint.generic.noSkills"] = [],
        ["hint.generic.levelUpAvailable"] = [],
        ["hint.generic.enemyHealing"] = ["healed"],
        ["hint.generic.fizzled"] = ["count"],
        ["hint.generic.timeout"] = [],
        ["hint.generic.unitsLost"] = ["count"],
    };
}

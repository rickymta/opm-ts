using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;
using Xunit.Abstractions;

namespace TramCongHuong.Game.Tests.Balance;

/// <summary>
/// Các khẳng định cân bằng (tất định, seed cố định) trên dữ liệu thật — đổi số trong Content mà phá một trong các
/// điều này thì test đỏ: (a) đội khởi đầu + Cánh Vít qua được khu 1; (b) cả chiến dịch hoàn thành với ≤ 2 lần cày
/// lại mỗi màn; (c) đội cấp 1 không thắng được boss khu 2 và 3; (d) thử thách + bot thắng được với đội cuối, bot
/// đầu thắng được ngay sau khu 1.
/// </summary>
public class BalanceTests(ITestOutputHelper output)
{
    private static BattleResult Fight(Profile profile, BattleMode mode, string contentId, string?[] slots, uint seed)
        => BattleEngine.RunAutoBattle(BattleSetupBuilder.Build(profile, mode, contentId, slots, PolicyId.Reserve, seed)).State.Result!;

    [Fact]
    public void A_Starters_plus_CanhVit_clear_zone_1_with_the_upgrades_earned_on_the_way()
    {
        var sim = new JourneySimulator { Priority = ["de_chan", "va_mach", "tia_noi", "canh_vit"], SignContracts = false };
        Assert.True(sim.RunCampaign(lastStageId: "z1s4"), "Kẹt trong khu 1:\n" + sim.Table());
        output.WriteLine(sim.Table());
        Assert.Equal(["z1s1", "z1s2", "z1s3", "z1s4"], sim.Rows.Select(r => r.StageId));
        Assert.All(sim.Rows, r => Assert.True(r.Replays <= 2, $"{r.StageId} cần {r.Replays} lần cày lại"));
        // Màn hướng dẫn thắng ngay lần đầu với 3 nhân vật khởi đầu cấp 1.
        Assert.Equal(1, sim.Rows[0].Attempts);
        Assert.Contains("canh_vit", sim.Profile.Formations.Campaign);
        Assert.Equal(TutorialStep.Done, sim.Profile.Tutorial);
        Assert.True(Progression.IsStageUnlocked(sim.Profile, "z2s1"));
    }

    [Fact]
    public void B_Full_campaign_is_completable_with_at_most_two_replays_per_stage()
    {
        var sim = new JourneySimulator();
        bool done = sim.RunCampaign();
        output.WriteLine(sim.Table());
        Assert.True(done, "Hành trình bị kẹt:\n" + sim.Table());
        Assert.Equal(GameContent.Stages.Select(s => s.Id), sim.Rows.Select(r => r.StageId));
        Assert.All(sim.Rows, r => Assert.True(r.Replays <= 2, $"{r.StageId} cần {r.Replays} lần cày lại"));
        Assert.True(Progression.IsCampaignComplete(sim.Profile));
        Assert.Null(Progression.NextStageId(sim.Profile));
        // Đủ 5 nhân vật mở thêm: 3 qua thưởng màn, 2 qua hợp đồng.
        Assert.Equal(ContentIds.Heroes.Order(), sim.Profile.Roster.Keys.Order());
        // Không quá dễ: boss cuối không bị hạ trong vài vòng, và đội không còn nguyên vẹn sau mọi trận.
        Assert.True(sim.Rows[^1].Rounds >= 8);
        Assert.Contains(sim.Rows, r => r.AllyScore < 0.7);
    }

    [Theory]
    [InlineData("z2s4")]
    [InlineData("z3s4")]
    public void C_Level_1_teams_cannot_beat_the_zone_2_and_zone_3_bosses(string stageId)
    {
        var starters = ProfileFactory.CreateDefault();
        var everyone = ProfileFactory.CreateDefault();
        foreach (var hero in ContentIds.Heroes) everyone.Roster.TryAdd(hero, new RosterEntry { Level = 1 });
        for (uint seed = 1; seed <= 8; seed++)
        {
            var r1 = Fight(starters, BattleMode.Stage, stageId, JourneySimulator.ChooseFormation(starters, JourneySimulator.CampaignPriority, 6), seed);
            Assert.NotEqual(BattleOutcome.Victory, r1.Outcome);
            var r2 = Fight(everyone, BattleMode.Stage, stageId, JourneySimulator.ChooseFormation(everyone, JourneySimulator.CampaignPriority, 6), seed);
            Assert.NotEqual(BattleOutcome.Victory, r2.Outcome);
        }
    }

    [Fact]
    public void D_Challenges_and_arena_bots_are_beatable_with_the_end_of_campaign_roster()
    {
        var sim = new JourneySimulator();
        Assert.True(sim.RunCampaign(lastStageId: "z1s4"));
        // Giữa khu 1–2: đấu trường đã mở, bot đầu thắng được bằng đội hình đấu trường mặc định (3 nhân vật khởi đầu).
        Assert.True(Progression.IsArenaUnlocked(sim.Profile));
        var firstBot = GameContent.ArenaBots[0];
        var (early, earlyReport) = sim.Play(BattleMode.Arena, firstBot.Id, sim.Profile.Formations.Arena);
        output.WriteLine($"{firstBot.Id} sau khu 1 [{sim.TeamLevels()}]: {early.Outcome}/{early.Reason} vòng {early.Rounds}");
        Assert.Equal(BattleOutcome.Victory, early.Outcome);
        Assert.Contains(earlyReport.Granted, g => g.Kind == GrantKind.ArenaFirstWin);

        // Thông tin (không khẳng định): thử thách khu 1 ngay khi vừa mở, với đội lúc đó.
        foreach (var id in Progression.UnlockedChallengeIds(sim.Profile))
        {
            var ch = GameContent.ChallengeById[id];
            var r = Fight(sim.Profile, BattleMode.Challenge, id, JourneySimulator.ChooseFormation(sim.Profile, JourneySimulator.CampaignPriority, ch.MaxAllyUnits, ch.Device?.Slot), 1);
            output.WriteLine($"{id} ngay khi mở [{sim.TeamLevels()}]: {r.Outcome}/{r.Reason} vòng {r.Rounds} điểm {r.AllyScore:F2}");
        }

        Assert.True(sim.RunCampaign());
        var profile = sim.Profile;
        output.WriteLine("Đội cuối chiến dịch: " + sim.TeamLevels());

        foreach (var challenge in GameContent.Challenges)
        {
            Assert.True(Progression.IsChallengeUnlocked(profile, challenge.Id));
            var slots = JourneySimulator.ChooseFormation(profile, JourneySimulator.CampaignPriority, challenge.MaxAllyUnits, challenge.Device?.Slot);
            for (uint seed = 1; seed <= 5; seed++)
            {
                var r = Fight(profile, BattleMode.Challenge, challenge.Id, slots, seed);
                if (seed == 1) output.WriteLine($"{challenge.Id}: {r.Outcome}/{r.Reason} vòng {r.Rounds} điểm {r.AllyScore:F2}");
                Assert.True(r.Outcome == BattleOutcome.Victory, $"{challenge.Id} seed {seed}: {r.Outcome}/{r.Reason}");
            }
        }

        var arena = JourneySimulator.ChooseFormation(profile, JourneySimulator.ArenaPriority, Formation.MaxUnits(FormationKind.Arena));
        foreach (var bot in GameContent.ArenaBots)
            for (uint seed = 1; seed <= 5; seed++)
            {
                var r = Fight(profile, BattleMode.Arena, bot.Id, arena, seed);
                if (seed == 1) output.WriteLine($"{bot.Id}: {r.Outcome}/{r.Reason} vòng {r.Rounds} điểm {r.AllyScore:F2}");
                Assert.True(r.Outcome == BattleOutcome.Victory, $"{bot.Id} seed {seed}: {r.Outcome}/{r.Reason}");
            }

        // Qua luồng thật: thắng thử thách và bot cấp thưởng lần đầu, bảng xếp hạng đưa người chơi lên trên.
        int rating = profile.Arena.Rating;
        foreach (var bot in GameContent.ArenaBots.Skip(1))
            Assert.Equal(BattleOutcome.Victory, sim.Play(BattleMode.Arena, bot.Id, arena).Result.Outcome);
        Assert.Equal(rating + 3 * GameContent.Balance.Arena.WinDelta, sim.Profile.Arena.Rating);
        Assert.True(ArenaLadder.Build(sim.Profile).Single(e => e.IsPlayer).Rank < GameContent.ArenaBots.Count + 1);
    }

    [Fact]
    public void Simulated_journeys_are_reproducible()
    {
        var a = new JourneySimulator();
        var b = new JourneySimulator();
        a.RunCampaign("z1s4");
        b.RunCampaign("z1s4");
        Assert.Equal(a.Table(), b.Table());
        Assert.Equal(ProfileJson.Serialize(a.Profile), ProfileJson.Serialize(b.Profile));
    }
}

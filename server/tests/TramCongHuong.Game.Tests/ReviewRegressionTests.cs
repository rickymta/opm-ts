using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

/// <summary>Các ca hồi quy từ đợt review độc lập lớp miền (tính bền của hồ sơ và "thưởng đúng một lần").</summary>
public class ReviewRegressionTests
{
    private static readonly BattleResult Win = new() { Outcome = BattleOutcome.Victory, Reason = BattleEndReason.EnemiesDefeated, Rounds = 4, AllyScore = 0.8 };

    [Theory]
    [InlineData("""{"version":2,"version":2}""")]
    [InlineData("""{"version":2,"resources":{"materials":500},"settings":{"muted":true,"muted":false}}""")]
    public void Load_never_throws_and_flags_recovery_when_the_document_cannot_be_read(string json)
    {
        var loaded = ProfileMigrator.Load(json);
        Assert.True(loaded.Recovered);
        Assert.Equal(ProfileJson.Serialize(ProfileFactory.CreateDefault()), ProfileJson.Serialize(loaded.Profile));
    }

    // ── Đọc hồ sơ phải NÓI RÕ kết cục để tầng lưu trữ không ghi đè nhầm dữ liệu còn tốt ──────────────
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("{not json")]
    [InlineData("null")]
    [InlineData("[1,2]")]
    [InlineData("42")]
    [InlineData("{}")]
    [InlineData("""{"version":"2"}""")]
    [InlineData("""{"version":0}""")]
    [InlineData("""{"version":1.5}""")]
    [InlineData("""{"version":2,"version":2}""")]
    [InlineData("""{"version":2,"settings":{"muted":true,"muted":false}}""")]
    public void Read_reports_unreadable_only_when_the_document_itself_cannot_be_read(string? json)
    {
        var read = ProfileMigrator.Read(json);
        Assert.Equal(ProfileReadStatus.Unreadable, read.Status);
        Assert.False(read.IsUsable);
        Assert.Null(read.Profile);
    }

    [Theory]
    [InlineData(Profile.CurrentVersion + 1)]
    [InlineData(999)]
    public void Read_reports_future_version_without_producing_a_replacement_profile(int version)
    {
        var read = ProfileMigrator.Read("{\"version\":" + version + ",\"resources\":{\"materials\":777,\"tokens\":9},\"somethingNew\":{\"a\":1}}");
        Assert.Equal(ProfileReadStatus.FutureVersion, read.Status);
        Assert.Equal(version, read.FoundVersion);
        Assert.False(read.IsUsable);
        Assert.Null(read.Profile);
    }

    [Theory]
    [InlineData("""{"version":4,"resources":{"materials":500,"tokens":2}}""", ProfileReadStatus.Ok, null)]
    [InlineData("""{"version":3,"resources":{"materials":500,"tokens":2}}""", ProfileReadStatus.Migrated, 3)]
    [InlineData("""{"version":2,"resources":{"materials":500,"tokens":2}}""", ProfileReadStatus.Migrated, 2)]
    [InlineData("""{"version":1,"policy":"fortify","resources":{"materials":500,"tokens":2}}""", ProfileReadStatus.Migrated, 1)]
    public void Read_reports_ok_and_migrated(string json, ProfileReadStatus expected, int? migratedFrom)
    {
        var read = ProfileMigrator.Read(json);
        Assert.Equal(expected, read.Status);
        Assert.True(read.IsUsable);
        Assert.Equal(migratedFrom, read.MigratedFromVersion);
        Assert.Equal(500, read.Profile!.Resources.Materials);
        Assert.Equal(Profile.CurrentVersion, read.Profile.Version);
    }

    [Theory]
    [InlineData("""{"version":4,"resources":{"materials":500}}""")]
    [InlineData("""{"version":3,"resources":{"materials":500}}""")]
    [InlineData("""{"version":2,"resources":{"materials":500}}""")]
    [InlineData("""{"version":1,"resources":{"materials":500}}""")]
    public void Read_reports_sanitize_failure_as_a_code_error_not_as_bad_data(string json)
    {
        var boom = new InvalidOperationException("lỗi giả lập trong sanitize");
        var read = ProfileMigrator.Read(json, _ => throw boom);
        Assert.Equal(ProfileReadStatus.SanitizeFailed, read.Status);
        Assert.Same(boom, read.Error);
        Assert.False(read.IsUsable);
        Assert.Null(read.Profile);
    }

    [Fact]
    public void Sanitize_keeps_the_run_counter_ahead_of_recorded_runs_so_a_win_is_never_swallowed()
    {
        var profile = ProfileMigrator.Load("""{"version":2,"recentRunTx":["run:r1:recorded","run:r7:replay"]}""").Profile;
        Assert.Equal(8, profile.NextRunSeq);
        var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
        Assert.Equal("r8", plan.RunId);
        var rec = BattleRecorder.Record(plan.Profile, new BattleContext("b", BattleMode.Stage, "z1s1", plan.RunId, false), Win, new BattleStats());
        Assert.False(rec.AlreadyRecorded);
        Assert.Single(rec.Report.Granted);
    }

    [Fact]
    public void Sanitize_clamps_the_run_counter_so_it_cannot_overflow()
    {
        var profile = ProfileMigrator.Load("""{"version":2,"nextRunSeq":1e300}""").Profile;
        Assert.InRange(profile.NextRunSeq, 1, 999_999_999);
        var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
        Assert.True(plan.Profile.NextRunSeq > 0);
    }

    [Fact]
    public void Sanitize_restores_milestone_claims_from_progress_so_first_clear_rewards_are_never_paid_twice()
    {
        var json = """{"version":2,"stages":{"z1s1":{"clears":3,"bestRounds":4}},"challenges":{"tt_song_sot_1":{"clears":1,"bestRounds":5}},"contracts":["hd_diem_neo"],"arena":{"rating":1000,"bots":{"bot_bua_ta":{"wins":2,"losses":0,"draws":0}}},"claimedTx":{}}""";
        var profile = ProfileMigrator.Load(json).Profile;
        Assert.Contains("stage:z1s1:first", profile.ClaimedTx);
        Assert.Contains("challenge:tt_song_sot_1:first", profile.ClaimedTx);
        Assert.Contains("contract:hd_diem_neo", profile.ClaimedTx);
        Assert.Contains("arena:bot_bua_ta:first", profile.ClaimedTx);

        var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
        var rec = BattleRecorder.Record(plan.Profile, new BattleContext("b", BattleMode.Stage, "z1s1", plan.RunId, false), Win, new BattleStats());
        Assert.Equal(GrantKind.Replay, Assert.Single(rec.Report.Granted).Kind);
        Assert.Empty(rec.Report.UnlockedHeroes);
    }

    [Fact]
    public void Roster_entries_that_are_not_objects_do_not_grant_heroes()
    {
        var profile = ProfileMigrator.Load("""{"version":2,"roster":{"khoan_tang":7,"do_song":null,"canh_vit":{"level":3}}}""").Profile;
        Assert.DoesNotContain("khoan_tang", profile.Roster.Keys);
        Assert.DoesNotContain("do_song", profile.Roster.Keys);
        Assert.Equal(3, profile.Roster["canh_vit"].Level);
        Assert.All(ContentIds.StarterHeroes, h => Assert.Contains(h, profile.Roster.Keys));
    }

    [Fact]
    public void Record_stays_idempotent_after_the_run_has_been_evicted_from_the_ring_buffer()
    {
        var profile = ProfileFactory.CreateDefault();
        var runIds = new List<string>();
        for (int i = 0; i < 45; i++)
        {
            var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
            runIds.Add(plan.RunId);
            profile = BattleRecorder.Record(plan.Profile, new BattleContext($"b{i}", BattleMode.Stage, "z1s1", plan.RunId, false), Win, new BattleStats()).Profile;
        }
        Assert.Equal(Profile.RecentRunTxCapacity, profile.RecentRunTx.Count);
        Assert.DoesNotContain($"run:{runIds[1]}:recorded", profile.RecentRunTx); // đã bị đẩy khỏi vòng đệm
        var again = BattleRecorder.Record(profile, new BattleContext("b1", BattleMode.Stage, "z1s1", runIds[1], false), Win, new BattleStats());
        Assert.True(again.AlreadyRecorded);
        Assert.Empty(again.Report.Granted);
        Assert.Equal(ProfileJson.Serialize(profile), ProfileJson.Serialize(again.Profile));
    }

    [Fact]
    public void RewardSeen_skips_the_recruit_step_when_CanhVit_is_already_in_the_campaign_team()
    {
        var profile = ProfileFactory.CreateDefault();
        var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
        profile = BattleRecorder.Record(plan.Profile, new BattleContext("b", BattleMode.Stage, "z1s1", plan.RunId, false), Win, new BattleStats()).Profile;
        Assert.Equal(TutorialStep.Reward, profile.Tutorial);
        profile = Formation.Set(profile, FormationKind.Campaign, [null, "de_chan", "canh_vit", "tia_noi", null, "va_mach"]);
        Assert.Equal(TutorialStep.Reward, profile.Tutorial);
        Assert.Equal(TutorialStep.LevelUp, Tutorial.RewardSeen(profile).Tutorial);
    }

    [Fact]
    public void A_forfeit_is_always_a_loss_even_if_the_caller_passes_another_outcome()
    {
        var profile = ProfileFactory.CreateDefault();
        var plan = BattleSetupBuilder.Start(profile, BattleMode.Stage, "z1s1", profile.Formations.Campaign, PolicyId.Reserve, "t");
        var rec = BattleRecorder.Record(plan.Profile, new BattleContext("b", BattleMode.Stage, "z1s1", plan.RunId, Forfeited: true), Win, new BattleStats());
        Assert.Equal(BattleOutcome.Defeat, rec.Report.Result.Outcome);
        Assert.Empty(rec.Report.Granted);
        Assert.Equal(1, rec.Profile.Stats.Losses);
        Assert.Equal(0, rec.Profile.Stats.Wins);
        Assert.False(Progression.IsStageCleared(rec.Profile, "z1s1"));
    }
}

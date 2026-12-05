using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class RewardsTests
{
    [Theory]
    [InlineData(RewardScope.Milestone)]
    [InlineData(RewardScope.Run)]
    public void Grant_is_idempotent(RewardScope scope)
    {
        var p = T.Fresh();
        var r = new Reward(100, 2, "canh_vit");
        var g1 = Rewards.Grant(p, "tx:a", r, scope);
        Assert.True(g1.Granted);
        Assert.Equal(["canh_vit"], g1.UnlockedHeroes);
        Assert.Equal(100, g1.Profile.Resources.Materials);
        Assert.Equal(2, g1.Profile.Resources.Tokens);
        Assert.Equal(1, g1.Profile.Roster["canh_vit"].Level);
        Assert.True(Rewards.IsClaimed(g1.Profile, "tx:a"));
        Assert.Equal(0, p.Resources.Materials); // đầu vào không đổi
        var g2 = Rewards.Grant(g1.Profile, "tx:a", r, scope);
        Assert.False(g2.Granted);
        Assert.Same(g1.Profile, g2.Profile);
        Assert.Empty(g2.UnlockedHeroes);
        Assert.Equal(100, g2.Profile.Resources.Materials);
    }

    [Fact]
    public void Grant_scope_decides_list_and_hero_not_unlocked_twice()
    {
        var p = T.WithHeroes(T.Fresh(), "canh_vit");
        p.Roster["canh_vit"].Level = 5;
        var m = Rewards.Grant(p, "stage:x:first", new Reward(1, 0, "canh_vit"), RewardScope.Milestone);
        Assert.Contains("stage:x:first", m.Profile.ClaimedTx);
        Assert.Empty(m.Profile.RecentRunTx);
        Assert.Empty(m.UnlockedHeroes);
        Assert.Equal(5, m.Profile.Roster["canh_vit"].Level);
        var r = Rewards.Grant(p, "run:r1:replay", new Reward(1, 0), RewardScope.Run);
        Assert.Contains("run:r1:replay", r.Profile.RecentRunTx);
        Assert.Empty(r.Profile.ClaimedTx);
    }

    [Fact]
    public void Run_ring_buffer_keeps_newest_64()
    {
        var p = T.Fresh();
        for (int i = 0; i < 70; i++) p = Rewards.Grant(p, $"run:r{i}:recorded", new Reward(), RewardScope.Run).Profile;
        Assert.Equal(64, p.RecentRunTx.Count);
        Assert.Equal("run:r6:recorded", p.RecentRunTx[0]);
        Assert.Equal("run:r69:recorded", p.RecentRunTx[^1]);
        Assert.False(Rewards.IsClaimed(p, "run:r0:recorded"));
    }

    [Fact]
    public void Materials_cap_at_limit()
    {
        var p = T.WithResources(T.Fresh(), 999_999_990, 0);
        Assert.Equal(999_999_999, Rewards.Grant(p, "t", new Reward(500, 0), RewardScope.Run).Profile.Resources.Materials);
    }
}

public class ProgressionTests
{
    [Fact]
    public void Stages_unlock_in_order()
    {
        var p = T.Fresh();
        Assert.Equal(["z1s1"], Progression.UnlockedStageIds(p));
        Assert.Equal("z1s1", Progression.NextStageId(p));
        Assert.Equal(["ben_day_neo"], Progression.UnlockedZoneIds(p));
        Assert.False(Progression.IsStageUnlocked(p, "z1s2"));
        Assert.False(Progression.IsStageUnlocked(p, "nope"));
        p = T.Cleared(p, "z1s1");
        Assert.True(Progression.IsStageUnlocked(p, "z1s2"));
        Assert.False(Progression.IsStageUnlocked(p, "z1s3"));
        Assert.Equal("z1s2", Progression.NextStageId(p));
        Assert.Equal(new CampaignProgress(1, 12), Progression.CampaignProgress(p));
    }

    [Fact]
    public void Zone_opens_with_first_stage_of_zone()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z1s4");
        Assert.Equal(["ben_day_neo", "vuon_noi"], Progression.UnlockedZoneIds(p));
        Assert.Contains("z2s1", Progression.UnlockedStageIds(p));
        Assert.Equal("z2s1", Progression.NextStageId(p));
        p = T.ClearedUpTo(T.Fresh(), "z2s4");
        Assert.Equal(3, Progression.UnlockedZoneIds(p).Count);
    }

    [Fact]
    public void Campaign_complete()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z3s4");
        Assert.True(Progression.IsCampaignComplete(p));
        Assert.Null(Progression.NextStageId(p));
        Assert.Equal(new CampaignProgress(12, 12), Progression.CampaignProgress(p));
        Assert.False(Progression.IsCampaignComplete(T.ClearedUpTo(T.Fresh(), "z3s3")));
    }

    [Fact]
    public void Contracts_challenges_arena()
    {
        var p = T.Fresh();
        Assert.Empty(Progression.AvailableContractIds(p));
        Assert.Empty(Progression.UnlockedChallengeIds(p));
        Assert.False(Progression.IsArenaUnlocked(p));
        p = T.ClearedUpTo(p, "z1s2");
        Assert.True(Progression.IsArenaUnlocked(p));
        Assert.Equal(["hd_diem_neo"], Progression.AvailableContractIds(p));
        p = T.ClearedUpTo(p, "z1s3");
        Assert.Equal(["tt_song_sot_1"], Progression.UnlockedChallengeIds(p));
        Assert.True(Progression.IsChallengeUnlocked(p, "tt_song_sot_1"));
        Assert.False(Progression.IsChallengeUnlocked(p, "tt_bao_ve_1"));
        Assert.False(Progression.IsChallengeUnlocked(p, "nope"));
        p = T.ClearedUpTo(T.WithResources(p, 0, 9), "z2s1");
        p = Roster.SignContract(p, "hd_diem_neo");
        Assert.Equal(["hd_mu_suong"], Progression.AvailableContractIds(p));
    }
}

public class RosterTests
{
    [Fact]
    public void LevelUp_info_and_cost()
    {
        var p = T.WithResources(T.Fresh(), 39, 0);
        Assert.Equal(new LevelUpInfo(40, false, LevelUpBlock.NotEnoughMaterials), Roster.GetLevelUpInfo(p, "de_chan"));
        p = T.WithResources(p, 40, 0);
        Assert.Equal(new LevelUpInfo(40, true, null), Roster.GetLevelUpInfo(p, "de_chan"));
        var q = Roster.LevelUp(p, "de_chan");
        Assert.Equal(2, q.Roster["de_chan"].Level);
        Assert.Equal(0, q.Resources.Materials);
        Assert.Equal(1, p.Roster["de_chan"].Level);
        Assert.Equal(60, Roster.GetLevelUpInfo(q, "de_chan").Cost);
    }

    [Fact]
    public void LevelUp_max_not_enough_not_owned()
    {
        var p = T.WithResources(T.Fresh(), 5000, 0);
        p.Roster["de_chan"].Level = GameContent.Balance.MaxLevel;
        Assert.Equal(new LevelUpInfo(null, false, LevelUpBlock.MaxLevel), Roster.GetLevelUpInfo(p, "de_chan"));
        Assert.Equal(GameErrorCode.MaxLevel, Assert.Throws<GameException>(() => Roster.LevelUp(p, "de_chan")).Code);
        Assert.Equal(GameErrorCode.NotEnoughMaterials, Assert.Throws<GameException>(() => Roster.LevelUp(T.Fresh(), "tia_noi")).Code);
        Assert.Equal(GameErrorCode.NotOwned, Assert.Throws<GameException>(() => Roster.LevelUp(p, "canh_vit")).Code);
        Assert.Equal(GameErrorCode.NotOwned, Assert.Throws<GameException>(() => Roster.GetLevelUpInfo(p, "canh_vit")).Code);
    }

    [Fact]
    public void LevelUp_costs_follow_balance_table()
    {
        var p = T.WithResources(T.Fresh(), 100000, 0);
        for (int lv = 1; lv < GameContent.Balance.MaxLevel; lv++)
        {
            int before = p.Resources.Materials;
            p = Roster.LevelUp(p, "va_mach");
            Assert.Equal(GameContent.Balance.LevelUpCost[lv], before - p.Resources.Materials);
        }
        Assert.Equal(GameContent.Balance.MaxLevel, p.Roster["va_mach"].Level);
    }

    [Fact]
    public void SignContract_success_and_every_error()
    {
        var p = T.WithResources(T.ClearedUpTo(T.Fresh(), "z1s2"), 0, 4);
        var q = Roster.SignContract(p, "hd_diem_neo");
        Assert.Equal(1, q.Resources.Tokens);
        Assert.Equal(1, q.Roster["diem_neo"].Level);
        Assert.Contains("hd_diem_neo", q.Contracts);
        Assert.Contains("contract:hd_diem_neo", q.ClaimedTx);
        Assert.Empty(p.Contracts);
        Assert.Equal(GameErrorCode.AlreadySigned, Assert.Throws<GameException>(() => Roster.SignContract(q, "hd_diem_neo")).Code);
        Assert.Equal(GameErrorCode.NotFound, Assert.Throws<GameException>(() => Roster.SignContract(p, "zzz")).Code);
        Assert.Equal(GameErrorCode.Locked, Assert.Throws<GameException>(() => Roster.SignContract(p, "hd_mu_suong")).Code);
        var poor = T.WithResources(p, 0, 2);
        Assert.Equal(GameErrorCode.NotEnoughTokens, Assert.Throws<GameException>(() => Roster.SignContract(poor, "hd_diem_neo")).Code);
        // thẻ đủ nhưng chưa qua màn yêu cầu → Locked đứng trước
        var locked = T.WithResources(T.Fresh(), 0, 99);
        Assert.Equal(GameErrorCode.Locked, Assert.Throws<GameException>(() => Roster.SignContract(locked, "hd_diem_neo")).Code);
    }

    [Fact]
    public void TeamPower_formula()
    {
        var p = T.Fresh();
        int expected = 0;
        foreach (var id in new[] { "de_chan", "tia_noi", "va_mach" })
        {
            var b = GameContent.HeroById[id].BaseStats;
            expected += (int)Math.Round(b.Hp * 0.2 + b.Atk * 2 + b.Def * 1.2 + b.Spd * 0.5, MidpointRounding.AwayFromZero);
        }
        Assert.Equal(expected, Roster.TeamPower(p, p.Formations.Campaign));
        Assert.Equal(0, Roster.TeamPower(p, new string?[6]));
        Assert.Equal(0, Roster.TeamPower(p, T.Team((0, "canh_vit")))); // chưa sở hữu
        p.Roster["de_chan"].Level = 5;
        Assert.True(Roster.TeamPower(p, p.Formations.Campaign) > expected);
    }
}

public class FormationTests
{
    static IReadOnlyList<FormationErrorCode> V(Profile p, IReadOnlyList<string?>? s, int max = 6, params int[] blocked)
        => Formation.Validate(p, s, max, blocked.Length == 0 ? null : blocked);

    [Fact]
    public void Validate_each_code()
    {
        var p = T.Fresh();
        Assert.Empty(V(p, T.Default));
        Assert.Equal([FormationErrorCode.InvalidSlot], V(p, null));
        Assert.Equal([FormationErrorCode.InvalidSlot], V(p, ["de_chan", null]));
        Assert.Equal([FormationErrorCode.InvalidSlot], V(p, new string?[7]));
        Assert.Equal([FormationErrorCode.NotOwned], V(p, T.Team((0, "canh_vit"), (1, "de_chan"))));
        Assert.Equal([FormationErrorCode.NotOwned], V(p, T.Team((0, "ghost"), (1, "de_chan"))));
        Assert.Equal([FormationErrorCode.DuplicateHero], V(p, T.Team((0, "de_chan"), (1, "de_chan"))));
        Assert.Equal([FormationErrorCode.TooManyUnits], V(p, T.Default, 2));
        Assert.Equal([FormationErrorCode.EmptyTeam], V(p, new string?[6]));
        Assert.Equal([FormationErrorCode.SlotBlocked], V(p, T.Team((4, "de_chan")), 6, 4));
        Assert.Empty(V(p, T.Default, 6, 4));
    }

    [Fact]
    public void Validate_reports_multiple_codes_once()
    {
        var p = T.Fresh();
        var codes = V(p, T.Team((0, "de_chan"), (1, "de_chan"), (2, "de_chan"), (3, "canh_vit"), (4, "canh_vit")), 2, 4);
        Assert.Equal(
            [FormationErrorCode.NotOwned, FormationErrorCode.DuplicateHero, FormationErrorCode.TooManyUnits, FormationErrorCode.SlotBlocked],
            codes);
    }

    [Fact]
    public void MaxUnits_per_kind()
    {
        Assert.Equal(6, Formation.MaxUnits(FormationKind.Campaign));
        Assert.Equal(3, Formation.MaxUnits(FormationKind.Arena));
    }

    [Fact]
    public void Set_saves_or_throws_with_codes()
    {
        var p = T.Fresh();
        var team = T.Team((0, "va_mach"), (2, "de_chan"));
        var q = Formation.Set(p, FormationKind.Campaign, team);
        Assert.Equal(team, q.Formations.Campaign);
        Assert.Equal(T.Default, p.Formations.Campaign);
        Assert.Equal(T.Default, q.Formations.Arena);
        var ex = Assert.Throws<GameException>(() => Formation.Set(p, FormationKind.Arena, T.Team((0, "de_chan"), (1, "tia_noi"), (2, "va_mach"), (3, "de_chan"))));
        Assert.Equal(GameErrorCode.FormationInvalid, ex.Code);
        Assert.Contains(FormationErrorCode.TooManyUnits, ex.FormationCodes!);
        Assert.Contains(FormationErrorCode.DuplicateHero, ex.FormationCodes!);
        Assert.Throws<GameException>(() => Formation.Set(p, FormationKind.Campaign, null));
    }

    [Fact]
    public void Set_advances_tutorial_when_canh_vit_in_campaign_team()
    {
        var p = T.WithHeroes(T.Fresh(), "canh_vit");
        p.Tutorial = TutorialStep.Recruit;
        Assert.Equal(TutorialStep.Recruit, Formation.Set(p, FormationKind.Campaign, T.Default).Tutorial);
        Assert.Equal(TutorialStep.Recruit, Formation.Set(p, FormationKind.Arena, T.Team((0, "canh_vit"))).Tutorial);
        Assert.Equal(TutorialStep.LevelUp, Formation.Set(p, FormationKind.Campaign, T.Team((0, "canh_vit"), (1, "de_chan"))).Tutorial);
    }

    [Fact]
    public void SetPolicy_changes_one_mode()
    {
        var p = T.Fresh();
        var q = Formation.SetPolicy(p, FormationKind.Arena, PolicyId.Fortify);
        Assert.Equal(PolicyId.Fortify, q.Policies.Arena);
        Assert.Equal(PolicyId.Reserve, q.Policies.Campaign);
        Assert.Equal(PolicyId.Reserve, p.Policies.Arena);
    }
}

public class TutorialTests
{
    [Fact]
    public void Wrong_step_returns_same_profile()
    {
        var p = T.Fresh();
        Assert.Same(p, Tutorial.RewardSeen(p));
        p.Tutorial = TutorialStep.Done;
        p.Onboarding = OnboardingStep.Faction; // v3: bỏ qua khi chưa có phe dừng ở bước chọn phe
        Assert.Same(p, Tutorial.Skip(p));
        Assert.Same(p, Tutorial.RewardSeen(p));
    }

    [Fact]
    public void Skip_from_every_step()
    {
        foreach (var step in Enum.GetValues<TutorialStep>())
        {
            var p = T.Fresh();
            p.Tutorial = step;
            Assert.Equal(TutorialStep.Done, Tutorial.Skip(p).Tutorial);
            Assert.Equal(step, p.Tutorial);
        }
    }

    [Fact]
    public void Full_flow_battle_to_done()
    {
        var p = T.Fresh();
        var plan = BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s1", p.Formations.Campaign, PolicyId.Reserve, "salt");
        p = plan.Profile;
        Assert.Equal(TutorialStep.Battle, p.Tutorial);
        var rec = BattleRecorder.Record(p, T.Ctx(BattleMode.Stage, "z1s1", plan.RunId), T.Win(), T.Stats("de_chan", "tia_noi", "va_mach"));
        p = rec.Profile;
        Assert.Equal(TutorialStep.Reward, p.Tutorial);
        Assert.Equal(["canh_vit"], rec.Report.UnlockedHeroes);
        p = Tutorial.RewardSeen(p);
        Assert.Equal(TutorialStep.Recruit, p.Tutorial);
        p = Formation.Set(p, FormationKind.Campaign, T.Team((0, "canh_vit"), (1, "de_chan"), (3, "tia_noi"), (5, "va_mach")));
        Assert.Equal(TutorialStep.LevelUp, p.Tutorial);
        p = Roster.LevelUp(T.WithResources(p, 500, 0), "de_chan");
        Assert.Equal(TutorialStep.NextBattle, p.Tutorial);
        var plan2 = BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s2", p.Formations.Campaign, PolicyId.Reserve, "salt");
        Assert.Equal(TutorialStep.NextBattle, plan2.Profile.Tutorial);
        var rec2 = BattleRecorder.Record(plan2.Profile, T.Ctx(BattleMode.Stage, "z1s2", plan2.RunId), T.Loss(), T.Stats("de_chan"));
        Assert.Equal(TutorialStep.Done, rec2.Profile.Tutorial);
    }

    [Fact]
    public void Start_with_canh_vit_advances_recruit_to_levelUp()
    {
        var p = T.WithHeroes(T.Fresh(), "canh_vit");
        p.Tutorial = TutorialStep.Recruit;
        var plan = BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s1", T.Team((0, "canh_vit"), (1, "de_chan")), PolicyId.Reserve, "s");
        Assert.Equal(TutorialStep.LevelUp, plan.Profile.Tutorial);
    }
}

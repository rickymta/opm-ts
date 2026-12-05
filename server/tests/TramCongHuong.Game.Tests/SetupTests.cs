using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class SetupTests
{
    static Profile Everything()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z3s4");
        foreach (var id in ContentIds.Heroes) p.Roster.TryAdd(id, new RosterEntry { Level = 1 });
        return p;
    }

    [Fact]
    public void Every_stage_challenge_and_bot_setup_is_valid()
    {
        var p = Everything();
        foreach (var s in GameContent.Stages)
        {
            var setup = BattleSetupBuilder.Build(p, BattleMode.Stage, s.Id, T.Default, PolicyId.Reserve, 1);
            Assert.Empty(BattleEngine.ValidateSetup(setup));
            Assert.Equal(6, setup.Rules!.MaxAllyUnits);
        }
        foreach (var c in GameContent.Challenges)
        {
            // đội tối đa theo thử thách, tránh slot thiết bị
            var slots = new string?[6];
            var free = Enumerable.Range(0, 6).Where(i => c.Device?.EnemyId is null || i != c.Device.Slot).Take(c.MaxAllyUnits).ToList();
            var heroes = ContentIds.Heroes.Take(free.Count).ToList();
            for (int i = 0; i < free.Count; i++) slots[free[i]] = heroes[i];
            var setup = BattleSetupBuilder.Build(p, BattleMode.Challenge, c.Id, slots, PolicyId.Reserve, 1);
            Assert.Empty(BattleEngine.ValidateSetup(setup));
            Assert.Equal(c.MaxAllyUnits, setup.Rules!.MaxAllyUnits);
        }
        foreach (var b in GameContent.ArenaBots)
        {
            var setup = BattleSetupBuilder.Build(p, BattleMode.Arena, b.Id, T.Default, PolicyId.Fortify, 1);
            Assert.Empty(BattleEngine.ValidateSetup(setup));
            Assert.Equal(3, setup.Rules!.MaxAllyUnits);
        }
    }

    [Fact]
    public void Stage_setup_fields()
    {
        var p = T.Fresh();
        p.Roster["de_chan"].Level = 4;
        var stage = GameContent.StageById["z1s4"];
        var setup = BattleSetupBuilder.Build(p, BattleMode.Stage, "z1s4", T.Default, PolicyId.Fortify, 77);
        Assert.Equal(77u, setup.Seed);
        Assert.Equal(PolicyId.Fortify, setup.Ally.Policy);
        Assert.Equal(AiStyle.Balanced, setup.Ally.Ai.Style);
        Assert.Equal([1, 3, 5], setup.Ally.Units.Select(u => u.Slot));
        var chan = setup.Ally.Units.Single(u => u.DefId == "de_chan");
        Assert.Equal(4, chan.Level);
        Assert.Equal(GameContent.StatsAtLevel(GameContent.HeroById["de_chan"].BaseStats, 4, GameContent.Balance.HeroGrowthPctPerLevel), chan.Stats);
        Assert.Equal(stage.Waves.Count, setup.Enemy.Waves.Count);
        Assert.Equal(stage.EnemyPolicy, setup.Enemy.Policy);
        Assert.Equal(stage.EnemyAi, setup.Enemy.Ai);
        Assert.Null(setup.Objective);
        Assert.Equal(stage.Waves[0].Select(w => (w.EnemyId, w.Slot)), setup.Enemy.Waves[0].Select(w => (w.DefId, w.Slot)));
        // triệu hồi
        var withSummon = GameContent.Stages.First(s => s.Summons.Any(x => x.EnemyId is not null));
        var s2 = BattleSetupBuilder.Build(p, BattleMode.Stage, withSummon.Id, T.Default, PolicyId.Reserve, 1);
        foreach (var sm in withSummon.Summons.Where(x => x.EnemyId is not null))
            Assert.Equal(sm.Level, s2.SummonTemplates![sm.EnemyId!].Level);
    }

    [Fact]
    public void Protect_challenge_has_device_in_slot_and_objective()
    {
        var p = Everything();
        var c = GameContent.ChallengeById["tt_bao_ve_1"];
        var setup = BattleSetupBuilder.Build(p, BattleMode.Challenge, c.Id, T.Team((0, "de_chan"), (1, "tia_noi")), PolicyId.Reserve, 3);
        var dev = setup.Ally.Units.Single(u => u.DefId == "may_phat");
        Assert.Equal(c.Device!.Slot, dev.Slot);
        Assert.Equal(c.Device.Level, dev.Level);
        Assert.Equal("device", setup.Objective!.ProtectTag);
        Assert.Equal(c.MaxAllyUnits, setup.Rules!.MaxAllyUnits);
        Assert.Equal(c.EnemyAi, setup.Enemy.Ai);
        var surv = BattleSetupBuilder.Build(p, BattleMode.Challenge, "tt_song_sot_1", T.Default, PolicyId.Reserve, 3);
        Assert.Equal(5, surv.Objective!.SurviveRounds);
        Assert.DoesNotContain(surv.Ally.Units, u => u.DefId == "may_phat");
    }

    [Fact]
    public void Arena_setup_uses_bot_team()
    {
        var p = Everything();
        var bot = GameContent.ArenaBotById["bot_suong_mu"];
        var setup = BattleSetupBuilder.Build(p, BattleMode.Arena, bot.Id, T.Default, PolicyId.Reserve, 5);
        Assert.Single(setup.Enemy.Waves);
        Assert.Equal(bot.Team.Select(m => (m.HeroId, m.Slot, m.Level)), setup.Enemy.Waves[0].Select(u => (u.DefId, u.Slot, u.Level)));
        Assert.Equal(bot.Policy, setup.Enemy.Policy);
        Assert.Equal(bot.Ai, setup.Enemy.Ai);
        Assert.Null(setup.Objective);
    }

    static GameErrorCode Err(Action a) => Assert.Throws<GameException>(a).Code;

    [Fact]
    public void Start_errors()
    {
        var p = T.Fresh();
        Assert.Equal(GameErrorCode.NotFound, Err(() => BattleSetupBuilder.Start(p, BattleMode.Stage, "zzz", T.Default, PolicyId.Reserve, "s")));
        Assert.Equal(GameErrorCode.NotFound, Err(() => BattleSetupBuilder.Start(p, BattleMode.Challenge, "zzz", T.Default, PolicyId.Reserve, "s")));
        Assert.Equal(GameErrorCode.NotFound, Err(() => BattleSetupBuilder.Start(p, BattleMode.Arena, "zzz", T.Default, PolicyId.Reserve, "s")));
        Assert.Equal(GameErrorCode.Locked, Err(() => BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s2", T.Default, PolicyId.Reserve, "s")));
        Assert.Equal(GameErrorCode.Locked, Err(() => BattleSetupBuilder.Start(p, BattleMode.Challenge, "tt_song_sot_1", T.Default, PolicyId.Reserve, "s")));
        Assert.Equal(GameErrorCode.Locked, Err(() => BattleSetupBuilder.Start(p, BattleMode.Arena, "bot_bua_ta", T.Default, PolicyId.Reserve, "s")));
        // Locked được kiểm trước đội hình
        Assert.Equal(GameErrorCode.Locked, Err(() => BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s2", null, PolicyId.Reserve, "s")));
    }

    [Fact]
    public void Start_formation_invalid_per_mode()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z1s4");
        var ex = Assert.Throws<GameException>(() => BattleSetupBuilder.Start(p, BattleMode.Arena, "bot_bua_ta", T.Team((0, "de_chan"), (1, "tia_noi"), (2, "va_mach"), (3, "de_chan")), PolicyId.Reserve, "s"));
        Assert.Equal(GameErrorCode.FormationInvalid, ex.Code);
        Assert.Contains(FormationErrorCode.TooManyUnits, ex.FormationCodes!);
        ex = Assert.Throws<GameException>(() => BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s1", new string?[6], PolicyId.Reserve, "s"));
        Assert.Equal([FormationErrorCode.EmptyTeam], ex.FormationCodes);
        ex = Assert.Throws<GameException>(() => BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s1", null, PolicyId.Reserve, "s"));
        Assert.Equal([FormationErrorCode.InvalidSlot], ex.FormationCodes);
        // slot thiết bị bị chặn (tt_bao_ve_1: slot 4)
        ex = Assert.Throws<GameException>(() => BattleSetupBuilder.Start(p, BattleMode.Challenge, "tt_bao_ve_1", T.Team((4, "de_chan")), PolicyId.Reserve, "s"));
        Assert.Equal([FormationErrorCode.SlotBlocked], ex.FormationCodes);
        // tt_song_sot_1 giới hạn 5 đơn vị
        var big = T.WithHeroes(p, "canh_vit", "diem_neo");
        ex = Assert.Throws<GameException>(() => BattleSetupBuilder.Start(big, BattleMode.Challenge, "tt_song_sot_1",
            T.Team((0, "de_chan"), (1, "tia_noi"), (2, "va_mach"), (3, "canh_vit"), (4, "diem_neo"), (5, "do_song")), PolicyId.Reserve, "s"));
        Assert.Contains(FormationErrorCode.TooManyUnits, ex.FormationCodes!);
        Assert.Equal(1, p.NextRunSeq); // hồ sơ gốc không bị đụng
        // lỗi → không cấp runId (hồ sơ gốc giữ nguyên)
    }

    [Fact]
    public void Start_assigns_run_ids_saves_formation_and_seed()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z1s4");
        var team = T.Team((0, "va_mach"), (2, "de_chan"));
        var plan = BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s2", team, PolicyId.Fortify, "salt");
        Assert.Equal("r1", plan.RunId);
        Assert.Equal(2, plan.Profile.NextRunSeq);
        Assert.Equal(team, plan.Profile.Formations.Campaign);
        Assert.Equal(PolicyId.Fortify, plan.Profile.Policies.Campaign);
        Assert.Equal(T.Default, plan.Profile.Formations.Arena);
        Assert.Equal(Rng.HashSeed("salt:r1"), plan.Setup.Seed);
        Assert.Equal(PolicyId.Fortify, plan.Setup.Ally.Policy);
        Assert.Equal(1, p.NextRunSeq);

        var plan2 = BattleSetupBuilder.Start(plan.Profile, BattleMode.Challenge, "tt_song_sot_1", T.Default, PolicyId.Reserve, "salt");
        Assert.Equal("r2", plan2.RunId);
        Assert.Equal(T.Default, plan2.Profile.Formations.Campaign); // challenge lưu vào campaign
        Assert.Equal(Rng.HashSeed("salt:r2"), plan2.Setup.Seed);

        var arena = T.Team((1, "de_chan"), (3, "tia_noi"));
        var plan3 = BattleSetupBuilder.Start(plan2.Profile, BattleMode.Arena, "bot_bua_ta", arena, PolicyId.Fortify, "x");
        Assert.Equal("r3", plan3.RunId);
        Assert.Equal(arena, plan3.Profile.Formations.Arena);
        Assert.Equal(PolicyId.Fortify, plan3.Profile.Policies.Arena);
        Assert.Equal(T.Default, plan3.Profile.Formations.Campaign);
        Assert.Empty(BattleEngine.ValidateSetup(plan3.Setup));
        Assert.Equal(plan.Setup.Seed, BattleSetupBuilder.Start(p, BattleMode.Stage, "z1s2", team, PolicyId.Fortify, "salt").Setup.Seed);
    }
}

using System.Text.Json.Nodes;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class ProfileTests
{
    [Fact]
    public void Default_matches_spec()
    {
        var p = ProfileFactory.CreateDefault();
        Assert.Equal(Profile.CurrentVersion, p.Version);
        Assert.Equal(["de_chan", "tia_noi", "va_mach"], p.Roster.Keys.OrderBy(k => k == "de_chan" ? 0 : k == "tia_noi" ? 1 : 2));
        Assert.All(p.Roster.Values, r => Assert.Equal(1, r.Level));
        Assert.Equal(T.Default, p.Formations.Campaign);
        Assert.Equal(T.Default, p.Formations.Arena);
        Assert.Equal(PolicyId.Reserve, p.Policies.Campaign);
        Assert.Equal(TutorialStep.Battle, p.Tutorial);
        Assert.Equal(GameContent.Balance.Arena.StartRating, p.Arena.Rating);
        Assert.Equal(1, p.NextRunSeq);
        Assert.True(p.Settings.LogCollapsed);
        Assert.Equal(0.7, p.Settings.Volume);
        Assert.Equal(ReducedMotion.System, p.Settings.ReducedMotion);
        Assert.Equal(BattleSpeed.Normal, p.Settings.BattleSpeed);
        Assert.False(p.Settings.AutoBattle);
        Assert.False(p.Settings.Muted);
        Assert.False(p.EndingSeen);
    }

    [Fact]
    public void Json_has_contract_shape()
    {
        var p = ProfileFactory.CreateDefault();
        var node = JsonNode.Parse(ProfileJson.Serialize(p))!.AsObject();
        Assert.Equal(Profile.CurrentVersion, (int)node["version"]!);
        Assert.Equal(6, node["formations"]!["campaign"]!.AsArray().Count);
        Assert.Null(node["formations"]!["campaign"]![0]);
        Assert.Equal("de_chan", (string)node["formations"]!["campaign"]![1]!);
        Assert.Equal("reserve", (string)node["policies"]!["campaign"]!);
        Assert.Equal("battle", (string)node["tutorial"]!);
        Assert.Equal("system", (string)node["settings"]!["reducedMotion"]!);
        Assert.Equal("normal", (string)node["settings"]!["battleSpeed"]!);
        Assert.NotNull(node["claimedTx"]);
        Assert.NotNull(node["recentRunTx"]);
        Assert.Equal(1, (int)node["nextRunSeq"]!);
        Assert.Equal(0, (int)node["resources"]!["materials"]!);
        Assert.Equal(1, (int)node["roster"]!["de_chan"]!["level"]!);
        Assert.NotNull(node["arena"]!["bots"]);
        Assert.NotNull(node["stats"]!["heroUsage"]);
        Assert.False((bool)node["endingSeen"]!);
        foreach (var key in new[] { "stages", "contracts", "challenges", "arena", "stats", "settings", "resources" }) Assert.NotNull(node[key]);
    }

    [Fact]
    public void Json_roundtrip_and_clone_are_deep()
    {
        var p = T.WithResources(T.Fresh(), 50, 2);
        var c = ProfileJson.Clone(p);
        Assert.Equal(ProfileJson.Serialize(p), ProfileJson.Serialize(c));
        c.Roster["de_chan"].Level = 9;
        c.Formations.Campaign[0] = "tia_noi";
        Assert.Equal(1, p.Roster["de_chan"].Level);
        Assert.Null(p.Formations.Campaign[0]);
        var loaded = ProfileMigrator.Load(ProfileJson.Serialize(p));
        Assert.False(loaded.Recovered);
        Assert.Null(loaded.MigratedFromVersion);
        Assert.Equal(ProfileJson.Serialize(p), ProfileJson.Serialize(loaded.Profile));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("{not json")]
    [InlineData("null")]
    [InlineData("[1,2]")]
    [InlineData("42")]
    [InlineData("{}")]
    [InlineData("{\"version\":\"2\"}")]
    [InlineData("{\"version\":0}")]
    [InlineData("{\"version\":-3}")]
    [InlineData("{\"version\":1.5}")]
    [InlineData("{\"version\":5}")]
    [InlineData("{\"version\":999}")]
    public void Load_recovers_to_fresh_profile(string? json)
    {
        var r = ProfileMigrator.Load(json);
        Assert.True(r.Recovered);
        Assert.Null(r.MigratedFromVersion);
        Assert.Equal(ProfileJson.Serialize(ProfileFactory.CreateDefault()), ProfileJson.Serialize(r.Profile));
    }

    [Fact]
    public void Migrates_v1_to_v2()
    {
        const string v1 = """
        { "version": 1, "resources": { "materials": 120, "tokens": 3 },
          "roster": { "de_chan": { "level": 4 }, "tia_noi": { "level": 1 }, "va_mach": { "level": 2 }, "canh_vit": { "level": 1 } },
          "formations": { "campaign": [null,"de_chan",null,"tia_noi","canh_vit","va_mach"], "arena": [null,"de_chan",null,null,null,null] },
          "policy": "fortify",
          "stages": { "z1s1": { "clears": 2, "bestRounds": 6 } },
          "settings": { "muted": true, "volume": 0.3, "reduceMotion": true, "battleSpeed": "fast", "autoBattle": false, "logCollapsed": false },
          "tutorial": "done",
          "stats": { "battles": 3, "wins": 2, "losses": 1, "draws": 0, "totalRounds": 18 } }
        """;
        var r = ProfileMigrator.Load(v1);
        Assert.False(r.Recovered);
        Assert.Equal(1, r.MigratedFromVersion);
        var p = r.Profile;
        Assert.Equal(Profile.CurrentVersion, p.Version);
        Assert.Equal(PolicyId.Fortify, p.Policies.Campaign);
        Assert.Equal(PolicyId.Fortify, p.Policies.Arena);
        Assert.Equal(ReducedMotion.On, p.Settings.ReducedMotion);
        Assert.True(p.Settings.Muted);
        Assert.Equal(0.3, p.Settings.Volume);
        Assert.Equal(BattleSpeed.Fast, p.Settings.BattleSpeed);
        Assert.Empty(p.RecentRunTx);
        Assert.Equal(1, p.NextRunSeq);
        Assert.Empty(p.Stats.HeroUsage);
        Assert.False(p.EndingSeen);
        Assert.Equal(120, p.Resources.Materials);
        Assert.Equal(4, p.Roster["de_chan"].Level);
        Assert.Equal(2, p.Stages["z1s1"].Clears);
        Assert.Equal(TutorialStep.Done, p.Tutorial);
        Assert.Equal(18, p.Stats.TotalRounds);
    }

    [Theory]
    [InlineData("false", ReducedMotion.System)]
    [InlineData("true", ReducedMotion.On)]
    public void V1_reduce_motion_flag(string flag, ReducedMotion expected)
    {
        var r = ProfileMigrator.Load($"{{\"version\":1,\"settings\":{{\"reduceMotion\":{flag}}}}}");
        Assert.Equal(expected, r.Profile.Settings.ReducedMotion);
        Assert.Equal(1, r.MigratedFromVersion);
    }

    [Fact]
    public void Sanitize_never_throws_on_garbage()
    {
        foreach (var raw in new JsonNode?[] { null, JsonValue.Create(5), new JsonArray(), JsonNode.Parse("{\"roster\":[1],\"formations\":5,\"stages\":\"x\",\"settings\":[],\"arena\":7,\"claimedTx\":{}}") })
        {
            var p = ProfileSanitizer.Sanitize(raw);
            Assert.Equal(Profile.CurrentVersion, p.Version);
            Assert.Equal(3, p.Roster.Count);
            Assert.Equal(T.Default, p.Formations.Campaign);
        }
    }

    static Profile S(string json) => ProfileSanitizer.Sanitize(JsonNode.Parse(json));

    [Fact]
    public void Sanitize_resources_clamped_and_types_defaulted()
    {
        var p = S("""{"resources":{"materials":-5,"tokens":2000000000}}""");
        Assert.Equal(0, p.Resources.Materials);
        Assert.Equal(999_999_999, p.Resources.Tokens);
        p = S("""{"resources":{"materials":"abc","tokens":null}}""");
        Assert.Equal(0, p.Resources.Materials);
        Assert.Equal(0, p.Resources.Tokens);
        p = S("""{"resources":"x"}""");
        Assert.Equal(0, p.Resources.Materials);
    }

    [Fact]
    public void Sanitize_roster_drops_unknown_clamps_levels_adds_starters()
    {
        var p = S("""{"roster":{"ghost":{"level":3},"canh_vit":{"level":99},"do_song":{"level":0},"diem_neo":{"level":"x"},"de_chan":{"level":-2}}}""");
        Assert.DoesNotContain("ghost", p.Roster.Keys);
        Assert.Equal(GameContent.Balance.MaxLevel, p.Roster["canh_vit"].Level);
        Assert.Equal(1, p.Roster["do_song"].Level);
        Assert.Equal(1, p.Roster["diem_neo"].Level);
        Assert.Equal(1, p.Roster["de_chan"].Level);
        Assert.Equal(1, p.Roster["tia_noi"].Level);
        Assert.Equal(1, p.Roster["va_mach"].Level);
    }

    [Fact]
    public void Sanitize_formation_fixes_each_kind_of_damage()
    {
        // phần tử không sở hữu → null; trùng → giữ lần đầu
        var p = S("""{"formations":{"campaign":["ghost","de_chan","de_chan","canh_vit",null,"va_mach"],"arena":[null,"de_chan",null,"tia_noi",null,"va_mach"]}}""");
        Assert.Equal((string?[])[null, "de_chan", null, null, null, "va_mach"], p.Formations.Campaign); // canh_vit chưa sở hữu
        // quá 3 cho arena → bỏ từ slot lớn
        p = S("""{"formations":{"campaign":[null,"de_chan",null,"tia_noi",null,"va_mach"],"arena":["de_chan","tia_noi","va_mach",null,null,null]}}""");
        Assert.Equal((string?[])["de_chan", "tia_noi", "va_mach", null, null, null], p.Formations.Arena);
        p = S("""{"roster":{"canh_vit":{"level":1},"diem_neo":{"level":1}},"formations":{"campaign":["de_chan","tia_noi","va_mach","canh_vit","diem_neo",null],"arena":["de_chan","tia_noi","va_mach","canh_vit",null,null]}}""");
        Assert.Equal(["de_chan", "tia_noi", "va_mach"], p.Formations.Arena.Where(x => x is not null));
        Assert.Equal(5, p.Formations.Campaign.Count(x => x is not null));
        // không đủ 6 / rỗng / sai dạng → mặc định
        foreach (var bad in new[] { "[null,\"de_chan\"]", "[null,null,null,null,null,null]", "\"x\"", "5", "[1,2,3,4,5,6]", "null" })
        {
            p = S("""{"formations":{"campaign":BAD,"arena":BAD}}""".Replace("BAD", bad));
            Assert.Equal(T.Default, p.Formations.Campaign);
            Assert.Equal(T.Default, p.Formations.Arena);
        }
        // quá 6 hero: 7 phần tử không hợp lệ (độ dài sai)
        p = S("""{"formations":{"campaign":["de_chan",null,null,null,null,null,"tia_noi"]}}""");
        Assert.Equal(T.Default, p.Formations.Campaign);
    }

    [Fact]
    public void Sanitize_policies_progress_and_arena()
    {
        var p = S("""
          {"policies":{"campaign":"weird","arena":"fortify"},
          "stages":{"z1s1":{"clears":-4,"bestRounds":-1},"nope":{"clears":3},"z1s2":{"clears":2,"bestRounds":7}},
          "challenges":{"tt_song_sot_1":{"clears":1,"bestRounds":4},"bad":{"clears":9}},
          "arena":{"rating":-50,"wins":-1,"losses":3,"draws":"x","bots":{"bot_bua_ta":{"wins":2,"losses":-1,"draws":1},"zzz":{"wins":1}}}}
          """);
        Assert.Equal(PolicyId.Reserve, p.Policies.Campaign);
        Assert.Equal(PolicyId.Fortify, p.Policies.Arena);
        Assert.Equal(0, p.Stages["z1s1"].Clears);
        Assert.Equal(0, p.Stages["z1s1"].BestRounds);
        Assert.DoesNotContain("nope", p.Stages.Keys);
        Assert.Equal(7, p.Stages["z1s2"].BestRounds);
        Assert.Single(p.Challenges);
        Assert.Equal(4, p.Challenges["tt_song_sot_1"].BestRounds);
        Assert.Equal(0, p.Arena.Rating);
        Assert.Equal(0, p.Arena.Wins);
        Assert.Equal(3, p.Arena.Losses);
        Assert.Equal(0, p.Arena.Draws);
        Assert.Single(p.Arena.Bots);
        Assert.Equal(2, p.Arena.Bots["bot_bua_ta"].Wins);
        Assert.Equal(0, p.Arena.Bots["bot_bua_ta"].Losses);
        Assert.Equal(S("{}").Arena.Rating, GameContent.Balance.Arena.StartRating);
    }

    [Fact]
    public void Sanitize_contracts_add_hero_and_dedupe()
    {
        var p = S("""{"contracts":["hd_diem_neo","hd_diem_neo","zzz",5,"hd_mu_suong"]}""");
        Assert.Equal(["hd_diem_neo", "hd_mu_suong"], p.Contracts);
        Assert.Equal(1, p.Roster["diem_neo"].Level);
        Assert.Equal(1, p.Roster["mu_suong"].Level);
        p = S("""{"roster":{"diem_neo":{"level":5}},"contracts":["hd_diem_neo"]}""");
        Assert.Equal(5, p.Roster["diem_neo"].Level);
    }

    [Fact]
    public void Sanitize_tx_lists_seq_tutorial_settings_stats()
    {
        var many = string.Join(",", Enumerable.Range(0, 100).Select(i => $"\"run:r{i}:recorded\""));
        var p = S("""{"claimedTx":["a","a",3,"b"],"recentRunTx":[MANY],"nextRunSeq":0}""".Replace("MANY", many));
        Assert.Equal(["a", "b"], p.ClaimedTx);
        Assert.Equal(64, p.RecentRunTx.Count);
        Assert.Equal("run:r99:recorded", p.RecentRunTx[^1]);
        Assert.Equal("run:r36:recorded", p.RecentRunTx[0]);
        Assert.Equal(100, p.NextRunSeq); // luôn vượt mọi runId còn trong vòng đệm
        Assert.Equal(7, S("""{"nextRunSeq":7}""").NextRunSeq);

        Assert.Equal(TutorialStep.Battle, S("""{"tutorial":"wat"}""").Tutorial);
        Assert.Equal(TutorialStep.Done, S("""{"tutorial":5,"stages":{"z1s1":{"clears":1,"bestRounds":3}}}""").Tutorial);
        Assert.Equal(TutorialStep.NextBattle, S("""{"tutorial":"nextBattle"}""").Tutorial);

        var s = S("""{"settings":{"volume":5,"reducedMotion":"zzz","battleSpeed":3,"autoBattle":"yes","logCollapsed":false,"muted":true}}""").Settings;
        Assert.Equal(1.0, s.Volume);
        Assert.Equal(ReducedMotion.System, s.ReducedMotion);
        Assert.Equal(BattleSpeed.Normal, s.BattleSpeed);
        Assert.False(s.AutoBattle);
        Assert.False(s.LogCollapsed);
        Assert.True(s.Muted);
        Assert.Equal(0.0, S("""{"settings":{"volume":-3}}""").Settings.Volume);

        var st = S("""{"stats":{"battles":-1,"wins":4,"totalRounds":"x","heroUsage":{"de_chan":3,"ghost":9,"tia_noi":-2}}}""").Stats;
        Assert.Equal(0, st.Battles);
        Assert.Equal(4, st.Wins);
        Assert.Equal(0, st.TotalRounds);
        Assert.Equal(3, st.HeroUsage["de_chan"]);
        Assert.DoesNotContain("ghost", st.HeroUsage.Keys);
        Assert.Equal(0, st.HeroUsage.GetValueOrDefault("tia_noi"));
    }

    [Fact]
    public void Commands_apply_settings_ending_reset()
    {
        var p = T.Fresh();
        var q = ProfileCommands.ApplySettings(p, new SettingsPatch { Volume = 3, Muted = true, AutoBattle = true, ReducedMotion = ReducedMotion.Off });
        Assert.Equal(1.0, q.Settings.Volume);
        Assert.True(q.Settings.Muted);
        Assert.True(q.Settings.AutoBattle);
        Assert.Equal(ReducedMotion.Off, q.Settings.ReducedMotion);
        Assert.True(q.Settings.LogCollapsed); // không đổi
        Assert.Equal(0.7, p.Settings.Volume);
        Assert.Equal(0.0, ProfileCommands.ApplySettings(p, new SettingsPatch { Volume = -1 }).Settings.Volume);
        Assert.True(ProfileCommands.EndingSeen(p).EndingSeen);
        Assert.False(p.EndingSeen);

        var played = T.Cleared(q, "z1s1");
        played.Settings.BattleSpeed = BattleSpeed.Fast;
        var reset = ProfileCommands.Reset(played);
        Assert.True(reset.Settings.Muted);
        Assert.Equal(1.0, reset.Settings.Volume);
        Assert.Equal(ReducedMotion.Off, reset.Settings.ReducedMotion);
        Assert.Equal(BattleSpeed.Normal, reset.Settings.BattleSpeed);
        Assert.False(reset.Settings.AutoBattle);
        Assert.Empty(reset.Stages);
        Assert.Equal(TutorialStep.Battle, reset.Tutorial);
    }
}

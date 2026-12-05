using System.Text.Json.Nodes;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

/// <summary>Luồng tân thủ phân nhánh theo phe: mốc mở đầu (common → faction → mentor → done) + phe đã lưu (schema v3).</summary>
public class OnboardingTests
{
    private static Profile With(Profile source, Action<Profile> edit)
    {
        var p = ProfileJson.Clone(source);
        edit(p);
        return p;
    }

    private static string Json(Profile p) => ProfileJson.Serialize(p);

    // ── Mặc định + hình dạng JSON ───────────────────────────────────────────────────
    [Fact]
    public void New_profile_is_current_version_without_faction_at_common_step()
    {
        var p = ProfileFactory.CreateDefault();
        Assert.Equal(4, Profile.CurrentVersion);
        Assert.Equal(Profile.CurrentVersion, p.Version);
        Assert.Null(p.Faction);
        Assert.Equal(OnboardingStep.Common, p.Onboarding);

        var node = JsonNode.Parse(Json(p))!.AsObject();
        Assert.True(node.ContainsKey("faction"));
        Assert.Null(node["faction"]); // chưa chọn = null, vẫn có khoá
        Assert.Equal("common", (string)node["onboarding"]!);
    }

    [Theory]
    [InlineData(FactionId.Marine, "marine")]
    [InlineData(FactionId.Pirate, "pirate")]
    public void Faction_and_step_serialize_as_camel_case_strings_and_round_trip(FactionId faction, string wire)
    {
        var p = Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), faction);
        var node = JsonNode.Parse(Json(p))!.AsObject();
        Assert.Equal(wire, (string)node["faction"]!);
        Assert.Equal("mentor", (string)node["onboarding"]!);

        var read = ProfileMigrator.Read(Json(p));
        Assert.Equal(ProfileReadStatus.Ok, read.Status);
        Assert.Equal(faction, read.Profile!.Faction);
        Assert.Equal(OnboardingStep.Mentor, read.Profile.Onboarding);
        Assert.Equal(Json(p), Json(read.Profile));
    }

    // ── Từng lệnh + tính idempotent ─────────────────────────────────────────────────
    [Fact]
    public void CommonSeen_moves_common_to_faction_only_once_and_is_pure()
    {
        var fresh = ProfileFactory.CreateDefault();
        var before = Json(fresh);
        var next = Onboarding.CommonSeen(fresh);
        Assert.Equal(OnboardingStep.Faction, next.Onboarding);
        Assert.Null(next.Faction);
        Assert.Equal(before, Json(fresh)); // không sửa hồ sơ đầu vào

        Assert.Same(next, Onboarding.CommonSeen(next)); // gọi lại: không đổi gì
        foreach (var step in new[] { OnboardingStep.Faction, OnboardingStep.Mentor, OnboardingStep.Done })
        {
            var p = With(fresh, x => x.Onboarding = step);
            Assert.Same(p, Onboarding.CommonSeen(p));
        }
    }

    [Theory]
    [InlineData(OnboardingStep.Common)]
    [InlineData(OnboardingStep.Faction)]
    public void ChooseFaction_saves_faction_and_hands_over_to_mentor_when_none_is_saved(OnboardingStep from)
    {
        var start = With(ProfileFactory.CreateDefault(), x => x.Onboarding = from);
        var before = Json(start);
        var chosen = Onboarding.ChooseFaction(start, FactionId.Pirate);
        Assert.Equal(FactionId.Pirate, chosen.Faction);
        Assert.Equal(OnboardingStep.Mentor, chosen.Onboarding);
        Assert.Equal(before, Json(start));
    }

    [Fact]
    public void ChooseFaction_same_faction_again_changes_nothing_other_faction_is_rejected()
    {
        var chosen = Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), FactionId.Marine);
        Assert.Same(chosen, Onboarding.ChooseFaction(chosen, FactionId.Marine));

        // Kể cả khi đã xong phần mở đầu: gửi lại đúng phe không kéo mốc về `mentor`.
        var done = Onboarding.MentorSeen(chosen);
        Assert.Same(done, Onboarding.ChooseFaction(done, FactionId.Marine));
        Assert.Equal(OnboardingStep.Done, done.Onboarding);

        foreach (var p in new[] { chosen, done })
        {
            var before = Json(p);
            var ex = Assert.Throws<GameException>(() => Onboarding.ChooseFaction(p, FactionId.Pirate));
            Assert.Equal(GameErrorCode.FactionAlreadyChosen, ex.Code);
            Assert.Equal(before, Json(p));
            Assert.Equal(FactionId.Marine, p.Faction);
        }
    }

    [Fact]
    public void ChooseFaction_rejects_values_outside_the_enum()
    {
        var ex = Assert.Throws<GameException>(() => Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), (FactionId)7));
        Assert.Equal(GameErrorCode.Validation, ex.Code);
    }

    [Fact]
    public void MentorSeen_moves_mentor_to_done_only_once()
    {
        var mentor = Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), FactionId.Marine);
        var done = Onboarding.MentorSeen(mentor);
        Assert.Equal(OnboardingStep.Done, done.Onboarding);
        Assert.Equal(FactionId.Marine, done.Faction);
        Assert.Equal(OnboardingStep.Mentor, mentor.Onboarding);
        Assert.Same(done, Onboarding.MentorSeen(done));

        foreach (var step in new[] { OnboardingStep.Common, OnboardingStep.Faction })
        {
            var p = With(ProfileFactory.CreateDefault(), x => x.Onboarding = step);
            Assert.Same(p, Onboarding.MentorSeen(p)); // chưa lưu phe thì không thể "xem xong người hướng dẫn của phe"
        }
    }

    [Fact]
    public void Full_branch_for_each_faction_keeps_everything_else_untouched()
    {
        foreach (var faction in Enum.GetValues<FactionId>())
        {
            var start = With(ProfileFactory.CreateDefault(), x => { x.Resources.Materials = 321; x.Roster["canh_vit"] = new RosterEntry { Level = 4 }; });
            var end = Onboarding.MentorSeen(Onboarding.ChooseFaction(Onboarding.CommonSeen(start), faction));
            Assert.Equal(faction, end.Faction);
            Assert.Equal(OnboardingStep.Done, end.Onboarding);
            // Phe không ảnh hưởng gì khác: bỏ hai trường mới ra thì hồ sơ y nguyên.
            Assert.Equal(Json(start), Json(With(end, x => { x.Faction = null; x.Onboarding = OnboardingStep.Common; })));
            Assert.Equal(TutorialStep.Battle, end.Tutorial);
        }
    }

    // ── Migration v2 → v3 ───────────────────────────────────────────────────────────
    private const string V2Fresh = """
        { "version": 2, "resources": { "materials": 0, "tokens": 0 },
          "roster": { "de_chan": { "level": 1 }, "tia_noi": { "level": 1 }, "va_mach": { "level": 1 } },
          "formations": { "campaign": [null,"de_chan",null,"tia_noi",null,"va_mach"], "arena": [null,"de_chan",null,"tia_noi",null,"va_mach"] },
          "policies": { "campaign": "reserve", "arena": "reserve" }, "stages": {}, "contracts": [], "challenges": {},
          "arena": { "rating": 1000, "wins": 0, "losses": 0, "draws": 0, "bots": {} },
          "claimedTx": [], "recentRunTx": [], "nextRunSeq": 1, "tutorial": "battle", "endingSeen": false,
          "settings": { "muted": false, "volume": 0.7, "reducedMotion": "system", "battleSpeed": "normal", "autoBattle": false, "logCollapsed": true },
          "stats": { "battles": 0, "wins": 0, "losses": 0, "draws": 0, "totalRounds": 0, "heroUsage": {} } }
        """;

    private const string V2Veteran = """
        { "version": 2, "resources": { "materials": 845, "tokens": 6 },
          "roster": { "de_chan": { "level": 5 }, "tia_noi": { "level": 4 }, "va_mach": { "level": 3 }, "canh_vit": { "level": 2 } },
          "formations": { "campaign": ["canh_vit","de_chan",null,"tia_noi",null,"va_mach"], "arena": [null,"de_chan",null,"tia_noi",null,null] },
          "policies": { "campaign": "fortify", "arena": "reserve" },
          "stages": { "z1s1": { "clears": 3, "bestRounds": 4 }, "z1s2": { "clears": 1, "bestRounds": 9 } },
          "contracts": [], "challenges": {},
          "arena": { "rating": 1012, "wins": 1, "losses": 0, "draws": 0, "bots": {} },
          "claimedTx": ["stage:z1s1:first", "stage:z1s2:first"],
          "recentRunTx": ["run:r6:recorded", "run:r7:replay", "run:r7:recorded"], "nextRunSeq": 8,
          "tutorial": "done", "endingSeen": false,
          "settings": { "muted": true, "volume": 0.25, "reducedMotion": "on", "battleSpeed": "fast", "autoBattle": true, "logCollapsed": false },
          "stats": { "battles": 7, "wins": 5, "losses": 2, "draws": 0, "totalRounds": 41, "heroUsage": { "de_chan": 7, "canh_vit": 4 } } }
        """;

    [Fact]
    public void Migrates_v2_fresh_profile_to_common_without_faction()
    {
        var read = ProfileMigrator.Read(V2Fresh);
        Assert.Equal(ProfileReadStatus.Migrated, read.Status);
        Assert.Equal(2, read.MigratedFromVersion);
        var p = read.Profile!;
        Assert.Equal(Profile.CurrentVersion, p.Version);
        Assert.Null(p.Faction);
        Assert.Equal(OnboardingStep.Common, p.Onboarding);
        Assert.Equal(TutorialStep.Battle, p.Tutorial);
    }

    [Fact]
    public void Migrates_v2_profile_with_progress_to_faction_step_and_keeps_all_progress()
    {
        var read = ProfileMigrator.Read(V2Veteran);
        Assert.Equal(ProfileReadStatus.Migrated, read.Status);
        Assert.Equal(2, read.MigratedFromVersion);
        var p = read.Profile!;
        Assert.Null(p.Faction);
        Assert.Equal(OnboardingStep.Faction, p.Onboarding); // được nhắc chọn phe, không bắt xem lại phần chung

        // GIỮ NGUYÊN mọi thứ khác: so từng trường của tài liệu v3 với tài liệu v2 gốc.
        var v2 = JsonNode.Parse(V2Veteran)!.AsObject();
        var v3 = JsonNode.Parse(Json(p))!.AsObject();
        Assert.Equal(Profile.CurrentVersion, (int)v3["version"]!);
        foreach (var (key, value) in v2)
        {
            if (key == "version") continue;
            Assert.True(JsonNode.DeepEquals(value, v3[key]), $"trường `{key}` bị đổi khi migrate: {value?.ToJsonString()} → {v3[key]?.ToJsonString()}");
        }
        Assert.Equal(v2.Count + 3, v3.Count); // chỉ thêm đúng `faction`, `onboarding` (v3) và `supply` (v4)
    }

    [Theory]
    [InlineData("""{"version":2,"tutorial":"battle","stages":{"z1s1":{"clears":1,"bestRounds":5}}}""", OnboardingStep.Faction)] // đã qua màn
    [InlineData("""{"version":2,"tutorial":"reward"}""", OnboardingStep.Faction)] // hướng dẫn đã rời bước battle
    [InlineData("""{"version":2,"tutorial":"done"}""", OnboardingStep.Faction)]
    [InlineData("""{"version":2,"tutorial":"battle","stages":{"z1s1":{"clears":0,"bestRounds":0}}}""", OnboardingStep.Common)]
    [InlineData("""{"version":2}""", OnboardingStep.Common)]
    // Tài liệu v2 không thể đã chọn phe: trường lạc vào (nếu có) bị bỏ qua.
    [InlineData("""{"version":2,"faction":"pirate","onboarding":"done"}""", OnboardingStep.Common)]
    public void V2_migration_rule_for_onboarding(string json, OnboardingStep expected)
    {
        var p = ProfileMigrator.Read(json).Profile!;
        Assert.Null(p.Faction);
        Assert.Equal(expected, p.Onboarding);
    }

    [Fact]
    public void V1_documents_migrate_through_v2_and_v3_to_current()
    {
        var read = ProfileMigrator.Read("""{"version":1,"policy":"fortify","tutorial":"done","stages":{"z1s1":{"clears":2,"bestRounds":6}}}""");
        Assert.Equal(ProfileReadStatus.Migrated, read.Status);
        Assert.Equal(1, read.MigratedFromVersion);
        var p = read.Profile!;
        Assert.Equal(Profile.CurrentVersion, p.Version);
        Assert.Equal(PolicyId.Fortify, p.Policies.Campaign);
        Assert.Null(p.Faction);
        Assert.Equal(OnboardingStep.Faction, p.Onboarding);
        Assert.Equal(2, p.Stages["z1s1"].Clears);
    }

    [Fact]
    public void Migrated_profile_continues_the_branch_normally()
    {
        var p = ProfileMigrator.Read(V2Veteran).Profile!;
        var chosen = Onboarding.ChooseFaction(p, FactionId.Marine);
        Assert.Equal(OnboardingStep.Mentor, chosen.Onboarding);
        Assert.Equal(845, chosen.Resources.Materials);
        Assert.Equal(3, chosen.Stages["z1s1"].Clears);
        // Đọc lại (tải lại trang / đăng nhập lại): đúng nhánh, đúng bước.
        var reread = ProfileMigrator.Read(Json(chosen));
        Assert.Equal(ProfileReadStatus.Ok, reread.Status);
        Assert.Equal(FactionId.Marine, reread.Profile!.Faction);
        Assert.Equal(OnboardingStep.Mentor, reread.Profile.Onboarding);
    }

    // ── Sanitize (tài liệu v3) ──────────────────────────────────────────────────────
    private static Profile S(string json) => ProfileSanitizer.Sanitize(JsonNode.Parse(json));

    [Theory]
    [InlineData("\"ninja\"")]
    [InlineData("\"\"")]
    [InlineData("3")]
    [InlineData("true")]
    [InlineData("{}")]
    [InlineData("null")]
    public void Sanitize_unknown_faction_becomes_not_chosen(string faction)
    {
        var p = S($$"""{"version":3,"faction":{{faction}},"onboarding":"faction"}""");
        Assert.Null(p.Faction);
        Assert.Equal(OnboardingStep.Faction, p.Onboarding);
    }

    [Theory]
    // Chưa có phe: common/faction giữ nguyên (kể cả khi đã có tiến độ — chơi không bị chặn bởi phần mở đầu).
    [InlineData("""{"version":3,"faction":null,"onboarding":"common"}""", null, OnboardingStep.Common)]
    [InlineData("""{"version":3,"faction":null,"onboarding":"faction"}""", null, OnboardingStep.Faction)]
    [InlineData("""{"version":3,"faction":null,"onboarding":"common","tutorial":"done"}""", null, OnboardingStep.Common)]
    // Chưa có phe mà mốc là mentor/done (mâu thuẫn), hoặc mốc lạ/thiếu → suy lại theo tiến độ.
    [InlineData("""{"version":3,"faction":null,"onboarding":"mentor"}""", null, OnboardingStep.Common)]
    [InlineData("""{"version":3,"faction":null,"onboarding":"done"}""", null, OnboardingStep.Common)]
    [InlineData("""{"version":3,"onboarding":"xyz"}""", null, OnboardingStep.Common)]
    [InlineData("""{"version":3}""", null, OnboardingStep.Common)]
    [InlineData("""{"version":3,"faction":null,"onboarding":"done","tutorial":"done"}""", null, OnboardingStep.Faction)]
    [InlineData("""{"version":3,"faction":"ninja","onboarding":"mentor","stages":{"z1s1":{"clears":1,"bestRounds":4}}}""", null, OnboardingStep.Faction)]
    [InlineData("""{"version":3,"onboarding":7,"tutorial":"levelUp"}""", null, OnboardingStep.Faction)]
    // Đã có phe: mentor/done giữ nguyên; common/faction/lạ/thiếu (mâu thuẫn) → mentor.
    [InlineData("""{"version":3,"faction":"marine","onboarding":"mentor"}""", FactionId.Marine, OnboardingStep.Mentor)]
    [InlineData("""{"version":3,"faction":"pirate","onboarding":"done"}""", FactionId.Pirate, OnboardingStep.Done)]
    [InlineData("""{"version":3,"faction":"PIRATE","onboarding":"Done"}""", FactionId.Pirate, OnboardingStep.Done)]
    [InlineData("""{"version":3,"faction":"marine","onboarding":"common"}""", FactionId.Marine, OnboardingStep.Mentor)]
    [InlineData("""{"version":3,"faction":"marine","onboarding":"faction"}""", FactionId.Marine, OnboardingStep.Mentor)]
    [InlineData("""{"version":3,"faction":"pirate"}""", FactionId.Pirate, OnboardingStep.Mentor)]
    [InlineData("""{"version":3,"faction":"pirate","onboarding":null}""", FactionId.Pirate, OnboardingStep.Mentor)]
    public void Sanitize_keeps_faction_and_step_consistent(string json, FactionId? faction, OnboardingStep step)
    {
        foreach (var p in new[] { S(json), ProfileMigrator.Read(json).Profile! })
        {
            Assert.Equal(faction, p.Faction);
            Assert.Equal(step, p.Onboarding);
        }
    }

    // ── Bỏ qua hướng dẫn + đặt lại ──────────────────────────────────────────────────
    [Theory]
    [InlineData(OnboardingStep.Common)]
    [InlineData(OnboardingStep.Faction)]
    public void Skip_without_faction_finishes_tutorial_but_still_asks_for_a_faction(OnboardingStep from)
    {
        var start = With(ProfileFactory.CreateDefault(), x => x.Onboarding = from);
        var skipped = Tutorial.Skip(start);
        Assert.Equal(TutorialStep.Done, skipped.Tutorial);
        Assert.Equal(OnboardingStep.Faction, skipped.Onboarding);
        Assert.Null(skipped.Faction);
        Assert.Same(skipped, Tutorial.Skip(skipped));
        Assert.Equal(TutorialStep.Battle, start.Tutorial);

        // Sau đó vẫn chọn phe được như thường.
        Assert.Equal(OnboardingStep.Mentor, Onboarding.ChooseFaction(skipped, FactionId.Marine).Onboarding);
    }

    [Theory]
    [InlineData(OnboardingStep.Mentor)]
    [InlineData(OnboardingStep.Done)]
    public void Skip_with_faction_finishes_the_whole_onboarding(OnboardingStep from)
    {
        var start = With(Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), FactionId.Pirate), x => x.Onboarding = from);
        var skipped = Tutorial.Skip(start);
        Assert.Equal(TutorialStep.Done, skipped.Tutorial);
        Assert.Equal(OnboardingStep.Done, skipped.Onboarding);
        Assert.Equal(FactionId.Pirate, skipped.Faction);
        Assert.Same(skipped, Tutorial.Skip(skipped));
    }

    [Fact]
    public void Skip_after_tutorial_is_done_still_settles_the_onboarding_step()
    {
        // Hồ sơ cũ: hướng dẫn đã xong từ trước, phần mở đầu vừa được thêm.
        var mentor = With(Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), FactionId.Marine), x => x.Tutorial = TutorialStep.Done);
        Assert.Equal(OnboardingStep.Done, Tutorial.Skip(mentor).Onboarding);
        var common = With(ProfileFactory.CreateDefault(), x => x.Tutorial = TutorialStep.Done);
        Assert.Equal(OnboardingStep.Faction, Tutorial.Skip(common).Onboarding);
    }

    [Fact]
    public void Reset_clears_faction_and_restarts_onboarding_keeping_audio_settings()
    {
        var p = Onboarding.MentorSeen(Onboarding.ChooseFaction(ProfileFactory.CreateDefault(), FactionId.Pirate));
        p = With(p, x => { x.Settings.Muted = true; x.Settings.Volume = 0.2; x.Resources.Materials = 999; x.Tutorial = TutorialStep.Done; });
        var reset = ProfileCommands.Reset(p);
        Assert.Null(reset.Faction);
        Assert.Equal(OnboardingStep.Common, reset.Onboarding);
        Assert.Equal(TutorialStep.Battle, reset.Tutorial);
        Assert.True(reset.Settings.Muted);
        Assert.Equal(0.2, reset.Settings.Volume);
        Assert.Equal(FactionId.Pirate, p.Faction);
        // Sau khi đặt lại mới chọn được phe khác.
        Assert.Equal(FactionId.Marine, Onboarding.ChooseFaction(reset, FactionId.Marine).Faction);
    }

    // ── Phe không ảnh hưởng luật ────────────────────────────────────────────────────
    [Fact]
    public void Faction_does_not_change_unlocks_rewards_or_battle_setup()
    {
        var neutral = T.ClearedUpTo(T.Fresh(), "z1s2");
        foreach (var faction in Enum.GetValues<FactionId>())
        {
            var sided = Onboarding.ChooseFaction(neutral, faction);
            Assert.Equal(EngineJson.Serialize(ProfileDerivedBuilder.Build(neutral, T.Now)), EngineJson.Serialize(ProfileDerivedBuilder.Build(sided, T.Now)));

            var a = BattleSetupBuilder.Start(neutral, BattleMode.Stage, "z1s3", T.Default, PolicyId.Reserve, "seed");
            var b = BattleSetupBuilder.Start(sided, BattleMode.Stage, "z1s3", T.Default, PolicyId.Reserve, "seed");
            Assert.Equal(EngineJson.Serialize(a.Setup), EngineJson.Serialize(b.Setup));
            Assert.Equal(faction, b.Profile.Faction); // mở trận không làm mất phe
            Assert.Equal(OnboardingStep.Mentor, b.Profile.Onboarding);
        }
    }
}

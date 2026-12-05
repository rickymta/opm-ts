using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Content.Tests;

public class ContentTests
{
    // ── Hạ tầng ──
    static string SourceDir([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    static string ContentJsonPath()
    {
        var dir = new DirectoryInfo(SourceDir());
        while (dir is not null)
        {
            var p = Path.Combine(dir.FullName, "locales", "vi", "content.json");
            if (File.Exists(p)) return p;
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Không tìm thấy locales/vi/content.json từ " + SourceDir());
    }

    static Dictionary<string, JsonElement> LoadLocale()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(ContentJsonPath()));
        return doc.RootElement.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone());
    }

    static HashSet<string> LocaleKeys() => LoadLocale().Keys.ToHashSet();

    static void AssertHas(IReadOnlyList<string> errors, string prefix) =>
        Assert.True(errors.Any(e => e.StartsWith(prefix + ":", StringComparison.Ordinal)),
            $"Mong đợi lỗi '{prefix}', thực tế: [{string.Join(" | ", errors)}]");

    static ContentBundle B => GameContent.Bundle;

    // ── Dữ liệu thật ──
    [Fact]
    public void RealData_IsValid_AgainstLocaleFile()
    {
        var errors = ContentValidator.Validate(null, LocaleKeys());
        Assert.True(errors.Count == 0, string.Join("\n", errors));
    }

    [Fact]
    public void Locale_AllValuesAreNonEmptyStrings()
    {
        foreach (var (k, v) in LoadLocale())
        {
            Assert.Equal(JsonValueKind.String, v.ValueKind);
            Assert.False(string.IsNullOrWhiteSpace(v.GetString()), $"Khoá rỗng: {k}");
        }
    }

    [Fact]
    public void Locale_ContainsNoEmoji()
    {
        foreach (var (k, v) in LoadLocale())
            foreach (var r in v.GetString()!.EnumerateRunes())
                Assert.True(r.Value < 0x2600 || (r.Value is >= 0x2E80), $"Emoji trong {k}");
    }

    // ── Bơm lỗi ──
    [Fact]
    public void Detects_BadSupplyBalance()
    {
        static ContentBundle With(Func<SupplyBalance, SupplyBalance> f) => B with { Balance = B.Balance with { Supply = f(B.Balance.Supply) } };
        Assert.DoesNotContain(ContentValidator.Validate(With(s => s)), e => e.StartsWith("balance:", StringComparison.Ordinal));
        AssertHas(ContentValidator.Validate(With(s => s with { UnlockStageId = "khong_co" })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { BaseRatePerHour = 0 })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { RatePerClearedStage = -1 })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { CapHours = 0 })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { CapHours = 49 })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { DailyCrateRateHours = -1 })), "balance");
        AssertHas(ContentValidator.Validate(With(s => s with { DailyCrateTokens = -1 })), "balance");
        AssertHas(ContentValidator.Validate(B with { Balance = B.Balance with { DailyResetUtcOffsetMinutes = -721 } }), "balance");
        AssertHas(ContentValidator.Validate(B with { Balance = B.Balance with { DailyResetUtcOffsetMinutes = 841 } }), "balance");
    }

    [Fact]
    public void Detects_DuplicateIds()
    {
        AssertHas(ContentValidator.Validate(B with { Heroes = [.. B.Heroes, B.Heroes[0]] }), "duplicateId");
        AssertHas(ContentValidator.Validate(B with { Enemies = [.. B.Enemies, B.Enemies[0]] }), "duplicateId");
        AssertHas(ContentValidator.Validate(B with { Stages = [.. B.Stages, B.Stages[0]] }), "duplicateId");
        AssertHas(ContentValidator.Validate(B with { Challenges = [.. B.Challenges, B.Challenges[0]] }), "duplicateId");
        AssertHas(ContentValidator.Validate(B with { ArenaBots = [.. B.ArenaBots, B.ArenaBots[0]] }), "duplicateId");
        // skill trùng toàn cục giữa hai hero
        var h0 = B.Heroes[0];
        var h1 = B.Heroes[1] with { Skills = [h0.Skills[0], B.Heroes[1].Skills[1], B.Heroes[1].Skills[2]] };
        AssertHas(ContentValidator.Validate(B with { Heroes = [B.Heroes[0], h1, .. B.Heroes.Skip(2)] }), "duplicateId");
    }

    [Fact]
    public void Detects_BrokenReferences()
    {
        var s0 = B.Stages[0];
        var badStage = s0 with { Waves = [[new EnemyPlacement("khong_co", 0, 1)]] };
        AssertHas(ContentValidator.Validate(B with { Stages = [badStage, .. B.Stages.Skip(1)] }), "brokenRef");

        var badZone = B.Zones[0] with { StageIds = ["z1s1", "z1s2", "z1s3", "zXsY"] };
        AssertHas(ContentValidator.Validate(B with { Zones = [badZone, .. B.Zones.Skip(1)] }), "brokenRef");

        var badContract = B.Contracts[0] with { HeroId = "ai_do" };
        AssertHas(ContentValidator.Validate(B with { Contracts = [badContract, .. B.Contracts.Skip(1)] }), "brokenRef");

        var badBot = B.ArenaBots[0] with { Team = [new BotMember("ai_do", 0, 1), B.ArenaBots[0].Team[1], B.ArenaBots[0].Team[2]] };
        AssertHas(ContentValidator.Validate(B with { ArenaBots = [badBot, .. B.ArenaBots.Skip(1)] }), "brokenRef");

        var badChallenge = B.Challenges[0] with { RequiresStageId = "z9s9" };
        AssertHas(ContentValidator.Validate(B with { Challenges = [badChallenge, .. B.Challenges.Skip(1)] }), "brokenRef");
    }

    [Fact]
    public void Detects_UnlockMismatch()
    {
        var hero = B.Heroes.First(h => h.Id == "canh_vit") with { Unlock = new StarterUnlock() };
        var heroes = B.Heroes.Select(h => h.Id == "canh_vit" ? hero : h).ToList();
        AssertHas(ContentValidator.Validate(B with { Heroes = heroes }), "unlockMismatch");

        var starter = B.Heroes.First(h => h.Id == "de_chan") with { Unlock = new StageRewardUnlock("z1s2") };
        var heroes2 = B.Heroes.Select(h => h.Id == "de_chan" ? starter : h).ToList();
        AssertHas(ContentValidator.Validate(B with { Heroes = heroes2 }), "unlockMismatch");
    }

    [Fact]
    public void Detects_NoEnemies_And_EmptyWave()
    {
        var none = B.Stages[0] with { Waves = [] };
        AssertHas(ContentValidator.Validate(B with { Stages = [none, .. B.Stages.Skip(1)] }), "noEnemies");
        var empty = B.Stages[0] with { Waves = [B.Stages[0].Waves[0], []] };
        AssertHas(ContentValidator.Validate(B with { Stages = [empty, .. B.Stages.Skip(1)] }), "emptyWave");
        var chNone = B.Challenges[0] with { Waves = [] };
        AssertHas(ContentValidator.Validate(B with { Challenges = [chNone, .. B.Challenges.Skip(1)] }), "noEnemies");
    }

    [Fact]
    public void Detects_InvalidAndDuplicateSlots()
    {
        var bad = B.Stages[0] with { Waves = [[new EnemyPlacement("kep_neo", 6, 1)]] };
        AssertHas(ContentValidator.Validate(B with { Stages = [bad, .. B.Stages.Skip(1)] }), "invalidSlot");
        var dup = B.Stages[0] with { Waves = [[new EnemyPlacement("kep_neo", 1, 1), new EnemyPlacement("kep_neo", 1, 1)]] };
        AssertHas(ContentValidator.Validate(B with { Stages = [dup, .. B.Stages.Skip(1)] }), "duplicateSlot");
        var dev = B.Challenges.First(c => c.Device is not null);
        var badDev = dev with { Device = dev.Device! with { Slot = 9 } };
        AssertHas(ContentValidator.Validate(B with { Challenges = B.Challenges.Select(c => c.Id == dev.Id ? badDev : c).ToList() }), "invalidSlot");
        var botDup = B.ArenaBots[0] with { Team = [new BotMember("canh_vit", 1, 3), new BotMember("khoan_tang", 1, 3), new BotMember("tia_noi", 4, 3)] };
        AssertHas(ContentValidator.Validate(B with { ArenaBots = [botDup, .. B.ArenaBots.Skip(1)] }), "duplicateSlot");
    }

    [Fact]
    public void Detects_MissingI18n()
    {
        var keys = LocaleKeys();
        keys.Remove("hero.de_chan.name");
        keys.Remove("mechanic.cover.desc");
        keys.Remove("story.prologue.body");
        var errors = ContentValidator.Validate(null, keys);
        AssertHas(errors, "missingI18n");
        Assert.Contains(errors, e => e.Contains("hero.de_chan.name"));
        Assert.Contains(errors, e => e.Contains("mechanic.cover.desc"));
        Assert.Contains(errors, e => e.Contains("story.prologue.body"));
    }

    [Fact]
    public void Detects_HeroMissingPassive_And_ActiveCost5()
    {
        var h = B.Heroes[0] with { Skills = B.Heroes[0].Skills.Take(2).ToList() };
        AssertHas(ContentValidator.Validate(B with { Heroes = [h, .. B.Heroes.Skip(1)] }), "heroSkills");

        var skills = B.Heroes[0].Skills.ToList();
        skills[1] = skills[1] with { Cost = 5 };
        AssertHas(ContentValidator.Validate(B with { Heroes = [B.Heroes[0] with { Skills = skills }, .. B.Heroes.Skip(1)] }), "skillCost");

        var skills2 = B.Heroes[0].Skills.ToList();
        skills2[0] = skills2[0] with { EnergyGain = 0 };
        AssertHas(ContentValidator.Validate(B with { Heroes = [B.Heroes[0] with { Skills = skills2 }, .. B.Heroes.Skip(1)] }), "skillCost");
    }

    [Fact]
    public void Detects_PassiveTriggerTargetsEffect()
    {
        var skills = B.Heroes[2].Skills.ToList(); // va_mach
        skills[2] = skills[2] with { Passives = [new TriggerPassive { On = PassiveTrigger.RoundEnd, Effects = [new HealEffect { PctMaxHp = 6 }] }] };
        AssertHas(ContentValidator.Validate(B with { Heroes = B.Heroes.Select(x => x.Id == "va_mach" ? x with { Skills = skills } : x).ToList() }), "passiveTarget");
    }

    [Fact]
    public void Detects_UndeclaredSummon()
    {
        var idx = B.Stages.ToList().FindIndex(s => s.Id == "z2s4");
        var bad = B.Stages[idx] with { Summons = [] };
        var stages = B.Stages.ToList(); stages[idx] = bad;
        AssertHas(ContentValidator.Validate(B with { Stages = stages }), "undeclaredSummon");
    }

    [Fact]
    public void Detects_BrokenScript()
    {
        var boss = B.Enemies.First(e => e.Id == "cau_truc");
        var badScript = boss with { Script = new ScriptDef { Pattern = [new ScriptStep("skill_la")] } };
        AssertHas(ContentValidator.Validate(B with { Enemies = B.Enemies.Select(e => e.Id == "cau_truc" ? badScript : e).ToList() }), "brokenScript");
        var tim = B.Enemies.First(e => e.Id == "tim_re");
        var badFallback = tim with { Script = new ScriptDef { Pattern = [new ScriptStep("tim_gai", "khong_co")] } };
        AssertHas(ContentValidator.Validate(B with { Enemies = B.Enemies.Select(e => e.Id == "tim_re" ? badFallback : e).ToList() }), "brokenScript");
    }

    [Fact]
    public void Detects_ChannelLinkWithoutTaggedUnit()
    {
        var idx = B.Stages.ToList().FindIndex(s => s.Id == "z3s4");
        var s = B.Stages[idx];
        var noCoc = s with
        {
            Waves = [s.Waves[0].Where(p => p.EnemyId != "coc_phat_xung").ToList()],
            Summons = [],
        };
        var stages = B.Stages.ToList(); stages[idx] = noCoc;
        AssertHas(ContentValidator.Validate(B with { Stages = stages }), "channelLink");
    }

    [Fact]
    public void Detects_NoBasicOnPlainEnemy()
    {
        var e = B.Enemies.First(x => x.Id == "kep_neo") with { Skills = [B.Enemies.First(x => x.Id == "kep_neo").Skills[1]] };
        AssertHas(ContentValidator.Validate(B with { Enemies = B.Enemies.Select(x => x.Id == "kep_neo" ? e : x).ToList() }), "noBasic");
    }

    [Fact]
    public void Detects_BadZoneAndBot()
    {
        var z = B.Zones[0] with { StageIds = ["z1s1", "z1s2", "z1s3"] };
        AssertHas(ContentValidator.Validate(B with { Zones = [z, .. B.Zones.Skip(1)] }), "zoneStages");
        var notBoss = B.Stages.Select(s => s.Id == "z1s4" ? s with { IsBoss = false } : s).ToList();
        AssertHas(ContentValidator.Validate(B with { Stages = notBoss }), "zoneStages");
        var bot = B.ArenaBots[0] with { Team = B.ArenaBots[0].Team.Take(2).ToList() };
        AssertHas(ContentValidator.Validate(B with { ArenaBots = [bot, .. B.ArenaBots.Skip(1)] }), "botTeam");
        var lv = B.Stages[0] with { Waves = [[new EnemyPlacement("kep_neo", 0, 99)]] };
        AssertHas(ContentValidator.Validate(B with { Stages = [lv, .. B.Stages.Skip(1)] }), "invalidLevel");
    }

    // ── Cấu trúc ──
    [Fact]
    public void Structure_ThreeZonesFourStagesEach()
    {
        Assert.Equal(ContentIds.Zones, GameContent.Zones.Select(z => z.Id).ToList());
        Assert.Equal(ContentIds.Stages, GameContent.Stages.Select(s => s.Id).ToList());
        Assert.Equal(ContentIds.Heroes, GameContent.Heroes.Select(h => h.Id).ToList());
        Assert.Equal(ContentIds.Enemies, GameContent.Enemies.Select(e => e.Id).ToList());
        foreach (var z in GameContent.Zones)
        {
            Assert.Equal(4, z.StageIds.Count);
            Assert.True(z.MechanicKeys.Count >= 1);
            var stages = z.StageIds.Select(id => GameContent.StageById[id]).ToList();
            var archetypes = stages.Select(s => s.Archetype).Distinct().Count();
            Assert.InRange(archetypes, 2, 3);
            Assert.True(stages[3].IsBoss);
            Assert.All(stages.Take(3), s => Assert.False(s.IsBoss));
            Assert.Contains(stages[3].Waves.SelectMany(w => w), p => p.EnemyId == z.BossId);
            Assert.All(stages.Take(3), s => Assert.InRange(s.Waves.Count, 1, 2));
        }
        Assert.True(GameContent.StageById["z1s1"].Tutorial);
    }

    [Fact]
    public void Structure_HeroUnlocks()
    {
        var starters = GameContent.Heroes.Where(h => h.Unlock is StarterUnlock).Select(h => h.Id).ToList();
        Assert.Equal(ContentIds.StarterHeroes, starters);
        Assert.Equal(5, GameContent.Heroes.Count(h => h.Unlock is not StarterUnlock));
        Assert.Equal(new StageRewardUnlock("z1s1"), GameContent.HeroById["canh_vit"].Unlock);
        Assert.Equal(new StageRewardUnlock("z1s4"), GameContent.HeroById["do_song"].Unlock);
        Assert.Equal(new StageRewardUnlock("z2s4"), GameContent.HeroById["khoan_tang"].Unlock);
        Assert.Equal(new ContractUnlock("hd_diem_neo"), GameContent.HeroById["diem_neo"].Unlock);
        Assert.Equal(new ContractUnlock("hd_mu_suong"), GameContent.HeroById["mu_suong"].Unlock);
        Assert.Equal(3, GameContent.ContractById["hd_diem_neo"].CostTokens);
        Assert.Equal(5, GameContent.ContractById["hd_mu_suong"].CostTokens);
        Assert.Equal("z1s2", GameContent.ContractById["hd_diem_neo"].RequiresStageId);
        Assert.Equal("z2s1", GameContent.ContractById["hd_mu_suong"].RequiresStageId);
        Assert.Contains("canh_vit", GameContent.StageById["z1s1"].FirstClearReward.UnlockHeroes);
    }

    [Fact]
    public void Structure_HeroSkillsShape()
    {
        foreach (var h in GameContent.Heroes)
        {
            Assert.Equal(3, h.Skills.Count);
            Assert.Equal(SkillKind.Basic, h.Skills[0].Kind);
            Assert.Equal(SkillKind.Active, h.Skills[1].Kind);
            Assert.Equal(SkillKind.Passive, h.Skills[2].Kind);
            Assert.Equal($"{h.Id}_basic", h.Skills[0].Id);
            Assert.Equal($"{h.Id}_skill", h.Skills[1].Id);
            Assert.Equal($"{h.Id}_passive", h.Skills[2].Id);
            Assert.InRange(h.Skills[1].Cost, 2, 4);
            Assert.Null(h.Skills[2].Targeting);
        }
        Assert.Equal(GameContent.Skills.Count, GameContent.Heroes.Sum(h => h.Skills.Count) + GameContent.Enemies.Sum(e => e.Skills.Count));
    }

    [Fact]
    public void Structure_Challenges_Bots_Balance()
    {
        Assert.Contains(GameContent.Challenges, c => c.Kind == ChallengeKind.Survival);
        Assert.Contains(GameContent.Challenges, c => c.Kind == ChallengeKind.Protect);
        Assert.Equal(4, GameContent.Challenges.Count);
        Assert.Equal(5, GameContent.ChallengeById["tt_song_sot_1"].Objective.SurviveRounds);
        Assert.Equal(6, GameContent.ChallengeById["tt_song_sot_2"].Objective.SurviveRounds);
        Assert.Equal(6, GameContent.ChallengeById["tt_song_sot_2"].MaxAllyUnits);
        foreach (var id in new[] { "tt_bao_ve_1", "tt_bao_ve_2" })
        {
            var c = GameContent.ChallengeById[id];
            Assert.Equal("device", c.Objective.ProtectTag);
            Assert.Equal("may_phat", c.Device!.EnemyId);
            Assert.Equal(4, c.Device.Slot);
            Assert.Equal("device", c.EnemyAi.FocusTag);
            Assert.Contains(c.Waves.SelectMany(w => w), p => p.EnemyId == "sung_dinh" || p.EnemyId == "ong_tho");
        }
        Assert.Equal(5, GameContent.ChallengeById["tt_bao_ve_1"].MaxAllyUnits);
        Assert.Equal(4, GameContent.ArenaBots.Count);
        Assert.True(GameContent.ArenaBots.Select(b => b.Ai.Style).Distinct().Count() >= 3);
        Assert.All(GameContent.ArenaBots, b =>
        {
            Assert.Equal(3, b.Team.Select(m => m.HeroId).Distinct().Count());
            Assert.Equal(2, b.FirstWinReward.Tokens);
            Assert.InRange(b.FirstWinReward.Materials, 100, 250);
        });
        var bal = GameContent.Balance;
        Assert.Equal(12, bal.MaxLevel);
        Assert.Equal(9, bal.HeroGrowthPctPerLevel);
        Assert.InRange(bal.EnemyGrowthPctPerLevel, 1, 15); // số tinh chỉnh bằng mô phỏng (Game.Tests/Balance)
        Assert.Equal(new[] { 0, 40, 60, 80, 110, 140, 180, 220, 270, 320, 380, 450 }, bal.LevelUpCost);
        Assert.Equal(1000, bal.Arena.StartRating);
        Assert.Equal(30, bal.Arena.WinDelta);
        Assert.Equal(-15, bal.Arena.LossDelta);
        Assert.Equal(40, bal.Arena.RepeatWinMaterials);
        Assert.Equal(new BattleRules().MaxRounds, GameContent.Rules.MaxRounds);
    }

    [Fact]
    public void Structure_KeyEnemiesAndBosses()
    {
        foreach (var id in new[] { "cau_truc", "tim_re", "bao_vanh_dai" })
        {
            var e = GameContent.EnemyById[id];
            Assert.True(e.IsBoss);
            Assert.NotNull(e.Script);
            Assert.NotNull(e.PatternKey);
            Assert.NotNull(e.CounterKey);
        }
        Assert.Equal(5, GameContent.EnemyById["bao_vanh_dai"].Script!.Pattern.Count);
        Assert.True(GameContent.EnemyById["may_phat"].Inert);
        Assert.Empty(GameContent.EnemyById["may_phat"].Skills);
        Assert.Contains("emitter", GameContent.EnemyById["coc_phat_xung"].Tags);
        Assert.Null(GameContent.EnemyById["coc_phat_xung"].Inert);
        Assert.Equal("emitter", GameContent.Skills["bao_quet"].Channel!.LinkTag);
        Assert.Contains("charger", GameContent.EnemyById["bo_sac"].Tags);
    }

    // ── Công thức & template ──
    [Fact]
    public void StatsAtLevel_Formula()
    {
        var b = new Stats(560, 46, 60, 82);
        Assert.Equal(b, GameContent.StatsAtLevel(b, 1, 9));
        Assert.Equal(b, GameContent.StatsAtLevel(b, -5, 9));
        var s = GameContent.StatsAtLevel(b, 5, 9); // x1.36
        Assert.Equal((int)Math.Round(560 * 1.36, MidpointRounding.AwayFromZero), s.Hp);
        Assert.Equal(63, s.Atk); // 62.56
        Assert.Equal(82, s.Spd);
        // làm tròn xa số 0: 10 * 1.25 = 12.5 → 13
        Assert.Equal(13, GameContent.StatsAtLevel(new Stats(10, 10, 10, 7), 6, 5).Hp);
    }

    [Fact]
    public void BuildTemplates()
    {
        var t = GameContent.BuildHeroTemplate("de_chan", 3);
        Assert.Equal("de_chan", t.DefId);
        Assert.Equal("hero.de_chan.name", t.NameKey);
        Assert.Equal(UnitRole.Tank, t.Role);
        Assert.Equal(3, t.Level);
        Assert.Equal(GameContent.StatsAtLevel(BalanceData.HeroBase["de_chan"], 3, GameContent.Balance.HeroGrowthPctPerLevel), t.Stats);
        Assert.Equal(3, t.Skills.Count);
        Assert.Throws<ArgumentException>(() => GameContent.BuildHeroTemplate("khong_co", 1));

        var boss = GameContent.BuildEnemyTemplate("cau_truc", 4);
        Assert.Equal("enemy.cau_truc.name", boss.NameKey);
        Assert.True(boss.IsBoss);
        Assert.NotNull(boss.Script);
        Assert.Equal(GameContent.StatsAtLevel(BalanceData.EnemyBase["cau_truc"], 4, GameContent.Balance.EnemyGrowthPctPerLevel), boss.Stats);
        var dev = GameContent.BuildEnemyTemplate("may_phat", 5);
        Assert.True(dev.Inert);
        Assert.Contains("device", dev.Tags);
        Assert.Throws<ArgumentException>(() => GameContent.BuildEnemyTemplate("khong_co", 1));
    }

    [Fact]
    public void EveryEnemyAndHeroBuildsAtEveryLevel()
    {
        for (var lv = 1; lv <= 12; lv++)
        {
            foreach (var h in GameContent.Heroes) Assert.True(GameContent.BuildHeroTemplate(h.Id, lv).Stats.Hp > 0);
            foreach (var e in GameContent.Enemies) Assert.True(GameContent.BuildEnemyTemplate(e.Id, lv).Stats.Hp > 0);
        }
    }

    // ── JSON ──
    [Fact]
    public void Json_HeroAndStage_AreCamelCaseWithTypeDiscriminators()
    {
        var hero = JsonNode.Parse(EngineJson.Serialize(GameContent.HeroById["canh_vit"]))!.AsObject();
        Assert.Equal("canh_vit", (string)hero["id"]!);
        Assert.Equal("striker", (string)hero["role"]!);
        Assert.Equal("front", (string)hero["recommendedRow"]!);
        Assert.Equal("stageReward", (string)hero["unlock"]!["type"]!);
        Assert.Equal("z1s1", (string)hero["unlock"]!["stageId"]!);
        var active = hero["skills"]![1]!.AsObject();
        Assert.Equal("active", (string)active["kind"]!);
        Assert.Equal("column", (string)active["targeting"]!["shape"]!);
        Assert.Equal("damage", (string)active["effects"]![0]!["type"]!);
        Assert.Equal("modifier", (string)hero["skills"]![2]!["passives"]![0]!["type"]!);
        Assert.Equal("damageDealtPct", (string)hero["skills"]![2]!["passives"]![0]!["stat"]!);

        var stage = JsonNode.Parse(EngineJson.Serialize(GameContent.StageById["z2s4"]))!.AsObject();
        Assert.Equal("vuon_noi", (string)stage["zoneId"]!);
        Assert.Equal("reserve", (string)stage["enemyPolicy"]!);
        Assert.Equal("balanced", (string)stage["enemyAi"]!["style"]!);
        Assert.Equal("tim_re", (string)stage["waves"]![0]![0]!["enemyId"]!);
        Assert.Equal("mam_non", (string)stage["summons"]![0]!["enemyId"]!);

        var boss = JsonNode.Parse(EngineJson.Serialize(GameContent.EnemyById["tim_re"]))!.AsObject();
        var summon = boss["skills"]!.AsArray().First(s => (string)s!["id"]! == "tim_nay_mam")!["effects"]![0]!;
        Assert.Equal("summon", (string)summon["type"]!);
        Assert.Equal("mam_non", (string)summon["templateId"]!);
    }

    [Fact]
    public void Json_RoundTrips_Bundle()
    {
        var json = EngineJson.Serialize(GameContent.Bundle);
        var back = EngineJson.Deserialize<ContentBundle>(json)!;
        Assert.Equal(GameContent.Heroes.Count, back.Heroes.Count);
        Assert.Equal(new StageRewardUnlock("z1s1"), back.Heroes.First(h => h.Id == "canh_vit").Unlock);
        Assert.Empty(ContentValidator.Validate(back, LocaleKeys()));
    }

    // ── Bang Hội (docs/DAC-TA-BANG-HOI.md 3.6) ──
    static ContentBundle WithGuild(Func<GuildConfig, GuildConfig> f) => B with { Guild = f(B.Guild) };

    [Fact]
    public void Guild_RealConfig_Valid_AndAllI18nKeysInLocale()
    {
        Assert.Empty(ContentValidator.Validate(B));
        var keys = LocaleKeys();
        var expected = new List<string>();
        foreach (var q in B.Guild.Quests) { expected.Add($"guildQuest.{q.Id}.name"); expected.Add($"guildQuest.{q.Id}.desc"); }
        foreach (var b in B.Guild.Bosses) { expected.Add($"guildBoss.{b.Id}.name"); expected.Add($"guildBoss.{b.Id}.desc"); }
        foreach (var o in B.Guild.Shop) expected.Add($"guildShop.{o.Id}.name");
        foreach (var e in B.Guild.Emblems) expected.Add($"guildEmblem.{e}.name");
        Assert.Equal(5 * 2 + 3 * 2 + 5 + 12, expected.Count);
        Assert.All(expected, k => Assert.Contains(k, keys));
        // Khoá bang nằm trong tập khoá bắt buộc của validator (thiếu khoá ở locale → bị bắt).
        Assert.All(expected, k => Assert.Contains(k, ContentValidator.CollectI18nKeys(B)));
        var missing = ContentValidator.Validate(B, keys.Where(k => k != "guildBoss.gb_san_ho.desc").ToHashSet());
        AssertHas(missing, "missingI18n");
    }

    [Fact]
    public void Guild_Config_SurvivesJsonRoundTrip_AndIsInCatalog()
    {
        var back = EngineJson.Deserialize<GuildConfig>(EngineJson.Serialize(B.Guild))!;
        Assert.Equal(B.Guild.Levels, back.Levels);
        Assert.Equal(B.Guild.Bosses.Select(b => b.Id), back.Bosses.Select(b => b.Id));
        Assert.Equal(B.Guild.Shop.Select(o => o.Id), back.Shop.Select(o => o.Id));
        Assert.Equal(GuildDonationTier.Large, back.Donations[2].Tier);
        var catalog = JsonNode.Parse(ContentCatalogBuilder.CurrentJson)!.AsObject();
        Assert.Equal("z1s4", (string)catalog["guild"]!["unlockStageId"]!);
        Assert.Equal("large", (string)catalog["guild"]!["donations"]![2]!["tier"]!);
        Assert.Equal("stageWins", (string)catalog["guild"]!["quests"]![0]!["counter"]!);
    }

    [Fact]
    public void Detects_BadGuildConfig()
    {
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { UnlockStageId = "khong_co" })), "brokenRef");
        // cấp: không bắt đầu ở xp 0, không liên tiếp, xp / sức chứa không tăng ngặt, sức chứa > 30
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Levels = [.. g.Levels.Skip(1)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Levels = [g.Levels[0] with { XpRequired = 5 }, .. g.Levels.Skip(1)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Levels = [g.Levels[0], g.Levels[1] with { XpRequired = 0 }, .. g.Levels.Skip(2)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Levels = [g.Levels[0], g.Levels[1] with { Capacity = 15 }, .. g.Levels.Skip(2)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Levels = [.. g.Levels.Take(5), g.Levels[5] with { Capacity = 31 }] })), "guild");
        // góp quỹ: thiếu một mức; giá không tăng
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Donations = [.. g.Donations.Take(2)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Donations = [g.Donations[0], g.Donations[1] with { Materials = 50 }, g.Donations[2]] })), "guild");
        // nhiệm vụ: id trùng, > 31
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Quests = [g.Quests[0], g.Quests[0]] })), "duplicateId");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with
        {
            Quests = Enumerable.Range(0, 32).Select(i => g.Quests[0] with { Id = "q" + i }).ToList(),
        })), "guild");
        // huy hiệu: thiếu / trùng
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Emblems = [.. g.Emblems.Skip(1)] })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Emblems = [g.Emblems[0], g.Emblems[0], .. g.Emblems.Skip(2)] })), "duplicateId");
    }

    [Fact]
    public void Detects_BadGuildBosses()
    {
        static ContentBundle Boss(Func<GuildBossDef, GuildBossDef> f) =>
            WithGuild(g => g with { Bosses = [f(g.Bosses[0]), .. g.Bosses.Skip(1)] });
        AssertHas(ContentValidator.Validate(Boss(b => b with { EnemyId = "khong_co" })), "brokenRef");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Escorts = [new EnemyPlacement("khong_co", 0, 6)] })), "brokenRef");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Summons = [new SummonRef("khong_co", 6)] })), "brokenRef");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Escorts = [new EnemyPlacement("kep_neo", b.BossSlot, 6)] })), "duplicateSlot");   // trùng slot boss
        AssertHas(ContentValidator.Validate(Boss(b => b with { Escorts = [new EnemyPlacement("kep_neo", 0, 6), new EnemyPlacement("kep_neo", 0, 6)] })), "duplicateSlot");
        AssertHas(ContentValidator.Validate(Boss(b => b with { BossSlot = 6 })), "invalidSlot");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Level = 0 })), "invalidLevel");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Level = 99 })), "invalidLevel");
        AssertHas(ContentValidator.Validate(Boss(b => b with { Tier = 2 })), "guild");
        AssertHas(ContentValidator.Validate(Boss(b => b with { HpPerMember = 0 })), "guild");
        AssertHas(ContentValidator.Validate(Boss(b => b with { HpPerMember = 100_000_000 })), "guild");   // ×30 > 2.000.000.000
        AssertHas(ContentValidator.Validate(Boss(b => b with { KillReward = new Reward(10, 0, "de_chan") })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Bosses = [g.Bosses[0], g.Bosses[0] with { Tier = 2 }] })), "duplicateId");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Bosses = [] })), "guild");
    }

    [Fact]
    public void Detects_BadGuildShop()
    {
        static ContentBundle Offer(Func<GuildShopOfferDef, GuildShopOfferDef> f) =>
            WithGuild(g => g with { Shop = [f(g.Shop[0]), .. g.Shop.Skip(1)] });
        AssertHas(ContentValidator.Validate(Offer(o => o with { RequiredLevel = 9 })), "guild");
        AssertHas(ContentValidator.Validate(Offer(o => o with { WeeklyLimit = 0 })), "guild");
        AssertHas(ContentValidator.Validate(Offer(o => o with { Reward = new Reward(100, 0, "de_chan") })), "guild");
        AssertHas(ContentValidator.Validate(Offer(o => o with { CostContribution = 0 })), "guild");
        AssertHas(ContentValidator.Validate(WithGuild(g => g with { Shop = [g.Shop[0], g.Shop[0]] })), "duplicateId");
    }
}

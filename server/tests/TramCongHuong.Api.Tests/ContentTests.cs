using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class ContentTests(ApiFixture api)
{
    [Fact]
    public async Task Content_cong_khai_dung_hinh_dang_va_ETag()
    {
        using var client = api.CreateClient(); // không token
        var res = await client.GetAsync("/api/content");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var etag = res.Headers.ETag?.Tag;
        Assert.NotNull(etag);

        var root = JsonNode.Parse(await res.Content.ReadAsStringAsync())!.AsObject();
        var version = root["version"]!.GetValue<string>();
        Assert.Equal(16, version.Length);
        Assert.Matches("^[0-9a-f]{16}$", version);
        Assert.Equal($"\"{version}\"", etag);

        foreach (var key in new[] { "heroes", "enemies", "zones", "stages", "contracts", "challenges", "arenaBots" })
            Assert.True(root[key] is JsonArray { Count: > 0 }, $"{key} phải là mảng không rỗng");
        Assert.Equal(GameContent.Heroes.Count, root["heroes"]!.AsArray().Count);
        Assert.Equal(GameContent.Stages.Count, root["stages"]!.AsArray().Count);
        Assert.Equal(GameContent.Stages[0].Id, root["stages"]![0]!["id"]!.GetValue<string>()); // đúng thứ tự chiến dịch
        Assert.Equal(GameContent.Balance.MaxLevel, root["balance"]!["maxLevel"]!.GetValue<int>());
        Assert.Equal(120, root["balance"]!["dailyResetUtcOffsetMinutes"]!.GetValue<int>());
        var supply = root["balance"]!["supply"]!;
        Assert.Equal("z1s3", supply["unlockStageId"]!.GetValue<string>());
        Assert.Equal(6, supply["baseRatePerHour"]!.GetValue<int>());
        Assert.Equal(3, supply["ratePerClearedStage"]!.GetValue<int>());
        Assert.Equal(8, supply["capHours"]!.GetValue<int>());
        Assert.Equal(3, supply["dailyCrateRateHours"]!.GetValue<int>());
        Assert.Equal(1, supply["dailyCrateTokens"]!.GetValue<int>());
        Assert.NotNull(root["rules"]!["energyCap"]);
        Assert.Equal(GameContent.Skills.Count, root["skills"]!.AsObject().Count);
        Assert.NotNull(root["skills"]!["de_chan_basic"]);

        // Quy ước dây: enum là chuỗi camelCase (kể cả khi làm khoá), union phân biệt bằng `type`, trường vắng ghi null.
        var hero0 = root["heroes"]![0]!;
        Assert.Contains(hero0["role"]!.GetValue<string>(), new[] { "tank", "striker", "healer", "support", "controller" });
        Assert.Contains(hero0["unlock"]!["type"]!.GetValue<string>(), new[] { "starter", "stageReward", "contract" });
        Assert.Contains(hero0["recommendedRow"]!.GetValue<string>(), new[] { "front", "back" });
        var skill0 = hero0["skills"]![0]!;
        Assert.Equal("basic", skill0["kind"]!.GetValue<string>());
        Assert.NotNull(skill0["effects"]![0]!["type"]);
        Assert.True(skill0.AsObject().ContainsKey("channel")); // vắng → có khoá, giá trị null
        var statusDefaults = root["rules"]!["statusDefaults"]!.AsObject();
        foreach (var status in new[] { "mark", "slow", "taunt", "stun", "corrode", "regen", "atkUp", "defUp", "defDown" })
            Assert.True(statusDefaults.ContainsKey(status), $"rules.statusDefaults.{status}");
        Assert.Equal(GameContent.Rules.MaxRounds, root["rules"]!["maxRounds"]!.GetValue<int>());
        Assert.NotNull(root["stages"]![0]!["firstClearReward"]!["unlockHeroes"]);
        Assert.NotNull(root["stages"]![0]!["enemyAi"]!["style"]);

        // heroStats[heroId] = chỉ số 0..maxLevel, phần tử 0 giống cấp 1.
        var stats = root["heroStats"]!.AsObject();
        Assert.Equal(GameContent.Heroes.Count, stats.Count);
        foreach (var hero in GameContent.Heroes)
        {
            var arr = stats[hero.Id]!.AsArray();
            Assert.Equal(GameContent.Balance.MaxLevel + 1, arr.Count);
            Assert.Equal(arr[1]!.ToJsonString(), arr[0]!.ToJsonString());
            var expected = GameContent.StatsAtLevel(hero.BaseStats, 5, GameContent.Balance.HeroGrowthPctPerLevel);
            Assert.Equal(expected.Hp, arr[5]!["hp"]!.GetValue<int>());
            Assert.Equal(expected.Atk, arr[5]!["atk"]!.GetValue<int>());
        }
    }

    [Fact]
    public async Task If_None_Match_khop_tra_304_va_phien_ban_on_dinh()
    {
        using var client = api.CreateClient();
        var first = await client.GetAsync("/api/content");
        var etag = first.Headers.ETag!.Tag;
        var again = await client.GetAsync("/api/content");
        Assert.Equal(etag, again.Headers.ETag!.Tag);

        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        req.Headers.TryAddWithoutValidation("If-None-Match", etag);
        var cached = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.NotModified, cached.StatusCode);
        Assert.Empty(await cached.Content.ReadAsStringAsync());

        using var other = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        other.Headers.TryAddWithoutValidation("If-None-Match", "\"khac\"");
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(other)).StatusCode);
    }
}

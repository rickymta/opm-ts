using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using TramCongHuong.Api.Tests.Infrastructure;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Luồng tân thủ phân nhánh theo phe qua HTTP + SignalR thật: `/api/onboarding/common-seen | faction | mentor-seen`,
/// hồ sơ schema v3 (`faction`, `onboarding`).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class OnboardingTests(ApiFixture api)
{
    private const string CommonSeen = "/api/onboarding/common-seen";
    private const string ChooseFaction = "/api/onboarding/faction";
    private const string MentorSeen = "/api/onboarding/mentor-seen";

    private static (string? Faction, string Onboarding) State(JsonElement view)
    {
        var faction = view.At("profile", "faction");
        return (faction.ValueKind == JsonValueKind.Null ? null : faction.GetString(), view.At("profile", "onboarding").GetString()!);
    }

    private Task<(string Data, int Version, long Revision)> ProfileRowAsync(Guid userId) => api.WithDbAsync(async db =>
    {
        var row = await db.Profiles.AsNoTracking().SingleAsync(p => p.UserId == userId);
        return (row.Data, row.Version, row.Revision);
    });

    /// <summary>Gửi một lệnh phải thành công và trả đúng MỘT `profileUpdated` nó đẩy về.</summary>
    private static async Task<JsonElement> CommandAsync(Player p, string path, object? body = null)
    {
        await p.AcceptAsync(p.PostAsync(path, body));
        return await p.Hub.WaitForAsync("profileUpdated");
    }

    [Fact]
    public async Task Hai_tai_khoan_moi_di_hai_nhanh_marine_va_pirate()
    {
        await using var marine = await Player.CreateAsync(api);
        await using var pirate = await Player.CreateAsync(api);

        foreach (var (player, faction) in new[] { (marine, "marine"), (pirate, "pirate") })
        {
            // Hồ sơ mới: chưa chọn phe, đang ở phần hướng dẫn chung.
            var view = await player.SyncProfileAsync();
            Assert.Equal(TramCongHuong.Game.Profile.CurrentVersion, view.At("profile", "version").GetInt32());
            Assert.Equal((null, "common"), State(view));

            Assert.Equal((null, "faction"), State(await CommandAsync(player, CommonSeen)));
            // Lưu phe thành công → người hướng dẫn của phe tiếp quản.
            Assert.Equal((faction, "mentor"), State(await CommandAsync(player, ChooseFaction, new { faction })));
            Assert.Equal((faction, "done"), State(await CommandAsync(player, MentorSeen)));

            // Mỗi lệnh đẩy đúng một profileUpdated; phần còn lại của hồ sơ không đổi.
            await player.Hub.ExpectNothingAsync();
            var final = await player.SyncProfileAsync();
            Assert.Equal((faction, "done"), State(final));
            Assert.Equal("battle", final.At("profile", "tutorial").GetString());
            Assert.Equal(view.At("profile", "resources").GetRawText(), final.At("profile", "resources").GetRawText());
            Assert.Equal(view.At("profile", "roster").GetRawText(), final.At("profile", "roster").GetRawText());
            Assert.Equal(view.GetProperty("derived").GetRawText(), final.GetProperty("derived").GetRawText()); // phe không đổi mở khoá
        }

        // Hai người chơi độc lập: mỗi người đúng phe của mình.
        Assert.Equal(("marine", "done"), State(await marine.SyncProfileAsync()));
        Assert.Equal(("pirate", "done"), State(await pirate.SyncProfileAsync()));
    }

    [Fact]
    public async Task Ba_lenh_idempotent_va_chon_lai_phe_khac_tra_409()
    {
        await using var p = await Player.CreateAsync(api);

        // mentor-seen khi chưa tới bước mentor: 202, không đổi gì.
        Assert.Equal((null, "common"), State(await CommandAsync(p, MentorSeen)));

        Assert.Equal((null, "faction"), State(await CommandAsync(p, CommonSeen)));
        var afterCommon = await ProfileRowAsync(p.Id);
        Assert.Equal((null, "faction"), State(await CommandAsync(p, CommonSeen))); // gửi lại
        Assert.Equal(afterCommon, await ProfileRowAsync(p.Id)); // lệnh không đổi gì thì không ghi DB

        Assert.Equal(("pirate", "mentor"), State(await CommandAsync(p, ChooseFaction, new { faction = "pirate" })));
        var afterChoice = await ProfileRowAsync(p.Id);

        // Gửi lại đúng phe đã lưu (bấm hai lần / thử lại sau khi mất mạng): 202, không đổi gì.
        Assert.Equal(("pirate", "mentor"), State(await CommandAsync(p, ChooseFaction, new { faction = "pirate" })));
        Assert.Equal(afterChoice, await ProfileRowAsync(p.Id));
        // common-seen sau khi đã chọn phe: không kéo lùi mốc.
        Assert.Equal(("pirate", "mentor"), State(await CommandAsync(p, CommonSeen)));

        // Phe khác → 409, không đẩy gì, hồ sơ giữ nguyên.
        var conflict = ExpectError(await p.PostAsync(ChooseFaction, new { faction = "marine" }), HttpStatusCode.Conflict, "factionAlreadyChosen");
        Assert.True(conflict.Body.TryGetProperty("detail", out _));
        await p.Hub.ExpectNothingAsync();
        Assert.Equal(afterChoice, await ProfileRowAsync(p.Id));

        Assert.Equal(("pirate", "done"), State(await CommandAsync(p, MentorSeen)));
        Assert.Equal(("pirate", "done"), State(await CommandAsync(p, MentorSeen)));
        // Xong phần mở đầu rồi vẫn không đổi được phe, và gửi lại đúng phe không kéo mốc về mentor.
        ExpectError(await p.PostAsync(ChooseFaction, new { faction = "marine" }), HttpStatusCode.Conflict, "factionAlreadyChosen");
        Assert.Equal(("pirate", "done"), State(await CommandAsync(p, ChooseFaction, new { faction = "pirate" })));
    }

    [Fact]
    public async Task Chon_phe_dong_thoi_hai_phe_khac_nhau_chi_luu_mot()
    {
        await using var p = await Player.CreateAsync(api);
        var results = await Task.WhenAll(
            p.PostAsync(ChooseFaction, new { faction = "marine" }),
            p.PostAsync(ChooseFaction, new { faction = "pirate" }));

        Assert.Single(results, r => r.Status == HttpStatusCode.Accepted);
        ExpectError(results.Single(r => r.Status != HttpStatusCode.Accepted), HttpStatusCode.Conflict, "factionAlreadyChosen");
        var saved = State(await p.Hub.WaitForAsync("profileUpdated"));
        Assert.Equal("mentor", saved.Onboarding);
        Assert.Contains(saved.Faction, new[] { "marine", "pirate" });
        Assert.Equal(saved, State(await p.SyncProfileAsync()));
    }

    [Theory]
    [InlineData("""{}""")]
    [InlineData("""{"faction":null}""")]
    [InlineData("""{"faction":"ninja"}""")]
    [InlineData("""{"faction":""}""")]
    [InlineData("""{"faction":1}""")]
    [InlineData("""{"faction":["marine"]}""")]
    [InlineData("""{"phe":"marine"}""")]
    [InlineData("""{"faction":"marine" """)]
    [InlineData("null")]
    [InlineData("")]
    public async Task Body_chon_phe_sai_tra_400_validation_va_khong_luu_gi(string rawBody)
    {
        await using var p = await Player.CreateAsync(api);
        var before = await ProfileRowAsync(p.Id);

        using var res = await p.User.Http.PostAsync(ChooseFaction, TestHelpers.JsonBody(rawBody));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("validation", doc.Code());

        await p.Hub.ExpectNothingAsync();
        Assert.Equal(before, await ProfileRowAsync(p.Id));
        Assert.Equal((null, "common"), State(await p.SyncProfileAsync())); // vẫn chưa có phe
    }

    [Fact]
    public async Task Ket_noi_moi_dang_nhap_lai_va_sync_tiep_tuc_dung_nhanh_dung_buoc()
    {
        await using var p = await Player.CreateAsync(api);
        await CommandAsync(p, CommonSeen);

        // Tải lại trang giữa bước chọn phe: vẫn ở bước chọn, chưa có phe.
        await using (var reloaded = await api.ConnectHubAsync(p.User.Token))
        {
            await p.AcceptAsync(p.PostAsync("/api/session/sync"));
            Assert.Equal((null, "faction"), State(await reloaded.WaitForAsync("profileUpdated")));
        }

        await p.DrainAsync();
        await CommandAsync(p, ChooseFaction, new { faction = "marine" });

        // Đăng nhập lại (token mới) + kết nối mới: đúng phe, đúng mốc `mentor` (người hướng dẫn của phe đang dặn dò).
        using var anon = api.CreateClient();
        var login = await anon.PostAsJsonAsync("/api/auth/login", new { username = p.User.Username, password = p.User.Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        using var loginDoc = await login.ReadJsonAsync();
        var token = loginDoc.RootElement.GetProperty("token").GetString()!;
        await using (var again = await api.ConnectHubAsync(token))
        {
            using var http = api.CreateClient(token);
            Assert.Equal(HttpStatusCode.Accepted, (await http.PostAsync("/api/session/sync", null)).StatusCode);
            Assert.Equal(("marine", "mentor"), State(await again.WaitForAsync("profileUpdated")));

            // Tiếp tục từ đúng bước đó trên phiên mới.
            Assert.Equal(HttpStatusCode.Accepted, (await http.PostAsync(MentorSeen, null)).StatusCode);
            Assert.Equal(("marine", "done"), State(await again.WaitForAsync("profileUpdated", v => State(v).Onboarding == "done")));
        }
    }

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

    private Task InsertV2Async(Guid userId, string json) => api.WithDbAsync(db =>
        db.Profiles.Where(p => p.UserId == userId).ExecuteUpdateAsync(s => s.SetProperty(p => p.Data, json).SetProperty(p => p.Version, 2)));

    [Fact]
    public async Task Ho_so_v2_trong_DB_doc_thanh_v4_chua_chon_phe_va_tien_do_nguyen_ven()
    {
        await using var p = await Player.CreateAsync(api);
        await InsertV2Async(p.Id, V2Veteran);
        using var v2 = JsonDocument.Parse(V2Veteran);

        var view = await p.SyncProfileAsync();
        var profile = view.GetProperty("profile");
        Assert.Equal(4, profile.GetProperty("version").GetInt32());
        // Hồ sơ cũ thiếu phe = chưa chọn; đã có tiến độ nên được nhắc chọn phe (không bắt xem lại phần chung).
        Assert.Equal((null, "faction"), State(view));
        // GIỮ NGUYÊN mọi trường của hồ sơ v2.
        foreach (var field in v2.RootElement.EnumerateObject().Where(f => f.Name != "version"))
            Assert.True(JsonElement.DeepEquals(field.Value, profile.GetProperty(field.Name)),
                $"trường `{field.Name}` bị đổi: {field.Value.GetRawText()} → {profile.GetProperty(field.Name).GetRawText()}");
        Assert.Equal(v2.RootElement.EnumerateObject().Count() + 3, profile.EnumerateObject().Count());
        Assert.Contains("z1s3", view.At("derived", "unlockedStageIds").Items().Select(s => s.GetString()));

        // Bản đã migrate được lưu lại ở v4.
        var row = await ProfileRowAsync(p.Id);
        Assert.Equal(4, row.Version);
        using (var stored = JsonDocument.Parse(row.Data))
        {
            Assert.Equal(4, stored.RootElement.GetProperty("version").GetInt32());
            Assert.Equal("faction", stored.RootElement.GetProperty("onboarding").GetString());
            Assert.Equal(845, stored.RootElement.At("resources", "materials").GetInt32());
        }
        // Không có giao dịch thưởng "mới" nào bị ghi nhầm vào sổ khi migrate.
        Assert.Equal(0, await api.WithDbAsync(db => db.RewardLedger.CountAsync(l => l.UserId == p.Id)));

        // Chọn phe trên hồ sơ cũ: lưu phe, tiến độ vẫn nguyên.
        var chosen = await CommandAsync(p, ChooseFaction, new { faction = "pirate" });
        Assert.Equal(("pirate", "mentor"), State(chosen));
        Assert.Equal(845, chosen.At("profile", "resources", "materials").GetInt32());
        Assert.Equal(5, chosen.At("profile", "roster", "de_chan", "level").GetInt32());
        Assert.Equal(3, chosen.At("profile", "stages", "z1s1", "clears").GetInt32());
        Assert.Equal(8, chosen.At("profile", "nextRunSeq").GetInt32());

        // Và vẫn chơi tiếp được như cũ (onboarding không chặn trận).
        var (_, update) = await p.StartBattleAsync("z1s3", slots: ["canh_vit", "de_chan", null, "tia_noi", null, "va_mach"]);
        Assert.Equal("r8", update.GetProperty("runId").GetString());
    }

    [Fact]
    public async Task Ho_so_v2_moi_tinh_doc_thanh_v4_o_buoc_common_va_choi_duoc_ngay_khi_chua_chon_phe()
    {
        await using var p = await Player.CreateAsync(api);
        await InsertV2Async(p.Id, """{"version":2,"tutorial":"battle","stages":{},"resources":{"materials":0,"tokens":0}}""");

        Assert.Equal((null, "common"), State(await p.SyncProfileAsync()));
        Assert.Equal(4, (await ProfileRowAsync(p.Id)).Version);

        // Client tự dẫn luồng: server không chặn mở trận khi phần mở đầu chưa xong.
        var (battleId, _) = await p.StartBattleAsync();
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal(battleId, view.GetProperty("activeBattleId").GetString());
        Assert.Equal((null, "common"), State(view));
        // Và chọn phe giữa lúc đang có trận dở vẫn được.
        var chosen = await CommandAsync(p, ChooseFaction, new { faction = "marine" });
        Assert.Equal(("marine", "mentor"), State(chosen));
        Assert.Equal(battleId, chosen.GetProperty("activeBattleId").GetString());
    }

    /// <summary>Giả lập lỗi lưu (DB từ chối ghi) khi bật cờ.</summary>
    private sealed class FailingSaves : SaveChangesInterceptor
    {
        public volatile bool Enabled;

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default) =>
            Enabled ? throw new InvalidOperationException("lỗi lưu giả lập") : base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    [Fact]
    public async Task Luu_phe_that_bai_tra_500_saveFailed_khong_day_gi_ho_so_giu_nguyen_roi_thu_lai_duoc()
    {
        var saves = new FailingSaves();
        await using var flaky = api.CreateFactory(b => b.ConfigureTestServices(s => s.AddSingleton<IInterceptor>(saves)));
        using var user = await api.RegisterAsync();
        using var http = ApiFixture.CreateClient(flaky, user.Token);
        await using var hub = await HubClient.ConnectAsync(flaky.Server, user.Token);

        Assert.Equal(HttpStatusCode.Accepted, (await http.PostAsync(CommonSeen, null)).StatusCode);
        Assert.Equal((null, "faction"), State(await hub.WaitForAsync("profileUpdated")));
        var before = await ProfileRowAsync(user.Id);

        // Lưu thất bại: 500 saveFailed, không đẩy gì, hồ sơ nguyên vẹn → client ở lại bước chọn phe.
        saves.Enabled = true;
        using (var failed = await http.PostAsJsonAsync(ChooseFaction, new { faction = "pirate" }))
        {
            Assert.Equal(HttpStatusCode.InternalServerError, failed.StatusCode);
            using var doc = await failed.ReadJsonAsync();
            Assert.Equal("saveFailed", doc.Code());
            Assert.DoesNotContain("lỗi lưu giả lập", doc.RootElement.GetRawText());
        }
        await hub.ExpectNothingAsync();
        Assert.Equal(before, await ProfileRowAsync(user.Id));

        // Hết lỗi: sync vẫn thấy bước chọn phe, chưa có phe; thử lại (kể cả chọn phe KHÁC) thành công.
        saves.Enabled = false;
        Assert.Equal(HttpStatusCode.Accepted, (await http.PostAsync("/api/session/sync", null)).StatusCode);
        Assert.Equal((null, "faction"), State(await hub.WaitForAsync("profileUpdated")));
        Assert.Equal(HttpStatusCode.Accepted, (await http.PostAsJsonAsync(ChooseFaction, new { faction = "marine" })).StatusCode);
        Assert.Equal(("marine", "mentor"), State(await hub.WaitForAsync("profileUpdated")));
    }

    [Fact]
    public async Task Bo_qua_huong_dan_va_dat_lai_ho_so_theo_quy_tac_phe()
    {
        await using var p = await Player.CreateAsync(api);

        // Bỏ qua khi chưa có phe: hướng dẫn xong, nhưng vẫn dừng ở bước chọn phe.
        var skipped = await CommandAsync(p, "/api/tutorial/skip");
        Assert.Equal("done", skipped.At("profile", "tutorial").GetString());
        Assert.Equal((null, "faction"), State(skipped));

        // Chọn phe rồi bỏ qua lần nữa: xong luôn phần mở đầu.
        Assert.Equal(("pirate", "mentor"), State(await CommandAsync(p, ChooseFaction, new { faction = "pirate" })));
        Assert.Equal(("pirate", "done"), State(await CommandAsync(p, "/api/tutorial/skip")));

        // Đặt lại hồ sơ: mất phe, về lại phần chung — và chỉ lúc này mới chọn được phe khác.
        var reset = await CommandAsync(p, "/api/profile/reset", new { confirm = true });
        Assert.Equal((null, "common"), State(reset));
        Assert.Equal("battle", reset.At("profile", "tutorial").GetString());
        Assert.Equal(("marine", "mentor"), State(await CommandAsync(p, ChooseFaction, new { faction = "marine" })));
    }

    [Fact]
    public async Task Ba_endpoint_onboarding_can_dang_nhap()
    {
        using var anon = api.CreateClient();
        foreach (var path in new[] { CommonSeen, ChooseFaction, MentorSeen })
        {
            using var res = await anon.PostAsJsonAsync(path, new { faction = "marine" });
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
            using var doc = await res.ReadJsonAsync();
            Assert.Equal("unauthorized", doc.Code());
        }
    }
}

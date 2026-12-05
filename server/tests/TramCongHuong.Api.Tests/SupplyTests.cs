using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Trạm Tiếp Tế + đồng hồ test (docs/DAC-TA-TRAM-TIEP-TE.md 7.2). Thời gian chỉ điều khiển bằng đồng hồ giả, không `Task.Delay`.</summary>
[Collection(ApiCollection.Name)]
public sealed class SupplyTests(ApiFixture api)
{
    private const string Collect = "/api/supply/collect";
    private const string Daily = "/api/supply/daily";

    /// <summary>Sửa trực tiếp hồ sơ trong DB (dựng tình huống mà chơi thật tốn nhiều lượt).</summary>
    private Task EditProfileAsync(Guid userId, Action<Profile> edit) => api.WithDbAsync(async db =>
    {
        var row = await db.Profiles.SingleAsync(p => p.UserId == userId);
        var profile = ProfileMigrator.Load(row.Data).Profile;
        edit(profile);
        row.Data = ProfileJson.Serialize(profile);
        row.Revision++;
        await db.SaveChangesAsync();
    });

    private static void ClearTo(Profile p, params string[] stages)
    {
        foreach (var id in stages) p.Stages[id] = new StageProgress { Clears = 1, BestRounds = 5 };
    }

    private static readonly string[] ToZ1S3 = ["z1s1", "z1s2", "z1s3"];

    /// <summary>Người chơi trên server đồng hồ giả, hồ sơ đã qua z1s1–z1s3 (tutorial xong), đã xả thông điệp cũ.</summary>
    private async Task<Player> UnlockedAsync(ClockedApi clocked)
    {
        var p = await clocked.CreatePlayerAsync();
        await p.SyncProfileAsync(); // tạo hàng hồ sơ
        await EditProfileAsync(p.Id, x => { ClearTo(x, ToZ1S3); x.Tutorial = TutorialStep.Done; });
        return p;
    }

    /// <summary>Gửi lệnh phải thành công; trả `profileUpdated` nó đẩy.</summary>
    private static async Task<JsonElement> OkAsync(Player p, string path)
    {
        await p.AcceptAsync(p.PostAsync(path));
        return await p.Hub.WaitForAsync("profileUpdated");
    }

    private static int Materials(JsonElement view) => view.At("profile", "resources", "materials").GetInt32();
    private static int Tokens(JsonElement view) => view.At("profile", "resources", "tokens").GetInt32();

    private Task<List<(string TxId, string? Payload)>> SupplyLedgerAsync(Guid userId) => api.WithDbAsync(async db =>
        (await db.RewardLedger.AsNoTracking().Where(l => l.UserId == userId && l.TxId.StartsWith("supply:"))
            .OrderBy(l => l.Id).Select(l => new { l.TxId, l.Payload }).ToListAsync()).Select(l => (l.TxId, l.Payload)).ToList());

    // ═══ Luật ═══════════════════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Khoa_khi_chua_qua_z1s3()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await api2.CreatePlayerAsync();
        await p.SyncProfileAsync();

        var c = ExpectError(await p.PostAsync(Collect), HttpStatusCode.Forbidden, "locked");
        Assert.Equal("supply", c.Body.GetProperty("detail").GetString());
        var d = ExpectError(await p.PostAsync(Daily), HttpStatusCode.Forbidden, "locked");
        Assert.Equal("supply", d.Body.GetProperty("detail").GetString());
        await p.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Sync_co_serverNow_va_derived_supply()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);

        var view = await p.SyncProfileAsync();
        Assert.Equal(GameCalendar.FormatUtc(api2.Clock.GetUtcNow().UtcDateTime), view.GetProperty("serverNow").GetString());
        var s = view.At("derived", "supply");
        Assert.True(s.GetProperty("unlocked").GetBoolean());
        Assert.Equal("z1s3", s.GetProperty("requiredStageId").GetString());
        Assert.Equal(15, s.GetProperty("ratePerHour").GetInt32());
        Assert.Equal(120, s.GetProperty("capAmount").GetInt32());
        Assert.Equal(8, s.GetProperty("capHours").GetInt32());
        Assert.Equal(120, s.GetProperty("storedAmount").GetInt32());
        Assert.Equal(JsonValueKind.Null, s.GetProperty("accrualStartAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, s.GetProperty("fullAt").ValueKind);
        Assert.True(s.GetProperty("isFull").GetBoolean());
        Assert.True(s.GetProperty("dailyAvailable").GetBoolean());
        Assert.Equal(GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(api2.Clock.UtcNow)), s.GetProperty("nextDailyAt").GetString());
        Assert.Equal(45, s.At("dailyCrate", "materials").GetInt32());
        Assert.Equal(1, s.At("dailyCrate", "tokens").GetInt32());
        Assert.Equal(4, view.At("profile", "supply").EnumerateObject().Count());
        Assert.Equal(4, view.At("profile", "version").GetInt32());
    }

    [Fact]
    public async Task Qua_mo_cua_va_nhan_lai()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var before = Materials(await p.SyncProfileAsync());

        var view = await OkAsync(p, Collect);
        Assert.Equal(before + 120, Materials(view));
        Assert.Equal(GameCalendar.FormatUtc(api2.Clock.UtcNow), view.At("profile", "supply", "accrualStartAt").GetString());
        Assert.Equal(1, view.At("profile", "supply", "collectCount").GetInt32());
        Assert.Equal(0, view.At("derived", "supply", "storedAmount").GetInt32());

        ExpectError(await p.PostAsync(Collect), HttpStatusCode.Conflict, "supplyEmpty");
        await p.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Tich_luy_theo_gio()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var m0 = Materials(await p.SyncProfileAsync());
        await OkAsync(p, Collect);

        api2.Clock.Advance(TimeSpan.FromHours(1));
        var synced = await p.SyncProfileAsync();
        Assert.Equal(15, synced.At("derived", "supply", "storedAmount").GetInt32());
        Assert.Equal(GameCalendar.FormatUtc(api2.Clock.UtcNow), synced.GetProperty("serverNow").GetString());

        var view = await OkAsync(p, Collect);
        Assert.Equal(m0 + 120 + 15, Materials(view));
    }

    [Fact]
    public async Task Giu_phan_le_khi_nhan_mot_phan()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var m0 = Materials(await p.SyncProfileAsync());
        var first = await OkAsync(p, Collect);                       // mốc T0
        api2.Clock.Advance(TimeSpan.FromMinutes(150));
        var partial = await OkAsync(p, Collect);                      // floor(15 × 2,5) = 37; mốc T0 + 148 phút
        Assert.Equal(Materials(first) + 37, Materials(partial));
        Assert.Equal(m0 + 120 + 37, Materials(partial));

        // Còn dư 2 phút (0,5 đơn vị): +1 phút → 3 phút = 0,75 đơn vị → chưa có; +1 phút nữa (4 phút) → đúng 1 đơn vị.
        api2.Clock.Advance(TimeSpan.FromMinutes(1));
        ExpectError(await p.PostAsync(Collect), HttpStatusCode.Conflict, "supplyEmpty");
        api2.Clock.Advance(TimeSpan.FromMinutes(1));
        var more = await OkAsync(p, Collect);
        Assert.Equal(Materials(partial) + 1, Materials(more));
    }

    [Fact]
    public async Task Suc_chua_kep_va_khi_day_thi_nhan_het()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var m0 = Materials(await p.SyncProfileAsync());
        await OkAsync(p, Collect);

        api2.Clock.Advance(TimeSpan.FromHours(30));
        var s = (await p.SyncProfileAsync()).At("derived", "supply");
        Assert.Equal(120, s.GetProperty("storedAmount").GetInt32());
        Assert.True(s.GetProperty("isFull").GetBoolean());
        Assert.Equal(JsonValueKind.Null, s.GetProperty("fullAt").ValueKind);

        var view = await OkAsync(p, Collect);
        Assert.Equal(m0 + 240, Materials(view));
    }

    [Fact]
    public async Task Ruong_qua_bien_reset_05h_gio_Viet_Nam()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var v0 = await p.SyncProfileAsync();
        var (m0, t0) = (Materials(v0), Tokens(v0));

        var reset = GameCalendar.NextDailyResetUtc(api2.Clock.UtcNow);
        api2.Clock.SetUtcNow(new DateTimeOffset(reset.AddSeconds(-1), TimeSpan.Zero));
        var day1 = GameCalendar.GameDay(reset.AddSeconds(-1));
        var day2 = GameCalendar.GameDay(reset.AddSeconds(1));
        Assert.NotEqual(day1, day2);

        var first = await OkAsync(p, Daily);
        Assert.Equal(m0 + 45, Materials(first));
        Assert.Equal(t0 + 1, Tokens(first));
        Assert.Equal(day1, first.At("profile", "supply", "lastDailyDay").GetString());
        Assert.False(first.At("derived", "supply", "dailyAvailable").GetBoolean());

        ExpectError(await p.PostAsync(Daily), HttpStatusCode.Conflict, "supplyDailyClaimed");
        api2.Clock.Advance(TimeSpan.FromSeconds(2));
        var second = await OkAsync(p, Daily);
        Assert.Equal(t0 + 2, Tokens(second));
        Assert.Equal(m0 + 90, Materials(second));

        var ledger = await SupplyLedgerAsync(p.Id);
        Assert.Equal([$"supply:daily:{day1}", $"supply:daily:{day2}"], ledger.Select(l => l.TxId));
    }

    [Fact]
    public async Task Dong_thoi_hai_lenh_nhan_chi_mot_thanh_cong()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        var m0 = Materials(await p.SyncProfileAsync());

        var results = await Task.WhenAll(p.PostAsync(Collect), p.PostAsync(Collect));
        Assert.Single(results, r => r.Status == HttpStatusCode.Accepted);
        var loser = Assert.Single(results, r => r.Status == HttpStatusCode.Conflict);
        Assert.Equal("supplyEmpty", loser.Code);

        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal(m0 + 120, Materials(view));
        await p.Hub.ExpectNothingAsync();
        Assert.Equal(["supply:collect:1"], (await SupplyLedgerAsync(p.Id)).Select(l => l.TxId));
    }

    [Fact]
    public async Task Dong_thoi_ba_lenh_mo_ruong_chi_mot_thanh_cong()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();

        var results = await Task.WhenAll(p.PostAsync(Daily), p.PostAsync(Daily), p.PostAsync(Daily));
        Assert.Single(results, r => r.Status == HttpStatusCode.Accepted);
        Assert.Equal(2, results.Count(r => r.Status == HttpStatusCode.Conflict && r.Code == "supplyDailyClaimed"));
        await p.Hub.WaitForAsync("profileUpdated");
        await p.Hub.ExpectNothingAsync();
        Assert.Single(await SupplyLedgerAsync(p.Id));
    }

    [Fact]
    public async Task So_thuong_co_payload()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();
        await OkAsync(p, Collect);
        await OkAsync(p, Daily);

        var ledger = await SupplyLedgerAsync(p.Id);
        Assert.Equal(2, ledger.Count);
        using var collect = JsonDocument.Parse(ledger[0].Payload!);
        Assert.Equal("supply:collect:1", ledger[0].TxId);
        Assert.Equal("supplyCollect", collect.RootElement.GetProperty("kind").GetString());
        Assert.Equal(120, collect.RootElement.At("reward", "materials").GetInt32());
        Assert.Equal(0, collect.RootElement.At("reward", "tokens").GetInt32());
        using var daily = JsonDocument.Parse(ledger[1].Payload!);
        Assert.Equal("supplyDaily", daily.RootElement.GetProperty("kind").GetString());
        Assert.Equal(45, daily.RootElement.At("reward", "materials").GetInt32());
        Assert.Equal(1, daily.RootElement.At("reward", "tokens").GetInt32());
    }

    [Fact]
    public async Task Dang_co_tran_do_van_nhan_duoc_va_profileUpdated_mang_activeBattleId()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();
        var (battleId, _) = await p.StartBattleAsync("z1s4");
        await p.Hub.WaitForAsync("profileUpdated");

        var view = await OkAsync(p, Collect);
        Assert.Equal(battleId, view.GetProperty("activeBattleId").GetString());
        var daily = await OkAsync(p, Daily);
        Assert.Equal(battleId, daily.GetProperty("activeBattleId").GetString());
    }

    [Fact]
    public async Task Dat_lai_ho_so_van_khoa_ruong_cua_cung_ngay()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();
        await OkAsync(p, Daily);
        await OkAsync(p, Collect);

        await p.AcceptAsync(p.PostAsync("/api/profile/reset", new { confirm = true }));
        var reset = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal(0, reset.At("profile", "supply", "collectCount").GetInt32());
        Assert.Empty(reset.At("profile", "supply", "recentTx").Items());
        Assert.NotEqual(JsonValueKind.Null, reset.At("profile", "supply", "lastDailyDay").ValueKind);
        Assert.Empty(await SupplyLedgerAsync(p.Id));

        await EditProfileAsync(p.Id, x => ClearTo(x, ToZ1S3));
        ExpectError(await p.PostAsync(Daily), HttpStatusCode.Conflict, "supplyDailyClaimed");
        // Kho thì không bị khoá: hồ sơ mới thấy kho đầy sẵn.
        var view = await OkAsync(p, Collect);
        Assert.Equal(120, Materials(view));
    }

    [Fact]
    public async Task Hinh_dang_loi_409_supplyEmpty()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();
        await OkAsync(p, Collect);

        var res = ExpectError(await p.PostAsync(Collect), HttpStatusCode.Conflict, "supplyEmpty");
        Assert.Equal(JsonValueKind.Null, res.Body.GetProperty("detail").ValueKind);
        var names = res.Body.EnumerateObject().Select(x => x.Name).ToHashSet();
        Assert.Subset(new HashSet<string> { "code", "detail", "formationCodes", "lockReason" }, names);
        Assert.Contains("code", names);
        Assert.Contains("detail", names);
    }

    [Fact]
    public async Task Ho_so_v3_trong_DB_len_v4_va_nhan_duoc_qua_mo_cua()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await p.SyncProfileAsync();
        // Hạ hồ sơ về v3 (không có khối supply) như tài khoản cũ.
        await api.WithDbAsync(async db =>
        {
            var row = await db.Profiles.SingleAsync(x => x.UserId == p.Id);
            var node = System.Text.Json.Nodes.JsonNode.Parse(row.Data)!.AsObject();
            node.Remove("supply");
            node["version"] = 3;
            row.Data = node.ToJsonString();
            row.Version = 3;
            row.Revision++;
            await db.SaveChangesAsync();
        });

        var view = await p.SyncProfileAsync();
        Assert.Equal(4, view.At("profile", "version").GetInt32());
        Assert.Equal(120, view.At("derived", "supply", "storedAmount").GetInt32());
        Assert.True(view.At("derived", "supply", "dailyAvailable").GetBoolean());
        Assert.Equal(4, (await api.WithDbAsync(db => db.Profiles.AsNoTracking().SingleAsync(x => x.UserId == p.Id))).Version);
    }

    // ═══ Sổ thưởng là sự thật cuối (hồ sơ bị đặt lại/khôi phục, sổ còn dòng cũ) ═══════════════════════

    [Fact]
    public async Task Ho_so_mat_khoi_supply_nhung_so_con_dong_cu_van_nhan_duoc_tx_nang_len_khong_ket_500()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await OkAsync(p, Collect);                                   // supply:collect:1
        api2.Clock.Advance(TimeSpan.FromHours(2));
        await OkAsync(p, Collect);                                   // supply:collect:2
        Assert.Equal(["supply:collect:1", "supply:collect:2"], (await SupplyLedgerAsync(p.Id)).Select(l => l.TxId));

        // Tái hiện trạng thái "kẹt": khối supply bị mất (khôi phục/sửa tay/sanitizer đặt lại) trong khi sổ giữ nguyên.
        await EditProfileAsync(p.Id, x => x.Supply = new SupplyState { AccrualStartAt = GameCalendar.FormatUtc(api2.Clock.UtcNow) });
        api2.Clock.Advance(TimeSpan.FromHours(1));
        var view = await p.SyncProfileAsync();
        Assert.Equal(0, view.At("profile", "supply", "collectCount").GetInt32());   // hồ sơ tin rằng chưa từng nhận
        Assert.Equal(15, view.At("derived", "supply", "storedAmount").GetInt32());

        var recovered = await OkAsync(p, Collect);                   // trước khi sửa: tx `supply:collect:1` trùng sổ → 500 saveFailed mãi
        Assert.Equal(3, recovered.At("profile", "supply", "collectCount").GetInt32());
        Assert.Equal(["supply:collect:1", "supply:collect:2", "supply:collect:3"], (await SupplyLedgerAsync(p.Id)).Select(l => l.TxId));
        api2.Clock.Advance(TimeSpan.FromHours(1));
        await OkAsync(p, Collect);                                   // và các lần sau tiếp tục bình thường
        Assert.Equal("supply:collect:4", (await SupplyLedgerAsync(p.Id)).Last().TxId);
    }

    [Fact]
    public async Task Ho_so_mat_lastDailyDay_nhung_so_da_co_ruong_hom_nay_thi_409_chu_khong_500()
    {
        await using var api2 = api.CreateClocked();
        await using var p = await UnlockedAsync(api2);
        await OkAsync(p, Daily);
        await EditProfileAsync(p.Id, x => x.Supply = new SupplyState());
        ExpectError(await p.PostAsync(Daily), HttpStatusCode.Conflict, "supplyDailyClaimed");
        Assert.Single(await SupplyLedgerAsync(p.Id), l => l.TxId.StartsWith("supply:daily:"));
        await p.Hub.ExpectNothingAsync();
        api2.Clock.Advance(TimeSpan.FromDays(1));                    // ngày game kế tiếp: mở được bình thường
        await OkAsync(p, Daily);
    }

    // ═══ Chốt TestClock ═════════════════════════════════════════════════════════════════════════

    [Fact]
    public void Production_cung_TestClock_Enabled_tu_choi_khoi_dong()
    {
        using var factory = api.CreateFactory(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("TestClock:Enabled", "true");
            b.UseSetting("Jwt:Key", ApiFactory.TestJwtKey);
        });
        var ex = Record.Exception(() => factory.CreateClient());
        Assert.NotNull(ex);
        var messages = new List<string>();
        for (var e = ex; e is not null; e = e.InnerException) messages.Add(e.Message);
        Assert.Contains(messages, m => m.Contains("TestClock:Enabled", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("Staging")]
    public void Moi_truong_khac_Development_Testing_cung_tu_choi(string environment)
    {
        using var factory = api.CreateFactory(b =>
        {
            b.UseEnvironment(environment);
            b.UseSetting("TestClock:Enabled", "true");
        });
        Assert.NotNull(Record.Exception(() => factory.CreateClient()));
    }

    [Fact]
    public async Task Production_tat_TestClock_khoi_dong_binh_thuong_va_route_khong_ton_tai()
    {
        await using var factory = api.CreateFactory(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("Jwt:Key", ApiFactory.TestJwtKey);
        });
        using var user = await api.RegisterAsync();
        using var client = ApiFixture.CreateClient(factory, user.Token);
        var res = await client.PostAsJsonAsync("/api/test/clock/advance", new { ms = 1000 });
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Development_khong_tu_bat_TestClock_phai_bat_tuong_minh_va_van_duoc_chap_nhan_khi_bat()
    {
        // Development nạp appsettings.Development.json (TestClock tắt): route không tồn tại cho tới khi bật tường minh.
        await using var off = api.CreateFactory(b => { b.UseEnvironment("Development"); b.UseSetting("Jwt:Key", ApiFactory.TestJwtKey); });
        using var u1 = await api.RegisterAsync();
        using var c1 = ApiFixture.CreateClient(off, u1.Token);
        Assert.Equal(HttpStatusCode.NotFound, (await c1.PostAsJsonAsync("/api/test/clock/advance", new { ms = 1000 })).StatusCode);

        // `TestClock__Enabled=true` (ở đây qua cấu hình cùng khoá) bật được ở Development.
        await using var on = api.CreateFactory(b =>
        {
            b.UseEnvironment("Development");
            b.UseSetting("Jwt:Key", ApiFactory.TestJwtKey);
            b.UseSetting("TestClock:Enabled", "true");
        });
        using var u2 = await api.RegisterAsync();
        using var c2 = ApiFixture.CreateClient(on, u2.Token);
        Assert.Equal(HttpStatusCode.OK, (await c2.PostAsJsonAsync("/api/test/clock/advance", new { ms = 1000 })).StatusCode);
    }

    [Fact]
    public async Task Testing_mac_dinh_endpoint_clock_tra_404_notFound()
    {
        using var user = await api.RegisterAsync();
        var res = await user.Http.PostAsJsonAsync("/api/test/clock/advance", new { ms = 3_600_000 });
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("notFound", doc.Code());
    }

    [Fact]
    public async Task Testing_bat_TestClock_advance_lech_rieng_tung_nguoi_choi()
    {
        await using var clocked = api.CreateClocked(b => b.UseSetting("TestClock:Enabled", "true"));
        var factory = clocked.Factory;
        Assert.True(factory.Services.GetRequiredService<IOptions<TestClockOptions>>().Value.Enabled);
        await using var a = await clocked.CreatePlayerAsync();
        await using var b = await clocked.CreatePlayerAsync();

        var v0 = await a.SyncProfileAsync();
        var t0 = DateTime.Parse(v0.GetProperty("serverNow").GetString()!, null, System.Globalization.DateTimeStyles.RoundtripKind);

        // Thiếu đăng nhập → 401.
        using (var anon = factory.CreateClient())
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/test/clock/advance", new { ms = 1000 })).StatusCode);

        var adv = await a.PostAsync("/api/test/clock/advance", new { ms = 3_600_000 });
        Assert.Equal(HttpStatusCode.OK, adv.Status);
        Assert.Equal(3_600_000, adv.Body.GetProperty("offsetMs").GetInt64());
        Assert.Equal(GameCalendar.FormatUtc(factory.Services.GetRequiredService<TimeProvider>().GetUtcNow().UtcDateTime.AddHours(1)),
            adv.Body.GetProperty("serverNow").GetString());
        await a.Hub.ExpectNothingAsync(); // không phải lệnh game: không đẩy hub

        var v1 = await a.SyncProfileAsync();
        var t1 = DateTime.Parse(v1.GetProperty("serverNow").GetString()!, null, System.Globalization.DateTimeStyles.RoundtripKind);
        Assert.Equal(TimeSpan.FromHours(1), t1 - t0);

        // Người chơi khác không bị lệch (cùng server, cùng giờ giả).
        var vb = await b.SyncProfileAsync();
        Assert.Equal(GameCalendar.FormatUtc(factory.Services.GetRequiredService<TimeProvider>().GetUtcNow().UtcDateTime),
            vb.GetProperty("serverNow").GetString());

        // Cộng dồn.
        var adv2 = await a.PostAsync("/api/test/clock/advance", new { ms = 1 });
        Assert.Equal(3_600_001, adv2.Body.GetProperty("offsetMs").GetInt64());
    }

    [Theory]
    [InlineData("{\"ms\":0}")]
    [InlineData("{\"ms\":-5}")]
    [InlineData("{\"ms\":1.5}")]
    [InlineData("{\"ms\":2592000001}")]
    [InlineData("{\"ms\":1e30}")]
    [InlineData("{}")]
    public async Task TestClock_ms_sai_tra_400_validation_ms(string body)
    {
        await using var factory = api.CreateFactory(b => b.UseSetting("TestClock:Enabled", "true"));
        using var user = await api.RegisterAsync();
        using var client = ApiFixture.CreateClient(factory, user.Token);
        var res = await client.PostAsync("/api/test/clock/advance", TestHelpers.JsonBody(body));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("validation", doc.Code());
        Assert.Equal("ms", doc.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task TestClock_vuot_tong_do_lech_400_validation_offset()
    {
        await using var factory = api.CreateFactory(b => b.UseSetting("TestClock:Enabled", "true"));
        using var user = await api.RegisterAsync();
        using var client = ApiFixture.CreateClient(factory, user.Token);
        // 13 × 30 ngày = 390 ngày ≤ 400; lần 14 (420 ngày) vượt.
        for (var i = 0; i < 13; i++)
            Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/test/clock/advance", TestHelpers.JsonBody("{\"ms\":2592000000}"))).StatusCode);
        var res = await client.PostAsync("/api/test/clock/advance", TestHelpers.JsonBody("{\"ms\":2592000000}"));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("validation", doc.Code());
        Assert.Equal("offset", doc.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task TestClock_lech_gio_lam_kho_cua_chinh_nguoi_do_tang()
    {
        // Kiểm tra end-to-end như E2E: lệch đồng hồ rồi nhận kho (không dùng TimeProvider giả).
        await using var clocked = api.CreateClocked(b => b.UseSetting("TestClock:Enabled", "true"));
        await using var p = await clocked.CreatePlayerAsync();
        await p.SyncProfileAsync();
        await EditProfileAsync(p.Id, x => { ClearTo(x, ToZ1S3); x.Tutorial = TutorialStep.Done; });
        var m0 = Materials(await p.SyncProfileAsync());
        await OkAsync(p, Collect);
        Assert.Equal(HttpStatusCode.OK, (await p.PostAsync("/api/test/clock/advance", new { ms = 3_600_000 })).Status);
        var view = await p.SyncProfileAsync();
        Assert.Equal(15, view.At("derived", "supply", "storedAmount").GetInt32());
        Assert.Equal(m0 + 120 + 15, Materials(await OkAsync(p, Collect)));
    }

    [Fact]
    public async Task GameClock_NowFor_theo_tung_nguoi_khi_TestClock_bat()
    {
        await using var clocked = api.CreateClocked(b => b.UseSetting("TestClock:Enabled", "true"));
        await using var a = await clocked.CreatePlayerAsync();
        await using var b = await clocked.CreatePlayerAsync();
        var gameClock = clocked.Factory.Services.GetRequiredService<TramCongHuong.Api.Commands.IGameClock>();

        Assert.Equal(clocked.Clock.UtcNow, gameClock.NowFor(a.Id));
        Assert.Equal(HttpStatusCode.OK, (await a.PostAsync("/api/test/clock/advance", new { ms = 5_000 })).Status);
        Assert.Equal(clocked.Clock.UtcNow.AddSeconds(5), gameClock.NowFor(a.Id));
        Assert.Equal(clocked.Clock.UtcNow, gameClock.NowFor(b.Id));
        clocked.Clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal(clocked.Clock.UtcNow.AddSeconds(5), gameClock.NowFor(a.Id));
        Assert.Equal(DateTimeKind.Utc, gameClock.NowFor(a.Id).Kind);
    }

    [Fact]
    public async Task GameClock_NowFor_bang_TimeProvider_khi_TestClock_tat()
    {
        await using var clocked = api.CreateClocked();
        var gameClock = clocked.Factory.Services.GetRequiredService<TramCongHuong.Api.Commands.IGameClock>();
        Assert.Equal(clocked.Clock.UtcNow, gameClock.NowFor(Guid.NewGuid()));
        clocked.Clock.Advance(TimeSpan.FromHours(3));
        Assert.Equal(clocked.Clock.UtcNow, gameClock.NowFor(Guid.NewGuid()));
    }

    [Fact]
    public void Appsettings_da_commit_deu_TAT_TestClock_ke_ca_Development_phai_bat_tuong_minh_bang_bien_moi_truong()
    {
        static JsonDocument Read(string file) => JsonDocument.Parse(File.ReadAllText(Path.Combine(
            AppContext.BaseDirectory, "..", "..", "..", "..", "..", "src", "TramCongHuong.Api", file)));
        using (var prod = Read("appsettings.json"))
            Assert.False(prod.RootElement.At("TestClock", "Enabled").GetBoolean());
        // Development cũng TẮT: offset chỉ nằm trong bộ nhớ nên bật mặc định sẽ để lại dữ liệu "ở tương lai" sau khi khởi động lại.
        // Bật tường minh bằng biến môi trường `TestClock__Enabled=true` (vẫn bị từ chối ngoài Development/Testing).
        using (var dev = Read("appsettings.Development.json"))
            Assert.False(dev.RootElement.At("TestClock", "Enabled").GetBoolean());
    }

    [Fact]
    public void ManualTimeProvider_chi_tien()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2026, 12, 1, 10, 0, 0, TimeSpan.Zero));
        clock.Advance(TimeSpan.FromMinutes(5));
        Assert.Equal(new DateTimeOffset(2026, 12, 1, 10, 5, 0, TimeSpan.Zero), clock.GetUtcNow());
        Assert.Throws<ArgumentOutOfRangeException>(() => clock.Advance(TimeSpan.FromSeconds(-1)));
        Assert.Throws<ArgumentOutOfRangeException>(() => clock.SetUtcNow(new DateTimeOffset(2026, 12, 1, 10, 4, 0, TimeSpan.Zero)));
        clock.SetUtcNow(new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero));
        Assert.Equal(new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero), clock.GetUtcNow());
    }
}

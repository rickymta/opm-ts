using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Game;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Hồi quy cho các lỗi phía server mà đợt review độc lập tìm ra.</summary>
[Collection(ApiCollection.Name)]
public sealed class ReviewFixTests(ApiFixture api)
{
    // ═══ 1 + 4. Hồ sơ không đọc được: không bao giờ âm thầm thay mới ═══════════════════════════════

    private sealed record Snapshot(string Data, int Version, long Revision, List<string> Ledger, List<(Guid Id, string Status, int Seq)> Battles, int Backups);

    private Task<Snapshot> SnapshotAsync(Guid userId) => api.WithDbAsync(async db =>
    {
        var profile = await db.Profiles.AsNoTracking().SingleAsync(p => p.UserId == userId);
        var ledger = await db.RewardLedger.Where(l => l.UserId == userId).OrderBy(l => l.Id).Select(l => l.TxId).ToListAsync();
        var battles = (await db.Battles.AsNoTracking().Where(b => b.UserId == userId).OrderBy(b => b.CreatedAt).ToListAsync())
            .Select(b => (b.Id, b.Status, b.Seq)).ToList();
        var backups = await db.ProfileBackups.CountAsync(b => b.UserId == userId);
        return new Snapshot(profile.Data, profile.Version, profile.Revision, ledger, battles, backups);
    });

    private Task SetProfileDataAsync(Guid userId, string json, int version) => api.WithDbAsync(db =>
        db.Profiles.Where(p => p.UserId == userId).ExecuteUpdateAsync(s => s.SetProperty(p => p.Data, json).SetProperty(p => p.Version, version)));

    /// <summary>Người chơi đã thắng z1s1 (có sổ thưởng thật) và đang có một trận dở.</summary>
    private async Task<(Player Player, string ActiveBattleId)> PlayerWithProgressAsync()
    {
        var p = await Player.CreateAsync(api);
        await p.PlayUntilVictoryAsync("z1s1");
        var (battleId, _) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");
        await p.DrainAsync();
        return (p, battleId);
    }

    [Fact]
    public async Task Ho_so_version_tuong_lai_bi_tu_choi_500_va_DB_khong_doi()
    {
        var (p, battleId) = await PlayerWithProgressAsync();
        await using var _ = p;
        // Kịch bản: đã deploy bản schema mới hơn rồi rollback về bản này.
        var future = Profile.CurrentVersion + 1;
        await SetProfileDataAsync(p.Id, "{\"version\":" + future + ",\"resources\":{\"materials\":777,\"tokens\":9},\"truongMoi\":{\"a\":1}}", future);
        var before = await SnapshotAsync(p.Id);
        Assert.Contains("stage:z1s1:first", before.Ledger);

        var calls = new (HttpMethod Method, string Path, object? Body)[]
        {
            (HttpMethod.Post, "/api/session/sync", null),
            (HttpMethod.Post, "/api/session/sync", null), // lặp lại vẫn không mất gì
            (HttpMethod.Post, "/api/roster/de_chan/level-up", null),
            (HttpMethod.Patch, "/api/settings", new { muted = true }),
            (HttpMethod.Post, "/api/battles", new { mode = "stage", contentId = "z1s1", slots = DefaultSlots, policy = "reserve" }),
            (HttpMethod.Post, $"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }),
            (HttpMethod.Post, $"/api/battles/{battleId}/forfeit", null),
            (HttpMethod.Post, "/api/profile/reset", new { confirm = true }),
        };
        foreach (var (method, path, body) in calls)
        {
            var res = ExpectError(await p.SendAsync(method, path, body), HttpStatusCode.InternalServerError, "internal");
            Assert.Equal("profileVersionUnsupported", res.Body.GetProperty("detail").GetString());
        }

        await p.Hub.ExpectNothingAsync();
        var after = await SnapshotAsync(p.Id);
        Assert.Equal(before.Data, after.Data);
        Assert.Equal((before.Version, before.Revision, before.Backups), (after.Version, after.Revision, after.Backups));
        Assert.Equal(before.Ledger, after.Ledger);
        Assert.Equal(before.Battles, after.Battles);
        Assert.Contains(after.Battles, b => b.Id == Guid.Parse(battleId) && b.Status == BattleStatus.Active);
        Assert.Contains("777", after.Data);
    }

    private sealed class FailingProfileReader : IProfileReader
    {
        public ProfileReadResult Read(string? json) =>
            ProfileMigrator.Read(json, _ => throw new InvalidOperationException("lỗi giả lập trong sanitize"));
    }

    [Fact]
    public async Task Loi_bat_ngo_khi_sanitize_bi_tu_choi_500_va_khong_ghi_de()
    {
        var (p, battleId) = await PlayerWithProgressAsync();
        await using var _ = p;
        var before = await SnapshotAsync(p.Id);

        await using var broken = api.CreateFactory(b => b.ConfigureTestServices(s => s.AddSingleton<IProfileReader, FailingProfileReader>()));
        using var http = ApiFixture.CreateClient(broken, p.User.Token);
        foreach (var path in new[] { "/api/session/sync", "/api/tutorial/skip", $"/api/battles/{battleId}/forfeit" })
        {
            var res = await http.PostAsync(path, null);
            Assert.Equal(HttpStatusCode.InternalServerError, res.StatusCode);
            using var doc = await res.ReadJsonAsync();
            Assert.Equal("internal", doc.Code());
            Assert.Equal("profileLoadFailed", doc.RootElement.GetProperty("detail").GetString());
            Assert.DoesNotContain("lỗi giả lập", doc.RootElement.GetRawText()); // không lộ chi tiết ngoại lệ
        }

        var after = await SnapshotAsync(p.Id);
        Assert.Equal(before, after with { Ledger = before.Ledger, Battles = before.Battles });
        Assert.Equal(before.Ledger, after.Ledger);
        Assert.Equal(before.Battles, after.Battles);

        // Server lành (bộ sanitize thật) vẫn đọc được đúng hồ sơ đó: không có gì bị mất.
        var view = await p.SyncProfileAsync();
        Assert.Equal(battleId, view.GetProperty("activeBattleId").GetString());
        Assert.Equal(1, view.At("profile", "stages", "z1s1", "clears").GetInt32());
    }

    [Fact]
    public async Task Ho_so_khong_doc_duoc_duoc_sao_luu_roi_moi_thay_moi_va_tran_do_bi_bo()
    {
        var (p, battleId) = await PlayerWithProgressAsync();
        await using var _ = p;
        await SetProfileDataAsync(p.Id, """["khong","phai","ho","so"]""", 2);
        var before = await SnapshotAsync(p.Id);
        Assert.Equal(2, before.Ledger.Count(tx => tx is "stage:z1s1:first" or "run:r1:recorded"));

        await p.AcceptAsync(p.PostAsync("/api/session/sync"));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        await p.Hub.ExpectNoneAsync("battleUpdated");

        // Hồ sơ mới.
        Assert.Equal(JsonValueKind.Null, view.GetProperty("activeBattleId").ValueKind);
        Assert.Equal(1, view.At("profile", "nextRunSeq").GetInt32());
        Assert.Equal(GameContent.Balance.StartingResources.Materials, view.At("profile", "resources", "materials").GetInt32());
        Assert.False(view.At("profile", "roster").TryGetProperty("canh_vit", out var _hero));

        // Bản gốc nằm trong profile_backups: JSON thô + sổ thưởng + trận bị bỏ.
        var backup = await api.WithDbAsync(db => db.ProfileBackups.AsNoTracking().SingleAsync(b => b.UserId == p.Id));
        Assert.Equal("unreadable", backup.Reason);
        Assert.Equal(before.Data, backup.Data);
        Assert.Equal((before.Version, before.Revision), (backup.ProfileVersion, backup.ProfileRevision));
        Assert.Equal(Guid.Parse(battleId), backup.AbandonedBattleId);
        using (var ledger = JsonDocument.Parse(backup.Ledger))
        {
            Assert.Equal(before.Ledger, ledger.RootElement.Items().Select(l => l.GetProperty("txId").GetString()));
            Assert.All(ledger.RootElement.Items(), l => Assert.True(l.TryGetProperty("createdAt", out var _at)));
        }

        var after = await SnapshotAsync(p.Id);
        Assert.Empty(after.Ledger);
        Assert.Contains(after.Battles, b => b.Id == Guid.Parse(battleId) && b.Status == BattleStatus.Abandoned);
        Assert.DoesNotContain(after.Battles, b => b.Status == BattleStatus.Active);

        // Trận cũ không thể kết thúc lên hồ sơ mới.
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }), HttpStatusCode.Conflict, "battleOver");
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/forfeit"), HttpStatusCode.Conflict, "battleOver");

        // Chơi lại từ đầu: runId r1, thưởng lần đầu nhận lại được (sổ thưởng không cản), không sao lưu thêm lần nào.
        await p.DrainAsync();
        var (ended, _, _) = await p.PlayUntilVictoryAsync("z1s1");
        Assert.Equal("firstClear", ended.At("report", "granted", 0, "kind").GetString());
        Assert.Equal(1, (await SnapshotAsync(p.Id)).Backups);
    }

    [Fact]
    public async Task Lenh_tran_tren_ho_so_hong_bi_tu_choi_tron_ven_roi_sync_moi_thay_ho_so()
    {
        var (p, battleId) = await PlayerWithProgressAsync();
        await using var _ = p;
        await SetProfileDataAsync(p.Id, "{}", 2);
        var before = await SnapshotAsync(p.Id);

        // Hành động lên trận dở của hồ sơ hỏng: trận bị coi là đã đóng, lệnh bị từ chối → transaction rollback, chưa ghi gì.
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }), HttpStatusCode.Conflict, "battleOver");
        await p.Hub.ExpectNothingAsync();
        Assert.Equal(before, await SnapshotAsync(p.Id) with { Ledger = before.Ledger, Battles = before.Battles });

        // Lệnh hợp lệ kế tiếp thực hiện việc sao lưu + thay hồ sơ, đúng một lần.
        await p.AcceptAsync(p.PostAsync("/api/tutorial/skip"));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal("done", view.At("profile", "tutorial").GetString());
        Assert.Equal(JsonValueKind.Null, view.GetProperty("activeBattleId").ValueKind);
        var after = await SnapshotAsync(p.Id);
        Assert.Equal(1, after.Backups);
        Assert.Empty(after.Ledger);
        Assert.Contains(after.Battles, b => b.Id == Guid.Parse(battleId) && b.Status == BattleStatus.Abandoned);
    }

    // ═══ 2. Giới hạn tần suất theo IP THẬT (ForwardedHeaders) + theo tài khoản ═══════════════════════

    /// <summary>TestServer không có IP kết nối: test đặt `RemoteIpAddress` qua header riêng, TRƯỚC pipeline của ứng dụng.</summary>
    private sealed class RemoteIpStartupFilter : IStartupFilter
    {
        public const string Header = "X-Test-Remote-Ip";

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((ctx, nxt) =>
            {
                if (ctx.Request.Headers.TryGetValue(Header, out var value)) ctx.Connection.RemoteIpAddress = IPAddress.Parse(value.ToString());
                return nxt(ctx);
            });
            next(app);
        };
    }

    private ApiFactory RateLimitedFactory(int perIp, int perUser = 1_000_000, string? knownProxy = null) => api.CreateFactory(b =>
    {
        b.UseSetting("RateLimit:AuthPermitPerMinute", perIp.ToString());
        b.UseSetting("RateLimit:LoginPermitPerMinutePerUser", perUser.ToString());
        if (knownProxy is not null) b.UseSetting("ForwardedHeaders:KnownProxies:0", knownProxy);
        b.ConfigureTestServices(s => s.AddTransient<IStartupFilter, RemoteIpStartupFilter>());
    });

    private static async Task<(HttpStatusCode Status, string Code)> LoginAsync(HttpClient http, string username, string? remoteIp, string? forwardedFor)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { username, password = "sai-mat-khau-123" }),
        };
        if (remoteIp is not null) req.Headers.Add(RemoteIpStartupFilter.Header, remoteIp);
        if (forwardedFor is not null) req.Headers.Add("X-Forwarded-For", forwardedFor);
        using var res = await http.SendAsync(req);
        using var doc = await res.ReadJsonAsync();
        return (res.StatusCode, doc.Code());
    }

    [Fact]
    public async Task Sau_proxy_tin_cay_moi_client_co_bucket_rieng_theo_X_Forwarded_For()
    {
        await using var factory = RateLimitedFactory(perIp: 3);
        using var http = factory.CreateClient();

        for (var i = 0; i < 3; i++)
            Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "127.0.0.1", "203.0.113.1"));
        Assert.Equal((HttpStatusCode.TooManyRequests, "rateLimited"), await LoginAsync(http, ApiFixture.NewUsername(), "127.0.0.1", "203.0.113.1"));

        // Client khác đi qua CÙNG proxy không bị vạ lây (trước đây mọi người chung một bucket theo IP của proxy).
        Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "127.0.0.1", "203.0.113.2"));
        Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "::1", "203.0.113.3"));
    }

    [Fact]
    public async Task X_Forwarded_For_tu_nguon_khong_tin_cay_bi_bo_qua()
    {
        await using var factory = RateLimitedFactory(perIp: 3);
        using var http = factory.CreateClient();

        // Kết nối thẳng từ một IP lạ, mỗi lần giả một X-Forwarded-For khác nhau: vẫn tính theo IP kết nối.
        for (var i = 0; i < 3; i++)
            Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.7", $"203.0.113.{10 + i}"));
        Assert.Equal((HttpStatusCode.TooManyRequests, "rateLimited"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.7", "203.0.113.99"));
        // IP lạ khác thì có bucket riêng.
        Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.8", null));
    }

    [Fact]
    public async Task Proxy_tin_cay_cau_hinh_duoc_qua_KnownProxies()
    {
        await using var factory = RateLimitedFactory(perIp: 2, knownProxy: "198.51.100.7");
        using var http = factory.CreateClient();

        for (var i = 0; i < 2; i++)
            Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.7", "203.0.113.1"));
        Assert.Equal((HttpStatusCode.TooManyRequests, "rateLimited"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.7", "203.0.113.1"));
        Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "198.51.100.7", "203.0.113.2"));
    }

    [Fact]
    public async Task Dang_nhap_bi_gioi_han_theo_tai_khoan_du_doi_IP()
    {
        await using var factory = RateLimitedFactory(perIp: 1_000_000, perUser: 3);
        using var http = factory.CreateClient();
        using var victim = await api.RegisterAsync("Nan_" + Guid.NewGuid().ToString("N")[..10]);

        // Dò mật khẩu một tài khoản từ nhiều IP, đổi cả hoa thường của tên.
        for (var i = 0; i < 3; i++)
            Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"),
                await LoginAsync(http, i % 2 == 0 ? victim.Username.ToUpperInvariant() : victim.Username, "127.0.0.1", $"203.0.113.{20 + i}"));
        Assert.Equal((HttpStatusCode.TooManyRequests, "rateLimited"), await LoginAsync(http, victim.Username.ToLowerInvariant(), "127.0.0.1", "203.0.113.77"));

        // Kể cả mật khẩu ĐÚNG cũng phải chờ hết cửa sổ; tài khoản khác không bị ảnh hưởng.
        var correct = await http.PostAsJsonAsync("/api/auth/login", new { username = victim.Username, password = victim.Password });
        Assert.Equal(HttpStatusCode.TooManyRequests, correct.StatusCode);
        Assert.Equal((HttpStatusCode.Unauthorized, "invalidCredentials"), await LoginAsync(http, ApiFixture.NewUsername(), "127.0.0.1", "203.0.113.77"));
        var register = await http.PostAsJsonAsync("/api/auth/register", new { username = ApiFixture.NewUsername(), password = ApiFixture.DefaultPassword });
        Assert.Equal(HttpStatusCode.OK, register.StatusCode);
    }

    // ═══ 3. Đẩy hub không giữ khoá lệnh ═════════════════════════════════════════════════════════

    /// <summary>Hub giả: mỗi lần đẩy treo tới khi được mở cổng (hoặc tới khi bị huỷ, nếu tôn trọng token).</summary>
    private sealed class GatedPusher(bool honourCancellation) : IGamePusher
    {
        public TaskCompletionSource Gate { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public ConcurrentQueue<(Guid UserId, string Marker)> Started { get; } = new();
        public ConcurrentQueue<(Guid UserId, string Marker)> Delivered { get; } = new();

        public async Task SendAsync(Guid userId, string eventName, object payload, CancellationToken ct = default)
        {
            var marker = (string)payload;
            Started.Enqueue((userId, marker));
            if (honourCancellation) await Gate.Task.WaitAsync(ct); else await Gate.Task;
            Delivered.Enqueue((userId, marker));
        }
    }

    private static async Task<IResult> RunCommandAsync(ApiFactory factory, Guid userId, params string[] markers)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<CommandRunner>().RunAsync(userId, (ctx, _) =>
        {
            foreach (var marker in markers) ctx.Push("profileUpdated", marker);
            return Task.CompletedTask;
        }, CancellationToken.None);
    }

    private static async Task WaitUntilAsync(Func<bool> condition, string what)
    {
        var deadline = DateTime.UtcNow.AddSeconds(10);
        while (!condition())
        {
            Assert.True(DateTime.UtcNow < deadline, "Quá hạn chờ: " + what);
            await Task.Delay(10);
        }
    }

    [Fact]
    public async Task Ket_noi_treo_khong_chan_lenh_va_thu_tu_day_theo_user_duoc_giu()
    {
        var pusher = new GatedPusher(honourCancellation: false);
        await using var factory = api.CreateFactory(b => b.ConfigureTestServices(s => s.AddSingleton<IGamePusher>(pusher)));
        using var a = await api.RegisterAsync();
        using var b = await api.RegisterAsync();
        var timeout = TimeSpan.FromSeconds(5);

        // Lần đẩy đầu của A treo. Các lệnh sau của A (và của người khác) vẫn phải chạy xong ngay.
        Assert.Equal(202, ((IStatusCodeHttpResult)await RunCommandAsync(factory, a.Id, "a1", "a2").WaitAsync(timeout)).StatusCode);
        await WaitUntilAsync(() => pusher.Started.Count == 1, "lần đẩy đầu bắt đầu");
        await RunCommandAsync(factory, a.Id, "a3").WaitAsync(timeout);
        await RunCommandAsync(factory, b.Id, "b1").WaitAsync(timeout);
        await RunCommandAsync(factory, a.Id, "a4", "a5").WaitAsync(timeout);

        // Hàng đợi của B độc lập với kết nối treo của A; của A thì đứng sau thông điệp đang treo.
        await WaitUntilAsync(() => pusher.Started.Any(s => s.UserId == b.Id), "B được đẩy dù A đang treo");
        Assert.Equal(["a1"], pusher.Started.Where(s => s.UserId == a.Id).Select(s => s.Marker));
        Assert.Empty(pusher.Delivered);

        pusher.Gate.SetResult();
        await WaitUntilAsync(() => pusher.Delivered.Count == 6, "mọi thông điệp được gửi");
        Assert.Equal(["a1", "a2", "a3", "a4", "a5"], pusher.Delivered.Where(d => d.UserId == a.Id).Select(d => d.Marker));
    }

    [Fact]
    public async Task Lan_day_treo_qua_han_bi_bo_va_hang_doi_chay_tiep()
    {
        var pusher = new GatedPusher(honourCancellation: true);
        await using var factory = api.CreateFactory(b =>
        {
            b.UseSetting("Hub:SendTimeoutMs", "100");
            b.ConfigureTestServices(s => s.AddSingleton<IGamePusher>(pusher));
        });
        Assert.Equal(100, factory.Services.GetRequiredService<IOptions<HubOutboxOptions>>().Value.SendTimeoutMs);
        using var a = await api.RegisterAsync();

        await RunCommandAsync(factory, a.Id, "a1", "a2", "a3").WaitAsync(TimeSpan.FromSeconds(5));

        // Cổng không bao giờ mở: mỗi lần đẩy bị huỷ sau 100 ms rồi tới lượt thông điệp kế, đúng thứ tự.
        await WaitUntilAsync(() => pusher.Started.Count == 3, "cả ba lần đẩy đều được thử");
        Assert.Equal(["a1", "a2", "a3"], pusher.Started.Select(s => s.Marker));
        Assert.Empty(pusher.Delivered);
    }

    // ═══ 5. Khoá JWT dev không được dùng ngoài Development ═════════════════════════════════════════

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    [InlineData("Testing")]
    public void Ngoai_Development_tu_choi_khoi_dong_voi_khoa_JWT_dev_da_commit(string environment)
    {
        using var factory = api.CreateFactory(b =>
        {
            b.UseEnvironment(environment);
            b.UseSetting("Jwt:Key", JwtOptions.CommittedDevKey);
        });
        var ex = Record.Exception(() => factory.CreateClient());
        Assert.NotNull(ex);
        var messages = new List<string>();
        for (var e = ex; e is not null; e = e.InnerException) messages.Add(e.Message);
        Assert.Contains(messages, m => m.Contains("khoá dev", StringComparison.Ordinal));
    }

    [Fact]
    public void Khoa_dev_trong_ma_trung_voi_appsettings_Development()
    {
        // Hằng trong mã phải khớp tệp cấu hình dev đã commit, nếu lệch thì chốt chặn ở trên vô nghĩa.
        var path = Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "src", "TramCongHuong.Api", "appsettings.Development.json");
        using var doc = JsonDocument.Parse(File.ReadAllText(path));
        Assert.Equal(JwtOptions.CommittedDevKey, doc.RootElement.At("Jwt", "Key").GetString());
    }
}

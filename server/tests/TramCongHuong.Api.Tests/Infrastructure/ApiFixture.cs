using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;
using TramCongHuong.Api.Data;

namespace TramCongHuong.Api.Tests.Infrastructure;

/// <summary>Mọi lớp test dùng chung MỘT container PostgreSQL và MỘT server trong bộ nhớ.</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<ApiFixture>
{
    public const string Name = "api";
}

/// <summary>Server thật (Program.cs) chạy trong bộ nhớ, trỏ vào PostgreSQL của Testcontainers.</summary>
public sealed class ApiFactory(string connectionString, Action<IWebHostBuilder>? configure = null) : WebApplicationFactory<Program>
{
    public const string TestJwtKey = "test-only-jwt-key-0123456789-abcdefghijklmnopqrstuvwxyz";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // "Testing": không nạp appsettings.Development.json, nên khoá JWT/chuỗi kết nối phải do test cấp.
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.UseSetting("Jwt:Key", TestJwtKey);
        // Cả bộ test đi chung một "IP": nới giới hạn; test 429 dựng factory riêng với giới hạn thấp.
        builder.UseSetting("RateLimit:AuthPermitPerMinute", "1000000");
        builder.UseSetting("RateLimit:LoginPermitPerMinutePerUser", "1000000");
        builder.UseSetting("RateLimit:GuildCreatePerHourPerUser", "1000000");
        builder.UseSetting("RateLimit:GuildSearchPerMinutePerUser", "1000000");
        builder.UseSetting("RateLimit:GuildWritePerMinutePerUser", "1000000");
        builder.UseSetting("RateLimit:GuildActionPerMinutePerUser", "1000000");
        builder.UseSetting("RateLimit:GuildReadPerMinutePerUser", "1000000");
        builder.UseSetting("RateLimit:GuildRoleChangesPer10MinutesPerGuild", "1000000");
        configure?.Invoke(builder);
    }
}

public sealed class ApiFixture : IAsyncLifetime
{
    public const string DefaultPassword = "mat-khau-thu-123";

    private readonly PostgreSqlContainer _db = new PostgreSqlBuilder("postgres:17-alpine").Build();

    public ApiFactory Factory { get; private set; } = null!;
    public string ConnectionString => _db.GetConnectionString();

    public async Task InitializeAsync()
    {
        await _db.StartAsync();
        Factory = new ApiFactory(ConnectionString);
        // Khởi động server (áp migration) ngay để lỗi cấu hình lộ ra ở đây.
        using var client = Factory.CreateClient();
        (await client.GetAsync("/api/health")).EnsureSuccessStatusCode();
    }

    public async Task DisposeAsync()
    {
        await Factory.DisposeAsync();
        await _db.DisposeAsync();
    }

    /// <summary>Factory riêng (cùng DB) với cấu hình khác, vd. giới hạn tần suất thấp. Người gọi tự Dispose.</summary>
    public ApiFactory CreateFactory(Action<IWebHostBuilder> configure) => new(ConnectionString, configure);

    /// <summary>Server riêng (cùng DB) chạy đồng hồ giả <see cref="ManualTimeProvider"/> (bắt đầu ở giờ thật). Người gọi `await using`.</summary>
    public ClockedApi CreateClocked(Action<IWebHostBuilder>? configure = null)
    {
        var clock = new ManualTimeProvider();
        var factory = CreateFactory(b =>
        {
            configure?.Invoke(b);
            b.ConfigureTestServices(s => s.AddSingleton<TimeProvider>(clock));
        });
        return new ClockedApi(this, factory, clock);
    }

    public HttpClient CreateClient(string? token = null) => CreateClient(Factory, token);

    public static HttpClient CreateClient(ApiFactory factory, string? token = null)
    {
        var client = factory.CreateClient();
        if (token is not null) client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public static string NewUsername() => "u_" + Guid.NewGuid().ToString("N")[..14];

    /// <summary>Đăng ký một người chơi mới (tên ngẫu nhiên nếu không truyền) và trả về client đã gắn token.</summary>
    public async Task<TestUser> RegisterAsync(string? username = null, string password = DefaultPassword)
    {
        username ??= NewUsername();
        using var anon = CreateClient();
        var res = await anon.PostAsJsonAsync("/api/auth/register", new { username, password });
        var body = await res.Content.ReadAsStringAsync();
        Assert.True(res.IsSuccessStatusCode, $"register {username} → {(int)res.StatusCode}: {body}");
        using var doc = JsonDocument.Parse(body);
        var token = doc.RootElement.GetProperty("token").GetString()!;
        var id = doc.RootElement.GetProperty("user").GetProperty("id").GetString()!;
        return new TestUser(Guid.Parse(id), username, password, token, CreateClient(token));
    }

    /// <summary>Mở kết nối SignalR thật tới hub (mặc định WebSocket + token trong query như trình duyệt).</summary>
    public Task<HubClient> ConnectHubAsync(string? token, HttpTransportType transport = HttpTransportType.WebSockets) =>
        HubClient.ConnectAsync(Factory.Server, token, transport);

    /// <summary>Đăng ký + nối hub.</summary>
    public async Task<(TestUser User, HubClient Hub)> RegisterAndConnectAsync(string? username = null)
    {
        var user = await RegisterAsync(username);
        return (user, await ConnectHubAsync(user.Token));
    }

    public async Task<T> WithDbAsync<T>(Func<GameDbContext, Task<T>> action)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        return await action(scope.ServiceProvider.GetRequiredService<GameDbContext>());
    }

    public Task WithDbAsync(Func<GameDbContext, Task> action) =>
        WithDbAsync(async db => { await action(db); return 0; });

    public TestServer Server => Factory.Server;
}

public sealed record TestUser(Guid Id, string Username, string Password, string Token, HttpClient Http) : IDisposable
{
    public void Dispose() => Http.Dispose();
}

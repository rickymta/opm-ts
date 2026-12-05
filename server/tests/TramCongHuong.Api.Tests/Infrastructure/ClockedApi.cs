using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace TramCongHuong.Api.Tests.Infrastructure;

/// <summary>
/// Server trong bộ nhớ RIÊNG (cùng DB với fixture) dùng <see cref="ManualTimeProvider"/> thay đồng hồ hệ thống.
/// Tổng thời gian tiến trên một <see cref="ClockedApi"/> phải ≤ 6 ngày (dưới `Jwt:LifetimeDays = 7`).
/// </summary>
public sealed class ClockedApi(ApiFixture fixture, ApiFactory factory, ManualTimeProvider clock) : IAsyncDisposable
{
    public ApiFixture Fixture => fixture;
    public ApiFactory Factory => factory;
    public ManualTimeProvider Clock => clock;

    /// <summary>Đăng ký một người chơi mới trên server có đồng hồ giả; `Http` và hub trỏ vào <see cref="Factory"/>.</summary>
    public async Task<Player> CreatePlayerAsync()
    {
        var username = ApiFixture.NewUsername();
        using var anon = factory.CreateClient();
        var res = await anon.PostAsJsonAsync("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        var body = await res.Content.ReadAsStringAsync();
        Assert.True(res.IsSuccessStatusCode, $"register {username} → {(int)res.StatusCode}: {body}");
        using var doc = JsonDocument.Parse(body);
        var token = doc.RootElement.GetProperty("token").GetString()!;
        var id = Guid.Parse(doc.RootElement.GetProperty("user").GetProperty("id").GetString()!);
        var user = new TestUser(id, username, ApiFixture.DefaultPassword, token, ApiFixture.CreateClient(factory, token));
        return new Player { Api = fixture, User = user, Hub = await HubClient.ConnectAsync(factory.Server, token) };
    }

    public ValueTask DisposeAsync() => factory.DisposeAsync();
}

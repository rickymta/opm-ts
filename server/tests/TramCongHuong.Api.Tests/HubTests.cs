using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using System.Text.Json;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Engine;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class HubTests(ApiFixture api)
{
    [Fact]
    public async Task Noi_hub_thieu_token_bi_tu_choi() =>
        await Assert.ThrowsAnyAsync<Exception>(() => api.ConnectHubAsync(null));

    [Fact]
    public async Task Noi_hub_token_rac_bi_tu_choi() =>
        await Assert.ThrowsAnyAsync<Exception>(() => api.ConnectHubAsync("rac.rac.rac"));

    [Theory]
    [InlineData(HttpTransportType.WebSockets)]
    [InlineData(HttpTransportType.LongPolling)]
    public async Task Noi_hub_token_hop_le_thanh_cong(HttpTransportType transport)
    {
        using var user = await api.RegisterAsync();
        await using var hub = await api.ConnectHubAsync(user.Token, transport);
        Assert.Equal(HubConnectionState.Connected, hub.Connection.State);
    }

    [Fact]
    public async Task Dinh_tuyen_theo_user_hai_ket_noi_cua_A_nhan_B_khong()
    {
        using var a = await api.RegisterAsync();
        using var b = await api.RegisterAsync();
        await using var a1 = await api.ConnectHubAsync(a.Token);
        await using var a2 = await api.ConnectHubAsync(a.Token);
        await using var b1 = await api.ConnectHubAsync(b.Token);

        var pusher = api.Factory.Services.GetRequiredService<IGamePusher>();
        await pusher.SendAsync(a.Id, HubEvents.ProfileUpdated, new { marker = "cho-A" });

        var m1 = await a1.WaitForAsync("profileUpdated");
        var m2 = await a2.WaitForAsync("profileUpdated");
        Assert.Equal("cho-A", m1.GetProperty("marker").GetString());
        Assert.Equal("cho-A", m2.GetProperty("marker").GetString());
        await b1.ExpectNoneAsync("profileUpdated");
    }

    [Fact]
    public async Task Json_qua_hub_dung_quy_uoc_enum_chuoi_camelCase_va_null()
    {
        using var user = await api.RegisterAsync();
        await using var hub = await api.ConnectHubAsync(user.Token);
        var pusher = api.Factory.Services.GetRequiredService<IGamePusher>();
        await pusher.SendAsync(user.Id, HubEvents.ProfileUpdated, new
        {
            side = Side.Enemy,
            lockReason = LockReason.NotEnoughEnergy,
            SomeField = 1,
            nothing = (string?)null,
        });

        var msg = await hub.WaitForAsync("profileUpdated");
        Assert.Equal("enemy", msg.GetProperty("side").GetString());
        Assert.Equal("notEnoughEnergy", msg.GetProperty("lockReason").GetString());
        Assert.Equal(1, msg.GetProperty("someField").GetInt32());
        Assert.False(msg.TryGetProperty("SomeField", out _));
        Assert.True(msg.TryGetProperty("nothing", out var nothing));
        Assert.Equal(JsonValueKind.Null, nothing.ValueKind);
    }
}

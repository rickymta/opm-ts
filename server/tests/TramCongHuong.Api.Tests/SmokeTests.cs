using System.Net;
using System.Text.Json;
using TramCongHuong.Api.Tests.Infrastructure;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class SmokeTests(ApiFixture api)
{
    [Fact]
    public async Task Health_tra_ok()
    {
        using var client = api.CreateClient();
        var res = await client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("ok").GetBoolean());
    }

    [Fact]
    public async Task Dang_ky_roi_noi_hub_duoc()
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        using var _ = user;
        await using var __ = hub;
        Assert.Equal(Microsoft.AspNetCore.SignalR.Client.HubConnectionState.Connected, hub.Connection.State);
    }
}

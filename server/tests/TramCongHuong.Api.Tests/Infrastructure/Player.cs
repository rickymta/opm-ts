using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;

namespace TramCongHuong.Api.Tests.Infrastructure;

public sealed record ApiResult(HttpStatusCode Status, JsonElement Body)
{
    public string? Code => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty("code", out var c) ? c.GetString() : null;
}

public static class Json
{
    /// <summary>Đi theo đường dẫn thuộc tính (chỉ số số nguyên cho mảng): <c>el.At("view", "units", 0, "uid")</c>.</summary>
    public static JsonElement At(this JsonElement el, params object[] path)
    {
        foreach (var step in path)
            el = step is int i ? el[i] : el.GetProperty((string)step);
        return el;
    }

    public static IEnumerable<JsonElement> Items(this JsonElement el) => el.EnumerateArray();
}

/// <summary>Một người chơi trong test: tài khoản mới + client HTTP + kết nối hub thật.</summary>
public sealed class Player : IAsyncDisposable
{
    public static readonly string?[] DefaultSlots = [null, "de_chan", null, "tia_noi", null, "va_mach"];

    public required ApiFixture Api { get; init; }
    public required TestUser User { get; init; }
    public required HubClient Hub { get; set; }
    public Guid Id => User.Id;

    public static async Task<Player> CreateAsync(ApiFixture api)
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        return new Player { Api = api, User = user, Hub = hub };
    }

    public async Task<ApiResult> SendAsync(HttpMethod method, string path, object? body = null)
    {
        using var req = new HttpRequestMessage(method, path);
        if (body is not null) req.Content = JsonContent.Create(body);
        using var res = await User.Http.SendAsync(req);
        var text = await res.Content.ReadAsStringAsync();
        var json = string.IsNullOrEmpty(text) ? default : JsonDocument.Parse(text).RootElement.Clone();
        return new ApiResult(res.StatusCode, json);
    }

    public Task<ApiResult> PostAsync(string path, object? body = null) => SendAsync(HttpMethod.Post, path, body);
    public Task<ApiResult> PutAsync(string path, object? body = null) => SendAsync(HttpMethod.Put, path, body);
    public Task<ApiResult> PatchAsync(string path, object? body = null) => SendAsync(HttpMethod.Patch, path, body);

    /// <summary>Lệnh phải được nhận (202).</summary>
    public async Task AcceptAsync(Task<ApiResult> call)
    {
        var res = await call;
        Assert.True(res.Status == HttpStatusCode.Accepted, $"Mong 202, nhận {(int)res.Status}: {res.Body}");
        Assert.True(res.Body.GetProperty("ok").GetBoolean());
    }

    /// <summary>Lệnh phải bị từ chối với đúng status + mã lỗi; trả kết quả để kiểm thêm.</summary>
    public static ApiResult ExpectError(ApiResult res, HttpStatusCode status, string code)
    {
        Assert.True(res.Status == status && res.Code == code, $"Mong {(int)status} {code}, nhận {(int)res.Status}: {res.Body}");
        return res;
    }

    /// <summary>Gọi sync và trả `profileUpdated` mới nhất (đã xả các thông điệp cũ).</summary>
    public async Task<JsonElement> SyncProfileAsync()
    {
        await DrainAsync();
        await AcceptAsync(PostAsync("/api/session/sync"));
        var profile = await Hub.WaitForAsync("profileUpdated");
        // `session/sync` đẩy thêm `guildUpdated` (Bang Hội): đọc luôn để không tồn đọng trong hàng đợi.
        await Hub.WaitForAsync("guildUpdated");
        return profile;
    }

    /// <summary>Bỏ các thông điệp đang chờ đọc (cho cả ba loại).</summary>
    public async Task DrainAsync()
    {
        await Task.Delay(150);
        foreach (var e in HubClient.Events)
            while (Hub.TryRead(e, out _)) { }
    }

    public Task<JsonElement> BattleUpdatedAsync(Func<JsonElement, bool>? predicate = null) =>
        predicate is null ? Hub.WaitForAsync("battleUpdated") : Hub.WaitForAsync("battleUpdated", predicate);

    public async Task<(string BattleId, JsonElement Update)> StartBattleAsync(string contentId = "z1s1", string mode = "stage",
        string?[]? slots = null, string policy = "reserve")
    {
        await AcceptAsync(PostAsync("/api/battles", new { mode, contentId, slots = slots ?? DefaultSlots, policy }));
        var update = await Hub.WaitForAsync("battleUpdated");
        return (update.GetProperty("battleId").GetString()!, update);
    }

    /// <summary>
    /// Đánh `auto: true` tới khi hết trận. Trả (battleEnded, profileUpdated sau trận, số lượt đã gửi).
    /// Giả định trận vừa bắt đầu và `update` là bản `battleUpdated` đầu tiên.
    /// </summary>
    public async Task<(JsonElement Ended, JsonElement Profile, int Actions)> PlayAutoToEndAsync(string battleId, JsonElement update)
    {
        var actions = 0;
        while (update.At("view", "phase").GetString() != "ended")
        {
            var seq = update.GetProperty("seq").GetInt32();
            await AcceptAsync(PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = seq, auto = true }));
            update = await Hub.WaitForAsync("battleUpdated", u => u.GetProperty("seq").GetInt32() > seq);
            Assert.True(++actions < 400, "Trận không kết thúc sau 400 hành động.");
        }
        var ended = await Hub.WaitForAsync("battleEnded");
        var profile = await Hub.WaitForAsync("profileUpdated");
        return (ended, profile, actions);
    }

    /// <summary>Chơi lại màn tới khi THẮNG (tối đa `attempts` lượt). Trả kết quả của lượt thắng.</summary>
    public async Task<(JsonElement Ended, JsonElement Profile, int Losses)> PlayUntilVictoryAsync(string contentId = "z1s1",
        string mode = "stage", int attempts = 6)
    {
        for (var i = 0; i < attempts; i++)
        {
            var (id, update) = await StartBattleAsync(contentId, mode);
            // Lượt vào trận có thể làm `profileUpdated` đến sau `battleUpdated`: xả để giữ thứ tự đọc.
            await Hub.WaitForAsync("profileUpdated");
            var (ended, profile, _) = await PlayAutoToEndAsync(id, update);
            if (ended.At("report", "result", "outcome").GetString() == "victory") return (ended, profile, i);
        }
        throw new Xunit.Sdk.XunitException($"Không thắng {contentId} sau {attempts} lượt auto.");
    }

    public async ValueTask DisposeAsync()
    {
        await Hub.DisposeAsync();
        User.Dispose();
    }
}

using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.AspNetCore.TestHost;

namespace TramCongHuong.Api.Tests.Infrastructure;

/// <summary>
/// Client SignalR thật nối vào server test. Gom mọi thông điệp server đẩy về dưới dạng JSON thô
/// (<see cref="JsonElement"/>) để test kiểm đúng hình dạng trên dây.
/// </summary>
public sealed class HubClient : IAsyncDisposable
{
    public static readonly TimeSpan DefaultTimeout = TimeSpan.FromSeconds(10);
    public static readonly string[] Events = ["profileUpdated", "battleUpdated", "battleEnded", "guildUpdated"];

    private readonly ConcurrentDictionary<string, Channel<JsonElement>> _queues = new();
    private readonly List<(string Event, JsonElement Payload)> _log = [];

    public HubConnection Connection { get; }

    private HubClient(HubConnection connection)
    {
        Connection = connection;
        foreach (var name in Events)
        {
            _queues[name] = Channel.CreateUnbounded<JsonElement>();
            connection.On<JsonElement>(name, payload =>
            {
                lock (_log) _log.Add((name, payload));
                _queues[name].Writer.TryWrite(payload);
            });
        }
    }

    /// <summary>Nối hub; ném ngoại lệ nếu server từ chối (thiếu/sai token).</summary>
    public static async Task<HubClient> ConnectAsync(TestServer server, string? token,
        HttpTransportType transport = HttpTransportType.WebSockets)
    {
        var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(server.BaseAddress, "/hubs/game"), o =>
            {
                o.Transports = transport;
                o.HttpMessageHandlerFactory = _ => server.CreateHandler();
                if (token is not null) o.AccessTokenProvider = () => Task.FromResult<string?>(token);
                if (transport == HttpTransportType.WebSockets)
                {
                    // Như trình duyệt: không negotiate, token đi trong query `access_token`.
                    o.SkipNegotiation = true;
                    o.WebSocketFactory = async (ctx, ct) =>
                    {
                        var uri = ctx.Uri;
                        if (token is not null)
                        {
                            var b = new UriBuilder(uri);
                            var extra = "access_token=" + Uri.EscapeDataString(token);
                            b.Query = string.IsNullOrEmpty(b.Query) ? extra : b.Query.TrimStart('?') + "&" + extra;
                            uri = b.Uri;
                        }
                        return await server.CreateWebSocketClient().ConnectAsync(uri, ct);
                    };
                }
            })
            .Build();
        var client = new HubClient(connection);
        try
        {
            await connection.StartAsync();
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
        return client;
    }

    /// <summary>Đọc không chờ thông điệp đang xếp hàng (nếu có).</summary>
    public bool TryRead(string eventName, out JsonElement payload) => _queues[eventName].Reader.TryRead(out payload);

    /// <summary>Chờ thông điệp KẾ TIẾP (chưa đọc) của một sự kiện; quá hạn thì test trượt với mô tả rõ.</summary>
    public async Task<JsonElement> WaitForAsync(string eventName, TimeSpan? timeout = null)
    {
        using var cts = new CancellationTokenSource(timeout ?? DefaultTimeout);
        try
        {
            return await _queues[eventName].Reader.ReadAsync(cts.Token);
        }
        catch (OperationCanceledException)
        {
            throw new Xunit.Sdk.XunitException(
                $"Không nhận được '{eventName}' trong {(timeout ?? DefaultTimeout).TotalSeconds:0.#}s. Đã nhận: [{string.Join(", ", ReceivedEvents())}]");
        }
    }

    /// <summary>Chờ tới thông điệp đầu tiên của sự kiện thoả điều kiện (bỏ qua các thông điệp không thoả).</summary>
    public async Task<JsonElement> WaitForAsync(string eventName, Func<JsonElement, bool> predicate, TimeSpan? timeout = null)
    {
        var deadline = DateTime.UtcNow + (timeout ?? DefaultTimeout);
        while (true)
        {
            var left = deadline - DateTime.UtcNow;
            if (left <= TimeSpan.Zero) left = TimeSpan.FromMilliseconds(1);
            var msg = await WaitForAsync(eventName, left);
            if (predicate(msg)) return msg;
        }
    }

    /// <summary>Khẳng định KHÔNG có thông điệp nào (của sự kiện này) tới trong khoảng lặng.</summary>
    public async Task ExpectNoneAsync(string eventName, TimeSpan? quiet = null)
    {
        using var cts = new CancellationTokenSource(quiet ?? TimeSpan.FromMilliseconds(400));
        try
        {
            var msg = await _queues[eventName].Reader.ReadAsync(cts.Token);
            throw new Xunit.Sdk.XunitException($"Không mong đợi '{eventName}' nhưng đã nhận: {msg.GetRawText()}");
        }
        catch (OperationCanceledException)
        {
        }
    }

    public Task ExpectNothingAsync(TimeSpan? quiet = null) =>
        Task.WhenAll(Events.Select(e => ExpectNoneAsync(e, quiet)));

    /// <summary>Tên mọi thông điệp đã nhận, theo đúng thứ tự tới (kể cả đã đọc).</summary>
    public IReadOnlyList<string> ReceivedEvents()
    {
        lock (_log) return _log.Select(x => x.Event).ToList();
    }

    public ValueTask DisposeAsync() => Connection.DisposeAsync();
}

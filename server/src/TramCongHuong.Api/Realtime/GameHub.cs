using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;

namespace TramCongHuong.Api.Realtime;

/// <summary>
/// Hub chỉ dùng để server ĐẨY trạng thái (client gửi lệnh bằng HTTP). Yêu cầu JWT; định tuyến theo user
/// (`Clients.User(userId)`, user id = claim NameIdentifier) nên mọi tab/thiết bị của người chơi cùng nhận.
/// </summary>
[Authorize]
public sealed class GameHub : Hub
{
    public const string Path = "/hubs/game";
}

/// <summary>Tên thông điệp server → client, đúng `HUB_EVENTS` trong src/contracts/api.ts.</summary>
public static class HubEvents
{
    public const string ProfileUpdated = "profileUpdated";
    public const string BattleUpdated = "battleUpdated";
    public const string BattleEnded = "battleEnded";
    public const string GuildUpdated = "guildUpdated";
}

public interface IGamePusher
{
    /// <summary>Đẩy một thông điệp tới mọi kết nối của người chơi. `payload` tuần tự hoá theo kiểu thực (EngineJson).</summary>
    Task SendAsync(Guid userId, string eventName, object payload, CancellationToken ct = default);
}

public sealed class GamePusher(IHubContext<GameHub> hub) : IGamePusher
{
    public Task SendAsync(Guid userId, string eventName, object payload, CancellationToken ct = default) =>
        hub.Clients.User(userId.ToString()).SendAsync(eventName, payload, ct);
}

public sealed record HubMessage(string Event, object Payload);

public sealed class HubOutboxOptions
{
    public const string Section = "Hub";
    /// <summary>Hạn cho MỖI lần đẩy; quá hạn thì bỏ thông điệp đó (SignalR ngắt kết nối đang treo, client nối lại + sync).</summary>
    public int SendTimeoutMs { get; set; } = 5000;
}

/// <summary>
/// Hàng đợi đẩy hub THEO USER. Lệnh chỉ xếp thông điệp vào đây (khi còn giữ khoá lệnh, nên thứ tự xếp = thứ tự lệnh) rồi
/// nhả khoá ngay; việc gửi chạy nền, tuần tự trong từng user (giữ đúng `battleUpdated` → `battleEnded` → `profileUpdated`)
/// và độc lập giữa các user. Một kết nối treo vì thế không chặn được lệnh nào, và chỉ làm chậm thông điệp của chính
/// user đó tối đa <see cref="HubOutboxOptions.SendTimeoutMs"/> mỗi lần đẩy.
/// </summary>
public sealed class HubOutbox(IGamePusher pusher, IOptions<HubOutboxOptions> options, ILogger<HubOutbox> logger)
{
    private readonly Dictionary<Guid, Task> _tails = [];
    private readonly TimeSpan _sendTimeout = TimeSpan.FromMilliseconds(Math.Max(1, options.Value.SendTimeoutMs));

    /// <summary>Xếp một loạt thông điệp cho user; trả task hoàn tất khi loạt này đã gửi xong (không bao giờ lỗi).</summary>
    public Task Enqueue(Guid userId, IReadOnlyList<HubMessage> batch)
    {
        if (batch.Count == 0) return Task.CompletedTask;
        lock (_tails)
        {
            var previous = _tails.GetValueOrDefault(userId, Task.CompletedTask);
            var current = SendAfterAsync(previous, userId, batch);
            _tails[userId] = current;
            // Dọn mục của user khi hàng đợi đã cạn (không giữ bộ nhớ theo số user từng hoạt động).
            _ = current.ContinueWith(done =>
            {
                lock (_tails)
                {
                    if (_tails.TryGetValue(userId, out var tail) && ReferenceEquals(tail, done)) _tails.Remove(userId);
                }
            }, TaskScheduler.Default);
            return current;
        }
    }

    private async Task SendAfterAsync(Task previous, Guid userId, IReadOnlyList<HubMessage> batch)
    {
        // Rời luồng của lệnh ngay: người gọi không chờ loạt trước (có thể đang treo) lẫn việc gửi của chính mình.
        await Task.Yield();
        await previous;
        foreach (var message in batch)
        {
            using var timeout = new CancellationTokenSource(_sendTimeout);
            try
            {
                await pusher.SendAsync(userId, message.Event, message.Payload, timeout.Token).WaitAsync(timeout.Token);
            }
            catch (Exception ex)
            {
                // Trạng thái đã lưu; client sẽ nhận lại qua /api/session/sync khi kết nối lại.
                logger.LogWarning(ex, "Không đẩy được {Event} tới người chơi {UserId}", message.Event, userId);
            }
        }
    }
}

using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;

namespace TramCongHuong.Api.Commands;

public sealed record CommandAccepted(bool Ok);

/// <summary>
/// Khoá tuần tự theo user trong tiến trình (dải khoá cố định: hai user có thể chung một dải, không sao).
/// Bảo đảm các lệnh của cùng một người chơi chạy lần lượt, kể cả bấm nhanh / gửi trùng.
/// </summary>
public sealed class UserLocks
{
    private readonly SemaphoreSlim[] _stripes = Enumerable.Range(0, 256).Select(_ => new SemaphoreSlim(1, 1)).ToArray();

    public async Task<IDisposable> AcquireAsync(Guid userId, CancellationToken ct)
    {
        var stripe = _stripes[(uint)userId.GetHashCode() % (uint)_stripes.Length];
        await stripe.WaitAsync(ct);
        return new Releaser(stripe);
    }

    private sealed class Releaser(SemaphoreSlim stripe) : IDisposable
    {
        private int _released;
        public void Dispose()
        {
            if (Interlocked.Exchange(ref _released, 1) == 0) stripe.Release();
        }
    }
}

/// <summary>Ngữ cảnh của một lệnh: DbContext đang nằm trong transaction + hàng đợi thông điệp hub (chỉ gửi sau khi commit).</summary>
public sealed class CommandContext
{
    public required UserEntity User { get; init; }
    public required GameDbContext Db { get; init; }
    /// <summary>Thời điểm xử lý lệnh (UTC).</summary>
    public required DateTime Now { get; init; }
    /// <summary>Đồng hồ theo từng người chơi: hỏi "bây giờ" của người KHÁC (view đẩy cho thành viên khác…).</summary>
    public required IGameClock Clock { get; init; }
    public Guid UserId => User.Id;

    /// <summary>Thông điệp cho NGƯỜI GỌI (gửi trước).</summary>
    internal List<HubMessage> Outbox { get; } = [];
    /// <summary>Thông điệp cho người KHÁC (theo thứ tự lần đầu được nhắc tới, giữ thứ tự gọi trong từng người).</summary>
    internal List<(Guid UserId, List<HubMessage> Messages)> OthersOutbox { get; } = [];

    /// <summary>Xếp một thông điệp hub cho người gọi; thứ tự gọi = thứ tự gửi. Không gửi gì nếu lệnh bị từ chối hoặc lưu lỗi.</summary>
    public void Push(string eventName, object payload) => PushTo(UserId, eventName, payload);

    /// <summary>
    /// Xếp một thông điệp cho một người chơi BẤT KỲ (docs/DAC-TA-BANG-HOI.md 4.5). Người gọi luôn được gửi trước, rồi tới từng
    /// người khác; cùng một người thì giữ thứ tự gọi. Cũng chỉ gửi sau khi commit.
    /// </summary>
    public void PushTo(Guid userId, string eventName, object payload)
    {
        var message = new HubMessage(eventName, payload);
        if (userId == UserId) { Outbox.Add(message); return; }
        var slot = OthersOutbox.FindIndex(o => o.UserId == userId);
        if (slot < 0) OthersOutbox.Add((userId, [message]));
        else OthersOutbox[slot].Messages.Add(message);
    }
}

/// <summary>
/// Khung xử lý mọi LỆNH: khoá theo user → MỘT transaction DB (hồ sơ + sổ thưởng + trận lưu cùng lúc) → commit →
/// xếp kết quả vào hàng đợi đẩy hub → `202 { ok: true }`. Handler ném <see cref="ApiException"/> để từ chối (rollback, không đẩy gì).
/// Lỗi lúc lưu → 500 `saveFailed`, DB không đổi nửa vời.
/// </summary>
public sealed class CommandRunner(GameDbContext db, UserLocks locks, HubOutbox outbox, IGameClock clock)
{
    public Task<IResult> RunAsync(ClaimsPrincipal principal, Func<CommandContext, CancellationToken, Task> handler, CancellationToken ct)
    {
        var userId = principal.GetUserId() ?? throw new ApiException(ApiErrorCode.Unauthorized);
        return RunAsync(userId, handler, ct);
    }

    public async Task<IResult> RunAsync(Guid userId, Func<CommandContext, CancellationToken, Task> handler, CancellationToken ct)
    {
        using var userLock = await locks.AcquireAsync(userId, ct);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Token còn hạn nhưng tài khoản không còn (vd. DB dev bị xoá): buộc client đăng nhập lại.
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new ApiException(ApiErrorCode.Unauthorized);
        var ctx = new CommandContext { User = user, Db = db, Now = clock.NowFor(userId), Clock = clock };

        await handler(ctx, ct);

        try
        {
            // Từ đây không huỷ giữa chừng theo client: lệnh đã được chấp nhận thì lưu cho trọn.
            await db.SaveChangesAsync(CancellationToken.None);
            await tx.CommitAsync(CancellationToken.None);
        }
        catch (Exception ex)
        {
            throw new ApiException(ApiErrorCode.SaveFailed, inner: ex);
        }

        // Chỉ XẾP HÀNG khi còn giữ khoá (thứ tự thông điệp của một người chơi = thứ tự lệnh); việc gửi chạy nền trong
        // HubOutbox nên một kết nối treo không giữ khoá lệnh của user này (hay của user trùng dải khoá).
        _ = outbox.Enqueue(userId, ctx.Outbox);
        foreach (var (otherId, messages) in ctx.OthersOutbox) _ = outbox.Enqueue(otherId, messages);

        return Results.Json(new CommandAccepted(true), statusCode: StatusCodes.Status202Accepted);
    }
}

using System.Threading.RateLimiting;
using TramCongHuong.Api.Infrastructure;

namespace TramCongHuong.Api.Guild;

public enum GuildThrottleKind { Create, Search, Write, Action, Read }

/// <summary>
/// Giới hạn tần suất của Bang Hội THEO USER (docs/DAC-TA-BANG-HOI.md 4.7). Middleware giới hạn chạy trước xác thực nên không
/// phân vùng theo user được → bộ giới hạn gọi đầu handler, giống <c>LoginThrottle</c>. Vượt → <c>ApiException(RateLimited)</c>.
/// Khoá cấu hình (mục `RateLimit`): GuildCreatePerHourPerUser=5, GuildSearchPerMinutePerUser=30 (Q1+Q2), GuildWritePerMinutePerUser=20 (PATCH settings),
/// GuildActionPerMinutePerUser=30 (MỌI lệnh còn lại: vào/rời/vai trò/kick/trao quyền/giải tán/góp/nhiệm vụ/boss/cửa hàng/thưởng chờ nhận),
/// GuildReadPerMinutePerUser=60 (`guild/sync`, `guild/log`).
/// </summary>
public sealed class GuildThrottle : IDisposable
{
    private readonly PartitionedRateLimiter<Guid> _create;
    private readonly PartitionedRateLimiter<Guid> _search;
    private readonly PartitionedRateLimiter<Guid> _write;
    private readonly PartitionedRateLimiter<Guid> _action;
    private readonly PartitionedRateLimiter<Guid> _read;
    private readonly PartitionedRateLimiter<Guid> _roleChange;

    public GuildThrottle(IConfiguration config)
    {
        _create = Make(Math.Max(1, config.GetValue("RateLimit:GuildCreatePerHourPerUser", 5)), TimeSpan.FromHours(1));
        _search = Make(Math.Max(1, config.GetValue("RateLimit:GuildSearchPerMinutePerUser", 30)), TimeSpan.FromMinutes(1));
        _write = Make(Math.Max(1, config.GetValue("RateLimit:GuildWritePerMinutePerUser", 20)), TimeSpan.FromMinutes(1));
        _action = Make(Math.Max(1, config.GetValue("RateLimit:GuildActionPerMinutePerUser", 30)), TimeSpan.FromMinutes(1));
        _read = Make(Math.Max(1, config.GetValue("RateLimit:GuildReadPerMinutePerUser", 60)), TimeSpan.FromMinutes(1));
        _roleChange = Make(Math.Max(1, config.GetValue("RateLimit:GuildRoleChangesPer10MinutesPerGuild", 10)), TimeSpan.FromMinutes(10));
    }

    private static PartitionedRateLimiter<Guid> Make(int permit, TimeSpan window) =>
        PartitionedRateLimiter.Create<Guid, Guid>(key => RateLimitPartition.GetFixedWindowLimiter(key,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = permit, Window = window, QueueLimit = 0, AutoReplenishment = true }));

    /// <summary>Tính một lần dùng; ném <c>RateLimited</c> (429) khi vượt hạn mức.</summary>
    public void Check(GuildThrottleKind kind, Guid userId)
    {
        var limiter = kind switch
        {
            GuildThrottleKind.Create => _create, GuildThrottleKind.Search => _search, GuildThrottleKind.Write => _write,
            GuildThrottleKind.Action => _action, _ => _read,
        };
        using var lease = limiter.AttemptAcquire(userId);
        if (!lease.IsAcquired) throw new ApiException(ApiErrorCode.RateLimited);
    }

    /// <summary>
    /// Giới hạn THEO BANG cho việc ĐỔI VAI TRÒ thật sự (phong, thôi chức, trao quyền; lệnh không đổi gì không tính): mặc định 10 lần / 10 phút
    /// (`RateLimit:GuildRoleChangesPer10MinutesPerGuild`). Vượt → `429 rateLimited`. Gọi SAU khi đã khoá bang và biết lệnh có đổi (ném thì giao dịch rollback).
    /// </summary>
    public void CheckRoleChange(Guid guildId)
    {
        using var lease = _roleChange.AttemptAcquire(guildId);
        if (!lease.IsAcquired) throw new ApiException(ApiErrorCode.RateLimited, "roleChanges");
    }

    public void Dispose()
    {
        _create.Dispose();
        _search.Dispose();
        _write.Dispose();
        _action.Dispose();
        _read.Dispose();
        _roleChange.Dispose();
    }
}

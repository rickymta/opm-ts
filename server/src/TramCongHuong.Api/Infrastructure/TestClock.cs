using System.Collections.Concurrent;
using Microsoft.Extensions.Options;
using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Commands;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Infrastructure;

/// <summary>
/// Đồng hồ thử nghiệm cho E2E trên server thật (docs/DAC-TA-TRAM-TIEP-TE.md 0.6). Độ lệch THEO TỪNG NGƯỜI CHƠI, chỉ cộng vào
/// <see cref="CommandContext.Now"/> — không đụng <see cref="TimeProvider"/> nên không ảnh hưởng JWT hay người chơi khác.
/// Mặc định TẮT; bật chỉ ở Development/Testing (validator từ chối khởi động nếu không), và chỉ khi bật endpoint mới được map.
/// </summary>
public sealed class TestClockOptions
{
    public const string Section = "TestClock";
    public bool Enabled { get; set; }
}

/// <summary><c>TestClock:Enabled</c> ngoài Development/Testing ⇒ ứng dụng từ chối khởi động (ValidateOnStart).</summary>
public sealed class TestClockOptionsValidator(IHostEnvironment env) : IValidateOptions<TestClockOptions>
{
    public ValidateOptionsResult Validate(string? name, TestClockOptions o) =>
        o.Enabled && !(env.IsDevelopment() || env.IsEnvironment("Testing"))
            ? ValidateOptionsResult.Fail("TestClock:Enabled chỉ được bật ở Development/Testing — từ chối khởi động.")
            : ValidateOptionsResult.Success;
}

public interface ITestClockOffsets
{
    /// <summary>Độ lệch (ms) đang áp cho người chơi; 0 nếu chưa có.</summary>
    long OffsetMsFor(Guid userId);

    /// <summary>Cộng thêm `ms` (chỉ tiến); trả độ lệch mới. Vượt <see cref="TestClockLimits.MaxOffsetMs"/> → ArgumentOutOfRangeException.</summary>
    long Advance(Guid userId, long ms);
}

public static class TestClockLimits
{
    public const long MaxAdvanceMs = 2_592_000_000;   // 30 ngày / lần
    public const long MaxOffsetMs = 34_560_000_000;   // 400 ngày tổng
}

/// <summary>Bản mặc định (TestClock tắt): luôn 0.</summary>
public sealed class NoTestClockOffsets : ITestClockOffsets
{
    public long OffsetMsFor(Guid userId) => 0;
    public long Advance(Guid userId, long ms) => throw new InvalidOperationException("TestClock đang tắt.");
}

/// <summary>Bản bật: lưu trong bộ nhớ (mất khi khởi động lại).</summary>
public sealed class InMemoryTestClockOffsets : ITestClockOffsets
{
    private readonly ConcurrentDictionary<Guid, long> _offsets = new();
    private readonly object _gate = new();

    public long OffsetMsFor(Guid userId) => _offsets.TryGetValue(userId, out var v) ? v : 0;

    public long Advance(Guid userId, long ms)
    {
        if (ms < 1 || ms > TestClockLimits.MaxAdvanceMs) throw new ArgumentOutOfRangeException(nameof(ms));
        lock (_gate)
        {
            var next = OffsetMsFor(userId) + ms;
            if (next > TestClockLimits.MaxOffsetMs) throw new ArgumentOutOfRangeException(nameof(ms), "offset");
            _offsets[userId] = next;
            return next;
        }
    }
}

public sealed record TestClockAdvanceRequest(double? Ms);

public static class TestClockEndpoints
{
    /// <summary>Chỉ gọi khi `TestClock:Enabled`; tắt ⇒ route không tồn tại (404 `notFound`).</summary>
    public static void MapTestClockEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/test/clock/advance", (TestClockAdvanceRequest? req, HttpContext http, ITestClockOffsets offsets, TimeProvider time) =>
        {
            var userId = http.User.GetUserId() ?? throw new ApiException(ApiErrorCode.Unauthorized);
            if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
            if (req.Ms is not { } raw || !double.IsFinite(raw) || raw != Math.Floor(raw)
                || raw < 1 || raw > TestClockLimits.MaxAdvanceMs)
                throw new ApiException(ApiErrorCode.Validation, "ms");
            long offset;
            try { offset = offsets.Advance(userId, (long)raw); }
            catch (ArgumentOutOfRangeException) { throw new ApiException(ApiErrorCode.Validation, "offset"); }
            var serverNow = GameCalendar.FormatUtc(time.GetUtcNow().UtcDateTime.AddMilliseconds(offset));
            return Results.Json(new TestClockAdvanced(offset, serverNow));
        }).RequireAuthorization();
    }
}

public sealed record TestClockAdvanced(long OffsetMs, string ServerNow);

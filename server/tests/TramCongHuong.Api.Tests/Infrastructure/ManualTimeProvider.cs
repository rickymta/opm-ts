namespace TramCongHuong.Api.Tests.Infrastructure;

/// <summary>
/// Đồng hồ điều khiển được cho test (viết tay, không thêm gói). Bắt đầu ở giờ thật (cắt về ms) để JWT luôn hợp lệ,
/// và CHỈ tiến — luật phụ thuộc thời gian chỉ kiểm bằng <see cref="Advance"/>/<see cref="SetUtcNow"/>, không bao giờ `Task.Delay`.
/// </summary>
public sealed class ManualTimeProvider : TimeProvider
{
    private readonly object _gate = new();
    private DateTimeOffset _now;

    public ManualTimeProvider(DateTimeOffset? start = null)
    {
        var t = start ?? DateTimeOffset.UtcNow;
        _now = new DateTimeOffset(t.UtcDateTime.Ticks / TimeSpan.TicksPerMillisecond * TimeSpan.TicksPerMillisecond, TimeSpan.Zero);
    }

    public override DateTimeOffset GetUtcNow()
    {
        lock (_gate) return _now;
    }

    public DateTime UtcNow => GetUtcNow().UtcDateTime;

    public void Advance(TimeSpan by)
    {
        if (by < TimeSpan.Zero) throw new ArgumentOutOfRangeException(nameof(by), "Đồng hồ chỉ tiến.");
        lock (_gate) _now += by;
    }

    public void SetUtcNow(DateTimeOffset value)
    {
        lock (_gate)
        {
            if (value < _now) throw new ArgumentOutOfRangeException(nameof(value), "Đồng hồ chỉ tiến.");
            _now = value;
        }
    }
}

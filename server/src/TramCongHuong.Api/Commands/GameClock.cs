using TramCongHuong.Api.Infrastructure;

namespace TramCongHuong.Api.Commands;

/// <summary>
/// "Bây giờ" theo từng người chơi (docs/DAC-TA-BANG-HOI.md 0.B): giờ <see cref="TimeProvider"/> + độ lệch đồng hồ thử của
/// CHÍNH người đó (chỉ khi TestClock bật; tắt → offset 0, đúng bằng <see cref="TimeProvider"/>). Dùng cho view dựng cho
/// người KHÁC và truy vấn ngoài <see cref="CommandRunner"/>.
/// </summary>
public interface IGameClock
{
    DateTime NowFor(Guid userId);
}

public sealed class GameClock(TimeProvider time, ITestClockOffsets offsets) : IGameClock
{
    public DateTime NowFor(Guid userId) => time.GetUtcNow().UtcDateTime.AddMilliseconds(offsets.OffsetMsFor(userId));
}

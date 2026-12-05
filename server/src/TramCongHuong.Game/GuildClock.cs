using System.Globalization;

namespace TramCongHuong.Game;

/// <summary>Cầu nối giờ UTC → cột `date` của bảng bang (docs/DAC-TA-BANG-HOI.md 0.A). Không thêm hàm vào <see cref="GameCalendar"/>.</summary>
public static class GuildClock
{
    /// <summary>Ngày game (đổi lúc 05:00 giờ Việt Nam) của `utcNow` dưới dạng <see cref="DateOnly"/>.</summary>
    public static DateOnly GameDate(DateTime utcNow) =>
        DateOnly.ParseExact(GameCalendar.GameDay(utcNow), "yyyy-MM-dd", CultureInfo.InvariantCulture);
}

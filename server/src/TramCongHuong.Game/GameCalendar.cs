using System.Globalization;
using TramCongHuong.Content;

namespace TramCongHuong.Game;

/// <summary>
/// Ngày game sang ngày lúc 05:00 Asia/Ho_Chi_Minh (UTC+7, không DST): `gameDay(utc) = ngày của (utc + độ dịch)` với độ dịch
/// = <c>Balance.DailyResetUtcOffsetMinutes</c> (120 phút). Hàm THUẦN: mọi `DateTime` là UTC (Kind Utc/Unspecified); Local → ném.
/// </summary>
public static class GameCalendar
{
    public const string UtcFormat = "yyyy-MM-dd'T'HH:mm:ss.fff'Z'";

    /// <summary>Độ dịch lấy từ <c>GameContent.Balance.DailyResetUtcOffsetMinutes</c>.</summary>
    public static int OffsetMinutes => GameContent.Balance.DailyResetUtcOffsetMinutes;

    public static string GameDay(DateTime utcNow) => GameDay(utcNow, OffsetMinutes);

    public static string GameDay(DateTime utcNow, int offsetMinutes) =>
        Shifted(utcNow, offsetMinutes).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static string GameWeek(DateTime utcNow) => GameWeek(utcNow, OffsetMinutes);

    /// <summary>Mã tuần ISO-8601 `yyyy-'W'ww` (năm là năm ISO) của ngày game.</summary>
    public static string GameWeek(DateTime utcNow, int offsetMinutes)
    {
        var d = Shifted(utcNow, offsetMinutes);
        return string.Create(CultureInfo.InvariantCulture, $"{ISOWeek.GetYear(d):0000}-W{ISOWeek.GetWeekOfYear(d):00}");
    }

    /// <summary>Mốc reset ngày KẾ TIẾP, luôn &gt; utcNow: `(ngày(t + off) + 1 ngày, 00:00) − off`.</summary>
    public static DateTime NextDailyResetUtc(DateTime utcNow)
    {
        var off = OffsetMinutes;
        var next = Shifted(utcNow, off).Date.AddDays(1).AddMinutes(-off);
        return DateTime.SpecifyKind(next, DateTimeKind.Utc);
    }

    /// <summary>Thứ Hai 00:00 (giờ đã dịch) kế tiếp, luôn &gt; utcNow.</summary>
    public static DateTime NextWeeklyResetUtc(DateTime utcNow)
    {
        var off = OffsetMinutes;
        var day = Shifted(utcNow, off).Date;
        var daysToMonday = ((int)DayOfWeek.Monday - (int)day.DayOfWeek + 7) % 7;
        if (daysToMonday == 0) daysToMonday = 7;
        return DateTime.SpecifyKind(day.AddDays(daysToMonday).AddMinutes(-off), DateTimeKind.Utc);
    }

    public static string FormatUtc(DateTime utc) => AsUtc(utc).ToString(UtcFormat, CultureInfo.InvariantCulture);

    /// <summary>CHỈ nhận đúng <see cref="UtcFormat"/>, năm 2000..2200; `Kind` = Utc.</summary>
    public static bool TryParseUtc(string? s, out DateTime utc)
    {
        utc = default;
        if (s is null || s.Length != 24) return false;
        if (!DateTime.TryParseExact(s, UtcFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed)) return false;
        if (parsed.Year is < 2000 or > 2200) return false;
        utc = DateTime.SpecifyKind(parsed, DateTimeKind.Utc);
        return true;
    }

    private static DateTime AsUtc(DateTime t)
    {
        if (t.Kind == DateTimeKind.Local) throw new ArgumentException("Giờ phải là UTC, không nhận Local.", nameof(t));
        return DateTime.SpecifyKind(t, DateTimeKind.Utc);
    }

    private static DateTime Shifted(DateTime utcNow, int offsetMinutes) => AsUtc(utcNow).AddMinutes(offsetMinutes);
}

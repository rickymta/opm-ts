using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

public class GameCalendarTests
{
    static DateTime U(string iso) => DateTime.SpecifyKind(DateTime.Parse(iso, System.Globalization.CultureInfo.InvariantCulture,
        System.Globalization.DateTimeStyles.RoundtripKind), DateTimeKind.Utc);

    [Theory]
    [InlineData("2026-12-01T10:00:00.000Z", "2026-12-01", "2026-W49", "2026-12-01T22:00:00.000Z", "2026-12-06T22:00:00.000Z")]
    [InlineData("2026-12-01T21:59:59.000Z", "2026-12-01", "2026-W49", "2026-12-01T22:00:00.000Z", "2026-12-06T22:00:00.000Z")]
    [InlineData("2026-12-01T22:00:00.000Z", "2026-12-02", "2026-W49", "2026-12-02T22:00:00.000Z", "2026-12-06T22:00:00.000Z")]
    [InlineData("2026-12-06T22:00:00.000Z", "2026-12-07", "2026-W50", "2026-12-07T22:00:00.000Z", "2026-12-13T22:00:00.000Z")]
    [InlineData("2027-01-03T12:00:00.000Z", "2027-01-03", "2026-W53", "2027-01-03T22:00:00.000Z", "2027-01-03T22:00:00.000Z")]
    public void Bang_dac_ta_muc_0_1(string now, string day, string week, string nextDaily, string nextWeekly)
    {
        var t = U(now);
        Assert.Equal(day, GameCalendar.GameDay(t));
        Assert.Equal(week, GameCalendar.GameWeek(t));
        Assert.Equal(nextDaily, GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(t)));
        Assert.Equal(nextWeekly, GameCalendar.FormatUtc(GameCalendar.NextWeeklyResetUtc(t)));
    }

    [Fact]
    public void Bien_21_59_59_999_va_22_00_00_000()
    {
        var before = U("2026-12-01T21:59:59.999Z");
        var at = U("2026-12-01T22:00:00.000Z");
        Assert.Equal("2026-12-01", GameCalendar.GameDay(before));
        Assert.Equal("2026-12-02", GameCalendar.GameDay(at));
        Assert.Equal(at, GameCalendar.NextDailyResetUtc(before));
        Assert.Equal(U("2026-12-02T22:00:00.000Z"), GameCalendar.NextDailyResetUtc(at)); // luôn > utcNow
    }

    [Theory]
    [InlineData("2027-01-03T12:00:00.000Z", "2026-W53")]
    [InlineData("2026-12-28T12:00:00.000Z", "2026-W53")]
    [InlineData("2027-01-04T12:00:00.000Z", "2027-W01")]
    public void Nam_ISO_khong_phai_nam_lich(string now, string week) => Assert.Equal(week, GameCalendar.GameWeek(U(now)));

    [Fact]
    public void Kind_Local_bi_tu_choi_con_Unspecified_coi_nhu_UTC()
    {
        var local = new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Local);
        Assert.Throws<ArgumentException>(() => GameCalendar.GameDay(local));
        Assert.Throws<ArgumentException>(() => GameCalendar.GameWeek(local));
        Assert.Throws<ArgumentException>(() => GameCalendar.NextDailyResetUtc(local));
        Assert.Throws<ArgumentException>(() => GameCalendar.NextWeeklyResetUtc(local));
        Assert.Throws<ArgumentException>(() => GameCalendar.FormatUtc(local));
        Assert.Equal("2026-12-01", GameCalendar.GameDay(new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Unspecified)));
    }

    [Fact]
    public void Do_dich_tuy_chinh_duoc_va_mac_dinh_lay_tu_Balance()
    {
        Assert.Equal(120, GameCalendar.OffsetMinutes);
        var t = U("2026-12-01T10:00:00.000Z");
        Assert.Equal("2026-12-01", GameCalendar.GameDay(t, 0));
        Assert.Equal("2026-12-02", GameCalendar.GameDay(U("2026-12-01T23:59:00.000Z"), 120));
        Assert.Equal("2026-12-02", GameCalendar.GameDay(U("2026-12-01T17:00:00.000Z"), 420));
    }

    [Fact]
    public void FormatUtc_va_TryParseUtc_khu_hoi()
    {
        var t = U("2026-12-01T08:00:00.123Z");
        var s = GameCalendar.FormatUtc(t);
        Assert.Equal("2026-12-01T08:00:00.123Z", s);
        Assert.True(GameCalendar.TryParseUtc(s, out var back));
        Assert.Equal(t, back);
        Assert.Equal(DateTimeKind.Utc, back.Kind);
        Assert.Equal("2026-12-01T08:00:00.123Z", GameCalendar.FormatUtc(DateTime.SpecifyKind(t, DateTimeKind.Unspecified)));
    }

    [Theory]
    [InlineData("2026-12-01T08:00:00Z")]            // thiếu .fff
    [InlineData("2026-12-01T08:00:00.000+07:00")]
    [InlineData("2026-12-01T08:00:00.000")]          // thiếu Z
    [InlineData("1999-12-31T23:59:59.999Z")]
    [InlineData("2201-01-01T00:00:00.000Z")]
    [InlineData("2026-02-30T00:00:00.000Z")]
    [InlineData("rac")]
    [InlineData("")]
    [InlineData(null)]
    public void TryParseUtc_tu_choi(string? s)
    {
        Assert.False(GameCalendar.TryParseUtc(s, out var utc));
        Assert.Equal(default, utc);
    }

    [Fact]
    public void TryParseUtc_nhan_bien_nam_2000_va_2200()
    {
        Assert.True(GameCalendar.TryParseUtc("2000-01-01T00:00:00.000Z", out _));
        Assert.True(GameCalendar.TryParseUtc("2200-12-31T23:59:59.999Z", out _));
    }
}

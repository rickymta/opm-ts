using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Đồng hồ theo từng người cho trạng thái dùng chung (docs/DAC-TA-BANG-HOI.md phụ lục 0.B, 7.2 `GuildClockTests`): bật
/// `ITestClockOffsets` thật; hai tài khoản lệch khác nhau vẫn mỗi người thấy "hôm nay" theo đồng hồ của mình.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildClockTests(ApiFixture api)
{
    private static void EnableTestClock(IWebHostBuilder b) => b.UseSetting("TestClock:Enabled", "true");

    private static async Task<long> AdvanceAsync(Player p, TimeSpan by)
    {
        var res = await p.PostAsync("/api/test/clock/advance", new { ms = by.TotalMilliseconds });
        Assert.Equal(HttpStatusCode.OK, res.Status);
        return res.Body.GetProperty("offsetMs").GetInt64();
    }

    [Fact]
    public async Task View_day_cho_B_tinh_gameDay_va_donatedToday_theo_dong_ho_cua_B()
    {
        await using var c = api.CreateClocked(EnableTestClock);
        await using var a = await c.CreatePlayerAsync();
        await using var b = await c.CreatePlayerAsync();
        await UnlockAsync(a);
        await UnlockAsync(b);
        await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        await AdvanceAsync(b, TimeSpan.FromDays(1));                          // B sống ở "ngày mai"
        await a.DrainAsync();
        await b.DrainAsync();

        var aNow = c.Clock.UtcNow;
        var bNow = aNow.AddDays(1);
        var aView = await DonateAsync(a, "small");                            // A góp (đồng hồ của A)
        var bView = await b.Hub.WaitForAsync("guildUpdated");                 // view ĐẨY cho B

        // Người gọi theo đồng hồ A; người nhận B theo đồng hồ B.
        Assert.Equal(GameCalendar.FormatUtc(aNow), aView.GetProperty("serverNow").GetString());
        Assert.Equal(GameCalendar.GameDay(aNow), aView.GetProperty("gameDay").GetString());
        Assert.Equal(GameCalendar.FormatUtc(bNow), bView.GetProperty("serverNow").GetString());
        Assert.Equal(GameCalendar.GameDay(bNow), bView.GetProperty("gameDay").GetString());
        Assert.NotEqual(aView.GetProperty("gameDay").GetString(), bView.GetProperty("gameDay").GetString());
        Assert.Equal(GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(bNow)), bView.GetProperty("nextDailyResetAt").GetString());

        // Cột "hôm nay" của thành viên + tổng cả bang: mỗi người xem "hôm nay" của chính mình.
        Assert.True(MemberOf(aView, a.Id).GetProperty("donatedToday").GetBoolean());
        Assert.Equal(1, Hall(aView).At("today", "donations").GetInt32());
        Assert.False(MemberOf(bView, a.Id).GetProperty("donatedToday").GetBoolean());
        Assert.Equal(0, Hall(bView).At("today", "donations").GetInt32());
        // XP là trạng thái chung — không phụ thuộc giờ ai.
        Assert.Equal(10, Hall(bView).GetProperty("xp").GetInt64());
        // Phần cá nhân của B không lẫn dữ liệu của A.
        Assert.Equal(JsonValueKind.Null, Personal(bView).At("today", "donationTier").ValueKind);
    }

    [Fact]
    public async Task Bi_moi_roi_hang_cho_dat_theo_dong_ho_nan_nhan_va_bo_dem_ngay_cua_ho_ghi_theo_ngay_cua_ho()
    {
        await using var c = api.CreateClocked(EnableTestClock);
        await using var leader = await c.CreatePlayerAsync();
        await using var victim = await c.CreatePlayerAsync();
        await UnlockAsync(victim);
        await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(victim.Id));
        await AdvanceAsync(victim, TimeSpan.FromDays(3));
        var victimNow = c.Clock.UtcNow.AddDays(3);

        // Bộ đếm ngày của chủ dòng: góp của nạn nhân ghi theo NGÀY của nạn nhân (ctx.Now của người gọi).
        await DonateAsync(victim, "small");
        var day = GuildClock.GameDate(victimNow);
        Assert.Equal(1, await api.WithDbAsync(d => Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.CountAsync(d.GuildMemberDays, x => x.UserId == victim.Id && x.GameDay == day)));
        Assert.Equal($"guild:donate:{GameCalendar.GameDay(victimNow)}", Assert.Single(await GuildLedgerAsync(api, victim.Id)).TxId);

        await OkAsync(leader, HttpMethod.Post, $"/api/guild/members/{victim.Id}/kick");
        var row = await PlayerRowAsync(api, victim.Id);
        Assert.Equal(victimNow.AddHours(2), row!.JoinCooldownUntil);          // đồng hồ NẠN NHÂN + 2 giờ (ManualTimeProvider không trôi → khớp tuyệt đối)
        var view = await victim.Hub.WaitForAsync("guildUpdated", v => v.GetProperty("hall").ValueKind == JsonValueKind.Null);
        Assert.Equal(GameCalendar.FormatUtc(victimNow.AddHours(2)), Personal(view).GetProperty("joinCooldownUntil").GetString());
        Assert.Equal(GameCalendar.FormatUtc(victimNow), view.GetProperty("serverNow").GetString());
    }

    [Fact]
    public async Task Roi_tu_nguyen_hang_cho_24_gio_theo_dong_ho_nguoi_roi_va_endpoint_test_chi_co_khi_bat()
    {
        await using var c = api.CreateClocked(EnableTestClock);
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        await AdvanceAsync(p, TimeSpan.FromHours(5));
        var gid = await SeedGuildAsync(api, new SeedMember(p.Id, GuildRoles.Officer), new SeedMember((await c.CreatePlayerAsync()).Id, GuildRoles.Leader));
        await OkAsync(p, HttpMethod.Post, "/api/guild/leave");
        Assert.Equal(c.Clock.UtcNow.AddHours(5 + 24), (await PlayerRowAsync(api, p.Id))!.JoinCooldownUntil);

        // Server thường (TestClock tắt): route không tồn tại.
        await using var plain = await Player.CreateAsync(api);
        ExpectError(await plain.PostAsync("/api/test/clock/advance", new { ms = 1000 }), HttpStatusCode.NotFound, "notFound");
        _ = gid;
    }
}

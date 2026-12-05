using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Thời gian của Bang Hội trên đồng hồ giả (docs/DAC-TA-BANG-HOI.md 0.3, 7.2 `GuildTimeTests`, phần A1: hạn chờ, góp quỹ qua ranh giới
/// 05:00). Chỉ điều khiển bằng <see cref="ManualTimeProvider"/>, không `Task.Delay`; tổng thời gian tiến ≤ 6 ngày mỗi <see cref="ClockedApi"/>.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildTimeTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;

    /// <summary>Đưa đồng hồ tới `before` trước mốc đổi ngày KẾ TIẾP (nếu đã quá gần thì sang mốc sau nữa). Trả mốc đổi ngày.</summary>
    private static DateTime AlignBeforeReset(ManualTimeProvider clock, TimeSpan before)
    {
        var reset = GameCalendar.NextDailyResetUtc(clock.UtcNow);
        if (reset - before < clock.UtcNow) reset = GameCalendar.NextDailyResetUtc(reset);
        clock.SetUtcNow(new DateTimeOffset(reset - before, TimeSpan.Zero));
        return reset;
    }

    [Fact]
    public async Task Gop_quy_qua_ranh_gioi_05h_hai_ngay_game_khac_nhau_deu_thanh_cong()
    {
        await using var c = api.CreateClocked();
        var reset = AlignBeforeReset(c.Clock, TimeSpan.FromSeconds(30));    // 04:59:30 giờ Việt Nam
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        var gid = GuildIdOf(await CreateAsync(p));

        var day1 = GameCalendar.GameDay(c.Clock.UtcNow);
        var v1 = await DonateAsync(p, "small");
        Assert.Equal(day1, v1.GetProperty("gameDay").GetString());
        Assert.Equal(GameCalendar.FormatUtc(reset), v1.GetProperty("nextDailyResetAt").GetString());
        ExpectError(await p.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildDonationLimit");   // 04:59:30: vẫn hết lượt

        c.Clock.Advance(TimeSpan.FromMinutes(1));                           // 05:00:30: ngày game mới
        var fresh = await ViewAsync(p);
        var day2 = GameCalendar.GameDay(c.Clock.UtcNow);
        Assert.NotEqual(day1, day2);
        Assert.Equal(day2, fresh.GetProperty("gameDay").GetString());
        Assert.Equal(JsonValueKind.Null, Personal(fresh).At("today", "donationTier").ValueKind);   // bộ đếm về 0
        var q = Personal(fresh).GetProperty("quests").Items().First(x => x.GetProperty("questId").GetString() == "q_donate");
        Assert.Equal(0, q.GetProperty("progress").GetInt32());
        Assert.False(MemberOf(fresh, p.Id).GetProperty("donatedToday").GetBoolean());
        Assert.Equal(0, Hall(fresh).At("today", "donations").GetInt32());

        await DonateAsync(p, "small");                                       // 05:00:30: góp lại được
        var tx = (await GuildLedgerAsync(api, p.Id)).Select(l => l.TxId).ToList();
        Assert.Equal([$"guild:donate:{day1}", $"guild:donate:{day2}"], tx);
        Assert.Equal(20, (await GuildRowAsync(api, gid))!.Xp);
    }

    [Fact]
    public async Task Gop_dung_ranh_gioi_21h59m59_chua_doi_ngay_22h00m00_doi_ngay()
    {
        await using var c = api.CreateClocked();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        await CreateAsync(p);
        var reset = AlignBeforeReset(c.Clock, TimeSpan.FromSeconds(1));
        Assert.Equal(GameCalendar.GameDay(reset.AddSeconds(-1)), (await DonateAsync(p, "small")).GetProperty("gameDay").GetString());
        ExpectError(await p.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildDonationLimit");
        c.Clock.Advance(TimeSpan.FromSeconds(1));                            // đúng 22:00:00Z = 05:00 ICT
        Assert.Equal(GameCalendar.GameDay(reset), (await DonateAsync(p, "small")).GetProperty("gameDay").GetString());
    }

    [Fact]
    public async Task Han_cho_24_gio_het_dung_moc_truoc_1_giay_van_chan_dung_moc_thi_vao_duoc()
    {
        await using var c = api.CreateClocked();
        await using var leaderA = await c.CreatePlayerAsync();
        await using var leaderB = await c.CreatePlayerAsync();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        var gA = await SeedGuildAsync(api, new SeedMember(leaderA.Id, GuildRoles.Leader), new SeedMember(p.Id));
        var gB = await SeedGuildAsync(api, new SeedMember(leaderB.Id, GuildRoles.Leader));

        var leftAt = c.Clock.UtcNow;
        var view = await OkAsync(p, HttpMethod.Post, "/api/guild/leave");
        var until = leftAt.AddHours(24);
        Assert.Equal(GameCalendar.FormatUtc(until), Personal(view).GetProperty("joinCooldownUntil").GetString());
        Assert.Equal(GameCalendar.FormatUtc(until), Detail(ExpectError(await p.PostAsync($"/api/guilds/{gB}/join"), HttpStatusCode.Conflict, "guildJoinCooldown")));

        c.Clock.Advance(TimeSpan.FromHours(24) - TimeSpan.FromSeconds(1));
        Assert.Equal(GameCalendar.FormatUtc(until), Detail(ExpectError(await p.PostAsync($"/api/guilds/{gB}/join"), HttpStatusCode.Conflict, "guildJoinCooldown")));
        Assert.Equal(GameCalendar.FormatUtc(until), Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }), HttpStatusCode.Conflict, "guildJoinCooldown")));
        var stillBlocked = await ViewAsync(p);
        Assert.Equal(GameCalendar.FormatUtc(until), Personal(stillBlocked).GetProperty("joinCooldownUntil").GetString());

        c.Clock.Advance(TimeSpan.FromSeconds(1));                            // đúng mốc: đã hết
        var joined = await JoinAsync(p, gB);
        Assert.Equal(gB.ToString(), Personal(joined).GetProperty("guildId").GetString());
        Assert.Equal(JsonValueKind.Null, Personal(joined).GetProperty("joinCooldownUntil").ValueKind);
        _ = gA;
    }

    [Fact]
    public async Task Han_cho_khong_bi_ranh_gioi_ngay_game_rut_ngan_hoac_keo_dai()
    {
        await using var c = api.CreateClocked();
        await using var leaderA = await c.CreatePlayerAsync();
        await using var leaderB = await c.CreatePlayerAsync();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        await SeedGuildAsync(api, new SeedMember(leaderA.Id, GuildRoles.Leader), new SeedMember(p.Id));
        var gB = await SeedGuildAsync(api, new SeedMember(leaderB.Id, GuildRoles.Leader));

        AlignBeforeReset(c.Clock, TimeSpan.FromSeconds(10));                 // rời lúc 04:59:50 ICT
        await OkAsync(p, HttpMethod.Post, "/api/guild/leave");
        c.Clock.Advance(TimeSpan.FromHours(23));                             // qua ranh giới ngày game: vẫn còn hạn chờ
        ExpectError(await p.PostAsync($"/api/guilds/{gB}/join"), HttpStatusCode.Conflict, "guildJoinCooldown");
        c.Clock.Advance(TimeSpan.FromHours(1));
        await JoinAsync(p, gB);
    }

    [Fact]
    public async Task Bi_moi_roi_han_cho_2_gio_dung_moc()
    {
        await using var c = api.CreateClocked();
        await using var leader = await c.CreatePlayerAsync();
        await using var victim = await c.CreatePlayerAsync();
        await using var other = await c.CreatePlayerAsync();
        await UnlockAsync(victim);
        var gA = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(victim.Id));
        var gB = await SeedGuildAsync(api, new SeedMember(other.Id, GuildRoles.Leader));

        var kickedAt = c.Clock.UtcNow;
        await OkAsync(leader, HttpMethod.Post, $"/api/guild/members/{victim.Id}/kick");
        var until = kickedAt.AddHours(2);
        Assert.Equal(GameCalendar.FormatUtc(until), Detail(ExpectError(await victim.PostAsync($"/api/guilds/{gB}/join"), HttpStatusCode.Conflict, "guildJoinCooldown")));
        c.Clock.Advance(TimeSpan.FromHours(2) - TimeSpan.FromSeconds(1));
        ExpectError(await victim.PostAsync($"/api/guilds/{gB}/join"), HttpStatusCode.Conflict, "guildJoinCooldown");
        c.Clock.Advance(TimeSpan.FromSeconds(1));
        await JoinAsync(victim, gB);
        _ = gA;
    }

    [Fact]
    public async Task View_mang_serverNow_gameDay_va_cac_moc_dem_nguoc_theo_dong_ho_giai()
    {
        await using var c = api.CreateClocked();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        c.Clock.Advance(TimeSpan.FromHours(7));
        var now = c.Clock.UtcNow;
        var view = await ViewAsync(p);
        Assert.Equal(GameCalendar.FormatUtc(now), view.GetProperty("serverNow").GetString());
        Assert.Equal(GameCalendar.GameDay(now), view.GetProperty("gameDay").GetString());
        Assert.Equal(GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(now)), view.GetProperty("nextDailyResetAt").GetString());
        Assert.Equal(GameCalendar.FormatUtc(GameCalendar.NextWeeklyResetUtc(now)), view.GetProperty("nextWeeklyResetAt").GetString());
        Assert.True(GameCalendar.TryParseUtc(view.GetProperty("nextDailyResetAt").GetString(), out var daily));
        Assert.True(daily > now && daily - now <= TimeSpan.FromDays(1));
    }

    // ═══ A2–A4 ═════════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Boss_het_luot_21h59m59_con_luot_22h00m00_con_3_luot()
    {
        await using var c = api.CreateClocked();
        await using var a = await c.CreatePlayerAsync();
        await using var b = await c.CreatePlayerAsync();
        await UnlockAsync(a);
        await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        var reset = AlignBeforeReset(c.Clock, TimeSpan.FromSeconds(2));
        for (var i = 0; i < 3; i++) await RaidAsync(a);
        c.Clock.Advance(TimeSpan.FromSeconds(1));                                   // 21:59:59Z
        ExpectError(await RawRaidAsync(a), HttpStatusCode.Conflict, "guildRaidLimit");
        c.Clock.Advance(TimeSpan.FromSeconds(1));                                   // đúng 22:00:00Z
        var view = await ViewAsync(a);
        Assert.Equal(0, Personal(view).At("today", "raidsUsed").GetInt32());
        Assert.Equal(JsonValueKind.Null, Personal(view).GetProperty("lastRaid").ValueKind);   // lastRaid chỉ trong NGÀY GAME hiện tại
        for (var i = 0; i < 3; i++) await RaidAsync(a);
        ExpectError(await RawRaidAsync(a), HttpStatusCode.Conflict, "guildRaidLimit");
        var raids = await RaidsOfAsync(api, a.Id);
        Assert.Equal([1, 2, 3, 1, 2, 3], raids.Select(r => (int)r.RaidIndex));
        Assert.Equal(2, raids.Select(r => r.GameDay).Distinct().Count());
        _ = reset;
    }

    [Fact]
    public async Task Nhiem_vu_chua_nhan_mat_khi_qua_05h_thang_03_tran_luc_04h50_nhan_luc_05h10_la_incomplete()
    {
        await using var c = api.CreateClocked();
        await using var p = await c.CreatePlayerAsync();
        await using var leader = await c.CreatePlayerAsync();
        await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(p.Id));
        AlignBeforeReset(c.Clock, TimeSpan.FromMinutes(10));                        // 04:50 ICT
        var day = GuildClock.GameDate(c.Clock.UtcNow);
        await api.WithDbAsync(async db =>
        {
            db.GuildMemberDays.Add(new GuildMemberDayEntity { UserId = p.Id, GameDay = day, StageWins = 3, ArenaWins = 2, UpdatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });
        await OkAsync(p, HttpMethod.Post, "/api/guild/quests/q_arena/claim");       // nhận được trước 05:00
        c.Clock.Advance(TimeSpan.FromMinutes(20));                                  // 05:10 ICT: ngày mới
        var res = ExpectError(await p.PostAsync("/api/guild/quests/q_campaign/claim"), HttpStatusCode.Conflict, "guildQuestIncomplete");
        Assert.Equal("q_campaign", Detail(res));
        var view = await ViewAsync(p);
        Assert.All(Personal(view).GetProperty("quests").Items(), q => { Assert.Equal(0, q.GetProperty("progress").GetInt32()); Assert.False(q.GetProperty("claimed").GetBoolean()); });
    }

    [Fact]
    public async Task Thuong_cho_nhan_het_han_dung_moc_va_khong_con_hien_trong_view()
    {
        await using var c = api.CreateClocked();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        var id = Guid.NewGuid();
        await api.WithDbAsync(async db =>
        {
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = id, UserId = p.Id, SourceId = Guid.NewGuid(), Materials = 150, Contribution = 50, Data = "{}",
                CreatedAt = c.Clock.UtcNow, ExpiresAt = c.Clock.UtcNow.AddMinutes(1),   // sửa qua DB thay vì tua 7 ngày (nền tảng 0.3)
            });
            await db.SaveChangesAsync();
        });
        Assert.Equal(1, (await ViewAsync(p)).At("personal", "claimables").GetArrayLength());
        c.Clock.Advance(TimeSpan.FromMinutes(1));                                   // đúng mốc hết hạn: đã hết
        ExpectError(await p.PostAsync($"/api/guild/claimables/{id}/claim"), HttpStatusCode.Conflict, "guildClaimGone");
        Assert.Equal(0, (await ViewAsync(p)).At("personal", "claimables").GetArrayLength());
    }

    [Fact]
    public async Task Han_muc_cua_hang_lam_moi_o_thu_hai_05h_ICT_tuan_game_moi()
    {
        await using var c = api.CreateClocked();
        await using var leader = await c.CreatePlayerAsync();
        await using var p = await c.CreatePlayerAsync();
        await UnlockAsync(p);
        await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(p.Id));
        await api.WithDbAsync(db => db.GuildPlayers.Where(x => x.UserId == p.Id).ExecuteUpdateAsync(u => u.SetProperty(x => x.Contribution, 1000)));
        var reset = GameCalendar.NextWeeklyResetUtc(c.Clock.UtcNow);
        c.Clock.SetUtcNow(new DateTimeOffset(reset.AddMinutes(-2), TimeSpan.FromHours(0)));
        var week1 = GameCalendar.GameWeek(c.Clock.UtcNow);
        for (var i = 0; i < 7; i++) await OkAsync(p, HttpMethod.Post, "/api/guild/shop/shop_dv_s/buy");
        ExpectError(await p.PostAsync("/api/guild/shop/shop_dv_s/buy"), HttpStatusCode.Conflict, "guildShopLimit");
        c.Clock.SetUtcNow(new DateTimeOffset(reset.AddSeconds(-1), TimeSpan.Zero));
        ExpectError(await p.PostAsync("/api/guild/shop/shop_dv_s/buy"), HttpStatusCode.Conflict, "guildShopLimit");
        c.Clock.SetUtcNow(new DateTimeOffset(reset, TimeSpan.Zero));                // thứ Hai 05:00 ICT: tuần mới
        var week2 = GameCalendar.GameWeek(c.Clock.UtcNow);
        Assert.NotEqual(week1, week2);
        var view = await ViewAsync(p);
        Assert.Equal(0, Personal(view).GetProperty("shop").Items().First(s => s.GetProperty("offerId").GetString() == "shop_dv_s").GetProperty("bought").GetInt32());
        await OkAsync(p, HttpMethod.Post, "/api/guild/shop/shop_dv_s/buy");
        var tx = (await GuildLedgerAsync(api, p.Id)).Select(l => l.TxId).ToList();
        Assert.Contains($"guild:shop:{week2}:shop_dv_s:1", tx);
        Assert.Equal(8, tx.Count);
        // Dòng tuần cũ bị dọn khi mua ở tuần mới.
        Assert.Equal([week2], await api.WithDbAsync(db => db.GuildShopPurchases.Where(x => x.UserId == p.Id).Select(x => x.GameWeek).ToListAsync()));
    }
}

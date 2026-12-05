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
/// Gia cố sau review: nhật ký không bị người dùng đẩy hết lịch sử bằng cách lặp lệnh lật trạng thái (quy tắc gộp), `lastActiveAt` làm tròn giờ.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildHardeningTests(ApiFixture api)
{
    private Task SeedOldLogAsync(Guid guildId, int count) => api.WithDbAsync(async db =>
    {
        for (var i = 0; i < count; i++)
            db.GuildLog.Add(new GuildLogEntity { GuildId = guildId, Kind = "joined", ActorId = Guid.NewGuid(), ActorName = "cu" + i, CreatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();
    });

    [Fact]
    public async Task Phong_roi_thoi_chuc_lap_250_lan_khong_day_duoc_lich_su_that_ra_khoi_nhat_ky()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var m = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m.Id));
        await SeedOldLogAsync(gid, 12);
        var before = (await LogAsync(api, gid)).Count;

        for (var i = 0; i < 250; i++)
            await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m.Id}/{(i % 2 == 0 ? "promote" : "demote")}"));

        var rows = await LogAsync(api, gid);
        Assert.Equal(12, rows.Count(r => r.Kind == "joined"));                 // 12 dòng lịch sử cũ còn nguyên
        Assert.Equal(1, rows.Count(r => r.Kind is "promoted" or "demoted"));   // 250 lần lật = MỘT dòng, là dòng mới nhất
        Assert.Equal("demoted", rows[0].Kind);                                 // lần thứ 250 (chỉ số 249) là thôi chức
        Assert.Equal(before + 1, rows.Count);
        Assert.Equal(m.User.Username, rows[0].TargetName);
        // Trạng thái thật vẫn đúng: lần cuối là thôi chức.
        Assert.Equal(GuildRoles.Member, (await MemberRowAsync(api, m.Id))!.Role);
    }

    [Fact]
    public async Task Lat_vai_tro_cua_hai_muc_tieu_khac_nhau_hoac_nguoi_lam_khac_nhau_hoac_co_su_kien_xen_giua_khong_bi_gop()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var m1 = await Player.CreateAsync(api);
        await using var m2 = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m1.Id), new SeedMember(m2.Id));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/promote"));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m2.Id}/promote"));   // mục tiêu khác: giữ cả hai
        Assert.Equal(2, (await LogAsync(api, gid)).Count(r => r.Kind == "promoted"));

        // Sự kiện khác chen giữa (ở đây chèn thẳng một dòng `joined`) chặn việc gộp ngược về trước.
        await SeedOldLogAsync(gid, 1);
        await api.WithDbAsync(db => db.GuildLog.Where(l => l.Kind == "joined").ExecuteUpdateAsync(u => u.SetProperty(l => l.CreatedAt, DateTime.UtcNow)));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/demote"));
        var kinds = (await LogAsync(api, gid)).Select(r => r.Kind).ToList();
        Assert.Equal(["demoted", "joined", "promoted", "promoted"], kinds.Take(4));
    }

    [Fact]
    public async Task Dong_cu_hon_5_phut_khong_bi_gop_va_chi_gop_trong_cua_so()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var m = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m.Id));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m.Id}/promote"));
        await api.WithDbAsync(db => db.GuildLog.Where(l => l.GuildId == gid && l.Kind == "promoted").ExecuteUpdateAsync(u => u.SetProperty(l => l.CreatedAt, DateTime.UtcNow.AddMinutes(-10))));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m.Id}/demote"));
        Assert.Equal(["demoted", "promoted"], (await LogAsync(api, gid)).Select(r => r.Kind).Take(2));   // cách 10 phút: cả hai giữ
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m.Id}/promote"));              // cách < 5 phút: thay dòng `demoted`
        Assert.Equal(["promoted", "promoted"], (await LogAsync(api, gid)).Select(r => r.Kind).Take(2));
    }

    [Fact]
    public async Task Sua_bang_tin_va_cai_dat_lap_nhieu_lan_cung_nguoi_chi_con_mot_dong_nguoi_khac_van_giu_dong_cua_ho()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var officer = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader, officer);
        await SeedOldLogAsync(gid, 5);
        await officer.AcceptAsync(officer.PatchAsync("/api/guild/settings", new { notice = "của phó bang" }));
        for (var i = 0; i < 60; i++)
        {
            await leader.AcceptAsync(leader.PatchAsync("/api/guild/settings", new { notice = "bản " + i }));
            await leader.AcceptAsync(leader.PatchAsync("/api/guild/settings", new { open = i % 2 == 1 ? true : false, motto = "k" + i }));
        }
        var rows = await LogAsync(api, gid);
        Assert.Equal(5, rows.Count(r => r.Kind == "joined"));
        Assert.Single(rows, r => r.ActorId == officer.Id && r.Kind == "noticeEdited");                  // dòng của người khác không bị gộp mất
        Assert.Equal(1, rows.Count(r => r.ActorId == leader.Id && r.Kind is "noticeEdited" or "settingsChanged"));
        Assert.True(rows.Count <= 5 + 1 + 1 + 1);   // 5 cũ + (created không có vì seed) + phó bang + (một dòng của chủ)
    }

    [Fact]
    public async Task Nhat_ky_van_cat_con_200_dong_voi_cac_su_kien_khong_gop_duoc()
    {
        await using var leader = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader);
        await SeedOldLogAsync(gid, 250);
        await leader.AcceptAsync(leader.PatchAsync("/api/guild/settings", new { open = false }));
        Assert.Equal(200, (await LogAsync(api, gid)).Count);
    }

    // ═══ lastActiveAt làm tròn giờ ═════════════════════════════════════════════════════

    [Fact]
    public async Task LastActiveAt_trong_view_la_tron_gio_va_DB_giu_do_chinh_xac()
    {
        await using var a = await Player.CreateAsync(api);
        await using var b = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        var exact = new DateTime(2026, 12, 1, 10, 37, 12, 345, DateTimeKind.Utc);
        await api.WithDbAsync(db => db.GuildMembers.Where(m => m.UserId == b.Id).ExecuteUpdateAsync(u => u.SetProperty(m => m.LastActiveAt, exact)));

        var view = await ViewAsync(a);
        Assert.Equal("2026-12-01T10:00:00.000Z", MemberOf(view, b.Id).GetProperty("lastActiveAt").GetString());
        Assert.Equal(exact, (await MemberRowAsync(api, b.Id))!.LastActiveAt);                             // chỉ làm tròn trên dây
        // Người gọi vừa hoạt động: `lastActiveAt` của chính họ cũng tròn giờ trên dây.
        var own = MemberOf(view, a.Id).GetProperty("lastActiveAt").GetString()!;
        Assert.True(GameCalendar.TryParseUtc(own, out var t));
        Assert.Equal(0, (t.Minute, t.Second, t.Millisecond).CompareTo((0, 0, 0)));
        // Qua view đẩy cho người khác cũng vậy.
        await a.DrainAsync();
        await b.DrainAsync();
        await OkAsync(a, HttpMethod.Patch, "/api/guild/settings", new { open = false });
        var pushed = await b.Hub.WaitForAsync("guildUpdated");
        Assert.All(Hall(pushed).GetProperty("members").Items(), m =>
        {
            Assert.True(GameCalendar.TryParseUtc(m.GetProperty("lastActiveAt").GetString(), out var x));
            Assert.Equal((0, 0, 0), (x.Minute, x.Second, x.Millisecond));
        });
        _ = gid;
    }

    // ═══ Vòng 5: gộp theo cặp + giới hạn đổi vai trò theo bang + dọn cơ hội ═════════════════

    [Fact]
    public async Task Phong_A_phong_B_thoi_chuc_A_thoi_chuc_B_lap_nhieu_lan_chi_con_mot_dong_moi_cap_nguoi_lam_muc_tieu()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var a = await Player.CreateAsync(api);
        await using var b = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(a.Id), new SeedMember(b.Id));
        await SeedOldLogAsync(gid, 15);
        for (var i = 0; i < 40; i++)
        {
            await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{a.Id}/promote"));
            await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{b.Id}/promote"));
            await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{a.Id}/demote"));
            await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{b.Id}/demote"));
        }
        var rows = await LogAsync(api, gid);
        Assert.Equal(15, rows.Count(r => r.Kind == "joined"));                                  // lịch sử thật còn nguyên
        var role = rows.Where(r => r.Kind is "promoted" or "demoted").ToList();
        Assert.Equal(2, role.Count);                                                             // một dòng cho mỗi cặp (leader→A, leader→B)
        Assert.All(role, r => Assert.Equal("demoted", r.Kind));                                  // mỗi cặp: dòng mới nhất
        Assert.Equal(new[] { a.Id, b.Id }.Order(), role.Select(r => r.TargetId!.Value).Order());
    }

    [Fact]
    public async Task Gioi_han_doi_vai_tro_theo_bang_vuot_429_lenh_khong_doi_gi_khong_tinh_va_khong_ghi_gi_them()
    {
        await using var factory = api.CreateFactory(b => b.UseSetting("RateLimit:GuildRoleChangesPer10MinutesPerGuild", "4"));
        async Task<Player> Make()
        {
            var username = ApiFixture.NewUsername();
            using var anon = factory.CreateClient();
            var reg = await System.Net.Http.Json.HttpClientJsonExtensions.PostAsJsonAsync(anon, "/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
            using var doc = JsonDocument.Parse(await reg.Content.ReadAsStringAsync());
            var token = doc.RootElement.GetProperty("token").GetString()!;
            var id = Guid.Parse(doc.RootElement.GetProperty("user").GetProperty("id").GetString()!);
            return new Player { Api = api, User = new TestUser(id, username, ApiFixture.DefaultPassword, token, ApiFixture.CreateClient(factory, token)), Hub = await HubClient.ConnectAsync(factory.Server, token) };
        }
        await using var leader = await Make();
        await using var m1 = await Make();
        await using var m2 = await Make();
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m1.Id), new SeedMember(m2.Id));

        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/promote"));       // 1
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/promote"));       // no-op: không tính
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/demote"));        // 2
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/demote"));        // no-op: không tính
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m2.Id}/promote"));       // 3
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m2.Id}/demote"));        // 4
        await m1.DrainAsync();
        await m2.DrainAsync();
        var revision = (await GuildRowAsync(api, gid))!.Revision;
        var logCount = (await LogAsync(api, gid)).Count;

        ExpectError(await leader.PostAsync($"/api/guild/members/{m1.Id}/promote"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync($"/api/guild/members/{m2.Id}/transfer"), HttpStatusCode.TooManyRequests, "rateLimited");   // trao quyền cũng là đổi vai trò
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{m1.Id}/demote"));        // no-op vẫn được (không tính, không đẩy cho người khác)
        Assert.Equal(revision, (await GuildRowAsync(api, gid))!.Revision);                       // bị từ chối: rollback, không đổi gì
        Assert.Equal(logCount, (await LogAsync(api, gid)).Count);
        Assert.Equal(GuildRoles.Member, (await MemberRowAsync(api, m1.Id))!.Role);
        Assert.Equal(GuildRoles.Leader, (await MemberRowAsync(api, leader.Id))!.Role);
        await m1.Hub.ExpectNoneAsync("guildUpdated");                                            // thành viên không bị tràn đẩy
        await m2.Hub.ExpectNoneAsync("guildUpdated");
        // Giới hạn theo BANG: bang khác không bị ảnh hưởng.
        await using var l2 = await Make();
        await using var t2 = await Make();
        await SeedGuildAsync(api, new SeedMember(l2.Id, GuildRoles.Leader), new SeedMember(t2.Id));
        await l2.AcceptAsync(l2.PostAsync($"/api/guild/members/{t2.Id}/promote"));
    }

    [Fact]
    public void Gioi_han_doi_vai_tro_mac_dinh_la_10_moi_10_phut_trong_appsettings()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "src", "TramCongHuong.Api", "appsettings.json")));
        Assert.Equal(10, doc.RootElement.At("RateLimit", "GuildRoleChangesPer10MinutesPerGuild").GetInt32());
    }

    // ── Dọn cơ hội khi session/sync ──

    [Fact]
    public async Task Session_sync_don_dong_cu_cua_chinh_minh_va_khong_xoa_dong_con_can()
    {
        await using var p = await NewUnlockedAsync(api);
        await using var other = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(p.Id, GuildRoles.Leader), new SeedMember(other.Id));
        var today = GuildClock.GameDate(DateTime.UtcNow);
        var week = GameCalendar.GameWeek(DateTime.UtcNow);
        var boss = await AliveBossAsync(api, gid);
        var deadBossId = Guid.NewGuid();
        Guid keepClaim = Guid.NewGuid(), goneClaim = Guid.NewGuid(), recentExpired = Guid.NewGuid(), otherClaim = Guid.NewGuid();
        await api.WithDbAsync(async db =>
        {
            var now = DateTime.UtcNow;
            // Bộ đếm ngày: quá cũ (xoá), vừa đủ (giữ), hôm nay (giữ); của người khác (giữ dù cũ).
            db.GuildMemberDays.AddRange(
                new GuildMemberDayEntity { UserId = p.Id, GameDay = today.AddDays(-30), UpdatedAt = now },
                new GuildMemberDayEntity { UserId = p.Id, GameDay = today.AddDays(-15), UpdatedAt = now },
                new GuildMemberDayEntity { UserId = p.Id, GameDay = today.AddDays(-14), UpdatedAt = now },
                new GuildMemberDayEntity { UserId = p.Id, GameDay = today, UpdatedAt = now },
                new GuildMemberDayEntity { UserId = other.Id, GameDay = today.AddDays(-30), UpdatedAt = now });
            // Thưởng chờ nhận: chưa nhận còn hạn (giữ), hết hạn > 1 ngày (xoá), hết hạn < 1 ngày (giữ), của người khác quá hạn (giữ).
            GuildClaimableEntity Claim(Guid id, Guid user, DateTime expires) => new()
                { Id = id, UserId = user, SourceId = Guid.NewGuid(), Materials = 10, Data = "{}", CreatedAt = expires.AddDays(-7), ExpiresAt = expires };
            db.GuildClaimables.AddRange(Claim(keepClaim, p.Id, now.AddDays(3)), Claim(goneClaim, p.Id, now.AddDays(-3)),
                Claim(recentExpired, p.Id, now.AddHours(-3)), Claim(otherClaim, other.Id, now.AddDays(-30)));
            // Lượt mua cửa hàng: tuần trước (xoá), tuần này (giữ).
            db.GuildShopPurchases.AddRange(
                new GuildShopPurchaseEntity { UserId = p.Id, GameWeek = "2020-W01", OfferId = "shop_dv_s", Count = 3, UpdatedAt = now },
                new GuildShopPurchaseEntity { UserId = p.Id, GameWeek = week, OfferId = "shop_dv_s", Count = 1, UpdatedAt = now });
            // Lượt đánh cũ: của boss đã gục (xoá), của boss ĐANG SỐNG (giữ dù cũ), mới (giữ).
            db.GuildBosses.Add(new GuildBossEntity { Id = deadBossId, GuildId = gid, Cycle = 0 + 99, Tier = 1, BossDefId = "gb_ham_sat", HpMax = 10, HpLeft = 0,
                Status = GuildBossStatus.Defeated, SpawnedAt = now.AddDays(-40), DefeatedAt = now.AddDays(-39) });
            GuildRaidEntity Raid(Guid bossId, DateOnly day, short index) => new()
            {
                Id = Guid.NewGuid(), GuildId = gid, BossId = bossId, UserId = other.Id, RequestId = Guid.NewGuid(), GameDay = day, RaidIndex = index, Seed = 1,
                Team = "{}", Outcome = "defeat", Reason = "alliesDefeated", Rounds = 1, CreatedAt = now,
            };
            db.GuildRaids.AddRange(Raid(deadBossId, today.AddDays(-30), 1), Raid(boss.Id, today.AddDays(-30), 2), Raid(boss.Id, today, 3));
            await db.SaveChangesAsync();
        });

        await p.SyncProfileAsync();                                                                // session/sync

        var days = await api.WithDbAsync(db => db.GuildMemberDays.Where(d => d.UserId == p.Id).Select(d => d.GameDay).ToListAsync());
        Assert.Equal(new[] { today.AddDays(-14), today }.Order(), days.Order());
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildMemberDays.CountAsync(d => d.UserId == other.Id)));   // chỉ dọn của CHÍNH người gọi
        var claims = (await ClaimablesOfAsync(api, p.Id)).Select(c => c.Id).ToHashSet();
        Assert.Contains(keepClaim, claims);                                                          // chưa nhận, còn hạn: tuyệt đối giữ
        Assert.Contains(recentExpired, claims);                                                      // hết hạn chưa quá 1 ngày: giữ
        Assert.DoesNotContain(goneClaim, claims);
        Assert.Single(await ClaimablesOfAsync(api, other.Id));
        var weeks = await api.WithDbAsync(db => db.GuildShopPurchases.Where(x => x.UserId == p.Id).Select(x => x.GameWeek).ToListAsync());
        Assert.Equal([week], weeks);
        var raids = await api.WithDbAsync(db => db.GuildRaids.Where(r => r.GuildId == gid).Select(r => new { r.BossId, r.GameDay }).ToListAsync());
        Assert.DoesNotContain(raids, r => r.BossId == deadBossId);                                   // boss đã gục + quá 14 ngày: dọn
        Assert.Equal(2, raids.Count(r => r.BossId == boss.Id));                                      // boss đang sống: giữ (cần cho thưởng hạ boss)
    }

    [Fact]
    public async Task Don_luot_danh_cu_cua_bang_toi_da_mot_lan_moi_10_phut_moi_bang()
    {
        await using var p = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, p);
        var deadBossId = Guid.NewGuid();
        var today = GuildClock.GameDate(DateTime.UtcNow);
        async Task AddStaleRaidAsync() => await api.WithDbAsync(async db =>
        {
            if (!await db.GuildBosses.AnyAsync(b => b.Id == deadBossId))
                db.GuildBosses.Add(new GuildBossEntity { Id = deadBossId, GuildId = gid, Cycle = 98, Tier = 1, BossDefId = "gb_ham_sat", HpMax = 10, HpLeft = 0,
                    Status = GuildBossStatus.Defeated, SpawnedAt = DateTime.UtcNow.AddDays(-40) });
            db.GuildRaids.Add(new GuildRaidEntity
            {
                Id = Guid.NewGuid(), GuildId = gid, BossId = deadBossId, UserId = p.Id, RequestId = Guid.NewGuid(), GameDay = today.AddDays(-30),
                RaidIndex = (short)(1 + await db.GuildRaids.CountAsync(r => r.BossId == deadBossId)), Seed = 1, Team = "{}", Outcome = "defeat", Reason = "alliesDefeated",
                Rounds = 1, CreatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        });
        await AddStaleRaidAsync();
        await p.SyncProfileAsync();
        Assert.Equal(0, await api.WithDbAsync(db => db.GuildRaids.CountAsync(r => r.GuildId == gid)));   // lần đầu: dọn
        await AddStaleRaidAsync();
        await p.SyncProfileAsync();
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildRaids.CountAsync(r => r.GuildId == gid)));   // trong 10 phút: bang này không dọn lần nữa
    }

    [Fact]
    public async Task Moi_cau_don_deu_bi_chan_theo_lo_200_dong()
    {
        await using var p = await Player.CreateAsync(api);
        await api.WithDbAsync(async db =>
        {
            var today = GuildClock.GameDate(DateTime.UtcNow);
            for (var i = 0; i < 260; i++) db.GuildMemberDays.Add(new GuildMemberDayEntity { UserId = p.Id, GameDay = today.AddDays(-20 - i), UpdatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });
        await p.SyncProfileAsync();
        Assert.Equal(60, await api.WithDbAsync(db => db.GuildMemberDays.CountAsync(d => d.UserId == p.Id)));   // một lần sync xoá tối đa 200
        await p.SyncProfileAsync();
        Assert.Equal(0, await api.WithDbAsync(db => db.GuildMemberDays.CountAsync(d => d.UserId == p.Id)));
    }
}

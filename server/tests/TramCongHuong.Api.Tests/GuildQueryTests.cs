using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Thư mục + chi tiết công khai + nhật ký (docs/DAC-TA-BANG-HOI.md 4.8, 7.2 `GuildQueryTests`) và giới hạn tần suất (4.7).</summary>
[Collection(ApiCollection.Name)]
public sealed class GuildQueryTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;

    private static string Prefix() => "Zq" + Guid.NewGuid().ToString("N")[..6].Replace('0', 'a').Replace('1', 'b').Replace('2', 'c').Replace('3', 'd')
        .Replace('4', 'e').Replace('5', 'f').Replace('6', 'g').Replace('7', 'h').Replace('8', 'i').Replace('9', 'j');

    /// <summary>Chèn trực tiếp bang không thành viên (đủ cho thư mục).</summary>
    private Task<Guid> SeedBareAsync(string name, long xp, int members, bool open, DateTime createdAt) => api.WithDbAsync(async db =>
    {
        var n = GuildText.NormalizeName(name);
        var id = Guid.CreateVersion7();
        db.Guilds.Add(new GuildEntity
        {
            Id = id, Name = n.Display, NameKey = n.Key, EmblemId = "neo", Motto = "", Notice = "", Open = open, Xp = xp, MemberCount = members,
            Revision = 1, CreatedAt = createdAt, UpdatedAt = createdAt,
        });
        await db.SaveChangesAsync();
        return id;
    });

    private static IEnumerable<string> Names(ApiResult r) => r.Body.GetProperty("items").Items().Select(i => i.GetProperty("name").GetString()!);

    [Fact]
    public async Task Tim_co_dau_khong_dau_hoa_thuong_va_ket_qua_co_ten_thuyen_truong_cap_suc_chua()
    {
        await using var leader = await NewUnlockedAsync(api);
        var tag = Prefix();                       // 8 ký tự a-z
        var name = "Hải " + tag;                  // ≤ 16
        await CreateAsync(leader, name);
        await using var viewer = await Player.CreateAsync(api);

        foreach (var q in new[] { tag, tag.ToUpperInvariant(), "hai " + tag, "HẢI" + tag, "  hải   " + tag + "  ", tag[2..6] })
        {
            var res = await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + Uri.EscapeDataString(q));
            Assert.Equal(HttpStatusCode.OK, res.Status);
            Assert.Equal([name], Names(res));
        }
        var found = (await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + tag)).Body.GetProperty("items")[0];
        Assert.Equal(leader.User.Username, found.GetProperty("leaderName").GetString());
        Assert.Equal(1, found.GetProperty("level").GetInt32());
        Assert.Equal(1, found.GetProperty("memberCount").GetInt32());
        Assert.Equal(15, found.GetProperty("capacity").GetInt32());
        Assert.True(found.GetProperty("open").GetBoolean());
        Assert.Equal("hai_au", found.GetProperty("emblemId").GetString());
        Assert.Equal("Cùng ra khơi", found.GetProperty("motto").GetString());
        // Ký tự đại diện của LIKE trong q không khớp "mọi thứ".
        Assert.Empty(Names(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + Uri.EscapeDataString(tag + "%"))).Except([name]));
        Assert.Empty(Names(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + Uri.EscapeDataString("_" + tag))).Except([name]));
        Assert.Empty(Names(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + tag + "zzzz")));
    }

    [Fact]
    public async Task OnlyOpen_loc_bang_dong_cua_va_thu_tu_mo_truoc_xp_giam_dan_dong_nguoi_truoc_cu_truoc()
    {
        var tag = Prefix();
        var t0 = DateTime.UtcNow.AddDays(-1);
        await SeedBareAsync($"{tag} Dong", 99_999, 30, open: false, t0);
        await SeedBareAsync($"{tag} Mo1", 100, 5, open: true, t0.AddMinutes(1));
        await SeedBareAsync($"{tag} Mo2", 500, 2, open: true, t0.AddMinutes(2));
        await SeedBareAsync($"{tag} Mo3", 100, 9, open: true, t0.AddMinutes(3));
        await SeedBareAsync($"{tag} Mo4", 100, 9, open: true, t0.AddMinutes(0));   // cùng xp + số người với Mo3 nhưng lập sớm hơn
        await using var viewer = await Player.CreateAsync(api);

        var all = await viewer.SendAsync(HttpMethod.Get, $"/api/guilds?q={tag}");
        Assert.Equal([$"{tag} Mo2", $"{tag} Mo4", $"{tag} Mo3", $"{tag} Mo1", $"{tag} Dong"], Names(all));
        var open = await viewer.SendAsync(HttpMethod.Get, $"/api/guilds?q={tag}&onlyOpen=true");
        Assert.Equal([$"{tag} Mo2", $"{tag} Mo4", $"{tag} Mo3", $"{tag} Mo1"], Names(open));
        Assert.Equal(6, all.Body.GetProperty("items")[4].GetProperty("level").GetInt32());   // xp 99.999 → cấp 6
        Assert.Equal(30, all.Body.GetProperty("items")[4].GetProperty("capacity").GetInt32());
        Assert.Equal("", all.Body.GetProperty("items")[0].GetProperty("leaderName").GetString());   // bang không thành viên: tên rỗng, không lỗi
    }

    [Fact]
    public async Task Phan_trang_20_va_hasMore()
    {
        var tag = Prefix();
        for (var i = 0; i < 25; i++) await SeedBareAsync($"{tag} {i:00}", 1000 - i, 3, open: true, DateTime.UtcNow.AddDays(-2));
        await using var viewer = await Player.CreateAsync(api);

        var p1 = await viewer.SendAsync(HttpMethod.Get, $"/api/guilds?q={tag}&page=1");
        Assert.Equal(20, p1.Body.GetProperty("items").GetArrayLength());
        Assert.True(p1.Body.GetProperty("hasMore").GetBoolean());
        Assert.Equal(1, p1.Body.GetProperty("page").GetInt32());
        Assert.Equal(20, p1.Body.GetProperty("pageSize").GetInt32());
        var p2 = await viewer.SendAsync(HttpMethod.Get, $"/api/guilds?q={tag}&page=2");
        Assert.Equal(5, p2.Body.GetProperty("items").GetArrayLength());
        Assert.False(p2.Body.GetProperty("hasMore").GetBoolean());
        Assert.Equal(25, Names(p1).Concat(Names(p2)).Distinct().Count());   // không trùng/sót giữa các trang
        Assert.Empty((await viewer.SendAsync(HttpMethod.Get, $"/api/guilds?q={tag}&page=3")).Body.GetProperty("items").EnumerateArray());
    }

    [Fact]
    public async Task Tham_so_sai_400_validation()
    {
        await using var viewer = await Player.CreateAsync(api);
        Assert.Equal("q", Detail(ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + new string('a', 17)), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal(HttpStatusCode.OK, (await viewer.SendAsync(HttpMethod.Get, "/api/guilds?q=" + new string('a', 16))).Status);
        Assert.Equal("page", Detail(ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?page=0"), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("page", Detail(ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?page=51"), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal(HttpStatusCode.OK, (await viewer.SendAsync(HttpMethod.Get, "/api/guilds?page=50")).Status);
        ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?page=abc"), HttpStatusCode.BadRequest, "validation");
        ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds?onlyOpen=maybe"), HttpStatusCode.BadRequest, "validation");
    }

    [Fact]
    public async Task Chi_tiet_cong_khai_va_404()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var officer = await Player.CreateAsync(api);
        await using var member = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader, officer, member);
        await using var viewer = await Player.CreateAsync(api);

        var res = await viewer.SendAsync(HttpMethod.Get, $"/api/guilds/{gid}");
        Assert.Equal(HttpStatusCode.OK, res.Status);
        Assert.Equal(gid.ToString(), res.Body.GetProperty("id").GetString());
        Assert.Equal(leader.User.Username, res.Body.GetProperty("leaderName").GetString());
        Assert.Equal([officer.User.Username], res.Body.GetProperty("officerNames").Items().Select(x => x.GetString()!));
        Assert.Equal(1, res.Body.GetProperty("bossTier").GetInt32());
        Assert.Equal(3, res.Body.GetProperty("memberCount").GetInt32());
        Assert.Equal(15, res.Body.GetProperty("capacity").GetInt32());
        Assert.True(GameCalendar.TryParseUtc(res.Body.GetProperty("createdAt").GetString(), out _));
        // Không lộ danh sách thành viên.
        Assert.False(res.Body.TryGetProperty("members", out _));
        ExpectError(await viewer.SendAsync(HttpMethod.Get, $"/api/guilds/{Guid.NewGuid()}"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await viewer.SendAsync(HttpMethod.Get, "/api/guilds/khong-phai-uuid"), HttpStatusCode.NotFound, "notFound");
    }

    [Fact]
    public async Task Nhat_ky_phan_trang_theo_beforeId_va_409_khi_khong_o_bang()
    {
        await using var leader = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader);
        await api.WithDbAsync(async db =>
        {
            for (var i = 0; i < 65; i++)
                db.GuildLog.Add(new GuildLogEntity { GuildId = gid, Kind = "joined", ActorName = "u" + i, CreatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });

        var page1 = await leader.SendAsync(HttpMethod.Get, "/api/guild/log");
        Assert.Equal(30, page1.Body.GetProperty("entries").GetArrayLength());
        Assert.True(page1.Body.GetProperty("hasMore").GetBoolean());
        var lastId = page1.Body.GetProperty("entries").Items().Last().GetProperty("id").GetInt64();
        var page2 = await leader.SendAsync(HttpMethod.Get, $"/api/guild/log?beforeId={lastId}");
        Assert.Equal(30, page2.Body.GetProperty("entries").GetArrayLength());
        Assert.True(page2.Body.GetProperty("entries").Items().All(e => e.GetProperty("id").GetInt64() < lastId));
        var lastId2 = page2.Body.GetProperty("entries").Items().Last().GetProperty("id").GetInt64();
        var page3 = await leader.SendAsync(HttpMethod.Get, $"/api/guild/log?beforeId={lastId2}");
        Assert.Equal(5, page3.Body.GetProperty("entries").GetArrayLength());
        Assert.False(page3.Body.GetProperty("hasMore").GetBoolean());
        var entry = page3.Body.GetProperty("entries")[0];
        Assert.Equal("joined", entry.GetProperty("kind").GetString());
        Assert.True(entry.TryGetProperty("params", out var pr) && pr.ValueKind == JsonValueKind.Object);

        Assert.Equal("beforeId", Detail(ExpectError(await leader.SendAsync(HttpMethod.Get, "/api/guild/log?beforeId=0"), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await leader.SendAsync(HttpMethod.Get, "/api/guild/log?beforeId=abc"), HttpStatusCode.BadRequest, "validation");

        await using var outsider = await Player.CreateAsync(api);
        ExpectError(await outsider.SendAsync(HttpMethod.Get, "/api/guild/log?beforeId=999999"), HttpStatusCode.Conflict, "guildNotMember");
    }

    [Fact]
    public async Task Khong_co_token_401_unauthorized()
    {
        using var anon = api.CreateClient();
        foreach (var path in new[] { "/api/guilds", $"/api/guilds/{Guid.NewGuid()}", "/api/guild/log" })
        {
            var res = await anon.GetAsync(path);
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
            using var doc = await res.ReadJsonAsync();
            Assert.Equal("unauthorized", doc.Code());
        }
        foreach (var path in new[] { "/api/guild/sync", "/api/guild/leave", "/api/guild/donate" })
        {
            var res = await anon.PostAsync(path, null);
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        }
    }

    // ═══ Giới hạn tần suất (factory riêng với hạn mức thấp) ═══════════════════════════════

    private async Task<(ApiFactory Factory, Player Player)> LowLimitPlayerAsync(string key, string value)
    {
        var factory = api.CreateFactory(b => b.UseSetting(key, value));
        var username = ApiFixture.NewUsername();
        using var anon = factory.CreateClient();
        var res = await anon.PostAsJsonAsyncCompat("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        var token = doc.RootElement.GetProperty("token").GetString()!;
        var id = Guid.Parse(doc.RootElement.GetProperty("user").GetProperty("id").GetString()!);
        var user = new TestUser(id, username, ApiFixture.DefaultPassword, token, ApiFixture.CreateClient(factory, token));
        return (factory, new Player { Api = api, User = user, Hub = await HubClient.ConnectAsync(factory.Server, token) });
    }

    [Fact]
    public async Task Tim_kiem_vuot_han_muc_429_rateLimited_ca_Q1_va_Q2_chung_mot_xo()
    {
        var (factory, p) = await LowLimitPlayerAsync("RateLimit:GuildSearchPerMinutePerUser", "3");
        await using var _f = factory;
        await using var _p = p;
        Assert.Equal(HttpStatusCode.OK, (await p.SendAsync(HttpMethod.Get, "/api/guilds")).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await p.SendAsync(HttpMethod.Get, $"/api/guilds/{Guid.NewGuid()}")).Status);   // Q2 cũng tính
        Assert.Equal(HttpStatusCode.OK, (await p.SendAsync(HttpMethod.Get, "/api/guilds?q=a")).Status);
        ExpectError(await p.SendAsync(HttpMethod.Get, "/api/guilds"), HttpStatusCode.TooManyRequests, "rateLimited");
        // Theo USER: người khác không bị ảnh hưởng; các truy vấn không tính (nhật ký) cũng không.
        using var other = await RegisterOnAsync(factory);
        Assert.Equal(HttpStatusCode.OK, (await other.Http.GetAsync("/api/guilds")).StatusCode);
    }

    private static async Task<TestUser> RegisterOnAsync(ApiFactory factory)
    {
        var username = ApiFixture.NewUsername();
        using var anon = factory.CreateClient();
        var res = await anon.PostAsJsonAsyncCompat("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        var token = doc.RootElement.GetProperty("token").GetString()!;
        return new TestUser(Guid.Parse(doc.RootElement.GetProperty("user").GetProperty("id").GetString()!), username, ApiFixture.DefaultPassword, token,
            ApiFixture.CreateClient(factory, token));
    }

    [Fact]
    public async Task Lap_bang_vuot_han_muc_429_ke_ca_lan_bi_tu_choi_va_PATCH_20_phut_theo_cau_hinh()
    {
        var (factory, p) = await LowLimitPlayerAsync("RateLimit:GuildCreatePerHourPerUser", "2");
        await using var _f = factory;
        await using var _p = p;
        // Mỗi lần gọi (kể cả bị từ chối vì chưa mở khoá) đều tính vào hạn mức, tính TRƯỚC khi xử lý.
        ExpectError(await p.PostAsync("/api/guilds", new { name = "Ab", emblemId = "neo", motto = "" }), HttpStatusCode.Forbidden, "locked");
        ExpectError(await p.PostAsync("/api/guilds", new { name = "Ab", emblemId = "neo", motto = "" }), HttpStatusCode.Forbidden, "locked");
        ExpectError(await p.PostAsync("/api/guilds", new { name = "Ab", emblemId = "neo", motto = "" }), HttpStatusCode.TooManyRequests, "rateLimited");
        // Hạn mức khác không bị chặn.
        Assert.Equal(HttpStatusCode.OK, (await p.SendAsync(HttpMethod.Get, "/api/guilds")).Status);

        var (factory2, w) = await LowLimitPlayerAsync("RateLimit:GuildWritePerMinutePerUser", "2");
        await using var _f2 = factory2;
        await using var _w = w;
        ExpectError(await w.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.Conflict, "guildNotMember");
        ExpectError(await w.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.Conflict, "guildNotMember");
        ExpectError(await w.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.TooManyRequests, "rateLimited");
    }

    [Fact]
    public async Task Moi_lenh_bang_dung_chung_mot_xo_GuildAction_vuot_429_o_ca_vai_tro_gop_nhiem_vu_boss_cua_hang_thuong()
    {
        var (factory, leader) = await LowLimitPlayerAsync("RateLimit:GuildActionPerMinutePerUser", "6");
        await using var _f = factory;
        await using var _l = leader;
        await using var member = await Player.CreateAsync(api);
        await SeedGuildAsync(api, leader, member);   // leader + (officer)… member đứng thứ hai là Phó bang: dùng người thứ ba làm mục tiêu thường
        await using var target = await Player.CreateAsync(api);
        await api.WithDbAsync(async db =>
        {
            db.GuildMembers.Add(new GuildMemberEntity { UserId = target.Id, GuildId = (await db.GuildMembers.FirstAsync(m => m.UserId == leader.Id)).GuildId,
                Role = GuildRoles.Member, JoinedAt = DateTime.UtcNow, LastActiveAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });
        // 6 lệnh KHÁC LOẠI cùng tính vào một xô (kể cả lệnh bị từ chối).
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{target.Id}/promote"));
        await leader.AcceptAsync(leader.PostAsync($"/api/guild/members/{target.Id}/demote"));
        ExpectError(await leader.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.BadRequest, "notEnoughMaterials");
        ExpectError(await leader.PostAsync("/api/guild/quests/q_raid/claim"), HttpStatusCode.Conflict, "guildQuestIncomplete");
        ExpectError(await leader.PostAsync("/api/guild/shop/shop_dv_m/buy"), HttpStatusCode.Forbidden, "guildShopLocked");
        ExpectError(await leader.PostAsync($"/api/guild/claimables/{Guid.NewGuid()}/claim"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await leader.PostAsync($"/api/guild/members/{target.Id}/promote"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync($"/api/guild/members/{target.Id}/kick"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync("/api/guild/boss/raid", new { requestId = Guid.NewGuid() }), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync("/api/guild/leave"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync("/api/guild/disband", new { confirm = true }), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync($"/api/guilds/{Guid.NewGuid()}/join"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await leader.PostAsync($"/api/guild/members/{target.Id}/transfer"), HttpStatusCode.TooManyRequests, "rateLimited");
        // Bị chặn trước khi chạm DB: không có dòng nhật ký / đẩy nào thêm.
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildLog.CountAsync(l => l.Kind == "demoted" && l.ActorId == leader.Id)));
        // Xô riêng: PATCH, tra cứu, sync không bị ảnh hưởng; người khác không bị ảnh hưởng.
        Assert.Equal(HttpStatusCode.OK, (await leader.SendAsync(HttpMethod.Get, "/api/guilds")).Status);
        await leader.AcceptAsync(leader.PostAsync("/api/guild/sync"));
        Assert.Equal(HttpStatusCode.Accepted, (await leader.PatchAsync("/api/guild/settings", new { open = false })).Status);
    }

    [Fact]
    public async Task Sync_va_log_dung_xo_doc_nhe_rieng_GuildRead_vuot_429()
    {
        var (factory, p) = await LowLimitPlayerAsync("RateLimit:GuildReadPerMinutePerUser", "3");
        await using var _f = factory;
        await using var _p = p;
        await SeedGuildAsync(api, p);
        await p.AcceptAsync(p.PostAsync("/api/guild/sync"));
        Assert.Equal(HttpStatusCode.OK, (await p.SendAsync(HttpMethod.Get, "/api/guild/log")).Status);
        await p.AcceptAsync(p.PostAsync("/api/guild/sync"));
        ExpectError(await p.PostAsync("/api/guild/sync"), HttpStatusCode.TooManyRequests, "rateLimited");
        ExpectError(await p.SendAsync(HttpMethod.Get, "/api/guild/log"), HttpStatusCode.TooManyRequests, "rateLimited");
        // Xô lệnh và xô tra cứu độc lập với xô đọc.
        Assert.Equal(HttpStatusCode.OK, (await p.SendAsync(HttpMethod.Get, "/api/guilds")).Status);
        Assert.NotEqual(HttpStatusCode.TooManyRequests, (await p.PostAsync("/api/guild/donate", new { tier = "small" })).Status);
    }

    [Fact]
    public void Gia_tri_mac_dinh_cua_cac_xo_trong_appsettings_la_30_va_60()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "src", "TramCongHuong.Api", "appsettings.json")));
        var rl = doc.RootElement.GetProperty("RateLimit");
        Assert.Equal((5, 30, 20, 30, 60), (rl.GetProperty("GuildCreatePerHourPerUser").GetInt32(), rl.GetProperty("GuildSearchPerMinutePerUser").GetInt32(),
            rl.GetProperty("GuildWritePerMinutePerUser").GetInt32(), rl.GetProperty("GuildActionPerMinutePerUser").GetInt32(), rl.GetProperty("GuildReadPerMinutePerUser").GetInt32()));
    }
}

internal static class HttpCompat
{
    public static Task<HttpResponseMessage> PostAsJsonAsyncCompat(this HttpClient c, string path, object body) =>
        System.Net.Http.Json.HttpClientJsonExtensions.PostAsJsonAsync(c, path, body);
}

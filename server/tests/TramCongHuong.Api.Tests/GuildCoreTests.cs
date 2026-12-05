using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Lõi Bang Hội (docs/DAC-TA-BANG-HOI.md 7.2 `GuildCoreTests`): lập, vào, rời, vai trò, bảng tin, nhật ký, giải tán.</summary>
[Collection(ApiCollection.Name)]
public sealed class GuildCoreTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;

    private async Task<(Player Leader, Guid GuildId)> LeaderWithGuildAsync(int materials = 5000)
    {
        var leader = await NewUnlockedAsync(api, materials);
        var view = await CreateAsync(leader);
        return (leader, GuildIdOf(view));
    }

    // ═══ Lập bang ═══════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Lap_bang_tru_500_day_profileUpdated_roi_guildUpdated_boss_bac_1_5_x_hpPerMember()
    {
        await using var p = await NewUnlockedAsync(api, 1200);
        await p.DrainAsync();
        var name = UniqueName();
        await p.AcceptAsync(p.PostAsync("/api/guilds", new { name = "  " + name.Replace(" ", "   ") + "  ", emblemId = "hai_au", motto = "Cùng ra khơi" }));

        var profile = await p.Hub.WaitForAsync("profileUpdated");
        var view = await p.Hub.WaitForAsync("guildUpdated");
        // Thứ tự đẩy: profileUpdated → guildUpdated.
        Assert.Equal(["profileUpdated", "guildUpdated"], p.Hub.ReceivedEvents().TakeLast(2));
        Assert.Equal(700, Materials(profile));

        var hall = Hall(view);
        Assert.Equal(name, hall.GetProperty("name").GetString());   // chuẩn hoá: cắt + gộp khoảng trắng
        Assert.Equal("hai_au", hall.GetProperty("emblemId").GetString());
        Assert.Equal("Cùng ra khơi", hall.GetProperty("motto").GetString());
        Assert.Equal("", hall.GetProperty("notice").GetString());
        Assert.True(hall.GetProperty("open").GetBoolean());
        Assert.Equal(1, hall.GetProperty("level").GetInt32());
        Assert.Equal(0, hall.GetProperty("xp").GetInt64());
        Assert.Equal(0, hall.GetProperty("levelXp").GetInt64());
        Assert.Equal(1000, hall.GetProperty("nextLevelXp").GetInt64());
        Assert.Equal(15, hall.GetProperty("capacity").GetInt32());
        Assert.Equal(1, hall.GetProperty("memberCount").GetInt32());
        Assert.Equal(1, hall.GetProperty("revision").GetInt64());
        Assert.Equal(hall.GetProperty("id").GetString(), Personal(view).GetProperty("guildId").GetString());

        var me = MemberOf(view, p.Id);
        Assert.Equal("leader", me.GetProperty("role").GetString());
        Assert.Equal(p.User.Username, me.GetProperty("username").GetString());

        var boss = hall.GetProperty("boss");
        Assert.Equal("gb_ham_sat", boss.GetProperty("bossId").GetString());
        Assert.Equal(1, boss.GetProperty("tier").GetInt32());
        Assert.Equal(1, boss.GetProperty("cycle").GetInt32());
        Assert.Equal(200_000, boss.GetProperty("hpMax").GetInt64());   // 5 × 40.000 (hpPerMember đã chỉnh theo test cân bằng)
        Assert.Equal(200_000, boss.GetProperty("hpLeft").GetInt64());
        Assert.Equal(0, boss.GetProperty("ranking").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, boss.GetProperty("myRank").ValueKind);
        Assert.Equal(JsonValueKind.Null, boss.GetProperty("lastDefeated").ValueKind);

        var log = hall.GetProperty("log").Items().ToList();
        Assert.Equal(["bossSpawned", "created"], log.Select(l => l.GetProperty("kind").GetString()));   // id giảm dần
        Assert.Equal("gb_ham_sat", log[0].At("params", "bossId").GetString());
        Assert.Equal(p.User.Username, log[1].GetProperty("actorName").GetString());
        Assert.False(hall.GetProperty("logHasMore").GetBoolean());

        var personal = Personal(view);
        Assert.Equal("leader", personal.GetProperty("role").GetString());
        Assert.True(personal.GetProperty("unlocked").GetBoolean());
        Assert.Equal(5, personal.GetProperty("quests").GetArrayLength());
        Assert.Equal(5, personal.GetProperty("shop").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, personal.GetProperty("lastRaid").ValueKind);
        Assert.Equal(0, personal.GetProperty("claimables").GetArrayLength());
        Assert.Equal(3, personal.At("today", "raidsMax").GetInt32());

        // Phí chi không ghi sổ thưởng (như nâng cấp).
        Assert.Empty(await GuildLedgerAsync(api, p.Id));
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildBosses.CountAsync(b => b.GuildId == Guid.Parse(hall.GetProperty("id").GetString()!))));
    }

    [Fact]
    public async Task Chua_mo_khoa_403_locked_detail_guild_va_view_unlocked_false()
    {
        await using var p = await Player.CreateAsync(api);
        await p.SyncProfileAsync();
        await EditProfileAsync(api, p.Id, x =>
        {
            foreach (var id in new[] { "z1s1", "z1s2", "z1s3" }) x.Stages[id] = new StageProgress { Clears = 1, BestRounds = 5 };
            x.Resources.Materials = 5000;
        });
        var owner = await NewUnlockedAsync(api);
        var gid = GuildIdOf(await CreateAsync(owner));

        var c = ExpectError(await p.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }), HttpStatusCode.Forbidden, "locked");
        Assert.Equal("guild", Detail(c));
        var j = ExpectError(await p.PostAsync($"/api/guilds/{gid}/join"), HttpStatusCode.Forbidden, "locked");
        Assert.Equal("guild", Detail(j));
        await p.Hub.ExpectNothingAsync();

        var view = await ViewAsync(p);
        Assert.False(Personal(view).GetProperty("unlocked").GetBoolean());
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        // Qua z1s4 → mở.
        await EditProfileAsync(api, p.Id, x => x.Stages["z1s4"] = new StageProgress { Clears = 1, BestRounds = 5 });
        Assert.True(Personal(await ViewAsync(p)).GetProperty("unlocked").GetBoolean());
    }

    [Fact]
    public async Task Lap_bang_loi_validation_ten_khau_hieu_huy_hieu_phi()
    {
        await using var p = await NewUnlockedAsync(api, 5000);
        string N() => UniqueName();

        ExpectError(await p.PostAsync("/api/guilds"), HttpStatusCode.BadRequest, "validation");
        Assert.Equal("name", Detail(ExpectError(await p.PostAsync("/api/guilds", new { emblemId = "neo", motto = "" }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("emblemId", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = N(), motto = "" }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("motto", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = N(), emblemId = "neo" }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("emblemId", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = N(), emblemId = "khong_co", motto = "" }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("length", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = "Ab", emblemId = "neo", motto = "" }), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = "Bão☠", emblemId = "neo", motto = "" }), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("reserved", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = "Đội GM", emblemId = "neo", motto = "" }), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("motto:length", Detail(ExpectError(await p.PostAsync("/api/guilds", new { name = N(), emblemId = "neo", motto = new string('x', 61) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        await p.Hub.ExpectNothingAsync();
        // Không có gì bị trừ / tạo ra.
        Assert.Null(await MemberRowAsync(api, p.Id));
        Assert.Equal(5000, Materials(await p.SyncProfileAsync()));
    }

    [Fact]
    public async Task Lap_bang_thieu_dong_vang_400_va_du_dung_500_thi_duoc()
    {
        await using var poor = await NewUnlockedAsync(api, 499);
        ExpectError(await poor.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }), HttpStatusCode.BadRequest, "notEnoughMaterials");
        await poor.Hub.ExpectNothingAsync();
        Assert.Null(await MemberRowAsync(api, poor.Id));

        await using var exact = await NewUnlockedAsync(api, 500);
        await exact.AcceptAsync(exact.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }));
        Assert.Equal(0, Materials(await exact.Hub.WaitForAsync("profileUpdated", p => Materials(p) == 0)));
    }

    [Fact]
    public async Task Ten_trung_khoa_409_du_khac_dau_hoa_thuong_khoang_trang_va_giai_phong_khi_giai_tan()
    {
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var unique = UniqueName();                              // "Hải Âu " + 6 chữ thường
        var folded = "HAI AU" + unique[6..].ToUpperInvariant();   // khác dấu, khác hoa/thường — cùng khoá
        await CreateAsync(a, unique);

        ExpectError(await b.PostAsync("/api/guilds", new { name = folded, emblemId = "neo", motto = "" }), HttpStatusCode.Conflict, "guildNameTaken");
        ExpectError(await b.PostAsync("/api/guilds", new { name = unique, emblemId = "neo", motto = "" }), HttpStatusCode.Conflict, "guildNameTaken");
        Assert.Null(await MemberRowAsync(api, b.Id));
        Assert.Equal(5000, Materials(await b.SyncProfileAsync()));   // không bị trừ phí

        // Giải tán giải phóng tên ngay (hạn chờ 0): chính A lập lại được.
        await OkAsync(a, HttpMethod.Post, "/api/guild/disband", new { confirm = true });
        await b.DrainAsync();
        await b.AcceptAsync(b.PostAsync("/api/guilds", new { name = folded, emblemId = "neo", motto = "" }));
    }

    [Fact]
    public async Task Lap_khi_da_o_bang_409_guildAlreadyMember_gui_lai_an_toan()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        ExpectError(await leader.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }), HttpStatusCode.Conflict, "guildAlreadyMember");
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildMembers.CountAsync(m => m.UserId == leader.Id)));
        Assert.Equal(gid, (await MemberRowAsync(api, leader.Id))!.GuildId);
        ExpectError(await leader.PostAsync($"/api/guilds/{gid}/join"), HttpStatusCode.Conflict, "guildAlreadyMember");
        // Bang thứ hai không bị tạo ra; phí không bị trừ lần nữa.
        Assert.Equal(4500, Materials(await leader.SyncProfileAsync()));
    }

    // ═══ Vào bang ═══════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Vao_bang_mo_thanh_vien_cap_nhat_dem_nhat_ky_va_nguoi_cu_nhan_view()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        await using var m = await NewUnlockedAsync(api);
        await leader.DrainAsync();

        var view = await JoinAsync(m, gid);
        Assert.Equal("member", Personal(view).GetProperty("role").GetString());
        Assert.Equal(2, Hall(view).GetProperty("memberCount").GetInt32());
        Assert.Equal(2, Hall(view).GetProperty("revision").GetInt64());
        Assert.Equal("joined", Hall(view).At("log", 0, "kind").GetString());
        Assert.Equal(m.User.Username, Hall(view).At("log", 0, "actorName").GetString());
        Assert.Equal(2, Hall(view).GetProperty("members").GetArrayLength());

        var pushed = await leader.Hub.WaitForAsync("guildUpdated");   // thành viên cũ nhận view mới
        Assert.Equal(2, Hall(pushed).GetProperty("memberCount").GetInt32());
        var row = await GuildRowAsync(api, gid);
        Assert.Equal(2, row!.MemberCount);
        Assert.Equal(2, (await MembersAsync(api, gid)).Count);
    }

    [Fact]
    public async Task Vao_bang_dong_cua_409_guildClosed_nhung_bang_dong_van_xem_duoc_o_thu_muc()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        await OkAsync(leader, HttpMethod.Patch, "/api/guild/settings", new { open = false });
        await using var m = await NewUnlockedAsync(api);
        ExpectError(await m.PostAsync($"/api/guilds/{gid}/join"), HttpStatusCode.Conflict, "guildClosed");
        Assert.Null(await MemberRowAsync(api, m.Id));
        await m.Hub.ExpectNothingAsync();
        Assert.Equal(1, (await GuildRowAsync(api, gid))!.MemberCount);
    }

    [Fact]
    public async Task Vao_bang_day_409_guildFull_theo_suc_chua_cua_cap_va_cap_2_nhan_them()
    {
        await using var leader = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader)], fakeMembers: 14);   // 15/15
        await using var m = await NewUnlockedAsync(api);
        ExpectError(await m.PostAsync($"/api/guilds/{gid}/join"), HttpStatusCode.Conflict, "guildFull");
        Assert.Equal(15, (await GuildRowAsync(api, gid))!.MemberCount);

        // Cấp 2 (xp ≥ 1000) → sức chứa 18: vào được.
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 1000L)));
        var view = await JoinAsync(m, gid);
        Assert.Equal(16, Hall(view).GetProperty("memberCount").GetInt32());
        Assert.Equal(18, Hall(view).GetProperty("capacity").GetInt32());
        Assert.Equal(2, Hall(view).GetProperty("level").GetInt32());
    }

    [Fact]
    public async Task Vao_bang_khong_co_404_va_id_khong_phai_uuid_404()
    {
        await using var m = await NewUnlockedAsync(api);
        ExpectError(await m.PostAsync($"/api/guilds/{Guid.NewGuid()}/join"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await m.PostAsync("/api/guilds/khong-phai-uuid/join"), HttpStatusCode.NotFound, "notFound");
        await m.Hub.ExpectNothingAsync();
    }

    // ═══ Rời bang + hạn chờ ═════════════════════════════════════════════════════════════

    [Fact]
    public async Task Roi_bang_han_cho_24_gio_detail_dung_moc_va_view_hall_null()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        await using var m = await NewUnlockedAsync(api);
        await JoinAsync(m, gid);
        await leader.DrainAsync();
        var before = DateTime.UtcNow;

        var view = await OkAsync(m, HttpMethod.Post, "/api/guild/leave");
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        Assert.Equal(JsonValueKind.Null, Personal(view).GetProperty("guildId").ValueKind);
        Assert.Equal(JsonValueKind.Null, Personal(view).GetProperty("role").ValueKind);
        var until = Personal(view).GetProperty("joinCooldownUntil").GetString()!;
        Assert.True(GameCalendar.TryParseUtc(until, out var untilUtc));
        Assert.InRange(untilUtc, before.AddHours(24).AddSeconds(-5), DateTime.UtcNow.AddHours(24).AddSeconds(5));

        // Vào lại / lập mới đều bị chặn với đúng mốc.
        Assert.Equal(until, Detail(ExpectError(await m.PostAsync($"/api/guilds/{gid}/join"), HttpStatusCode.Conflict, "guildJoinCooldown")));
        Assert.Equal(until, Detail(ExpectError(await m.PostAsync("/api/guilds", new { name = UniqueName(), emblemId = "neo", motto = "" }), HttpStatusCode.Conflict, "guildJoinCooldown")));

        // Người ở lại: số thành viên, nhật ký `left`, và thành viên cũ nhận view.
        var pushed = await leader.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(1, Hall(pushed).GetProperty("memberCount").GetInt32());
        Assert.Equal("left", Hall(pushed).At("log", 0, "kind").GetString());
        Assert.Equal(1, (await GuildRowAsync(api, gid))!.MemberCount);
        Assert.Null(await MemberRowAsync(api, m.Id));
        // Người rời giữ số dư CH (không có CH ở đây nên chỉ kiểm hàng người chơi tồn tại).
        Assert.NotNull(await PlayerRowAsync(api, m.Id));
    }

    [Fact]
    public async Task Roi_khi_khong_o_bang_409_guildNotMember_gui_lai_an_toan()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        await using var m = await NewUnlockedAsync(api);
        await JoinAsync(m, gid);
        await OkAsync(m, HttpMethod.Post, "/api/guild/leave");
        ExpectError(await m.PostAsync("/api/guild/leave"), HttpStatusCode.Conflict, "guildNotMember");
        Assert.Equal(1, (await GuildRowAsync(api, gid))!.MemberCount);   // gửi lại không trừ lần nữa
    }

    [Fact]
    public async Task Thuyen_truong_roi_409_transfer_khi_con_nguoi_va_disband_khi_mot_minh()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        Assert.Equal("disband", Detail(ExpectError(await leader.PostAsync("/api/guild/leave"), HttpStatusCode.Conflict, "guildLeaderMustTransfer")));
        await using var m = await NewUnlockedAsync(api);
        await JoinAsync(m, gid);
        Assert.Equal("transfer", Detail(ExpectError(await leader.PostAsync("/api/guild/leave"), HttpStatusCode.Conflict, "guildLeaderMustTransfer")));
        Assert.Equal(gid, (await MemberRowAsync(api, leader.Id))!.GuildId);
    }

    // ═══ Giải tán ═══════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Giai_tan_can_confirm_mot_minh_va_xoa_cascade()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        ExpectError(await leader.PostAsync("/api/guild/disband"), HttpStatusCode.BadRequest, "confirmRequired");
        ExpectError(await leader.PostAsync("/api/guild/disband", new { confirm = false }), HttpStatusCode.BadRequest, "confirmRequired");
        ExpectError(await leader.PostAsync("/api/guild/disband", new { }), HttpStatusCode.BadRequest, "confirmRequired");
        Assert.NotNull(await GuildRowAsync(api, gid));

        await using var m = await NewUnlockedAsync(api);
        await JoinAsync(m, gid);
        Assert.Equal("members", Detail(ExpectError(await leader.PostAsync("/api/guild/disband", new { confirm = true }), HttpStatusCode.Conflict, "guildLeaderMustTransfer")));
        await OkAsync(m, HttpMethod.Post, "/api/guild/leave");

        var view = await OkAsync(leader, HttpMethod.Post, "/api/guild/disband", new { confirm = true });
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        Assert.Equal(JsonValueKind.Null, Personal(view).GetProperty("joinCooldownUntil").ValueKind);   // giải tán: hạn chờ 0
        Assert.Null(await GuildRowAsync(api, gid));
        Assert.Empty(await MembersAsync(api, gid));
        Assert.Empty(await LogAsync(api, gid));
        Assert.Equal(0, await api.WithDbAsync(db => db.GuildBosses.CountAsync(b => b.GuildId == gid)));
        ExpectError(await leader.PostAsync("/api/guild/disband", new { confirm = true }), HttpStatusCode.Conflict, "guildNotMember");
    }

    [Fact]
    public async Task Giai_tan_pho_bang_403_va_thanh_vien_403()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var officer = await Player.CreateAsync(api);
        await using var member = await Player.CreateAsync(api);
        await SeedGuildAsync(api, leader, officer, member);
        Assert.Equal("disband", Detail(ExpectError(await officer.PostAsync("/api/guild/disband", new { confirm = true }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("disband", Detail(ExpectError(await member.PostAsync("/api/guild/disband", new { confirm = true }), HttpStatusCode.Forbidden, "guildForbidden")));
    }

    // ═══ Phân quyền qua HTTP (C6–C10) ═══════════════════════════════════════════════════

    private sealed record Crew(Player Leader, Player Officer, Player Member, Player Outsider, Guid GuildId) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync()
        {
            await Leader.DisposeAsync();
            await Officer.DisposeAsync();
            await Member.DisposeAsync();
            await Outsider.DisposeAsync();
        }
    }

    private async Task<Crew> NewCrewAsync()
    {
        var leader = await Player.CreateAsync(api);
        var officer = await Player.CreateAsync(api);
        var member = await Player.CreateAsync(api);
        var outsider = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader, officer, member);
        return new Crew(leader, officer, member, outsider, gid);
    }

    [Fact]
    public async Task Cai_dat_PATCH_ma_tran_quyen_theo_tung_truong_va_detail_la_ten_hanh_dong()
    {
        await using var c = await NewCrewAsync();
        // Thành viên: không sửa được gì.
        Assert.Equal("notice", Detail(ExpectError(await c.Member.PatchAsync("/api/guild/settings", new { notice = "x" }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("open", Detail(ExpectError(await c.Member.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("settings", Detail(ExpectError(await c.Member.PatchAsync("/api/guild/settings", new { motto = "x" }), HttpStatusCode.Forbidden, "guildForbidden")));
        // Phó bang: được bảng tin + mở/đóng; không được khẩu hiệu / huy hiệu.
        Assert.Equal("settings", Detail(ExpectError(await c.Officer.PatchAsync("/api/guild/settings", new { motto = "x" }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("settings", Detail(ExpectError(await c.Officer.PatchAsync("/api/guild/settings", new { emblemId = "neo" }), HttpStatusCode.Forbidden, "guildForbidden")));
        // Một trường không đủ quyền ⇒ cả lệnh bị từ chối, KHÔNG trường nào được áp (kể cả trường hợp lệ đi trước).
        Assert.Equal("settings", Detail(ExpectError(await c.Officer.PatchAsync("/api/guild/settings", new { notice = "áp thử", motto = "x" }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("", (await GuildRowAsync(api, c.GuildId))!.Notice);
        // Thứ tự trường vi phạm: notice, open, motto, emblemId.
        Assert.Equal("notice", Detail(ExpectError(await c.Member.PatchAsync("/api/guild/settings", new { emblemId = "neo", open = false, notice = "x" }), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("open", Detail(ExpectError(await c.Member.PatchAsync("/api/guild/settings", new { emblemId = "neo", motto = "x", open = false }), HttpStatusCode.Forbidden, "guildForbidden")));

        await c.Officer.AcceptAsync(c.Officer.PatchAsync("/api/guild/settings", new { notice = "Tối nay 20h đánh boss!" }));
        await c.Officer.AcceptAsync(c.Officer.PatchAsync("/api/guild/settings", new { open = false }));
        await c.Leader.AcceptAsync(c.Leader.PatchAsync("/api/guild/settings", new { motto = "Neo vững", emblemId = "song", open = true }));
        var row = (await GuildRowAsync(api, c.GuildId))!;
        Assert.Equal(("Tối nay 20h đánh boss!", "Neo vững", "song", true), (row.Notice, row.Motto, row.EmblemId, row.Open));

        // Người ngoài bang: 409 guildNotMember.
        ExpectError(await c.Outsider.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.Conflict, "guildNotMember");
    }

    [Fact]
    public async Task Cai_dat_PATCH_vo_ich_body_rong_hoac_emblem_la_400()
    {
        await using var c = await NewCrewAsync();
        Assert.Equal("body", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("body", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { notice = (string?)null, open = (bool?)null }), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await c.Leader.PatchAsync("/api/guild/settings"), HttpStatusCode.BadRequest, "validation");
        Assert.Equal("emblemId", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { emblemId = "khong_co" }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("motto:length", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { motto = new string('x', 61) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:length", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { notice = new string('x', 301) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:lines", Detail(ExpectError(await c.Leader.PatchAsync("/api/guild/settings", new { notice = "1\n2\n3\n4\n5\n6\n7" }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal(1, (await GuildRowAsync(api, c.GuildId))!.Revision);   // không gì được ghi
    }

    [Fact]
    public async Task Bang_tin_luu_nguyen_van_markup_va_xoa_ky_tu_bidi_dieu_khien()
    {
        await using var c = await NewCrewAsync();
        var view = await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { notice = "<b>x</b>‮​\r\n<img src=x onerror=alert(1)>  \u0007" });
        var notice = Hall(view).GetProperty("notice").GetString();
        Assert.Equal("<b>x</b>\n<img src=x onerror=alert(1)>", notice);        // chữ thuần, không HTML hoá, không mã hoá lại
        Assert.Equal(notice, (await GuildRowAsync(api, c.GuildId))!.Notice);   // lưu đúng như trả
        Assert.Equal(c.Leader.User.Username, Hall(view).GetProperty("noticeEditedBy").GetString());
        Assert.True(GameCalendar.TryParseUtc(Hall(view).GetProperty("noticeEditedAt").GetString(), out _));

        var motto = Hall(await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { motto = "  <script>alert(1)</script>\r\n&amp; " })).GetProperty("motto").GetString();
        Assert.Equal("<script>alert(1)</script> &amp;", motto);   // một dòng, nguyên văn

        // Truy vấn công khai trả khẩu hiệu nguyên văn dạng chuỗi JSON (client render node văn bản).
        var pub = await c.Outsider.SendAsync(HttpMethod.Get, $"/api/guilds/{c.GuildId}");
        Assert.Equal(HttpStatusCode.OK, pub.Status);
        Assert.Equal("<script>alert(1)</script> &amp;", pub.Body.GetProperty("motto").GetString());
    }

    [Fact]
    public async Task PATCH_khong_doi_gi_thi_202_chi_nguoi_goi_nhan_view_khong_ghi_nhat_ky_khong_tang_revision()
    {
        await using var c = await NewCrewAsync();
        await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { notice = "Giữ nguyên" });
        var revision = (await GuildRowAsync(api, c.GuildId))!.Revision;
        var logCount = (await LogAsync(api, c.GuildId)).Count;
        await c.Member.DrainAsync();
        await c.Officer.DrainAsync();

        var view = await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { notice = "Giữ nguyên  \n\n", open = true });
        Assert.Equal(revision, Hall(view).GetProperty("revision").GetInt64());
        Assert.Equal(revision, (await GuildRowAsync(api, c.GuildId))!.Revision);
        Assert.Equal(logCount, (await LogAsync(api, c.GuildId)).Count);
        await c.Member.Hub.ExpectNoneAsync("guildUpdated");
        await c.Officer.Hub.ExpectNoneAsync("guildUpdated");
    }

    [Fact]
    public async Task PATCH_ghi_nhat_ky_noticeEdited_va_settingsChanged_voi_tham_so()
    {
        await using var c = await NewCrewAsync();
        await OkAsync(c.Officer, HttpMethod.Patch, "/api/guild/settings", new { notice = "Chào" });   // người làm KHÁC nhau: hai dòng đều giữ (quy tắc gộp chỉ gộp cùng người làm)
        var view = await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { open = false, motto = "Mới", emblemId = "song" });
        var entry = Hall(view).At("log", 0);
        Assert.Equal("settingsChanged", entry.GetProperty("kind").GetString());
        Assert.False(entry.At("params", "open").GetBoolean());
        Assert.True(entry.At("params", "motto").GetBoolean());
        Assert.True(entry.At("params", "emblem").GetBoolean());
        Assert.Equal("noticeEdited", Hall(view).At("log", 1, "kind").GetString());

        // Chỉ khẩu hiệu đổi → chỉ `motto` có trong tham số.
        var view2 = await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { motto = "Khác nữa", open = false });
        var p2 = Hall(view2).At("log", 0, "params");   // cùng người làm trong 5 phút: dòng settingsChanged trước bị thay bằng dòng này
        Assert.True(p2.GetProperty("motto").GetBoolean());
        Assert.False(p2.TryGetProperty("open", out _));
        Assert.False(p2.TryGetProperty("emblem", out _));
    }

    [Fact]
    public async Task Phong_thoi_chuc_phi_ban_quyen_va_gioi_han_3_pho_bang()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var officer = await Player.CreateAsync(api);
        await using var m1 = await Player.CreateAsync(api);
        await using var m2 = await Player.CreateAsync(api);
        await using var m3 = await Player.CreateAsync(api);
        await using var m4 = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, leader, officer, m1, m2, m3, m4);

        string Promote(Player p) => $"/api/guild/members/{p.Id}/promote";
        string Demote(Player p) => $"/api/guild/members/{p.Id}/demote";

        // Quyền: Phó bang và Thành viên không phong / thôi chức.
        Assert.Equal("promote", Detail(ExpectError(await officer.PostAsync(Promote(m1)), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("promote", Detail(ExpectError(await m1.PostAsync(Promote(m2)), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("demote", Detail(ExpectError(await officer.PostAsync(Demote(m1)), HttpStatusCode.Forbidden, "guildForbidden")));
        // Chính mình → 400 validation self; không phải thành viên → 404; người ngoài bang gọi → 409.
        Assert.Equal("self", Detail(ExpectError(await leader.PostAsync(Promote(leader)), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await leader.PostAsync($"/api/guild/members/{Guid.NewGuid()}/promote"), HttpStatusCode.NotFound, "notFound");
        await using var outsider = await Player.CreateAsync(api);
        ExpectError(await outsider.PostAsync(Promote(m1)), HttpStatusCode.Conflict, "guildNotMember");

        // Phong tới 3 Phó bang (officer đã có sẵn).
        await OkAsync(leader, HttpMethod.Post, Promote(m1));
        await OkAsync(leader, HttpMethod.Post, Promote(m2));
        Assert.Equal(3, (await MembersAsync(api, gid)).Count(m => m.Role == GuildRoles.Officer));
        ExpectError(await leader.PostAsync(Promote(m3)), HttpStatusCode.Conflict, "guildOfficerLimit");
        Assert.Equal(GuildRoles.Member, (await MemberRowAsync(api, m3.Id))!.Role);

        // Phong người đã là Phó bang: không đổi gì, vẫn 202 + view, không tăng revision.
        var revision = (await GuildRowAsync(api, gid))!.Revision;
        var again = await OkAsync(leader, HttpMethod.Post, Promote(m1));
        Assert.Equal(revision, Hall(again).GetProperty("revision").GetInt64());
        // Thôi chức rồi phong người khác.
        await OkAsync(leader, HttpMethod.Post, Demote(m1));
        Assert.Equal(GuildRoles.Member, (await MemberRowAsync(api, m1.Id))!.Role);
        await OkAsync(leader, HttpMethod.Post, Promote(m3));
        // Thôi chức Thành viên: no-op.
        var rev2 = (await GuildRowAsync(api, gid))!.Revision;
        var noop = await OkAsync(leader, HttpMethod.Post, Demote(m1));
        Assert.Equal(rev2, Hall(noop).GetProperty("revision").GetInt64());
        // Nhật ký.
        var kinds = (await LogAsync(api, gid)).Select(l => l.Kind).ToList();
        // Quy tắc gộp nhật ký (cùng người làm + cùng mục tiêu, ≤ 5 phút): "phong m1" bị thay bằng "thôi chức m1" → còn phong m2, phong m3.
        Assert.Equal(2, kinds.Count(k => k == "promoted"));
        Assert.Single(kinds, "demoted");
    }

    [Fact]
    public async Task Moi_roi_quyen_ngan_han_cho_2_gio_va_nhat_ky()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var officer = await Player.CreateAsync(api);
        await using var officer2 = await Player.CreateAsync(api);
        await using var member = await Player.CreateAsync(api);
        await using var member2 = await Player.CreateAsync(api);
        await using var outsider = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(officer.Id, GuildRoles.Officer),
            new SeedMember(officer2.Id, GuildRoles.Officer), new SeedMember(member.Id), new SeedMember(member2.Id));
        string Kick(Player p) => $"/api/guild/members/{p.Id}/kick";

        Assert.Equal("kick", Detail(ExpectError(await member.PostAsync(Kick(member2)), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("kick", Detail(ExpectError(await officer.PostAsync(Kick(officer2)), HttpStatusCode.Forbidden, "guildForbidden")));   // Phó bang chỉ mời rời Thành viên
        Assert.Equal("kick", Detail(ExpectError(await officer.PostAsync(Kick(leader)), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("self", Detail(ExpectError(await leader.PostAsync(Kick(leader)), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await leader.PostAsync($"/api/guild/members/{outsider.Id}/kick"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await outsider.PostAsync(Kick(member)), HttpStatusCode.Conflict, "guildNotMember");

        var before = DateTime.UtcNow;
        await OkAsync(officer, HttpMethod.Post, Kick(member));           // Phó bang mời rời Thành viên
        var row = await PlayerRowAsync(api, member.Id);
        Assert.InRange(row!.JoinCooldownUntil!.Value, before.AddHours(2).AddSeconds(-5), DateTime.UtcNow.AddHours(2).AddSeconds(5));
        Assert.Null(await MemberRowAsync(api, member.Id));
        await OkAsync(leader, HttpMethod.Post, Kick(officer2));         // Thuyền trưởng mời rời cả Phó bang
        var guild = (await GuildRowAsync(api, gid))!;
        Assert.Equal(3, guild.MemberCount);
        Assert.Equal(guild.MemberCount, (await MembersAsync(api, gid)).Count);
        var kicks = (await LogAsync(api, gid)).Where(l => l.Kind == "kicked").ToList();
        Assert.Equal(2, kicks.Count);
        Assert.Equal(member.User.Username, kicks[1].TargetName);
        Assert.Equal(officer.User.Username, kicks[1].ActorName);
    }

    [Fact]
    public async Task Trao_quyen_dung_thu_tu_cap_nhat_va_vai_tro_cu_theo_so_pho_bang()
    {
        // 3 Phó bang, trao cho Thành viên M → Thuyền trưởng cũ thành Thành viên.
        await using var leader = await Player.CreateAsync(api);
        await using var o1 = await Player.CreateAsync(api);
        await using var o2 = await Player.CreateAsync(api);
        await using var o3 = await Player.CreateAsync(api);
        await using var m = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(o1.Id, GuildRoles.Officer),
            new SeedMember(o2.Id, GuildRoles.Officer), new SeedMember(o3.Id, GuildRoles.Officer), new SeedMember(m.Id));
        string Transfer(Player p) => $"/api/guild/members/{p.Id}/transfer";

        Assert.Equal("transfer", Detail(ExpectError(await o1.PostAsync(Transfer(m)), HttpStatusCode.Forbidden, "guildForbidden")));
        Assert.Equal("self", Detail(ExpectError(await leader.PostAsync(Transfer(leader)), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await leader.PostAsync($"/api/guild/members/{Guid.NewGuid()}/transfer"), HttpStatusCode.NotFound, "notFound");

        await OkAsync(leader, HttpMethod.Post, Transfer(m));
        Assert.Equal(GuildRoles.Member, (await MemberRowAsync(api, leader.Id))!.Role);
        Assert.Equal(GuildRoles.Leader, (await MemberRowAsync(api, m.Id))!.Role);
        Assert.Equal(1, (await MembersAsync(api, gid)).Count(x => x.Role == GuildRoles.Leader));

        // Giờ M là Thuyền trưởng, còn 3 Phó bang: trao cho Phó bang o1 → cũ (M) thành Phó bang (o1 rời ghế).
        await OkAsync(m, HttpMethod.Post, Transfer(o1));
        Assert.Equal(GuildRoles.Officer, (await MemberRowAsync(api, m.Id))!.Role);
        Assert.Equal(GuildRoles.Leader, (await MemberRowAsync(api, o1.Id))!.Role);
        Assert.Equal(3, (await MembersAsync(api, gid)).Count(x => x.Role == GuildRoles.Officer));
        Assert.Equal(1, (await MembersAsync(api, gid)).Count(x => x.Role == GuildRoles.Leader));
        Assert.Equal("leaderTransferred", (await LogAsync(api, gid))[0].Kind);
    }

    [Fact]
    public async Task Trao_quyen_khi_chua_co_pho_bang_thuyen_truong_cu_thanh_pho_bang()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var m = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m.Id));
        await OkAsync(leader, HttpMethod.Post, $"/api/guild/members/{m.Id}/transfer");
        Assert.Equal(GuildRoles.Officer, (await MemberRowAsync(api, leader.Id))!.Role);
        Assert.Equal(GuildRoles.Leader, (await MemberRowAsync(api, m.Id))!.Role);
        // Thuyền trưởng cũ rời được ngay (đã là Phó bang).
        await OkAsync(leader, HttpMethod.Post, "/api/guild/leave");
        Assert.Equal(1, (await GuildRowAsync(api, gid))!.MemberCount);
    }

    // ═══ Nhật ký, đặt lại hồ sơ ═════════════════════════════════════════════════════════

    [Fact]
    public async Task Nhat_ky_giu_200_dong_moi_nhat_va_view_30_dong_co_hasMore()
    {
        await using var c = await NewCrewAsync();
        await api.WithDbAsync(async db =>
        {
            for (var i = 0; i < 205; i++)
                db.GuildLog.Add(new GuildLogEntity { GuildId = c.GuildId, Kind = "joined", ActorName = "cu" + i, CreatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });
        Assert.Equal(205, (await LogAsync(api, c.GuildId)).Count);

        var view = await OkAsync(c.Leader, HttpMethod.Patch, "/api/guild/settings", new { open = false });   // ghi thêm một dòng → cắt tỉa
        var rows = await LogAsync(api, c.GuildId);
        Assert.Equal(200, rows.Count);
        Assert.Equal("settingsChanged", rows[0].Kind);
        Assert.Equal("cu6", rows[^1].ActorName);   // 206 dòng, bỏ 6 dòng cũ nhất (cu0..cu5)
        Assert.Equal(30, Hall(view).GetProperty("log").GetArrayLength());
        Assert.True(Hall(view).GetProperty("logHasMore").GetBoolean());
        var ids = Hall(view).GetProperty("log").Items().Select(l => l.GetProperty("id").GetInt64()).ToList();
        Assert.Equal(ids.OrderByDescending(x => x), ids);
    }

    [Fact]
    public async Task Dat_lai_ho_so_khong_dung_vao_thanh_vien_bang()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        await leader.AcceptAsync(leader.PostAsync("/api/profile/reset", new { confirm = true }));
        await leader.Hub.WaitForAsync("profileUpdated");
        var view = await ViewAsync(leader);
        Assert.Equal(gid, GuildIdOf(view));
        Assert.Equal("leader", Personal(view).GetProperty("role").GetString());
        Assert.True(Personal(view).GetProperty("unlocked").GetBoolean());   // thành viên giữ quyền truy cập dù hồ sơ mới chưa qua z1s4
        Assert.NotNull(await GuildRowAsync(api, gid));
    }

    // ═══ guildSync ══════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task GuildSync_don_du_lieu_cu_cua_chinh_minh_va_khong_tang_revision()
    {
        var (leader, gid) = await LeaderWithGuildAsync();
        await using var l = leader;
        var today = GuildClock.GameDate(DateTime.UtcNow);
        await api.WithDbAsync(async db =>
        {
            db.GuildMemberDays.Add(new GuildMemberDayEntity { UserId = leader.Id, GameDay = today.AddDays(-15), UpdatedAt = DateTime.UtcNow });
            db.GuildMemberDays.Add(new GuildMemberDayEntity { UserId = leader.Id, GameDay = today.AddDays(-13), UpdatedAt = DateTime.UtcNow });
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = Guid.NewGuid(), UserId = leader.Id, GuildId = gid, SourceId = Guid.NewGuid(), Data = "{}",
                CreatedAt = DateTime.UtcNow.AddDays(-10), ExpiresAt = DateTime.UtcNow.AddDays(-3),
            });
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = Guid.NewGuid(), UserId = leader.Id, GuildId = gid, SourceId = Guid.NewGuid(), Data = "{}",
                CreatedAt = DateTime.UtcNow.AddDays(-8), ExpiresAt = DateTime.UtcNow.AddHours(-3),   // hết hạn nhưng chưa quá 1 ngày: còn giữ
            });
            await db.SaveChangesAsync();
        });
        var rev = (await PlayerRowAsync(api, leader.Id))!.Revision;
        var view = await ViewAsync(leader);
        Assert.Equal(rev, Personal(view).GetProperty("revision").GetInt64());   // guildSync không tăng revision
        Assert.Equal([today.AddDays(-13)], await api.WithDbAsync(db => db.GuildMemberDays.Where(d => d.UserId == leader.Id).Select(d => d.GameDay).ToListAsync()));
        Assert.Equal(1, await api.WithDbAsync(db => db.GuildClaimables.CountAsync(c => c.UserId == leader.Id)));
        Assert.Equal(0, Personal(view).GetProperty("claimables").GetArrayLength());   // đã hết hạn: không hiển thị
    }

    [Fact]
    public async Task Session_sync_day_guildUpdated_ca_khi_chua_vao_bang_va_cap_nhat_last_active()
    {
        await using var p = await Player.CreateAsync(api);
        await p.DrainAsync();
        await p.AcceptAsync(p.PostAsync("/api/session/sync"));
        await p.Hub.WaitForAsync("profileUpdated");
        var view = await p.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        Assert.False(Personal(view).GetProperty("unlocked").GetBoolean());
        Assert.Equal(0, Personal(view).GetProperty("revision").GetInt64());   // chưa có dòng người chơi
        Assert.Equal(0, Personal(view).GetProperty("quests").GetArrayLength());
        Assert.Equal(5, Personal(view).GetProperty("shop").GetArrayLength());

        // Thành viên: last_active_at chỉ cập nhật khi cũ hơn 10 phút.
        var (leader, _) = await LeaderWithGuildAsync();
        await using var l = leader;
        await api.WithDbAsync(db => db.GuildMembers.Where(m => m.UserId == leader.Id)
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.LastActiveAt, DateTime.UtcNow.AddMinutes(-30))));
        await leader.SyncProfileAsync();
        Assert.True((await MemberRowAsync(api, leader.Id))!.LastActiveAt > DateTime.UtcNow.AddMinutes(-1));
        var recent = DateTime.UtcNow.AddMinutes(-5);
        await api.WithDbAsync(db => db.GuildMembers.Where(m => m.UserId == leader.Id).ExecuteUpdateAsync(u => u.SetProperty(m => m.LastActiveAt, recent)));
        await leader.SyncProfileAsync();
        Assert.Equal(recent, (await MemberRowAsync(api, leader.Id))!.LastActiveAt, TimeSpan.FromMilliseconds(1));
    }
}

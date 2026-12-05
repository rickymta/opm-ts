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
/// Quyên góp (docs/DAC-TA-BANG-HOI.md 2.7, 7.2 `GuildDonateQuestTests` — phần quyên góp của A1; phần nhiệm vụ do A2 thêm vào đây).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildDonateQuestTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;
    private static string Today() => GameCalendar.GameDay(DateTime.UtcNow);

    private async Task<(Player Leader, Player Member, Guid GuildId)> MemberInGuildAsync(int materials = 5000)
    {
        var leader = await NewUnlockedAsync(api);
        var member = await NewUnlockedAsync(api, materials);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(member.Id));
        return (leader, member, gid);
    }

    [Theory]
    [InlineData("small", 100, 10, 10)]
    [InlineData("medium", 300, 35, 30)]
    [InlineData("large", 800, 100, 70)]
    public async Task Gop_moi_muc_tru_dong_vang_cong_xp_ch_ghi_so_va_nhat_ky(string tier, int materials, int xp, int ch)
    {
        var (leader, member, gid) = await MemberInGuildAsync(5000);
        await using var l = leader;
        await using var m = member;
        await m.DrainAsync();
        await m.AcceptAsync(m.PostAsync("/api/guild/donate", new { tier }));
        var profile = await m.Hub.WaitForAsync("profileUpdated");
        var view = await m.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(["profileUpdated", "guildUpdated"], m.Hub.ReceivedEvents().TakeLast(2));
        Assert.Equal(5000 - materials, Materials(profile));

        Assert.Equal(xp, Hall(view).GetProperty("xp").GetInt64());
        Assert.Equal(2, Hall(view).GetProperty("revision").GetInt64());
        Assert.Equal(ch, Personal(view).GetProperty("contribution").GetInt32());
        Assert.Equal(ch, MemberOf(view, m.Id).GetProperty("contributionInGuild").GetInt64());
        Assert.True(MemberOf(view, m.Id).GetProperty("donatedToday").GetBoolean());
        Assert.False(MemberOf(view, leader.Id).GetProperty("donatedToday").GetBoolean());
        Assert.Equal(tier, Personal(view).At("today", "donationTier").GetString());
        Assert.Equal(1, Hall(view).At("today", "donations").GetInt32());
        var donated = Hall(view).At("log", 0);
        Assert.Equal("donated", donated.GetProperty("kind").GetString());
        Assert.Equal(tier, donated.At("params", "tier").GetString());
        Assert.Equal(m.User.Username, donated.GetProperty("actorName").GetString());

        // q_donate: tiến độ đọc từ bộ đếm ngày (nhận thưởng ở A2).
        var q = Personal(view).GetProperty("quests").Items().First(x => x.GetProperty("questId").GetString() == "q_donate");
        Assert.Equal((1, 1, false), (q.GetProperty("progress").GetInt32(), q.GetProperty("target").GetInt32(), q.GetProperty("claimed").GetBoolean()));

        // Sổ thưởng `guild:donate:{ngày game}` + hàng dòng bang.
        var ledger = Assert.Single(await GuildLedgerAsync(api, m.Id));
        Assert.Equal($"guild:donate:{Today()}", ledger.TxId);
        using var payload = JsonDocument.Parse(ledger.Payload!);
        Assert.Equal(tier, payload.RootElement.GetProperty("tier").GetString());
        Assert.Equal(-materials, payload.RootElement.GetProperty("materials").GetInt32());
        Assert.Equal(ch, payload.RootElement.GetProperty("contribution").GetInt32());
        Assert.Equal(xp, payload.RootElement.GetProperty("guildXp").GetInt32());
        Assert.Equal(gid.ToString(), payload.RootElement.GetProperty("guildId").GetString());
        var row = (await GuildRowAsync(api, gid))!;
        Assert.Equal((long)xp, row.Xp);
        Assert.Equal(2, row.Revision);
        Assert.Equal(ch, (await PlayerRowAsync(api, m.Id))!.Contribution);
        Assert.Equal(ch, (await MemberRowAsync(api, m.Id))!.ContributionInGuild);
    }

    [Fact]
    public async Task Gop_lan_hai_cung_ngay_409_guildDonationLimit_khong_tru_gi_va_khong_ghi_so_lan_hai()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await DonateAsync(m, "small");
        var xp = (await GuildRowAsync(api, gid))!.Xp;
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildDonationLimit");
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = "large" }), HttpStatusCode.Conflict, "guildDonationLimit");   // bất kỳ mức nào
        Assert.Equal(xp, (await GuildRowAsync(api, gid))!.Xp);
        Assert.Single(await GuildLedgerAsync(api, m.Id));
        Assert.Equal(4900, Materials(await m.SyncProfileAsync()));
        // Hạn mức tính theo USER: người khác cùng bang vẫn góp được.
        await DonateAsync(l, "small");
        Assert.Equal(20, (await GuildRowAsync(api, gid))!.Xp);
    }

    [Fact]
    public async Task Gop_thieu_dong_vang_400_va_khong_de_lai_dau_vet()
    {
        var (leader, member, gid) = await MemberInGuildAsync(250);
        await using var l = leader;
        await using var m = member;
        await m.DrainAsync();
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = "medium" }), HttpStatusCode.BadRequest, "notEnoughMaterials");
        await m.Hub.ExpectNothingAsync();
        Assert.Equal(0, (await GuildRowAsync(api, gid))!.Xp);
        Assert.Equal(0, await api.WithDbAsync(db => db.GuildMemberDays.CountAsync(d => d.UserId == m.Id)));   // rollback cả dòng bộ đếm ngày
        Assert.Empty(await GuildLedgerAsync(api, m.Id));
        // Mức nhỏ trong khả năng thì được, và lần thất bại trước không tính là "đã góp".
        await DonateAsync(m, "small");
        Assert.Equal(150, Materials(await m.SyncProfileAsync()));
    }

    [Fact]
    public async Task Gop_len_cap_ghi_levelUp_moi_cap_vuot_qua()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 995L)));   // 5 XP nữa tới cấp 2
        var view = await DonateAsync(m, "small");   // +10 → 1.005
        Assert.Equal(2, Hall(view).GetProperty("level").GetInt32());
        Assert.Equal(1_000, Hall(view).GetProperty("levelXp").GetInt64());
        Assert.Equal(3_000, Hall(view).GetProperty("nextLevelXp").GetInt64());
        Assert.Equal(18, Hall(view).GetProperty("capacity").GetInt32());
        var kinds = Hall(view).GetProperty("log").Items().Take(2).Select(x => x.GetProperty("kind").GetString()).ToList();
        Assert.Equal(["levelUp", "donated"], kinds);   // id giảm dần: levelUp ghi sau donated
        Assert.Equal(2, Hall(view).At("log", 0, "params", "level").GetInt32());

        // Nhảy qua nhiều cấp trong một lệnh → một dòng cho mỗi cấp.
        var (leader2, member2, gid2) = await MemberInGuildAsync();
        await using var l2 = leader2;
        await using var m2 = member2;
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid2).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 2_950L)));
        var v2 = await DonateAsync(m2, "large");   // +100 → 3.050: chỉ vượt cấp 3
        Assert.Equal(3, Hall(v2).GetProperty("level").GetInt32());
        Assert.Equal(1, (await LogAsync(api, gid2)).Count(x => x.Kind == "levelUp"));
    }

    [Fact]
    public async Task Gop_loi_dau_vao_va_khong_phai_thanh_vien()
    {
        var (leader, member, _) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        ExpectError(await m.PostAsync("/api/guild/donate"), HttpStatusCode.BadRequest, "validation");
        Assert.Equal("tier", Detail(ExpectError(await m.PostAsync("/api/guild/donate", new { }), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = "huge" }), HttpStatusCode.BadRequest, "validation");
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = 1 }), HttpStatusCode.BadRequest, "validation");   // số nguyên không nhận
        await using var outsider = await NewUnlockedAsync(api);
        ExpectError(await outsider.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildNotMember");
        Assert.Equal(5000, Materials(await outsider.SyncProfileAsync()));
    }

    [Fact]
    public async Task Gop_o_bang_khac_cung_ngay_van_tinh_la_da_gop_vi_dem_theo_user()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await DonateAsync(m, "small");
        // Rời, vào bang khác trong cùng ngày game: vẫn đã góp hôm nay.
        await OkAsync(m, HttpMethod.Post, "/api/guild/leave");
        await ClearCooldownAsync(api, m.Id);
        await using var other = await NewUnlockedAsync(api);
        var gid2 = await SeedGuildAsync(api, new SeedMember(other.Id, GuildRoles.Leader));
        await JoinAsync(m, gid2);
        ExpectError(await m.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildDonationLimit");
        Assert.Equal(0, (await GuildRowAsync(api, gid2))!.Xp);
        _ = gid;
    }

    // ═══ Nhiệm vụ ngày (A2) ════════════════════════════════════════════════════════════

    private static JsonElement Quest(JsonElement view, string id) =>
        Personal(view).GetProperty("quests").Items().First(q => q.GetProperty("questId").GetString() == id);

    private static (int Progress, int Target, bool Claimed) QuestState(JsonElement view, string id)
    {
        var q = Quest(view, id);
        return (q.GetProperty("progress").GetInt32(), q.GetProperty("target").GetInt32(), q.GetProperty("claimed").GetBoolean());
    }

    private Task<GuildMemberDayEntity?> DayRowAsync(Guid userId, DateOnly? day = null) => api.WithDbAsync(db =>
    {
        var d = day ?? GuildClock.GameDate(DateTime.UtcNow);
        return db.GuildMemberDays.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == userId && x.GameDay == d);
    });

    [Fact]
    public async Task Tran_thang_that_qua_API_dem_dung_bo_dem_chien_dich_dau_truong_thu_thach()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var p = await NewUnlockedAsync(api);
        await StrongTeamAsync(api, p.Id, 12);
        await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(p.Id));

        for (var i = 0; i < 3; i++) await p.PlayUntilVictoryAsync("z1s1");
        var day = await DayRowAsync(p.Id);
        Assert.Equal((3, 0, 0), (day!.StageWins, day.ArenaWins, day.ChallengeClears));
        var v = await ViewAsync(p);
        Assert.Equal((3, 3, false), QuestState(v, "q_campaign"));
        Assert.Equal(3, Personal(v).At("today", "stageWins").GetInt32());

        await p.PlayUntilVictoryAsync("bot_bua_ta", "arena");
        await p.PlayUntilVictoryAsync("tt_song_sot_1", "challenge", attempts: 8);
        day = await DayRowAsync(p.Id);
        Assert.Equal((3, 1, 1), (day!.StageWins, day.ArenaWins, day.ChallengeClears));
        v = await ViewAsync(p);
        Assert.Equal((1, 2, false), QuestState(v, "q_arena"));
        Assert.Equal((1, 1, false), QuestState(v, "q_challenge"));

        // Nhận q_campaign: thành công; nhận lại → 409 guildQuestClaimed (detail questId).
        var after = await OkAsync(p, HttpMethod.Post, "/api/guild/quests/q_campaign/claim");
        Assert.Equal((3, 3, true), QuestState(after, "q_campaign"));
        var again = ExpectError(await p.PostAsync("/api/guild/quests/q_campaign/claim"), HttpStatusCode.Conflict, "guildQuestClaimed");
        Assert.Equal("q_campaign", Detail(again));
        ExpectError(await p.PostAsync("/api/guild/quests/q_arena/claim"), HttpStatusCode.Conflict, "guildQuestIncomplete");
    }

    [Fact]
    public async Task Bo_cuoc_khong_tinh_va_tran_thang_truoc_khi_vao_bang_khong_tinh()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var p = await NewUnlockedAsync(api);
        await StrongTeamAsync(api, p.Id, 12);
        await p.PlayUntilVictoryAsync("z1s1");                       // thắng khi CHƯA ở bang
        Assert.Null(await DayRowAsync(p.Id));
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader));
        await JoinAsync(p, gid);
        Assert.Equal(0, QuestState(await ViewAsync(p), "q_campaign").Progress);   // trận trước khi gia nhập không tính

        var (battleId, _) = await p.StartBattleAsync("z1s1");
        await p.Hub.WaitForAsync("profileUpdated");
        await p.DrainAsync();
        await p.AcceptAsync(p.PostAsync($"/api/battles/{battleId}/forfeit"));
        await p.Hub.WaitForAsync("battleEnded");
        Assert.Null(await DayRowAsync(p.Id));                          // bỏ cuộc không bao giờ tính (cũng không tạo dòng)

        await p.PlayUntilVictoryAsync("z1s1");
        Assert.Equal(1, (await DayRowAsync(p.Id))!.StageWins);
    }

    [Fact]
    public async Task Nhan_thuong_nhiem_vu_cong_ch_xp_ghi_so_day_cho_ca_bang_khong_day_hoso()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await DonateAsync(m, "small");                                  // đủ q_donate (1/1)
        var xpBefore = (await GuildRowAsync(api, gid))!.Xp;
        var chBefore = (await PlayerRowAsync(api, m.Id))!.Contribution;
        var memberChBefore = (await MemberRowAsync(api, m.Id))!.ContributionInGuild;
        await m.DrainAsync();
        await l.DrainAsync();

        await m.AcceptAsync(m.PostAsync("/api/guild/quests/q_donate/claim"));
        var view = await m.Hub.WaitForAsync("guildUpdated");
        await m.Hub.ExpectNoneAsync("profileUpdated");                  // không có ĐV/HL: không đụng hồ sơ
        Assert.Equal((1, 1, true), QuestState(view, "q_donate"));
        Assert.Equal(chBefore + 10, Personal(view).GetProperty("contribution").GetInt32());   // q_donate: 10 CH
        Assert.Equal(xpBefore + 20, Hall(view).GetProperty("xp").GetInt64());                   // + 20 XP bang
        Assert.Equal(memberChBefore + 10, MemberOf(view, m.Id).GetProperty("contributionInGuild").GetInt64());
        var row = (await GuildRowAsync(api, gid))!;
        Assert.Equal(xpBefore + 20, row.Xp);
        var ledger = (await GuildLedgerAsync(api, m.Id)).Single(x => x.TxId.StartsWith("guild:quest:"));
        Assert.Equal($"guild:quest:{Today()}:q_donate", ledger.TxId);
        using var payload = JsonDocument.Parse(ledger.Payload!);
        Assert.Equal((10, 20, gid.ToString()), (payload.RootElement.GetProperty("contribution").GetInt32(), payload.RootElement.GetProperty("guildXp").GetInt32(),
            payload.RootElement.GetProperty("guildId").GetString()));
        Assert.Equal(1, ((await DayRowAsync(m.Id))!.ClaimedMask >> 3) & 1);   // bit 3 = q_donate

        var pushed = await l.Hub.WaitForAsync("guildUpdated");           // thành viên khác nhận view (XP bang đổi)
        Assert.Equal(xpBefore + 20, Hall(pushed).GetProperty("xp").GetInt64());
        Assert.Equal(row.Revision, Hall(pushed).GetProperty("revision").GetInt64());
        // Nhận lại (kể cả gửi lại do mạng): 409 guildQuestClaimed, không cộng lần hai.
        ExpectError(await m.PostAsync("/api/guild/quests/q_donate/claim"), HttpStatusCode.Conflict, "guildQuestClaimed");
        Assert.Equal(chBefore + 10, (await PlayerRowAsync(api, m.Id))!.Contribution);
        Assert.Equal(xpBefore + 20, (await GuildRowAsync(api, gid))!.Xp);
    }

    [Fact]
    public async Task Nhan_thuong_loi_chua_du_tien_do_la_la_va_khong_phai_thanh_vien()
    {
        var (leader, member, _) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        var res = ExpectError(await m.PostAsync("/api/guild/quests/q_raid/claim"), HttpStatusCode.Conflict, "guildQuestIncomplete");
        Assert.Equal("q_raid", Detail(res));
        ExpectError(await m.PostAsync("/api/guild/quests/q_khong_co/claim"), HttpStatusCode.NotFound, "notFound");
        Assert.Equal(0, await api.WithDbAsync(db => db.GuildMemberDays.CountAsync(d => d.UserId == m.Id)));   // lần từ chối không để lại dòng
        await using var outsider = await NewUnlockedAsync(api);
        ExpectError(await outsider.PostAsync("/api/guild/quests/q_donate/claim"), HttpStatusCode.Conflict, "guildNotMember");
        await m.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Moi_nhiem_vu_co_bit_rieng_trong_claimed_mask_va_nhan_du_5_nhiem_vu()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await api.WithDbAsync(async db =>
        {
            db.GuildMemberDays.Add(new GuildMemberDayEntity
            {
                UserId = m.Id, GameDay = GuildClock.GameDate(DateTime.UtcNow), StageWins = 3, ArenaWins = 2, ChallengeClears = 1, DonationTier = "small",
                RaidsUsed = 1, UpdatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        });
        var ids = new[] { "q_campaign", "q_arena", "q_challenge", "q_donate", "q_raid" };
        for (var i = 0; i < ids.Length; i++)
        {
            await OkAsync(m, HttpMethod.Post, $"/api/guild/quests/{ids[i]}/claim");
            Assert.Equal((1 << (i + 1)) - 1, (await DayRowAsync(m.Id))!.ClaimedMask);   // bit i = vị trí nhiệm vụ trong content
        }
        // CH tổng 20+20+20+10+15 = 85; XP bang 30+30+30+20+20 = 130.
        Assert.Equal(85, (await PlayerRowAsync(api, m.Id))!.Contribution);
        Assert.Equal(130, (await GuildRowAsync(api, gid))!.Xp);
        Assert.Equal(5, (await GuildLedgerAsync(api, m.Id)).Count(x => x.TxId.StartsWith("guild:quest:")));
    }

    [Fact]
    public async Task Roi_bang_roi_vao_bang_khac_cung_ngay_giu_bo_dem_va_bit_da_nhan_nhung_roi_roi_thi_khong_nhan_duoc()
    {
        var (leader, member, gidA) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await DonateAsync(m, "small");
        await OkAsync(m, HttpMethod.Post, "/api/guild/quests/q_donate/claim");
        await OkAsync(m, HttpMethod.Post, "/api/guild/leave");
        // Đã rời: không nhận/đếm được nữa.
        ExpectError(await m.PostAsync("/api/guild/quests/q_campaign/claim"), HttpStatusCode.Conflict, "guildNotMember");
        // Bộ đếm hôm nay giữ nguyên khi vào bang khác trong cùng ngày game: tiến độ + bit "đã nhận" đi theo NGƯỜI.
        await ClearCooldownAsync(api, m.Id);
        await using var other = await NewUnlockedAsync(api);
        var gidB = await SeedGuildAsync(api, new SeedMember(other.Id, GuildRoles.Leader));
        var view = await JoinAsync(m, gidB);
        Assert.Equal((1, 1, true), QuestState(view, "q_donate"));
        ExpectError(await m.PostAsync("/api/guild/quests/q_donate/claim"), HttpStatusCode.Conflict, "guildQuestClaimed");
        Assert.Equal(0, (await GuildRowAsync(api, gidB))!.Xp);
        Assert.Equal(30, (await GuildRowAsync(api, gidA))!.Xp);   // 10 (góp) + 20 (nhiệm vụ) ở bang cũ
    }

    [Fact]
    public async Task Bi_moi_roi_khong_nhan_duoc_nhiem_vu_nhung_nhan_duoc_khi_vao_lai_va_bo_dem_giu_nguyen()
    {
        var (leader, member, gid) = await MemberInGuildAsync();
        await using var l = leader;
        await using var m = member;
        await DonateAsync(m, "small");
        await OkAsync(l, HttpMethod.Post, $"/api/guild/members/{m.Id}/kick");
        ExpectError(await m.PostAsync("/api/guild/quests/q_donate/claim"), HttpStatusCode.Conflict, "guildNotMember");
        Assert.Equal(0, (await DayRowAsync(m.Id))!.ClaimedMask);
        await ClearCooldownAsync(api, m.Id);
        await JoinAsync(m, gid);
        await OkAsync(m, HttpMethod.Post, "/api/guild/quests/q_donate/claim");
        Assert.Equal(8, (await DayRowAsync(m.Id))!.ClaimedMask);
    }

    [Fact]
    public async Task Upsert_dem_tran_nguyen_tu_20_ket_noi_song_song_khong_mat_dem_va_kep_999()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var p = await Player.CreateAsync(api);
        await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(p.Id));
        var day = GuildClock.GameDate(DateTime.UtcNow);
        var modes = Enumerable.Range(0, 20).Select(i => i % 4 == 0 ? BattleMode.Arena : i % 4 == 1 ? BattleMode.Challenge : BattleMode.Stage).ToList();
        await Task.WhenAll(modes.Select(mode => api.WithDbAsync(db => Api.Guild.GuildProgress.CountAsync(db, p.Id, day, DateTime.UtcNow, mode))));
        var row = (await DayRowAsync(p.Id))!;
        Assert.Equal((10, 5, 5), (row.StageWins, row.ArenaWins, row.ChallengeClears));
        // Kẹp 999.
        await api.WithDbAsync(db => db.GuildMemberDays.Where(d => d.UserId == p.Id).ExecuteUpdateAsync(u => u.SetProperty(d => d.StageWins, (short)999)));
        await api.WithDbAsync(db => Api.Guild.GuildProgress.CountAsync(db, p.Id, day, DateTime.UtcNow, BattleMode.Stage));
        Assert.Equal(999, (await DayRowAsync(p.Id))!.StageWins);
        // Người ngoài bang: không ghi gì.
        using var outsider = await api.RegisterAsync();
        await api.WithDbAsync(db => Api.Guild.GuildProgress.CountAsync(db, outsider.Id, day, DateTime.UtcNow, BattleMode.Stage));
        Assert.Null(await DayRowAsync(outsider.Id));
    }
}

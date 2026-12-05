using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Boss bang (docs/DAC-TA-BANG-HOI.md 2.9–2.10, 7.2 `GuildBossTests`): trận tự giải trên server, kết quả tái hiện được từ dòng đã lưu.</summary>
[Collection(ApiCollection.Name)]
public sealed class GuildBossTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;

    private async Task<(Player A, Player B, Guid GuildId)> TwoRaidersAsync()
    {
        var a = await NewUnlockedAsync(api);
        var b = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        return (a, b, gid);
    }

    // ═══ Một lượt đánh ═══════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Danh_boss_sat_thuong_duong_luot_1_3_ghi_seed_doi_hinh_va_ledger()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        var bossBefore = await AliveBossAsync(api, gid);
        var requestId = Guid.NewGuid();
        var view = await RaidAsync(a, requestId);

        var raid = Assert.Single(await RaidsOfAsync(api, a.Id));
        Assert.True(raid.Damage > 0);
        Assert.Equal(raid.Damage, raid.DamageRaw);   // boss còn nhiều máu: không bị kẹp
        Assert.Equal(requestId, raid.RequestId);
        Assert.Equal(1, raid.RaidIndex);
        Assert.Equal(GuildClock.GameDate(DateTime.UtcNow), raid.GameDay);
        Assert.Equal(GuildRaid.SeedFor(raid.Id), (uint)raid.Seed);   // seed sinh từ raidId do server cấp
        Assert.False(raid.KilledBoss);
        var expectedCh = Math.Min(25, 5 + raid.Damage / 1000);
        Assert.Equal(expectedCh, raid.Contribution);

        // Máu chung, CH, XP bang, nhật ký.
        var boss = await AliveBossAsync(api, gid);
        Assert.Equal(bossBefore.HpLeft - raid.Damage, boss.HpLeft);
        Assert.Equal(bossBefore.Id, boss.Id);
        Assert.Equal(expectedCh, (await PlayerRowAsync(api, a.Id))!.Contribution);
        Assert.Equal(expectedCh, (await MemberRowAsync(api, a.Id))!.ContributionInGuild);
        Assert.Equal(5, (await GuildRowAsync(api, gid))!.Xp);

        // View: lastRaid, lượt 1/3, máu, q_raid đạt (nhận ở C12).
        var last = Personal(view).GetProperty("lastRaid");
        Assert.Equal(raid.Id.ToString(), last.GetProperty("raidId").GetString());
        Assert.Equal(requestId.ToString(), last.GetProperty("requestId").GetString());
        Assert.Equal("gb_ham_sat", last.GetProperty("bossId").GetString());
        Assert.Equal((1, 1, raid.Damage, expectedCh, false), (last.GetProperty("tier").GetInt32(), last.GetProperty("raidIndex").GetInt32(),
            last.GetProperty("damage").GetInt32(), last.GetProperty("contribution").GetInt32(), last.GetProperty("killedBoss").GetBoolean()));
        Assert.Contains(last.GetProperty("outcome").GetString(), new[] { "victory", "defeat", "draw" });
        Assert.Equal(raid.Rounds, last.GetProperty("rounds").GetInt32());
        Assert.Equal((1, 3), (Personal(view).At("today", "raidsUsed").GetInt32(), Personal(view).At("today", "raidsMax").GetInt32()));
        Assert.Equal(boss.HpLeft, Hall(view).At("boss", "hpLeft").GetInt64());
        var qRaid = Personal(view).GetProperty("quests").Items().First(x => x.GetProperty("questId").GetString() == "q_raid");
        Assert.Equal(1, qRaid.GetProperty("progress").GetInt32());
        Assert.Equal(1, MemberOf(view, a.Id).GetProperty("raidsToday").GetInt32());

        // Sổ thưởng `guild:raid:{raidId:N}`.
        var ledger = Assert.Single(await GuildLedgerAsync(api, a.Id));
        Assert.Equal($"guild:raid:{raid.Id:N}", ledger.TxId);
        using var payload = JsonDocument.Parse(ledger.Payload!);
        Assert.Equal(raid.Damage, payload.RootElement.GetProperty("damage").GetInt32());
        Assert.Equal(expectedCh, payload.RootElement.GetProperty("contribution").GetInt32());
        Assert.Equal(5, payload.RootElement.GetProperty("guildXp").GetInt32());
        Assert.Equal("gb_ham_sat", payload.RootElement.GetProperty("bossId").GetString());
    }

    [Fact]
    public async Task Tai_dung_tran_tu_dong_da_luu_cho_cung_sat_thuong_khong_phu_thuoc_ho_so_hien_tai()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        var bossBefore = await AliveBossAsync(api, gid);
        await RaidAsync(a);
        var raid = Assert.Single(await RaidsOfAsync(api, a.Id));
        // Đổi hồ sơ sau đó (lên cấp) — kết quả đã lưu vẫn tái hiện được từ ảnh chụp.
        await StrongTeamAsync(api, a.Id);

        var team = EngineJson.Deserialize<RaidTeam>(raid.Team)!;
        Assert.Equal(PolicyId.Reserve, team.Policy);
        Assert.Equal(6, team.Units.Count);
        var def = GameContent.GuildBossById[bossBefore.BossDefId];
        var replay = GuildRaid.Run(def, bossBefore.HpLeft, team, (uint)raid.Seed);
        Assert.Equal(raid.DamageRaw, replay.DamageRaw);
        Assert.Equal(raid.Outcome, GuildNames.Camel(replay.Outcome));
        Assert.Equal(raid.Reason, GuildNames.Camel(replay.Reason));
        Assert.Equal(raid.Rounds, replay.Rounds);
    }

    [Fact]
    public async Task Gui_lai_cung_requestId_202_khong_them_luot_khong_doi_ket_qua()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        var requestId = Guid.NewGuid();
        var first = await RaidAsync(a, requestId);
        var firstRaid = Assert.Single(await RaidsOfAsync(api, a.Id));
        var hp = (await AliveBossAsync(api, gid)).HpLeft;

        for (var i = 0; i < 3; i++)
        {
            var again = await RaidAsync(a, requestId);
            Assert.Equal(firstRaid.Id.ToString(), Personal(again).At("lastRaid", "raidId").GetString());   // vẫn là kết quả lượt cũ
            Assert.Equal(1, Personal(again).At("today", "raidsUsed").GetInt32());
        }
        Assert.Single(await RaidsOfAsync(api, a.Id));
        Assert.Equal(hp, (await AliveBossAsync(api, gid)).HpLeft);
        Assert.Single(await GuildLedgerAsync(api, a.Id));
        Assert.Equal(Personal(first).At("lastRaid", "damage").GetInt32(), (await RaidsOfAsync(api, a.Id))[0].Damage);
        // requestId MỚI thì là lượt mới (lượt 2).
        await RaidAsync(a);
        Assert.Equal(2, (await RaidsOfAsync(api, a.Id)).Count);
    }

    [Fact]
    public async Task Lan_thu_4_trong_ngay_409_guildRaidLimit_khong_tao_luot_khong_doi_mau()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        for (var i = 0; i < 3; i++) await RaidAsync(a);
        var hp = (await AliveBossAsync(api, gid)).HpLeft;
        ExpectError(await RawRaidAsync(a), HttpStatusCode.Conflict, "guildRaidLimit");
        ExpectError(await RawRaidAsync(a), HttpStatusCode.Conflict, "guildRaidLimit");
        Assert.Equal(3, (await RaidsOfAsync(api, a.Id)).Count);
        Assert.Equal(new short[] { 1, 2, 3 }, (await RaidsOfAsync(api, a.Id)).Select(r => r.RaidIndex).ToArray());
        Assert.Equal(hp, (await AliveBossAsync(api, gid)).HpLeft);
        // Hạn mức tính theo USER: người khác cùng bang vẫn đánh được.
        await RaidAsync(b);
    }

    [Fact]
    public async Task Loi_dau_vao_requestId_thieu_doi_hinh_rong_duoc_sua_ve_mac_dinh_khong_phai_thanh_vien()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        ExpectError(await a.PostAsync("/api/guild/boss/raid"), HttpStatusCode.BadRequest, "validation");
        Assert.Equal("requestId", Detail(ExpectError(await a.PostAsync("/api/guild/boss/raid", new { }), HttpStatusCode.BadRequest, "validation")));
        Assert.Equal("requestId", Detail(ExpectError(await a.PostAsync("/api/guild/boss/raid", new { requestId = Guid.Empty }), HttpStatusCode.BadRequest, "validation")));
        ExpectError(await a.PostAsync("/api/guild/boss/raid", new { requestId = "khong-phai-uuid" }), HttpStatusCode.BadRequest, "validation");

        // Đội rỗng trong DB được bộ làm sạch hồ sơ sửa về đội mặc định TRƯỚC khi lệnh thấy nó (formationInvalid chỉ còn là lưới an toàn,
        // kiểm ở GuildRaidTests): lượt đánh vẫn chạy, với đội khởi đầu.
        await EditProfileAsync(api, b.Id, x => x.Formations.Campaign = new string?[6]);
        await RawRaidAsync(b);   // 202 hoặc sát thương 0 — không phải lỗi
        var teamB = EngineJson.Deserialize<RaidTeam>((await RaidsOfAsync(api, b.Id)).Single().Team)!;
        Assert.Equal(3, teamB.Units.Count);
        Assert.True(teamB.Units.All(u => new[] { "de_chan", "tia_noi", "va_mach" }.Contains(u.HeroId)));

        await using var outsider = await NewUnlockedAsync(api);
        ExpectError(await RawRaidAsync(outsider), HttpStatusCode.Conflict, "guildNotMember");
        Assert.Equal(gid, (await AliveBossAsync(api, gid)).GuildId);
    }

    [Fact]
    public async Task Doi_hinh_dung_dung_chinh_sach_va_cap_trong_ho_so_chu_khong_phai_dau_vao_client()
    {
        var (a, b, _) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        await EditProfileAsync(api, a.Id, x =>
        {
            x.Roster["de_chan"].Level = 7;
            x.Policies.Campaign = PolicyId.Fortify;
        });
        await RaidAsync(a);
        var team = EngineJson.Deserialize<RaidTeam>((await RaidsOfAsync(api, a.Id))[0].Team)!;
        Assert.Equal(PolicyId.Fortify, team.Policy);
        Assert.Equal(7, team.Units.Single(u => u.HeroId == "de_chan").Level);
        Assert.Equal(1, team.Units.Single(u => u.HeroId == "de_chan").Slot);
    }

    // ═══ Boss gục ════════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Ha_boss_thuong_cho_nhan_dung_nguoi_boss_bac_2_xuat_hien_va_nhan_thuong_ca_khi_da_roi_bang()
    {
        await using var x = await NewUnlockedAsync(api);     // người kết liễu
        await using var y = await NewUnlockedAsync(api);     // đã đánh, còn trong bang
        await using var w = await NewUnlockedAsync(api);     // đã đánh rồi rời bang trước khi boss gục
        await using var z = await NewUnlockedAsync(api);     // thành viên nhưng chưa đánh lượt nào
        var gid = await SeedGuildAsync(api, new SeedMember(x.Id, GuildRoles.Leader), new SeedMember(y.Id), new SeedMember(w.Id), new SeedMember(z.Id));
        var old = await AliveBossAsync(api, gid);
        await RaidAsync(y);
        await RaidAsync(w);
        await OkAsync(w, HttpMethod.Post, "/api/guild/leave");
        await SetBossHpAsync(api, gid, 300);
        await y.DrainAsync();
        await z.DrainAsync();
        var yRev = (await PlayerRowAsync(api, y.Id))!.Revision;
        var zRev = (await PlayerRowAsync(api, z.Id))!.Revision;

        var view = await RaidAsync(x);
        var raid = Assert.Single(await RaidsOfAsync(api, x.Id));
        Assert.True(raid.KilledBoss);
        Assert.Equal(300, raid.Damage);                      // kẹp theo máu còn lại
        Assert.True(raid.DamageRaw >= 300);

        // Boss cũ gục, boss bậc 2 xuất hiện (chu kỳ 2, máu theo số thành viên lúc đó = 3).
        var rows = await api.WithDbAsync(db => db.GuildBosses.AsNoTracking().Where(b => b.GuildId == gid).OrderBy(b => b.Cycle).ToListAsync());
        Assert.Equal(2, rows.Count);
        Assert.Equal((GuildBossStatus.Defeated, 0L, x.Id, x.User.Username), (rows[0].Status, rows[0].HpLeft, rows[0].KillerId, rows[0].KillerName));
        Assert.NotNull(rows[0].DefeatedAt);
        Assert.Equal(old.Id, rows[0].Id);
        Assert.Equal((GuildBossStatus.Alive, 2, (short)2, "gb_san_ho"), (rows[1].Status, rows[1].Cycle, rows[1].Tier, rows[1].BossDefId));
        var next = GameContent.Guild.Bosses[1];
        Assert.Equal(next.HpPerMember * 5L, rows[1].HpMax);   // 3 thành viên → kẹp dưới 5
        Assert.Equal(rows[1].HpMax, rows[1].HpLeft);
        var logRows = await LogAsync(api, gid);
        var defeated = logRows.First(l => l.Kind == "bossDefeated");
        var spawned = logRows.First(l => l.Kind == "bossSpawned");
        Assert.True(spawned.Id > defeated.Id);                       // bossSpawned ghi sau bossDefeated trong cùng lệnh
        Assert.Equal(x.User.Username, defeated.ActorName);
        Assert.Contains("gb_ham_sat", defeated.Data);
        Assert.Contains("gb_san_ho", spawned.Data);

        // Thưởng chờ nhận: x (kết liễu) và y (đã đánh + còn trong bang); KHÔNG có w (đã rời) và z (chưa đánh).
        var cx = Assert.Single(await ClaimablesOfAsync(api, x.Id));
        var cy = Assert.Single(await ClaimablesOfAsync(api, y.Id));
        Assert.Empty(await ClaimablesOfAsync(api, w.Id));
        Assert.Empty(await ClaimablesOfAsync(api, z.Id));
        Assert.Equal((50, 150, 0, old.Id, "bossKill"), (cx.Contribution, cx.Materials, cx.Tokens, cx.SourceId, cx.Source));
        Assert.Equal(gid, cy.GuildId);
        Assert.InRange(cy.ExpiresAt - cy.CreatedAt, TimeSpan.FromDays(7) - TimeSpan.FromSeconds(1), TimeSpan.FromDays(7) + TimeSpan.FromSeconds(1));
        using (var data = JsonDocument.Parse(cx.Data))
        {
            Assert.Equal("gb_ham_sat", data.RootElement.GetProperty("bossId").GetString());
            Assert.Equal(1, data.RootElement.GetProperty("tier").GetInt32());
            Assert.Equal((await GuildRowAsync(api, gid))!.Name, data.RootElement.GetProperty("guildName").GetString());
        }

        // View của người kết liễu: claimables + lastDefeated + boss mới; revision cá nhân của người nhận tăng.
        Assert.Equal(1, Personal(view).GetProperty("claimables").GetArrayLength());
        Assert.Equal("gb_san_ho", Hall(view).At("boss", "bossId").GetString());
        Assert.Equal(2, Hall(view).At("boss", "cycle").GetInt32());
        Assert.Equal("gb_ham_sat", Hall(view).At("boss", "lastDefeated", "bossId").GetString());
        Assert.Equal(x.User.Username, Hall(view).At("boss", "lastDefeated", "killerName").GetString());
        Assert.True(Personal(view).At("lastRaid", "killedBoss").GetBoolean());
        var pushedY = await y.Hub.WaitForAsync("guildUpdated", v => Personal(v).GetProperty("claimables").GetArrayLength() == 1);   // đẩy cho người khác
        Assert.Equal(yRev + 1, Personal(pushedY).GetProperty("revision").GetInt64());
        Assert.Equal(cy.Id.ToString(), Personal(pushedY).At("claimables", 0, "id").GetString());
        Assert.Equal(150, Personal(pushedY).At("claimables", 0, "materials").GetInt32());
        var pushedZ = await z.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(0, Personal(pushedZ).GetProperty("claimables").GetArrayLength());
        Assert.Equal(zRev, Personal(pushedZ).GetProperty("revision").GetInt64());   // z không có thưởng: phần cá nhân không đổi
        Assert.Equal("gb_san_ho", Hall(pushedZ).At("boss", "bossId").GetString());

        // Nhận thưởng: ĐV vào hồ sơ qua đường lưu + sổ `guild:kill:{bossId:N}`; nhận lại → 409.
        var materialsBefore = Materials(await y.SyncProfileAsync());
        var contributionBefore = (await PlayerRowAsync(api, y.Id))!.Contribution;
        await y.DrainAsync();
        await y.AcceptAsync(y.PostAsync($"/api/guild/claimables/{cy.Id}/claim"));
        var profile = await y.Hub.WaitForAsync("profileUpdated");
        var after = await y.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(["profileUpdated", "guildUpdated"], y.Hub.ReceivedEvents().TakeLast(2));
        Assert.Equal(materialsBefore + 150, Materials(profile));
        Assert.Equal(contributionBefore + 50, Personal(after).GetProperty("contribution").GetInt32());
        Assert.Equal(0, Personal(after).GetProperty("claimables").GetArrayLength());
        Assert.NotNull((await ClaimablesOfAsync(api, y.Id))[0].ClaimedAt);
        var ledger = (await GuildLedgerAsync(api, y.Id)).Single(l => l.TxId.StartsWith("guild:kill:"));
        Assert.Equal($"guild:kill:{old.Id:N}", ledger.TxId);
        ExpectError(await y.PostAsync($"/api/guild/claimables/{cy.Id}/claim"), HttpStatusCode.Conflict, "guildClaimGone");
        Assert.Equal(materialsBefore + 150, Materials(await y.SyncProfileAsync()));   // không cấp hai lần

        // Thưởng của người KHÁC và id lạ → 404.
        ExpectError(await z.PostAsync($"/api/guild/claimables/{cx.Id}/claim"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await z.PostAsync($"/api/guild/claimables/{Guid.NewGuid()}/claim"), HttpStatusCode.NotFound, "notFound");
    }

    [Fact]
    public async Task Nguoi_da_roi_bang_van_nhan_duoc_thuong_cho_nhan_cua_bang_cu_ca_khi_bang_da_giai_tan()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var m = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(m.Id));
        await RaidAsync(m);
        await SetBossHpAsync(api, gid, 100);
        await RaidAsync(leader);   // hạ boss: leader + m nhận thưởng
        var claim = Assert.Single(await ClaimablesOfAsync(api, m.Id));
        await OkAsync(m, HttpMethod.Post, "/api/guild/leave");
        await OkAsync(leader, HttpMethod.Post, "/api/guild/disband", new { confirm = true });
        Assert.Null((await ClaimablesOfAsync(api, m.Id))[0].GuildId);   // bang xoá → guild_id NULL, dòng thưởng còn
        var before = Materials(await m.SyncProfileAsync());
        var view = await OkAsync(m, HttpMethod.Post, $"/api/guild/claimables/{claim.Id}/claim");
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        Assert.Equal(before + 150, Materials(await m.SyncProfileAsync()));
    }

    [Fact]
    public async Task Thuong_cho_nhan_hien_o_ca_trang_thai_chua_vao_bang_va_het_han_khong_hien()
    {
        await using var m = await NewUnlockedAsync(api);
        var other = await SeedGuildAsync(api, null, [], fakeMembers: 1);
        await api.WithDbAsync(async db =>
        {
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = Guid.NewGuid(), UserId = m.Id, GuildId = other, SourceId = Guid.NewGuid(), Materials = 10, Contribution = 5,
                Data = "{\"bossId\":\"gb_ham_sat\",\"tier\":1,\"guildName\":\"Cũ\"}", CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(3),
            });
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = Guid.NewGuid(), UserId = m.Id, GuildId = null, SourceId = Guid.NewGuid(), Materials = 99, Data = "{}",
                CreatedAt = DateTime.UtcNow.AddDays(-9), ExpiresAt = DateTime.UtcNow.AddMinutes(-1),
            });
            await db.SaveChangesAsync();
        });
        var view = await ViewAsync(m);
        Assert.Equal(JsonValueKind.Null, view.GetProperty("hall").ValueKind);
        var claim = Assert.Single(Personal(view).GetProperty("claimables").Items());
        Assert.Equal(("bossKill", "gb_ham_sat", 1, "Cũ", 10, 5), (claim.GetProperty("source").GetString(), claim.GetProperty("bossId").GetString(),
            claim.GetProperty("tier").GetInt32(), claim.GetProperty("guildName").GetString(), claim.GetProperty("materials").GetInt32(), claim.GetProperty("contribution").GetInt32()));
        var expired = (await ClaimablesOfAsync(api, m.Id)).Single(c => c.Materials == 99);
        ExpectError(await m.PostAsync($"/api/guild/claimables/{expired.Id}/claim"), HttpStatusCode.Conflict, "guildClaimGone");
    }

    // ═══ Xếp hạng, hôm nay, đẩy ═════════════════════════════════════════════════════════

    [Fact]
    public async Task Xep_hang_sat_thuong_hom_nay_myRank_va_tong_cua_bang_va_thanh_vien_khac_nhan_view()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        await StrongTeamAsync(api, b.Id, 12);     // b mạnh hơn → sát thương cao hơn
        await RaidAsync(a);
        await RaidAsync(a);
        await b.DrainAsync();
        await RaidAsync(b);
        var ra = await RaidsOfAsync(api, a.Id);
        var rb = await RaidsOfAsync(api, b.Id);
        long damageA = ra.Sum(r => r.Damage), damageB = rb.Sum(r => r.Damage);
        var view = await ViewAsync(a);
        var ranking = Hall(view).At("boss", "ranking").Items().ToList();
        var expected = new[] { (a.Id, a.User.Username, damageA, 2), (b.Id, b.User.Username, damageB, 1) }
            .OrderByDescending(e => e.Item3).ThenBy(e => e.Item2, StringComparer.Ordinal).ToList();
        Assert.Equal(expected.Select(e => e.Item1.ToString()), ranking.Select(r => r.GetProperty("userId").GetString()));
        Assert.Equal([1, 2], ranking.Select(r => r.GetProperty("rank").GetInt32()));
        Assert.Equal(expected.Select(e => e.Item3), ranking.Select(r => r.GetProperty("damage").GetInt64()));
        Assert.Equal(expected.Select(e => e.Item4), ranking.Select(r => r.GetProperty("raids").GetInt32()));
        Assert.Equal(expected.Select(e => e.Item2), ranking.Select(r => r.GetProperty("username").GetString()));
        var aRank = expected.FindIndex(e => e.Item1 == a.Id) + 1;
        Assert.Equal(aRank, Hall(view).At("boss", "myRank").GetInt32());
        Assert.Equal(damageA, Hall(view).At("boss", "myDamageToday").GetInt64());
        Assert.Equal((3, damageA + damageB), (Hall(view).At("today", "raids").GetInt32(), Hall(view).At("today", "damage").GetInt64()));
        Assert.Equal(damageB, Hall(await ViewAsync(b)).At("boss", "myDamageToday").GetInt64());
    }

    [Fact]
    public async Task Danh_boss_khong_day_profileUpdated_va_thanh_vien_khac_nhan_guildUpdated_mau_giam()
    {
        var (a, b, gid) = await TwoRaidersAsync();
        await using var _a = a;
        await using var _b = b;
        await b.DrainAsync();
        await a.DrainAsync();
        var before = (await AliveBossAsync(api, gid)).HpLeft;
        await a.AcceptAsync(a.PostAsync("/api/guild/boss/raid", new { requestId = Guid.NewGuid() }));
        var mine = await a.Hub.WaitForAsync("guildUpdated");
        var theirs = await b.Hub.WaitForAsync("guildUpdated");
        Assert.True(Hall(theirs).At("boss", "hpLeft").GetInt64() < before);
        Assert.Equal(Hall(mine).GetProperty("revision").GetInt64(), Hall(theirs).GetProperty("revision").GetInt64());
        Assert.Equal(JsonValueKind.Null, Personal(theirs).GetProperty("lastRaid").ValueKind);   // lượt đánh là của người gọi
        await a.Hub.ExpectNoneAsync("profileUpdated");
        await b.Hub.ExpectNoneAsync("profileUpdated");
    }
}

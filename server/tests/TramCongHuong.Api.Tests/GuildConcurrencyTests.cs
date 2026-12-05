using System.Net;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Đua THẬT (nhiều HttpClient, `Task.WhenAll`, bắt đầu cùng lúc) trên dòng bang dùng chung (docs/DAC-TA-BANG-HOI.md 3.4, 7.2
/// `GuildConcurrencyTests` — phần A1; phần boss do A3 thêm). Bảo đảm nhờ `SELECT … FOR UPDATE` trên dòng `guilds` + unique index.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildConcurrencyTests(ApiFixture api)
{
    private const int Rounds = 20;

    /// <summary>Chạy các lệnh cùng lúc (cổng xuất phát chung) và trả kết quả theo thứ tự truyền vào.</summary>
    private static async Task<ApiResult[]> RaceAsync(params Func<Task<ApiResult>>[] calls)
    {
        var gate = new TaskCompletionSource();
        var tasks = calls.Select(async call =>
        {
            await gate.Task;
            return await call();
        }).ToArray();
        await Task.Yield();
        gate.SetResult();
        return await Task.WhenAll(tasks);
    }

    private static string Describe(ApiResult r) => $"{(int)r.Status} {r.Code}";

    // ═══ Hai (nhiều) người vào CHỖ TRỐNG CUỐI ═══════════════════════════════════════════

    [Fact]
    public async Task Nhieu_nguoi_vao_cho_trong_cuoi_dung_1_thanh_cong_con_lai_guildFull()
    {
        await using var leader = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader)], fakeMembers: 13);   // 14/15
        var racers = new List<Player>();
        for (var i = 0; i < 5; i++) racers.Add(await NewUnlockedAsync(api));
        try
        {
            var results = await RaceAsync(racers.Select(r => (Func<Task<ApiResult>>)(() => r.PostAsync($"/api/guilds/{gid}/join"))).ToArray());
            Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
            Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => Assert.True(r.Status == HttpStatusCode.Conflict && r.Code == "guildFull", Describe(r)));
            var guild = (await GuildRowAsync(api, gid))!;
            Assert.Equal(15, guild.MemberCount);
            Assert.Equal(15, (await MembersAsync(api, gid)).Count);   // member_count = COUNT(*) = sức chứa
            Assert.Equal(1, await api.WithDbAsync(db => db.GuildMembers.CountAsync(m => racers.Select(r => r.Id).Contains(m.UserId))));
        }
        finally { foreach (var r in racers) await r.DisposeAsync(); }
    }

    [Fact]
    public async Task Hai_nguoi_vao_cho_cuoi_lap_20_lan_luon_dung_1_thanh_cong()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var previous = Guid.Empty;
        for (var round = 0; round < Rounds; round++)
        {
            if (previous != Guid.Empty) await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == previous).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.GuildMembers.Where(m => m.UserId == a.Id || m.UserId == b.Id || m.UserId == leader.Id).ExecuteDeleteAsync());
            // 14/15 (cột member_count; không cần 13 tài khoản phụ cho mỗi vòng).
            var gid = previous = await SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader)], memberCountColumn: 14);
            var results = await RaceAsync(() => a.PostAsync($"/api/guilds/{gid}/join"), () => b.PostAsync($"/api/guilds/{gid}/join"));
            Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
            Assert.Single(results, r => r.Status == HttpStatusCode.Conflict && r.Code == "guildFull");
            Assert.Equal(15, (await GuildRowAsync(api, gid))!.MemberCount);
            Assert.Equal(2, (await MembersAsync(api, gid)).Count);   // thủ lĩnh + đúng một người thắng
        }
    }

    [Fact]
    public async Task Mot_nguoi_gui_join_hai_bang_song_song_chi_vao_duoc_mot()
    {
        await using var p = await NewUnlockedAsync(api);
        await using var l1 = await Player.CreateAsync(api);
        await using var l2 = await Player.CreateAsync(api);
        var g1 = await SeedGuildAsync(api, new SeedMember(l1.Id, GuildRoles.Leader));
        var g2 = await SeedGuildAsync(api, new SeedMember(l2.Id, GuildRoles.Leader));
        for (var i = 0; i < 5; i++)
        {
            await api.WithDbAsync(db => db.GuildMembers.Where(m => m.UserId == p.Id).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.Guilds.ExecuteUpdateAsync(u => u.SetProperty(g => g.MemberCount, g => 1)));
            var results = await RaceAsync(() => p.PostAsync($"/api/guilds/{g1}/join"), () => p.PostAsync($"/api/guilds/{g2}/join"));
            Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
            Assert.Single(results, r => r.Status == HttpStatusCode.Conflict && r.Code == "guildAlreadyMember");
            Assert.Equal(1, await api.WithDbAsync(db => db.GuildMembers.CountAsync(m => m.UserId == p.Id)));
        }
    }

    [Fact]
    public async Task Hai_nguoi_lap_bang_cung_ten_khac_dau_song_song_dung_1_bang()
    {
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var name = UniqueName();
        var variant = "HAI AU" + name[6..].ToUpperInvariant();   // cùng khoá
        var results = await RaceAsync(() => a.PostAsync("/api/guilds", new { name, emblemId = "neo", motto = "" }),
            () => b.PostAsync("/api/guilds", new { name = variant, emblemId = "neo", motto = "" }));
        Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
        Assert.Single(results, r => r.Status == HttpStatusCode.Conflict && r.Code == "guildNameTaken");
        var key = TramCongHuong.Game.GuildText.NormalizeName(name).Key;
        Assert.Equal(1, await api.WithDbAsync(db => db.Guilds.CountAsync(g => g.NameKey == key)));
        // Người thua không mất phí.
        var loser = results[0].Status == HttpStatusCode.Accepted ? b : a;
        Assert.Equal(5000, Materials(await loser.SyncProfileAsync()));
    }

    // ═══ Quyên góp đồng thời ════════════════════════════════════════════════════════════

    [Fact]
    public async Task Muoi_nguoi_gop_cung_luc_xp_bang_tong_xp_khong_mat_cap_nhat()
    {
        var players = new List<Player>();
        for (var i = 0; i < 10; i++) players.Add(await NewUnlockedAsync(api));
        try
        {
            var gid = await SeedGuildAsync(api, null, players.Select((p, i) => new SeedMember(p.Id, i == 0 ? GuildRoles.Leader : GuildRoles.Member)).ToList());
            var tiers = new[] { "small", "medium", "large", "small", "medium", "large", "small", "medium", "small", "large" };
            var results = await RaceAsync(players.Select((p, i) => (Func<Task<ApiResult>>)(() => p.PostAsync("/api/guild/donate", new { tier = tiers[i] }))).ToArray());
            Assert.All(results, r => Assert.True(r.Status == HttpStatusCode.Accepted, Describe(r)));

            var xp = tiers.Sum(t => t switch { "small" => 10, "medium" => 35, _ => 100 });
            var ch = tiers.Sum(t => t switch { "small" => 10, "medium" => 30, _ => 70 });
            var guild = (await GuildRowAsync(api, gid))!;
            Assert.Equal(xp, guild.Xp);                       // 10 × góp: Σ XP, không mất cập nhật
            Assert.Equal(1 + 10, guild.Revision);             // mỗi lệnh tăng đúng 1
            Assert.Equal(ch, (await MembersAsync(api, gid)).Sum(m => m.ContributionInGuild));
            for (var i = 0; i < players.Count; i++)
            {
                var expected = tiers[i] switch { "small" => 10, "medium" => 30, _ => 70 };
                Assert.Equal(expected, (await PlayerRowAsync(api, players[i].Id))!.Contribution);
                Assert.Single(await GuildLedgerAsync(api, players[i].Id));
            }
            Assert.Equal(10, (await LogAsync(api, gid)).Count(l => l.Kind == "donated"));
            // Cấp suy ra từ xp tích luỹ: không lệch dù góp song song.
            Assert.Equal(TramCongHuong.Game.GuildRules.LevelsCrossed(0, xp).Count, (await LogAsync(api, gid)).Count(l => l.Kind == "levelUp"));
        }
        finally { foreach (var p in players) await p.DisposeAsync(); }
    }

    [Fact]
    public async Task Cung_mot_nguoi_gop_hai_lan_song_song_chi_duoc_mot_lan_va_chi_tru_mot_lan()
    {
        await using var leader = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader));
        var results = await RaceAsync(() => leader.PostAsync("/api/guild/donate", new { tier = "small" }),
            () => leader.PostAsync("/api/guild/donate", new { tier = "small" }), () => leader.PostAsync("/api/guild/donate", new { tier = "large" }));
        Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
        Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => Assert.True(r.Code == "guildDonationLimit", Describe(r)));
        Assert.Single(await GuildLedgerAsync(api, leader.Id));
        var guild = (await GuildRowAsync(api, gid))!;
        Assert.True(guild.Xp is 10 or 100, guild.Xp.ToString());
    }

    // ═══ Mời rời ‖ rời bang ═════════════════════════════════════════════════════════════

    [Fact]
    public async Task Kick_song_song_roi_bang_lap_20_lan_trang_thai_luon_hop_le()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var member = await Player.CreateAsync(api);
        var previous = Guid.Empty;
        var kickFirst = 0;
        var leaveFirst = 0;
        for (var round = 0; round < Rounds; round++)
        {
            if (previous != Guid.Empty) await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == previous).ExecuteDeleteAsync());
            var gid = previous = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(member.Id));
            var results = await RaceAsync(() => leader.PostAsync($"/api/guild/members/{member.Id}/kick"), () => member.PostAsync("/api/guild/leave"));
            var (kick, leave) = (results[0], results[1]);
            var kicked = kick.Status == HttpStatusCode.Accepted;
            if (kicked)
            {
                // Kick trước → rời nhận 409 guildNotMember.
                Assert.True(leave.Status == HttpStatusCode.Conflict && leave.Code == "guildNotMember", Describe(leave));
                kickFirst++;
            }
            else
            {
                // Rời trước → kick nhận 404 notFound.
                Assert.True(leave.Status == HttpStatusCode.Accepted && kick.Status == HttpStatusCode.NotFound && kick.Code == "notFound", $"{Describe(kick)} / {Describe(leave)}");
                leaveFirst++;
            }
            var guild = (await GuildRowAsync(api, gid))!;
            Assert.Equal(1, guild.MemberCount);
            Assert.Equal(guild.MemberCount, (await MembersAsync(api, gid)).Count);   // member_count = COUNT(*)
            Assert.Null(await MemberRowAsync(api, member.Id));
            Assert.NotNull((await PlayerRowAsync(api, member.Id))!.JoinCooldownUntil);   // một trong hai cách đều đặt hạn chờ
            var kinds = (await LogAsync(api, gid)).Select(l => l.Kind).ToList();
            Assert.Equal(kicked ? 1 : 0, kinds.Count(k => k == "kicked"));
            Assert.Equal(kicked ? 0 : 1, kinds.Count(k => k == "left"));
        }
        Assert.Equal(Rounds, kickFirst + leaveFirst);
    }

    // ═══ Trao quyền ‖ người nhận rời bang ═══════════════════════════════════════════════

    [Fact]
    public async Task Trao_quyen_song_song_nguoi_nhan_roi_lap_20_lan_luon_dung_1_thuyen_truong()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var target = await Player.CreateAsync(api);
        var previous = Guid.Empty;
        for (var round = 0; round < Rounds; round++)
        {
            if (previous != Guid.Empty) await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == previous).ExecuteDeleteAsync());
            var gid = previous = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(target.Id));
            var results = await RaceAsync(() => leader.PostAsync($"/api/guild/members/{target.Id}/transfer"), () => target.PostAsync("/api/guild/leave"));
            var (transfer, leave) = (results[0], results[1]);
            var members = await MembersAsync(api, gid);
            Assert.Equal(1, members.Count(m => m.Role == GuildRoles.Leader));   // luôn đúng một Thuyền trưởng (ux_guild_members_one_leader)
            var guild = (await GuildRowAsync(api, gid))!;
            Assert.Equal(members.Count, guild.MemberCount);
            if (transfer.Status == HttpStatusCode.Accepted)
            {
                // Trao trước → người nhận là Thuyền trưởng, lệnh rời của họ nhận 409 guildLeaderMustTransfer.
                Assert.True(leave.Status == HttpStatusCode.Conflict && leave.Code == "guildLeaderMustTransfer", Describe(leave));
                Assert.Equal(GuildRoles.Leader, members.Single(m => m.UserId == target.Id).Role);
                Assert.Equal(GuildRoles.Officer, members.Single(m => m.UserId == leader.Id).Role);
                Assert.Equal(2, members.Count);
            }
            else
            {
                // Rời trước → trao quyền nhận 404.
                Assert.True(leave.Status == HttpStatusCode.Accepted && transfer.Status == HttpStatusCode.NotFound && transfer.Code == "notFound",
                    $"{Describe(transfer)} / {Describe(leave)}");
                Assert.Equal(leader.Id, Assert.Single(members).UserId);
                Assert.Equal(GuildRoles.Leader, members[0].Role);
            }
        }
    }

    // ═══ Thuyền trưởng rời ‖ vào ═════════════════════════════════════════════════════════

    [Fact]
    public async Task Phong_pho_bang_song_song_giu_dung_gioi_han_3()
    {
        await using var leader = await Player.CreateAsync(api);
        var members = new List<Player>();
        for (var i = 0; i < 6; i++) members.Add(await Player.CreateAsync(api));
        try
        {
            var gid = await SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader), .. members.Select(m => new SeedMember(m.Id))]);
            var results = await RaceAsync(members.Select(m => (Func<Task<ApiResult>>)(() => leader.PostAsync($"/api/guild/members/{m.Id}/promote"))).ToArray());
            Assert.Equal(3, results.Count(r => r.Status == HttpStatusCode.Accepted));
            Assert.Equal(3, results.Count(r => r.Status == HttpStatusCode.Conflict && r.Code == "guildOfficerLimit"));
            Assert.Equal(3, (await MembersAsync(api, gid)).Count(m => m.Role == GuildRoles.Officer));
        }
        finally { foreach (var m in members) await m.DisposeAsync(); }
    }

    // ═══ Lưới an toàn của DB ═════════════════════════════════════════════════════════════

    [Fact]
    public async Task Unique_index_chan_hai_thuyen_truong_va_hai_boss_song_cung_bang_o_muc_db()
    {
        await using var a = await Player.CreateAsync(api);
        await using var b = await Player.CreateAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        var ex = await Assert.ThrowsAsync<PostgresException>(() => api.WithDbAsync(db =>
            db.GuildMembers.Where(m => m.UserId == b.Id).ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, GuildRoles.Leader))));
        Assert.Equal(GameDbContext.GuildOneLeaderIndex, ex.ConstraintName);

        var boss = await Assert.ThrowsAsync<DbUpdateException>(() => api.WithDbAsync(async db =>
        {
            db.GuildBosses.Add(new GuildBossEntity
            {
                Id = Guid.NewGuid(), GuildId = gid, Cycle = 2, Tier = 2, BossDefId = "gb_san_ho", HpMax = 100, HpLeft = 100,
                Status = GuildBossStatus.Alive, SpawnedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }));
        Assert.Equal(GameDbContext.GuildOneAliveBossIndex, Assert.IsType<PostgresException>(boss.InnerException).ConstraintName);
    }

    // ═══ Boss (A3) ══════════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Nhieu_nguoi_danh_boss_con_1_mau_song_song_dung_1_lan_ha_khong_am_mau_khong_mat_dem_luot()
    {
        for (var round = 0; round < 3; round++)
        {
            var players = new List<Player>();
            for (var i = 0; i < 6; i++) players.Add(await NewUnlockedAsync(api));
            try
            {
                var gid = await SeedGuildAsync(api, null, players.Select((p, i) => new SeedMember(p.Id, i == 0 ? GuildRoles.Leader : GuildRoles.Member)).ToList());
                var old = await AliveBossAsync(api, gid);
                await SetBossHpAsync(api, gid, 1, hpMax: 1);
                var results = await RaceAsync(players.Select(p => (Func<Task<ApiResult>>)(() => RawRaidAsync(p))).ToArray());

                Assert.All(results, r => Assert.True(r.Status == HttpStatusCode.Accepted || (r.Status == HttpStatusCode.Conflict && r.Code == "guildBossChanged"), Describe(r)));
                var bosses = await api.WithDbAsync(db => db.GuildBosses.AsNoTracking().Where(b => b.GuildId == gid).OrderBy(b => b.Cycle).ToListAsync());
                var raids = await api.WithDbAsync(db => db.GuildRaids.AsNoTracking().Where(r => r.GuildId == gid).ToListAsync());
                // Đúng MỘT lượt hạ boss; đúng một boss `alive`; không boss nào âm máu (check constraint) và boss cũ gục với máu 0.
                var first = bosses[0];
                Assert.Equal(1, raids.Count(r => r.BossId == first.Id && r.KilledBoss));
                Assert.Equal(1, bosses.Count(b => b.Status == GuildBossStatus.Alive));
                Assert.Equal((GuildBossStatus.Defeated, 0L), (first.Status, first.HpLeft));
                Assert.All(bosses, b => Assert.InRange(b.HpLeft, 0, b.HpMax));
                // Σ sát thương lên boss cũ = hp_max (1): các lượt "đua thua" không để lại gì.
                Assert.Equal(first.HpMax, raids.Where(r => r.BossId == first.Id).Sum(r => (long)r.Damage));
                Assert.Equal(old.Id, first.Id);
                // Lượt của người bị từ chối KHÔNG tăng bộ đếm; bộ đếm = số dòng lượt của từng người.
                foreach (var p in players)
                {
                    var used = await api.WithDbAsync(db => db.GuildMemberDays.AsNoTracking().Where(d => d.UserId == p.Id).SumAsync(d => (int)d.RaidsUsed));
                    Assert.Equal(raids.Count(r => r.UserId == p.Id), used);
                }
                var accepted = results.Count(r => r.Status == HttpStatusCode.Accepted);
                Assert.Equal(raids.Count, accepted);
                // Người nhận thưởng = mọi người đã đánh boss cũ (và còn trong bang).
                var claimants = await api.WithDbAsync(db => db.GuildClaimables.AsNoTracking().Where(c => c.SourceId == first.Id).Select(c => c.UserId).ToListAsync());
                Assert.Equal(raids.Where(r => r.BossId == first.Id).Select(r => r.UserId).Distinct().Order(), claimants.Order());
            }
            finally { foreach (var p in players) await p.DisposeAsync(); }
        }
    }

    [Fact]
    public async Task Ha_boss_song_song_voi_nhan_thuong_cho_nhan_khong_deadlock_va_so_du_dung_lap_10_lan()
    {
        await using var killer = await NewUnlockedAsync(api);
        await using var claimer = await NewUnlockedAsync(api);
        var previous = Guid.Empty;
        for (var round = 0; round < 10; round++)
        {
            if (previous != Guid.Empty) await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == previous).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.GuildClaimables.Where(c => c.UserId == claimer.Id || c.UserId == killer.Id).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.GuildMemberDays.Where(d => d.UserId == killer.Id || d.UserId == claimer.Id).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.GuildPlayers.Where(p => p.UserId == killer.Id || p.UserId == claimer.Id).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, 0)));
            var gid = previous = await SeedGuildAsync(api, new SeedMember(killer.Id, GuildRoles.Leader), new SeedMember(claimer.Id));
            await SetBossHpAsync(api, gid, 1, hpMax: 1);
            var claimId = Guid.NewGuid();
            await api.WithDbAsync(async db =>
            {
                db.GuildClaimables.Add(new GuildClaimableEntity
                {
                    Id = claimId, UserId = claimer.Id, GuildId = gid, SourceId = Guid.NewGuid(), Contribution = 50, Materials = 100, Data = "{}",
                    CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(7),
                });
                await db.SaveChangesAsync();
            });
            var results = await RaceAsync(() => RawRaidAsync(killer), () => claimer.PostAsync($"/api/guild/claimables/{claimId}/claim"));
            Assert.Equal(HttpStatusCode.Accepted, results[0].Status);
            Assert.Equal(HttpStatusCode.Accepted, results[1].Status);
            // `claimer` không đánh lượt nào ⇒ không có thưởng hạ boss mới; số dư CH = đúng một lần nhận 50; thưởng cũ đã nhận đúng một lần.
            Assert.Equal(50, (await PlayerRowAsync(api, claimer.Id))!.Contribution);
            Assert.Single(await ClaimablesOfAsync(api, claimer.Id));
            Assert.NotNull((await ClaimablesOfAsync(api, claimer.Id))[0].ClaimedAt);
            Assert.Equal(1, await api.WithDbAsync(db => db.GuildBosses.CountAsync(b => b.GuildId == gid && b.Status == GuildBossStatus.Alive)));
            Assert.Single(await ClaimablesOfAsync(api, killer.Id));
        }
    }

    [Fact]
    public async Task Nhan_cung_mot_thuong_cho_nhan_hai_lan_song_song_chi_cap_mot_lan()
    {
        await using var p = await NewUnlockedAsync(api);
        var claimId = Guid.NewGuid();
        await api.WithDbAsync(async db =>
        {
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = claimId, UserId = p.Id, SourceId = Guid.NewGuid(), Contribution = 50, Materials = 150, Data = "{}",
                CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(7),
            });
            await db.SaveChangesAsync();
        });
        var before = Materials(await p.SyncProfileAsync());
        var results = await RaceAsync(Enumerable.Range(0, 4).Select(_ => (Func<Task<ApiResult>>)(() => p.PostAsync($"/api/guild/claimables/{claimId}/claim"))).ToArray());
        Assert.Equal(1, results.Count(r => r.Status == HttpStatusCode.Accepted));
        Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => Assert.True(r.Code == "guildClaimGone", Describe(r)));
        Assert.Equal(before + 150, Materials(await p.SyncProfileAsync()));
        Assert.Equal(50, (await PlayerRowAsync(api, p.Id))!.Contribution);
        Assert.Single(await GuildLedgerAsync(api, p.Id));
    }

    // ═══ Nhiệm vụ + cửa hàng (A2, A4) ═══════════════════════════════════════════════════

    [Fact]
    public async Task Nhieu_nguoi_nhan_nhiem_vu_cung_luc_xp_bang_bang_tong_xp()
    {
        var players = new List<Player>();
        for (var i = 0; i < 8; i++) players.Add(await Player.CreateAsync(api));
        try
        {
            var gid = await SeedGuildAsync(api, null, players.Select((p, i) => new SeedMember(p.Id, i == 0 ? GuildRoles.Leader : GuildRoles.Member)).ToList());
            var day = TramCongHuong.Game.GuildClock.GameDate(DateTime.UtcNow);
            await api.WithDbAsync(async db =>
            {
                foreach (var p in players)
                    db.GuildMemberDays.Add(new GuildMemberDayEntity { UserId = p.Id, GameDay = day, StageWins = 3, ArenaWins = 2, DonationTier = "small", UpdatedAt = DateTime.UtcNow });
                await db.SaveChangesAsync();
            });
            var revision = (await GuildRowAsync(api, gid))!.Revision;
            // Mỗi người nhận q_campaign (30 XP) và q_donate (20 XP) — hai lệnh song song cùng người cũng phải tuần tự.
            var results = await RaceAsync(players.SelectMany(p => new[]
            {
                (Func<Task<ApiResult>>)(() => p.PostAsync("/api/guild/quests/q_campaign/claim")),
                () => p.PostAsync("/api/guild/quests/q_donate/claim"),
                () => p.PostAsync("/api/guild/quests/q_campaign/claim"),   // nhận trùng cùng lúc: đúng một cái thành công
            }).ToArray());
            Assert.Equal(players.Count * 2, results.Count(r => r.Status == HttpStatusCode.Accepted));
            Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => Assert.True(r.Code == "guildQuestClaimed", Describe(r)));
            var guild = (await GuildRowAsync(api, gid))!;
            Assert.Equal(players.Count * 50L, guild.Xp);   // q_campaign 30 XP + q_donate 20 XP mỗi người
            Assert.Equal(revision + players.Count * 2, guild.Revision);
            Assert.Equal(players.Count * 30L, (await MembersAsync(api, gid)).Sum(m => m.ContributionInGuild));   // q_campaign 20 CH + q_donate 10 CH mỗi người
        }
        finally { foreach (var p in players) await p.DisposeAsync(); }
    }

    [Fact]
    public async Task Mot_nguoi_mua_vuot_han_muc_song_song_chi_dung_han_muc_va_ch_khong_am()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var buyer = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(buyer.Id));
        await api.WithDbAsync(db => db.GuildPlayers.Where(p => p.UserId == buyer.Id).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, 1000)));
        var results = await RaceAsync(Enumerable.Range(0, 12).Select(_ => (Func<Task<ApiResult>>)(() => buyer.PostAsync("/api/guild/shop/shop_dv_s/buy"))).ToArray());
        Assert.Equal(7, results.Count(r => r.Status == HttpStatusCode.Accepted));
        Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => Assert.True(r.Code == "guildShopLimit", Describe(r)));
        Assert.Equal(1000 - 7 * 40, (await PlayerRowAsync(api, buyer.Id))!.Contribution);
        Assert.Equal(7, await api.WithDbAsync(db => db.GuildShopPurchases.Where(p => p.UserId == buyer.Id).SumAsync(p => (int)p.Count)));
        Assert.Equal(7, (await GuildLedgerAsync(api, buyer.Id)).Count);
        Assert.Equal(gid, (await MemberRowAsync(api, buyer.Id))!.GuildId);
    }

    [Fact]
    public async Task Mua_cua_hang_song_song_voi_bi_moi_roi_lap_15_lan_tuan_tu_va_nhat_quan()
    {
        await using var leader = await Player.CreateAsync(api);
        await using var buyer = await NewUnlockedAsync(api);
        var previous = Guid.Empty;
        var bought = 0;
        var kickedFirst = 0;
        for (var round = 0; round < 15; round++)
        {
            if (previous != Guid.Empty) await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == previous).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.GuildShopPurchases.Where(p => p.UserId == buyer.Id).ExecuteDeleteAsync());
            await api.WithDbAsync(db => db.RewardLedger.Where(l => l.UserId == buyer.Id && l.TxId.StartsWith("guild:shop:")).ExecuteDeleteAsync());
            var gid = previous = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(buyer.Id));
            await api.WithDbAsync(db => db.GuildPlayers.Where(p => p.UserId == buyer.Id).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, 100)));
            var results = await RaceAsync(() => buyer.PostAsync("/api/guild/shop/shop_dv_s/buy"), () => leader.PostAsync($"/api/guild/members/{buyer.Id}/kick"));
            var (buy, kick) = (results[0], results[1]);
            Assert.Equal(HttpStatusCode.Accepted, kick.Status);   // mua chỉ giữ FOR SHARE: kick luôn thành công (hoặc chờ), không bao giờ bị mua chặn mãi
            var contribution = (await PlayerRowAsync(api, buyer.Id))!.Contribution;
            var count = await api.WithDbAsync(db => db.GuildShopPurchases.Where(p => p.UserId == buyer.Id).SumAsync(p => (int)p.Count));
            if (buy.Status == HttpStatusCode.Accepted)
            {
                bought++;
                Assert.Equal((60, 1), (contribution, count));
            }
            else
            {
                // Kick trước → mua nhận 409 guildNotMember, không tốn gì.
                Assert.True(buy.Status == HttpStatusCode.Conflict && buy.Code == "guildNotMember", Describe(buy));
                kickedFirst++;
                Assert.Equal((100, 0), (contribution, count));
            }
            Assert.Null(await MemberRowAsync(api, buyer.Id));
            Assert.Equal(count, (await GuildLedgerAsync(api, buyer.Id)).Count(l => l.TxId.StartsWith("guild:shop:")));
            _ = gid;
        }
        Assert.Equal(15, bought + kickedFirst);
    }
}

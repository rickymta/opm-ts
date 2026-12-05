using System.Net;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Chặn kinh tế thưởng hạ boss (docs/DAC-TA-BANG-HOI.md 2.12): trần 4 thưởng có tài nguyên / người / tuần game, và thâm niên chống "nhảy bang".
/// Quy tắc: người nhận = thành viên hiện tại có ≥ 1 lượt đánh boss đó, VÀ (vào bang trước hoặc đúng lúc boss xuất hiện HOẶC đã đánh boss đó ở một ngày game
/// trước ngày kết liễu), VÀ chưa đủ 4 thưởng hạ boss có tài nguyên tạo trong tuần game của chính họ.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildKillRewardTests(ApiFixture api)
{
    private Task AddKillClaimablesAsync(Guid userId, int count, DateTime createdAt, int materials = 150) => api.WithDbAsync(async db =>
    {
        for (var i = 0; i < count; i++)
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = Guid.NewGuid(), UserId = userId, SourceId = Guid.NewGuid(), Materials = materials, Contribution = 50, Data = "{}",
                CreatedAt = createdAt, ExpiresAt = createdAt.AddDays(7),
            });
        await db.SaveChangesAsync();
    });

    private async Task<int> KillClaimablesOfBossAsync(Guid userId, Guid bossId) =>
        await api.WithDbAsync(db => db.GuildClaimables.CountAsync(c => c.UserId == userId && c.SourceId == bossId));

    [Fact]
    public async Task Tran_4_thuong_ha_boss_moi_nguoi_moi_tuan_vuot_tran_van_tinh_cho_bang_nhung_khong_co_thuong_moi()
    {
        await using var capped = await NewUnlockedAsync(api);
        await using var other = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(capped.Id, GuildRoles.Leader), new SeedMember(other.Id));
        await AddKillClaimablesAsync(capped.Id, 4, DateTime.UtcNow);                 // đã đủ 4 trong tuần game này
        await RaidAsync(other);
        var old = await AliveBossAsync(api, gid);
        await SetBossHpAsync(api, gid, 100);
        var view = await RaidAsync(capped);                                          // capped kết liễu

        // Lượt vẫn tính cho bang: boss gục, boss mới xuất hiện, người kết liễu được ghi, CH/XP của lượt vẫn cộng.
        var raid = Assert.Single(await RaidsOfAsync(api, capped.Id));
        Assert.True(raid.KilledBoss);
        Assert.True(raid.Contribution >= 5);
        var rows = await api.WithDbAsync(db => db.GuildBosses.AsNoTracking().Where(b => b.GuildId == gid).OrderBy(b => b.Cycle).ToListAsync());
        Assert.Equal((GuildBossStatus.Defeated, capped.Id), (rows[0].Status, rows[0].KillerId));
        Assert.Equal(2, rows[1].Cycle);
        Assert.Equal("gb_san_ho", Hall(view).At("boss", "bossId").GetString());
        Assert.Equal(capped.User.Username, Hall(view).At("boss", "lastDefeated", "killerName").GetString());
        Assert.Contains((await LogAsync(api, gid)).Select(l => l.Kind), k => k == "bossDefeated");
        Assert.Equal(raid.Contribution, (await MemberRowAsync(api, capped.Id))!.ContributionInGuild);
        // Nhưng KHÔNG có thưởng chờ nhận mới cho capped; người còn dưới trần thì có.
        Assert.Equal(0, await KillClaimablesOfBossAsync(capped.Id, old.Id));
        Assert.Equal(4, (await ClaimablesOfAsync(api, capped.Id)).Count);
        Assert.Equal(4, Personal(view).GetProperty("claimables").GetArrayLength());   // chỉ 4 thưởng cũ, không thêm
        Assert.Equal(1, await KillClaimablesOfBossAsync(other.Id, old.Id));
    }

    [Fact]
    public async Task Duoi_tran_van_nhan_va_thuong_cua_tuan_game_truoc_khong_tinh_vao_tran()
    {
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        await AddKillClaimablesAsync(a.Id, 3, DateTime.UtcNow);                       // 3 < 4: còn nhận được thưởng thứ 4
        await AddKillClaimablesAsync(b.Id, 10, DateTime.UtcNow.AddDays(-8));          // tuần trước: không tính
        await RaidAsync(b);
        var old = await AliveBossAsync(api, gid);
        await SetBossHpAsync(api, gid, 100);
        await RaidAsync(a);
        Assert.Equal(1, await KillClaimablesOfBossAsync(a.Id, old.Id));
        Assert.Equal(1, await KillClaimablesOfBossAsync(b.Id, old.Id));
    }

    [Fact]
    public async Task Thuong_co_tai_nguyen_moi_dem_vao_tran_tuan_dem_theo_tuan_game_cua_nguoi_nhan()
    {
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        // 4 thưởng ngay trước mốc đổi tuần hiện tại (= còn trong tuần này) vs ngay sau mốc tuần trước (tuần trước).
        var thisWeekStart = GameCalendar.NextWeeklyResetUtc(DateTime.UtcNow).AddDays(-7);
        await AddKillClaimablesAsync(a.Id, 4, thisWeekStart.AddSeconds(1));
        await AddKillClaimablesAsync(b.Id, 4, thisWeekStart.AddSeconds(-1));
        await RaidAsync(b);
        var old = await AliveBossAsync(api, gid);
        await SetBossHpAsync(api, gid, 100);
        await RaidAsync(a);
        Assert.Equal(0, await KillClaimablesOfBossAsync(a.Id, old.Id));              // đủ 4 trong tuần này
        Assert.Equal(1, await KillClaimablesOfBossAsync(b.Id, old.Id));              // 4 của tuần trước không tính
    }

    // ═══ Chống nhảy bang ═════════════════════════════════════════════════════════════════

    [Fact]
    public async Task Nhay_bang_vao_bang_co_boss_sap_chet_danh_mot_luot_ket_lieu_khong_nhan_thuong()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var veteran = await NewUnlockedAsync(api);
        await using var hopper = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(veteran.Id));
        await RaidAsync(veteran);                                                     // thành viên cũ đã đánh
        var old = await AliveBossAsync(api, gid);
        await SetBossHpAsync(api, gid, 100);                                          // boss sắp chết
        await JoinAsync(hopper, gid);                                                 // vào SAU khi boss xuất hiện
        var view = await RaidAsync(hopper);                                           // một lượt, kết liễu

        Assert.True((await RaidsOfAsync(api, hopper.Id)).Single().KilledBoss);        // kết liễu vẫn được ghi nhận…
        Assert.Equal(hopper.User.Username, Hall(view).At("boss", "lastDefeated", "killerName").GetString());
        Assert.Equal(0, await KillClaimablesOfBossAsync(hopper.Id, old.Id));          // …nhưng không có thưởng chờ nhận
        Assert.Equal(1, await KillClaimablesOfBossAsync(veteran.Id, old.Id));         // thành viên có thâm niên vẫn nhận
        Assert.Equal(0, await KillClaimablesOfBossAsync(leader.Id, old.Id));          // chưa đánh lượt nào → không nhận (luật cũ)
        Assert.Equal(0, Personal(view).GetProperty("claimables").GetArrayLength());
    }

    [Fact]
    public async Task Vao_bang_sau_khi_boss_xuat_hien_nhung_da_danh_boss_do_o_ngay_game_truoc_van_nhan_thuong()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var late = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader));
        var boss = await AliveBossAsync(api, gid);
        await JoinAsync(late, gid);                                                   // vào sau khi boss xuất hiện
        var yesterday = GuildClock.GameDate(DateTime.UtcNow).AddDays(-1);
        await api.WithDbAsync(async db =>
        {
            db.GuildRaids.Add(new GuildRaidEntity
            {
                Id = Guid.NewGuid(), GuildId = gid, BossId = boss.Id, UserId = late.Id, RequestId = Guid.NewGuid(), GameDay = yesterday, RaidIndex = 1, Seed = 1,
                Team = "{}", Outcome = "defeat", Reason = "alliesDefeated", Rounds = 3, Damage = 10, DamageRaw = 10, CreatedAt = DateTime.UtcNow.AddDays(-1),
            });
            await db.SaveChangesAsync();
        });
        await SetBossHpAsync(api, gid, 100);
        await RaidAsync(late);                                                        // đã gắn bó ≥ 1 ngày game → đủ thâm niên
        Assert.Equal(1, await KillClaimablesOfBossAsync(late.Id, boss.Id));
    }

    [Fact]
    public async Task Nguoi_lap_bang_va_thanh_vien_vao_truoc_boss_deu_du_tham_nien_ngay_lap_tuc()
    {
        await using var founder = await NewUnlockedAsync(api);
        var view = await CreateAsync(founder);                                        // joined_at = spawned_at của boss bậc 1
        var gid = GuildIdOf(view);
        var boss = await AliveBossAsync(api, gid);
        await SetBossHpAsync(api, gid, 100);
        await RaidAsync(founder);
        Assert.Equal(1, await KillClaimablesOfBossAsync(founder.Id, boss.Id));
        // Boss kế tiếp xuất hiện SAU mọi thành viên hiện tại: ai ở trong bang đều đủ thâm niên với nó.
        Assert.True((await AliveBossAsync(api, gid)).SpawnedAt >= (await MemberRowAsync(api, founder.Id))!.JoinedAt);
    }

    [Fact]
    public async Task Tran_va_tham_nien_cung_la_nhat_ky_hoat_dong_khong_lam_hong_thuong_hop_le_o_bang_tuan_tu()
    {
        // Hai kill liên tiếp của cùng một người trong tuần: cả hai đều có thưởng (2 < 4); thưởng thứ 5 thì không.
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(a.Id, GuildRoles.Leader), new SeedMember(b.Id));
        var created = new List<Guid>();
        for (var kill = 1; kill <= 6; kill++)
        {
            var boss = await AliveBossAsync(api, gid);
            await SetBossHpAsync(api, gid, 50);
            await api.WithDbAsync(db => db.GuildMemberDays.Where(d => d.UserId == a.Id).ExecuteDeleteAsync());   // lượt mới mỗi ngày (giả lập nhiều ngày)
            await api.WithDbAsync(db => db.GuildRaids.Where(r => r.UserId == a.Id).ExecuteDeleteAsync());
            await RaidAsync(a);
            if (await KillClaimablesOfBossAsync(a.Id, boss.Id) == 1) created.Add(boss.Id);
        }
        Assert.Equal(4, created.Count);                                                // đúng trần: 4 thưởng, kill thứ 5–6 không có
        Assert.Equal(4, (await ClaimablesOfAsync(api, a.Id)).Count);
        Assert.Equal(6, await api.WithDbAsync(db => db.GuildBosses.CountAsync(x => x.GuildId == gid && x.Status == GuildBossStatus.Defeated)));
    }
}

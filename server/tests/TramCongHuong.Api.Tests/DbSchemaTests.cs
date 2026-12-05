using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class DbSchemaTests(ApiFixture api)
{
    private static async Task<PostgresException> ExpectPgAsync(Func<Task> action)
    {
        var ex = await Assert.ThrowsAsync<DbUpdateException>(action);
        return Assert.IsType<PostgresException>(ex.InnerException);
    }

    private static BattleEntity NewBattle(Guid userId, string status) => new()
    {
        Id = Guid.NewGuid(), UserId = userId, Mode = "stage", ContentId = "z1s1", RunId = "r1",
        Status = status, State = "{}", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
    };

    private static RewardLedgerEntity NewLedger(Guid userId, string tx) => new()
    {
        UserId = userId, TxId = tx, CreatedAt = DateTime.UtcNow,
    };

    [Fact]
    public async Task Co_du_bang_va_lich_su_migration()
    {
        await using var conn = new NpgsqlConnection(api.ConnectionString);
        await conn.OpenAsync();
        var tables = new List<string>();
        await using (var cmd = new NpgsqlCommand("select table_name from information_schema.tables where table_schema = 'public'", conn))
        await using (var r = await cmd.ExecuteReaderAsync())
            while (await r.ReadAsync()) tables.Add(r.GetString(0));
        foreach (var t in new[] { "users", "profiles", "reward_ledger", "battles", "__EFMigrationsHistory" })
            Assert.Contains(t, tables);
        await using var count = new NpgsqlCommand("select count(*) from \"__EFMigrationsHistory\"", conn);
        Assert.True((long)(await count.ExecuteScalarAsync())! >= 1);
    }

    [Fact]
    public async Task So_thuong_trung_user_tx_bi_tu_choi_user_khac_thi_duoc()
    {
        using var a = await api.RegisterAsync();
        using var b = await api.RegisterAsync();
        const string tx = "stage:z1s1:first";
        await api.WithDbAsync(async db => { db.RewardLedger.Add(NewLedger(a.Id, tx)); await db.SaveChangesAsync(); });

        var pg = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.RewardLedger.Add(NewLedger(a.Id, tx)); await db.SaveChangesAsync(); }));
        Assert.Equal("23505", pg.SqlState);

        await api.WithDbAsync(async db => { db.RewardLedger.Add(NewLedger(b.Id, tx)); await db.SaveChangesAsync(); });
    }

    [Fact]
    public async Task Hai_tran_active_cung_user_bi_tu_choi()
    {
        using var u = await api.RegisterAsync();
        await api.WithDbAsync(async db => { db.Battles.Add(NewBattle(u.Id, "active")); await db.SaveChangesAsync(); });
        var pg = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.Battles.Add(NewBattle(u.Id, "active")); await db.SaveChangesAsync(); }));
        Assert.Equal("23505", pg.SqlState);
    }

    [Fact]
    public async Task Mot_active_va_nhieu_ended_thi_duoc()
    {
        using var u = await api.RegisterAsync();
        await api.WithDbAsync(async db =>
        {
            db.Battles.Add(NewBattle(u.Id, "active"));
            db.Battles.Add(NewBattle(u.Id, "finished"));
            db.Battles.Add(NewBattle(u.Id, "finished"));
            db.Battles.Add(NewBattle(u.Id, "finished"));
            await db.SaveChangesAsync();
        });
        Assert.Equal(4, await api.WithDbAsync(db => db.Battles.CountAsync(x => x.UserId == u.Id)));
    }

    [Fact]
    public async Task Hai_user_moi_nguoi_mot_tran_active_thi_duoc()
    {
        using var a = await api.RegisterAsync();
        using var b = await api.RegisterAsync();
        await api.WithDbAsync(async db =>
        {
            db.Battles.Add(NewBattle(a.Id, "active"));
            db.Battles.Add(NewBattle(b.Id, "active"));
            await db.SaveChangesAsync();
        });
    }

    [Fact]
    public async Task Status_la_bi_check_constraint_tu_choi()
    {
        using var u = await api.RegisterAsync();
        var pg = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.Battles.Add(NewBattle(u.Id, "xyz")); await db.SaveChangesAsync(); }));
        Assert.Equal("23514", pg.SqlState);
    }

    [Fact]
    public async Task Concurrency_token_ho_so_cai_luu_sau_nem_DbUpdateConcurrencyException()
    {
        using var u = await api.RegisterAsync();
        // Hồ sơ đã được tạo lúc đăng ký.

        await using var scope1 = api.Factory.Services.CreateAsyncScope();
        await using var scope2 = api.Factory.Services.CreateAsyncScope();
        var db1 = scope1.ServiceProvider.GetRequiredService<GameDbContext>();
        var db2 = scope2.ServiceProvider.GetRequiredService<GameDbContext>();
        var p1 = await db1.Profiles.SingleAsync(p => p.UserId == u.Id);
        var p2 = await db2.Profiles.SingleAsync(p => p.UserId == u.Id);

        p1.Data = "{\"a\":1}"; p1.Revision++;
        p2.Data = "{\"b\":2}"; p2.Revision++;
        await db1.SaveChangesAsync();
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }

    // ═══ Bang Hội (docs/DAC-TA-BANG-HOI.md 3.2 — một migration cho cả tính năng) ═══

    private static readonly string[] GuildTables =
        ["guilds", "guild_members", "guild_players", "guild_member_days", "guild_log", "guild_bosses", "guild_raids", "guild_claimables", "guild_shop_purchases"];

    private static readonly string[] GuildIndexes =
    [
        "ux_guilds_name_key", "ix_guilds_directory", "ux_guild_members_one_leader", "ix_guild_members_guild", "ix_guild_member_days_day",
        "ix_guild_log_guild_id", "ux_guild_bosses_one_alive", "ix_guild_bosses_guild_cycle", "ux_guild_raids_request", "ux_guild_raids_user_day_index",
        "ix_guild_raids_guild_day", "ix_guild_raids_boss_user", "ux_guild_claimables_source", "ix_guild_claimables_open",
    ];

    private static readonly string[] GuildChecks =
    [
        "ck_guilds_xp", "ck_guilds_member_count", "ck_guild_members_role", "ck_guild_players_contribution", "ck_guild_log_kind", "ck_guild_bosses_hp",
    ];

    private async Task<List<string>> SqlStringsAsync(string sql)
    {
        await using var conn = new NpgsqlConnection(api.ConnectionString);
        await conn.OpenAsync();
        var list = new List<string>();
        await using var cmd = new NpgsqlCommand(sql, conn);
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync()) list.Add(r.GetString(0));
        return list;
    }

    [Fact]
    public async Task Bang_hoi_co_du_chin_bang_index_va_check()
    {
        var tables = await SqlStringsAsync("select table_name from information_schema.tables where table_schema = 'public'");
        foreach (var t in GuildTables) Assert.Contains(t, tables);
        var indexes = await SqlStringsAsync("select indexname from pg_indexes where schemaname = 'public'");
        foreach (var i in GuildIndexes) Assert.Contains(i, indexes);
        var checks = await SqlStringsAsync("select conname from pg_constraint where contype = 'c'");
        foreach (var c in GuildChecks) Assert.Contains(c, checks);
        var migrations = await SqlStringsAsync("select \"MigrationId\" from \"__EFMigrationsHistory\"");
        Assert.Contains("20261201090000_Guilds", migrations);
        // Index duy nhất có điều kiện đúng điều kiện.
        var defs = await SqlStringsAsync("select indexdef from pg_indexes where indexname in ('ux_guild_members_one_leader','ux_guild_bosses_one_alive','ix_guild_claimables_open')");
        Assert.Contains(defs, d => d.Contains("UNIQUE") && d.Contains("(guild_id)") && d.Contains("'leader'"));
        Assert.Contains(defs, d => d.Contains("UNIQUE") && d.Contains("(guild_id)") && d.Contains("'alive'"));
        Assert.Contains(defs, d => d.Contains("claimed_at IS NULL"));
    }

    [Fact]
    public async Task Mo_hinh_EF_khop_migration_khong_con_thay_doi_cho_xu_ly()
    {
        // Áp migration lên DB trống đã làm ở khởi động fixture; ở đây so với mô hình hiện tại (không cần `migrations add` thêm).
        var pending = await api.WithDbAsync(db => Task.FromResult(db.Database.HasPendingModelChanges()));
        Assert.False(pending, "Mô hình EF lệch migration/snapshot — chạy `dotnet ef migrations add` lại cho khớp.");
        var notApplied = await api.WithDbAsync(async db => (await db.Database.GetPendingMigrationsAsync()).ToList());
        Assert.Empty(notApplied);
    }

    private static GuildEntity NewGuild(string key, long xp = 0, int members = 1) => new()
    {
        Id = Guid.NewGuid(), Name = key, NameKey = key, EmblemId = "neo", Revision = 1, Xp = xp, MemberCount = members,
        CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
    };

    private static string Key() => "k" + Guid.NewGuid().ToString("N")[..12];

    [Fact]
    public async Task Khoa_ten_bang_trung_bi_tu_choi_va_giai_phong_khi_xoa_bang()
    {
        var key = Key();
        var first = NewGuild(key);
        await api.WithDbAsync(async db => { db.Guilds.Add(first); await db.SaveChangesAsync(); });
        var pg = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.Guilds.Add(NewGuild(key)); await db.SaveChangesAsync(); }));
        Assert.Equal("23505", pg.SqlState);
        Assert.Equal(GameDbContext.GuildNameIndex, pg.ConstraintName);
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == first.Id).ExecuteDeleteAsync());
        await api.WithDbAsync(async db => { db.Guilds.Add(NewGuild(key)); await db.SaveChangesAsync(); });   // tên được giải phóng
    }

    [Fact]
    public async Task Check_constraint_bang_xp_am_member_count_vai_tro_loai_nhat_ky_ch_hp()
    {
        var g = NewGuild(Key());
        await api.WithDbAsync(async db => { db.Guilds.Add(g); await db.SaveChangesAsync(); });
        using var u = await api.RegisterAsync();

        static void Is23514(PostgresException pg, string constraint) { Assert.Equal("23514", pg.SqlState); Assert.Equal(constraint, pg.ConstraintName); }
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db => { db.Guilds.Add(NewGuild(Key(), xp: -1)); await db.SaveChangesAsync(); })), "ck_guilds_xp");
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db => { db.Guilds.Add(NewGuild(Key(), members: 31)); await db.SaveChangesAsync(); })), "ck_guilds_member_count");
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db =>
        {
            db.GuildMembers.Add(new GuildMemberEntity { UserId = u.Id, GuildId = g.Id, Role = "boss", JoinedAt = DateTime.UtcNow, LastActiveAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        })), "ck_guild_members_role");
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db =>
        {
            db.GuildLog.Add(new GuildLogEntity { GuildId = g.Id, Kind = "khongCo", CreatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        })), "ck_guild_log_kind");
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db =>
        {
            db.GuildPlayers.Add(new GuildPlayerEntity { UserId = u.Id, Contribution = 1_000_000_000, Revision = 1, UpdatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        })), "ck_guild_players_contribution");
        Is23514(await ExpectPgAsync(() => api.WithDbAsync(async db =>
        {
            db.GuildBosses.Add(new GuildBossEntity { Id = Guid.NewGuid(), GuildId = g.Id, Cycle = 1, Tier = 1, BossDefId = "gb_ham_sat", HpMax = 100, HpLeft = 101,
                Status = GuildBossStatus.Alive, SpawnedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        })), "ck_guild_bosses_hp");
    }

    [Fact]
    public async Task Xoa_bang_cascade_thanh_vien_nhat_ky_boss_luot_danh_va_thuong_cho_nhan_giu_lai_guild_id_null()
    {
        using var u = await api.RegisterAsync();
        var g = NewGuild(Key());
        var boss = new GuildBossEntity { Id = Guid.NewGuid(), GuildId = g.Id, Cycle = 1, Tier = 1, BossDefId = "gb_ham_sat", HpMax = 100, HpLeft = 100,
            Status = GuildBossStatus.Alive, SpawnedAt = DateTime.UtcNow };
        var claimId = Guid.NewGuid();
        await api.WithDbAsync(async db =>
        {
            db.Guilds.Add(g);
            db.GuildMembers.Add(new GuildMemberEntity { UserId = u.Id, GuildId = g.Id, Role = GuildRoles.Leader, JoinedAt = DateTime.UtcNow, LastActiveAt = DateTime.UtcNow });
            db.GuildLog.Add(new GuildLogEntity { GuildId = g.Id, Kind = "created", CreatedAt = DateTime.UtcNow });
            db.GuildBosses.Add(boss);
            db.GuildRaids.Add(new GuildRaidEntity
            {
                Id = Guid.NewGuid(), GuildId = g.Id, BossId = boss.Id, UserId = u.Id, RequestId = Guid.NewGuid(), GameDay = new DateOnly(2026, 12, 1), RaidIndex = 1,
                Seed = 1, Team = "{}", Outcome = "defeat", Reason = "alliesDefeated", Rounds = 3, CreatedAt = DateTime.UtcNow,
            });
            db.GuildClaimables.Add(new GuildClaimableEntity
            {
                Id = claimId, UserId = u.Id, GuildId = g.Id, SourceId = boss.Id, Data = "{}", CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(7),
            });
            await db.SaveChangesAsync();
        });

        await api.WithDbAsync(db => db.Guilds.Where(x => x.Id == g.Id).ExecuteDeleteAsync());
        await api.WithDbAsync(async db =>
        {
            Assert.Equal(0, await db.GuildMembers.CountAsync(m => m.GuildId == g.Id));
            Assert.Equal(0, await db.GuildLog.CountAsync(l => l.GuildId == g.Id));
            Assert.Equal(0, await db.GuildBosses.CountAsync(b => b.GuildId == g.Id));
            Assert.Equal(0, await db.GuildRaids.CountAsync(r => r.GuildId == g.Id));
            var claim = await db.GuildClaimables.AsNoTracking().SingleAsync(c => c.Id == claimId);
            Assert.Null(claim.GuildId);   // thưởng chờ nhận vẫn giữ
        });
    }

    [Fact]
    public async Task Luot_danh_yeu_cau_request_va_chi_so_luot_trong_ngay_duy_nhat_va_thuong_cho_nhan_duy_nhat_theo_nguon()
    {
        using var u = await api.RegisterAsync();
        var g = NewGuild(Key());
        var boss = new GuildBossEntity { Id = Guid.NewGuid(), GuildId = g.Id, Cycle = 1, Tier = 1, BossDefId = "gb_ham_sat", HpMax = 100, HpLeft = 100,
            Status = GuildBossStatus.Alive, SpawnedAt = DateTime.UtcNow };
        var request = Guid.NewGuid();
        GuildRaidEntity Raid(Guid req, short index) => new()
        {
            Id = Guid.NewGuid(), GuildId = g.Id, BossId = boss.Id, UserId = u.Id, RequestId = req, GameDay = new DateOnly(2026, 12, 1), RaidIndex = index,
            Seed = 1, Team = "{}", Outcome = "defeat", Reason = "alliesDefeated", Rounds = 3, CreatedAt = DateTime.UtcNow,
        };
        await api.WithDbAsync(async db => { db.Guilds.Add(g); db.GuildBosses.Add(boss); db.GuildRaids.Add(Raid(request, 1)); await db.SaveChangesAsync(); });
        var sameRequest = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.GuildRaids.Add(Raid(request, 2)); await db.SaveChangesAsync(); }));
        Assert.Equal(GameDbContext.GuildRaidRequestIndex, sameRequest.ConstraintName);
        var sameIndex = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.GuildRaids.Add(Raid(Guid.NewGuid(), 1)); await db.SaveChangesAsync(); }));
        Assert.Equal(GameDbContext.GuildRaidUserDayIndex, sameIndex.ConstraintName);

        GuildClaimableEntity Claim() => new()
        {
            Id = Guid.NewGuid(), UserId = u.Id, GuildId = g.Id, SourceId = boss.Id, Data = "{}", CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(7),
        };
        await api.WithDbAsync(async db => { db.GuildClaimables.Add(Claim()); await db.SaveChangesAsync(); });
        var dup = await ExpectPgAsync(() => api.WithDbAsync(async db => { db.GuildClaimables.Add(Claim()); await db.SaveChangesAsync(); }));
        Assert.Equal(GameDbContext.GuildClaimSourceIndex, dup.ConstraintName);
    }
}

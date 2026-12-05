using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace TramCongHuong.Api.Data;

public sealed class GameDbContext(DbContextOptions<GameDbContext> options) : DbContext(options)
{
    public const string OneActiveBattleIndex = "ux_battles_one_active_per_user";
    public const string LedgerUniqueIndex = "ux_reward_ledger_user_tx";
    public const string UsernameUniqueIndex = "ux_users_username_normalized";
    public const string GuildNameIndex = "ux_guilds_name_key";
    public const string GuildOneLeaderIndex = "ux_guild_members_one_leader";
    public const string GuildOneAliveBossIndex = "ux_guild_bosses_one_alive";
    public const string GuildRaidRequestIndex = "ux_guild_raids_request";
    public const string GuildRaidUserDayIndex = "ux_guild_raids_user_day_index";
    public const string GuildClaimSourceIndex = "ux_guild_claimables_source";
    /// <summary>Khoá chính của `guild_members` (một người tối đa một bang).</summary>
    public const string GuildMemberPrimaryKey = "pk_guild_members";

    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<ProfileEntity> Profiles => Set<ProfileEntity>();
    public DbSet<RewardLedgerEntity> RewardLedger => Set<RewardLedgerEntity>();
    public DbSet<BattleEntity> Battles => Set<BattleEntity>();
    public DbSet<ProfileBackupEntity> ProfileBackups => Set<ProfileBackupEntity>();
    public DbSet<GuildEntity> Guilds => Set<GuildEntity>();
    public DbSet<GuildMemberEntity> GuildMembers => Set<GuildMemberEntity>();
    public DbSet<GuildPlayerEntity> GuildPlayers => Set<GuildPlayerEntity>();
    public DbSet<GuildMemberDayEntity> GuildMemberDays => Set<GuildMemberDayEntity>();
    public DbSet<GuildLogEntity> GuildLog => Set<GuildLogEntity>();
    public DbSet<GuildBossEntity> GuildBosses => Set<GuildBossEntity>();
    public DbSet<GuildRaidEntity> GuildRaids => Set<GuildRaidEntity>();
    public DbSet<GuildClaimableEntity> GuildClaimables => Set<GuildClaimableEntity>();
    public DbSet<GuildShopPurchaseEntity> GuildShopPurchases => Set<GuildShopPurchaseEntity>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<UserEntity>(e =>
        {
            e.ToTable("users");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.Username).HasColumnName("username").HasMaxLength(20).IsRequired();
            e.Property(x => x.UsernameNormalized).HasColumnName("username_normalized").HasMaxLength(20).IsRequired();
            e.Property(x => x.PasswordHash).HasColumnName("password_hash").IsRequired();
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.HasIndex(x => x.UsernameNormalized).IsUnique().HasDatabaseName(UsernameUniqueIndex);
        });

        b.Entity<ProfileEntity>(e =>
        {
            e.ToTable("profiles");
            e.HasKey(x => x.UserId);
            e.Property(x => x.UserId).HasColumnName("user_id").ValueGeneratedNever();
            e.Property(x => x.Version).HasColumnName("version");
            e.Property(x => x.Data).HasColumnName("data").HasColumnType("jsonb").IsRequired();
            e.Property(x => x.Revision).HasColumnName("revision").IsConcurrencyToken();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.HasOne<UserEntity>().WithOne().HasForeignKey<ProfileEntity>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<RewardLedgerEntity>(e =>
        {
            e.ToTable("reward_ledger");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").UseIdentityAlwaysColumn();
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.TxId).HasColumnName("tx_id").HasMaxLength(128).IsRequired();
            e.Property(x => x.BattleId).HasColumnName("battle_id");
            e.Property(x => x.Payload).HasColumnName("payload").HasColumnType("jsonb");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.HasIndex(x => new { x.UserId, x.TxId }).IsUnique().HasDatabaseName(LedgerUniqueIndex);
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProfileBackupEntity>(e =>
        {
            e.ToTable("profile_backups");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").UseIdentityAlwaysColumn();
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(32).IsRequired();
            e.Property(x => x.ProfileVersion).HasColumnName("profile_version");
            e.Property(x => x.ProfileRevision).HasColumnName("profile_revision");
            e.Property(x => x.Data).HasColumnName("data").HasColumnType("text").IsRequired();
            e.Property(x => x.Ledger).HasColumnName("ledger").HasColumnType("jsonb").IsRequired();
            e.Property(x => x.AbandonedBattleId).HasColumnName("abandoned_battle_id");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.HasIndex(x => new { x.UserId, x.CreatedAt }).HasDatabaseName("ix_profile_backups_user_created");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<BattleEntity>(e =>
        {
            e.ToTable("battles", t => t.HasCheckConstraint("ck_battles_status", "status in ('active', 'finished', 'forfeited', 'abandoned')"));
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.Mode).HasColumnName("mode").HasMaxLength(16).IsRequired();
            e.Property(x => x.ContentId).HasColumnName("content_id").HasMaxLength(64).IsRequired();
            e.Property(x => x.RunId).HasColumnName("run_id").HasMaxLength(32).IsRequired();
            e.Property(x => x.Seq).HasColumnName("seq").IsConcurrencyToken();
            e.Property(x => x.Status).HasColumnName("status").HasMaxLength(16).IsRequired();
            e.Property(x => x.State).HasColumnName("state").HasColumnType("jsonb").IsRequired();
            e.Property(x => x.Report).HasColumnName("report").HasColumnType("jsonb");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.Property(x => x.EndedAt).HasColumnName("ended_at");
            // Chỉ MỘT trận active mỗi user.
            e.HasIndex(x => x.UserId).IsUnique().HasFilter("status = 'active'").HasDatabaseName(OneActiveBattleIndex);
            e.HasIndex(x => new { x.UserId, x.CreatedAt }).HasDatabaseName("ix_battles_user_created");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        ConfigureGuilds(b);
    }

    /// <summary>Chín bảng Bang Hội (docs/DAC-TA-BANG-HOI.md 3.2).</summary>
    private static void ConfigureGuilds(ModelBuilder b)
    {
        b.Entity<GuildEntity>(e =>
        {
            e.ToTable("guilds", t =>
            {
                t.HasCheckConstraint("ck_guilds_xp", "xp >= 0");
                t.HasCheckConstraint("ck_guilds_member_count", "member_count between 0 and 30");
            });
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.Name).HasColumnName("name").HasMaxLength(16).IsRequired();
            e.Property(x => x.NameKey).HasColumnName("name_key").HasMaxLength(16).IsRequired();
            e.Property(x => x.EmblemId).HasColumnName("emblem_id").HasMaxLength(16).IsRequired();
            e.Property(x => x.Motto).HasColumnName("motto").HasMaxLength(60).IsRequired().HasDefaultValue("");
            e.Property(x => x.Notice).HasColumnName("notice").HasMaxLength(300).IsRequired().HasDefaultValue("");
            e.Property(x => x.NoticeEditedAt).HasColumnName("notice_edited_at");
            e.Property(x => x.NoticeEditedBy).HasColumnName("notice_edited_by");
            e.Property(x => x.Open).HasColumnName("open").HasDefaultValue(true);
            e.Property(x => x.Xp).HasColumnName("xp");
            e.Property(x => x.MemberCount).HasColumnName("member_count");
            e.Property(x => x.Revision).HasColumnName("revision").IsConcurrencyToken();
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.HasIndex(x => x.NameKey).IsUnique().HasDatabaseName(GuildNameIndex);
            e.HasIndex(x => new { x.Open, x.Xp, x.MemberCount, x.CreatedAt }).IsDescending(true, true, true, false).HasDatabaseName("ix_guilds_directory");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.NoticeEditedBy).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<GuildMemberEntity>(e =>
        {
            e.ToTable("guild_members", t => t.HasCheckConstraint("ck_guild_members_role", "role in ('leader','officer','member')"));
            e.HasKey(x => x.UserId).HasName(GuildMemberPrimaryKey);
            e.Property(x => x.UserId).HasColumnName("user_id").ValueGeneratedNever();
            e.Property(x => x.GuildId).HasColumnName("guild_id");
            e.Property(x => x.Role).HasColumnName("role").HasMaxLength(8).IsRequired();
            e.Property(x => x.JoinedAt).HasColumnName("joined_at");
            e.Property(x => x.LastActiveAt).HasColumnName("last_active_at");
            e.Property(x => x.ContributionInGuild).HasColumnName("contribution_in_guild");
            e.HasIndex(x => new { x.GuildId, x.Role }).HasDatabaseName("ix_guild_members_guild");
            e.HasIndex(x => x.GuildId).IsUnique().HasFilter("role = 'leader'").HasDatabaseName(GuildOneLeaderIndex);
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<GuildEntity>().WithMany().HasForeignKey(x => x.GuildId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildPlayerEntity>(e =>
        {
            e.ToTable("guild_players", t => t.HasCheckConstraint("ck_guild_players_contribution", "contribution between 0 and 999999999"));
            e.HasKey(x => x.UserId);
            e.Property(x => x.UserId).HasColumnName("user_id").ValueGeneratedNever();
            e.Property(x => x.Contribution).HasColumnName("contribution");
            e.Property(x => x.JoinCooldownUntil).HasColumnName("join_cooldown_until");
            e.Property(x => x.Revision).HasColumnName("revision").HasDefaultValue(1L).IsConcurrencyToken();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildMemberDayEntity>(e =>
        {
            e.ToTable("guild_member_days", t =>
            {
                t.HasCheckConstraint("ck_guild_member_days_counters",
                    "stage_wins between 0 and 999 and arena_wins between 0 and 999 and challenge_clears between 0 and 999");
                t.HasCheckConstraint("ck_guild_member_days_tier", "donation_tier is null or donation_tier in ('small','medium','large')");
                t.HasCheckConstraint("ck_guild_member_days_raids", "raids_used between 0 and 20");
                t.HasCheckConstraint("ck_guild_member_days_mask", "claimed_mask >= 0");
            });
            e.HasKey(x => new { x.UserId, x.GameDay });
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.GameDay).HasColumnName("game_day");
            e.Property(x => x.StageWins).HasColumnName("stage_wins");
            e.Property(x => x.ArenaWins).HasColumnName("arena_wins");
            e.Property(x => x.ChallengeClears).HasColumnName("challenge_clears");
            e.Property(x => x.DonationTier).HasColumnName("donation_tier").HasMaxLength(8);
            e.Property(x => x.RaidsUsed).HasColumnName("raids_used");
            e.Property(x => x.ClaimedMask).HasColumnName("claimed_mask");
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.HasIndex(x => x.GameDay).HasDatabaseName("ix_guild_member_days_day");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildLogEntity>(e =>
        {
            e.ToTable("guild_log", t => t.HasCheckConstraint("ck_guild_log_kind",
                "kind in ('created','joined','left','kicked','promoted','demoted','leaderTransferred','noticeEdited','settingsChanged','donated','levelUp','bossDefeated','bossSpawned')"));
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").UseIdentityAlwaysColumn();
            e.Property(x => x.GuildId).HasColumnName("guild_id");
            e.Property(x => x.Kind).HasColumnName("kind").HasMaxLength(24).IsRequired();
            e.Property(x => x.ActorId).HasColumnName("actor_id");
            e.Property(x => x.TargetId).HasColumnName("target_id");
            e.Property(x => x.ActorName).HasColumnName("actor_name").HasMaxLength(20);
            e.Property(x => x.TargetName).HasColumnName("target_name").HasMaxLength(20);
            e.Property(x => x.Data).HasColumnName("data").HasColumnType("jsonb");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.HasIndex(x => new { x.GuildId, x.Id }).IsDescending(false, true).HasDatabaseName("ix_guild_log_guild_id");
            e.HasOne<GuildEntity>().WithMany().HasForeignKey(x => x.GuildId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildBossEntity>(e =>
        {
            e.ToTable("guild_bosses", t =>
            {
                t.HasCheckConstraint("ck_guild_bosses_cycle", "cycle >= 1");
                t.HasCheckConstraint("ck_guild_bosses_tier", "tier >= 1");
                t.HasCheckConstraint("ck_guild_bosses_hp_max", "hp_max > 0");
                t.HasCheckConstraint("ck_guild_bosses_hp", "hp_left between 0 and hp_max");
                t.HasCheckConstraint("ck_guild_bosses_status", "status in ('alive','defeated')");
            });
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.GuildId).HasColumnName("guild_id");
            e.Property(x => x.Cycle).HasColumnName("cycle");
            e.Property(x => x.Tier).HasColumnName("tier");
            e.Property(x => x.BossDefId).HasColumnName("boss_def_id").HasMaxLength(32).IsRequired();
            e.Property(x => x.HpMax).HasColumnName("hp_max");
            e.Property(x => x.HpLeft).HasColumnName("hp_left");
            e.Property(x => x.Status).HasColumnName("status").HasMaxLength(10).IsRequired();
            e.Property(x => x.SpawnedAt).HasColumnName("spawned_at");
            e.Property(x => x.DefeatedAt).HasColumnName("defeated_at");
            e.Property(x => x.KillerId).HasColumnName("killer_id");
            e.Property(x => x.KillerName).HasColumnName("killer_name").HasMaxLength(20);
            e.HasIndex(x => x.GuildId).IsUnique().HasFilter("status = 'alive'").HasDatabaseName(GuildOneAliveBossIndex);
            e.HasIndex(x => new { x.GuildId, x.Cycle }).IsDescending(false, true).HasDatabaseName("ix_guild_bosses_guild_cycle");
            e.HasOne<GuildEntity>().WithMany().HasForeignKey(x => x.GuildId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildRaidEntity>(e =>
        {
            e.ToTable("guild_raids", t =>
            {
                t.HasCheckConstraint("ck_guild_raids_index", "raid_index between 1 and 20");
                t.HasCheckConstraint("ck_guild_raids_damage", "damage_raw >= 0 and damage >= 0");
                t.HasCheckConstraint("ck_guild_raids_outcome", "outcome in ('victory','defeat','draw')");
            });
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.GuildId).HasColumnName("guild_id");
            e.Property(x => x.BossId).HasColumnName("boss_id");
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.RequestId).HasColumnName("request_id");
            e.Property(x => x.GameDay).HasColumnName("game_day");
            e.Property(x => x.RaidIndex).HasColumnName("raid_index");
            e.Property(x => x.Seed).HasColumnName("seed");
            e.Property(x => x.Team).HasColumnName("team").HasColumnType("jsonb").IsRequired();
            e.Property(x => x.DamageRaw).HasColumnName("damage_raw");
            e.Property(x => x.Damage).HasColumnName("damage");
            e.Property(x => x.Outcome).HasColumnName("outcome").HasMaxLength(8).IsRequired();
            e.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(16).IsRequired();
            e.Property(x => x.Rounds).HasColumnName("rounds");
            e.Property(x => x.Contribution).HasColumnName("contribution");
            e.Property(x => x.KilledBoss).HasColumnName("killed_boss");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.HasIndex(x => new { x.UserId, x.RequestId }).IsUnique().HasDatabaseName(GuildRaidRequestIndex);
            e.HasIndex(x => new { x.UserId, x.GameDay, x.RaidIndex }).IsUnique().HasDatabaseName(GuildRaidUserDayIndex);
            e.HasIndex(x => new { x.GuildId, x.GameDay }).HasDatabaseName("ix_guild_raids_guild_day");
            e.HasIndex(x => new { x.BossId, x.UserId }).HasDatabaseName("ix_guild_raids_boss_user");
            e.HasOne<GuildEntity>().WithMany().HasForeignKey(x => x.GuildId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<GuildBossEntity>().WithMany().HasForeignKey(x => x.BossId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<GuildClaimableEntity>(e =>
        {
            e.ToTable("guild_claimables", t =>
            {
                t.HasCheckConstraint("ck_guild_claimables_source", "source in ('bossKill')");
                t.HasCheckConstraint("ck_guild_claimables_amounts", "contribution >= 0 and materials >= 0 and tokens >= 0");
            });
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.GuildId).HasColumnName("guild_id");
            e.Property(x => x.Source).HasColumnName("source").HasMaxLength(16).IsRequired();
            e.Property(x => x.SourceId).HasColumnName("source_id");
            e.Property(x => x.Contribution).HasColumnName("contribution");
            e.Property(x => x.Materials).HasColumnName("materials");
            e.Property(x => x.Tokens).HasColumnName("tokens");
            e.Property(x => x.Data).HasColumnName("data").HasColumnType("jsonb").IsRequired();
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.Property(x => x.ExpiresAt).HasColumnName("expires_at");
            e.Property(x => x.ClaimedAt).HasColumnName("claimed_at");
            e.HasIndex(x => new { x.UserId, x.Source, x.SourceId }).IsUnique().HasDatabaseName(GuildClaimSourceIndex);
            e.HasIndex(x => x.UserId).HasFilter("claimed_at IS NULL").HasDatabaseName("ix_guild_claimables_open");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<GuildEntity>().WithMany().HasForeignKey(x => x.GuildId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<GuildShopPurchaseEntity>(e =>
        {
            e.ToTable("guild_shop_purchases", t => t.HasCheckConstraint("ck_guild_shop_purchases_count", "count >= 1"));
            e.HasKey(x => new { x.UserId, x.GameWeek, x.OfferId });
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.GameWeek).HasColumnName("game_week").HasMaxLength(8).IsRequired();
            e.Property(x => x.OfferId).HasColumnName("offer_id").HasMaxLength(16).IsRequired();
            e.Property(x => x.Count).HasColumnName("count");
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            e.HasOne<UserEntity>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

/// <summary>Cho `dotnet ef migrations …` (không khởi động cả ứng dụng). Mặc định trỏ PostgreSQL của docker-compose.yml.</summary>
public sealed class GameDbContextDesignFactory : IDesignTimeDbContextFactory<GameDbContext>
{
    public GameDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("ConnectionStrings__Default")
            ?? "Host=127.0.0.1;Port=5442;Database=tram_cong_huong;Username=tch_dev;Password=tch_dev_local_only";
        return new GameDbContext(new DbContextOptionsBuilder<GameDbContext>().UseNpgsql(cs).Options);
    }
}

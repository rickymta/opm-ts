using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace TramCongHuong.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class Guilds : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "guild_member_days",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    game_day = table.Column<DateOnly>(type: "date", nullable: false),
                    stage_wins = table.Column<short>(type: "smallint", nullable: false),
                    arena_wins = table.Column<short>(type: "smallint", nullable: false),
                    challenge_clears = table.Column<short>(type: "smallint", nullable: false),
                    donation_tier = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: true),
                    raids_used = table.Column<short>(type: "smallint", nullable: false),
                    claimed_mask = table.Column<int>(type: "integer", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_member_days", x => new { x.user_id, x.game_day });
                    table.CheckConstraint("ck_guild_member_days_counters", "stage_wins between 0 and 999 and arena_wins between 0 and 999 and challenge_clears between 0 and 999");
                    table.CheckConstraint("ck_guild_member_days_mask", "claimed_mask >= 0");
                    table.CheckConstraint("ck_guild_member_days_raids", "raids_used between 0 and 20");
                    table.CheckConstraint("ck_guild_member_days_tier", "donation_tier is null or donation_tier in ('small','medium','large')");
                    table.ForeignKey(
                        name: "FK_guild_member_days_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_players",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    contribution = table.Column<int>(type: "integer", nullable: false),
                    join_cooldown_until = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    revision = table.Column<long>(type: "bigint", nullable: false, defaultValue: 1L),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_players", x => x.user_id);
                    table.CheckConstraint("ck_guild_players_contribution", "contribution between 0 and 999999999");
                    table.ForeignKey(
                        name: "FK_guild_players_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_shop_purchases",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    game_week = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    offer_id = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    count = table.Column<short>(type: "smallint", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_shop_purchases", x => new { x.user_id, x.game_week, x.offer_id });
                    table.CheckConstraint("ck_guild_shop_purchases_count", "count >= 1");
                    table.ForeignKey(
                        name: "FK_guild_shop_purchases_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guilds",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    name_key = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    emblem_id = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    motto = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false, defaultValue: ""),
                    notice = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false, defaultValue: ""),
                    notice_edited_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    notice_edited_by = table.Column<Guid>(type: "uuid", nullable: true),
                    open = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    xp = table.Column<long>(type: "bigint", nullable: false),
                    member_count = table.Column<int>(type: "integer", nullable: false),
                    revision = table.Column<long>(type: "bigint", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guilds", x => x.id);
                    table.CheckConstraint("ck_guilds_member_count", "member_count between 0 and 30");
                    table.CheckConstraint("ck_guilds_xp", "xp >= 0");
                    table.ForeignKey(
                        name: "FK_guilds_users_notice_edited_by",
                        column: x => x.notice_edited_by,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "guild_bosses",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    guild_id = table.Column<Guid>(type: "uuid", nullable: false),
                    cycle = table.Column<int>(type: "integer", nullable: false),
                    tier = table.Column<short>(type: "smallint", nullable: false),
                    boss_def_id = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    hp_max = table.Column<long>(type: "bigint", nullable: false),
                    hp_left = table.Column<long>(type: "bigint", nullable: false),
                    status = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    spawned_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    defeated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    killer_id = table.Column<Guid>(type: "uuid", nullable: true),
                    killer_name = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_bosses", x => x.id);
                    table.CheckConstraint("ck_guild_bosses_cycle", "cycle >= 1");
                    table.CheckConstraint("ck_guild_bosses_hp", "hp_left between 0 and hp_max");
                    table.CheckConstraint("ck_guild_bosses_hp_max", "hp_max > 0");
                    table.CheckConstraint("ck_guild_bosses_status", "status in ('alive','defeated')");
                    table.CheckConstraint("ck_guild_bosses_tier", "tier >= 1");
                    table.ForeignKey(
                        name: "FK_guild_bosses_guilds_guild_id",
                        column: x => x.guild_id,
                        principalTable: "guilds",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_claimables",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    guild_id = table.Column<Guid>(type: "uuid", nullable: true),
                    source = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    source_id = table.Column<Guid>(type: "uuid", nullable: false),
                    contribution = table.Column<int>(type: "integer", nullable: false),
                    materials = table.Column<int>(type: "integer", nullable: false),
                    tokens = table.Column<int>(type: "integer", nullable: false),
                    data = table.Column<string>(type: "jsonb", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    expires_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    claimed_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_claimables", x => x.id);
                    table.CheckConstraint("ck_guild_claimables_amounts", "contribution >= 0 and materials >= 0 and tokens >= 0");
                    table.CheckConstraint("ck_guild_claimables_source", "source in ('bossKill')");
                    table.ForeignKey(
                        name: "FK_guild_claimables_guilds_guild_id",
                        column: x => x.guild_id,
                        principalTable: "guilds",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_guild_claimables_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_log",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    guild_id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    actor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    target_id = table.Column<Guid>(type: "uuid", nullable: true),
                    actor_name = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    target_name = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    data = table.Column<string>(type: "jsonb", nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_log", x => x.id);
                    table.CheckConstraint("ck_guild_log_kind", "kind in ('created','joined','left','kicked','promoted','demoted','leaderTransferred','noticeEdited','settingsChanged','donated','levelUp','bossDefeated','bossSpawned')");
                    table.ForeignKey(
                        name: "FK_guild_log_guilds_guild_id",
                        column: x => x.guild_id,
                        principalTable: "guilds",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_members",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    guild_id = table.Column<Guid>(type: "uuid", nullable: false),
                    role = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    joined_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    last_active_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    contribution_in_guild = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_guild_members", x => x.user_id);
                    table.CheckConstraint("ck_guild_members_role", "role in ('leader','officer','member')");
                    table.ForeignKey(
                        name: "FK_guild_members_guilds_guild_id",
                        column: x => x.guild_id,
                        principalTable: "guilds",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_guild_members_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "guild_raids",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    guild_id = table.Column<Guid>(type: "uuid", nullable: false),
                    boss_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    request_id = table.Column<Guid>(type: "uuid", nullable: false),
                    game_day = table.Column<DateOnly>(type: "date", nullable: false),
                    raid_index = table.Column<short>(type: "smallint", nullable: false),
                    seed = table.Column<long>(type: "bigint", nullable: false),
                    team = table.Column<string>(type: "jsonb", nullable: false),
                    damage_raw = table.Column<int>(type: "integer", nullable: false),
                    damage = table.Column<int>(type: "integer", nullable: false),
                    outcome = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    reason = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    rounds = table.Column<short>(type: "smallint", nullable: false),
                    contribution = table.Column<int>(type: "integer", nullable: false),
                    killed_boss = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guild_raids", x => x.id);
                    table.CheckConstraint("ck_guild_raids_damage", "damage_raw >= 0 and damage >= 0");
                    table.CheckConstraint("ck_guild_raids_index", "raid_index between 1 and 20");
                    table.CheckConstraint("ck_guild_raids_outcome", "outcome in ('victory','defeat','draw')");
                    table.ForeignKey(
                        name: "FK_guild_raids_guild_bosses_boss_id",
                        column: x => x.boss_id,
                        principalTable: "guild_bosses",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_guild_raids_guilds_guild_id",
                        column: x => x.guild_id,
                        principalTable: "guilds",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_guild_raids_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_guild_bosses_guild_cycle",
                table: "guild_bosses",
                columns: new[] { "guild_id", "cycle" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ux_guild_bosses_one_alive",
                table: "guild_bosses",
                column: "guild_id",
                unique: true,
                filter: "status = 'alive'");

            migrationBuilder.CreateIndex(
                name: "IX_guild_claimables_guild_id",
                table: "guild_claimables",
                column: "guild_id");

            migrationBuilder.CreateIndex(
                name: "ix_guild_claimables_open",
                table: "guild_claimables",
                column: "user_id",
                filter: "claimed_at IS NULL");

            migrationBuilder.CreateIndex(
                name: "ux_guild_claimables_source",
                table: "guild_claimables",
                columns: new[] { "user_id", "source", "source_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_guild_log_guild_id",
                table: "guild_log",
                columns: new[] { "guild_id", "id" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_guild_member_days_day",
                table: "guild_member_days",
                column: "game_day");

            migrationBuilder.CreateIndex(
                name: "ix_guild_members_guild",
                table: "guild_members",
                columns: new[] { "guild_id", "role" });

            migrationBuilder.CreateIndex(
                name: "ux_guild_members_one_leader",
                table: "guild_members",
                column: "guild_id",
                unique: true,
                filter: "role = 'leader'");

            migrationBuilder.CreateIndex(
                name: "ix_guild_raids_boss_user",
                table: "guild_raids",
                columns: new[] { "boss_id", "user_id" });

            migrationBuilder.CreateIndex(
                name: "ix_guild_raids_guild_day",
                table: "guild_raids",
                columns: new[] { "guild_id", "game_day" });

            migrationBuilder.CreateIndex(
                name: "ux_guild_raids_request",
                table: "guild_raids",
                columns: new[] { "user_id", "request_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ux_guild_raids_user_day_index",
                table: "guild_raids",
                columns: new[] { "user_id", "game_day", "raid_index" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_guilds_notice_edited_by",
                table: "guilds",
                column: "notice_edited_by");

            migrationBuilder.CreateIndex(
                name: "ix_guilds_directory",
                table: "guilds",
                columns: new[] { "open", "xp", "member_count", "created_at" },
                descending: new[] { true, true, true, false });

            migrationBuilder.CreateIndex(
                name: "ux_guilds_name_key",
                table: "guilds",
                column: "name_key",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "guild_claimables");

            migrationBuilder.DropTable(
                name: "guild_log");

            migrationBuilder.DropTable(
                name: "guild_member_days");

            migrationBuilder.DropTable(
                name: "guild_members");

            migrationBuilder.DropTable(
                name: "guild_players");

            migrationBuilder.DropTable(
                name: "guild_raids");

            migrationBuilder.DropTable(
                name: "guild_shop_purchases");

            migrationBuilder.DropTable(
                name: "guild_bosses");

            migrationBuilder.DropTable(
                name: "guilds");
        }
    }
}

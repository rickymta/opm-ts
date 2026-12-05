using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Khoá dòng DB cho trạng thái dùng chung của bang (docs/DAC-TA-BANG-HOI.md 3.4). `UserLocks` chỉ tuần tự hoá lệnh của MỘT người;
/// dòng bang bị nhiều người đổi cùng lúc (và có thể từ nhiều instance) nên khoá bằng `SELECT … FOR UPDATE` trong transaction của lệnh.
/// <para>
/// THỨ TỰ KHOÁ CỐ ĐỊNH (chống deadlock): <c>guilds</c> → <c>guild_members</c> (user_id tăng dần) → <c>guild_players</c> (user_id tăng dần)
/// → <c>guild_member_days</c> → <c>guild_bosses</c> → <c>guild_claimables</c>.
/// </para>
/// <para>
/// BẪY EF: EF trả về bản ĐANG THEO DÕI nếu thực thể đã nạp trước đó trong cùng DbContext và KHÔNG ghi đè bằng giá trị mới đọc ⇒
/// câu khoá phải là lần nạp ĐẦU TIÊN của dòng đó trong lệnh; mọi lần đọc trước khoá dùng <c>AsNoTracking()</c>.
/// Dòng thành viên luôn nạp <c>AsNoTracking</c> (khoá qua câu SQL) và đổi bằng <c>ExecuteUpdate/ExecuteDelete</c>.
/// </para>
/// </summary>
internal static class GuildLocks
{
    /// <summary>`FOR UPDATE` trên dòng bang (đang theo dõi, để sửa qua entity + token revision). Null nếu bang không còn.</summary>
    public static Task<GuildEntity?> LockGuildAsync(GameDbContext db, Guid id, CancellationToken ct) =>
        db.Guilds.FromSqlInterpolated($"SELECT * FROM guilds WHERE id = {id} FOR UPDATE").SingleOrDefaultAsync(ct);

    /// <summary>Khoá `FOR UPDATE` boss ĐANG SỐNG của bang (đang theo dõi). Gọi SAU bang/thành viên/người chơi/bộ đếm ngày (thứ tự 3.4). Null nếu không có.</summary>
    public static Task<GuildBossEntity?> LockAliveBossAsync(GameDbContext db, Guid guildId, CancellationToken ct) =>
        db.GuildBosses.FromSqlInterpolated($"SELECT * FROM guild_bosses WHERE guild_id = {guildId} AND status = 'alive' FOR UPDATE").SingleOrDefaultAsync(ct);

    /// <summary>`FOR SHARE` (mua cửa hàng: đọc cấp + tư cách thành viên, cho phép các lượt mua song song).</summary>
    public static Task<GuildEntity?> ShareGuildAsync(GameDbContext db, Guid id, CancellationToken ct) =>
        db.Guilds.FromSqlInterpolated($"SELECT * FROM guilds WHERE id = {id} FOR SHARE").AsNoTracking().SingleOrDefaultAsync(ct);

    /// <summary>
    /// Khoá các dòng thành viên của bang theo `user_id` TĂNG DẦN, một câu SQL duy nhất; người không thuộc bang (hoặc đã rời)
    /// không có trong kết quả. Dòng trả về KHÔNG theo dõi.
    /// </summary>
    public static async Task<List<GuildMemberEntity>> LockMembersAsync(GameDbContext db, Guid guildId, IReadOnlyCollection<Guid> userIds, CancellationToken ct)
    {
        var ids = userIds.Distinct().ToArray();
        var rows = await db.GuildMembers
            .FromSqlInterpolated($"SELECT * FROM guild_members WHERE guild_id = {guildId} AND user_id = ANY({ids}) ORDER BY user_id FOR UPDATE")
            .AsNoTracking().ToListAsync(ct);
        return rows.OrderBy(m => m.UserId).ToList();
    }

    /// <summary>Tạo dòng người chơi nếu chưa có rồi khoá `FOR UPDATE` (đang theo dõi, token revision). Gọi SAU khoá bang/thành viên.</summary>
    public static async Task<GuildPlayerEntity> EnsureAndLockPlayerAsync(GameDbContext db, Guid userId, DateTime now, CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO guild_players (user_id, contribution, revision, updated_at) VALUES ({userId}, 0, 1, {now}) ON CONFLICT DO NOTHING", ct);
        return await db.GuildPlayers.FromSqlInterpolated($"SELECT * FROM guild_players WHERE user_id = {userId} FOR UPDATE").SingleAsync(ct);
    }

    /// <summary>Tạo bộ đếm ngày nếu chưa có rồi khoá `FOR UPDATE` (đang theo dõi).</summary>
    public static async Task<GuildMemberDayEntity> EnsureAndLockDayAsync(GameDbContext db, Guid userId, DateOnly day, DateTime now, CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"""
             INSERT INTO guild_member_days (user_id, game_day, stage_wins, arena_wins, challenge_clears, donation_tier, raids_used, claimed_mask, updated_at)
             VALUES ({userId}, {day}, 0, 0, 0, NULL, 0, 0, {now}) ON CONFLICT DO NOTHING
             """, ct);
        return await db.GuildMemberDays
            .FromSqlInterpolated($"SELECT * FROM guild_member_days WHERE user_id = {userId} AND game_day = {day} FOR UPDATE").SingleAsync(ct);
    }
}

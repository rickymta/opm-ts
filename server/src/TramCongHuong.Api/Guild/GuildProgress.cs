using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Game;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>Bộ đếm nhiệm vụ ngày của Bang Hội (docs/DAC-TA-BANG-HOI.md 2.8).</summary>
public static class GuildProgress
{
    /// <summary>
    /// Đếm MỘT trận thắng vào bộ đếm ngày của người chơi bằng đúng một câu upsert nguyên tử: không khoá tường minh, không đẩy hub,
    /// không tăng revision. Chỉ ghi khi người chơi ĐANG là thành viên (`WHERE EXISTS`); bộ đếm kẹp 999. Ngày = ngày game của
    /// `s.Now` (đồng hồ của chính người đánh). Gọi từ <c>BattleFlow.FinishAsync</c> với trận thắng, không bỏ cuộc, chưa ghi nhận.
    /// </summary>
    public static Task CountBattleAsync(GameSession s, BattleMode mode) =>
        CountAsync(s.Db, s.UserId, GuildClock.GameDate(s.Now), s.Now, mode);

    /// <summary>Câu upsert thuần (tách để kiểm đua nhiều kết nối song song).</summary>
    public static async Task CountAsync(GameDbContext db, Guid userId, DateOnly day, DateTime now, BattleMode mode)
    {
        int stage = mode == BattleMode.Stage ? 1 : 0, arena = mode == BattleMode.Arena ? 1 : 0, challenge = mode == BattleMode.Challenge ? 1 : 0;
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"""
             INSERT INTO guild_member_days (user_id, game_day, stage_wins, arena_wins, challenge_clears, donation_tier, raids_used, claimed_mask, updated_at)
             SELECT {userId}, {day}, {stage}::smallint, {arena}::smallint, {challenge}::smallint, NULL, 0, 0, {now}
             WHERE EXISTS (SELECT 1 FROM guild_members WHERE user_id = {userId})
             ON CONFLICT (user_id, game_day) DO UPDATE SET
               stage_wins       = LEAST(guild_member_days.stage_wins + EXCLUDED.stage_wins, 999),
               arena_wins       = LEAST(guild_member_days.arena_wins + EXCLUDED.arena_wins, 999),
               challenge_clears = LEAST(guild_member_days.challenge_clears + EXCLUDED.challenge_clears, 999),
               updated_at       = EXCLUDED.updated_at
             """);
    }
}

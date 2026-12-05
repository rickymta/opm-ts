using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Truy vấn Q1–Q3 (docs/DAC-TA-BANG-HOI.md 4.8–4.9): nhận <see cref="GameDbContext"/> trực tiếp, không khoá, AsNoTracking,
/// không đi qua <c>CommandRunner</c>.
/// </summary>
internal static class GuildQueries
{
    public const int PageSize = 20;
    public const int MaxPage = 50;
    public const int MaxQueryLength = 16;

    public static async Task<GuildDirectoryPage> SearchAsync(GameDbContext db, string? q, int? page, bool onlyOpen, CancellationToken ct)
    {
        var p = page ?? 1;
        if (p < 1 || p > MaxPage) throw new ApiException(ApiErrorCode.Validation, "page");
        if (q is not null && q.Trim().Length > MaxQueryLength) throw new ApiException(ApiErrorCode.Validation, "q");
        var key = GuildText.SearchKey(q);

        var query = db.Guilds.AsNoTracking().AsQueryable();
        if (onlyOpen) query = query.Where(g => g.Open);
        if (key.Length > 0)
        {
            // LƯU Ý HIỆU NĂNG: `LIKE '%key%'` có ký tự đại diện ĐẦU nên không dùng được B-tree index → quét bảng `guilds`. Chấp nhận được ở quy mô
            // hiện tại (số bang nhỏ, ≤ 30 dòng/trang sau lọc). Hướng sửa khi bảng lớn: chỉ khớp TIỀN TỐ (`name_key LIKE 'key%'` + index `text_pattern_ops`)
            // hoặc chỉ mục trigram (`CREATE EXTENSION pg_trgm; CREATE INDEX … USING gin (name_key gin_trgm_ops)`) giữ nguyên ngữ nghĩa "chứa".
            var pattern = "%" + key + "%";   // key chỉ có a–z0–9: không có ký tự đại diện của LIKE
            query = query.Where(g => EF.Functions.Like(g.NameKey, pattern));
        }
        var rows = await query
            .OrderByDescending(g => g.Open).ThenByDescending(g => g.Xp).ThenByDescending(g => g.MemberCount).ThenBy(g => g.CreatedAt).ThenBy(g => g.Id)
            .Skip((p - 1) * PageSize).Take(PageSize + 1)
            .Select(g => new
            {
                g.Id, g.Name, g.EmblemId, g.Motto, g.Xp, g.MemberCount, g.Open,
                LeaderName = (from m in db.GuildMembers join u in db.Users on m.UserId equals u.Id
                              where m.GuildId == g.Id && m.Role == GuildRoles.Leader select u.Username).FirstOrDefault(),
            }).ToListAsync(ct);

        var items = rows.Take(PageSize).Select(r =>
        {
            var level = GuildRules.LevelFor(r.Xp);
            return new GuildDirectoryEntry(r.Id, r.Name, r.EmblemId, r.Motto, level.Level, r.MemberCount, level.Capacity, r.Open, r.LeaderName ?? "");
        }).ToList();
        return new GuildDirectoryPage(items, p, PageSize, rows.Count > PageSize);
    }

    public static async Task<GuildPublicView> GetAsync(GameDbContext db, Guid id, CancellationToken ct)
    {
        var g = await db.Guilds.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new ApiException(ApiErrorCode.NotFound);
        var people = await (from m in db.GuildMembers.AsNoTracking() join u in db.Users.AsNoTracking() on m.UserId equals u.Id
                            where m.GuildId == id && m.Role != GuildRoles.Member
                            select new { m.Role, m.JoinedAt, u.Username }).ToListAsync(ct);
        var leader = people.FirstOrDefault(x => x.Role == GuildRoles.Leader)?.Username ?? "";
        var officers = people.Where(x => x.Role == GuildRoles.Officer).OrderBy(x => x.JoinedAt).Select(x => x.Username).ToList();
        var bossTier = await db.GuildBosses.AsNoTracking().Where(b => b.GuildId == id && b.Status == GuildBossStatus.Alive)
            .Select(b => (int)b.Tier).FirstOrDefaultAsync(ct);
        var level = GuildRules.LevelFor(g.Xp);
        return new GuildPublicView(g.Id, g.Name, g.EmblemId, g.Motto, level.Level, g.MemberCount, level.Capacity, g.Open, leader,
            GameCalendar.FormatUtc(g.CreatedAt), bossTier, officers);
    }

    public static async Task<GuildLogPage> LogAsync(GameDbContext db, Guid userId, long? beforeId, CancellationToken ct)
    {
        if (beforeId is < 1) throw new ApiException(ApiErrorCode.Validation, "beforeId");
        var guildId = await db.GuildMembers.AsNoTracking().Where(m => m.UserId == userId).Select(m => (Guid?)m.GuildId).FirstOrDefaultAsync(ct)
            ?? throw new ApiException(ApiErrorCode.GuildNotMember);
        var q = db.GuildLog.AsNoTracking().Where(l => l.GuildId == guildId);
        if (beforeId is { } b) q = q.Where(l => l.Id < b);
        var rows = await q.OrderByDescending(l => l.Id).Take(GuildViewBuilder.LogPageSize + 1).ToListAsync(ct);
        return new GuildLogPage(rows.Take(GuildViewBuilder.LogPageSize).Select(GuildViewBuilder.ToLogEntry).ToList(), rows.Count > GuildViewBuilder.LogPageSize);
    }
}

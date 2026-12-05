using Microsoft.EntityFrameworkCore;
using Npgsql;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Game;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>Kết quả khoá: bang (đang theo dõi, đã `FOR UPDATE`), dòng thành viên của người gọi và các dòng khoá thêm (không theo dõi).</summary>
internal sealed record LockedGuild(GuildEntity Guild, GuildMemberEntity Me, IReadOnlyList<GuildMemberEntity> Members)
{
    public GuildMemberEntity? Find(Guid userId) => Members.FirstOrDefault(m => m.UserId == userId);
    public GuildRole MyRole => GuildNames.ParseRole(Me.Role);
}

/// <summary>
/// Ngữ cảnh một lệnh bang trên <see cref="GameSession"/>: khoá theo đúng thứ tự (3.4), ghi nhật ký có cắt tỉa, xả thay đổi
/// với ánh xạ lỗi DB → mã lỗi hợp đồng, và đẩy view cho người gọi + người khác (4.5).
/// </summary>
internal sealed class GuildCtx(GameSession s, IGuildTextFilter filter, GuildThrottle? throttle = null)
{
    public GuildThrottle? Throttle => throttle;
    private readonly HashSet<Guid> _logGuilds = [];
    private readonly List<GuildLogEntity> _collapsible = [];

    /// <summary>
    /// Nhật ký "lật trạng thái" có thể bị một người lặp vô hạn để đẩy lịch sử thật ra khỏi 200 dòng. QUY TẮC GỘP: dòng mới thuộc họ lật trạng thái
    /// thay thế MỌI dòng cùng (họ, người làm, mục tiêu) trong ≤ <see cref="CollapseWindow"/>, tìm ngược trong 50 dòng cuối và DỪNG ở dòng đầu tiên
    /// KHÔNG thuộc họ nào (dòng của họ khác/cặp khác xen giữa — vd. phong A, phong B, thôi chức A, thôi chức B — không cản việc gộp). Hai họ:
    /// vai trò {promoted, demoted} (mục tiêu = người bị phong/thôi chức) và chỉnh sửa {noticeEdited, settingsChanged} (mục tiêu null). Dòng khác
    /// (vào/rời/mời rời/trao quyền/góp/boss…) không bao giờ bị gộp và chặn việc gộp ngược về trước. Cộng với giới hạn đổi vai trò theo bang
    /// (<see cref="GuildThrottle.CheckRoleChange"/>) nên không thể làm đầy nhật ký hay tràn đẩy.
    /// </summary>
    private static string? FamilyOf(string kind) => kind switch
    {
        "promoted" or "demoted" => "role",
        "noticeEdited" or "settingsChanged" => "edit",
        _ => null,
    };
    public static readonly TimeSpan CollapseWindow = TimeSpan.FromMinutes(5);

    public GameSession S => s;
    public GameDbContext Db => s.Db;
    public Guid UserId => s.UserId;
    public DateTime Now => s.Now;
    public CommandContext Ctx => s.Ctx;
    public IGuildTextFilter Filter => filter;
    public GuildConfig Cfg => GameContent.Guild;
    public DateOnly Today => GuildClock.GameDate(Now);

    // ── Khoá ─────────────────────────────────────────────────────────────────────────────

    /// <summary>
    /// Khoá bang của người gọi: đọc tư cách thành viên KHÔNG theo dõi → `FOR UPDATE` bang → `FOR UPDATE` các dòng thành viên
    /// (người gọi + `extraMembers`, user_id tăng dần). Ném `guildNotMember` nếu không còn là thành viên.
    /// Người gọi chỉ có thể rời bang bởi lệnh của người khác (mời rời) — không thể vào bang khác giữa chừng vì lệnh của chính họ tuần tự.
    /// </summary>
    public async Task<LockedGuild> LockOwnGuildAsync(CancellationToken ct, params Guid[] extraMembers)
    {
        var gid = await Db.GuildMembers.AsNoTracking().Where(m => m.UserId == UserId).Select(m => (Guid?)m.GuildId).FirstOrDefaultAsync(ct)
            ?? throw new GameException(GameErrorCode.GuildNotMember);
        var guild = await GuildLocks.LockGuildAsync(Db, gid, ct) ?? throw new GameException(GameErrorCode.GuildNotMember);
        var members = await GuildLocks.LockMembersAsync(Db, guild.Id, [UserId, .. extraMembers], ct);
        var me = members.FirstOrDefault(m => m.UserId == UserId) ?? throw new GameException(GameErrorCode.GuildNotMember);
        await Db.GuildMembers.Where(m => m.UserId == UserId).ExecuteUpdateAsync(u => u.SetProperty(m => m.LastActiveAt, Now), ct);
        return new LockedGuild(guild, me, members);
    }

    /// <summary>Cập nhật `last_active_at` của người gọi nếu là thành viên (và cũ hơn `minAge` nếu có).</summary>
    public Task TouchActiveAsync(TimeSpan? minAge, CancellationToken ct)
    {
        var threshold = minAge is { } a ? Now - a : DateTime.MaxValue;
        return Db.GuildMembers.Where(m => m.UserId == UserId && m.LastActiveAt < threshold)
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.LastActiveAt, Now), ct);
    }

    public Task<GuildPlayerEntity> LockPlayerAsync(Guid userId, CancellationToken ct) =>
        GuildLocks.EnsureAndLockPlayerAsync(Db, userId, Now, ct);

    // ── Thay đổi trạng thái chung ────────────────────────────────────────────────────────

    /// <summary>Tăng `revision` của bang (token đồng thời) — gọi đúng một lần trong lệnh đổi trạng thái chung.</summary>
    public void Touch(GuildEntity guild)
    {
        guild.Revision++;
        guild.UpdatedAt = Now;
    }

    /// <summary>Tăng `revision` cá nhân của người chơi vừa bị khoá (người gọi).</summary>
    public void Touch(GuildPlayerEntity player)
    {
        player.Revision++;
        player.UpdatedAt = Now;
    }

    /// <summary>
    /// Tăng `revision` cá nhân của người khác (mục tiêu kick/phong…) bằng upsert nguyên tử: hàng chưa có (hiếm — thành viên luôn có hàng
    /// từ lúc vào bang) được tạo với revision 2 (= 1 mặc định + 1). Gọi SAU mọi khoá thành viên, theo user_id tăng dần.
    /// </summary>
    public async Task BumpPlayerRevisionAsync(IReadOnlyCollection<Guid> userIds, CancellationToken ct)
    {
        foreach (var id in userIds.Distinct().Order())
            await Db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                 INSERT INTO guild_players (user_id, contribution, revision, updated_at) VALUES ({id}, 0, 2, {Now})
                 ON CONFLICT (user_id) DO UPDATE SET revision = guild_players.revision + 1, updated_at = {Now}
                 """, ct);
    }

    public string? UsernameOfCaller => Ctx.User.Username;

    public Task<string?> UsernameAsync(Guid userId, CancellationToken ct) =>
        Db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => (string?)u.Username).FirstOrDefaultAsync(ct);

    /// <summary>Cộng XP bang (đã giữ khoá bang) và ghi một dòng `levelUp` cho MỖI cấp vượt qua.</summary>
    public void GrantGuildXp(GuildEntity guild, int xp)
    {
        var oldXp = guild.Xp;
        guild.Xp += xp;
        foreach (var level in GuildRules.LevelsCrossed(oldXp, guild.Xp)) Log(guild.Id, GuildLogKind.LevelUp, data: new { level });
    }

    // ── Nhật ký ──────────────────────────────────────────────────────────────────────────

    /// <summary>Thêm một dòng nhật ký (chèn khi xả); sau xả, nhật ký của bang được cắt còn 200 dòng mới nhất.</summary>
    public void Log(Guid guildId, GuildLogKind kind, Guid? actorId = null, string? actorName = null, Guid? targetId = null,
        string? targetName = null, object? data = null)
    {
        var added = new GuildLogEntity
        {
            GuildId = guildId, Kind = GuildNames.Camel(kind), ActorId = actorId, TargetId = targetId, ActorName = actorName, TargetName = targetName,
            Data = data is null ? null : EngineJson.Serialize(data), CreatedAt = Now,
        };
        Db.GuildLog.Add(added);
        _logGuilds.Add(guildId);
        if (FamilyOf(added.Kind) is not null) _collapsible.Add(added);
    }

    // ── Xả + ánh xạ lỗi ──────────────────────────────────────────────────────────────────

    /// <summary>
    /// `SaveChanges` giữa lệnh (để dựng view từ DB). Ánh xạ lỗi: vi phạm unique tên bang → `guildNameTaken`, khoá chính thành viên →
    /// `guildAlreadyMember`; mọi lỗi lưu khác (kể cả lệch token đồng thời) → `500 saveFailed` — không có vòng thử lại lạc quan.
    /// </summary>
    public async Task FlushAsync(CancellationToken ct)
    {
        try
        {
            // Không huỷ giữa chừng theo client: lệnh đã được chấp nhận thì lưu cho trọn (như CommandRunner).
            // Gộp dòng lật trạng thái với dòng ngay trước (đã ở DB; các dòng cùng lệnh chưa chèn nên không bị gộp lẫn nhau).
            foreach (var entry in _collapsible)
            {
                var family = FamilyOf(entry.Kind);
                var tail = await Db.GuildLog.AsNoTracking().Where(l => l.GuildId == entry.GuildId).OrderByDescending(l => l.Id).Take(50)
                    .Select(l => new { l.Id, l.Kind, l.ActorId, l.TargetId, l.CreatedAt }).ToListAsync(CancellationToken.None);
                var stale = tail.TakeWhile(l => FamilyOf(l.Kind) is not null)
                    .Where(l => FamilyOf(l.Kind) == family && l.ActorId == entry.ActorId && l.TargetId == entry.TargetId
                        && (entry.CreatedAt - l.CreatedAt).Duration() <= CollapseWindow).Select(l => l.Id).ToList();
                if (stale.Count > 0) await Db.GuildLog.Where(l => stale.Contains(l.Id)).ExecuteDeleteAsync(CancellationToken.None);
            }
            _collapsible.Clear();
            await Db.SaveChangesAsync(CancellationToken.None);
            foreach (var gid in _logGuilds)
                await Db.Database.ExecuteSqlInterpolatedAsync(
                    $"""
                     DELETE FROM guild_log WHERE guild_id = {gid} AND id < (SELECT id FROM guild_log WHERE guild_id = {gid} ORDER BY id DESC OFFSET 199 LIMIT 1)
                     """, CancellationToken.None);
            _logGuilds.Clear();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } pg)
        {
            throw pg.ConstraintName switch
            {
                GameDbContext.GuildNameIndex => new ApiException(ApiErrorCode.GuildNameTaken, inner: ex),
                GameDbContext.GuildMemberPrimaryKey => new ApiException(ApiErrorCode.GuildAlreadyMember, inner: ex),
                _ => new ApiException(ApiErrorCode.SaveFailed, inner: ex),
            };
        }
        catch (Exception ex) when (ex is DbUpdateException or DbUpdateConcurrencyException)
        {
            throw new ApiException(ApiErrorCode.SaveFailed, inner: ex);
        }
    }

    // ── Đẩy hub ──────────────────────────────────────────────────────────────────────────

    /// <summary>Id mọi thành viên hiện tại của bang (sau khi xả).</summary>
    public Task<List<Guid>> MemberIdsAsync(Guid guildId, CancellationToken ct) =>
        Db.GuildMembers.AsNoTracking().Where(m => m.GuildId == guildId).Select(m => m.UserId).ToListAsync(ct);

    /// <summary>
    /// Dựng view từ DB (đã xả) và đẩy `guildUpdated`: người gọi trước, rồi `others` (bỏ trùng). Giờ của từng người nhận = `Clock.NowFor(R)`.
    /// </summary>
    public async Task PushViewsAsync(IEnumerable<Guid> others, CancellationToken ct)
    {
        var all = new List<Guid> { UserId };
        all.AddRange(others.Where(id => id != UserId).Distinct());
        var views = await GuildViewBuilder.BuildForAsync(Db, all, Ctx.Clock, ct);
        foreach (var id in all) Ctx.PushTo(id, HubEvents.GuildUpdated, views[id]);
    }

    /// <summary>Đẩy `profileUpdated` của người gọi (hồ sơ vừa đổi).</summary>
    public async Task PushProfileAsync(Profile profile, CancellationToken ct)
    {
        var battle = await S.ActiveBattleAsync(ct);
        S.PushProfile(profile, battle?.Id.ToString());
    }
}

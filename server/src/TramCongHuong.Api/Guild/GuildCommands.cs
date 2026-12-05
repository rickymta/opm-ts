using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Các lệnh Bang Hội của phần A1 (docs/DAC-TA-BANG-HOI.md mục 2 + 4). Mỗi lệnh chạy trong transaction của
/// <c>CommandRunner</c> (khoá theo user) và khoá thêm các dòng bang theo thứ tự cố định (3.4). Hàm luật thuần nằm ở
/// <see cref="GuildRules"/> / <see cref="GuildText"/> trong TramCongHuong.Game.
/// </summary>
internal static class GuildCommands
{
    private static GameException Err(GameErrorCode code, string? detail = null) => new(code, detail);

    private static bool IsUnlocked(Profile p) => Progression.IsStageCleared(p, GameContent.Guild.UnlockStageId);

    // ═══ C1 guildSync ═══════════════════════════════════════════════════════════════════

    /// <summary>Đồng bộ view của người gọi + dọn dữ liệu cũ của CHÍNH họ (bộ đếm ngày &gt; 14 ngày, thưởng chờ nhận quá hạn &gt; 1 ngày).</summary>
    public static async Task SyncAsync(GuildCtx g, CancellationToken ct)
    {
        var oldestDay = g.Today.AddDays(-14);
        await g.Db.GuildMemberDays.Where(d => d.UserId == g.UserId && d.GameDay < oldestDay).ExecuteDeleteAsync(ct);
        var staleBefore = g.Now.AddDays(-1);
        await g.Db.GuildClaimables.Where(c => c.UserId == g.UserId && c.ExpiresAt < staleBefore).ExecuteDeleteAsync(ct);
        await g.TouchActiveAsync(null, ct);
        await g.PushViewsAsync([], ct);
    }

    /// <summary>Bước gắn vào `session/sync`: cập nhật `last_active_at` (nếu cũ hơn 10 phút) rồi đẩy view của người gọi.</summary>
    public static async Task SessionSyncAsync(GuildCtx g, CancellationToken ct)
    {
        await g.TouchActiveAsync(TimeSpan.FromMinutes(10), ct);
        await PruneAsync(g, ct);
        await g.PushViewsAsync([], ct);
    }

    // ═══ Dọn dữ liệu cũ cơ hội ═══════════════════════════════════════════════════════════

    public const int PruneBatch = 200;
    /// <summary>Số phút tối thiểu giữa hai lần dọn lượt đánh cũ của CÙNG một bang (trong tiến trình).</summary>
    public static readonly TimeSpan GuildPruneInterval = TimeSpan.FromMinutes(10);
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, DateTime> GuildPrunedAt = new();

    /// <summary>
    /// Dọn cơ hội (không có job nền) khi người chơi `session/sync`, mỗi câu xoá tối đa <see cref="PruneBatch"/> dòng:
    /// của CHÍNH người gọi — bộ đếm ngày cũ hơn 14 ngày game, thưởng chờ nhận quá hạn hơn 1 ngày, lượt mua cửa hàng của tuần game trước;
    /// và, nếu người gọi là thành viên, tối đa 1 lần / <see cref="GuildPruneInterval"/> / bang: lượt đánh cũ hơn 14 ngày game CỦA CÁC BOSS ĐÃ GỤC
    /// (lượt của boss đang sống được giữ để xét thưởng hạ boss). Không bao giờ xoá: thưởng chưa nhận còn hạn, thưởng quá hạn ≤ 1 ngày, dòng của hôm nay.
    /// </summary>
    public static async Task PruneAsync(GuildCtx g, CancellationToken ct)
    {
        var db = g.Db;
        var user = g.UserId;
        var oldDay = g.Today.AddDays(-14);
        var staleBefore = g.Now.AddDays(-1);
        var week = GameCalendar.GameWeek(g.Now);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DELETE FROM guild_member_days WHERE (user_id, game_day) IN (SELECT user_id, game_day FROM guild_member_days WHERE user_id = {user} AND game_day < {oldDay} LIMIT {PruneBatch})", ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DELETE FROM guild_claimables WHERE id IN (SELECT id FROM guild_claimables WHERE user_id = {user} AND expires_at < {staleBefore} LIMIT {PruneBatch})", ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DELETE FROM guild_shop_purchases WHERE (user_id, game_week, offer_id) IN (SELECT user_id, game_week, offer_id FROM guild_shop_purchases WHERE user_id = {user} AND game_week < {week} LIMIT {PruneBatch})", ct);

        var guildId = await db.GuildMembers.AsNoTracking().Where(m => m.UserId == user).Select(m => (Guid?)m.GuildId).FirstOrDefaultAsync(ct);
        if (guildId is not { } gid) return;
        var due = GuildPrunedAt.AddOrUpdate(gid, _ => g.Now, (_, last) => g.Now - last >= GuildPruneInterval || last > g.Now ? g.Now : last);
        if (due != g.Now) return;   // chưa tới hạn dọn của bang này
        if (GuildPrunedAt.Count > 10_000) GuildPrunedAt.Clear();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"""
             DELETE FROM guild_raids WHERE id IN (
               SELECT r.id FROM guild_raids r
               WHERE r.guild_id = {gid} AND r.game_day < {oldDay}
                 AND r.boss_id NOT IN (SELECT b.id FROM guild_bosses b WHERE b.guild_id = {gid} AND b.status = 'alive')
               LIMIT {PruneBatch})
             """, ct);
    }

    // ═══ C2 createGuild ═════════════════════════════════════════════════════════════════

    public static async Task CreateAsync(GuildCtx g, CreateGuildRequest? req, CancellationToken ct)
    {
        if (req is null) throw Err(GameErrorCode.Validation, "body");
        if (req.Name is null) throw Err(GameErrorCode.Validation, "name");
        if (req.EmblemId is null) throw Err(GameErrorCode.Validation, "emblemId");
        if (req.Motto is null) throw Err(GameErrorCode.Validation, "motto");

        var profile = await g.S.ProfileAsync(ct);
        if (!IsUnlocked(profile)) throw Err(GameErrorCode.Locked, "guild");
        if (await g.Db.GuildMembers.AsNoTracking().AnyAsync(m => m.UserId == g.UserId, ct)) throw Err(GameErrorCode.GuildAlreadyMember);

        var player = await g.LockPlayerAsync(g.UserId, ct);
        if (GuildRules.InCooldown(player.JoinCooldownUntil, g.Now))
            throw Err(GameErrorCode.GuildJoinCooldown, GameCalendar.FormatUtc(player.JoinCooldownUntil!.Value));

        if (!g.Cfg.Emblems.Contains(req.EmblemId)) throw Err(GameErrorCode.Validation, "emblemId");
        var name = GuildText.NormalizeName(req.Name, g.Filter);
        var motto = GuildText.NormalizeMotto(req.Motto, g.Filter);
        if (await g.Db.Guilds.AsNoTracking().AnyAsync(x => x.NameKey == name.Key, ct)) throw Err(GameErrorCode.GuildNameTaken);

        var next = GuildEconomy.Spend(profile, g.Cfg.CreateCostMaterials);

        var guildId = Guid.CreateVersion7();
        var boss = GuildRules.BossForCycle(1);
        var hpMax = GuildRules.BossHpMax(boss, 1);
        g.Db.Guilds.Add(new GuildEntity
        {
            Id = guildId, Name = name.Display, NameKey = name.Key, EmblemId = req.EmblemId, Motto = motto, Notice = "", Open = true,
            Xp = 0, MemberCount = 1, Revision = 1, CreatedAt = g.Now, UpdatedAt = g.Now,
        });
        g.Db.GuildMembers.Add(new GuildMemberEntity
        {
            UserId = g.UserId, GuildId = guildId, Role = GuildRoles.Leader, JoinedAt = g.Now, LastActiveAt = g.Now, ContributionInGuild = 0,
        });
        g.Db.GuildBosses.Add(new GuildBossEntity
        {
            Id = Guid.CreateVersion7(), GuildId = guildId, Cycle = 1, Tier = (short)boss.Tier, BossDefId = boss.Id, HpMax = hpMax, HpLeft = hpMax,
            Status = GuildBossStatus.Alive, SpawnedAt = g.Now,
        });
        g.Log(guildId, GuildLogKind.Created, g.UserId, g.UsernameOfCaller);
        g.Log(guildId, GuildLogKind.BossSpawned, data: new { bossId = boss.Id, tier = boss.Tier });
        g.Touch(player);

        g.S.SaveProfile(next);
        await g.FlushAsync(ct);
        await g.PushProfileAsync(next, ct);
        await g.PushViewsAsync([], ct);
    }

    // ═══ C3 joinGuild ═══════════════════════════════════════════════════════════════════

    public static async Task JoinAsync(GuildCtx g, Guid guildId, CancellationToken ct)
    {
        var profile = await g.S.ProfileAsync(ct);
        if (!IsUnlocked(profile)) throw Err(GameErrorCode.Locked, "guild");
        if (await g.Db.GuildMembers.AsNoTracking().AnyAsync(m => m.UserId == g.UserId, ct)) throw Err(GameErrorCode.GuildAlreadyMember);

        // Khoá bang TRƯỚC (lần nạp đầu tiên của dòng bang trong lệnh), rồi người chơi.
        var guild = await GuildLocks.LockGuildAsync(g.Db, guildId, ct) ?? throw Err(GameErrorCode.NotFound);
        var player = await g.LockPlayerAsync(g.UserId, ct);
        if (GuildRules.InCooldown(player.JoinCooldownUntil, g.Now))
            throw Err(GameErrorCode.GuildJoinCooldown, GameCalendar.FormatUtc(player.JoinCooldownUntil!.Value));
        if (!guild.Open) throw Err(GameErrorCode.GuildClosed);
        if (guild.MemberCount >= GuildRules.CapacityFor(guild.Xp)) throw Err(GameErrorCode.GuildFull);

        g.Db.GuildMembers.Add(new GuildMemberEntity
        {
            UserId = g.UserId, GuildId = guildId, Role = GuildRoles.Member, JoinedAt = g.Now, LastActiveAt = g.Now, ContributionInGuild = 0,
        });
        guild.MemberCount++;
        g.Touch(guild);
        g.Touch(player);
        g.Log(guildId, GuildLogKind.Joined, g.UserId, g.UsernameOfCaller);

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(guildId, ct), ct);
    }

    // ═══ C4 leaveGuild ══════════════════════════════════════════════════════════════════

    public static async Task LeaveAsync(GuildCtx g, CancellationToken ct)
    {
        var l = await g.LockOwnGuildAsync(ct);
        if (l.MyRole == GuildRole.Leader)
            throw Err(GameErrorCode.GuildLeaderMustTransfer, l.Guild.MemberCount > 1 ? "transfer" : "disband");
        var player = await g.LockPlayerAsync(g.UserId, ct);

        await g.Db.GuildMembers.Where(m => m.UserId == g.UserId).ExecuteDeleteAsync(ct);
        l.Guild.MemberCount--;
        g.Touch(l.Guild);
        player.JoinCooldownUntil = GuildRules.LeaveCooldownUntil(g.Now);
        g.Touch(player);
        g.Log(l.Guild.Id, GuildLogKind.Left, g.UserId, g.UsernameOfCaller);

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    // ═══ C5 disbandGuild ════════════════════════════════════════════════════════════════

    public static async Task DisbandAsync(GuildCtx g, DisbandGuildRequest? req, CancellationToken ct)
    {
        if (req?.Confirm != true) throw new ApiException(ApiErrorCode.ConfirmRequired);
        var l = await g.LockOwnGuildAsync(ct);
        if (!GuildRules.Can(l.MyRole, GuildAction.Disband)) throw Err(GameErrorCode.GuildForbidden, GuildRules.ActionName(GuildAction.Disband));
        if (l.Guild.MemberCount > 1) throw Err(GameErrorCode.GuildLeaderMustTransfer, "members");
        var player = await g.LockPlayerAsync(g.UserId, ct);

        // Xoá bang: DB cascade thành viên, nhật ký, boss, lượt đánh; `guild_claimables.guild_id` → NULL (thưởng chờ nhận vẫn giữ).
        await g.Db.Guilds.Where(x => x.Id == l.Guild.Id).ExecuteDeleteAsync(ct);
        g.Db.Entry(l.Guild).State = EntityState.Detached;
        g.Touch(player);

        await g.FlushAsync(ct);
        await g.PushViewsAsync([], ct);
    }

    // ═══ C6 updateGuildSettings ═════════════════════════════════════════════════════════

    public static async Task SettingsAsync(GuildCtx g, GuildSettingsPatch? patch, CancellationToken ct)
    {
        if (patch is null) throw Err(GameErrorCode.Validation, "body");
        if (patch.Notice is null && patch.Open is null && patch.Motto is null && patch.EmblemId is null) throw Err(GameErrorCode.Validation, "body");

        // Chuẩn hoá + kiểm MỌI trường trước khi khoá (hàm thuần; mọi đường ghi đều đi qua đây).
        if (patch.EmblemId is not null && !g.Cfg.Emblems.Contains(patch.EmblemId)) throw Err(GameErrorCode.Validation, "emblemId");
        var notice = patch.Notice is null ? null : GuildText.NormalizeNotice(patch.Notice, g.Filter);
        var motto = patch.Motto is null ? null : GuildText.NormalizeMotto(patch.Motto, g.Filter);

        var l = await g.LockOwnGuildAsync(ct);
        var role = l.MyRole;
        // Mỗi trường kiểm quyền riêng; `detail` của trường đầu tiên vi phạm theo thứ tự notice, open, motto, emblemId.
        if (notice is not null && !GuildRules.Can(role, GuildAction.Notice)) throw Err(GameErrorCode.GuildForbidden, "notice");
        if (patch.Open is not null && !GuildRules.Can(role, GuildAction.Open)) throw Err(GameErrorCode.GuildForbidden, "open");
        if (motto is not null && !GuildRules.Can(role, GuildAction.Settings)) throw Err(GameErrorCode.GuildForbidden, "settings");
        if (patch.EmblemId is not null && !GuildRules.Can(role, GuildAction.Settings)) throw Err(GameErrorCode.GuildForbidden, "settings");

        var guild = l.Guild;
        var noticeChanged = notice is not null && notice != guild.Notice;
        var openChanged = patch.Open is { } o && o != guild.Open;
        var mottoChanged = motto is not null && motto != guild.Motto;
        var emblemChanged = patch.EmblemId is not null && patch.EmblemId != guild.EmblemId;

        if (!noticeChanged && !openChanged && !mottoChanged && !emblemChanged)
        {
            await g.PushViewsAsync([], ct);   // không đổi gì: chỉ người gọi nhận view
            return;
        }

        if (noticeChanged)
        {
            guild.Notice = notice!;
            guild.NoticeEditedAt = g.Now;
            guild.NoticeEditedBy = g.UserId;
            g.Log(guild.Id, GuildLogKind.NoticeEdited, g.UserId, g.UsernameOfCaller);
        }
        if (openChanged || mottoChanged || emblemChanged)
        {
            var data = new Dictionary<string, object>();
            if (openChanged) { guild.Open = patch.Open!.Value; data["open"] = guild.Open; }
            if (mottoChanged) { guild.Motto = motto!; data["motto"] = true; }
            if (emblemChanged) { guild.EmblemId = patch.EmblemId!; data["emblem"] = true; }
            g.Log(guild.Id, GuildLogKind.SettingsChanged, g.UserId, g.UsernameOfCaller, data: data);
        }
        g.Touch(guild);

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(guild.Id, ct), ct);
    }

    // ═══ C7–C10 vai trò ═════════════════════════════════════════════════════════════════

    public static async Task PromoteAsync(GuildCtx g, Guid targetId, CancellationToken ct)
    {
        if (targetId == g.UserId) throw Err(GameErrorCode.Validation, "self");
        var l = await g.LockOwnGuildAsync(ct, targetId);
        if (!GuildRules.Can(l.MyRole, GuildAction.Promote)) throw Err(GameErrorCode.GuildForbidden, "promote");
        var target = l.Find(targetId) ?? throw Err(GameErrorCode.NotFound);

        if (GuildNames.ParseRole(target.Role) == GuildRole.Officer)   // đã là Phó bang: idempotent, không đổi gì
        {
            await g.PushViewsAsync([], ct);
            return;
        }
        var officers = await g.Db.GuildMembers.AsNoTracking().CountAsync(m => m.GuildId == l.Guild.Id && m.Role == GuildRoles.Officer, ct);
        if (officers >= g.Cfg.MaxOfficers) throw Err(GameErrorCode.GuildOfficerLimit);

        g.Throttle?.CheckRoleChange(l.Guild.Id);
        await g.Db.GuildMembers.Where(m => m.UserId == targetId).ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, GuildRoles.Officer), ct);
        g.Touch(l.Guild);
        await g.BumpPlayerRevisionAsync([targetId], ct);
        g.Log(l.Guild.Id, GuildLogKind.Promoted, g.UserId, g.UsernameOfCaller, targetId, await g.UsernameAsync(targetId, ct));

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    public static async Task DemoteAsync(GuildCtx g, Guid targetId, CancellationToken ct)
    {
        if (targetId == g.UserId) throw Err(GameErrorCode.Validation, "self");
        var l = await g.LockOwnGuildAsync(ct, targetId);
        if (!GuildRules.Can(l.MyRole, GuildAction.Demote)) throw Err(GameErrorCode.GuildForbidden, "demote");
        var target = l.Find(targetId) ?? throw Err(GameErrorCode.NotFound);

        if (GuildNames.ParseRole(target.Role) != GuildRole.Officer)   // đã là Thành viên: idempotent
        {
            await g.PushViewsAsync([], ct);
            return;
        }
        g.Throttle?.CheckRoleChange(l.Guild.Id);
        await g.Db.GuildMembers.Where(m => m.UserId == targetId).ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, GuildRoles.Member), ct);
        g.Touch(l.Guild);
        await g.BumpPlayerRevisionAsync([targetId], ct);
        g.Log(l.Guild.Id, GuildLogKind.Demoted, g.UserId, g.UsernameOfCaller, targetId, await g.UsernameAsync(targetId, ct));

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    public static async Task KickAsync(GuildCtx g, Guid targetId, CancellationToken ct)
    {
        if (targetId == g.UserId) throw Err(GameErrorCode.Validation, "self");
        var l = await g.LockOwnGuildAsync(ct, targetId);
        var target = l.Find(targetId);
        // Quyền: Thuyền trưởng mời rời mọi người; Phó bang chỉ mời rời Thành viên. Mục tiêu không có trong bang → 404 (sau kiểm vai trò tối thiểu).
        if (l.MyRole == GuildRole.Member) throw Err(GameErrorCode.GuildForbidden, "kick");
        if (target is null) throw Err(GameErrorCode.NotFound);
        if (!GuildRules.Can(l.MyRole, GuildAction.Kick, GuildNames.ParseRole(target.Role))) throw Err(GameErrorCode.GuildForbidden, "kick");

        var targetName = await g.UsernameAsync(targetId, ct);
        var victim = await g.LockPlayerAsync(targetId, ct);
        await g.Db.GuildMembers.Where(m => m.UserId == targetId).ExecuteDeleteAsync(ct);
        l.Guild.MemberCount--;
        g.Touch(l.Guild);
        // Hạn chờ đặt theo đồng hồ của NẠN NHÂN (phụ lục 0.B).
        victim.JoinCooldownUntil = GuildRules.KickCooldownUntil(g.Ctx.Clock.NowFor(targetId));
        g.Touch(victim);
        g.Log(l.Guild.Id, GuildLogKind.Kicked, g.UserId, g.UsernameOfCaller, targetId, targetName);

        await g.FlushAsync(ct);
        var others = await g.MemberIdsAsync(l.Guild.Id, ct);
        others.Add(targetId);   // nạn nhân nhận view với hall = null
        await g.PushViewsAsync(others, ct);
    }

    public static async Task TransferAsync(GuildCtx g, Guid targetId, CancellationToken ct)
    {
        if (targetId == g.UserId) throw Err(GameErrorCode.Validation, "self");
        var l = await g.LockOwnGuildAsync(ct, targetId);
        if (!GuildRules.Can(l.MyRole, GuildAction.Transfer)) throw Err(GameErrorCode.GuildForbidden, "transfer");
        var target = l.Find(targetId) ?? throw Err(GameErrorCode.NotFound);

        var targetRole = GuildNames.ParseRole(target.Role);
        var officers = await g.Db.GuildMembers.AsNoTracking().CountAsync(m => m.GuildId == l.Guild.Id && m.Role == GuildRoles.Officer, ct);
        var oldLeaderRole = GuildRules.Transfer(officers, targetRole, g.Cfg.MaxOfficers).OldLeaderRole;

        g.Throttle?.CheckRoleChange(l.Guild.Id);
        // Unique index một Thuyền trưởng mỗi bang: (1) hạ Thuyền trưởng cũ, (2) nâng mục tiêu — hai câu riêng, đúng thứ tự.
        var oldRoleDb = GuildNames.Camel(oldLeaderRole);
        await g.Db.GuildMembers.Where(m => m.UserId == g.UserId).ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, oldRoleDb), ct);
        await g.Db.GuildMembers.Where(m => m.UserId == targetId).ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, GuildRoles.Leader), ct);

        var player = await g.LockPlayerAsync(g.UserId, ct);
        g.Touch(player);
        g.Touch(l.Guild);
        await g.BumpPlayerRevisionAsync([targetId], ct);
        g.Log(l.Guild.Id, GuildLogKind.LeaderTransferred, g.UserId, g.UsernameOfCaller, targetId, await g.UsernameAsync(targetId, ct));

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    // ═══ C11 donate ═════════════════════════════════════════════════════════════════════

    public static async Task DonateAsync(GuildCtx g, DonateRequest? req, CancellationToken ct)
    {
        if (req is null) throw Err(GameErrorCode.Validation, "body");
        if (req.Tier is not { } tier || !Enum.IsDefined(tier)) throw Err(GameErrorCode.Validation, "tier");
        var def = GuildRules.Donation(tier);

        var l = await g.LockOwnGuildAsync(ct);
        var player = await g.LockPlayerAsync(g.UserId, ct);
        var day = await GuildLocks.EnsureAndLockDayAsync(g.Db, g.UserId, g.Today, g.Now, ct);
        if (day.DonationTier is not null) throw Err(GameErrorCode.GuildDonationLimit);

        var profile = await g.S.ProfileAsync(ct);
        var next = GuildEconomy.Spend(profile, def.Materials);

        var tierName = GuildNames.Camel(tier);
        day.DonationTier = tierName;
        day.UpdatedAt = g.Now;

        g.Log(l.Guild.Id, GuildLogKind.Donated, g.UserId, g.UsernameOfCaller, data: new { tier = tierName });
        g.GrantGuildXp(l.Guild, def.GuildXp);   // levelUp ghi SAU donated (id lớn hơn)
        g.Touch(l.Guild);

        await g.Db.GuildMembers.Where(m => m.UserId == g.UserId)
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.ContributionInGuild, m => m.ContributionInGuild + def.Contribution), ct);
        player.Contribution = GuildEconomy.AddContribution(player.Contribution, def.Contribution);
        g.Touch(player);

        g.S.AddLedger($"guild:donate:{GameCalendar.GameDay(g.Now)}",
            new { tier = tierName, materials = -def.Materials, contribution = def.Contribution, guildXp = def.GuildXp, guildId = l.Guild.Id });
        g.S.SaveProfile(next);

        await g.FlushAsync(ct);
        await g.PushProfileAsync(next, ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    // ═══ C12 claimGuildQuest ════════════════════════════════════════════════════════════

    /// <summary>
    /// Nhận thưởng nhiệm vụ ngày (2.8): CH + XP bang + CH trong bang. Chốt chính = bit trong `claimed_mask` của bộ đếm ngày (dưới khoá);
    /// chốt cuối = sổ thưởng `guild:quest:{gameDay}:{questId}` unique (user, tx). Ngày = ngày game của người gọi.
    /// </summary>
    public static async Task ClaimQuestAsync(GuildCtx g, string questId, CancellationToken ct)
    {
        var l = await g.LockOwnGuildAsync(ct);
        var quests = g.Cfg.Quests;
        var index = -1;
        for (var i = 0; i < quests.Count; i++) if (quests[i].Id == questId) index = i;
        if (index < 0) throw Err(GameErrorCode.NotFound);
        var def = quests[index];

        var player = await g.LockPlayerAsync(g.UserId, ct);
        var day = await GuildLocks.EnsureAndLockDayAsync(g.Db, g.UserId, g.Today, g.Now, ct);
        if (GuildRules.IsQuestClaimed(day.ClaimedMask, index)) throw Err(GameErrorCode.GuildQuestClaimed, questId);
        var progress = GuildRules.QuestProgress(def.Counter, day.StageWins, day.ArenaWins, day.ChallengeClears, day.DonationTier is not null, day.RaidsUsed);
        if (progress < def.Target) throw Err(GameErrorCode.GuildQuestIncomplete, questId);

        day.ClaimedMask |= 1 << index;
        day.UpdatedAt = g.Now;
        g.GrantGuildXp(l.Guild, def.GuildXp);
        g.Touch(l.Guild);
        await g.Db.GuildMembers.Where(m => m.UserId == g.UserId)
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.ContributionInGuild, m => m.ContributionInGuild + def.Contribution), ct);
        player.Contribution = GuildEconomy.AddContribution(player.Contribution, def.Contribution);
        g.Touch(player);
        g.S.AddLedger($"guild:quest:{GameCalendar.GameDay(g.Now)}:{questId}", new { contribution = def.Contribution, guildXp = def.GuildXp, guildId = l.Guild.Id });

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    // ═══ C13 raidGuildBoss ══════════════════════════════════════════════════════════════

    /// <summary>
    /// Đánh boss bang (2.9). Mô phỏng chạy NGOÀI khoá trên ảnh chụp (đọc AsNoTracking); sau đó khoá bang → người chơi → bộ đếm ngày → boss và ÁP
    /// kết quả tuần tự. `requestId` bắt buộc: gặp lại → không chạy trận, không tốn lượt, chỉ đẩy lại view. Seed sinh từ `raidId` do server cấp.
    /// </summary>
    public static async Task RaidAsync(GuildCtx g, RaidRequest? req, CancellationToken ct)
    {
        if (req is null) throw Err(GameErrorCode.Validation, "body");
        if (req.RequestId is not { } requestId || requestId == Guid.Empty) throw Err(GameErrorCode.Validation, "requestId");

        // Gửi lại cùng requestId: lượt đã có → không làm gì, đẩy lại view (kết quả ở personal.lastRaid).
        if (await g.Db.GuildRaids.AsNoTracking().AnyAsync(r => r.UserId == g.UserId && r.RequestId == requestId, ct))
        {
            await g.PushViewsAsync([], ct);
            return;
        }

        // ── Ảnh chụp trước khi mô phỏng (AsNoTracking: không để EF giữ bản cũ khi khoá sau đó) ──
        var guildId = await g.Db.GuildMembers.AsNoTracking().Where(m => m.UserId == g.UserId).Select(m => (Guid?)m.GuildId).FirstOrDefaultAsync(ct)
            ?? throw Err(GameErrorCode.GuildNotMember);
        var today = g.Today;
        var used = await g.Db.GuildMemberDays.AsNoTracking().Where(d => d.UserId == g.UserId && d.GameDay == today).Select(d => (int)d.RaidsUsed).FirstOrDefaultAsync(ct);
        if (used >= g.Cfg.RaidsPerDay) throw Err(GameErrorCode.GuildRaidLimit);

        var profile = await g.S.ProfileAsync(ct);
        var team = GuildRaid.SnapshotTeam(profile);   // FormationInvalid (+ formationCodes)
        var snapshot = await g.Db.GuildBosses.AsNoTracking().FirstOrDefaultAsync(b => b.GuildId == guildId && b.Status == GuildBossStatus.Alive, ct)
            ?? throw Err(GameErrorCode.GuildBossChanged);
        var bossDef = GameContent.GuildBossById[snapshot.BossDefId];

        var raidId = Guid.CreateVersion7();
        var seed = GuildRaid.SeedFor(raidId);
        var run = GuildRaid.Run(bossDef, snapshot.HpLeft, team, seed);
        if (run.Truncated)
            g.S.Logger.LogWarning("Trận boss bang {RaidId} chạm giới hạn {Max} hành động mà chưa kết thúc; ghi hoà (timeoutScore), vẫn tính sát thương {Damage}",
                raidId, GuildRaid.MaxActions, run.DamageRaw);

        // ── Khoá (3.4): guilds → guild_members → guild_players → guild_member_days → guild_bosses ──
        var l = await g.LockOwnGuildAsync(ct);
        var player = await g.LockPlayerAsync(g.UserId, ct);
        var day = await GuildLocks.EnsureAndLockDayAsync(g.Db, g.UserId, today, g.Now, ct);
        if (day.RaidsUsed >= g.Cfg.RaidsPerDay) throw Err(GameErrorCode.GuildRaidLimit);
        var boss = await GuildLocks.LockAliveBossAsync(g.Db, l.Guild.Id, ct);
        // Boss trong ảnh chụp đã gục (người khác áp trước): từ chối, KHÔNG tốn lượt, không ghi gì (rollback).
        if (boss is null || boss.Id != snapshot.Id) throw Err(GameErrorCode.GuildBossChanged);

        var applied = GuildRaid.Applied(run.DamageRaw, boss.HpLeft);
        boss.HpLeft -= applied;
        var killed = boss.HpLeft == 0;
        var reward = g.Cfg.RaidReward;
        var contribution = GuildRules.RaidContribution(applied, reward);
        var raidIndex = day.RaidsUsed + 1;
        day.RaidsUsed++;
        day.UpdatedAt = g.Now;

        g.Db.GuildRaids.Add(new GuildRaidEntity
        {
            Id = raidId, GuildId = l.Guild.Id, BossId = boss.Id, UserId = g.UserId, RequestId = requestId, GameDay = today, RaidIndex = (short)raidIndex,
            Seed = seed, Team = EngineJsonSerialize(team), DamageRaw = (int)Math.Min(int.MaxValue, run.DamageRaw), Damage = (int)applied,
            Outcome = GuildNames.Camel(run.Outcome), Reason = GuildNames.Camel(run.Reason), Rounds = (short)Math.Min(short.MaxValue, run.Rounds),
            Contribution = contribution, KilledBoss = killed, CreatedAt = g.Now,
        });
        await g.Db.GuildMembers.Where(m => m.UserId == g.UserId)
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.ContributionInGuild, m => m.ContributionInGuild + contribution), ct);
        player.Contribution = GuildEconomy.AddContribution(player.Contribution, contribution);
        g.Touch(player);
        g.GrantGuildXp(l.Guild, reward.GuildXp);
        g.Touch(l.Guild);
        g.S.AddLedger($"guild:raid:{raidId:N}", new { contribution, damage = applied, guildXp = reward.GuildXp, bossId = bossDef.Id });

        if (killed)
        {
            // Thưởng chờ nhận cho mọi người ĐANG là thành viên VÀ có ≥ 1 lượt đánh boss này (kể cả người kết liễu).
            var raiders = await g.Db.GuildRaids.AsNoTracking().Where(r => r.BossId == boss.Id).Select(r => r.UserId).Distinct().ToListAsync(ct);
            raiders.Add(g.UserId);
            var memberIds = await g.MemberIdsAsync(l.Guild.Id, ct);
            var candidates = memberIds.Intersect(raiders).Order().ToList();
            var recipients = await EligibleKillRecipientsAsync(g, l.Guild.Id, boss, bossDef, candidates, today, ct);
            var data = EngineJsonSerialize(new { bossId = bossDef.Id, tier = bossDef.Tier, guildName = l.Guild.Name });
            foreach (var uid in recipients)
                g.Db.GuildClaimables.Add(new GuildClaimableEntity
                {
                    Id = Guid.CreateVersion7(), UserId = uid, GuildId = l.Guild.Id, Source = "bossKill", SourceId = boss.Id,
                    Contribution = bossDef.KillContribution, Materials = bossDef.KillReward.Materials, Tokens = bossDef.KillReward.Tokens, Data = data,
                    CreatedAt = g.Now, ExpiresAt = g.Ctx.Clock.NowFor(uid).AddDays(g.Cfg.ClaimableExpiryDays),
                });
            await g.BumpPlayerRevisionAsync(recipients.Where(u => u != g.UserId).ToList(), ct);

            boss.Status = GuildBossStatus.Defeated;
            boss.DefeatedAt = g.Now;
            boss.KillerId = g.UserId;
            boss.KillerName = g.UsernameOfCaller;
            g.Log(l.Guild.Id, GuildLogKind.BossDefeated, g.UserId, g.UsernameOfCaller, data: new { bossId = bossDef.Id, tier = bossDef.Tier });
            // Unique "một boss sống mỗi bang": phải xả trạng thái `defeated` xuống DB TRƯỚC khi chèn boss mới.
            await g.FlushAsync(ct);

            var cycle = boss.Cycle + 1;
            var next = GuildRules.BossForCycle(cycle);
            var hpMax = GuildRules.BossHpMax(next, l.Guild.MemberCount);
            g.Db.GuildBosses.Add(new GuildBossEntity
            {
                Id = Guid.CreateVersion7(), GuildId = l.Guild.Id, Cycle = cycle, Tier = (short)next.Tier, BossDefId = next.Id, HpMax = hpMax, HpLeft = hpMax,
                Status = GuildBossStatus.Alive, SpawnedAt = g.Now,
            });
            g.Log(l.Guild.Id, GuildLogKind.BossSpawned, data: new { bossId = next.Id, tier = next.Tier });
            // Dọn cơ hội: lượt đánh của bang cũ hơn 14 ngày game.
            var oldest = today.AddDays(-14);
            await g.Db.GuildRaids.Where(r => r.GuildId == l.Guild.Id && r.GameDay < oldest).ExecuteDeleteAsync(ct);
        }

        await g.FlushAsync(ct);
        await g.PushViewsAsync(await g.MemberIdsAsync(l.Guild.Id, ct), ct);
    }

    /// <summary>
    /// Ai được thưởng hạ boss (2.9 + chặn kinh tế 2.12). Từ các thành viên hiện tại có ≥ 1 lượt đánh boss này, giữ lại người thoả CẢ HAI:
    /// (1) THÂM NIÊN: vào bang không muộn hơn lúc boss xuất hiện (`joined_at ≤ spawned_at`) HOẶC đã đánh boss này vào một NGÀY GAME TRƯỚC ngày kết liễu —
    /// chặn "nhảy bang": vào bang có boss sắp chết, đánh một lượt, nhận thưởng, rời (hạn chờ rời 24 giờ không đủ chặn);
    /// (2) TRẦN TUẦN: chưa đủ <see cref="GuildConfig.MaxKillRewardsPerWeek"/> thưởng hạ boss (có tài nguyên) tạo trong TUẦN GAME của chính người đó
    /// (tuần theo `Clock.NowFor(người nhận)`). Người bị loại vẫn được tính vào sát thương/CH/XP của lượt; chỉ không có dòng thưởng chờ nhận.
    /// </summary>
    private static async Task<List<Guid>> EligibleKillRecipientsAsync(GuildCtx g, Guid guildId, GuildBossEntity boss, GuildBossDef def,
        List<Guid> candidates, DateOnly today, CancellationToken ct)
    {
        if (candidates.Count == 0) return [];
        var joined = await g.Db.GuildMembers.AsNoTracking().Where(m => m.GuildId == guildId && candidates.Contains(m.UserId))
            .Select(m => new { m.UserId, m.JoinedAt }).ToDictionaryAsync(m => m.UserId, m => m.JoinedAt, ct);
        var earlierRaiders = (await g.Db.GuildRaids.AsNoTracking().Where(r => r.BossId == boss.Id && r.GameDay < today && candidates.Contains(r.UserId))
            .Select(r => r.UserId).Distinct().ToListAsync(ct)).ToHashSet();
        var tenured = candidates.Where(u => (joined.TryGetValue(u, out var at) && at <= boss.SpawnedAt) || earlierRaiders.Contains(u)).ToList();
        if (def.KillReward.Materials <= 0 && def.KillReward.Tokens <= 0) return tenured;

        var windows = tenured.ToDictionary(u => u, u => { var end = GameCalendar.NextWeeklyResetUtc(g.Ctx.Clock.NowFor(u)); return (Start: end.AddDays(-7), End: end); });
        if (windows.Count == 0) return tenured;
        var minStart = windows.Values.Min(w => w.Start);
        var maxEnd = windows.Values.Max(w => w.End);
        var existing = await g.Db.GuildClaimables.AsNoTracking()
            .Where(c => tenured.Contains(c.UserId) && c.Source == "bossKill" && (c.Materials > 0 || c.Tokens > 0) && c.CreatedAt >= minStart && c.CreatedAt < maxEnd)
            .Select(c => new { c.UserId, c.CreatedAt }).ToListAsync(ct);
        var cap = g.Cfg.MaxKillRewardsPerWeek;
        return tenured.Where(u => existing.Count(c => c.UserId == u && c.CreatedAt >= windows[u].Start && c.CreatedAt < windows[u].End) < cap).ToList();
    }

    private static string EngineJsonSerialize(object o) => TramCongHuong.Engine.EngineJson.Serialize(o);

    // ═══ C15 claimGuildReward ═══════════════════════════════════════════════════════════

    /// <summary>
    /// Nhận thưởng hạ boss (2.10) — KHÔNG cần đang ở bang. Không khoá bang: bắt đầu từ `guild_players` của chính mình, rồi dòng thưởng.
    /// ĐV/HL vào hồ sơ qua <see cref="GameSession.SaveProfile"/> + sổ `guild:kill:{bossId:N}`.
    /// </summary>
    public static async Task ClaimRewardAsync(GuildCtx g, Guid claimableId, CancellationToken ct)
    {
        // `last_active_at` TRƯỚC khi khoá người chơi: giữ thứ tự thành viên → người chơi (kick giữ thành viên rồi mới khoá nạn nhân).
        await g.TouchActiveAsync(null, ct);
        var player = await g.LockPlayerAsync(g.UserId, ct);
        var claim = await g.Db.GuildClaimables
            .FromSqlInterpolated($"SELECT * FROM guild_claimables WHERE id = {claimableId} AND user_id = {g.UserId} FOR UPDATE").SingleOrDefaultAsync(ct)
            ?? throw Err(GameErrorCode.NotFound);
        if (claim.ClaimedAt is not null || claim.ExpiresAt <= g.Now) throw Err(GameErrorCode.GuildClaimGone);

        var profile = await g.S.ProfileAsync(ct);
        var next = GuildEconomy.Credit(profile, claim.Materials, claim.Tokens);
        claim.ClaimedAt = g.Now;
        player.Contribution = GuildEconomy.AddContribution(player.Contribution, claim.Contribution);
        g.Touch(player);
        g.S.AddLedger($"guild:kill:{claim.SourceId:N}", new { contribution = claim.Contribution, materials = claim.Materials, tokens = claim.Tokens });
        g.S.SaveProfile(next);

        await g.FlushAsync(ct);
        if (claim.Materials > 0 || claim.Tokens > 0) await g.PushProfileAsync(next, ct);
        await g.PushViewsAsync([], ct);
    }

    // ═══ C14 buyGuildOffer ══════════════════════════════════════════════════════════════

    /// <summary>
    /// Mua một món cửa hàng (2.11). Khoá bang `FOR SHARE` (đọc cấp + tư cách thành viên; không đổi bang — các lượt mua chạy song song,
    /// nhưng kick/trao quyền đang giữ `FOR UPDATE` thì tuần tự) → `guild_players` (khoá luôn các lượt mua của chính người này).
    /// Hạn mức theo USER và theo TUẦN GAME của người gọi.
    /// </summary>
    public static async Task BuyAsync(GuildCtx g, string offerId, CancellationToken ct)
    {
        var gid = await g.Db.GuildMembers.AsNoTracking().Where(m => m.UserId == g.UserId).Select(m => (Guid?)m.GuildId).FirstOrDefaultAsync(ct)
            ?? throw Err(GameErrorCode.GuildNotMember);
        var guild = await GuildLocks.ShareGuildAsync(g.Db, gid, ct) ?? throw Err(GameErrorCode.GuildNotMember);
        // Sau khi giữ SHARE: kick/trao quyền không thể xen vào nữa → tư cách thành viên đọc ở đây ổn định tới hết giao dịch.
        if (!await g.Db.GuildMembers.AsNoTracking().AnyAsync(m => m.UserId == g.UserId && m.GuildId == gid, ct)) throw Err(GameErrorCode.GuildNotMember);
        var offer = g.Cfg.Shop.FirstOrDefault(o => o.Id == offerId) ?? throw Err(GameErrorCode.NotFound);
        if (GuildRules.LevelFor(guild.Xp).Level < offer.RequiredLevel) throw Err(GameErrorCode.GuildShopLocked, offerId);

        var player = await g.LockPlayerAsync(g.UserId, ct);
        var week = GameCalendar.GameWeek(g.Now);
        await g.Db.GuildShopPurchases.Where(p => p.UserId == g.UserId && p.GameWeek != week).ExecuteDeleteAsync(ct);   // dọn tuần cũ
        var bought = await g.Db.GuildShopPurchases.AsNoTracking().Where(p => p.UserId == g.UserId && p.GameWeek == week && p.OfferId == offerId)
            .Select(p => (int)p.Count).FirstOrDefaultAsync(ct);
        if (bought >= offer.WeeklyLimit) throw Err(GameErrorCode.GuildShopLimit, offerId);
        if (player.Contribution < offer.CostContribution) throw Err(GameErrorCode.NotEnoughContribution);

        var n = bought + 1;
        await g.Db.Database.ExecuteSqlInterpolatedAsync(
            $"""
             INSERT INTO guild_shop_purchases (user_id, game_week, offer_id, count, updated_at) VALUES ({g.UserId}, {week}, {offerId}, 1, {g.Now})
             ON CONFLICT (user_id, game_week, offer_id) DO UPDATE SET count = guild_shop_purchases.count + 1, updated_at = {g.Now}
             """, ct);
        player.Contribution -= offer.CostContribution;
        g.Touch(player);
        var profile = await g.S.ProfileAsync(ct);
        var next = GuildEconomy.Credit(profile, offer.Reward.Materials, offer.Reward.Tokens);
        g.S.AddLedger($"guild:shop:{week}:{offerId}:{n}", new { cost = offer.CostContribution, materials = offer.Reward.Materials, tokens = offer.Reward.Tokens });
        g.S.SaveProfile(next);

        await g.FlushAsync(ct);
        await g.PushProfileAsync(next, ct);
        await g.PushViewsAsync([], ct);   // chỉ người mua nhận view
    }
}

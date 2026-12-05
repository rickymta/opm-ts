using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Dựng <see cref="GuildView"/> (docs/DAC-TA-BANG-HOI.md 4.3–4.5) cho một hoặc NHIỀU người nhận. Đọc không theo dõi (AsNoTracking)
/// nên phải gọi SAU khi lệnh đã xả (flush) thay đổi xuống DB trong transaction. Giờ của từng người nhận là
/// <c>clock.NowFor(người nhận)</c> (phụ lục 0.B): phần `personal` và các trường `serverNow/gameDay/next*ResetAt` theo người nhận;
/// phần `hall` dựng MỘT lần cho mỗi (bang, ngày game) rồi chia cho mọi người nhận cùng ngày.
/// </summary>
internal static class GuildViewBuilder
{
    public const int LogPageSize = 30;

    /// <summary>View cho từng người trong `userIds` (người không thuộc bang nào → `hall = null`).</summary>
    public static async Task<Dictionary<Guid, GuildView>> BuildForAsync(GameDbContext db, IReadOnlyCollection<Guid> userIds,
        IGameClock clock, CancellationToken ct)
    {
        var cfg = GameContent.Guild;
        var ids = userIds.Distinct().ToArray();
        var result = new Dictionary<Guid, GuildView>();
        if (ids.Length == 0) return result;

        var nows = ids.ToDictionary(id => id, clock.NowFor);
        var days = ids.ToDictionary(id => id, id => GuildClock.GameDate(nows[id]));
        var weeks = ids.ToDictionary(id => id, id => GameCalendar.GameWeek(nows[id]));
        var dayList = days.Values.Distinct().ToArray();
        var weekList = weeks.Values.Distinct().ToArray();

        var memberships = (await db.GuildMembers.AsNoTracking().Where(m => ids.Contains(m.UserId)).ToListAsync(ct)).ToDictionary(m => m.UserId);
        var players = (await db.GuildPlayers.AsNoTracking().Where(p => ids.Contains(p.UserId)).ToListAsync(ct)).ToDictionary(p => p.UserId);
        var dayRows = await db.GuildMemberDays.AsNoTracking().Where(d => ids.Contains(d.UserId) && dayList.Contains(d.GameDay)).ToListAsync(ct);
        var shopRows = await db.GuildShopPurchases.AsNoTracking().Where(p => ids.Contains(p.UserId) && weekList.Contains(p.GameWeek)).ToListAsync(ct);
        var claimRows = await db.GuildClaimables.AsNoTracking().Where(c => ids.Contains(c.UserId) && c.ClaimedAt == null)
            .OrderByDescending(c => c.CreatedAt).ToListAsync(ct);
        var raidRows = await db.GuildRaids.AsNoTracking().Where(r => ids.Contains(r.UserId) && dayList.Contains(r.GameDay)).ToListAsync(ct);
        var raidBossIds = raidRows.Select(r => r.BossId).Distinct().ToArray();
        var raidBosses = raidBossIds.Length == 0
            ? new Dictionary<Guid, GuildBossEntity>()
            : (await db.GuildBosses.AsNoTracking().Where(b => raidBossIds.Contains(b.Id)).ToListAsync(ct)).ToDictionary(b => b.Id);

        // `unlocked` của người ngoài bang cần hồ sơ (đã qua màn mở khoá chưa).
        var outsiders = ids.Where(id => !memberships.ContainsKey(id)).ToArray();
        var unlockedOutsiders = new HashSet<Guid>();
        if (outsiders.Length > 0)
        {
            var profiles = await db.Profiles.AsNoTracking().Where(p => outsiders.Contains(p.UserId)).Select(p => new { p.UserId, p.Data }).ToListAsync(ct);
            foreach (var p in profiles)
            {
                var read = ProfileMigrator.Read(p.Data);
                if (read.IsUsable && Progression.IsStageCleared(read.Profile!, cfg.UnlockStageId)) unlockedOutsiders.Add(p.UserId);
            }
        }

        var halls = new Dictionary<(Guid GuildId, DateOnly Day), HallBuild?>();
        foreach (var id in ids)
        {
            var now = nows[id];
            var day = days[id];
            var week = weeks[id];
            memberships.TryGetValue(id, out var membership);
            players.TryGetValue(id, out var player);
            var dayRow = dayRows.FirstOrDefault(d => d.UserId == id && d.GameDay == day);

            HallBuild? hall = null;
            if (membership is not null)
            {
                var key = (membership.GuildId, day);
                if (!halls.TryGetValue(key, out hall))
                    halls[key] = hall = await BuildHallAsync(db, membership.GuildId, day, ct);
            }
            var isMember = membership is not null && hall is not null;

            var today = new GuildTodayView(dayRow?.StageWins ?? 0, dayRow?.ArenaWins ?? 0, dayRow?.ChallengeClears ?? 0,
                dayRow?.DonationTier is { } t ? GuildNames.ParseTier(t) : null, dayRow?.RaidsUsed ?? 0, cfg.RaidsPerDay);

            var quests = isMember
                ? cfg.Quests.Select((q, i) => new GuildQuestProgress(q.Id,
                    GuildRules.QuestProgress(q.Counter, today.StageWins, today.ArenaWins, today.ChallengeClears, today.DonationTier is not null, today.RaidsUsed),
                    q.Target, GuildRules.IsQuestClaimed(dayRow?.ClaimedMask ?? 0, i))).ToList()
                : [];

            var shop = cfg.Shop.Select(o => new GuildShopPurchaseView(o.Id,
                shopRows.Where(p => p.UserId == id && p.GameWeek == week && p.OfferId == o.Id).Sum(p => (int)p.Count))).ToList();

            var lastRaid = raidRows.Where(r => r.UserId == id && r.GameDay == day).OrderByDescending(r => r.RaidIndex).FirstOrDefault() is { } raid
                ? ToRaidResult(raid, raidBosses.GetValueOrDefault(raid.BossId))
                : null;

            var claimables = claimRows.Where(c => c.UserId == id && c.ExpiresAt > now).Select(ToClaimable).ToList();

            var personal = new GuildPersonalView(
                Revision: player?.Revision ?? 0,
                GuildId: isMember ? membership!.GuildId : null,
                Unlocked: isMember || unlockedOutsiders.Contains(id),
                JoinCooldownUntil: GuildRules.InCooldown(player?.JoinCooldownUntil, now) ? GameCalendar.FormatUtc(player!.JoinCooldownUntil!.Value) : null,
                Contribution: player?.Contribution ?? 0,
                Role: isMember ? GuildNames.ParseRole(membership!.Role) : null,
                JoinedAt: isMember ? GameCalendar.FormatUtc(membership!.JoinedAt) : null,
                Today: today, Quests: quests, Shop: shop, LastRaid: lastRaid, Claimables: claimables);

            GuildHallView? hallView = null;
            if (isMember)
            {
                var mine = hall!.Mine.TryGetValue(id, out var m) ? m : (Rank: (int?)null, Damage: 0L);
                hallView = hall.View with { Boss = hall.View.Boss with { MyRank = mine.Rank, MyDamageToday = mine.Damage } };
            }

            result[id] = new GuildView(GameCalendar.FormatUtc(now), GameCalendar.GameDay(now),
                GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(now)), GameCalendar.FormatUtc(GameCalendar.NextWeeklyResetUtc(now)),
                personal, hallView);
        }
        return result;
    }

    private sealed record HallBuild(GuildHallView View, Dictionary<Guid, (int? Rank, long Damage)> Mine);

    private static async Task<HallBuild?> BuildHallAsync(GameDbContext db, Guid guildId, DateOnly day, CancellationToken ct)
    {
        var cfg = GameContent.Guild;
        var guild = await db.Guilds.AsNoTracking().FirstOrDefaultAsync(g => g.Id == guildId, ct);
        if (guild is null) return null;

        var memberRows = await (from m in db.GuildMembers.AsNoTracking()
                                join u in db.Users.AsNoTracking() on m.UserId equals u.Id
                                where m.GuildId == guildId
                                select new { Member = m, u.Username }).ToListAsync(ct);
        var memberIds = memberRows.Select(r => r.Member.UserId).ToArray();
        var memberDays = (await db.GuildMemberDays.AsNoTracking().Where(d => memberIds.Contains(d.UserId) && d.GameDay == day).ToListAsync(ct))
            .ToDictionary(d => d.UserId);

        var members = GuildRules.OrderMembers(memberRows, r => GuildNames.ParseRole(r.Member.Role), r => r.Member.ContributionInGuild, r => r.Member.JoinedAt)
            .Select(r => new GuildMemberView(r.Member.UserId, r.Username, GuildNames.ParseRole(r.Member.Role),
                GameCalendar.FormatUtc(r.Member.JoinedAt), GameCalendar.FormatUtc(GuildRules.CoarseActiveAt(r.Member.LastActiveAt)), r.Member.ContributionInGuild,
                memberDays.TryGetValue(r.Member.UserId, out var md) && md.DonationTier is not null,
                memberDays.TryGetValue(r.Member.UserId, out var md2) ? md2.RaidsUsed : 0))
            .ToList();

        var logRows = await db.GuildLog.AsNoTracking().Where(l => l.GuildId == guildId).OrderByDescending(l => l.Id).Take(LogPageSize + 1).ToListAsync(ct);
        var log = logRows.Take(LogPageSize).Select(ToLogEntry).ToList();

        var alive = await db.GuildBosses.AsNoTracking().FirstOrDefaultAsync(b => b.GuildId == guildId && b.Status == GuildBossStatus.Alive, ct);
        var lastDefeatedRow = await db.GuildBosses.AsNoTracking().Where(b => b.GuildId == guildId && b.Status == GuildBossStatus.Defeated)
            .OrderByDescending(b => b.Cycle).FirstOrDefaultAsync(ct);

        // Sát thương hôm nay (mọi boss) của bang: gom theo người đánh.
        var raidAgg = await db.GuildRaids.AsNoTracking().Where(r => r.GuildId == guildId && r.GameDay == day)
            .GroupBy(r => r.UserId).Select(g => new { UserId = g.Key, Damage = g.Sum(r => (long)r.Damage), Raids = g.Count() }).ToListAsync(ct);
        var raiderIds = raidAgg.Select(r => r.UserId).ToArray();
        var names = raiderIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await db.Users.AsNoTracking().Where(u => raiderIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Username, ct);
        var ranked = raidAgg.Select(r => new { r.UserId, Name = names.GetValueOrDefault(r.UserId, ""), r.Damage, r.Raids })
            .OrderByDescending(r => r.Damage).ThenBy(r => r.Name, StringComparer.Ordinal).ToList();
        var ranking = ranked.Take(10).Select((r, i) => new GuildDamageRow(i + 1, r.UserId, r.Name, r.Damage, r.Raids)).ToList();
        var mine = new Dictionary<Guid, (int? Rank, long Damage)>();
        for (var i = 0; i < ranked.Count; i++) mine[ranked[i].UserId] = (i + 1, ranked[i].Damage);

        string? editedBy = guild.NoticeEditedBy is { } eb
            ? await db.Users.AsNoTracking().Where(u => u.Id == eb).Select(u => u.Username).FirstOrDefaultAsync(ct)
            : null;

        var level = GuildRules.LevelFor(guild.Xp, cfg);
        // Bang luôn có đúng một boss `alive`; thiếu (dữ liệu hỏng) thì dựng boss tượng trưng để view không gãy.
        var bossView = alive is null
            ? new GuildBossView(Guid.Empty, cfg.Bosses[0].Id, 1, 1, 0, 0, GameCalendar.FormatUtc(guild.CreatedAt), [], null, 0, null)
            : new GuildBossView(alive.Id, alive.BossDefId, alive.Tier, alive.Cycle, alive.HpMax, alive.HpLeft, GameCalendar.FormatUtc(alive.SpawnedAt),
                ranking, null, 0,
                lastDefeatedRow is null ? null : new GuildDefeatedBoss(lastDefeatedRow.BossDefId, lastDefeatedRow.Tier, lastDefeatedRow.KillerName,
                    GameCalendar.FormatUtc(lastDefeatedRow.DefeatedAt ?? lastDefeatedRow.SpawnedAt)));

        var view = new GuildHallView(guild.Id, guild.Revision, guild.Name, guild.EmblemId, guild.Motto, guild.Notice,
            guild.NoticeEditedAt is { } ea ? GameCalendar.FormatUtc(ea) : null, editedBy, guild.Open, level.Level, guild.Xp, level.LevelXp,
            level.NextLevelXp, level.Capacity, guild.MemberCount, GameCalendar.FormatUtc(guild.CreatedAt), members, log, logRows.Count > LogPageSize,
            bossView, new GuildHallToday(members.Count(m => m.DonatedToday), (int)raidAgg.Sum(r => (long)r.Raids), raidAgg.Sum(r => r.Damage)));
        return new HallBuild(view, mine);
    }

    public static GuildLogEntryView ToLogEntry(GuildLogEntity l) =>
        new(l.Id, GuildNames.ParseLogKind(l.Kind), GameCalendar.FormatUtc(l.CreatedAt), l.ActorName, l.TargetName, ParseParams(l.Data));

    private static IReadOnlyDictionary<string, object> ParseParams(string? data)
    {
        var result = new Dictionary<string, object>();
        if (string.IsNullOrEmpty(data)) return result;
        using var doc = JsonDocument.Parse(data);
        if (doc.RootElement.ValueKind != JsonValueKind.Object) return result;
        foreach (var p in doc.RootElement.EnumerateObject())
        {
            switch (p.Value.ValueKind)
            {
                case JsonValueKind.String: result[p.Name] = p.Value.GetString()!; break;
                case JsonValueKind.Number: result[p.Name] = p.Value.TryGetInt64(out var n) ? n : p.Value.GetDouble(); break;
                case JsonValueKind.True: result[p.Name] = true; break;
                case JsonValueKind.False: result[p.Name] = false; break;
            }
        }
        return result;
    }

    private static GuildRaidResult ToRaidResult(GuildRaidEntity r, GuildBossEntity? boss) =>
        new(r.Id, r.RequestId, boss?.BossDefId ?? "", boss?.Tier ?? 0, r.RaidIndex, r.Damage,
            Enum.Parse<BattleOutcome>(r.Outcome, ignoreCase: true), Enum.Parse<BattleEndReason>(r.Reason, ignoreCase: true),
            r.Rounds, r.Contribution, r.KilledBoss, GameCalendar.FormatUtc(r.CreatedAt));

    private static GuildClaimableView ToClaimable(GuildClaimableEntity c)
    {
        string bossId = "", guildName = "";
        var tier = 0;
        using var doc = JsonDocument.Parse(c.Data);
        if (doc.RootElement.ValueKind == JsonValueKind.Object)
        {
            if (doc.RootElement.TryGetProperty("bossId", out var b) && b.ValueKind == JsonValueKind.String) bossId = b.GetString()!;
            if (doc.RootElement.TryGetProperty("tier", out var t) && t.TryGetInt32(out var ti)) tier = ti;
            if (doc.RootElement.TryGetProperty("guildName", out var g) && g.ValueKind == JsonValueKind.String) guildName = g.GetString()!;
        }
        return new GuildClaimableView(c.Id, GuildClaimSource.BossKill, bossId, tier, guildName, c.Contribution, c.Materials, c.Tokens,
            GameCalendar.FormatUtc(c.CreatedAt), GameCalendar.FormatUtc(c.ExpiresAt));
    }
}

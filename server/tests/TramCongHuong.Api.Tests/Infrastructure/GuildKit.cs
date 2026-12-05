using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Tests.Infrastructure;

/// <summary>Đồ nghề test Bang Hội (docs/DAC-TA-BANG-HOI.md 7.2): mở khoá hồ sơ, lập/vào bang, dựng bang thẳng vào DB, đọc view.</summary>
public static class GuildKit
{
    private static readonly Random Rng = new();

    /// <summary>Tên bang hợp lệ, ≤ 16 ký tự, gần như không trùng giữa các test.</summary>
    public static string UniqueName()
    {
        lock (Rng) return "Hải Âu " + new string(Enumerable.Range(0, 6).Select(_ => (char)('a' + Rng.Next(26))).ToArray());
    }

    /// <summary>Sửa trực tiếp hồ sơ trong DB (dựng tình huống mà chơi thật tốn nhiều lượt).</summary>
    public static Task EditProfileAsync(ApiFixture api, Guid userId, Action<Profile> edit) => api.WithDbAsync(async db =>
    {
        var row = await db.Profiles.SingleAsync(p => p.UserId == userId);
        var profile = ProfileMigrator.Load(row.Data).Profile;
        edit(profile);
        row.Data = ProfileJson.Serialize(profile);
        row.Revision++;
        await db.SaveChangesAsync();
    });

    /// <summary>Hồ sơ đã qua z1s1–z1s4, có `materials` ĐV, đội chiến dịch mặc định; đã xả thông điệp (tạo dòng hồ sơ bằng sync trước).</summary>
    public static readonly string[] RaidHeroes = ["de_chan", "tia_noi", "va_mach", "canh_vit", "diem_neo", "khoan_tang"];

    public static async Task<Player> UnlockAsync(Player p, int materials = 5000)
    {
        await p.SyncProfileAsync();
        await EditProfileAsync(p.Api, p.Id, x =>
        {
            foreach (var id in new[] { "z1s1", "z1s2", "z1s3", "z1s4" }) x.Stages[id] = new StageProgress { Clears = 1, BestRounds = 5 };
            x.Resources.Materials = materials;
            // Đội 6 người cấp 5 như người vừa qua z1s4: đội 3 người khởi đầu không chạm được boss (sát thương 0 trong 15 vòng).
            foreach (var id in RaidHeroes) x.Roster[id] = new RosterEntry { Level = 5 };
            x.Formations.Campaign = ["diem_neo", "de_chan", "canh_vit", "tia_noi", "va_mach", "khoan_tang"];
            x.Tutorial = TutorialStep.Done;
        });
        return p;
    }

    public static async Task<Player> NewUnlockedAsync(ApiFixture api, int materials = 5000) => await UnlockAsync(await Player.CreateAsync(api), materials);

    // ── Đọc view ─────────────────────────────────────────────────────────────────────────

    /// <summary>Gửi `POST /api/guild/sync` (sau khi xả hàng đợi) và trả `guildUpdated`.</summary>
    public static async Task<JsonElement> ViewAsync(Player p)
    {
        await p.DrainAsync();
        await p.AcceptAsync(p.PostAsync("/api/guild/sync"));
        return await p.Hub.WaitForAsync("guildUpdated");
    }

    public static JsonElement Hall(JsonElement view) => view.GetProperty("hall");
    public static JsonElement Personal(JsonElement view) => view.GetProperty("personal");
    public static string? Str(JsonElement el, string name) => el.GetProperty(name).ValueKind == JsonValueKind.Null ? null : el.GetProperty(name).GetString();
    public static Guid GuildIdOf(JsonElement view) => Guid.Parse(Personal(view).GetProperty("guildId").GetString()!);

    public static JsonElement MemberOf(JsonElement view, Guid userId) =>
        Hall(view).GetProperty("members").Items().First(m => m.GetProperty("userId").GetString() == userId.ToString());

    // ── Lệnh qua HTTP ────────────────────────────────────────────────────────────────────

    /// <summary>Lệnh phải 202; chờ `guildUpdated` ĐẦU TIÊN đến sau lệnh (đã xả trước đó) và trả nó.</summary>
    public static async Task<JsonElement> OkAsync(Player p, HttpMethod method, string path, object? body = null)
    {
        await p.DrainAsync();
        await p.AcceptAsync(p.SendAsync(method, path, body));
        return await p.Hub.WaitForAsync("guildUpdated");
    }

    public static Task<JsonElement> CreateAsync(Player p, string? name = null, string emblem = "hai_au", string motto = "Cùng ra khơi") =>
        OkAsync(p, HttpMethod.Post, "/api/guilds", new { name = name ?? UniqueName(), emblemId = emblem, motto });

    public static Task<JsonElement> JoinAsync(Player p, Guid guildId) => OkAsync(p, HttpMethod.Post, $"/api/guilds/{guildId}/join");

    public static Task<JsonElement> DonateAsync(Player p, string tier) => OkAsync(p, HttpMethod.Post, "/api/guild/donate", new { tier });

    // ── Dựng bang thẳng vào DB (không qua luật mở khoá / phí) ────────────────────────────

    public sealed record SeedMember(Guid UserId, string Role = GuildRoles.Member, long Contribution = 0);

    /// <summary>
    /// Chèn bang + thành viên + boss bậc 1 trực tiếp. `fakeMembers` tài khoản phụ (không có hub) được thêm làm Thành viên để dựng
    /// bang gần đầy. `member_count` = tổng số dòng thành viên (hoặc `memberCountColumn` để dựng bang "gần đầy" mà không cần tạo tài khoản phụ).
    /// </summary>
    public static async Task<Guid> SeedGuildAsync(ApiFixture api, string? name, IReadOnlyList<SeedMember> members, int fakeMembers = 0,
        long xp = 0, bool open = true, int? memberCountColumn = null)
    {
        var all = members.ToList();
        for (var i = 0; i < fakeMembers; i++)
        {
            using var u = await api.RegisterAsync();
            all.Add(new SeedMember(u.Id));
        }
        var n = GuildText.NormalizeName(name ?? UniqueName());
        var guildId = Guid.CreateVersion7();
        var now = DateTime.UtcNow;
        var boss = GuildRules.BossForCycle(1);
        var hp = GuildRules.BossHpMax(boss, all.Count);
        await api.WithDbAsync(async db =>
        {
            db.Guilds.Add(new GuildEntity
            {
                Id = guildId, Name = n.Display, NameKey = n.Key, EmblemId = "hai_au", Motto = "", Notice = "", Open = open, Xp = xp,
                MemberCount = memberCountColumn ?? all.Count, Revision = 1, CreatedAt = now, UpdatedAt = now,
            });
            foreach (var m in all)
                db.GuildMembers.Add(new GuildMemberEntity
                {
                    UserId = m.UserId, GuildId = guildId, Role = m.Role, JoinedAt = now, LastActiveAt = now, ContributionInGuild = m.Contribution,
                });
            // Như luồng thật: mọi thành viên có dòng người chơi (tạo lúc lập / vào bang).
            var have = (await db.GuildPlayers.Where(p => all.Select(m => m.UserId).Contains(p.UserId)).Select(p => p.UserId).ToListAsync()).ToHashSet();
            foreach (var m in all.Where(m => !have.Contains(m.UserId)))
                db.GuildPlayers.Add(new GuildPlayerEntity { UserId = m.UserId, Contribution = 0, Revision = 1, UpdatedAt = now });
            db.GuildBosses.Add(new GuildBossEntity
            {
                Id = Guid.CreateVersion7(), GuildId = guildId, Cycle = 1, Tier = (short)boss.Tier, BossDefId = boss.Id, HpMax = hp, HpLeft = hp,
                Status = GuildBossStatus.Alive, SpawnedAt = now,
            });
            await db.SaveChangesAsync();
        });
        return guildId;
    }

    public static Task<Guid> SeedGuildAsync(ApiFixture api, params SeedMember[] members) => SeedGuildAsync(api, null, members);

    /// <summary>Bang với Thuyền trưởng, rồi Phó bang / Thành viên theo thứ tự: `SeedGuildAsync(api, leader, officer, member…)` — người đầu là Thuyền trưởng, người thứ hai Phó bang, còn lại Thành viên.</summary>
    public static Task<Guid> SeedGuildAsync(ApiFixture api, Player leader, params Player[] rest) =>
        SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader), .. rest.Select((p, i) => new SeedMember(p.Id, i == 0 ? GuildRoles.Officer : GuildRoles.Member))]);

    // ── Đọc DB ───────────────────────────────────────────────────────────────────────────

    public static Task<GuildEntity?> GuildRowAsync(ApiFixture api, Guid guildId) =>
        api.WithDbAsync(db => db.Guilds.AsNoTracking().FirstOrDefaultAsync(g => g.Id == guildId));

    public static Task<List<GuildMemberEntity>> MembersAsync(ApiFixture api, Guid guildId) =>
        api.WithDbAsync(db => db.GuildMembers.AsNoTracking().Where(m => m.GuildId == guildId).OrderBy(m => m.UserId).ToListAsync());

    public static Task<GuildMemberEntity?> MemberRowAsync(ApiFixture api, Guid userId) =>
        api.WithDbAsync(db => db.GuildMembers.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId));

    public static Task<GuildPlayerEntity?> PlayerRowAsync(ApiFixture api, Guid userId) =>
        api.WithDbAsync(db => db.GuildPlayers.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId));

    public static Task ClearCooldownAsync(ApiFixture api, params Guid[] userIds) => api.WithDbAsync(db =>
        db.GuildPlayers.Where(p => userIds.Contains(p.UserId)).ExecuteUpdateAsync(u => u.SetProperty(p => p.JoinCooldownUntil, (DateTime?)null)));

    public static Task<List<GuildLogEntity>> LogAsync(ApiFixture api, Guid guildId) =>
        api.WithDbAsync(db => db.GuildLog.AsNoTracking().Where(l => l.GuildId == guildId).OrderByDescending(l => l.Id).ToListAsync());

    public static Task<List<(string TxId, string? Payload)>> GuildLedgerAsync(ApiFixture api, Guid userId) => api.WithDbAsync(async db =>
        (await db.RewardLedger.AsNoTracking().Where(l => l.UserId == userId && l.TxId.StartsWith("guild:")).OrderBy(l => l.Id)
            .Select(l => new { l.TxId, l.Payload }).ToListAsync()).Select(l => (l.TxId, l.Payload)).ToList());

    // ── Boss ─────────────────────────────────────────────────────────────────────────────

    public static Task<JsonElement> RaidAsync(Player p, Guid? requestId = null) =>
        OkAsync(p, HttpMethod.Post, "/api/guild/boss/raid", new { requestId = requestId ?? Guid.NewGuid() });

    public static Task<ApiResult> RawRaidAsync(Player p, Guid? requestId = null) =>
        p.PostAsync("/api/guild/boss/raid", new { requestId = requestId ?? Guid.NewGuid() });

    /// <summary>Đặt máu boss ĐANG SỐNG (và máu tối đa nếu truyền) để dựng "boss gần chết".</summary>
    public static Task SetBossHpAsync(ApiFixture api, Guid guildId, long hpLeft, long? hpMax = null) => api.WithDbAsync(db =>
        db.GuildBosses.Where(b => b.GuildId == guildId && b.Status == GuildBossStatus.Alive)
            .ExecuteUpdateAsync(u => u.SetProperty(b => b.HpLeft, hpLeft).SetProperty(b => b.HpMax, b => hpMax ?? b.HpMax)));

    public static Task<GuildBossEntity> AliveBossAsync(ApiFixture api, Guid guildId) =>
        api.WithDbAsync(db => db.GuildBosses.AsNoTracking().SingleAsync(b => b.GuildId == guildId && b.Status == GuildBossStatus.Alive));

    public static Task<List<GuildRaidEntity>> RaidsOfAsync(ApiFixture api, Guid userId) =>
        api.WithDbAsync(db => db.GuildRaids.AsNoTracking().Where(r => r.UserId == userId).OrderBy(r => r.CreatedAt).ThenBy(r => r.RaidIndex).ToListAsync());

    public static Task<List<GuildClaimableEntity>> ClaimablesOfAsync(ApiFixture api, Guid userId) =>
        api.WithDbAsync(db => db.GuildClaimables.AsNoTracking().Where(c => c.UserId == userId).OrderBy(c => c.CreatedAt).ToListAsync());

    /// <summary>Cho hero khởi đầu lên cấp để thắng trận thật nhanh (chiến thắng chắc cho test đếm trận).</summary>
    public static Task StrongTeamAsync(ApiFixture api, Guid userId, int level = 12) => EditProfileAsync(api, userId, x =>
    {
        foreach (var id in RaidHeroes) x.Roster[id].Level = level;
    });

    public static int Materials(JsonElement profileView) => profileView.At("profile", "resources", "materials").GetInt32();
}

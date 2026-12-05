using TramCongHuong.Content;

namespace TramCongHuong.Game;

public readonly record struct GuildLevelInfo(int Level, long LevelXp, long? NextLevelXp, int Capacity);

/// <summary>Vai trò sau khi trao quyền: vai trò mới của Thuyền trưởng cũ.</summary>
public readonly record struct TransferOutcome(GuildRole OldLeaderRole);

/// <summary>
/// Luật thuần của Bang Hội (docs/DAC-TA-BANG-HOI.md mục 2): cấp, sức chứa, ma trận quyền, trao quyền, hạn chờ, quyên góp, máu boss, CH lượt đánh.
/// Mọi giờ do người gọi truyền vào (`utcNow` UTC), không đọc đồng hồ hệ thống.
/// </summary>
public static class GuildRules
{
    static GuildConfig Cfg => GameContent.Guild;

    // ── Cấp bang ─────────────────────────────────────────────────────────────────────────

    /// <summary>Cấp = cấp lớn nhất có `xpRequired ≤ xp` (xp âm coi như 0). `NextLevelXp = null` ở cấp tối đa.</summary>
    public static GuildLevelInfo LevelFor(long xp, GuildConfig? cfg = null)
    {
        var levels = (cfg ?? Cfg).Levels;
        var idx = 0;
        for (var i = 0; i < levels.Count; i++)
            if (levels[i].XpRequired <= Math.Max(0, xp)) idx = i;
        var cur = levels[idx];
        return new GuildLevelInfo(cur.Level, cur.XpRequired, idx + 1 < levels.Count ? levels[idx + 1].XpRequired : null, cur.Capacity);
    }

    public static int CapacityFor(long xp) => LevelFor(xp).Capacity;

    /// <summary>Các cấp vượt qua khi xp đi từ `oldXp` lên `newXp` (mỗi cấp một phần tử, tăng dần).</summary>
    public static IReadOnlyList<int> LevelsCrossed(long oldXp, long newXp)
    {
        var from = LevelFor(oldXp).Level;
        var to = LevelFor(newXp).Level;
        return Enumerable.Range(from + 1, Math.Max(0, to - from)).ToList();
    }

    // ── Quyền ────────────────────────────────────────────────────────────────────────────

    /// <summary>Tên hành động dùng làm `detail` của `guildForbidden`.</summary>
    public static string ActionName(GuildAction action) => action switch
    {
        GuildAction.Notice => "notice",
        GuildAction.Open => "open",
        GuildAction.Settings => "settings",
        GuildAction.Kick => "kick",
        GuildAction.Promote => "promote",
        GuildAction.Demote => "demote",
        GuildAction.Transfer => "transfer",
        GuildAction.Disband => "disband",
        _ => throw new ArgumentOutOfRangeException(nameof(action)),
    };

    /// <summary>
    /// Ma trận quyền 2.6. `target` chỉ có nghĩa với `Kick` (Phó bang chỉ mời rời được Thành viên; Thuyền trưởng mời rời mọi người
    /// khác mình — việc "không phải chính mình" do người gọi kiểm). Các hành động còn lại không phụ thuộc mục tiêu.
    /// Giải tán ở đây chỉ kiểm VAI TRÒ; điều kiện "một mình" kiểm riêng.
    /// </summary>
    public static bool Can(GuildRole actor, GuildAction action, GuildRole? target = null) => action switch
    {
        GuildAction.Notice or GuildAction.Open => actor is GuildRole.Leader or GuildRole.Officer,
        GuildAction.Settings or GuildAction.Promote or GuildAction.Demote or GuildAction.Transfer or GuildAction.Disband
            => actor == GuildRole.Leader,
        GuildAction.Kick => actor == GuildRole.Leader || (actor == GuildRole.Officer && target == GuildRole.Member),
        _ => false,
    };

    /// <summary>Vai trò của Thuyền trưởng cũ sau khi trao quyền cho `targetRole` khi bang đang có `officerCount` Phó bang (mục tiêu đã tính trong đó nếu là Phó bang).</summary>
    public static TransferOutcome Transfer(int officerCount, GuildRole targetRole, int? maxOfficers = null)
    {
        var after = officerCount - (targetRole == GuildRole.Officer ? 1 : 0) + 1; // + Thuyền trưởng cũ nếu thành Phó bang
        return new TransferOutcome(after <= (maxOfficers ?? Cfg.MaxOfficers) ? GuildRole.Officer : GuildRole.Member);
    }

    /// <summary>Sắp thành viên: Thuyền trưởng → Phó bang → Thành viên, rồi CH trong bang giảm dần, rồi gia nhập sớm hơn trước.</summary>
    public static IEnumerable<T> OrderMembers<T>(IEnumerable<T> members, Func<T, GuildRole> role, Func<T, long> contribution, Func<T, DateTime> joinedAt) =>
        members.OrderBy(m => (int)role(m)).ThenByDescending(contribution).ThenBy(joinedAt);

    // ── Hạn chờ ──────────────────────────────────────────────────────────────────────────

    /// <summary>Rời tự nguyện: `now của người gọi + 24 giờ`.</summary>
    public static DateTime LeaveCooldownUntil(DateTime callerNow) => callerNow.AddHours(Cfg.LeaveCooldownHours);

    /// <summary>Bị mời rời: `now THEO ĐỒNG HỒ CỦA NẠN NHÂN + 2 giờ` (phụ lục 0.B).</summary>
    public static DateTime KickCooldownUntil(DateTime victimNow) => victimNow.AddHours(Cfg.KickCooldownHours);

    /// <summary>Còn hạn chờ khi `until > now` (đúng mốc hết hạn thì đã hết).</summary>
    public static bool InCooldown(DateTime? until, DateTime now) => until is { } u && u > now;

    // ── Quyên góp ────────────────────────────────────────────────────────────────────────

    public static GuildDonationDef Donation(GuildDonationTier tier) => Cfg.Donations.First(d => d.Tier == tier);

    // ── Riêng tư ─────────────────────────────────────────────────────────────────────────

    /// <summary>`lastActiveAt` gửi cho thành viên khác được làm tròn XUỐNG GIỜ (UTC): client chỉ hiện "x giờ/ngày trước".</summary>
    public static DateTime CoarseActiveAt(DateTime utc) =>
        new(utc.Ticks - utc.Ticks % TimeSpan.TicksPerHour, DateTimeKind.Utc);

    // ── Nhiệm vụ (đọc tiến độ ở A1; đếm trận + nhận thưởng ở A2) ─────────────────────────

    /// <summary>Tiến độ hôm nay của một nhiệm vụ từ bộ đếm ngày của người chơi (`donations` = đã góp ? 1 : 0; `raids` = số lượt đánh boss).</summary>
    public static int QuestProgress(GuildQuestCounter counter, int stageWins, int arenaWins, int challengeClears, bool donated, int raidsUsed) => counter switch
    {
        GuildQuestCounter.StageWins => stageWins,
        GuildQuestCounter.ArenaWins => arenaWins,
        GuildQuestCounter.ChallengeClears => challengeClears,
        GuildQuestCounter.Donations => donated ? 1 : 0,
        GuildQuestCounter.Raids => raidsUsed,
        _ => 0,
    };

    /// <summary>Bit của nhiệm vụ trong `claimed_mask` = vị trí trong content (`q_campaign` = bit 0 …).</summary>
    public static bool IsQuestClaimed(int claimedMask, int questIndex) => (claimedMask >> questIndex & 1) == 1;

    // ── Boss (dùng ở A1 khi lập bang; phần đánh boss ở A3) ───────────────────────────────

    /// <summary>Boss của chu kỳ `cycle` (≥ 1): bậc 1 → 2 → 3 → 3 … (sau phần tử cuối lặp lại phần tử cuối).</summary>
    public static GuildBossDef BossForCycle(int cycle)
    {
        var bosses = Cfg.Bosses;
        return bosses[Math.Clamp(cycle - 1, 0, bosses.Count - 1)];
    }

    /// <summary>`hpMax = hpPerMember × clamp(memberCount, minFactor, maxFactor)`.</summary>
    public static long BossHpMax(GuildBossDef boss, int memberCount) =>
        (long)boss.HpPerMember * Math.Clamp(memberCount, boss.MinMemberFactor, boss.MaxMemberFactor);

    /// <summary>CH của một lượt đánh boss: `min(max, base + floor(applied / damagePerContribution))`.</summary>
    public static int RaidContribution(long appliedDamage, GuildRaidRewardDef? reward = null)
    {
        var r = reward ?? Cfg.RaidReward;
        var extra = Math.Max(0, appliedDamage) / r.DamagePerContribution;
        return (int)Math.Min(r.MaxContribution, r.BaseContribution + extra);
    }
}

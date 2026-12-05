using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

// Kiểu trên dây của Bang Hội — khớp src/contracts/guild.ts (docs/DAC-TA-BANG-HOI.md 4.2–4.3). Mọi mốc thời gian là chuỗi
// `GameCalendar.FormatUtc`. Body request: mọi trường nullable để tự kiểm và trả `validation` có `detail`.

public sealed record CreateGuildRequest(string? Name, string? EmblemId, string? Motto);
public sealed record GuildSettingsPatch(string? Notice, bool? Open, string? Motto, string? EmblemId);
public sealed record DonateRequest(GuildDonationTier? Tier);
public sealed record RaidRequest(Guid? RequestId);
public sealed record DisbandGuildRequest(bool? Confirm);

/// <summary>Đẩy qua hub `guildUpdated`. Hai phần (`personal`, `hall`) có revision riêng.</summary>
public sealed record GuildView(string ServerNow, string GameDay, string NextDailyResetAt, string NextWeeklyResetAt,
    GuildPersonalView Personal, GuildHallView? Hall);

public sealed record GuildPersonalView(long Revision, Guid? GuildId, bool Unlocked, string? JoinCooldownUntil, int Contribution,
    GuildRole? Role, string? JoinedAt, GuildTodayView Today, IReadOnlyList<GuildQuestProgress> Quests,
    IReadOnlyList<GuildShopPurchaseView> Shop, GuildRaidResult? LastRaid, IReadOnlyList<GuildClaimableView> Claimables);

public sealed record GuildTodayView(int StageWins, int ArenaWins, int ChallengeClears, GuildDonationTier? DonationTier, int RaidsUsed, int RaidsMax);
public sealed record GuildQuestProgress(string QuestId, int Progress, int Target, bool Claimed);
public sealed record GuildShopPurchaseView(string OfferId, int Bought);

public sealed record GuildRaidResult(Guid RaidId, Guid RequestId, string BossId, int Tier, int RaidIndex, int Damage,
    BattleOutcome Outcome, BattleEndReason Reason, int Rounds, int Contribution, bool KilledBoss, string At);

public sealed record GuildClaimableView(Guid Id, GuildClaimSource Source, string BossId, int Tier, string GuildName,
    int Contribution, int Materials, int Tokens, string CreatedAt, string ExpiresAt);

public sealed record GuildHallView(Guid Id, long Revision, string Name, string EmblemId, string Motto, string Notice,
    string? NoticeEditedAt, string? NoticeEditedBy, bool Open, int Level, long Xp, long LevelXp, long? NextLevelXp,
    int Capacity, int MemberCount, string CreatedAt, IReadOnlyList<GuildMemberView> Members,
    IReadOnlyList<GuildLogEntryView> Log, bool LogHasMore, GuildBossView Boss, GuildHallToday Today);

public sealed record GuildHallToday(int Donations, int Raids, long Damage);

public sealed record GuildMemberView(Guid UserId, string Username, GuildRole Role, string JoinedAt, string LastActiveAt,
    long ContributionInGuild, bool DonatedToday, int RaidsToday);

public sealed record GuildLogEntryView(long Id, GuildLogKind Kind, string At, string? ActorName, string? TargetName,
    IReadOnlyDictionary<string, object> Params);

public sealed record GuildBossView(Guid Id, string BossId, int Tier, int Cycle, long HpMax, long HpLeft, string SpawnedAt,
    IReadOnlyList<GuildDamageRow> Ranking, int? MyRank, long MyDamageToday, GuildDefeatedBoss? LastDefeated);

public sealed record GuildDefeatedBoss(string BossId, int Tier, string? KillerName, string DefeatedAt);
public sealed record GuildDamageRow(int Rank, Guid UserId, string Username, long Damage, int Raids);

public sealed record GuildDirectoryEntry(Guid Id, string Name, string EmblemId, string Motto, int Level, int MemberCount,
    int Capacity, bool Open, string LeaderName);

public sealed record GuildDirectoryPage(IReadOnlyList<GuildDirectoryEntry> Items, int Page, int PageSize, bool HasMore);

public sealed record GuildPublicView(Guid Id, string Name, string EmblemId, string Motto, int Level, int MemberCount,
    int Capacity, bool Open, string LeaderName, string CreatedAt, int BossTier, IReadOnlyList<string> OfficerNames);

public sealed record GuildLogPage(IReadOnlyList<GuildLogEntryView> Entries, bool HasMore);

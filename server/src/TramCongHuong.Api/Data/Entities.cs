namespace TramCongHuong.Api.Data;

public sealed class UserEntity
{
    public Guid Id { get; set; }
    /// <summary>Tên hiển thị, giữ nguyên hoa thường người chơi nhập.</summary>
    public string Username { get; set; } = "";
    /// <summary>Chữ thường — khoá duy nhất không phân biệt hoa thường.</summary>
    public string UsernameNormalized { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

/// <summary>Hồ sơ người chơi: một tài liệu JSON (xem src/contracts/profile.ts) cho mỗi user.</summary>
public sealed class ProfileEntity
{
    public Guid UserId { get; set; }
    /// <summary>Schema version của tài liệu trong <see cref="Data"/>.</summary>
    public int Version { get; set; }
    /// <summary>jsonb.</summary>
    public string Data { get; set; } = "{}";
    /// <summary>Concurrency token: tăng 1 mỗi lần ghi; UPDATE chỉ thành công khi giá trị cũ còn khớp.</summary>
    public long Revision { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// <summary>
/// Sổ thưởng: mỗi giao dịch thưởng một dòng, (user_id, tx_id) DUY NHẤT — chốt chặn "nhận đúng một lần" ở mức DB.
/// </summary>
public sealed class RewardLedgerEntity
{
    public long Id { get; set; }
    public Guid UserId { get; set; }
    public string TxId { get; set; } = "";
    public Guid? BattleId { get; set; }
    /// <summary>jsonb: thưởng đã cấp (để tra soát).</summary>
    public string? Payload { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>
/// Bản sao lưu của một hồ sơ KHÔNG ĐỌC ĐƯỢC, chép trong cùng transaction ngay trước khi hồ sơ đó bị thay bằng hồ sơ mới
/// (không bao giờ thay hồ sơ mà không để lại bản gốc).
/// </summary>
public sealed class ProfileBackupEntity
{
    public long Id { get; set; }
    public Guid UserId { get; set; }
    /// <summary>Vì sao bị thay (vd. `unreadable`).</summary>
    public string Reason { get; set; } = "";
    /// <summary>Cột `version` và `revision` của dòng hồ sơ lúc sao lưu.</summary>
    public int ProfileVersion { get; set; }
    public long ProfileRevision { get; set; }
    /// <summary>NGUYÊN VĂN tài liệu hồ sơ (kiểu text, vì có thể không còn là JSON hợp lệ).</summary>
    public string Data { get; set; } = "";
    /// <summary>jsonb: mảng các dòng `reward_ledger` của người chơi lúc đó.</summary>
    public string Ledger { get; set; } = "[]";
    /// <summary>Trận đang dở bị bỏ cùng lúc (nếu có).</summary>
    public Guid? AbandonedBattleId { get; set; }
    public DateTime CreatedAt { get; set; }
}

public static class BattleStatus
{
    public const string Active = "active";
    public const string Finished = "finished";
    public const string Forfeited = "forfeited";
    public const string Abandoned = "abandoned";
}

public sealed class BattleEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    /// <summary>`BattleMode`: stage | challenge | arena.</summary>
    public string Mode { get; set; } = "";
    public string ContentId { get; set; } = "";
    public string RunId { get; set; } = "";
    /// <summary>Số thứ tự trạng thái; cũng là concurrency token của trận.</summary>
    public int Seq { get; set; }
    /// <summary><see cref="BattleStatus"/>. Mỗi user tối đa MỘT trận `active` (unique index có điều kiện).</summary>
    public string Status { get; set; } = BattleStatus.Active;
    /// <summary>jsonb: `BattleState` của engine.</summary>
    public string State { get; set; } = "{}";
    /// <summary>jsonb: `BattleReport` khi trận đã kết thúc.</summary>
    public string? Report { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? EndedAt { get; set; }
}

// ── Bang Hội (docs/DAC-TA-BANG-HOI.md 3.2) ─────────────────────────────────────────────

public static class GuildRoles
{
    public const string Leader = "leader";
    public const string Officer = "officer";
    public const string Member = "member";
}

public static class GuildBossStatus
{
    public const string Alive = "alive";
    public const string Defeated = "defeated";
}

public sealed class GuildEntity
{
    public Guid Id { get; set; }
    /// <summary>Tên hiển thị đã chuẩn hoá (NFC, gộp khoảng trắng).</summary>
    public string Name { get; set; } = "";
    /// <summary>Khoá duy nhất: chữ thường, bỏ dấu, bỏ khoảng trắng.</summary>
    public string NameKey { get; set; } = "";
    public string EmblemId { get; set; } = "";
    public string Motto { get; set; } = "";
    public string Notice { get; set; } = "";
    public DateTime? NoticeEditedAt { get; set; }
    public Guid? NoticeEditedBy { get; set; }
    public bool Open { get; set; } = true;
    public long Xp { get; set; }
    public int MemberCount { get; set; }
    /// <summary>Concurrency token: tăng 1 mỗi lần đổi trạng thái chung.</summary>
    public long Revision { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class GuildMemberEntity
{
    public Guid UserId { get; set; }
    public Guid GuildId { get; set; }
    /// <summary><see cref="GuildRoles"/>.</summary>
    public string Role { get; set; } = GuildRoles.Member;
    public DateTime JoinedAt { get; set; }
    public DateTime LastActiveAt { get; set; }
    public long ContributionInGuild { get; set; }
}

public sealed class GuildPlayerEntity
{
    public Guid UserId { get; set; }
    /// <summary>Số dư Điểm Cống Hiến (CH).</summary>
    public int Contribution { get; set; }
    public DateTime? JoinCooldownUntil { get; set; }
    /// <summary>Concurrency token = `personal.revision` của view.</summary>
    public long Revision { get; set; } = 1;
    public DateTime UpdatedAt { get; set; }
}

public sealed class GuildMemberDayEntity
{
    public Guid UserId { get; set; }
    public DateOnly GameDay { get; set; }
    public short StageWins { get; set; }
    public short ArenaWins { get; set; }
    public short ChallengeClears { get; set; }
    public string? DonationTier { get; set; }
    public short RaidsUsed { get; set; }
    public int ClaimedMask { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class GuildLogEntity
{
    public long Id { get; set; }
    public Guid GuildId { get; set; }
    /// <summary>`GuildLogKind` camelCase.</summary>
    public string Kind { get; set; } = "";
    public Guid? ActorId { get; set; }
    public Guid? TargetId { get; set; }
    public string? ActorName { get; set; }
    public string? TargetName { get; set; }
    /// <summary>jsonb: tham số (tier, level, bossId, open…).</summary>
    public string? Data { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class GuildBossEntity
{
    public Guid Id { get; set; }
    public Guid GuildId { get; set; }
    public int Cycle { get; set; }
    public short Tier { get; set; }
    public string BossDefId { get; set; } = "";
    public long HpMax { get; set; }
    public long HpLeft { get; set; }
    /// <summary><see cref="GuildBossStatus"/>.</summary>
    public string Status { get; set; } = GuildBossStatus.Alive;
    public DateTime SpawnedAt { get; set; }
    public DateTime? DefeatedAt { get; set; }
    public Guid? KillerId { get; set; }
    public string? KillerName { get; set; }
}

public sealed class GuildRaidEntity
{
    public Guid Id { get; set; }
    public Guid GuildId { get; set; }
    public Guid BossId { get; set; }
    public Guid UserId { get; set; }
    public Guid RequestId { get; set; }
    public DateOnly GameDay { get; set; }
    public short RaidIndex { get; set; }
    /// <summary>uint lưu trong bigint.</summary>
    public long Seed { get; set; }
    /// <summary>jsonb: ảnh chụp đội hình.</summary>
    public string Team { get; set; } = "{}";
    public int DamageRaw { get; set; }
    public int Damage { get; set; }
    public string Outcome { get; set; } = "";
    public string Reason { get; set; } = "";
    public short Rounds { get; set; }
    public int Contribution { get; set; }
    public bool KilledBoss { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class GuildClaimableEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid? GuildId { get; set; }
    public string Source { get; set; } = "bossKill";
    public Guid SourceId { get; set; }
    public int Contribution { get; set; }
    public int Materials { get; set; }
    public int Tokens { get; set; }
    /// <summary>jsonb: `{"bossId":…,"tier":…,"guildName":…}`.</summary>
    public string Data { get; set; } = "{}";
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? ClaimedAt { get; set; }
}

public sealed class GuildShopPurchaseEntity
{
    public Guid UserId { get; set; }
    public string GameWeek { get; set; } = "";
    public string OfferId { get; set; } = "";
    public short Count { get; set; }
    public DateTime UpdatedAt { get; set; }
}

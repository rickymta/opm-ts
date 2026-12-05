namespace TramCongHuong.Game;

/// <summary>Mã lỗi luật miền — tầng Api ánh xạ 1-1 sang `ApiErrorCode` cùng tên (camelCase).</summary>
public enum GameErrorCode
{
    Validation, FormationInvalid, NotEnoughMaterials, NotEnoughTokens, MaxLevel, NotOwned, Locked, NotFound, AlreadySigned,
    FactionAlreadyChosen, SupplyEmpty, SupplyDailyClaimed,
    // Bang Hội (docs/DAC-TA-BANG-HOI.md 4.6)
    GuildNameInvalid, GuildTextInvalid, NotEnoughContribution, GuildForbidden, GuildShopLocked, GuildNameTaken, GuildAlreadyMember,
    GuildNotMember, GuildFull, GuildClosed, GuildJoinCooldown, GuildLeaderMustTransfer, GuildOfficerLimit, GuildDonationLimit,
    GuildQuestIncomplete, GuildQuestClaimed, GuildRaidLimit, GuildBossChanged, GuildShopLimit, GuildClaimGone,
}

/// <summary>Lệnh bị luật miền từ chối. Hồ sơ đầu vào không bị thay đổi.</summary>
public sealed class GameException(GameErrorCode code, string? detail = null, IReadOnlyList<FormationErrorCode>? formationCodes = null)
    : Exception(detail ?? code.ToString())
{
    public GameErrorCode Code { get; } = code;
    public string? Detail { get; } = detail;
    public IReadOnlyList<FormationErrorCode>? FormationCodes { get; } = formationCodes;
}

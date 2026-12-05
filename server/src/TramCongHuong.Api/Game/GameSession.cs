using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Game;

/// <summary>
/// Phiên làm việc của MỘT lệnh game trên hồ sơ của người chơi (bọc <see cref="CommandContext"/>): đọc hồ sơ LUÔN qua
/// migrate + sanitize, ghi hồ sơ + sổ thưởng vào cùng transaction của lệnh, và xếp thông điệp hub.
/// </summary>
public sealed class GameSession(CommandContext ctx, IProfileReader reader, ILogger logger)
{
    private ProfileEntity? _entity;
    private Profile? _profile;

    public CommandContext Ctx => ctx;
    public GameDbContext Db => ctx.Db;
    public Guid UserId => ctx.UserId;
    public DateTime Now => ctx.Now;
    public ILogger Logger => logger;

    /// <summary>Hồ sơ hiện tại của người chơi (tạo mặc định nếu chưa có). Gọi nhiều lần trả cùng một bản.</summary>
    public async Task<Profile> ProfileAsync(CancellationToken ct)
    {
        if (_profile is not null) return _profile;

        _entity = await Db.Profiles.FirstOrDefaultAsync(p => p.UserId == UserId, ct);
        if (_entity is null)
        {
            var fresh = ProfileFactory.CreateDefault();
            _entity = new ProfileEntity
            {
                UserId = UserId,
                Version = fresh.Version,
                Data = ProfileJson.Serialize(fresh),
                Revision = 1,
                UpdatedAt = Now,
            };
            Db.Profiles.Add(_entity);
            return _profile = fresh;
        }

        var read = reader.Read(_entity.Data);
        switch (read.Status)
        {
            case ProfileReadStatus.Ok:
                return _profile = read.Profile!;

            case ProfileReadStatus.Migrated:
                _profile = read.Profile!;
                Write(_profile);
                return _profile;

            case ProfileReadStatus.Unreadable:
                return _profile = await ReplaceUnreadableAsync(ct);

            default:
                // Version tương lai (vd. rollback sau deploy) hoặc lỗi bất ngờ khi sanitize: dữ liệu có thể còn nguyên vẹn
                // → TỪ CHỐI lệnh, không ghi gì. Người vận hành xử lý; người chơi không mất hồ sơ.
                _entity = null;
                logger.LogWarning(read.Error,
                    "Từ chối lệnh: không đọc được hồ sơ của người chơi {UserId} ({Status}, version {Version}); dữ liệu được giữ nguyên",
                    UserId, read.Status, read.FoundVersion);
                throw new ApiException(ApiErrorCode.Internal,
                    read.Status == ProfileReadStatus.FutureVersion ? "profileVersionUnsupported" : "profileLoadFailed");
        }
    }

    /// <summary>
    /// Tài liệu thật sự không đọc được: SAO LƯU bản gốc (JSON thô + sổ thưởng) vào `profile_backups`, bỏ trận đang dở, xoá sổ
    /// thưởng, rồi mới tạo hồ sơ mới — tất cả trong transaction của lệnh. Ghi xuống DB ngay để phần còn lại của lệnh thấy
    /// đúng trạng thái (không còn trận `active`, runId bắt đầu lại từ r1).
    /// </summary>
    private async Task<Profile> ReplaceUnreadableAsync(CancellationToken ct)
    {
        var entity = _entity!;
        var ledger = await Db.RewardLedger.AsNoTracking().Where(l => l.UserId == UserId).OrderBy(l => l.Id)
            .Select(l => new { l.TxId, l.BattleId, l.Payload, l.CreatedAt }).ToListAsync(ct);
        var battle = await ActiveBattleAsync(ct);
        Db.ProfileBackups.Add(new ProfileBackupEntity
        {
            UserId = UserId,
            Reason = "unreadable",
            ProfileVersion = entity.Version,
            ProfileRevision = entity.Revision,
            Data = entity.Data,
            Ledger = EngineJson.Serialize(ledger),
            AbandonedBattleId = battle?.Id,
            CreatedAt = Now,
        });
        if (battle is not null) BattleFlow.Abandon(this, battle);
        await ClearLedgerAsync(ct);

        var fresh = ProfileFactory.CreateDefault();
        _profile = fresh;
        Write(fresh);
        await Db.SaveChangesAsync(ct);
        logger.LogWarning("Hồ sơ của người chơi {UserId} không đọc được: đã sao lưu bản gốc vào profile_backups và tạo hồ sơ mới", UserId);
        return fresh;
    }

    /// <summary>
    /// Ghi hồ sơ mới. Mọi ID giao dịch thưởng vừa xuất hiện (so với hồ sơ trước đó) được chép vào `reward_ledger`:
    /// unique (user_id, tx_id) bảo đảm mỗi giao dịch chỉ được ghi nhận một lần ở mức DB.
    /// </summary>
    public void SaveProfile(Profile next, Guid? battleId = null, IReadOnlyList<GrantedReward>? granted = null)
    {
        var previous = _profile ?? throw new InvalidOperationException("Phải đọc hồ sơ (ProfileAsync) trước khi ghi.");
        var known = new HashSet<string>(previous.ClaimedTx.Concat(previous.RecentRunTx).Concat(previous.Supply.RecentTx), StringComparer.Ordinal);
        foreach (var txId in next.ClaimedTx.Concat(next.RecentRunTx).Concat(next.Supply.RecentTx).Where(known.Add))
        {
            var reward = granted?.FirstOrDefault(g => g.TxId == txId);
            Db.RewardLedger.Add(new RewardLedgerEntity
            {
                UserId = UserId,
                TxId = txId,
                BattleId = battleId,
                Payload = reward is null ? null : EngineJson.Serialize(reward),
                CreatedAt = Now,
            });
        }
        Write(next);
        _profile = next;
    }

    /// <summary>
    /// Ghi một dòng sổ thưởng cho giao dịch bang (docs/DAC-TA-BANG-HOI.md 3.5) — KHÔNG đi qua ClaimedTx/RecentRunTx:
    /// unique (user_id, tx_id) là chốt cuối ở mức DB; trạng thái dòng bang dưới khoá là chốt chính.
    /// </summary>
    public void AddLedger(string txId, object payload) =>
        Db.RewardLedger.Add(new RewardLedgerEntity
        {
            UserId = UserId,
            TxId = txId,
            BattleId = null,
            Payload = EngineJson.Serialize(payload),
            CreatedAt = Now,
        });

    /// <summary>Xoá sổ thưởng của người chơi (đặt lại hồ sơ): ID giao dịch và runId bắt đầu lại từ đầu.</summary>
    public Task ClearLedgerAsync(CancellationToken ct) =>
        Db.RewardLedger.Where(l => l.UserId == UserId).ExecuteDeleteAsync(ct);

    public Task<BattleEntity?> ActiveBattleAsync(CancellationToken ct) =>
        Db.Battles.FirstOrDefaultAsync(b => b.UserId == UserId && b.Status == BattleStatus.Active, ct);

    public ProfileView View(Profile profile, string? activeBattleId) =>
        new(new UserInfo(UserId.ToString(), ctx.User.Username), profile,
            ProfileDerivedBuilder.Build(profile, ctx.Now), activeBattleId, GameCalendar.FormatUtc(ctx.Now));

    public void PushProfile(Profile profile, string? activeBattleId) =>
        ctx.Push(HubEvents.ProfileUpdated, View(profile, activeBattleId));

    private void Write(Profile profile)
    {
        var entity = _entity!;
        entity.Data = ProfileJson.Serialize(profile);
        entity.Version = profile.Version;
        entity.UpdatedAt = Now;
        if (Db.Entry(entity).State != EntityState.Added) entity.Revision++;
    }
}

/// <summary>Đọc tài liệu hồ sơ đã lưu. Tách thành dịch vụ để kiểm thử bơm được lỗi đọc.</summary>
public interface IProfileReader
{
    ProfileReadResult Read(string? json);
}

public sealed class ProfileReader : IProfileReader
{
    public ProfileReadResult Read(string? json) => ProfileMigrator.Read(json);
}

public static class GameCommandExtensions
{
    /// <summary>
    /// Chạy một lệnh game trong khung <see cref="CommandRunner"/>; <see cref="GameException"/> của lớp miền được đổi
    /// sang <see cref="ApiException"/> cùng mã.
    /// </summary>
    public static Task<IResult> RunGameAsync(this CommandRunner runner, HttpContext http, Func<GameSession, CancellationToken, Task> body)
    {
        var logger = http.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("TramCongHuong.Api.Game");
        var reader = http.RequestServices.GetRequiredService<IProfileReader>();
        return runner.RunAsync(http.User, async (ctx, ct) =>
        {
            try
            {
                await body(new GameSession(ctx, reader, logger), ct);
            }
            catch (GameException ex)
            {
                throw GameErrors.ToApi(ex);
            }
        }, http.RequestAborted);
    }
}

public static class GameErrors
{
    public static ApiException ToApi(GameException ex) => new(
        ex.Code switch
        {
            GameErrorCode.Validation => ApiErrorCode.Validation,
            GameErrorCode.FormationInvalid => ApiErrorCode.FormationInvalid,
            GameErrorCode.NotEnoughMaterials => ApiErrorCode.NotEnoughMaterials,
            GameErrorCode.NotEnoughTokens => ApiErrorCode.NotEnoughTokens,
            GameErrorCode.MaxLevel => ApiErrorCode.MaxLevel,
            GameErrorCode.NotOwned => ApiErrorCode.NotOwned,
            GameErrorCode.Locked => ApiErrorCode.Locked,
            GameErrorCode.NotFound => ApiErrorCode.NotFound,
            GameErrorCode.AlreadySigned => ApiErrorCode.AlreadySigned,
            GameErrorCode.FactionAlreadyChosen => ApiErrorCode.FactionAlreadyChosen,
            GameErrorCode.SupplyEmpty => ApiErrorCode.SupplyEmpty,
            GameErrorCode.SupplyDailyClaimed => ApiErrorCode.SupplyDailyClaimed,
            GameErrorCode.GuildNameInvalid => ApiErrorCode.GuildNameInvalid,
            GameErrorCode.GuildTextInvalid => ApiErrorCode.GuildTextInvalid,
            GameErrorCode.NotEnoughContribution => ApiErrorCode.NotEnoughContribution,
            GameErrorCode.GuildForbidden => ApiErrorCode.GuildForbidden,
            GameErrorCode.GuildShopLocked => ApiErrorCode.GuildShopLocked,
            GameErrorCode.GuildNameTaken => ApiErrorCode.GuildNameTaken,
            GameErrorCode.GuildAlreadyMember => ApiErrorCode.GuildAlreadyMember,
            GameErrorCode.GuildNotMember => ApiErrorCode.GuildNotMember,
            GameErrorCode.GuildFull => ApiErrorCode.GuildFull,
            GameErrorCode.GuildClosed => ApiErrorCode.GuildClosed,
            GameErrorCode.GuildJoinCooldown => ApiErrorCode.GuildJoinCooldown,
            GameErrorCode.GuildLeaderMustTransfer => ApiErrorCode.GuildLeaderMustTransfer,
            GameErrorCode.GuildOfficerLimit => ApiErrorCode.GuildOfficerLimit,
            GameErrorCode.GuildDonationLimit => ApiErrorCode.GuildDonationLimit,
            GameErrorCode.GuildQuestIncomplete => ApiErrorCode.GuildQuestIncomplete,
            GameErrorCode.GuildQuestClaimed => ApiErrorCode.GuildQuestClaimed,
            GameErrorCode.GuildRaidLimit => ApiErrorCode.GuildRaidLimit,
            GameErrorCode.GuildBossChanged => ApiErrorCode.GuildBossChanged,
            GameErrorCode.GuildShopLimit => ApiErrorCode.GuildShopLimit,
            GameErrorCode.GuildClaimGone => ApiErrorCode.GuildClaimGone,
            _ => ApiErrorCode.Internal,
        },
        ex.Detail,
        ex.FormationCodes);
}

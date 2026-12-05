using System.Text.Json;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Guild;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Game;

/// <summary>Các bước dùng chung của luồng trận: đọc/ghi trạng thái engine, chạy lượt địch, kết thúc trận.</summary>
public static class BattleFlow
{
    /// <summary>Chốt chặn vòng lặp lượt địch (một trận thật chỉ vài chục lượt giữa hai lượt phe ta).</summary>
    private const int MaxEnemySteps = 500;

    public static string ModeName(BattleMode mode) => JsonNamingPolicy.CamelCase.ConvertName(mode.ToString());

    public static BattleMode ParseMode(string mode) =>
        Enum.TryParse<BattleMode>(mode, ignoreCase: true, out var parsed)
            ? parsed
            : throw new InvalidOperationException($"Chế độ trận không hợp lệ trong DB: {mode}");

    public static BattleState ReadState(BattleEntity battle) =>
        EngineJson.Deserialize<BattleState>(battle.State)
        ?? throw new InvalidOperationException($"Trạng thái trận {battle.Id} rỗng.");

    /// <summary>
    /// Đọc trạng thái trận dở; nếu không đọc được (dữ liệu hỏng / mô hình engine đã đổi) thì bỏ trận đó để người chơi
    /// không bị kẹt, trả null.
    /// </summary>
    public static BattleState? ReadStateOrAbandon(GameSession s, BattleEntity battle)
    {
        try
        {
            var state = ReadState(battle);
            if (state.Phase == BattlePhase.AwaitAction && state.ActiveUid is not null) return state;
        }
        catch (Exception ex) when (ex is JsonException or NotSupportedException or InvalidOperationException)
        {
            s.Logger.LogWarning(ex, "Không đọc được trạng thái trận {BattleId}; bỏ trận", battle.Id);
        }
        Abandon(s, battle);
        return null;
    }

    /// <summary>Đóng một trận dở mà KHÔNG ghi nhận kết quả (đặt lại hồ sơ, dữ liệu hỏng).</summary>
    public static void Abandon(GameSession s, BattleEntity battle)
    {
        battle.Status = BattleStatus.Abandoned;
        battle.EndedAt = s.Now;
        battle.UpdatedAt = s.Now;
    }

    /// <summary>
    /// Chạy mọi lượt của phe địch (AI của engine) tới khi đến lượt phe ta hoặc trận kết thúc. Gom sự kiện vào `events`.
    /// </summary>
    public static BattleState RunEnemyTurns(BattleState state, List<BattleEvent> events)
    {
        for (var step = 0; state.Phase == BattlePhase.AwaitAction; step++)
        {
            var active = BattleEngine.GetActiveUnit(state);
            if (active is null || active.Side == Side.Ally) break;
            if (step >= MaxEnemySteps) throw new InvalidOperationException("Lượt địch không dừng: vượt giới hạn bước.");
            var action = BattleEngine.ChooseAction(state);
            var result = BattleEngine.ApplyAction(state, action);
            if (!result.Ok) throw new InvalidOperationException($"AI chọn hành động không hợp lệ: {result.Error} ({action})");
            events.AddRange(result.Events);
            state = result.State;
        }
        return state;
    }

    public static BattleUpdate Update(BattleEntity battle, int baseSeq, IReadOnlyList<BattleEvent> events, BattleState state) =>
        new(battle.Id.ToString(), ParseMode(battle.Mode), battle.ContentId, battle.RunId, baseSeq, battle.Seq, events,
            BattleViewBuilder.Build(state));

    /// <summary>
    /// Ghi nhận trận đã kết thúc: thưởng + tiến trình vào hồ sơ (kèm sổ thưởng), báo cáo vào trận, rồi xếp `battleEnded`
    /// và `profileUpdated` (đúng thứ tự hợp đồng).
    /// </summary>
    public static async Task FinishAsync(GameSession s, BattleEntity battle, Profile profile, BattleState state, BattleResult result, bool forfeited)
    {
        var context = new BattleContext(battle.Id.ToString(), ParseMode(battle.Mode), battle.ContentId, battle.RunId, forfeited);
        var recorded = BattleRecorder.Record(profile, context, result, state.Stats);
        battle.Status = forfeited ? BattleStatus.Forfeited : BattleStatus.Finished;
        battle.Report = EngineJson.Serialize(recorded.Report);
        battle.EndedAt = s.Now;
        battle.UpdatedAt = s.Now;
        s.SaveProfile(recorded.Profile, battle.Id, recorded.Report.Granted);
        // Bang Hội (2.8): trận THẮNG (không bỏ cuộc, lần ghi nhận đầu tiên) tăng bộ đếm nhiệm vụ ngày — một câu upsert nguyên tử.
        if (!recorded.AlreadyRecorded && !forfeited && result.Outcome == BattleOutcome.Victory)
            await GuildProgress.CountBattleAsync(s, context.Mode);
        s.Ctx.Push(HubEvents.BattleEnded, new BattleEnded(battle.Id.ToString(), recorded.Report));
        s.PushProfile(recorded.Profile, activeBattleId: null);
    }
}

public static class BattleEndpoints
{
    public static void MapBattleEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/battles").RequireAuthorization();
        api.MapPost("/", StartAsync);
        api.MapPost("/{battleId}/actions", ActAsync);
        api.MapPost("/{battleId}/forfeit", ForfeitAsync);
    }

    private static Task<IResult> StartAsync(StartBattleRequest? req, HttpContext http, CommandRunner runner)
    {
        if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
        if (req.Mode is not { } mode) throw new ApiException(ApiErrorCode.Validation, "mode");
        if (string.IsNullOrEmpty(req.ContentId)) throw new ApiException(ApiErrorCode.Validation, "contentId");
        if (req.Slots is not { } slots) throw new ApiException(ApiErrorCode.Validation, "slots");
        if (req.Policy is not { } policy) throw new ApiException(ApiErrorCode.Validation, "policy");

        return runner.RunGameAsync(http, async (s, ct) =>
        {
            var profile = await s.ProfileAsync(ct);
            if (await s.ActiveBattleAsync(ct) is { } existing)
            {
                if (BattleFlow.ReadStateOrAbandon(s, existing) is not null) throw new ApiException(ApiErrorCode.BattleInProgress);
                // Trận hỏng vừa bị bỏ: ghi ngay (vẫn trong transaction) để unique index "một trận active" nhường chỗ cho trận mới.
                await s.Db.SaveChangesAsync(ct);
            }

            var battleId = Guid.CreateVersion7();
            // Seed không đoán trước được từ phía client: trộn user + id trận ngẫu nhiên (lớp miền nối thêm runId).
            var plan = BattleSetupBuilder.Start(profile, mode, req.ContentId, slots, policy, $"{s.UserId:N}:{Guid.NewGuid():N}");

            var (state, opening) = BattleEngine.CreateBattle(plan.Setup);
            var events = new List<BattleEvent>(opening);
            state = BattleFlow.RunEnemyTurns(state, events);

            var battle = new BattleEntity
            {
                Id = battleId,
                UserId = s.UserId,
                Mode = BattleFlow.ModeName(mode),
                ContentId = req.ContentId,
                RunId = plan.RunId,
                Seq = 1,
                Status = BattleStatus.Active,
                State = EngineJson.Serialize(state),
                CreatedAt = s.Now,
                UpdatedAt = s.Now,
            };
            s.Db.Battles.Add(battle);
            s.SaveProfile(plan.Profile);

            s.Ctx.Push(HubEvents.BattleUpdated, BattleFlow.Update(battle, baseSeq: 0, events, state));
            if (state.Phase == BattlePhase.Ended && state.Result is { } result)
                await BattleFlow.FinishAsync(s, battle, plan.Profile, state, result, forfeited: false);
            else
                s.PushProfile(plan.Profile, battle.Id.ToString());
        });
    }

    private static Task<IResult> ActAsync(string battleId, BattleActionRequest? req, HttpContext http, CommandRunner runner)
    {
        if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
        if (req.ExpectedSeq is not { } expectedSeq) throw new ApiException(ApiErrorCode.Validation, "expectedSeq");
        var auto = req.Auto == true;
        if (!auto && string.IsNullOrEmpty(req.SkillId)) throw new ApiException(ApiErrorCode.Validation, "skillId");
        if (req.TargetSlot is < 0 or > 5) throw new ApiException(ApiErrorCode.Validation, "targetSlot");

        return runner.RunGameAsync(http, async (s, ct) =>
        {
            // Đọc hồ sơ TRƯỚC khi đụng tới trận: hồ sơ không dùng được thì lệnh bị từ chối (hoặc trận dở bị bỏ cùng hồ sơ hỏng)
            // trước khi áp bất cứ gì — không để một trận cũ kết thúc lên một hồ sơ vừa được thay mới.
            var profile = await s.ProfileAsync(ct);
            var battle = await FindOwnBattleAsync(s, battleId, ct);
            // Kiểm seq TRƯỚC: hành động đến trễ/gửi trùng luôn nhận `staleSeq` (client bỏ qua), kể cả khi trận vừa kết thúc.
            if (expectedSeq != battle.Seq) throw new ApiException(ApiErrorCode.StaleSeq);
            if (battle.Status != BattleStatus.Active) throw new ApiException(ApiErrorCode.BattleOver);

            var state = BattleFlow.ReadState(battle);
            if (state.Phase != BattlePhase.AwaitAction || state.ActiveUid is null) throw new ApiException(ApiErrorCode.BattleOver);

            var action = auto
                ? BattleEngine.ChooseAction(state)
                : new BattleAction(state.ActiveUid, req.SkillId!, req.TargetSlot);
            var applied = BattleEngine.ApplyAction(state, action);
            if (!applied.Ok) throw new ApiException(ApiErrorCode.ActionRejected, lockReason: applied.Error);

            var events = new List<BattleEvent>(applied.Events);
            state = BattleFlow.RunEnemyTurns(applied.State, events);

            var baseSeq = battle.Seq;
            battle.Seq = baseSeq + 1;
            battle.State = EngineJson.Serialize(state);
            battle.UpdatedAt = s.Now;

            s.Ctx.Push(HubEvents.BattleUpdated, BattleFlow.Update(battle, baseSeq, events, state));
            if (state.Phase == BattlePhase.Ended && state.Result is { } result)
                await BattleFlow.FinishAsync(s, battle, profile, state, result, forfeited: false);
        });
    }

    private static Task<IResult> ForfeitAsync(string battleId, HttpContext http, CommandRunner runner) =>
        runner.RunGameAsync(http, async (s, ct) =>
        {
            var profile = await s.ProfileAsync(ct);
            var battle = await FindOwnBattleAsync(s, battleId, ct);
            if (battle.Status != BattleStatus.Active) throw new ApiException(ApiErrorCode.BattleOver);
            var state = BattleFlow.ReadState(battle);
            // Bỏ cuộc = thua, không thưởng (BattleRecorder xử lý cờ Forfeited).
            await BattleFlow.FinishAsync(s, battle, profile, state, BattleRecorder.ForfeitResult(state), forfeited: true);
        });

    /// <summary>Trận phải tồn tại VÀ thuộc về người gọi; trận của người khác coi như không có (404).</summary>
    private static async Task<BattleEntity> FindOwnBattleAsync(GameSession s, string battleId, CancellationToken ct)
    {
        if (!Guid.TryParse(battleId, out var id)) throw new ApiException(ApiErrorCode.NotFound);
        return await s.Db.Battles.FindAsync([id], ct) is { } battle && battle.UserId == s.UserId
            ? battle
            : throw new ApiException(ApiErrorCode.NotFound);
    }
}

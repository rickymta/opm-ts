using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Game;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Bang Hội (docs/DAC-TA-BANG-HOI.md 4.1). Lệnh → `202 { ok: true }` + kết quả qua hub `guildUpdated`; truy vấn trả dữ liệu.
/// Lệnh chạy qua <c>runner.RunGameAsync</c> (GameException của miền → ApiException); Q1–Q3 nhận DbContext trực tiếp.
/// </summary>
public static class GuildEndpoints
{
    public static void MapGuildEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        // ── Truy vấn ──
        api.MapGet("/guilds", async (HttpContext http, GameDbContext db, GuildThrottle throttle, string? q, int? page, bool? onlyOpen) =>
        {
            throttle.Check(GuildThrottleKind.Search, UserId(http));
            return Results.Json(await GuildQueries.SearchAsync(db, q, page, onlyOpen ?? false, http.RequestAborted));
        });
        api.MapGet("/guilds/{guildId:guid}", async (Guid guildId, HttpContext http, GameDbContext db, GuildThrottle throttle) =>
        {
            throttle.Check(GuildThrottleKind.Search, UserId(http));
            return Results.Json(await GuildQueries.GetAsync(db, guildId, http.RequestAborted));
        });
        api.MapGet("/guild/log", async (HttpContext http, GameDbContext db, GuildThrottle throttle, long? beforeId) =>
        {
            throttle.Check(GuildThrottleKind.Read, UserId(http));
            return Results.Json(await GuildQueries.LogAsync(db, UserId(http), beforeId, http.RequestAborted));
        });

        // ── Lệnh ──
        api.MapPost("/guild/sync", (HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, GuildCommands.SyncAsync, throttle, GuildThrottleKind.Read));

        api.MapPost("/guilds", (CreateGuildRequest? req, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
        {
            throttle.Check(GuildThrottleKind.Create, UserId(http));
            return Run(http, runner, filter, (g, ct) => GuildCommands.CreateAsync(g, req, ct));
        });

        api.MapPost("/guilds/{guildId:guid}/join", (Guid guildId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.JoinAsync(g, guildId, ct), throttle));

        api.MapPost("/guild/leave", (HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, GuildCommands.LeaveAsync, throttle));

        api.MapPost("/guild/disband", (DisbandGuildRequest? req, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.DisbandAsync(g, req, ct), throttle));

        api.MapPatch("/guild/settings", (GuildSettingsPatch? patch, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
        {
            throttle.Check(GuildThrottleKind.Write, UserId(http));
            return Run(http, runner, filter, (g, ct) => GuildCommands.SettingsAsync(g, patch, ct));
        });

        api.MapPost("/guild/members/{userId:guid}/promote", (Guid userId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.PromoteAsync(g, userId, ct), throttle));
        api.MapPost("/guild/members/{userId:guid}/demote", (Guid userId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.DemoteAsync(g, userId, ct), throttle));
        api.MapPost("/guild/members/{userId:guid}/kick", (Guid userId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.KickAsync(g, userId, ct), throttle));
        api.MapPost("/guild/members/{userId:guid}/transfer", (Guid userId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.TransferAsync(g, userId, ct), throttle));

        api.MapPost("/guild/quests/{questId}/claim", (string questId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.ClaimQuestAsync(g, questId, ct), throttle));

        api.MapPost("/guild/boss/raid", (RaidRequest? req, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.RaidAsync(g, req, ct), throttle));

        api.MapPost("/guild/shop/{offerId}/buy", (string offerId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.BuyAsync(g, offerId, ct), throttle));

        api.MapPost("/guild/claimables/{claimableId:guid}/claim", (Guid claimableId, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.ClaimRewardAsync(g, claimableId, ct), throttle));

        api.MapPost("/guild/donate", (DonateRequest? req, HttpContext http, CommandRunner runner, IGuildTextFilter filter, GuildThrottle throttle) =>
            Run(http, runner, filter, (g, ct) => GuildCommands.DonateAsync(g, req, ct), throttle));
    }

    private static Guid UserId(HttpContext http) => http.User.GetUserId() ?? throw new ApiException(ApiErrorCode.Unauthorized);

    private static Task<IResult> Run(HttpContext http, CommandRunner runner, IGuildTextFilter filter, Func<GuildCtx, CancellationToken, Task> body,
        GuildThrottle? throttle = null, GuildThrottleKind kind = GuildThrottleKind.Action)
    {
        // Giới hạn theo user chạy ĐẦU handler (trước khi mở transaction): đếm mọi lần gọi, kể cả lần bị từ chối.
        throttle?.Check(kind, UserId(http));
        return runner.RunGameAsync(http, (s, ct) => body(new GuildCtx(s, filter, throttle), ct));
    }
}

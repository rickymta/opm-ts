using System.Text.Json;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Infrastructure;

/// <summary>Mã lỗi đúng `ApiErrorCode` trong src/contracts/api.ts (ra JSON dạng chuỗi camelCase).</summary>
public enum ApiErrorCode
{
    // 400
    Validation,
    UsernameInvalid,
    PasswordTooShort,
    FormationInvalid,
    NotEnoughMaterials,
    NotEnoughTokens,
    MaxLevel,
    NotOwned,
    ConfirmRequired,
    // 401
    Unauthorized,
    InvalidCredentials,
    // 403
    Locked,
    // 404
    NotFound,
    // 409
    UsernameTaken,
    AlreadySigned,
    BattleInProgress,
    BattleOver,
    StaleSeq,
    ActionRejected,
    FactionAlreadyChosen,
    SupplyEmpty,
    SupplyDailyClaimed,
    // Bang Hội (docs/DAC-TA-BANG-HOI.md 4.6): 400
    GuildNameInvalid,
    GuildTextInvalid,
    NotEnoughContribution,
    // Bang Hội: 403
    GuildForbidden,
    GuildShopLocked,
    // Bang Hội: 409
    GuildNameTaken,
    GuildAlreadyMember,
    GuildNotMember,
    GuildFull,
    GuildClosed,
    GuildJoinCooldown,
    GuildLeaderMustTransfer,
    GuildOfficerLimit,
    GuildDonationLimit,
    GuildQuestIncomplete,
    GuildQuestClaimed,
    GuildRaidLimit,
    GuildBossChanged,
    GuildShopLimit,
    GuildClaimGone,
    // 429
    RateLimited,
    // 500
    SaveFailed,
    Internal,
}

/// <summary>Thân mọi phản hồi 4xx/5xx (`ApiError` trong hợp đồng).</summary>
public sealed record ApiError
{
    public ApiErrorCode Code { get; init; }
    public string? Detail { get; init; }
    /// <summary>Các `FormationErrorCode` khi `code = formationInvalid`.</summary>
    public IReadOnlyList<FormationErrorCode>? FormationCodes { get; init; }
    public LockReason? LockReason { get; init; }
}

/// <summary>Từ chối một request với mã lỗi của hợp đồng. Middleware đổi thành phản hồi `ApiError`.</summary>
public sealed class ApiException : Exception
{
    public ApiError Error { get; }
    public int StatusCode => ApiErrors.StatusOf(Error.Code);

    public ApiException(ApiErrorCode code, string? detail = null, IReadOnlyList<FormationErrorCode>? formationCodes = null,
        LockReason? lockReason = null, Exception? inner = null)
        : base($"{code}{(detail is null ? "" : ": " + detail)}", inner)
    {
        Error = new ApiError { Code = code, Detail = detail, FormationCodes = formationCodes, LockReason = lockReason };
    }
}

public static class ApiErrors
{
    public static int StatusOf(ApiErrorCode code) => code switch
    {
        ApiErrorCode.Validation or ApiErrorCode.UsernameInvalid or ApiErrorCode.PasswordTooShort
            or ApiErrorCode.FormationInvalid or ApiErrorCode.NotEnoughMaterials or ApiErrorCode.NotEnoughTokens
            or ApiErrorCode.MaxLevel or ApiErrorCode.NotOwned or ApiErrorCode.ConfirmRequired
            or ApiErrorCode.GuildNameInvalid or ApiErrorCode.GuildTextInvalid or ApiErrorCode.NotEnoughContribution => StatusCodes.Status400BadRequest,
        ApiErrorCode.Unauthorized or ApiErrorCode.InvalidCredentials => StatusCodes.Status401Unauthorized,
        ApiErrorCode.Locked or ApiErrorCode.GuildForbidden or ApiErrorCode.GuildShopLocked => StatusCodes.Status403Forbidden,
        ApiErrorCode.NotFound => StatusCodes.Status404NotFound,
        ApiErrorCode.UsernameTaken or ApiErrorCode.AlreadySigned or ApiErrorCode.BattleInProgress
            or ApiErrorCode.BattleOver or ApiErrorCode.StaleSeq or ApiErrorCode.ActionRejected
            or ApiErrorCode.FactionAlreadyChosen or ApiErrorCode.SupplyEmpty
            or ApiErrorCode.SupplyDailyClaimed or ApiErrorCode.GuildNameTaken or ApiErrorCode.GuildAlreadyMember
            or ApiErrorCode.GuildNotMember or ApiErrorCode.GuildFull or ApiErrorCode.GuildClosed or ApiErrorCode.GuildJoinCooldown
            or ApiErrorCode.GuildLeaderMustTransfer or ApiErrorCode.GuildOfficerLimit or ApiErrorCode.GuildDonationLimit
            or ApiErrorCode.GuildQuestIncomplete or ApiErrorCode.GuildQuestClaimed or ApiErrorCode.GuildRaidLimit
            or ApiErrorCode.GuildBossChanged or ApiErrorCode.GuildShopLimit or ApiErrorCode.GuildClaimGone => StatusCodes.Status409Conflict,
        ApiErrorCode.RateLimited => StatusCodes.Status429TooManyRequests,
        _ => StatusCodes.Status500InternalServerError,
    };

    /// <summary>Mã lỗi cho các phản hồi rỗng do framework sinh ra (401 của JWT, 404 không khớp route…).</summary>
    public static ApiError ForStatus(int status) => status switch
    {
        StatusCodes.Status401Unauthorized => new ApiError { Code = ApiErrorCode.Unauthorized },
        // Hợp đồng không có mã "forbidden": người chơi không đủ quyền coi như chưa xác thực.
        StatusCodes.Status403Forbidden => new ApiError { Code = ApiErrorCode.Unauthorized, Detail = "forbidden" },
        StatusCodes.Status404NotFound => new ApiError { Code = ApiErrorCode.NotFound },
        StatusCodes.Status405MethodNotAllowed => new ApiError { Code = ApiErrorCode.NotFound, Detail = "methodNotAllowed" },
        StatusCodes.Status429TooManyRequests => new ApiError { Code = ApiErrorCode.RateLimited },
        >= 500 => new ApiError { Code = ApiErrorCode.Internal },
        _ => new ApiError { Code = ApiErrorCode.Validation, Detail = $"http{status}" },
    };

    public static Task WriteAsync(HttpContext ctx, int status, ApiError error)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(error, EngineJson.Options, "application/json; charset=utf-8", CancellationToken.None);
    }

    public static Task WriteAsync(HttpContext ctx, ApiError error) => WriteAsync(ctx, StatusOf(error.Code), error);
}

/// <summary>
/// Bọc ngoài cùng pipeline: mọi ngoại lệ thành thân `ApiError`, không bao giờ lộ stack trace.
/// </summary>
public sealed class ApiExceptionMiddleware(RequestDelegate next, ILogger<ApiExceptionMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext ctx)
    {
        try
        {
            await next(ctx);
        }
        catch (OperationCanceledException) when (ctx.RequestAborted.IsCancellationRequested)
        {
            // Client đã ngắt kết nối: không còn ai nhận phản hồi.
        }
        catch (Exception ex)
        {
            if (ctx.Response.HasStarted)
            {
                logger.LogError(ex, "Lỗi sau khi phản hồi đã bắt đầu gửi: {Method} {Path}", ctx.Request.Method, ctx.Request.Path);
                throw;
            }

            ctx.Response.Clear();
            switch (ex)
            {
                case ApiException api:
                    if (api.StatusCode >= 500)
                        logger.LogError(api.InnerException ?? api, "Lệnh thất bại ({Code}): {Method} {Path}",
                            api.Error.Code, ctx.Request.Method, ctx.Request.Path);
                    await ApiErrors.WriteAsync(ctx, api.Error);
                    break;
                case GameException game:
                    // Lưới an toàn: lệnh game bình thường đã đổi GameException → ApiException trong RunGameAsync.
                    await ApiErrors.WriteAsync(ctx, TramCongHuong.Api.Game.GameErrors.ToApi(game).Error);
                    break;
                case BadHttpRequestException bad:
                    // Body không đọc được / sai kiểu / thiếu: 400 validation, `detail` chỉ nêu trường (không lặp lại dữ liệu).
                    var status = bad.StatusCode is >= 400 and < 500 ? bad.StatusCode : StatusCodes.Status400BadRequest;
                    await ApiErrors.WriteAsync(ctx, status, new ApiError { Code = ApiErrorCode.Validation, Detail = DescribeBadRequest(bad) });
                    break;
                default:
                    logger.LogError(ex, "Lỗi chưa xử lý: {Method} {Path}", ctx.Request.Method, ctx.Request.Path);
                    await ApiErrors.WriteAsync(ctx, new ApiError { Code = ApiErrorCode.Internal });
                    break;
            }
        }
    }

    private static string DescribeBadRequest(BadHttpRequestException ex)
    {
        for (Exception? e = ex; e is not null; e = e.InnerException)
        {
            if (e is JsonException json)
                return string.IsNullOrEmpty(json.Path) || json.Path == "$" ? "body" : $"body:{json.Path}";
        }
        return "body";
    }
}

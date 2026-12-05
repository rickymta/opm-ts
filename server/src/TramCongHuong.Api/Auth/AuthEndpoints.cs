using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Auth;

public sealed record AuthRequest(string? Username, string? Password);
public sealed record UserInfo(string Id, string Username);
public sealed record AuthResponse(string Token, DateTime ExpiresAt, UserInfo User);

public static partial class AuthEndpoints
{
    public const string RateLimitPolicy = "auth";
    public const int MinPasswordLength = 8;
    /// <summary>Chặn mật khẩu khổng lồ làm tốn CPU băm.</summary>
    public const int MaxPasswordLength = 128;

    [GeneratedRegex("^[A-Za-z0-9_]{3,20}$")]
    private static partial Regex UsernameRegex();

    // Băm giả để đăng nhập với tên không tồn tại tốn thời gian tương đương tên có thật.
    private static readonly PasswordHasher<UserEntity> Hasher = new();
    private static readonly Lazy<string> DummyHash = new(() => Hasher.HashPassword(new UserEntity(), Guid.NewGuid().ToString()));

    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").RequireRateLimiting(RateLimitPolicy).AllowAnonymous();
        group.MapPost("/register", RegisterAsync);
        group.MapPost("/login", LoginAsync);
    }

    private static async Task<IResult> RegisterAsync(AuthRequest? req, GameDbContext db, TokenService tokens, TimeProvider time,
        CancellationToken ct)
    {
        var (username, password) = RequireFields(req);
        if (!UsernameRegex().IsMatch(username)) throw new ApiException(ApiErrorCode.UsernameInvalid);
        if (password.Length < MinPasswordLength) throw new ApiException(ApiErrorCode.PasswordTooShort);
        if (password.Length > MaxPasswordLength) throw new ApiException(ApiErrorCode.Validation, "password");

        var normalized = username.ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.UsernameNormalized == normalized, ct))
            throw new ApiException(ApiErrorCode.UsernameTaken);

        var user = new UserEntity
        {
            Id = Guid.CreateVersion7(),
            Username = username,
            UsernameNormalized = normalized,
            CreatedAt = time.GetUtcNow().UtcDateTime,
        };
        user.PasswordHash = Hasher.HashPassword(user, password);
        db.Users.Add(user);
        var profile = ProfileFactory.CreateDefault();
        db.Profiles.Add(new ProfileEntity
        {
            UserId = user.Id, Version = profile.Version, Data = ProfileJson.Serialize(profile), Revision = 1, UpdatedAt = user.CreatedAt,
        });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Hai request đăng ký cùng tên chạy đua: unique index quyết định.
            throw new ApiException(ApiErrorCode.UsernameTaken);
        }

        return Results.Json(ToResponse(user, tokens), statusCode: StatusCodes.Status200OK);
    }

    private static async Task<IResult> LoginAsync(AuthRequest? req, GameDbContext db, TokenService tokens, LoginThrottle throttle,
        CancellationToken ct)
    {
        var (username, password) = RequireFields(req);
        var normalized = username.ToLowerInvariant();
        // Giới hạn theo TÀI KHOẢN (ngoài giới hạn theo IP của cả nhóm /api/auth): dò mật khẩu một tài khoản từ nhiều IP
        // vẫn bị chặn. Tính mọi lần thử, kể cả tên không tồn tại (không lộ tên có thật).
        if (!throttle.TryAcquire(normalized)) throw new ApiException(ApiErrorCode.RateLimited);
        // Tên/mật khẩu sai định dạng cũng trả cùng một lỗi: không lộ tên có tồn tại hay không.
        var user = normalized.Length <= 20
            ? await db.Users.FirstOrDefaultAsync(u => u.UsernameNormalized == normalized, ct)
            : null;
        var candidate = password.Length <= MaxPasswordLength ? password : "";
        var verdict = Hasher.VerifyHashedPassword(user ?? new UserEntity(), user?.PasswordHash ?? DummyHash.Value, candidate);
        if (user is null || verdict == PasswordVerificationResult.Failed)
            throw new ApiException(ApiErrorCode.InvalidCredentials);

        if (verdict == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = Hasher.HashPassword(user, password);
            await db.SaveChangesAsync(ct);
        }

        return Results.Json(ToResponse(user, tokens), statusCode: StatusCodes.Status200OK);
    }

    private static (string Username, string Password) RequireFields(AuthRequest? req)
    {
        if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
        if (req.Username is null) throw new ApiException(ApiErrorCode.Validation, "username");
        if (req.Password is null) throw new ApiException(ApiErrorCode.Validation, "password");
        return (req.Username, req.Password);
    }

    private static AuthResponse ToResponse(UserEntity user, TokenService tokens)
    {
        var issued = tokens.Issue(user.Id, user.Username);
        return new AuthResponse(issued.Token, issued.ExpiresAt, new UserInfo(user.Id.ToString(), user.Username));
    }
}

/// <summary>Giới hạn số lần đăng nhập mỗi phút theo username đã chuẩn hoá (`RateLimit:LoginPermitPerMinutePerUser`).</summary>
public sealed class LoginThrottle : IDisposable
{
    private readonly PartitionedRateLimiter<string> _limiter;

    public LoginThrottle(IConfiguration config)
    {
        var permit = Math.Max(1, config.GetValue("RateLimit:LoginPermitPerMinutePerUser", 10));
        _limiter = PartitionedRateLimiter.Create<string, string>(key => RateLimitPartition.GetFixedWindowLimiter(key,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
    }

    public bool TryAcquire(string normalizedUsername)
    {
        // Cắt độ dài khoá: tên hợp lệ tối đa 20 ký tự, phần thừa của tên rác không được làm phình bộ nhớ.
        var key = normalizedUsername.Length <= 32 ? normalizedUsername : normalizedUsername[..32];
        using var lease = _limiter.AttemptAcquire(key);
        return lease.IsAcquired;
    }

    public void Dispose() => _limiter.Dispose();
}

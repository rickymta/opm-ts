using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace TramCongHuong.Api.Auth;

public sealed class JwtOptions
{
    public const string Section = "Jwt";
    public const int MinKeyBytes = 32;
    /// <summary>
    /// Khoá dev đã commit trong appsettings.Development.json — ai đọc repo cũng biết, nên chỉ được dùng ở Development.
    /// </summary>
    public const string CommittedDevKey = "dev-only-tram-cong-huong-jwt-key-not-for-production-0001";

    /// <summary>Khoá ký HS256 (≥ 32 byte UTF-8). Khoá dev nằm ở appsettings.Development.json; môi trường khác đặt `Jwt__Key`.</summary>
    public string Key { get; set; } = "";
    public string Issuer { get; set; } = "tram-cong-huong";
    public string Audience { get; set; } = "tram-cong-huong-client";
    public int LifetimeDays { get; set; } = 7;

    public byte[] KeyBytes() => Encoding.UTF8.GetBytes(Key ?? "");
    public SymmetricSecurityKey SigningKey() => new(KeyBytes());
}

/// <summary>Thiếu khoá, khoá quá ngắn, hoặc dùng khoá dev ngoài Development ⇒ ứng dụng từ chối khởi động (ValidateOnStart).</summary>
public sealed class JwtOptionsValidator(IHostEnvironment env) : IValidateOptions<JwtOptions>
{
    public ValidateOptionsResult Validate(string? name, JwtOptions o)
    {
        if (o.KeyBytes().Length < JwtOptions.MinKeyBytes)
            return ValidateOptionsResult.Fail($"Jwt:Key chưa cấu hình hoặc ngắn hơn {JwtOptions.MinKeyBytes} byte — từ chối khởi động.");
        if (!env.IsDevelopment() && string.Equals(o.Key, JwtOptions.CommittedDevKey, StringComparison.Ordinal))
            return ValidateOptionsResult.Fail("Jwt:Key đang là khoá dev công khai trong repo — ngoài Development phải đặt khoá riêng (Jwt__Key). Từ chối khởi động.");
        if (o.LifetimeDays is < 1 or > 365)
            return ValidateOptionsResult.Fail("Jwt:LifetimeDays phải trong khoảng 1..365.");
        if (string.IsNullOrWhiteSpace(o.Issuer) || string.IsNullOrWhiteSpace(o.Audience))
            return ValidateOptionsResult.Fail("Jwt:Issuer và Jwt:Audience không được rỗng.");
        return ValidateOptionsResult.Success;
    }
}

public sealed record IssuedToken(string Token, DateTime ExpiresAt);

/// <summary>
/// Luôn dùng giờ HỆ THỐNG thật (không qua <see cref="TimeProvider"/> của DI): kiểm hạn token của Microsoft.IdentityModel dựa
/// trên đồng hồ hệ thống, nên đồng hồ giả trong test sẽ làm token cấp ra có `nbf` ở tương lai → 401.
/// </summary>
public sealed class TokenService(IOptions<JwtOptions> options)
{
    private static readonly TimeProvider time = TimeProvider.System;
    private readonly JsonWebTokenHandler _handler = new();

    public IssuedToken Issue(Guid userId, string username)
    {
        var o = options.Value;
        var now = time.GetUtcNow().UtcDateTime;
        var expires = now.AddDays(o.LifetimeDays);
        var token = _handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = o.Issuer,
            Audience = o.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = expires,
            Subject = new ClaimsIdentity(
            [
                new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
                new Claim(JwtRegisteredClaimNames.Name, username),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
            ]),
            SigningCredentials = new SigningCredentials(o.SigningKey(), SecurityAlgorithms.HmacSha256),
        });
        return new IssuedToken(token, expires);
    }
}

public static class ClaimsPrincipalExtensions
{
    /// <summary>User id từ claim `sub` (ASP.NET ánh xạ sang <see cref="ClaimTypes.NameIdentifier"/>); null nếu không hợp lệ.</summary>
    public static Guid? GetUserId(this ClaimsPrincipal principal)
    {
        var raw = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}

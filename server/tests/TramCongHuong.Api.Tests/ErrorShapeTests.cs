using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using TramCongHuong.Api.Tests.Infrastructure;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class ErrorShapeTests(ApiFixture api)
{
    private const string Negotiate = "/hubs/game/negotiate?negotiateVersion=1";

    private static string MakeToken(string key, DateTime? notBefore = null, DateTime? expires = null)
    {
        var now = DateTime.UtcNow;
        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = "tram-cong-huong",
            Audience = "tram-cong-huong-client",
            NotBefore = notBefore ?? now,
            IssuedAt = notBefore ?? now,
            Expires = expires ?? now.AddHours(1),
            Subject = new ClaimsIdentity([new Claim("sub", Guid.NewGuid().ToString())]),
            SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256),
        });
    }

    private async Task<HttpResponseMessage> NegotiateAsync(string? token)
    {
        using var client = api.CreateClient(token);
        return await client.PostAsync(Negotiate, null);
    }

    private static async Task AssertUnauthorizedAsync(HttpResponseMessage res)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("unauthorized", doc.Code());
    }

    [Fact]
    public async Task Route_khong_ton_tai_tra_404_notFound_json()
    {
        using var client = api.CreateClient();
        var res = await client.GetAsync("/api/khong-co");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Equal("application/json", res.Content.Headers.ContentType?.MediaType);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("notFound", doc.Code());
    }

    [Fact]
    public async Task Negotiate_thieu_token_tra_401_unauthorized() => await AssertUnauthorizedAsync(await NegotiateAsync(null));

    [Fact]
    public async Task Negotiate_token_rac_tra_401() => await AssertUnauthorizedAsync(await NegotiateAsync("rac.rac.rac"));

    [Fact]
    public async Task Negotiate_token_ky_khoa_khac_tra_401() =>
        await AssertUnauthorizedAsync(await NegotiateAsync(MakeToken("mot-khoa-hoan-toan-khac-0123456789-abcdefghijkl")));

    [Fact]
    public async Task Negotiate_token_het_han_tra_401()
    {
        var now = DateTime.UtcNow;
        var token = MakeToken(ApiFactory.TestJwtKey, now.AddHours(-2), now.AddHours(-1));
        await AssertUnauthorizedAsync(await NegotiateAsync(token));
    }

    [Fact]
    public async Task Negotiate_token_hop_le_tra_200()
    {
        var res = await NegotiateAsync(MakeToken(ApiFactory.TestJwtKey));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Fact]
    public async Task Than_ApiError_luon_co_du_4_khoa()
    {
        using var client = api.CreateClient();
        var responses = new[]
        {
            await client.GetAsync("/api/khong-co"),
            await client.PostAsJsonAsync("/api/auth/login", new { username = "khong_co_ai", password = "12345678" }),
            await client.PostAsJsonAsync("/api/auth/register", new { username = "ab", password = "12345678" }),
            await client.PostAsync(Negotiate, null),
        };
        foreach (var res in responses)
        {
            using var doc = await res.ReadJsonAsync();
            var root = doc.RootElement;
            foreach (var key in new[] { "code", "detail", "formationCodes", "lockReason" })
                Assert.True(root.TryGetProperty(key, out _), $"{(int)res.StatusCode} thiếu khoá '{key}': {root.GetRawText()}");
            Assert.Equal(JsonValueKind.Null, root.GetProperty("formationCodes").ValueKind);
            Assert.Equal(JsonValueKind.Null, root.GetProperty("lockReason").ValueKind);
        }
    }

    // ═══ Mã lỗi Bang Hội (docs/DAC-TA-BANG-HOI.md 4.6) ═══

    public static TheoryData<string, int> GuildErrorCodes => new()
    {
        { "guildNameInvalid", 400 }, { "guildTextInvalid", 400 }, { "notEnoughContribution", 400 },
        { "guildForbidden", 403 }, { "guildShopLocked", 403 },
        { "guildNameTaken", 409 }, { "guildAlreadyMember", 409 }, { "guildNotMember", 409 }, { "guildFull", 409 }, { "guildClosed", 409 },
        { "guildJoinCooldown", 409 }, { "guildLeaderMustTransfer", 409 }, { "guildOfficerLimit", 409 }, { "guildDonationLimit", 409 },
        { "guildQuestIncomplete", 409 }, { "guildQuestClaimed", 409 }, { "guildRaidLimit", 409 }, { "guildBossChanged", 409 },
        { "guildShopLimit", 409 }, { "guildClaimGone", 409 },
    };

    [Theory]
    [MemberData(nameof(GuildErrorCodes))]
    public void Ma_loi_bang_hoi_ra_camelCase_dung_http_status_va_anh_xa_1_1_tu_tang_mien(string code, int status)
    {
        var enumName = char.ToUpperInvariant(code[0]) + code[1..];
        Assert.True(Enum.TryParse<TramCongHuong.Api.Infrastructure.ApiErrorCode>(enumName, out var apiCode), $"Thiếu ApiErrorCode.{enumName}");
        Assert.Equal(status, TramCongHuong.Api.Infrastructure.ApiErrors.StatusOf(apiCode));
        var json = TramCongHuong.Engine.EngineJson.Serialize(new TramCongHuong.Api.Infrastructure.ApiError { Code = apiCode, Detail = "x" });
        Assert.Contains($"\"code\":\"{code}\"", json);

        Assert.True(Enum.TryParse<TramCongHuong.Game.GameErrorCode>(enumName, out var gameCode), $"Thiếu GameErrorCode.{enumName}");
        var mapped = TramCongHuong.Api.Game.GameErrors.ToApi(new TramCongHuong.Game.GameException(gameCode, "d"));
        Assert.Equal(apiCode, mapped.Error.Code);
        Assert.Equal("d", mapped.Error.Detail);
        Assert.Equal(status, mapped.StatusCode);
    }

    [Fact]
    public void Co_dung_20_ma_loi_bang_hoi_moi()
    {
        Assert.Equal(20, GuildErrorCodes.Count());
        Assert.Equal(20, GuildErrorCodes.Select(x => (string)x[0]).Distinct().Count());
    }
}

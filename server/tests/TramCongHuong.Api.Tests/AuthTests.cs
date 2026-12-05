using Microsoft.AspNetCore.Hosting;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Npgsql;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Tests.Infrastructure;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class AuthTests(ApiFixture api)
{
    private static string Name(string prefix = "u") => prefix + "_" + Guid.NewGuid().ToString("N")[..12];

    private async Task<HttpResponseMessage> PostAsync(string path, object body)
    {
        using var client = api.CreateClient();
        return await client.PostAsJsonAsync(path, body);
    }

    [Fact]
    public async Task Dang_ky_tra_200_voi_token_han_va_user()
    {
        var username = Name("Abc");
        var res = await PostAsync("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        var root = doc.RootElement;
        var token = root.GetProperty("token").GetString()!;
        Assert.Equal(3, token.Split('.').Length);
        var expires = root.GetProperty("expiresAt").GetDateTimeOffset();
        Assert.InRange((expires - DateTimeOffset.UtcNow).TotalDays, 7 - 0.01, 7 + 0.01);
        Assert.True(Guid.TryParse(root.GetProperty("user").GetProperty("id").GetString(), out _));
        Assert.Equal(username, root.GetProperty("user").GetProperty("username").GetString());
    }

    [Fact]
    public async Task Jwt_co_sub_la_user_id_alg_HS256_va_exp_7_ngay()
    {
        var res = await PostAsync("/api/auth/register", new { username = Name(), password = ApiFixture.DefaultPassword });
        using var doc = await res.ReadJsonAsync();
        var token = doc.RootElement.GetProperty("token").GetString()!;
        var userId = doc.RootElement.GetProperty("user").GetProperty("id").GetString();
        using var header = TestHelpers.DecodeJwtPart(token, 0);
        using var payload = TestHelpers.DecodeJwtPart(token, 1);
        Assert.Equal("HS256", header.RootElement.GetProperty("alg").GetString());
        Assert.Equal(userId, payload.RootElement.GetProperty("sub").GetString());
        var exp = DateTimeOffset.FromUnixTimeSeconds(payload.RootElement.GetProperty("exp").GetInt64());
        Assert.InRange((exp - DateTimeOffset.UtcNow).TotalDays, 7 - 0.01, 7 + 0.01);
    }

    [Fact]
    public async Task Dang_nhap_dung_tra_200_cung_user_id_khong_phan_biet_hoa_thuong()
    {
        var username = Name("Abc");
        var reg = await PostAsync("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        using var regDoc = await reg.ReadJsonAsync();
        var id = regDoc.RootElement.GetProperty("user").GetProperty("id").GetString();

        foreach (var attempt in new[] { username, username.ToLowerInvariant(), username.ToUpperInvariant() })
        {
            var res = await PostAsync("/api/auth/login", new { username = attempt, password = ApiFixture.DefaultPassword });
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            using var doc = await res.ReadJsonAsync();
            Assert.Equal(id, doc.RootElement.GetProperty("user").GetProperty("id").GetString());
            Assert.Equal(username, doc.RootElement.GetProperty("user").GetProperty("username").GetString());
        }
    }

    [Fact]
    public async Task Dang_nhap_sai_mat_khau_hoac_ten_la_tra_401_than_giong_het_nhau()
    {
        var user = await api.RegisterAsync();
        var wrongPw = await PostAsync("/api/auth/login", new { username = user.Username, password = "sai-mat-khau-123" });
        var noUser = await PostAsync("/api/auth/login", new { username = Name("khong"), password = "sai-mat-khau-123" });
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPw.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, noUser.StatusCode);
        var a = await wrongPw.Content.ReadAsStringAsync();
        var b = await noUser.Content.ReadAsStringAsync();
        Assert.Equal(a, b);
        using var doc = JsonDocument.Parse(a);
        Assert.Equal("invalidCredentials", doc.Code());
    }

    [Fact]
    public async Task Dang_ky_trung_ten_khac_hoa_thuong_tra_409()
    {
        var user = await api.RegisterAsync(Name("Abc"));
        var res = await PostAsync("/api/auth/register", new { username = user.Username.ToUpperInvariant(), password = ApiFixture.DefaultPassword });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("usernameTaken", doc.Code());
    }

    [Theory]
    [InlineData("ab")]
    [InlineData("abcdefghijklmnopqrstu")]
    [InlineData("bad name")]
    [InlineData("a-b-c")]
    [InlineData("tên_có_dấu")]
    [InlineData("")]
    public async Task Dang_ky_username_khong_hop_le_tra_400(string username)
    {
        var res = await PostAsync("/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var doc = await res.ReadJsonAsync();
        Assert.Equal("usernameInvalid", doc.Code());
    }

    [Fact]
    public async Task Mat_khau_7_ky_tu_bi_tu_choi_8_ky_tu_duoc()
    {
        var short7 = await PostAsync("/api/auth/register", new { username = Name(), password = "1234567" });
        Assert.Equal(HttpStatusCode.BadRequest, short7.StatusCode);
        using var doc = await short7.ReadJsonAsync();
        Assert.Equal("passwordTooShort", doc.Code());

        var ok8 = await PostAsync("/api/auth/register", new { username = Name(), password = "12345678" });
        Assert.Equal(HttpStatusCode.OK, ok8.StatusCode);
    }

    [Theory]
    [InlineData("{ not json")]
    [InlineData("")]
    [InlineData("{\"username\":\"abc_def_1\"}")]
    [InlineData("{\"username\":123,\"password\":\"12345678\"}")]
    public async Task Body_hong_tra_400_validation_khong_lo_chi_tiet_ngoai_le(string raw)
    {
        using var client = api.CreateClient();
        var res = await client.PostAsync("/api/auth/register", TestHelpers.JsonBody(raw));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        var text = await res.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(text);
        Assert.Equal("validation", doc.Code());
        Assert.DoesNotContain("Exception", text);
        Assert.DoesNotContain("   at ", text);
        Assert.DoesNotContain("System.", text);
    }

    [Fact]
    public async Task Gioi_han_tan_suat_tra_429_o_lan_thu_4_con_health_van_200()
    {
        using var factory = api.CreateFactory(b => b.UseSetting("RateLimit:AuthPermitPerMinute", "3"));
        using var client = factory.CreateClient();
        for (var i = 0; i < 3; i++)
        {
            var res = await client.PostAsJsonAsync("/api/auth/login", new { username = Name("khong"), password = "sai-mat-khau-123" });
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        }
        var limited = await client.PostAsJsonAsync("/api/auth/login", new { username = Name("khong"), password = "sai-mat-khau-123" });
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        using var doc = await limited.ReadJsonAsync();
        Assert.Equal("rateLimited", doc.Code());
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    [Fact]
    public async Task Mat_khau_khong_luu_tho()
    {
        var user = await api.RegisterAsync();
        var hash = await api.WithDbAsync(db => db.Users.Where(u => u.Id == user.Id).Select(u => u.PasswordHash).SingleAsync());
        Assert.NotEqual(user.Password, hash);
        Assert.DoesNotContain(user.Password, hash);
        Assert.False(string.IsNullOrWhiteSpace(hash));
    }

    [Theory]
    [InlineData("ngan")]
    [InlineData("")]
    public void Ngoai_Development_khoa_jwt_ngan_hoac_rong_tu_choi_khoi_dong(string key)
    {
        using var factory = api.CreateFactory(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("Jwt:Key", key);
        });
        var ex = Record.Exception(() => factory.CreateClient());
        Assert.NotNull(ex);
        Assert.True(ContainsOptionsValidation(ex!), "Mong đợi OptionsValidationException, nhận: " + ex);
    }

    private static bool ContainsOptionsValidation(Exception? ex)
    {
        for (; ex is not null; ex = ex.InnerException)
        {
            if (ex is OptionsValidationException) return true;
            if (ex is AggregateException agg && agg.InnerExceptions.Any(ContainsOptionsValidation)) return true;
        }
        return false;
    }
}

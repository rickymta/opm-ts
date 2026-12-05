using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>
/// Nội dung người chơi tự viết (tên bang, khẩu hiệu, bảng tin) là dữ liệu có thể bị lạm dụng (docs/DAC-TA-BANG-HOI.md 2.2): server ép luật cho
/// MỌI đường ghi (lập bang, PATCH) và trả về CHỮ THUẦN. Test: ký tự điều khiển, quá dài, tên giả mạo gần giống, markup, blocklist.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class GuildTextSafetyTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;

    private static object Body(string name, string motto = "") => new { name, emblemId = "neo", motto };

    // ═══ Tên: điều khiển / định dạng ═════════════════════════════════════════════════════

    [Fact]
    public async Task Ten_co_ky_tu_dieu_khien_bidi_rong_0_bi_xoa_truoc_khi_luu_va_tra_ve()
    {
        await using var p = await NewUnlockedAsync(api);
        var tag = UniqueName()[7..];   // 6 chữ thường
        var raw = "‮Hải​\u0007Âu⁦ " + tag;   // bidi + ký tự rộng 0 + BEL
        await p.AcceptAsync(p.PostAsync("/api/guilds", Body(raw)));
        var view = await p.Hub.WaitForAsync("guildUpdated");
        var stored = Hall(view).GetProperty("name").GetString()!;
        Assert.Equal("HảiÂu " + tag, stored);
        Assert.DoesNotContain(stored, c => char.IsControl(c) || c is '‮' or '​' or '⁦');
        Assert.Equal("HảiÂu " + tag, (await GuildRowAsync(api, GuildIdOf(view)))!.Name);
        Assert.Equal("haiau" + tag, (await GuildRowAsync(api, GuildIdOf(view)))!.NameKey);
    }

    [Fact]
    public async Task Ten_dai_17_ky_tu_hoac_chua_html_hoac_ky_tu_la_bi_tu_choi_va_khong_tao_bang()
    {
        await using var p = await NewUnlockedAsync(api);
        Assert.Equal("length", Detail(ExpectError(await p.PostAsync("/api/guilds", Body(new string('a', 17))), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("length", Detail(ExpectError(await p.PostAsync("/api/guilds", Body(new string('a', 200_000))), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("<b>abc</b>")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("a<script>")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Bão😀")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Bão☠")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("chars", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("HảïÂu")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("reserved", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Quản Trị")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("reserved", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Admin​")), HttpStatusCode.BadRequest, "guildNameInvalid")));   // ký tự rộng 0 không để lách từ dành riêng
        Assert.Equal("reserved", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Tram Cong Huong")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Null(await MemberRowAsync(api, p.Id));
        Assert.Equal(5000, Materials(await p.SyncProfileAsync()));
        // Tên thường chứa chuỗi con giống từ dành riêng thì hợp lệ (quy tắc theo TỪ / cả khoá).
        await p.AcceptAsync(p.PostAsync("/api/guilds", Body("Badminton " + UniqueName()[7..])));
    }

    [Fact]
    public async Task Ten_gia_mao_gan_giong_trung_khoa_ke_ca_chu_to_hop_va_chu_cai_khac_bang_chu_bi_chan()
    {
        await using var a = await NewUnlockedAsync(api);
        await using var b = await NewUnlockedAsync(api);
        var tag = UniqueName()[7..];
        await CreateAsync(a, "Hải Âu " + tag);
        // Cùng khoá: khác dấu, hoa/thường, khoảng trắng, chữ tổ hợp (a + dấu hỏi), ký tự rộng 0.
        foreach (var lookAlike in new[] { "Hai Au " + tag, "HAI AU " + tag.ToUpperInvariant(), "HảiÂu" + tag, "Hải Â​u " + tag, "  hải   âu  " + tag })
            ExpectError(await b.PostAsync("/api/guilds", Body(lookAlike)), HttpStatusCode.Conflict, "guildNameTaken");
        // Chữ trông giống nhưng khác bảng chữ (Kirin A, Hy Lạp Η, toàn chiều rộng) → 400 chars, không phải 409.
        foreach (var homoglyph in new[] { "Hаi Au " + tag, "Ηai Au " + tag, "Ｈai Au " + tag })
            Assert.Equal("chars", Detail(ExpectError(await b.PostAsync("/api/guilds", Body(homoglyph)), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Null(await MemberRowAsync(api, b.Id));
    }

    // ═══ Khẩu hiệu / bảng tin: chữ thuần ═════════════════════════════════════════════════

    [Fact]
    public async Task Khau_hieu_va_bang_tin_markup_duoc_luu_va_tra_ve_nguyen_van_chu_thuan_o_moi_duong_doc()
    {
        await using var p = await NewUnlockedAsync(api);
        var payload = "<img src=x onerror=alert(1)>";
        var created = await p.PostAsync("/api/guilds", Body(UniqueName(), payload));
        Assert.Equal(HttpStatusCode.Accepted, created.Status);
        var view = await p.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(payload, Hall(view).GetProperty("motto").GetString());
        var gid = GuildIdOf(view);
        Assert.Equal(payload, (await GuildRowAsync(api, gid))!.Motto);

        var noticePayload = "<b>x</b>\n<script>alert(1)</script>\n&lt;i&gt;";
        var patched = await OkAsync(p, HttpMethod.Patch, "/api/guild/settings", new { notice = noticePayload });
        Assert.Equal(noticePayload, Hall(patched).GetProperty("notice").GetString());
        // Thư mục + chi tiết công khai: khẩu hiệu nguyên văn trong chuỗi JSON (không thoát HTML ở server, client render node văn bản).
        var dir = await p.SendAsync(HttpMethod.Get, "/api/guilds?q=" + Uri.EscapeDataString(Hall(view).GetProperty("name").GetString()!));
        Assert.Equal(payload, dir.Body.GetProperty("items")[0].GetProperty("motto").GetString());
        var pub = await p.SendAsync(HttpMethod.Get, $"/api/guilds/{gid}");
        Assert.Equal(payload, pub.Body.GetProperty("motto").GetString());
        Assert.Equal("application/json", (await p.User.Http.GetAsync($"/api/guilds/{gid}")).Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Moi_duong_ghi_deu_ep_luat_khau_hieu_va_bang_tin_qua_dai_dieu_khien_nhieu_dong()
    {
        await using var p = await NewUnlockedAsync(api);
        // Lập bang: khẩu hiệu 61 ký tự bị từ chối; điều khiển bị xoá; xuống dòng → khoảng trắng.
        Assert.Equal("motto:length", Detail(ExpectError(await p.PostAsync("/api/guilds", Body(UniqueName(), new string('x', 61))), HttpStatusCode.BadRequest, "guildTextInvalid")));
        await p.AcceptAsync(p.PostAsync("/api/guilds", Body(UniqueName(), "Cùng\r\nra‮​khơi")));
        var view = await p.Hub.WaitForAsync("guildUpdated");
        Assert.Equal("Cùng rakhơi", Hall(view).GetProperty("motto").GetString());

        // PATCH: cùng một bộ luật.
        Assert.Equal("motto:length", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { motto = new string('x', 61) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:length", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { notice = new string('x', 301) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:lines", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { notice = string.Join('\n', Enumerable.Range(0, 7)) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:length", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { notice = new string('y', 5_000_000) }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        var ok = await OkAsync(p, HttpMethod.Patch, "/api/guild/settings", new { notice = "a‮​\u0000b\r\nc \r\n\r\n", motto = "  x​y  " });
        Assert.Equal("ab\nc", Hall(ok).GetProperty("notice").GetString());
        Assert.Equal("xy", Hall(ok).GetProperty("motto").GetString());
        var row = (await GuildRowAsync(api, GuildIdOf(ok)))!;
        Assert.All(new[] { row.Name, row.Motto, row.Notice }, s => Assert.DoesNotContain(s, c => c is '‮' or '​' or '\u0000' or '\r'));
    }

    [Fact]
    public async Task Nhat_ky_va_view_khong_chua_ky_tu_dieu_khien_du_ten_nguoi_dung_bat_thuong()
    {
        await using var p = await NewUnlockedAsync(api);
        var view = await CreateAsync(p);
        var json = Hall(view).GetRawText();
        Assert.DoesNotContain("\\u202E", json, StringComparison.OrdinalIgnoreCase);
        Assert.All(Hall(view).GetProperty("log").Items(), e => Assert.Equal(JsonValueKind.Object, e.GetProperty("params").ValueKind));
    }

    // ═══ Blocklist cấu hình được ═════════════════════════════════════════════════════════

    [Fact]
    public async Task Blocklist_cau_hinh_chan_ten_khau_hieu_bang_tin_tren_ban_bo_dau_khong_khoang_trang()
    {
        await using var factory = api.CreateFactory(b =>
        {
            b.UseSetting("Guild:Blocklist:0", "xauxa");
            b.UseSetting("Guild:Blocklist:1", "Tục Tĩu");   // mục cấu hình cũng được gập (dấu, hoa/thường, khoảng trắng)
        });
        var username = ApiFixture.NewUsername();
        using var anon = factory.CreateClient();
        var reg = await System.Net.Http.Json.HttpClientJsonExtensions.PostAsJsonAsync(anon, "/api/auth/register", new { username, password = ApiFixture.DefaultPassword });
        using var doc = JsonDocument.Parse(await reg.Content.ReadAsStringAsync());
        var token = doc.RootElement.GetProperty("token").GetString()!;
        var id = Guid.Parse(doc.RootElement.GetProperty("user").GetProperty("id").GetString()!);
        await using var p = new Player { Api = api, User = new TestUser(id, username, ApiFixture.DefaultPassword, token, ApiFixture.CreateClient(factory, token)), Hub = await HubClient.ConnectAsync(factory.Server, token) };
        await UnlockAsync(p);

        Assert.Equal("blocked", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("Xấu Xa Crew")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("blocked", Detail(ExpectError(await p.PostAsync("/api/guilds", Body("XAUXA 1")), HttpStatusCode.BadRequest, "guildNameInvalid")));
        Assert.Equal("motto:blocked", Detail(ExpectError(await p.PostAsync("/api/guilds", Body(UniqueName(), "toàn tục   tĩu")), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Null(await MemberRowAsync(api, p.Id));
        await p.AcceptAsync(p.PostAsync("/api/guilds", Body(UniqueName(), "Hiền lành")));
        await p.Hub.WaitForAsync("guildUpdated");
        Assert.Equal("motto:blocked", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { motto = "xấu xa" }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        Assert.Equal("notice:blocked", Detail(ExpectError(await p.PatchAsync("/api/guild/settings", new { notice = "dòng 1\nTục\nTĩu" }), HttpStatusCode.BadRequest, "guildTextInvalid")));
        // Cấu hình mặc định (blocklist rỗng) không chặn gì.
        await using var plain = await NewUnlockedAsync(api);
        await plain.AcceptAsync(plain.PostAsync("/api/guilds", Body("Xấu Xa " + UniqueName()[7..])));
    }
}

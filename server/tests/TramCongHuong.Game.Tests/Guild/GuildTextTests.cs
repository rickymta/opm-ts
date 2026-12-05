using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests.Guild;

/// <summary>Chuẩn hoá + kiểm tên/khẩu hiệu/bảng tin (docs/DAC-TA-BANG-HOI.md 2.2). Mọi ví dụ của đặc tả + ký tự điều khiển, biên độ dài, giả mạo gần giống.</summary>
public class GuildTextTests
{
    private sealed class FakeFilter(params string[] blocked) : IGuildTextFilter
    {
        public bool IsBlocked(string folded) => blocked.Any(b => folded.Contains(b, StringComparison.Ordinal));
    }

    private static GameException Fails(Action a) => Assert.Throws<GameException>(a);

    private static void NameFails(string? raw, GameErrorCode code, string? detail, IGuildTextFilter? filter = null)
    {
        var ex = Fails(() => GuildText.NormalizeName(raw, filter));
        Assert.Equal(code, ex.Code);
        Assert.Equal(detail ?? code.ToString(), ex.Detail ?? code.ToString());
    }

    // ── Tên: ví dụ của đặc tả ────────────────────────────────────────────────────────────

    [Fact]
    public void Ten_cat_gon_va_gop_khoang_trang()
    {
        var n = GuildText.NormalizeName("  Hải   Âu  ");
        Assert.Equal("Hải Âu", n.Display);
        Assert.Equal("haiau", n.Key);
    }

    [Fact]
    public void Ten_hoa_khong_dau_trung_khoa_voi_ten_co_dau()
    {
        Assert.Equal(GuildText.NormalizeName("Hải Âu").Key, GuildText.NormalizeName("HAI AU").Key);
        Assert.Equal(GuildText.NormalizeName("Hải Âu").Key, GuildText.NormalizeName("haiau").Key);
        Assert.Equal(GuildText.NormalizeName("Hải Âu").Key, GuildText.NormalizeName("H a i   A u").Key);
        Assert.Equal("dongdo", GuildText.NormalizeName("Đồng Đỏ").Key);
    }

    [Fact]
    public void Ten_ngan_hon_ba_hoac_khoa_ngan_hon_ba_la_length()
    {
        NameFails("Ab", GameErrorCode.GuildNameInvalid, "length");
        NameFails("A B", GameErrorCode.GuildNameInvalid, "length");   // 3 ký tự nhưng khoá "ab" chỉ 2
        NameFails("", GameErrorCode.GuildNameInvalid, "length");
        NameFails("     ", GameErrorCode.GuildNameInvalid, "length");
        Assert.Equal("abc", GuildText.NormalizeName("Abc").Key);
    }

    [Fact]
    public void Ten_16_ky_tu_duoc_17_thi_khong()
    {
        Assert.Equal(16, GuildText.NormalizeName(new string('a', 16)).Display.Length);
        NameFails(new string('a', 17), GameErrorCode.GuildNameInvalid, "length");
        // Độ dài tính SAU chuẩn hoá (khoảng trắng thừa không tính).
        Assert.Equal("aaaaaaaa bbbbbbb", GuildText.NormalizeName("   aaaaaaaa      bbbbbbb  ").Display);
    }

    [Fact]
    public void Ten_null_la_validation_name()
    {
        var ex = Fails(() => GuildText.NormalizeName(null));
        Assert.Equal(GameErrorCode.Validation, ex.Code);
        Assert.Equal("name", ex.Detail);
    }

    [Fact]
    public void Ten_co_ky_tu_ngoai_bang_cho_phep_la_chars()
    {
        NameFails("Bão☠", GameErrorCode.GuildNameInvalid, "chars");
        NameFails("Hải_Âu", GameErrorCode.GuildNameInvalid, "chars");
        NameFails("Hải-Âu", GameErrorCode.GuildNameInvalid, "chars");
        NameFails("Hải·Âu", GameErrorCode.GuildNameInvalid, "chars");
        NameFails("<b>abc</b>", GameErrorCode.GuildNameInvalid, "chars");
        NameFails("Bão😀", GameErrorCode.GuildNameInvalid, "chars");           // emoji ngoài BMP không bị xoá lặng lẽ
        NameFails("Hải Âü", GameErrorCode.GuildNameInvalid, "chars");    // dấu tổ hợp lạ
    }

    [Fact]
    public void Ten_chu_giong_nhau_nhung_khac_bang_chu_khac_bi_chan()
    {
        NameFails("Hải Аu", GameErrorCode.GuildNameInvalid, "chars");   // "А" Kirin (U+0410)
        NameFails("Ｈải Âu", GameErrorCode.GuildNameInvalid, "chars");   // "Ｈ" toàn chiều rộng
        NameFails("Ηải Âu", GameErrorCode.GuildNameInvalid, "chars");    // "Η" Hy Lạp
    }

    [Fact]
    public void Ten_ky_tu_rong_0_bi_xoa_truoc_khi_kiem()
    {
        Assert.Equal("HảiÂu", GuildText.NormalizeName("Hải\u200BÂu").Display);
        Assert.Equal("haiau", GuildText.NormalizeName("Hải\u200BÂu").Key);
    }

    [Theory]
    [InlineData(0x202E)]   // ghi đè bidi (RLO)
    [InlineData(0x200F)]   // RLM
    [InlineData(0x2066)]   // LRI
    [InlineData(0x0000)]   // NUL
    [InlineData(0x0007)]   // BEL
    [InlineData(0x007F)]   // DEL
    [InlineData(0xFEFF)]   // BOM / ZWNBSP
    [InlineData(0xE000)]   // vùng dùng riêng
    [InlineData(0xD800)]   // nửa cặp thay thế mồ côi
    [InlineData(0x0378)]   // chưa gán (Cn)
    public void Ten_ky_tu_dieu_khien_dinh_dang_deu_bi_xoa(int codeUnit)
    {
        var n = GuildText.NormalizeName("Ab" + (char)codeUnit + "c");
        Assert.Equal("Abc", n.Display);
        Assert.Equal("abc", n.Key);
    }

    [Fact]
    public void Ten_tab_va_xuong_dong_thanh_khoang_trang()
    {
        Assert.Equal("Hải Âu", GuildText.NormalizeName("Hải\u00A0Âu").Display);
        Assert.Equal("Hải Âu", GuildText.NormalizeName("Hải\u3000Âu").Display);
        Assert.Equal("Hải Âu", GuildText.NormalizeName("Hải\tÂu").Display);
        Assert.Equal("Hải Âu", GuildText.NormalizeName("Hải\r\nÂu").Display);
    }

    [Fact]
    public void Ten_NFC_chu_to_hop_bang_chu_dung_san()
    {
        var composed = GuildText.NormalizeName("Hải");      // ả dựng sẵn
        var decomposed = GuildText.NormalizeName("Hải");   // a + dấu hỏi tổ hợp
        Assert.Equal(composed.Display, decomposed.Display);
        Assert.Equal(composed.Key, decomposed.Key);
        Assert.Equal("Hải", decomposed.Display);
        // Thứ tự dấu tuỳ ý: ậ = a + nặng + mũ = a + mũ + nặng.
        Assert.Equal("Cậu", GuildText.NormalizeName("Cậu").Display);
        Assert.Equal("Cậu", GuildText.NormalizeName("Cậu").Display);
        Assert.Equal("Cậu", GuildText.NormalizeName("Cậu").Display);
    }

    [Fact]
    public void Ten_NFC_chu_hoa_va_ow_uw_tach_to_hop()
    {
        Assert.Equal("Ứớc", GuildText.NormalizeName("Ứớc").Display);
        Assert.Equal("ƯỜNG", GuildText.NormalizeName("ỪÔNG").Display.Length == 4 ? "ƯỜNG" : "?");
    }

    [Fact]
    public void Bang_ky_tu_cho_phep_du_134_chu_viet_va_dung_nguyen_van_dac_ta()
    {
        const string lower = "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
        const string upper = "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ";
        Assert.Equal(67, lower.Length);
        Assert.Equal(67, upper.Length);
        var expected = new HashSet<char>(lower + upper);
        for (var c = 'a'; c <= 'z'; c++) { expected.Add(c); expected.Add(char.ToUpperInvariant(c)); }
        for (var c = '0'; c <= '9'; c++) expected.Add(c);
        expected.Add(' ');
        Assert.True(expected.SetEquals(GuildText.AllowedNameChars));
        // Mọi chữ tiếng Việt dựng sẵn đều dùng được trong tên và gập về ASCII.
        foreach (var ch in lower + upper)
        {
            var n = GuildText.NormalizeName("Ab" + ch);
            Assert.Equal("Ab" + ch, n.Display);
            Assert.Matches("^[a-z]{3}$", n.Key);
        }
    }

    [Fact]
    public void Ten_tu_danh_rieng_chan_khi_ca_TU_hoac_ca_KHOA_bang_mot_muc()
    {
        // Cả từ (tách theo khoảng trắng) bằng một mục dành riêng.
        NameFails("Đội GM", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Official Crew", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Sao Admin", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("MODERATOR Club", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Mod Team", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("My System", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("The Server", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Game Master Pro".Replace(" Pro", "") , GameErrorCode.GuildNameInvalid, "reserved");   // khoá "gamemaster" bằng một mục
        // Toàn bộ khoá (bỏ khoảng trắng/dấu) bằng một mục: các giả mạo chia chữ cách khoảng.
        NameFails("Hệ Thống", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Quản Trị", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Chính Thức", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Điều Hành", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Máy Chủ", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Tram Cong Huong", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("TramCongHuong", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("a d m i n", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("Admin\u200B", GameErrorCode.GuildNameInvalid, "reserved");   // ký tự rộng 0 không để lách
        NameFails("ADMIN", GameErrorCode.GuildNameInvalid, "reserved");
        NameFails("hệ thống", GameErrorCode.GuildNameInvalid, "reserved");
    }

    [Theory]
    [InlineData("Badminton")]           // chứa "admin" nhưng là từ khác
    [InlineData("Hệ Thống Biển")]       // chứa "hethong" ghép với từ khác
    [InlineData("Admins Club")]
    [InlineData("Moderate Crew")]
    [InlineData("Modern")]
    [InlineData("Gmail")]
    [InlineData("Bigman")]
    [InlineData("Serverless")]
    [InlineData("Systematic")]
    [InlineData("Quản Trị Viên")]       // "quantri" + "vien": khoá dài hơn một mục, không có từ nào bằng một mục
    [InlineData("Officially Yours")]
    [InlineData("Gamemasters")]
    public void Ten_binh_thuong_chua_chuoi_con_giong_tu_danh_rieng_van_hop_le(string name)
    {
        var n = GuildText.NormalizeName(name);
        Assert.Equal(name, n.Display);
    }

    [Fact]
    public void Tap_tu_danh_rieng_dung_14_muc_nhu_dac_ta()
    {
        Assert.Equal(["admin", "chinhthuc", "dieuhanh", "gamemaster", "gm", "hethong", "maychu", "mod", "moderator", "official", "quantri", "server", "system", "tramconghuong"],
            GuildText.ReservedWords.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void Ten_blocklist_gia_tra_true_thi_blocked()
    {
        var filter = new FakeFilter("badword");
        NameFails("Bad Word", GameErrorCode.GuildNameInvalid, "blocked", filter);
        NameFails("BÁD wörd".Replace("ö", "o"), GameErrorCode.GuildNameInvalid, "blocked", filter);
        Assert.Equal("goodname", GuildText.NormalizeName("Good Name", filter).Key);
        // Không truyền filter = danh sách rỗng.
        Assert.Equal("badword", GuildText.NormalizeName("Bad Word").Key);
    }

    // ── Khẩu hiệu ────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Khau_hieu_mot_dong_0_den_60()
    {
        Assert.Equal("", GuildText.NormalizeMotto(""));
        Assert.Equal("", GuildText.NormalizeMotto("  \n\t "));
        Assert.Equal("Cùng ra khơi", GuildText.NormalizeMotto("  Cùng\n\nra\r\nkhơi  "));
        Assert.Equal(60, GuildText.NormalizeMotto(new string('x', 60)).Length);
        var ex = Fails(() => GuildText.NormalizeMotto(new string('x', 61)));
        Assert.Equal(GameErrorCode.GuildTextInvalid, ex.Code);
        Assert.Equal("motto:length", ex.Detail);
    }

    [Fact]
    public void Khau_hieu_giu_nguyen_van_chu_thuan_khong_html_va_xoa_dieu_khien()
    {
        Assert.Equal("<script>alert(1)</script>", GuildText.NormalizeMotto("<script>alert(1)</script>"));
        Assert.Equal("a&amp;b", GuildText.NormalizeMotto("a&amp;b"));
        Assert.Equal("abc", GuildText.NormalizeMotto("a\u202Eb\u200Bc"));
        Assert.Equal("Cậu", GuildText.NormalizeMotto("Cậu"));
    }

    [Fact]
    public void Khau_hieu_blocklist_tren_ban_bo_dau_chu_thuong_va_null_la_validation()
    {
        var filter = new FakeFilter("tucchua");
        var ex = Fails(() => GuildText.NormalizeMotto("Tục  Chữa", filter));
        Assert.Equal(GameErrorCode.GuildTextInvalid, ex.Code);
        Assert.Equal("motto:blocked", ex.Detail);
        var nul = Fails(() => GuildText.NormalizeMotto(null));
        Assert.Equal(GameErrorCode.Validation, nul.Code);
        Assert.Equal("motto", nul.Detail);
    }

    // ── Bảng tin ─────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Bang_tin_duoc_de_trong()
    {
        Assert.Equal("", GuildText.NormalizeNotice(""));
        Assert.Equal("", GuildText.NormalizeNotice("\n\n  \n"));
    }

    [Fact]
    public void Bang_tin_CRLF_va_cat_cuoi_dong()
    {
        Assert.Equal("a\nb\nc", GuildText.NormalizeNotice("a  \r\nb\t\rc \n\n\n"));
        Assert.Equal("a\n\nc", GuildText.NormalizeNotice("a\r\n\r\nc"));   // dòng trống Ở GIỮA được giữ
    }

    [Fact]
    public void Bang_tin_toi_da_6_dong_va_300_ky_tu()
    {
        Assert.Equal("1\n2\n3\n4\n5\n6", GuildText.NormalizeNotice("1\n2\n3\n4\n5\n6"));
        var lines = Fails(() => GuildText.NormalizeNotice("1\n2\n3\n4\n5\n6\n7"));
        Assert.Equal(GameErrorCode.GuildTextInvalid, lines.Code);
        Assert.Equal("notice:lines", lines.Detail);
        // Dòng trống cuối không tính vào 6 dòng.
        Assert.Equal("1\n2\n3\n4\n5\n6", GuildText.NormalizeNotice("1\n2\n3\n4\n5\n6\n\n\n"));

        Assert.Equal(300, GuildText.NormalizeNotice(new string('x', 300)).Length);
        var len = Fails(() => GuildText.NormalizeNotice(new string('x', 301)));
        Assert.Equal("notice:length", len.Detail);
    }

    [Fact]
    public void Bang_tin_xoa_dieu_khien_tru_xuong_dong_va_giu_markup_nguyen_van()
    {
        Assert.Equal("<b>x</b>", GuildText.NormalizeNotice("<b>x</b>"));
        Assert.Equal("<img src=x onerror=alert(1)>", GuildText.NormalizeNotice("<img src=x onerror=alert(1)>"));
        Assert.Equal("ab\ncd", GuildText.NormalizeNotice("a\u202Eb\u0000\ncd\u200B"));
        Assert.Equal("ab", GuildText.NormalizeNotice("a\u0007\u0008b"));
    }

    [Fact]
    public void Bang_tin_null_la_validation_va_blocklist()
    {
        Assert.Equal("notice", Fails(() => GuildText.NormalizeNotice(null)).Detail);
        var ex = Fails(() => GuildText.NormalizeNotice("xin chào bad word", new FakeFilter("badword")));
        Assert.Equal("notice:blocked", ex.Detail);
    }

    // ── Khoá tìm kiếm ────────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData("Hải Âu", "haiau")]
    [InlineData("  HAI  ", "hai")]
    [InlineData("100%_", "100")]       // không còn ký tự đại diện của LIKE
    [InlineData("%", "")]
    [InlineData("'; DROP", "drop")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Khoa_tim_kiem_chi_con_chu_thuong_khong_dau_va_so(string? q, string expected) =>
        Assert.Equal(expected, GuildText.SearchKey(q));
}

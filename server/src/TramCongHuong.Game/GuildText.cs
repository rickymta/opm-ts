using System.Buffers;
using System.Globalization;
using System.Text;
using TramCongHuong.Content;

namespace TramCongHuong.Game;

/// <summary>
/// Điểm móc kiểm duyệt (docs/DAC-TA-BANG-HOI.md 2.2). Nhận bản đã gập (chữ thường, bỏ dấu, bỏ khoảng trắng — xem
/// <see cref="GuildText.Fold"/>); trả true để từ chối nội dung. Mặc định danh sách rỗng (<see cref="NullGuildTextFilter"/>).
/// </summary>
public interface IGuildTextFilter
{
    bool IsBlocked(string folded);
}

public sealed class NullGuildTextFilter : IGuildTextFilter
{
    public static readonly NullGuildTextFilter Instance = new();
    public bool IsBlocked(string folded) => false;
}

public readonly record struct GuildName(string Display, string Key);

/// <summary>
/// Chuẩn hoá + kiểm tên bang / khẩu hiệu / bảng tin (nội dung người chơi viết, hiển thị cho người khác). Hàm THUẦN.
/// Lưu ý: dự án chạy `InvariantGlobalization` nên `string.Normalize` KHÔNG làm gì với ký tự ngoài ASCII; NFC/bỏ dấu ở đây dùng
/// bảng tự viết cho bộ chữ tiếng Việt (<see cref="ViText"/>) — đủ cho bảng ký tự cho phép của tên, còn chữ khác không bị gộp dạng tổ hợp.
/// </summary>
public static class GuildText
{
    static GuildConfig Cfg => GameContent.Guild;

    /// <summary>
    /// Từ dành riêng (so trên bản gập bỏ dấu, chữ thường). Tên bị chặn khi MỘT TỪ nguyên vẹn (tách theo khoảng trắng) bằng một mục này,
    /// hoặc TOÀN BỘ khoá (bỏ khoảng trắng) bằng một mục. KHÔNG khớp phần con trong từ dài hơn ("Badminton", "Hệ Thống Biển" hợp lệ).
    /// </summary>
    public static readonly IReadOnlySet<string> ReservedWords = new HashSet<string>
    {
        "admin", "moderator", "quantri", "hethong", "tramconghuong", "gamemaster", "dieuhanh", "chinhthuc", "official",
        "gm", "mod", "system", "server", "maychu",
    };

    /// <summary>Bảng ký tự cho phép của tên: A–Z a–z 0–9, khoảng trắng và 134 chữ tiếng Việt dựng sẵn.</summary>
    public static readonly IReadOnlySet<char> AllowedNameChars = BuildAllowed();

    static HashSet<char> BuildAllowed()
    {
        var set = new HashSet<char>();
        for (var c = 'a'; c <= 'z'; c++) { set.Add(c); set.Add(char.ToUpperInvariant(c)); }
        for (var c = '0'; c <= '9'; c++) set.Add(c);
        set.Add(' ');
        foreach (var c in ViText.PrecomposedLetters) set.Add(c);
        return set;
    }

    // ── Tên ──────────────────────────────────────────────────────────────────────────────

    /// <summary>
    /// Chuẩn hoá tên → (tên hiển thị, khoá duy nhất). Ném `Validation("name")` khi null; `GuildNameInvalid` với detail
    /// `length|chars|reserved|blocked`. Trùng khoá (409) do tầng lưu trữ quyết định.
    /// </summary>
    public static GuildName NormalizeName(string? raw, IGuildTextFilter? filter = null)
    {
        if (raw is null) throw new GameException(GameErrorCode.Validation, "name");
        var s = CollapseSpaces(ViText.ComposeNfc(StripInvalid(raw, keepNewline: false)));
        if (s.Length < Cfg.NameMinLength || s.Length > Cfg.NameMaxLength) throw new GameException(GameErrorCode.GuildNameInvalid, "length");
        foreach (var c in s)
            if (!AllowedNameChars.Contains(c)) throw new GameException(GameErrorCode.GuildNameInvalid, "chars");
        var key = Fold(s);
        if (key.Length < Cfg.NameMinLength) throw new GameException(GameErrorCode.GuildNameInvalid, "length");
        var words = FoldKeepSpaces(s).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Any(ReservedWords.Contains) || ReservedWords.Contains(key))
            throw new GameException(GameErrorCode.GuildNameInvalid, "reserved");
        if (filter?.IsBlocked(key) == true) throw new GameException(GameErrorCode.GuildNameInvalid, "blocked");
        return new GuildName(s, key);
    }

    // ── Khẩu hiệu ────────────────────────────────────────────────────────────────────────

    /// <summary>Một dòng (xuống dòng → khoảng trắng), 0–60 ký tự. `GuildTextInvalid` detail `motto:length|motto:blocked`; null → `Validation("motto")`.</summary>
    public static string NormalizeMotto(string? raw, IGuildTextFilter? filter = null)
    {
        if (raw is null) throw new GameException(GameErrorCode.Validation, "motto");
        var s = CollapseSpaces(ViText.ComposeNfc(StripInvalid(raw, keepNewline: false)));
        if (s.Length > Cfg.MottoMaxLength) throw new GameException(GameErrorCode.GuildTextInvalid, "motto:length");
        if (s.Length > 0 && filter?.IsBlocked(Fold(s)) == true) throw new GameException(GameErrorCode.GuildTextInvalid, "motto:blocked");
        return s;
    }

    // ── Bảng tin ─────────────────────────────────────────────────────────────────────────

    /// <summary>
    /// NFC; `\r\n`/`\r` → `\n`; xoá ký tự điều khiển/định dạng trừ `\n`; cắt khoảng trắng cuối mỗi dòng và các dòng trống cuối;
    /// tối đa 300 ký tự và 6 dòng; được để trống. Null → `Validation("notice")`. Văn bản được lưu/trả NGUYÊN VĂN dạng chữ thuần (không HTML).
    /// </summary>
    public static string NormalizeNotice(string? raw, IGuildTextFilter? filter = null)
    {
        if (raw is null) throw new GameException(GameErrorCode.Validation, "notice");
        var unified = raw.Replace("\r\n", "\n", StringComparison.Ordinal).Replace('\r', '\n');
        var cleaned = ViText.ComposeNfc(StripInvalid(unified, keepNewline: true));
        var lines = cleaned.Split('\n').Select(l => l.TrimEnd()).ToList();
        while (lines.Count > 0 && lines[^1].Length == 0) lines.RemoveAt(lines.Count - 1);
        var s = string.Join('\n', lines);
        if (s.Length > Cfg.NoticeMaxLength) throw new GameException(GameErrorCode.GuildTextInvalid, "notice:length");
        if (s.Length > 0 && lines.Count > Cfg.NoticeMaxLines) throw new GameException(GameErrorCode.GuildTextInvalid, "notice:lines");
        if (s.Length > 0 && filter?.IsBlocked(Fold(s)) == true) throw new GameException(GameErrorCode.GuildTextInvalid, "notice:blocked");
        return s;
    }

    // ── Gập / khoá ───────────────────────────────────────────────────────────────────────

    /// <summary>`nameKey`: chữ thường → bỏ dấu (kể cả dấu tổ hợp) → `đ`→`d` → bỏ MỌI khoảng trắng.</summary>
    public static string Fold(string s)
    {
        var sb = new StringBuilder(s.Length);
        foreach (var c in ViText.FoldLower(s)) if (!char.IsWhiteSpace(c)) sb.Append(c);
        return sb.ToString();
    }

    /// <summary>Như <see cref="Fold"/> nhưng giữ khoảng trắng (đã gộp) để tách từ.</summary>
    public static string FoldKeepSpaces(string s) => CollapseSpaces(ViText.FoldLower(s));

    /// <summary>Khoá tìm kiếm Q1: bản gập chỉ còn `a–z0–9` (không còn ký tự đại diện của LIKE).</summary>
    public static string SearchKey(string? q)
    {
        if (string.IsNullOrWhiteSpace(q)) return "";
        var sb = new StringBuilder();
        foreach (var c in Fold(ViText.ComposeNfc(StripInvalid(q, keepNewline: false))))
            if (c is (>= 'a' and <= 'z') or (>= '0' and <= '9')) sb.Append(c);
        return sb.ToString();
    }

    // ── Hạ tầng ──────────────────────────────────────────────────────────────────────────

    /// <summary>
    /// Xoá ký tự loại Cc/Cf/Cs/Co/Cn (điều khiển, định dạng — gồm ký tự rộng 0 và đảo chiều bidi —, nửa cặp thay thế mồ côi, dùng riêng,
    /// chưa gán). Duyệt theo Rune nên chữ ngoài BMP hợp lệ (emoji) KHÔNG bị xoá lặng lẽ: chúng ở lại và bị bước kiểm ký tự bác bỏ.
    /// Với `keepNewline` (bảng tin) `\n` được giữ và các ký tự điều khiển khác (cả tab) bị xoá; ngược lại (tên, khẩu hiệu — một dòng) mọi
    /// ký tự khoảng trắng kể cả điều khiển (`\t`, `\n`, `\r`…) đổi thành `' '` TRƯỚC khi xoá, để "xuống dòng → khoảng trắng" thực sự xảy ra
    /// (nếu xoá Cc trước thì `\n` biến mất và hai từ dính nhau).
    /// </summary>
    internal static string StripInvalid(string s, bool keepNewline)
    {
        var sb = new StringBuilder(s.Length);
        var span = s.AsSpan();
        while (!span.IsEmpty)
        {
            var status = Rune.DecodeFromUtf16(span, out var rune, out var consumed);
            if (status == OperationStatus.Done)
            {
                if (keepNewline && rune.Value == '\n') sb.Append('\n');
                else if (!keepNewline && Rune.IsWhiteSpace(rune)) sb.Append(' ');
                else if (!IsStripped(Rune.GetUnicodeCategory(rune))) sb.Append(span[..consumed]);
            }
            // Dữ liệu sai (nửa cặp mồ côi) → bỏ qua phần đó.
            span = span[Math.Max(1, consumed)..];
        }
        return sb.ToString();
    }

    static bool IsStripped(UnicodeCategory c) =>
        c is UnicodeCategory.Control or UnicodeCategory.Format or UnicodeCategory.Surrogate
            or UnicodeCategory.PrivateUse or UnicodeCategory.OtherNotAssigned;

    /// <summary>Mọi `char.IsWhiteSpace` → `' '`; cắt hai đầu; gộp nhiều khoảng trắng thành một.</summary>
    static string CollapseSpaces(string s)
    {
        var sb = new StringBuilder(s.Length);
        var pendingSpace = false;
        foreach (var c in s)
        {
            if (char.IsWhiteSpace(c)) { pendingSpace = sb.Length > 0; continue; }
            if (pendingSpace) { sb.Append(' '); pendingSpace = false; }
            sb.Append(c);
        }
        return sb.ToString();
    }
}

/// <summary>
/// Chuẩn hoá chữ tiếng Việt không phụ thuộc ICU (dự án chạy InvariantGlobalization): NFC cho tổ hợp "chữ cái + dấu" của bộ chữ
/// Việt, và gập bỏ dấu. Chữ nằm ngoài bảng này đi qua nguyên trạng.
/// </summary>
internal static class ViText
{
    enum Mod { None, Breve, Circ, Horn }

    // (chữ gốc thường, bộ mũ/móc, chữ không dấu thanh, năm chữ có dấu thanh theo thứ tự: huyền sắc ngã hỏi nặng)
    static readonly (char Base, Mod Mod, char Plain, string Tones)[] Rows =
    [
        ('a', Mod.None, 'a', "àáãảạ"), ('a', Mod.Breve, 'ă', "ằắẵẳặ"), ('a', Mod.Circ, 'â', "ầấẫẩậ"),
        ('e', Mod.None, 'e', "èéẽẻẹ"), ('e', Mod.Circ, 'ê', "ềếễểệ"),
        ('i', Mod.None, 'i', "ìíĩỉị"),
        ('o', Mod.None, 'o', "òóõỏọ"), ('o', Mod.Circ, 'ô', "ồốỗổộ"), ('o', Mod.Horn, 'ơ', "ờớỡởợ"),
        ('u', Mod.None, 'u', "ùúũủụ"), ('u', Mod.Horn, 'ư', "ừứữửự"),
        ('y', Mod.None, 'y', "ỳýỹỷỵ"),
    ];

    // Dấu tổ hợp → (loại, giá trị): thanh 1..5 = huyền, sắc, ngã, hỏi, nặng.
    static bool TryMark(char c, out int tone, out Mod mod)
    {
        tone = 0; mod = Mod.None;
        switch (c)
        {
            case '̀': tone = 1; return true;
            case '́': tone = 2; return true;
            case '̃': tone = 3; return true;
            case '̉': tone = 4; return true;
            case '̣': tone = 5; return true;
            case '̆': mod = Mod.Breve; return true;
            case '̂': mod = Mod.Circ; return true;
            case '̛': mod = Mod.Horn; return true;
            default: return false;
        }
    }

    static readonly Dictionary<(char Base, Mod Mod, int Tone, bool Upper), char> Compose = [];
    static readonly Dictionary<char, (char Base, Mod Mod, int Tone, bool Upper)> Decompose = [];
    static readonly Dictionary<char, char> ToAscii = [];

    /// <summary>134 chữ tiếng Việt dựng sẵn (67 thường + 67 hoa, gồm cả `đ`/`Đ` và các chữ không dấu thanh ă â ê ô ơ ư).</summary>
    public static readonly IReadOnlyList<char> PrecomposedLetters;

    static ViText()
    {
        var all = new List<char>();
        void Register(char baseLetter, Mod mod, int tone, char lower)
        {
            foreach (var upper in new[] { false, true })
            {
                var ch = upper ? char.ToUpperInvariant(lower) : lower;
                Compose[(baseLetter, mod, tone, upper)] = ch;
                Decompose[ch] = (baseLetter, mod, tone, upper);
                ToAscii[ch] = upper ? char.ToUpperInvariant(baseLetter) : baseLetter;
                if (mod != Mod.None || tone != 0) all.Add(ch);
            }
        }
        foreach (var (b, m, plain, tones) in Rows)
        {
            if (m != Mod.None) Register(b, m, 0, plain);
            for (var i = 0; i < 5; i++) Register(b, m, i + 1, tones[i]);
        }
        // `đ` không có phân rã chuẩn: chỉ cần gập.
        ToAscii['đ'] = 'd'; ToAscii['Đ'] = 'D';
        all.Add('đ'); all.Add('Đ');
        PrecomposedLetters = all;
    }

    /// <summary>Gộp "chữ cái + dấu tổ hợp" (mọi thứ tự của dấu) thành chữ dựng sẵn khi hợp lệ; còn lại giữ nguyên.</summary>
    public static string ComposeNfc(string s)
    {
        var sb = new StringBuilder(s.Length);
        for (var i = 0; i < s.Length; i++)
        {
            var c = s[i];
            var j = i + 1;
            while (j < s.Length && TryMark(s[j], out _, out _)) j++;
            if (j == i + 1) { sb.Append(c); continue; }

            (char Base, Mod Mod, int Tone, bool Upper) start;
            if (Decompose.TryGetValue(c, out var d)) start = d;
            else if (char.ToLowerInvariant(c) is 'a' or 'e' or 'i' or 'o' or 'u' or 'y')
                start = (char.ToLowerInvariant(c), Mod.None, 0, char.IsUpper(c));
            else { sb.Append(s, i, j - i); i = j - 1; continue; }

            var (baseLetter, mod, tone, upper) = start;
            var ok = true;
            for (var k = i + 1; k < j && ok; k++)
            {
                TryMark(s[k], out var t, out var m);
                if (t != 0) { if (tone != 0) ok = false; else tone = t; }
                else { if (mod != Mod.None) ok = false; else mod = m; }
            }
            if (ok && Compose.TryGetValue((baseLetter, mod, tone, upper), out var composed)) sb.Append(composed);
            else sb.Append(s, i, j - i);
            i = j - 1;
        }
        return sb.ToString();
    }

    /// <summary>Chữ thường + bỏ dấu (dựng sẵn lẫn tổ hợp) + `đ`→`d`.</summary>
    public static string FoldLower(string s)
    {
        var sb = new StringBuilder(s.Length);
        foreach (var raw in s)
        {
            var c = ToAscii.TryGetValue(raw, out var a) ? a : raw;
            if (char.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(char.ToLowerInvariant(c));
        }
        return sb.ToString();
    }
}

using TramCongHuong.Game;

namespace TramCongHuong.Api.Guild;

/// <summary>
/// Blocklist cấu hình được không cần deploy mã (<c>Guild:Blocklist: []</c>, mặc định rỗng): mỗi mục được gập như
/// <see cref="GuildText.Fold"/> (chữ thường, bỏ dấu, bỏ khoảng trắng); nội dung bị chặn khi bản gập CHỨA một mục.
/// </summary>
public sealed class ConfiguredGuildTextFilter : IGuildTextFilter
{
    private readonly string[] _entries;

    public ConfiguredGuildTextFilter(IConfiguration config)
    {
        _entries = (config.GetSection("Guild:Blocklist").Get<string[]>() ?? [])
            .Select(GuildText.Fold).Where(e => e.Length > 0).Distinct().ToArray();
    }

    public bool IsBlocked(string folded) => _entries.Any(e => folded.Contains(e, StringComparison.Ordinal));
}

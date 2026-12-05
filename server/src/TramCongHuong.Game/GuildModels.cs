using System.Text.Json;

namespace TramCongHuong.Game;

// Kiểu miền của Bang Hội (docs/DAC-TA-BANG-HOI.md 4.3). Ra JSON dạng chuỗi camelCase (EngineJson); lưu DB cũng camelCase.

public enum GuildRole { Leader, Officer, Member }

public enum GuildLogKind
{
    Created, Joined, Left, Kicked, Promoted, Demoted, LeaderTransferred, NoticeEdited, SettingsChanged, Donated, LevelUp,
    BossDefeated, BossSpawned,
}

public enum GuildClaimSource { BossKill }

/// <summary>Hành động có kiểm quyền theo vai trò (ma trận 2.6); `Detail` của `guildForbidden` là tên hành động ở <see cref="GuildRules.ActionName"/>.</summary>
public enum GuildAction { Notice, Open, Settings, Kick, Promote, Demote, Transfer, Disband }

/// <summary>Chuyển enum ↔ chuỗi camelCase lưu trong DB / ghi nhật ký.</summary>
public static class GuildNames
{
    public static string Camel<T>(T value) where T : struct, Enum => JsonNamingPolicy.CamelCase.ConvertName(value.ToString());

    public static GuildRole ParseRole(string s) => s switch
    {
        "leader" => GuildRole.Leader,
        "officer" => GuildRole.Officer,
        "member" => GuildRole.Member,
        _ => throw new ArgumentException($"Vai trò lạ: {s}", nameof(s)),
    };

    public static GuildLogKind ParseLogKind(string s) => Enum.GetValues<GuildLogKind>().First(k => Camel(k) == s);

    public static Content.GuildDonationTier ParseTier(string s) => Enum.GetValues<Content.GuildDonationTier>().First(t => Camel(t) == s);
}

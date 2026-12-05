using TramCongHuong.Content;

namespace TramCongHuong.Game;

/// <summary>Cộng/trừ tài nguyên cho thao tác bang (docs/DAC-TA-BANG-HOI.md 3.5). Hàm THUẦN: trả hồ sơ mới, không đụng ClaimedTx/RecentRunTx.</summary>
public static class GuildEconomy
{
    const int MaxResource = 999_999_999;

    /// <summary>Cộng ĐV/HL (kẹp 999.999.999 như <see cref="Rewards"/>); số âm coi như 0.</summary>
    public static Profile Credit(Profile profile, int materials, int tokens)
    {
        var p = ProfileJson.Clone(profile);
        p.Resources.Materials = (int)Math.Min(MaxResource, (long)p.Resources.Materials + Math.Max(0, materials));
        p.Resources.Tokens = (int)Math.Min(MaxResource, (long)p.Resources.Tokens + Math.Max(0, tokens));
        return p;
    }

    /// <summary>Trừ ĐV. Ném <see cref="GameErrorCode.NotEnoughMaterials"/> khi thiếu.</summary>
    public static Profile Spend(Profile profile, int materials)
    {
        if (materials < 0) throw new ArgumentOutOfRangeException(nameof(materials));
        if (profile.Resources.Materials < materials) throw new GameException(GameErrorCode.NotEnoughMaterials);
        var p = ProfileJson.Clone(profile);
        p.Resources.Materials -= materials;
        return p;
    }

    /// <summary>Số dư CH sau khi cộng, kẹp theo cột `guild_players.contribution` (≤ 999.999.999).</summary>
    public static int AddContribution(int balance, int amount) => (int)Math.Min(MaxResource, (long)balance + Math.Max(0, amount));
}

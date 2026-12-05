using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

public sealed record ProfileLoadResult(Profile Profile, bool Recovered, int? MigratedFromVersion);

public static class ProfileFactory
{
    /// <summary>Đội mặc định: de_chan slot 1, tia_noi slot 3, va_mach slot 5.</summary>
    internal static string?[] DefaultTeam() => [null, "de_chan", null, "tia_noi", null, "va_mach"];

    /// <summary>Hồ sơ mới: version 4; chưa chọn phe (faction null), onboarding `common`; sở hữu 3 nhân vật khởi đầu cấp 1; đội campaign/arena: de_chan slot 1, tia_noi slot 3,
    /// va_mach slot 5; policies reserve; tutorial `battle`; settings mặc định; arena.rating = Balance.Arena.StartRating;
    /// resources = Balance.StartingResources; nextRunSeq = 1.</summary>
    public static Profile CreateDefault()
    {
        var p = new Profile
        {
            Version = Profile.CurrentVersion,
            Resources = new Resources
            {
                Materials = GameContent.Balance.StartingResources.Materials,
                Tokens = GameContent.Balance.StartingResources.Tokens,
            },
            Formations = new Formations { Campaign = DefaultTeam(), Arena = DefaultTeam() },
            Policies = new Policies { Campaign = PolicyId.Reserve, Arena = PolicyId.Reserve },
            Arena = new ArenaRecord { Rating = GameContent.Balance.Arena.StartRating },
            NextRunSeq = 1,
            Tutorial = TutorialStep.Battle,
            Faction = null,
            Onboarding = OnboardingStep.Common,
            Settings = new Settings(),
        };
        foreach (var id in ContentIds.StarterHeroes) p.Roster[id] = new RosterEntry { Level = 1 };
        return p;
    }
}

public static class ProfileJson
{
    public static string Serialize(Profile profile) => System.Text.Json.JsonSerializer.Serialize(profile, EngineJson.Options);

    /// <summary>Sao chép sâu.</summary>
    public static Profile Clone(Profile profile)
        => System.Text.Json.JsonSerializer.Deserialize<Profile>(Serialize(profile), EngineJson.Options)!;
}

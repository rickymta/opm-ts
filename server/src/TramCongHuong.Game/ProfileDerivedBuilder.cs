using TramCongHuong.Content;

namespace TramCongHuong.Game;

public static class ProfileDerivedBuilder
{
    /// <summary>`utcNow` là giờ server của lệnh (CommandContext.Now): không có "giờ ngầm".</summary>
    public static ProfileDerived Build(Profile profile, DateTime utcNow)
    {
        var levelUp = new Dictionary<string, LevelUpInfo>();
        foreach (var id in profile.Roster.Keys)
            levelUp[id] = Roster.GetLevelUpInfo(profile, id);
        return new ProfileDerived
        {
            UnlockedZoneIds = Progression.UnlockedZoneIds(profile),
            UnlockedStageIds = Progression.UnlockedStageIds(profile),
            NextStageId = Progression.NextStageId(profile),
            CampaignComplete = Progression.IsCampaignComplete(profile),
            CampaignProgress = Progression.CampaignProgress(profile),
            AvailableContractIds = Progression.AvailableContractIds(profile),
            UnlockedChallengeIds = Progression.UnlockedChallengeIds(profile),
            ArenaUnlocked = Progression.IsArenaUnlocked(profile),
            Ladder = ArenaLadder.Build(profile),
            LevelUp = levelUp,
            TeamPower = new TeamPower(
                Roster.TeamPower(profile, profile.Formations.Campaign),
                Roster.TeamPower(profile, profile.Formations.Arena)),
            Supply = Supply.Derive(profile, utcNow),
        };
    }
}

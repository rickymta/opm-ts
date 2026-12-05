using TramCongHuong.Content;

namespace TramCongHuong.Game;

public static class Progression
{
    public const string ArenaUnlockStageId = "z1s2";

    public static bool IsStageCleared(Profile profile, string stageId)
        => profile.Stages.TryGetValue(stageId, out var s) && s.Clears > 0;

    /// <summary>Màn đầu luôn mở; màn sau mở khi màn liền trước (theo thứ tự chiến dịch) đã qua.</summary>
    public static bool IsStageUnlocked(Profile profile, string stageId)
    {
        for (int i = 0; i < GameContent.Stages.Count; i++)
        {
            if (GameContent.Stages[i].Id != stageId) continue;
            return i == 0 || IsStageCleared(profile, GameContent.Stages[i - 1].Id);
        }
        return false;
    }

    public static IReadOnlyList<string> UnlockedStageIds(Profile profile)
        => GameContent.Stages.Where(s => IsStageUnlocked(profile, s.Id)).Select(s => s.Id).ToList();

    public static IReadOnlyList<string> UnlockedZoneIds(Profile profile)
        => GameContent.Zones.Where(z => z.StageIds.Count > 0 && IsStageUnlocked(profile, z.StageIds[0])).Select(z => z.Id).ToList();

    /// <summary>Màn chưa qua đầu tiên đã mở; null khi đã hoàn thành chiến dịch.</summary>
    public static string? NextStageId(Profile profile)
        => GameContent.Stages.FirstOrDefault(s => !IsStageCleared(profile, s.Id) && IsStageUnlocked(profile, s.Id))?.Id;

    public static bool IsCampaignComplete(Profile profile) => GameContent.Stages.All(s => IsStageCleared(profile, s.Id));

    public static CampaignProgress CampaignProgress(Profile profile)
        => new(GameContent.Stages.Count(s => IsStageCleared(profile, s.Id)), GameContent.Stages.Count);

    /// <summary>Hợp đồng đủ điều kiện xuất hiện (RequiresStageId null hoặc đã qua) và CHƯA ký.</summary>
    public static IReadOnlyList<string> AvailableContractIds(Profile profile)
        => GameContent.Contracts
            .Where(c => !profile.Contracts.Contains(c.Id) && (c.RequiresStageId is null || IsStageCleared(profile, c.RequiresStageId)))
            .Select(c => c.Id).ToList();

    public static bool IsChallengeUnlocked(Profile profile, string challengeId)
        => GameContent.ChallengeById.TryGetValue(challengeId, out var c)
           && (c.RequiresStageId is null || IsStageCleared(profile, c.RequiresStageId));

    public static IReadOnlyList<string> UnlockedChallengeIds(Profile profile)
        => GameContent.Challenges.Where(c => IsChallengeUnlocked(profile, c.Id)).Select(c => c.Id).ToList();

    public static bool IsArenaUnlocked(Profile profile) => IsStageCleared(profile, ArenaUnlockStageId);
}

namespace TramCongHuong.Game;

public static class Tutorial
{
    /// <summary>reward → recruit (→ levelUp ngay nếu đội campaign đã có `canh_vit`).</summary>
    public static Profile RewardSeen(Profile profile)
    {
        if (profile.Tutorial != TutorialStep.Reward) return profile;
        var p = With(profile, TutorialStep.Recruit);
        Formation.TutorialOnCampaignTeam(p); // đội campaign đã có Cánh Vít sẵn → sang thẳng bước nâng cấp
        return p;
    }

    /// <summary>
    /// Bỏ qua hướng dẫn: tutorial → done; phần mở đầu → `done` nếu đã có phe, ngược lại `faction` (vẫn được nhắc chọn phe,
    /// không chặn chơi). Đã ở đúng trạng thái đó thì trả lại chính hồ sơ đầu vào.
    /// </summary>
    public static Profile Skip(Profile profile)
    {
        var onboarding = profile.Faction is null ? OnboardingStep.Faction : OnboardingStep.Done;
        if (profile.Tutorial == TutorialStep.Done && profile.Onboarding == onboarding) return profile;
        var p = With(profile, TutorialStep.Done);
        p.Onboarding = onboarding;
        return p;
    }

    static Profile With(Profile profile, TutorialStep step)
    {
        var p = ProfileJson.Clone(profile);
        p.Tutorial = step;
        return p;
    }

    /// <summary>Chuyển bước tại chỗ (trên hồ sơ đã sao chép) khi đang ở đúng bước `from`.</summary>
    internal static void AdvanceInPlace(Profile p, TutorialStep from, TutorialStep to)
    {
        if (p.Tutorial == from) p.Tutorial = to;
    }
}

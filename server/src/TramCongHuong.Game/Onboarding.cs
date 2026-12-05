namespace TramCongHuong.Game;

/// <summary>
/// Phần mở đầu của tân thủ (trước chuỗi <see cref="TutorialStep"/>): common → faction → mentor → done.
///  common   người hướng dẫn chung đang giới thiệu; chưa tới bước chọn phe
///  faction  đang ở bước chọn phe; CHƯA có phe nào được lưu
///  mentor   đã lưu phe; người hướng dẫn của phe tiếp quản
///  done     xong phần mở đầu
/// Mọi lệnh idempotent: gọi ở bước không khớp thì trả lại CHÍNH hồ sơ đầu vào (không đổi gì). Không có lệnh đổi phe —
/// chỉ đặt lại hồ sơ mới chọn lại được. Phe không ảnh hưởng luật trận, thưởng hay mở khoá.
/// </summary>
public static class Onboarding
{
    /// <summary>common → faction.</summary>
    public static Profile CommonSeen(Profile profile)
    {
        if (profile.Onboarding != OnboardingStep.Common) return profile;
        var p = ProfileJson.Clone(profile);
        p.Onboarding = OnboardingStep.Faction;
        return p;
    }

    /// <summary>
    /// Lưu phe (chỉ khi chưa có) và chuyển sang `mentor`. Gửi lại đúng phe đã lưu → không đổi gì.
    /// Phe khác phe đã lưu → ném <see cref="GameErrorCode.FactionAlreadyChosen"/>.
    /// </summary>
    public static Profile ChooseFaction(Profile profile, FactionId faction)
    {
        if (!Enum.IsDefined(faction)) throw new GameException(GameErrorCode.Validation, "faction");
        if (profile.Faction == faction) return profile;
        if (profile.Faction is not null) throw new GameException(GameErrorCode.FactionAlreadyChosen);
        var p = ProfileJson.Clone(profile);
        p.Faction = faction;
        p.Onboarding = OnboardingStep.Mentor;
        return p;
    }

    /// <summary>mentor → done.</summary>
    public static Profile MentorSeen(Profile profile)
    {
        if (profile.Onboarding != OnboardingStep.Mentor) return profile;
        var p = ProfileJson.Clone(profile);
        p.Onboarding = OnboardingStep.Done;
        return p;
    }

    /// <summary>Hồ sơ đã có tiến độ: đã qua ít nhất một màn, hoặc chuỗi hướng dẫn đã rời bước `battle`.</summary>
    public static bool HasProgress(Profile profile) =>
        profile.Tutorial != TutorialStep.Battle || profile.Stages.Values.Any(static s => s.Clears > 0);

    /// <summary>
    /// Mốc mở đầu NHẤT QUÁN với phe và tiến độ của hồ sơ (dùng khi đọc hồ sơ: migrate v2 → v3 và sanitize).
    ///  - Chưa có phe: chỉ `common`/`faction` là hợp lệ. Mốc thiếu/lạ, hoặc `mentor`/`done` (không thể có khi chưa lưu phe)
    ///    → `faction` nếu hồ sơ đã có tiến độ (được nhắc chọn phe, không chặn chơi), ngược lại `common`.
    ///  - Đã có phe: chỉ `mentor`/`done` là hợp lệ. Mốc thiếu/lạ, hoặc `common`/`faction` → `mentor`.
    /// </summary>
    internal static OnboardingStep Normalize(Profile profile, OnboardingStep? stored)
    {
        if (profile.Faction is null)
            return stored is OnboardingStep.Common or OnboardingStep.Faction
                ? stored.Value
                : HasProgress(profile) ? OnboardingStep.Faction : OnboardingStep.Common;
        return stored is OnboardingStep.Mentor or OnboardingStep.Done ? stored.Value : OnboardingStep.Mentor;
    }
}

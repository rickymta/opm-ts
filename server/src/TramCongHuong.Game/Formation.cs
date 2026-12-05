using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

public static class Formation
{
    /// <summary>Trả MỌI lỗi (không trùng mã): invalidSlot (mảng không đủ 6 phần tử), notOwned (id lạ hoặc chưa sở hữu),
    /// duplicateHero, tooManyUnits (&gt; maxUnits), emptyTeam, slotBlocked (có nhân vật ở slot bị chặn).</summary>
    public static IReadOnlyList<FormationErrorCode> Validate(Profile profile, IReadOnlyList<string?>? slots, int maxUnits, IReadOnlyCollection<int>? blockedSlots = null)
    {
        if (slots is null || slots.Count != 6) return [FormationErrorCode.InvalidSlot];
        var codes = new List<FormationErrorCode>();
        var seen = new HashSet<string>();
        bool notOwned = false, dup = false, blocked = false;
        int count = 0;
        for (int i = 0; i < 6; i++)
        {
            var id = slots[i];
            if (id is null) continue;
            count++;
            if (!profile.Roster.ContainsKey(id) || !GameContent.HeroById.ContainsKey(id)) notOwned = true;
            if (!seen.Add(id)) dup = true;
            if (blockedSlots is not null && blockedSlots.Contains(i)) blocked = true;
        }
        if (notOwned) codes.Add(FormationErrorCode.NotOwned);
        if (dup) codes.Add(FormationErrorCode.DuplicateHero);
        if (count > maxUnits) codes.Add(FormationErrorCode.TooManyUnits);
        if (count == 0) codes.Add(FormationErrorCode.EmptyTeam);
        if (blocked) codes.Add(FormationErrorCode.SlotBlocked);
        return codes;
    }

    public static int MaxUnits(FormationKind kind)
        => kind == FormationKind.Campaign ? GameContent.Balance.Campaign.MaxAllyUnits : GameContent.Balance.Arena.MaxAllyUnits;

    /// <summary>Lưu đội hình (đã kiểm). Ném FormationInvalid kèm FormationCodes. Chuyển bước hướng dẫn recruit → levelUp
    /// khi đội campaign có `canh_vit`.</summary>
    public static Profile Set(Profile profile, FormationKind kind, IReadOnlyList<string?>? slots)
    {
        var codes = Validate(profile, slots, MaxUnits(kind));
        if (codes.Count > 0) throw new GameException(GameErrorCode.FormationInvalid, string.Join(",", codes), codes);
        var p = ProfileJson.Clone(profile);
        SaveInPlace(p, kind, slots!);
        return p;
    }

    internal static void SaveInPlace(Profile p, FormationKind kind, IReadOnlyList<string?> slots)
    {
        var arr = slots.ToArray();
        if (kind == FormationKind.Campaign) p.Formations.Campaign = arr; else p.Formations.Arena = arr;
        if (kind == FormationKind.Campaign) TutorialOnCampaignTeam(p);
    }

    /// <summary>recruit → levelUp khi đội campaign đang lưu có canh_vit.</summary>
    internal static void TutorialOnCampaignTeam(Profile p)
    {
        if (Array.IndexOf(p.Formations.Campaign, "canh_vit") >= 0)
            Tutorial.AdvanceInPlace(p, TutorialStep.Recruit, TutorialStep.LevelUp);
    }

    public static Profile SetPolicy(Profile profile, FormationKind kind, PolicyId policy)
    {
        var p = ProfileJson.Clone(profile);
        if (kind == FormationKind.Campaign) p.Policies.Campaign = policy; else p.Policies.Arena = policy;
        return p;
    }
}

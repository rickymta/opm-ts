using TramCongHuong.Content;

namespace TramCongHuong.Game;

public static class Roster
{
    public static LevelUpInfo GetLevelUpInfo(Profile profile, string heroId)
    {
        if (!profile.Roster.TryGetValue(heroId, out var entry)) throw new GameException(GameErrorCode.NotOwned, heroId);
        var b = GameContent.Balance;
        if (entry.Level >= b.MaxLevel) return new LevelUpInfo(null, false, LevelUpBlock.MaxLevel);
        int cost = b.LevelUpCost[entry.Level];
        if (profile.Resources.Materials < cost) return new LevelUpInfo(cost, false, LevelUpBlock.NotEnoughMaterials);
        return new LevelUpInfo(cost, true, null);
    }

    /// <summary>Nâng một cấp, trừ Vật Liệu. Ném NotOwned | MaxLevel | NotEnoughMaterials. Chuyển bước hướng dẫn levelUp → nextBattle.</summary>
    public static Profile LevelUp(Profile profile, string heroId)
    {
        var info = GetLevelUpInfo(profile, heroId);
        if (!info.Ok)
            throw new GameException(info.Reason == LevelUpBlock.MaxLevel ? GameErrorCode.MaxLevel : GameErrorCode.NotEnoughMaterials, heroId);
        var p = ProfileJson.Clone(profile);
        p.Resources.Materials -= info.Cost!.Value;
        p.Roster[heroId].Level += 1;
        Tutorial.AdvanceInPlace(p, TutorialStep.LevelUp, TutorialStep.NextBattle);
        return p;
    }

    /// <summary>Ký hợp đồng: trừ thẻ + mở hero + ghi `contract:&lt;id&gt;` trong một hồ sơ mới.
    /// Ném NotFound | AlreadySigned | Locked | NotEnoughTokens.</summary>
    public static Profile SignContract(Profile profile, string contractId)
    {
        if (!GameContent.ContractById.TryGetValue(contractId, out var c)) throw new GameException(GameErrorCode.NotFound, contractId);
        if (profile.Contracts.Contains(contractId)) throw new GameException(GameErrorCode.AlreadySigned, contractId);
        if (c.RequiresStageId is not null && !Progression.IsStageCleared(profile, c.RequiresStageId))
            throw new GameException(GameErrorCode.Locked, contractId);
        if (profile.Resources.Tokens < c.CostTokens) throw new GameException(GameErrorCode.NotEnoughTokens, contractId);
        var p = ProfileJson.Clone(profile);
        p.Resources.Tokens -= c.CostTokens;
        if (!p.Roster.ContainsKey(c.HeroId)) p.Roster[c.HeroId] = new RosterEntry { Level = 1 };
        p.Contracts.Add(contractId);
        var tx = $"contract:{contractId}";
        if (!p.ClaimedTx.Contains(tx)) p.ClaimedTx.Add(tx);
        return p;
    }

    /// <summary>Sức mạnh đội = Σ round(hp×0.2 + atk×2 + def×1.2 + spd×0.5) theo chỉ số ở cấp hiện tại.</summary>
    public static int TeamPower(Profile profile, IReadOnlyList<string?> slots)
    {
        int total = 0;
        foreach (var id in slots)
        {
            if (id is null || !profile.Roster.TryGetValue(id, out var entry) || !GameContent.HeroById.TryGetValue(id, out var h)) continue;
            var s = GameContent.StatsAtLevel(h.BaseStats, entry.Level, GameContent.Balance.HeroGrowthPctPerLevel);
            total += (int)Math.Round(s.Hp * 0.2 + s.Atk * 2 + s.Def * 1.2 + s.Spd * 0.5, MidpointRounding.AwayFromZero);
        }
        return total;
    }
}

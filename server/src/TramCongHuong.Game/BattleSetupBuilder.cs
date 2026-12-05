using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

/// <summary>Kết quả chuẩn bị một lượt chơi: hồ sơ đã lưu đội hình/chính sách của chế độ + đã cấp runId, và setup cho engine.</summary>
public sealed record BattleStartPlan(Profile Profile, string RunId, BattleSetup Setup);

public static class BattleSetupBuilder
{
    /// <summary>Kiểm mở khoá (Locked), nội dung tồn tại (NotFound), đội hình theo chế độ (FormationInvalid: stage ≤ 6,
    /// challenge ≤ MaxAllyUnits + slot thiết bị bị chặn, arena ≤ 3). Cấp runId `r&lt;NextRunSeq&gt;` (tăng bộ đếm), lưu
    /// đội hình/chính sách (stage &amp; challenge → campaign, arena → arena), áp chuyển bước hướng dẫn recruit → levelUp nếu
    /// đội campaign có `canh_vit`, rồi dựng BattleSetup (seed = Rng.HashSeed(seedSalt + ":" + runId)).</summary>
    public static BattleStartPlan Start(Profile profile, BattleMode mode, string contentId, IReadOnlyList<string?>? slots, PolicyId policy, string seedSalt)
    {
        int maxUnits;
        int[]? blocked = null;
        switch (mode)
        {
            case BattleMode.Stage:
                if (!GameContent.StageById.ContainsKey(contentId)) throw new GameException(GameErrorCode.NotFound, contentId);
                if (!Progression.IsStageUnlocked(profile, contentId)) throw new GameException(GameErrorCode.Locked, contentId);
                maxUnits = Formation.MaxUnits(FormationKind.Campaign);
                break;
            case BattleMode.Challenge:
                if (!GameContent.ChallengeById.TryGetValue(contentId, out var ch)) throw new GameException(GameErrorCode.NotFound, contentId);
                if (!Progression.IsChallengeUnlocked(profile, contentId)) throw new GameException(GameErrorCode.Locked, contentId);
                maxUnits = ch.MaxAllyUnits;
                if (ch.Device?.EnemyId is not null) blocked = [ch.Device.Slot];
                break;
            case BattleMode.Arena:
                if (!GameContent.ArenaBotById.ContainsKey(contentId)) throw new GameException(GameErrorCode.NotFound, contentId);
                if (!Progression.IsArenaUnlocked(profile)) throw new GameException(GameErrorCode.Locked, contentId);
                maxUnits = Formation.MaxUnits(FormationKind.Arena);
                break;
            default:
                throw new GameException(GameErrorCode.NotFound, contentId);
        }

        var codes = Formation.Validate(profile, slots, maxUnits, blocked);
        if (codes.Count > 0) throw new GameException(GameErrorCode.FormationInvalid, string.Join(",", codes), codes);

        var p = ProfileJson.Clone(profile);
        var runId = $"r{p.NextRunSeq}";
        p.NextRunSeq += 1;
        var kind = mode == BattleMode.Arena ? FormationKind.Arena : FormationKind.Campaign;
        if (kind == FormationKind.Arena) { p.Formations.Arena = slots!.ToArray(); p.Policies.Arena = policy; }
        else { p.Formations.Campaign = slots!.ToArray(); p.Policies.Campaign = policy; }
        Formation.TutorialOnCampaignTeam(p);

        var seed = Rng.HashSeed(seedSalt + ":" + runId);
        var setup = Build(p, mode, contentId, slots!, policy, seed);
        return new BattleStartPlan(p, runId, setup);
    }

    /// <summary>Dựng setup thuần (không kiểm mở khoá) — dùng cho mô phỏng cân bằng.</summary>
    public static BattleSetup Build(Profile profile, BattleMode mode, string contentId, IReadOnlyList<string?> slots, PolicyId policy, uint seed)
    {
        var ally = AllyTeam(profile, slots, policy);
        var allies = ally.Units.ToList();
        int maxAlly;
        EnemySetup enemy;
        Dictionary<string, UnitTemplate>? summons = null;
        ObjectiveDef? objective = null;

        switch (mode)
        {
            case BattleMode.Stage:
            {
                var s = GameContent.StageById.TryGetValue(contentId, out var sd) ? sd : throw new ArgumentException($"Màn không tồn tại: {contentId}", nameof(contentId));
                maxAlly = GameContent.Balance.Campaign.MaxAllyUnits;
                enemy = new EnemySetup { Waves = Waves(s.Waves), Policy = s.EnemyPolicy, Ai = s.EnemyAi };
                summons = Summons(s.Summons);
                break;
            }
            case BattleMode.Challenge:
            {
                var c = GameContent.ChallengeById.TryGetValue(contentId, out var cd) ? cd : throw new ArgumentException($"Thử thách không tồn tại: {contentId}", nameof(contentId));
                maxAlly = c.MaxAllyUnits;
                enemy = new EnemySetup { Waves = Waves(c.Waves), Policy = c.EnemyPolicy, Ai = c.EnemyAi };
                summons = Summons(c.Summons);
                objective = c.Objective;
                if (c.Device?.EnemyId is { } deviceId)
                    allies.Add(UnitPlacement.From(GameContent.BuildEnemyTemplate(deviceId, c.Device.Level), c.Device.Slot));
                break;
            }
            case BattleMode.Arena:
            {
                var b = GameContent.ArenaBotById.TryGetValue(contentId, out var bd) ? bd : throw new ArgumentException($"Bot không tồn tại: {contentId}", nameof(contentId));
                maxAlly = GameContent.Balance.Arena.MaxAllyUnits;
                var wave = b.Team.Select(m => UnitPlacement.From(GameContent.BuildHeroTemplate(m.HeroId, m.Level), m.Slot)).ToList();
                enemy = new EnemySetup { Waves = [wave], Policy = b.Policy, Ai = b.Ai };
                break;
            }
            default:
                throw new ArgumentOutOfRangeException(nameof(mode));
        }

        return new BattleSetup
        {
            Seed = seed,
            Ally = ally with { Units = allies },
            Enemy = enemy,
            SummonTemplates = summons,
            Rules = GameContent.Balance.Rules with { MaxAllyUnits = maxAlly },
            Objective = objective,
        };
    }

    /// <summary>Phe ta từ hồ sơ: mỗi nhân vật ở slot theo cấp trong hồ sơ, AI Cân bằng. Dùng chung cho trận thường và boss bang (không đổi hành vi).</summary>
    internal static TeamSetup AllyTeam(Profile profile, IReadOnlyList<string?> slots, PolicyId policy)
    {
        var members = new List<(string HeroId, int Level, int Slot)>();
        for (int slot = 0; slot < slots.Count; slot++)
        {
            var id = slots[slot];
            if (id is null) continue;
            members.Add((id, profile.Roster.TryGetValue(id, out var e) ? e.Level : 1, slot));
        }
        return AllyTeam(members, policy);
    }

    /// <summary>Phe ta từ danh sách (nhân vật, cấp, slot) — tái dựng từ ảnh chụp đội hình của một lượt boss đã lưu.</summary>
    internal static TeamSetup AllyTeam(IEnumerable<(string HeroId, int Level, int Slot)> members, PolicyId policy) => new()
    {
        Units = members.Select(m => UnitPlacement.From(GameContent.BuildHeroTemplate(m.HeroId, m.Level), m.Slot)).ToList(),
        Policy = policy,
        Ai = new AiProfile(AiStyle.Balanced),
    };

    static IReadOnlyList<IReadOnlyList<UnitPlacement>> Waves(IReadOnlyList<IReadOnlyList<EnemyPlacement>> waves)
        => waves.Select(w => (IReadOnlyList<UnitPlacement>)w
            .Select(u => UnitPlacement.From(GameContent.BuildEnemyTemplate(u.EnemyId, u.Level), u.Slot)).ToList()).ToList();

    static Dictionary<string, UnitTemplate>? Summons(IReadOnlyList<SummonRef> refs)
    {
        var d = new Dictionary<string, UnitTemplate>();
        foreach (var r in refs)
            if (r.EnemyId is { } id) d[id] = GameContent.BuildEnemyTemplate(id, r.Level);
        return d;
    }
}

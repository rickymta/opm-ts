using System.Text;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests.Balance;

/// <summary>
/// Người chơi "tự động" đi qua game bằng CHÍNH các hàm miền mà server dùng (BattleSetupBuilder.Start →
/// BattleEngine.RunAutoBattle với AI balanced → BattleRecorder.Record → Roster/Formation/Tutorial).
/// Tất định: seed trận băm từ runId. Chiến lược: đưa nhân vật mới mở vào đội, ký hợp đồng khi đủ thẻ, dùng hết
/// Vật Liệu nâng cấp đều (cấp thấp nhất trước), thua thì chơi lại màn đã qua cao nhất để lấy thưởng chơi lại.
/// </summary>
public sealed class JourneySimulator
{
    public sealed record StageRow(string StageId, int Attempts, int Replays, string TeamLevels, int Rounds, BattleEndReason Reason, double AllyScore, int UnitsLost);

    /// <summary>Thứ tự ưu tiên vào đội (lấy tối đa theo giới hạn của chế độ).</summary>
    public static readonly string[] CampaignPriority = ["de_chan", "va_mach", "tia_noi", "canh_vit", "diem_neo", "khoan_tang", "do_song", "mu_suong"];
    public static readonly string[] ArenaPriority = ["tia_noi", "khoan_tang", "va_mach", "de_chan", "canh_vit"];

    /// <summary>Slot ưa thích của từng nhân vật (tank tuyến trước, bắn xa tuyến sau).</summary>
    private static readonly Dictionary<string, int[]> PreferredSlots = new()
    {
        ["de_chan"] = [1, 0, 2], ["diem_neo"] = [0, 2, 1], ["canh_vit"] = [2, 0, 1, 3, 4, 5],
        ["tia_noi"] = [3, 4, 5, 0, 2], ["va_mach"] = [4, 5, 3, 0, 2], ["do_song"] = [5, 3, 4, 2, 0],
        ["mu_suong"] = [3, 5, 4, 2, 0], ["khoan_tang"] = [5, 3, 4, 2, 0],
    };

    public Profile Profile { get; private set; } = ProfileFactory.CreateDefault();
    public List<StageRow> Rows { get; } = [];
    public int TotalReplays { get; private set; }
    public IReadOnlyList<string> Priority { get; init; } = CampaignPriority;
    public bool SignContracts { get; init; } = true;
    public int MaxReplaysPerStage { get; init; } = 2;
    private int battleSeq;
    private int lastUnitsLost;

    public static string?[] ChooseFormation(Profile profile, IReadOnlyList<string> priority, int max, int? blockedSlot = null)
    {
        var slots = new string?[6];
        int n = 0;
        foreach (var hero in priority)
        {
            if (n >= max || !profile.Roster.ContainsKey(hero)) continue;
            foreach (int s in PreferredSlots[hero])
                if (slots[s] is null && s != blockedSlot) { slots[s] = hero; n++; break; }
        }
        return slots;
    }

    public string TeamLevels() => string.Join(" ", Priority.Where(Profile.Roster.ContainsKey).Select(h => $"{h}:{Profile.Roster[h].Level}"));

    /// <summary>Đánh một trận qua đúng luồng của server; trả kết quả và cập nhật hồ sơ.</summary>
    public (BattleResult Result, BattleReport Report) Play(BattleMode mode, string contentId, string?[] slots, PolicyId policy = PolicyId.Reserve)
    {
        var plan = BattleSetupBuilder.Start(Profile, mode, contentId, slots, policy, seedSalt: "sim");
        var run = BattleEngine.RunAutoBattle(plan.Setup);
        var recorded = BattleRecorder.Record(plan.Profile, new BattleContext($"b{++battleSeq}", mode, contentId, plan.RunId, Forfeited: false),
            run.State.Result!, run.State.Stats);
        Profile = recorded.Profile;
        lastUnitsLost = run.State.Stats.Sides.Ally.UnitsLost;
        return (run.State.Result!, recorded.Report);
    }

    /// <summary>Việc người chơi làm giữa các trận: xem thưởng, ký hợp đồng, đưa người mới vào đội, nâng cấp đều.</summary>
    public void Manage()
    {
        if (Profile.Tutorial == TutorialStep.Reward) Profile = Tutorial.RewardSeen(Profile);
        if (SignContracts)
            foreach (var id in Progression.AvailableContractIds(Profile))
                if (Profile.Resources.Tokens >= GameContent.ContractById[id].CostTokens && Priority.Contains(GameContent.ContractById[id].HeroId))
                    Profile = Roster.SignContract(Profile, id);
        Profile = Formation.Set(Profile, FormationKind.Campaign, ChooseFormation(Profile, Priority, Formation.MaxUnits(FormationKind.Campaign)));
        while (true)
        {
            var team = Profile.Formations.Campaign.Where(h => h is not null).Select(h => h!).ToList();
            var pick = team.Where(h => Roster.GetLevelUpInfo(Profile, h).Ok)
                .OrderBy(h => Profile.Roster[h].Level).ThenBy(h => Array.IndexOf([.. Priority], h)).FirstOrDefault();
            if (pick is null) break;
            Profile = Roster.LevelUp(Profile, pick);
        }
    }

    /// <summary>Đi qua các màn theo thứ tự chiến dịch tới hết `lastStageId`. Trả false nếu kẹt (vượt số lần cày lại cho phép).</summary>
    public bool RunCampaign(string? lastStageId = null)
    {
        foreach (var stage in GameContent.Stages)
        {
            if (Progression.IsStageCleared(Profile, stage.Id)) continue;
            int attempts = 0, replays = 0;
            while (true)
            {
                attempts++;
                string levels = TeamLevels();
                var slots = ChooseFormation(Profile, Priority, Formation.MaxUnits(FormationKind.Campaign));
                var (result, _) = Play(BattleMode.Stage, stage.Id, slots);
                if (result.Outcome == BattleOutcome.Victory)
                {
                    Rows.Add(new StageRow(stage.Id, attempts, replays, levels, result.Rounds, result.Reason, result.AllyScore, lastUnitsLost));
                    Manage();
                    break;
                }
                if (replays >= MaxReplaysPerStage) return false;
                var previous = GameContent.Stages.LastOrDefault(s => Progression.IsStageCleared(Profile, s.Id));
                if (previous is null) return false;
                Play(BattleMode.Stage, previous.Id, slots);
                replays++;
                TotalReplays++;
                Manage();
            }
            if (stage.Id == lastStageId) break;
        }
        return true;
    }

    public string Table()
    {
        var sb = new StringBuilder();
        sb.AppendLine("màn   | lần thử | cày lại | vòng | kết thúc          | điểm HP | mất | cấp đội khi vào trận");
        foreach (var r in Rows)
            sb.AppendLine($"{r.StageId,-5} | {r.Attempts,7} | {r.Replays,7} | {r.Rounds,4} | {r.Reason,-17} | {r.AllyScore,7:F2} | {r.UnitsLost,3} | {r.TeamLevels}");
        sb.AppendLine($"Tổng số lần cày lại: {TotalReplays}. Cuối hành trình: {TeamLevels()} · Vật Liệu {Profile.Resources.Materials} · Thẻ {Profile.Resources.Tokens}");
        return sb.ToString();
    }
}

using TramCongHuong.Content;

namespace TramCongHuong.Game;

public enum RewardScope { Milestone, Run, Supply }

public sealed record GrantResult(Profile Profile, bool Granted, IReadOnlyList<string> UnlockedHeroes);

public static class Rewards
{
    const int MaxResource = 999_999_999;

    /// <summary>Cấp thưởng idempotent theo txId. Milestone → `ClaimedTx` (vĩnh viễn); Run → `RecentRunTx` (vòng đệm 64,
    /// bỏ phần tử cũ nhất); Supply → `Supply.RecentTx` (vòng đệm 16). txId đã có → Granted = false, hồ sơ trả về giống đầu vào. Cộng tài nguyên, mở nhân vật
    /// (cấp 1, nếu chưa có) và ghi txId trong CÙNG một hồ sơ mới.</summary>
    public static GrantResult Grant(Profile profile, string txId, Reward reward, RewardScope scope)
    {
        if (IsClaimed(profile, txId)) return new GrantResult(profile, false, []);
        var p = ProfileJson.Clone(profile);
        p.Resources.Materials = (int)Math.Min(MaxResource, (long)p.Resources.Materials + Math.Max(0, reward.Materials));
        p.Resources.Tokens = (int)Math.Min(MaxResource, (long)p.Resources.Tokens + Math.Max(0, reward.Tokens));
        var unlocked = new List<string>();
        foreach (var id in reward.UnlockHeroes)
            if (GameContent.HeroById.ContainsKey(id) && !p.Roster.ContainsKey(id))
            {
                p.Roster[id] = new RosterEntry { Level = 1 };
                unlocked.Add(id);
            }
        if (scope == RewardScope.Milestone) p.ClaimedTx.Add(txId);
        else if (scope == RewardScope.Supply)
        {
            p.Supply.RecentTx.Add(txId);
            while (p.Supply.RecentTx.Count > SupplyState.RecentTxCapacity) p.Supply.RecentTx.RemoveAt(0);
        }
        else
        {
            p.RecentRunTx.Add(txId);
            while (p.RecentRunTx.Count > Profile.RecentRunTxCapacity) p.RecentRunTx.RemoveAt(0);
        }
        return new GrantResult(p, true, unlocked);
    }

    /// <summary>Số thứ tự lượt chơi trong một txId dạng `run:r&lt;N&gt;:…` (null nếu không đúng dạng).</summary>
    internal static int? RunSeqOfTx(string txId)
    {
        var parts = txId.Split(':');
        return parts.Length >= 2 && parts[0] == "run" ? RunSeq(parts[1]) : null;
    }

    /// <summary>Số thứ tự của runId dạng `r&lt;N&gt;`.</summary>
    internal static int? RunSeq(string runId)
        => runId.Length > 1 && runId[0] == 'r' && int.TryParse(runId.AsSpan(1), System.Globalization.NumberStyles.None,
            System.Globalization.CultureInfo.InvariantCulture, out int n) ? n : null;

    public static bool IsClaimed(Profile profile, string txId)
        => profile.ClaimedTx.Contains(txId) || profile.RecentRunTx.Contains(txId) || profile.Supply.RecentTx.Contains(txId);
}

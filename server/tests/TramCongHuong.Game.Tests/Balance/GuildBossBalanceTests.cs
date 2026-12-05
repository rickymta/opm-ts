using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;
using Xunit.Abstractions;

namespace TramCongHuong.Game.Tests.Balance;

/// <summary>
/// Khoá cân bằng boss bang (docs/DAC-TA-BANG-HOI.md 2.9): với đội tham chiếu (hồ sơ <see cref="JourneySimulator"/> ngay sau `z1s4` cho bậc 1,
/// `z2s4` cho bậc 2, `z3s4` cho bậc 3), `HpPerMember / sát thương trung bình MỘT lượt ∈ [4, 9]` — mục tiêu ≈ 6 lượt/người/boss.
/// Đổi `HpPerMember` hoặc đội hình boss mà phá dải này thì test đỏ. In bảng đo để chỉnh số.
/// </summary>
public class GuildBossBalanceTests(ITestOutputHelper output)
{
    private const int Seeds = 10;
    private static readonly string[] CheckpointStage = ["z1s4", "z2s4", "z3s4"];

    /// <summary>Hồ sơ tham chiếu sau khi hoàn thành chiến dịch tới `lastStage` (đội tối ưu của hành trình mô phỏng).</summary>
    private static Profile ReferenceProfile(string lastStage)
    {
        var sim = new JourneySimulator();
        Assert.True(sim.RunCampaign(lastStage), "Hành trình mô phỏng bị kẹt:\n" + sim.Table());
        return sim.Profile;
    }

    /// <summary>
    /// Sát thương thô trung bình một lượt. Đo ở HAI cỡ máu chung — bang nhỏ nhất (5 người) và lớn nhất (30 người) — vì máu trận bị kẹp
    /// `BattleHpCap` nên kết quả phải như nhau; trả về giá trị của bang lớn nhất.
    /// </summary>
    private static (double Mean, double Min, double Max, int Wins) Measure(Profile profile, GuildBossDef boss)
    {
        var team = GuildRaid.SnapshotTeam(profile);
        long pool = GuildRules.BossHpMax(boss, boss.MaxMemberFactor);
        var damages = new List<long>();
        var wins = 0;
        for (var i = 0; i < Seeds; i++)
        {
            var run = GuildRaid.Run(boss, pool, team, GuildRaid.SeedFor(new Guid(i, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1)));
            damages.Add(run.DamageRaw);
            if (run.Outcome == BattleOutcome.Victory) wins++;
        }
        return (damages.Average(), damages.Min(), damages.Max(), wins);
    }

    [Fact]
    public void HpPerMember_chia_sat_thuong_mot_luot_nam_trong_dai_4_den_9()
    {
        var lines = new List<string> { "bậc | boss        | HpPerMember | D (TB 10 seed) | min..max | thắng | HpPerMember/D | đội" };
        var ratios = new List<(string Boss, double Ratio)>();
        for (var tier = 0; tier < 3; tier++)
        {
            var profile = ReferenceProfile(CheckpointStage[tier]);
            var boss = GameContent.Guild.Bosses[tier];
            var (mean, min, max, wins) = Measure(profile, boss);
            var ratio = boss.HpPerMember / mean;
            ratios.Add((boss.Id, ratio));
            var team = string.Join(" ", GuildRaid.SnapshotTeam(profile).Units.Select(u => $"{u.HeroId}:{u.Level}"));
            lines.Add($"{boss.Tier,3} | {boss.Id,-11} | {boss.HpPerMember,11} | {mean,14:F0} | {min:F0}..{max:F0} | {wins,2}/{Seeds} | {ratio,13:F2} | {team}");
        }
        output.WriteLine(string.Join("\n", lines));
        foreach (var (boss, ratio) in ratios)
            Assert.True(ratio is >= 4 and <= 9, $"{boss}: HpPerMember / D = {ratio:F2} ngoài [4, 9]\n{string.Join("\n", lines)}");
    }
}

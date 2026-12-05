using TramCongHuong.Content;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests.Guild;

/// <summary>
/// Trần kinh tế của Bang Hội tính TỪ CONTENT (docs/DAC-TA-BANG-HOI.md 2.12): đổi số trong content làm vượt trần thì test đỏ.
/// Khoá: ĐV/tuần ≤ 4.000, HL/tuần ≤ 3, không vòng lặp sinh lời, CH tối đa/ngày = 160.
/// </summary>
public class GuildEconomyTests
{
    private static GuildConfig G => GameContent.Guild;
    /// <summary>
    /// Số thưởng hạ boss có tài nguyên TỐI ĐA mỗi người mỗi tuần mà MÃ cho phép: chính là `MaxKillRewardsPerWeek` được ép khi hạ boss
    /// (GuildBossTests/GuildKillRewardTests chứng minh ép bằng API). Trần ĐV/tuần dưới đây tính từ trường hợp XẤU NHẤT đó, không từ một hằng "thiết kế" gõ tay.
    /// </summary>
    private static int BossKillsPerWeekDesign => G.MaxKillRewardsPerWeek;

    private static int ShopMaterialsPerWeek(int level) => G.Shop.Where(o => o.RequiredLevel <= level).Sum(o => o.WeeklyLimit * o.Reward.Materials);
    private static int ShopTokensPerWeek(int level) => G.Shop.Where(o => o.RequiredLevel <= level).Sum(o => o.WeeklyLimit * o.Reward.Tokens);
    private static int ShopContributionPerWeek(int level) => G.Shop.Where(o => o.RequiredLevel <= level).Sum(o => o.WeeklyLimit * o.CostContribution);
    private static int MaxLevel => G.Levels.Max(l => l.Level);

    [Theory]
    [InlineData(1, 700, 0, 280)]
    [InlineData(2, 1_660, 0, 640)]
    [InlineData(3, 1_660, 1, 890)]
    [InlineData(4, 2_510, 1, 1_190)]
    [InlineData(5, 2_510, 3, 1_640)]
    [InlineData(6, 2_510, 3, 1_640)]
    public void Bang_2_12_cua_hang_theo_cap_bang_khop_content(int level, int materials, int tokens, int contribution)
    {
        // Hàng "cửa hàng ĐV / tuần (CH cần)" và "HL / tuần" của bảng trần ĐV/HL — tính từ content, không gõ tay.
        Assert.Equal(materials, ShopMaterialsPerWeek(level));
        Assert.Equal(tokens, ShopTokensPerWeek(level));
        Assert.Equal(contribution, ShopContributionPerWeek(level));
    }

    [Fact]
    public void Dong_vang_moi_tuan_toi_da_o_moi_cap_va_moi_bac_boss_khong_qua_4000()
    {
        foreach (var level in G.Levels.Select(l => l.Level))
            foreach (var boss in G.Bosses)
            {
                var total = ShopMaterialsPerWeek(level) + BossKillsPerWeekDesign * boss.KillReward.Materials;
                Assert.True(total <= 4_000, $"cấp {level}, boss {boss.Id}: {total} ĐV/tuần > 4.000");
            }
        // Con số của bảng: cấp 1 bậc 1 = 1.300; cấp 5–6 bậc 3 = 3.910.
        Assert.Equal(1_300, ShopMaterialsPerWeek(1) + BossKillsPerWeekDesign * G.Bosses[0].KillReward.Materials);
        Assert.Equal(3_910, ShopMaterialsPerWeek(MaxLevel) + BossKillsPerWeekDesign * G.Bosses[^1].KillReward.Materials);
    }

    [Fact]
    public void Tran_ca_tuan_xau_nhat_tinh_tu_so_lan_ha_boss_toi_da_cua_ma_phai_giu_duoi_4000_ky_ca_khi_doi_content()
    {
        Assert.Equal(4, G.MaxKillRewardsPerWeek);   // con số của đặc tả 2.12
        var worstKill = G.Bosses.Max(b => b.KillReward.Materials);
        var worstTotal = ShopMaterialsPerWeek(MaxLevel) + G.MaxKillRewardsPerWeek * worstKill;
        Assert.True(worstTotal <= 4_000, $"xấu nhất {worstTotal} ĐV/tuần");
        // Trần hạ boss phải là số LỚN NHẤT còn giữ ≤ 4.000: tăng thêm một lần là vượt (test đỏ nếu ai nới trần hoặc tăng thưởng).
        Assert.True(ShopMaterialsPerWeek(MaxLevel) + (G.MaxKillRewardsPerWeek + 1) * worstKill > 4_000,
            "trần thưởng hạ boss còn dư chỗ so với 4.000 ĐV/tuần: có thể nâng trần hoặc cập nhật đặc tả");
        // Cùng tính cho HL (boss không cấp HL) và CH cá nhân: nhiệm vụ + 3 lượt/ngày tối đa + thưởng hạ boss tối đa.
        var worstCh = 7 * (G.Quests.Sum(q => q.Contribution) + G.RaidsPerDay * G.RaidReward.MaxContribution)
            + G.MaxKillRewardsPerWeek * G.Bosses.Max(b => b.KillContribution);
        Assert.Equal(1_320, worstCh);
        // Không thể "đổi" nhiều hơn tuần cho phép dù có dư CH: ĐV từ cửa hàng bị chặn bởi hạn mức, không bởi CH.
        Assert.True(ShopContributionPerWeek(MaxLevel) > worstCh);   // 1.640 > 1.320: kiếm tối đa vẫn không mua hết
        // Quyên góp chỉ HÚT ĐV: tối đa 800 ĐV/ngày, không thêm nguồn ĐV.
        Assert.All(G.Donations, d => Assert.True(d.Materials > 0));
    }

    [Fact]
    public void Hai_lenh_moi_tuan_toi_da_3_va_boss_khong_cap_hai_lenh()
    {
        Assert.True(ShopTokensPerWeek(MaxLevel) <= 3);
        Assert.All(G.Bosses, b => Assert.Equal(0, b.KillReward.Tokens));
        Assert.All(G.Shop, o => Assert.Empty(o.Reward.UnlockHeroes));
    }

    [Fact]
    public void Ch_toi_da_moi_ngay_la_160_va_moi_tuan_1120()
    {
        var quests = G.Quests.Sum(q => q.Contribution);
        var raids = G.RaidsPerDay * G.RaidReward.MaxContribution;
        Assert.Equal(85, quests);
        Assert.Equal(75, raids);
        Assert.Equal(160, quests + raids);
        Assert.Equal(1_120, 7 * (quests + raids));
        // Hạ boss: 50 CH mỗi lần (≤ 4 lần/tuần theo thiết kế ⇒ ≤ 200).
        Assert.All(G.Bosses, b => Assert.Equal(50, b.KillContribution));
        Assert.Equal(1_320, 7 * (quests + raids) + BossKillsPerWeekDesign * G.Bosses[0].KillContribution);
    }

    [Fact]
    public void Cap_5_mua_het_can_nhieu_CH_hon_kiem_duoc_nen_tran_thuc_te_thap_hon_bang()
    {
        var earned = 7 * 160 + BossKillsPerWeekDesign * G.Bosses[0].KillContribution;
        Assert.Equal(1_640, ShopContributionPerWeek(5));
        Assert.True(ShopContributionPerWeek(5) > earned);
    }

    [Fact]
    public void Khong_co_vong_lap_sinh_loi_gop_quy_roi_doi_CH_lay_dong_vang_luon_lo()
    {
        // CH nhận được tốt nhất trên MỖI ĐV góp: mức nhỏ + nhiệm vụ "góp quỹ" (q_donate) ⇒ (10 + 10) / 100.
        var donateQuest = G.Quests.Single(q => q.Counter == GuildQuestCounter.Donations);
        var bestChPerMaterial = G.Donations.Max(d => (double)(d.Contribution + (d.Materials == G.Donations.Min(x => x.Materials) ? donateQuest.Contribution : 0)) / d.Materials);
        // ĐV nhận được tốt nhất trên MỖI CH: các món ĐV của cửa hàng.
        var bestMaterialsPerCh = G.Shop.Where(o => o.Reward.Materials > 0).Max(o => (double)o.Reward.Materials / o.CostContribution);
        Assert.Equal(0.2, bestChPerMaterial, 6);
        Assert.True(bestChPerMaterial * bestMaterialsPerCh < 1, $"vòng lặp: góp 1 ĐV → {bestChPerMaterial * bestMaterialsPerCh:F3} ĐV sau khi đổi");
        // Ví dụ của đặc tả: góp 100 ĐV nhận tối đa 20 CH ≈ 57 ĐV.
        Assert.InRange(20 * bestMaterialsPerCh, 56, 57);
        // Chỉ riêng quyên góp (không nhiệm vụ): ≤ 0,1 CH/ĐV.
        Assert.All(G.Donations, d => Assert.True((double)d.Contribution / d.Materials <= 0.1 + 1e-9));
    }

    [Fact]
    public void Thu_nhap_tu_bang_nho_hon_nhieu_so_voi_cay_man_khu_3()
    {
        // ≤ 560 ĐV/ngày (so với 2.300–3.600 ĐV/ngày cày 10 trận khu 3): trần ở cấp 4+ với bậc 3, trung bình theo ngày.
        var perDay = (ShopMaterialsPerWeek(MaxLevel) + BossKillsPerWeekDesign * G.Bosses[^1].KillReward.Materials) / 7.0;
        Assert.True(perDay <= 560, $"{perDay:F0} ĐV/ngày");
        var farm = GameContent.StageById["z3s1"].ReplayReward.Materials * 10;
        Assert.True(perDay < 0.25 * farm);
    }
}

using TramCongHuong.Content;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests.Guild;

/// <summary>Luật thuần của Bang Hội (docs/DAC-TA-BANG-HOI.md 2.4–2.7, 2.9): cấp, sức chứa, quyền, trao quyền, hạn chờ, góp quỹ, boss.</summary>
public class GuildRulesTests
{
    // ── Cấp bang ─────────────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(0, 1, 15)]
    [InlineData(999, 1, 15)]
    [InlineData(1_000, 2, 18)]
    [InlineData(2_999, 2, 18)]
    [InlineData(3_000, 3, 21)]
    [InlineData(6_000, 4, 24)]
    [InlineData(9_999, 4, 24)]
    [InlineData(10_000, 5, 27)]
    [InlineData(14_999, 5, 27)]
    [InlineData(15_000, 6, 30)]
    [InlineData(20_000, 6, 30)]
    [InlineData(1_000_000_000, 6, 30)]
    public void Cap_va_suc_chua_theo_xp(long xp, int level, int capacity)
    {
        var info = GuildRules.LevelFor(xp);
        Assert.Equal(level, info.Level);
        Assert.Equal(capacity, info.Capacity);
        Assert.Equal(capacity, GuildRules.CapacityFor(xp));
    }

    [Fact]
    public void Moc_dau_cap_va_moc_ke_tiep_cua_cap_va_cap_toi_da()
    {
        var l2 = GuildRules.LevelFor(1_450);
        Assert.Equal(1_000, l2.LevelXp);
        Assert.Equal(3_000, l2.NextLevelXp);
        var max = GuildRules.LevelFor(20_000);
        Assert.Equal(15_000, max.LevelXp);
        Assert.Null(max.NextLevelXp);
        Assert.Equal(0, GuildRules.LevelFor(-5).LevelXp);   // xp âm coi như 0
    }

    [Fact]
    public void Cap_khong_giam_khi_xp_tang()
    {
        var last = 0;
        for (long xp = 0; xp <= 16_000; xp += 50)
        {
            var level = GuildRules.LevelFor(xp).Level;
            Assert.True(level >= last);
            last = level;
        }
    }

    [Fact]
    public void Cac_cap_vuot_qua_trong_mot_lan_cong_xp()
    {
        Assert.Empty(GuildRules.LevelsCrossed(0, 999));
        Assert.Equal([2], GuildRules.LevelsCrossed(990, 1_010));
        Assert.Equal([2, 3, 4], GuildRules.LevelsCrossed(500, 6_500));
        Assert.Equal([6], GuildRules.LevelsCrossed(14_990, 15_000));
        Assert.Empty(GuildRules.LevelsCrossed(15_000, 99_999));
    }

    // ── Ma trận quyền: ĐỦ MỌI CẶP (người làm × mục tiêu × hành động) so với bảng 2.6 ─────────

    private static readonly GuildRole[] Roles = [GuildRole.Leader, GuildRole.Officer, GuildRole.Member];

    /// <summary>Bảng 2.6 viết lại độc lập: ✓ / ✗ / "chỉ khi mục tiêu là Thành viên" (Kick của Phó bang).</summary>
    private static bool Expected(GuildRole actor, GuildAction action, GuildRole target) => (action, actor) switch
    {
        (GuildAction.Notice, GuildRole.Leader or GuildRole.Officer) => true,
        (GuildAction.Open, GuildRole.Leader or GuildRole.Officer) => true,
        (GuildAction.Settings, GuildRole.Leader) => true,
        (GuildAction.Kick, GuildRole.Leader) => true,
        (GuildAction.Kick, GuildRole.Officer) => target == GuildRole.Member,
        (GuildAction.Promote, GuildRole.Leader) => true,
        (GuildAction.Demote, GuildRole.Leader) => true,
        (GuildAction.Transfer, GuildRole.Leader) => true,
        (GuildAction.Disband, GuildRole.Leader) => true,
        _ => false,
    };

    [Fact]
    public void Ma_tran_quyen_du_moi_cap_vai_tro()
    {
        var checkedPairs = 0;
        foreach (var actor in Roles)
            foreach (var target in Roles)
                foreach (var action in Enum.GetValues<GuildAction>())
                {
                    Assert.True(Expected(actor, action, target) == GuildRules.Can(actor, action, target),
                        $"{actor} → {action} → {target}: mong {Expected(actor, action, target)}");
                    checkedPairs++;
                }
        Assert.Equal(3 * 3 * 8, checkedPairs);
    }

    [Fact]
    public void Ten_hanh_dong_la_detail_cua_guildForbidden()
    {
        Assert.Equal(["notice", "open", "settings", "kick", "promote", "demote", "transfer", "disband"],
            Enum.GetValues<GuildAction>().Select(GuildRules.ActionName));
    }

    // ── Trao quyền ───────────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(0, GuildRole.Member, GuildRole.Officer)]    // chưa có Phó bang → cũ thành Phó bang
    [InlineData(2, GuildRole.Member, GuildRole.Officer)]    // 2 Phó bang + cũ = 3
    [InlineData(3, GuildRole.Member, GuildRole.Member)]     // đủ 3 Phó bang, trao cho Thành viên → cũ thành Thành viên
    [InlineData(3, GuildRole.Officer, GuildRole.Officer)]   // đủ 3, trao cho Phó bang P1 (P1 rời ghế) → cũ thành Phó bang
    [InlineData(1, GuildRole.Officer, GuildRole.Officer)]
    public void Thuyen_truong_cu_sau_khi_trao_quyen(int officers, GuildRole targetRole, GuildRole expectedOld) =>
        Assert.Equal(expectedOld, GuildRules.Transfer(officers, targetRole).OldLeaderRole);

    // ── Sắp thành viên ───────────────────────────────────────────────────────────────────

    [Fact]
    public void Sap_thanh_vien_vai_tro_roi_cong_hien_giam_roi_gia_nhap_som()
    {
        var t0 = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);
        var members = new (string Name, GuildRole Role, long C, int Day)[]
        {
            ("m_low", GuildRole.Member, 10, 0), ("o_low", GuildRole.Officer, 5, 0), ("m_high", GuildRole.Member, 99, 3),
            ("L", GuildRole.Leader, 0, 5), ("m_tie_late", GuildRole.Member, 10, 2), ("o_high", GuildRole.Officer, 50, 4),
        };
        var order = GuildRules.OrderMembers(members, m => m.Role, m => m.C, m => t0.AddDays(m.Day)).Select(m => m.Name);
        Assert.Equal(["L", "o_high", "o_low", "m_high", "m_low", "m_tie_late"], order);
    }

    // ── Hạn chờ (qua ranh giới ngày game) ────────────────────────────────────────────────

    [Fact]
    public void Han_cho_roi_tu_nguyen_24_gio_bi_moi_roi_2_gio_theo_dong_ho_nan_nhan()
    {
        var now = new DateTime(2026, 12, 1, 21, 59, 0, DateTimeKind.Utc);   // 04:59 ICT, trước mốc đổi ngày
        Assert.Equal(new DateTime(2026, 12, 2, 21, 59, 0, DateTimeKind.Utc), GuildRules.LeaveCooldownUntil(now));
        var victimNow = now.AddDays(3);
        Assert.Equal(victimNow.AddHours(2), GuildRules.KickCooldownUntil(victimNow));
    }

    [Fact]
    public void Han_cho_het_dung_moc_va_khong_phu_thuoc_ngay_game()
    {
        var until = new DateTime(2026, 12, 2, 21, 59, 0, DateTimeKind.Utc);
        Assert.True(GuildRules.InCooldown(until, until.AddSeconds(-1)));
        Assert.False(GuildRules.InCooldown(until, until));                  // đúng mốc: đã hết
        Assert.False(GuildRules.InCooldown(until, until.AddSeconds(1)));
        Assert.False(GuildRules.InCooldown(null, until));
        // Ranh giới 05:00 ICT (22:00Z) không rút ngắn hay kéo dài hạn chờ: 24 giờ là 24 giờ.
        var leave = new DateTime(2026, 12, 1, 21, 59, 59, DateTimeKind.Utc);
        var end = GuildRules.LeaveCooldownUntil(leave);
        Assert.Equal(TimeSpan.FromHours(24), end - leave);
        Assert.NotEqual(GameCalendar.GameDay(leave), GameCalendar.GameDay(leave.AddSeconds(2)));
    }

    // ── Quyên góp ────────────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(GuildDonationTier.Small, 100, 10, 10)]
    [InlineData(GuildDonationTier.Medium, 300, 35, 30)]
    [InlineData(GuildDonationTier.Large, 800, 100, 70)]
    public void Muc_gop_theo_bang_2_7(GuildDonationTier tier, int materials, int xp, int contribution)
    {
        var d = GuildRules.Donation(tier);
        Assert.Equal((materials, xp, contribution), (d.Materials, d.GuildXp, d.Contribution));
    }

    [Fact]
    public void Gop_tru_dong_vang_cong_ch_khong_vong_lap_sinh_loi()
    {
        var p = T.WithResources(T.Fresh(), 250, 0);
        Assert.Equal(150, GuildEconomy.Spend(p, 100).Resources.Materials);
        Assert.Equal(250, p.Resources.Materials);   // hàm thuần: hồ sơ gốc không đổi
        var ex = Assert.Throws<GameException>(() => GuildEconomy.Spend(p, 300));   // 250 ĐV, góp "medium" 300 → thiếu
        Assert.Equal(GameErrorCode.NotEnoughMaterials, ex.Code);
        // Góp 100 ĐV nhận 10 CH (+10 CH nhiệm vụ) — tối đa ≈ 0,2 CH/ĐV; CH → ĐV tối đa 2,83 ĐV/CH ⇒ lỗ.
        foreach (var d in GameContent.Guild.Donations)
            Assert.True((double)d.Contribution / d.Materials <= 0.1 + 1e-9);
    }

    [Fact]
    public void Credit_ket_tai_nguyen_o_999_999_999_va_bo_qua_so_am()
    {
        var p = T.WithResources(T.Fresh(), 999_999_990, 5);
        var c = GuildEconomy.Credit(p, 100, 3);
        Assert.Equal(999_999_999, c.Resources.Materials);
        Assert.Equal(8, c.Resources.Tokens);
        Assert.Equal(999_999_990, p.Resources.Materials);
        Assert.Equal(5, GuildEconomy.Credit(p, -50, -2).Resources.Tokens);
        Assert.Equal(999_999_999, GuildEconomy.AddContribution(999_999_995, 70));
        Assert.Equal(80, GuildEconomy.AddContribution(10, 70));
    }

    [Fact]
    public void Ngay_game_cua_cot_date_doi_dung_luc_22_gio_UTC()
    {
        Assert.Equal(new DateOnly(2026, 12, 1), GuildClock.GameDate(new DateTime(2026, 12, 1, 21, 59, 59, 999, DateTimeKind.Utc)));
        Assert.Equal(new DateOnly(2026, 12, 2), GuildClock.GameDate(new DateTime(2026, 12, 1, 22, 0, 0, DateTimeKind.Utc)));
        Assert.Equal(new DateOnly(2026, 12, 1), GuildClock.GameDate(new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc)));
        Assert.Equal(new DateOnly(2027, 1, 1), GuildClock.GameDate(new DateTime(2026, 12, 31, 22, 0, 0, DateTimeKind.Utc)));
    }

    // ── Boss: máu theo số thành viên, CH lượt đánh, chu kỳ (A3 dùng; A1 dùng khi lập bang) ──

    [Theory]
    [InlineData(1, 200_000)]     // kẹp dưới: 5 × 40.000
    [InlineData(5, 200_000)]
    [InlineData(12, 480_000)]
    [InlineData(30, 1_200_000)]
    [InlineData(40, 1_200_000)]  // kẹp trên: 30 × 40.000
    public void Mau_boss_bac_1_theo_so_thanh_vien_hpPerMember_40000(int members, long hp) =>
        Assert.Equal(hp, GuildRules.BossHpMax(GuildRules.BossForCycle(1), members));

    [Fact]
    public void Mau_boss_cac_bac_theo_vi_du_dac_ta()
    {
        Assert.Equal(120_000, GuildRules.BossHpMax(GuildRules.BossForCycle(2), 12));
        Assert.Equal(510_000, GuildRules.BossHpMax(GuildRules.BossForCycle(3), 30));
        Assert.Equal(510_000, GuildRules.BossHpMax(GuildRules.BossForCycle(3), 40));
    }

    [Theory]
    [InlineData(1, "gb_ham_sat")]
    [InlineData(2, "gb_san_ho")]
    [InlineData(3, "gb_mat_bao")]
    [InlineData(4, "gb_mat_bao")]
    [InlineData(99, "gb_mat_bao")]
    public void Chu_ky_boss_1_2_3_3_3(int cycle, string bossId) => Assert.Equal(bossId, GuildRules.BossForCycle(cycle).Id);

    [Theory]
    [InlineData(0, 5)]
    [InlineData(999, 5)]
    [InlineData(1_000, 6)]
    [InlineData(7_999, 12)]
    [InlineData(20_000, 25)]
    [InlineData(40_000, 25)]
    [InlineData(1_000_000, 25)]
    public void Ch_cua_luot_danh_boss(long applied, int ch) => Assert.Equal(ch, GuildRules.RaidContribution(applied));

    [Fact]
    public void Tien_do_nhiem_vu_va_bit_nhan_thuong()
    {
        Assert.Equal(2, GuildRules.QuestProgress(GuildQuestCounter.StageWins, 2, 1, 0, false, 0));
        Assert.Equal(1, GuildRules.QuestProgress(GuildQuestCounter.ArenaWins, 2, 1, 0, false, 0));
        Assert.Equal(1, GuildRules.QuestProgress(GuildQuestCounter.Donations, 0, 0, 0, true, 0));
        Assert.Equal(0, GuildRules.QuestProgress(GuildQuestCounter.Donations, 0, 0, 0, false, 0));
        Assert.Equal(3, GuildRules.QuestProgress(GuildQuestCounter.Raids, 0, 0, 0, false, 3));
        Assert.True(GuildRules.IsQuestClaimed(0b10001, 0));
        Assert.False(GuildRules.IsQuestClaimed(0b10001, 1));
        Assert.True(GuildRules.IsQuestClaimed(0b10001, 4));
    }

    // ── Nội dung ─────────────────────────────────────────────────────────────────────────

    [Fact]
    public void Noi_dung_bang_khop_cac_con_so_cua_dac_ta()
    {
        var g = GameContent.Guild;
        Assert.Equal("z1s4", g.UnlockStageId);
        Assert.Equal(500, g.CreateCostMaterials);
        Assert.Equal((3, 16, 60, 300, 6), (g.NameMinLength, g.NameMaxLength, g.MottoMaxLength, g.NoticeMaxLength, g.NoticeMaxLines));
        Assert.Equal((3, 24, 2, 1, 3, 7), (g.MaxOfficers, g.LeaveCooldownHours, g.KickCooldownHours, g.DonationsPerDay, g.RaidsPerDay, g.ClaimableExpiryDays));
        Assert.Equal(12, g.Emblems.Count);
        Assert.Equal(6, g.Levels.Count);
        Assert.Equal(5, g.Quests.Count);
        Assert.Equal(3, g.Bosses.Count);
        Assert.Equal(5, g.Shop.Count);
        Assert.Equal(["shop_dv_s", "shop_dv_m", "shop_hl_1", "shop_dv_l", "shop_hl_2"], g.Shop.Select(o => o.Id));
        Assert.Equal([40_000, 10_000, 17_000], g.Bosses.Select(b => b.HpPerMember));   // đã chỉnh theo GuildBossBalanceTests (spec khởi đầu 12.000/30.000/60.000)
        Assert.Equal([150, 250, 350], g.Bosses.Select(b => b.KillReward.Materials));
    }

    [Theory]
    [InlineData("2026-12-01T10:37:12.345Z", "2026-12-01T10:00:00.000Z")]
    [InlineData("2026-12-01T10:00:00.000Z", "2026-12-01T10:00:00.000Z")]
    [InlineData("2026-12-01T23:59:59.999Z", "2026-12-01T23:00:00.000Z")]
    [InlineData("2026-12-02T00:00:00.001Z", "2026-12-02T00:00:00.000Z")]
    public void LastActiveAt_gui_cho_thanh_vien_khac_lam_tron_xuong_gio(string input, string expected)
    {
        Assert.True(GameCalendar.TryParseUtc(input, out var t));
        var coarse = GuildRules.CoarseActiveAt(t);
        Assert.Equal(expected, GameCalendar.FormatUtc(coarse));
        Assert.Equal(DateTimeKind.Utc, coarse.Kind);
    }
}

using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>
/// MỌI số cân bằng gốc nằm ở đây: cấu hình chung, bảng chỉ số cấp 1 của hero và địch.
/// Hệ số kỹ năng nằm cạnh định nghĩa kỹ năng (Heroes.cs / Enemies.cs).
/// </summary>
public static class BalanceData
{
    public static readonly BalanceConfig Config = new()
    {
        MaxLevel = 12,
        HeroGrowthPctPerLevel = 9,
        EnemyGrowthPctPerLevel = 6,
        LevelUpCost = [0, 40, 60, 80, 110, 140, 180, 220, 270, 320, 380, 450],
        StartingResources = new StartingResources(0, 0),
        Arena = new ArenaBalance
        {
            StartRating = 1000, WinDelta = 30, LossDelta = -15, DrawDelta = 0, MaxAllyUnits = 3, RepeatWinMaterials = 40,
        },
        Campaign = new CampaignBalance(6),
        Rules = new BattleRulesPatch(),
        DailyResetUtcOffsetMinutes = 120,
        Supply = new SupplyBalance
        {
            UnlockStageId = "z1s3", BaseRatePerHour = 6, RatePerClearedStage = 3,
            CapHours = 8, DailyCrateRateHours = 3, DailyCrateTokens = 1,
        },
    };

    /// <summary>Chỉ số cấp 1 của nhân vật: hp, atk, def, spd.</summary>
    public static readonly IReadOnlyDictionary<string, Stats> HeroBase = new Dictionary<string, Stats>
    {
        ["de_chan"] = new(560, 54, 60, 82),
        ["tia_noi"] = new(300, 108, 24, 112),
        ["va_mach"] = new(340, 68, 30, 96),
        ["canh_vit"] = new(320, 94, 28, 106),
        ["diem_neo"] = new(480, 58, 52, 86),
        ["do_song"] = new(290, 84, 24, 122),
        ["mu_suong"] = new(310, 80, 28, 100),
        ["khoan_tang"] = new(340, 102, 30, 90),
    };

    /// <summary>
    /// Chỉ số cấp 1 của địch: hp, atk, def, spd. Đã tinh chỉnh bằng mô phỏng hành trình
    /// (tests/TramCongHuong.Game.Tests/Balance): boss ≈ 4,5–7 lần HP lính cùng khu; địch tăng
    /// `EnemyGrowthPctPerLevel`%/cấp (thấp hơn nhân vật) để cấp địch 1–12 khớp cấp nhân vật 1–9 của một lượt chơi.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, Stats> EnemyBase = new Dictionary<string, Stats>
    {
        // Khu 1
        ["kep_neo"] = new(290, 88, 22, 92),
        ["tru_chan"] = new(440, 54, 40, 70),
        ["bo_sac"] = new(300, 36, 20, 80),
        ["sung_dinh"] = new(260, 94, 18, 104),
        ["cau_truc"] = new(1350, 112, 40, 88),
        // Khu 2
        ["day_leo"] = new(390, 102, 24, 94),
        ["bau_bao_tu"] = new(370, 62, 20, 86),
        ["ong_tho"] = new(280, 98, 16, 125),
        ["tuong_re"] = new(480, 62, 50, 60),
        ["mam_non"] = new(210, 88, 14, 100),
        ["tim_re"] = new(1350, 124, 44, 84),
        // Khu 3
        ["tu_phong"] = new(440, 118, 24, 92),
        ["may_ham"] = new(350, 96, 22, 98),
        ["linh_vanh_dai"] = new(480, 128, 30, 108),
        ["coc_phat_xung"] = new(240, 66, 12, 70),
        ["bao_vanh_dai"] = new(1650, 135, 46, 90),
        // Thiết bị phe ta
        ["may_phat"] = new(900, 0, 40, 0),
    };
}

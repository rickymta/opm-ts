using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>Dữ liệu Bang Hội (docs/DAC-TA-BANG-HOI.md mục 2 + 3.6). Mọi con số của luật nằm ở đây.</summary>
internal static class GuildData
{
    static EnemyPlacement P(string enemyId, int slot, int level) => new(enemyId, slot, level);

    public static readonly GuildConfig Config = new()
    {
        UnlockStageId = "z1s4",
        CreateCostMaterials = 500,
        NameMinLength = 3,
        NameMaxLength = 16,
        MottoMaxLength = 60,
        NoticeMaxLength = 300,
        NoticeMaxLines = 6,
        MaxOfficers = 3,
        LeaveCooldownHours = 24,
        KickCooldownHours = 2,
        DonationsPerDay = 1,
        RaidsPerDay = 3,
        ClaimableExpiryDays = 7,
        MaxKillRewardsPerWeek = 4,
        Emblems = ["neo", "la_ban", "buom", "hai_au", "song", "sao_bien", "ca_voi", "hai_dang", "banh_lai", "bach_tuoc", "vo_oc", "mai_cheo"],
        Levels =
        [
            new(1, 0, 15), new(2, 1_000, 18), new(3, 3_000, 21), new(4, 6_000, 24), new(5, 10_000, 27), new(6, 15_000, 30),
        ],
        Donations =
        [
            new(GuildDonationTier.Small, 100, 10, 10),
            new(GuildDonationTier.Medium, 300, 35, 30),
            new(GuildDonationTier.Large, 800, 100, 70),
        ],
        Quests =
        [
            Quest("q_campaign", GuildQuestCounter.StageWins, 3, 20, 30),
            Quest("q_arena", GuildQuestCounter.ArenaWins, 2, 20, 30),
            Quest("q_challenge", GuildQuestCounter.ChallengeClears, 1, 20, 30),
            Quest("q_donate", GuildQuestCounter.Donations, 1, 10, 20),
            Quest("q_raid", GuildQuestCounter.Raids, 1, 15, 20),
        ],
        RaidReward = new GuildRaidRewardDef(5, 1000, 25, 5),
        Bosses =
        [
            // Đội hình chép từ z1s4 / z2s4 / z3s4 (Campaign.cs). HpPerMember đã chỉnh theo GuildBossBalanceTests (A3): spec khởi đầu 12.000 / 30.000 / 60.000 cho tỉ lệ 1,8 / ∞ / 21 — ngoài dải [4, 9].
            new GuildBossDef
            {
                Id = "gb_ham_sat", Tier = 1, NameKey = "guildBoss.gb_ham_sat.name", DescKey = "guildBoss.gb_ham_sat.desc",
                EnemyId = "cau_truc", Level = 6, BossSlot = 1, HpPerMember = 40_000,
                Escorts = [P("kep_neo", 0, 6), P("kep_neo", 2, 6), P("bo_sac", 4, 6)],
                EnemyPolicy = PolicyId.Reserve, EnemyAi = new AiProfile(AiStyle.Balanced),
                KillReward = new Reward(150, 0), KillContribution = 50,
            },
            new GuildBossDef
            {
                Id = "gb_san_ho", Tier = 2, NameKey = "guildBoss.gb_san_ho.name", DescKey = "guildBoss.gb_san_ho.desc",
                EnemyId = "tim_re", Level = 9, BossSlot = 4, HpPerMember = 10_000,
                Escorts = [P("tuong_re", 0, 9), P("tuong_re", 1, 9), P("bau_bao_tu", 5, 9)],
                Summons = [new SummonRef("mam_non", 9)],
                EnemyPolicy = PolicyId.Reserve, EnemyAi = new AiProfile(AiStyle.Balanced),
                KillReward = new Reward(250, 0), KillContribution = 50,
            },
            new GuildBossDef
            {
                Id = "gb_mat_bao", Tier = 3, NameKey = "guildBoss.gb_mat_bao.name", DescKey = "guildBoss.gb_mat_bao.desc",
                EnemyId = "bao_vanh_dai", Level = 12, BossSlot = 4, HpPerMember = 17_000,
                Escorts = [P("coc_phat_xung", 0, 12), P("coc_phat_xung", 1, 12), P("coc_phat_xung", 2, 12), P("may_ham", 3, 12), P("linh_vanh_dai", 5, 12)],
                Summons = [new SummonRef("coc_phat_xung", 12)],
                EnemyPolicy = PolicyId.Fortify, EnemyAi = new AiProfile(AiStyle.Balanced),
                KillReward = new Reward(350, 0), KillContribution = 50,
            },
        ],
        Shop =
        [
            new("shop_dv_s", "guildShop.shop_dv_s.name", 40, new Reward(100, 0), 7, 1),
            new("shop_dv_m", "guildShop.shop_dv_m.name", 120, new Reward(320, 0), 3, 2),
            new("shop_hl_1", "guildShop.shop_hl_1.name", 250, new Reward(0, 1), 1, 3),
            new("shop_dv_l", "guildShop.shop_dv_l.name", 300, new Reward(850, 0), 1, 4),
            new("shop_hl_2", "guildShop.shop_hl_2.name", 450, new Reward(0, 2), 1, 5),
        ],
    };

    static GuildQuestDef Quest(string id, GuildQuestCounter counter, int target, int contribution, int guildXp) =>
        new(id, counter, target, contribution, guildXp, $"guildQuest.{id}.name", $"guildQuest.{id}.desc");
}

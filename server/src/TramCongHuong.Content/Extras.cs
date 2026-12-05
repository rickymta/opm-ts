using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>Hợp đồng cứu hộ, thử thách và bot đấu trường.</summary>
internal static class ExtraData
{
    static EnemyPlacement P(string enemyId, int slot, int level) => new(enemyId, slot, level);
    static IReadOnlyList<EnemyPlacement> W(params EnemyPlacement[] units) => units;
    static BattleHints H(string id) => new($"hint.{id}.mechanic", $"hint.{id}.defeat");

    public static readonly IReadOnlyList<ContractDef> Contracts =
    [
        new ContractDef { Id = "hd_diem_neo", HeroId = "diem_neo", CostTokens = 3, RequiresStageId = "z1s2",
            NameKey = "contract.hd_diem_neo.name", DescKey = "contract.hd_diem_neo.desc" },
        new ContractDef { Id = "hd_mu_suong", HeroId = "mu_suong", CostTokens = 5, RequiresStageId = "z2s1",
            NameKey = "contract.hd_mu_suong.name", DescKey = "contract.hd_mu_suong.desc" },
    ];

    static ChallengeDef Challenge(string id, ChallengeKind kind, string requires, IReadOnlyList<IReadOnlyList<EnemyPlacement>> waves,
        ObjectiveDef objective, int maxAlly, int recLevel, PolicyId? policy, AiProfile ai, Reward first, Reward replay,
        DeviceRef? device = null) => new()
    {
        Id = id, Kind = kind, NameKey = $"challenge.{id}.name", DescKey = $"challenge.{id}.desc", RuleKey = $"challenge.{id}.rule",
        RequiresStageId = requires, Waves = waves, Objective = objective, Device = device, MaxAllyUnits = maxAlly,
        RecommendedLevel = recLevel, EnemyPolicy = policy, EnemyAi = ai, FirstClearReward = first, ReplayReward = replay, Hints = H(id),
    };

    public static readonly IReadOnlyList<ChallengeDef> Challenges =
    [
        Challenge("tt_song_sot_1", ChallengeKind.Survival, "z1s3",
            [W(P("tru_chan", 0, 4), P("kep_neo", 1, 4), P("tru_chan", 2, 4), P("sung_dinh", 3, 4), P("bo_sac", 4, 4), P("sung_dinh", 5, 4))],
            new ObjectiveDef { SurviveRounds = 5 }, 5, 3, PolicyId.Reserve, new AiProfile(AiStyle.Aggressive),
            new Reward(220, 2), new Reward(66, 0)),
        Challenge("tt_song_sot_2", ChallengeKind.Survival, "z2s4",
            [W(P("tuong_re", 0, 8), P("day_leo", 1, 8), P("tuong_re", 2, 8), P("ong_tho", 3, 8), P("bau_bao_tu", 4, 8), P("day_leo", 5, 8))],
            new ObjectiveDef { SurviveRounds = 6 }, 6, 6, PolicyId.Fortify, new AiProfile(AiStyle.Aggressive),
            new Reward(520, 3), new Reward(156, 0)),
        Challenge("tt_bao_ve_1", ChallengeKind.Protect, "z1s4",
            [W(P("kep_neo", 0, 5), P("kep_neo", 1, 5), P("tru_chan", 2, 5), P("sung_dinh", 3, 5), P("sung_dinh", 5, 5))],
            new ObjectiveDef { ProtectTag = "device" }, 5, 3, null, new AiProfile(AiStyle.Aggressive, "device"),
            new Reward(300, 2), new Reward(90, 0), new DeviceRef("may_phat", 4, 5)),
        Challenge("tt_bao_ve_2", ChallengeKind.Protect, "z3s2",
            [W(P("tu_phong", 0, 10), P("linh_vanh_dai", 1, 11), P("tu_phong", 2, 10), P("sung_dinh", 3, 10), P("ong_tho", 5, 11))],
            new ObjectiveDef { ProtectTag = "device" }, 5, 7, PolicyId.Reserve, new AiProfile(AiStyle.Aggressive, "device"),
            new Reward(760, 3), new Reward(228, 0), new DeviceRef("may_phat", 4, 11)),
    ];

    static ArenaBotDef Bot(string id, int rating, PolicyId policy, AiStyle style, int reward, int level, params BotMember[] team) => new()
    {
        Id = id, NameKey = $"bot.{id}.name", StyleKey = $"bot.{id}.style", Rating = rating, Team = team, Policy = policy,
        Ai = new AiProfile(style), FirstWinReward = new Reward(reward, 2), Hints = H(id),
    };

    public static readonly IReadOnlyList<ArenaBotDef> ArenaBots =
    [
        Bot("bot_bua_ta", 1050, PolicyId.Reserve, AiStyle.Aggressive, 100, 3,
            new BotMember("canh_vit", 1, 3), new BotMember("khoan_tang", 3, 3), new BotMember("tia_noi", 4, 3)),
        Bot("bot_tuong_thanh", 1120, PolicyId.Fortify, AiStyle.Defensive, 150, 5,
            new BotMember("de_chan", 1, 5), new BotMember("diem_neo", 0, 5), new BotMember("va_mach", 4, 5)),
        Bot("bot_suong_mu", 1200, PolicyId.Reserve, AiStyle.Control, 200, 7,
            new BotMember("tia_noi", 1, 7), new BotMember("mu_suong", 3, 7), new BotMember("do_song", 4, 7)),
        Bot("bot_xuyen_tang", 1290, PolicyId.Fortify, AiStyle.Balanced, 250, 9,
            new BotMember("khoan_tang", 0, 9), new BotMember("va_mach", 4, 9), new BotMember("do_song", 5, 9)),
    ];
}

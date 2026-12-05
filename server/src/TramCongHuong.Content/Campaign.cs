using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>3 khu × 4 màn. Slot: 0–2 tuyến trước, 3–5 tuyến sau, cột = slot % 3.</summary>
internal static class CampaignData
{
    static EnemyPlacement P(string enemyId, int slot, int level) => new(enemyId, slot, level);
    static IReadOnlyList<EnemyPlacement> W(params EnemyPlacement[] units) => units;

    static StageDef Stage(string id, string zoneId, int index, string archetype, bool boss, int recLevel,
        IReadOnlyList<IReadOnlyList<EnemyPlacement>> waves, PolicyId? policy, AiStyle ai, Reward first, Reward replay,
        bool tutorial = false, IReadOnlyList<SummonRef>? summons = null) => new()
    {
        Id = id,
        ZoneId = zoneId,
        Index = index,
        NameKey = $"stage.{id}.name",
        BriefingKey = $"stage.{id}.briefing",
        IsBoss = boss,
        Tutorial = tutorial ? true : null,
        Archetype = archetype,
        ArchetypeKey = $"archetype.{archetype}",
        Waves = waves,
        Summons = summons ?? [],
        RecommendedLevel = recLevel,
        EnemyPolicy = policy,
        EnemyAi = new AiProfile(ai),
        FirstClearReward = first,
        ReplayReward = replay,
        Hints = new BattleHints($"hint.{id}.mechanic", $"hint.{id}.defeat"),
    };

    static Reward R(int materials, int tokens, params string[] unlock) => new(materials, tokens, unlock);
    static Reward Replay(int materials) => new(materials, 0);

    public static readonly IReadOnlyList<ZoneDef> Zones =
    [
        new ZoneDef
        {
            Id = "ben_day_neo", Index = 1, NameKey = "zone.ben_day_neo.name", StoryIntroKey = "zone.ben_day_neo.intro",
            StoryOutroKey = "zone.ben_day_neo.outro", MechanicKeys = ["cover", "shield_taunt"],
            StageIds = ["z1s1", "z1s2", "z1s3", "z1s4"], BossId = "cau_truc",
        },
        new ZoneDef
        {
            Id = "vuon_noi", Index = 2, NameKey = "zone.vuon_noi.name", StoryIntroKey = "zone.vuon_noi.intro",
            StoryOutroKey = "zone.vuon_noi.outro", MechanicKeys = ["corrode", "summon", "mark"],
            StageIds = ["z2s1", "z2s2", "z2s3", "z2s4"], BossId = "tim_re",
        },
        new ZoneDef
        {
            Id = "vanh_dai", Index = 3, NameKey = "zone.vanh_dai.name", StoryIntroKey = "zone.vanh_dai.intro",
            StoryOutroKey = "zone.vanh_dai.outro", MechanicKeys = ["slow", "telegraph", "row_attack"],
            StageIds = ["z3s1", "z3s2", "z3s3", "z3s4"], BossId = "bao_vanh_dai",
        },
    ];

    public static readonly IReadOnlyList<StageDef> Stages =
    [
        // ───────── Khu 1 — Bến Dây Neo (địch cấp 1–4) ─────────
        Stage("z1s1", "ben_day_neo", 1, "swarm", false, 1,
            [W(P("kep_neo", 0, 1), P("kep_neo", 1, 1), P("kep_neo", 4, 1))],
            null, AiStyle.Aggressive, R(120, 1, "canh_vit"), Replay(36), tutorial: true),
        Stage("z1s2", "ben_day_neo", 2, "bulwark", false, 2,
            [W(P("kep_neo", 0, 2), P("kep_neo", 1, 2), P("kep_neo", 2, 2)),
             W(P("tru_chan", 1, 3), P("sung_dinh", 4, 3), P("kep_neo", 0, 3))],
            PolicyId.Fortify, AiStyle.Defensive, R(150, 1), Replay(45)),
        Stage("z1s3", "ben_day_neo", 3, "sustain", false, 2,
            [W(P("tru_chan", 0, 3), P("bo_sac", 3, 3), P("kep_neo", 2, 3)),
             W(P("tru_chan", 1, 4), P("bo_sac", 4, 4), P("sung_dinh", 5, 4), P("kep_neo", 0, 4))],
            PolicyId.Reserve, AiStyle.Balanced, R(180, 1), Replay(54)),
        Stage("z1s4", "ben_day_neo", 4, "sustain", true, 3,
            [W(P("cau_truc", 1, 4), P("bo_sac", 4, 4), P("kep_neo", 0, 4), P("kep_neo", 2, 4))],
            PolicyId.Reserve, AiStyle.Balanced, R(260, 2, "do_song"), Replay(78)),

        // ───────── Khu 2 — Vườn Nổi (địch cấp 5–8) ─────────
        Stage("z2s1", "vuon_noi", 1, "corrosion", false, 3,
            [W(P("day_leo", 0, 5), P("day_leo", 2, 5), P("bau_bao_tu", 4, 5)),
             W(P("day_leo", 1, 6), P("ong_tho", 3, 6), P("ong_tho", 5, 6))],
            null, AiStyle.Balanced, R(380, 1), Replay(114)),
        Stage("z2s2", "vuon_noi", 2, "thicket", false, 4,
            [W(P("tuong_re", 0, 6), P("tuong_re", 1, 6), P("bau_bao_tu", 4, 6)),
             W(P("tuong_re", 1, 7), P("day_leo", 0, 7), P("ong_tho", 5, 7), P("bau_bao_tu", 3, 7))],
            PolicyId.Fortify, AiStyle.Defensive, R(430, 1), Replay(129)),
        Stage("z2s3", "vuon_noi", 3, "hive", false, 5,
            [W(P("mam_non", 0, 7), P("mam_non", 1, 7), P("mam_non", 2, 7), P("bau_bao_tu", 4, 7)),
             W(P("mam_non", 0, 8), P("mam_non", 2, 8), P("day_leo", 1, 8), P("ong_tho", 3, 8), P("bau_bao_tu", 5, 8))],
            null, AiStyle.Aggressive, R(480, 1), Replay(144)),
        Stage("z2s4", "vuon_noi", 4, "hive", true, 6,
            [W(P("tim_re", 4, 8), P("tuong_re", 0, 8), P("tuong_re", 1, 8), P("bau_bao_tu", 5, 8))],
            PolicyId.Reserve, AiStyle.Balanced, R(640, 2, "khoan_tang"), Replay(192),
            summons: [new SummonRef("mam_non", 8)]),

        // ───────── Khu 3 — Vành Đai Phát Điện (địch cấp 9–12) ─────────
        Stage("z3s1", "vanh_dai", 1, "battery", false, 6,
            [W(P("tu_phong", 0, 9), P("tu_phong", 2, 9), P("may_ham", 4, 9)),
             W(P("linh_vanh_dai", 1, 10), P("tu_phong", 3, 10), P("tu_phong", 5, 10))],
            PolicyId.Reserve, AiStyle.Aggressive, R(760, 1), Replay(228)),
        Stage("z3s2", "vanh_dai", 2, "relay", false, 7,
            [W(P("coc_phat_xung", 0, 10), P("coc_phat_xung", 2, 10), P("may_ham", 4, 10), P("tu_phong", 3, 10)),
             W(P("linh_vanh_dai", 0, 10), P("linh_vanh_dai", 2, 10), P("may_ham", 4, 10))],
            PolicyId.Fortify, AiStyle.Control, R(840, 1), Replay(252)),
        Stage("z3s3", "vanh_dai", 3, "lockdown", false, 8,
            [W(P("linh_vanh_dai", 0, 10), P("may_ham", 1, 10), P("tu_phong", 2, 10), P("tu_phong", 4, 10)),
             W(P("linh_vanh_dai", 0, 11), P("linh_vanh_dai", 1, 11), P("may_ham", 3, 11), P("may_ham", 5, 11))],
            PolicyId.Reserve, AiStyle.Control, R(920, 1), Replay(276)),
        Stage("z3s4", "vanh_dai", 4, "relay", true, 9,
            [W(P("bao_vanh_dai", 4, 12), P("coc_phat_xung", 0, 12), P("coc_phat_xung", 1, 12), P("coc_phat_xung", 2, 12),
               P("may_ham", 3, 12), P("linh_vanh_dai", 5, 12))],
            PolicyId.Fortify, AiStyle.Balanced, R(1200, 2), Replay(360),
            summons: [new SummonRef("coc_phat_xung", 12)]),
    ];
}

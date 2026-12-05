using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>Cổng truy cập nội dung thật của game. Bất biến, dựng một lần.</summary>
public static class GameContent
{
    public static ContentBundle Bundle { get; }
    public static IReadOnlyList<HeroDef> Heroes { get; }
    public static IReadOnlyDictionary<string, HeroDef> HeroById { get; }
    public static IReadOnlyList<EnemyDef> Enemies { get; }
    public static IReadOnlyDictionary<string, EnemyDef> EnemyById { get; }
    public static IReadOnlyList<ZoneDef> Zones { get; }
    public static IReadOnlyDictionary<string, ZoneDef> ZoneById { get; }
    public static IReadOnlyList<StageDef> Stages { get; }
    public static IReadOnlyDictionary<string, StageDef> StageById { get; }
    public static IReadOnlyList<ContractDef> Contracts { get; }
    public static IReadOnlyDictionary<string, ContractDef> ContractById { get; }
    public static IReadOnlyList<ChallengeDef> Challenges { get; }
    public static IReadOnlyDictionary<string, ChallengeDef> ChallengeById { get; }
    public static IReadOnlyList<ArenaBotDef> ArenaBots { get; }
    public static IReadOnlyDictionary<string, ArenaBotDef> ArenaBotById { get; }
    public static BalanceConfig Balance { get; }
    public static GuildConfig Guild { get; }
    public static IReadOnlyDictionary<string, GuildQuestDef> GuildQuestById { get; }
    public static IReadOnlyDictionary<string, GuildBossDef> GuildBossById { get; }
    public static IReadOnlyDictionary<string, GuildShopOfferDef> GuildShopById { get; }
    public static BattleRules Rules { get; }
    public static IReadOnlyDictionary<string, SkillDef> Skills { get; }

    static GameContent()
    {
        Bundle = new ContentBundle
        {
            Heroes = HeroData.All,
            Enemies = EnemyData.All,
            Zones = CampaignData.Zones,
            Stages = CampaignData.Stages,
            Contracts = ExtraData.Contracts,
            Challenges = ExtraData.Challenges,
            ArenaBots = ExtraData.ArenaBots,
            Balance = BalanceData.Config,
            Guild = GuildData.Config,
        };
        Heroes = Bundle.Heroes;
        HeroById = Index(Heroes, h => h.Id);
        Enemies = Bundle.Enemies;
        EnemyById = Index(Enemies, e => e.Id);
        Zones = Bundle.Zones;
        ZoneById = Index(Zones, z => z.Id);
        Stages = Bundle.Stages;
        StageById = Index(Stages, s => s.Id);
        Contracts = Bundle.Contracts;
        ContractById = Index(Contracts, c => c.Id);
        Challenges = Bundle.Challenges;
        ChallengeById = Index(Challenges, c => c.Id);
        ArenaBots = Bundle.ArenaBots;
        ArenaBotById = Index(ArenaBots, b => b.Id);
        Balance = Bundle.Balance;
        Guild = Bundle.Guild;
        GuildQuestById = Index(Guild.Quests, q => q.Id);
        GuildBossById = Index(Guild.Bosses, b => b.Id);
        GuildShopById = Index(Guild.Shop, o => o.Id);
        Rules = new BattleRules().Merge(Balance.Rules);
        Skills = Index(Heroes.SelectMany(h => h.Skills).Concat(Enemies.SelectMany(e => e.Skills)), s => s.Id);
    }

    static IReadOnlyDictionary<string, T> Index<T>(IEnumerable<T> items, Func<T, string> key)
    {
        var d = new Dictionary<string, T>();
        foreach (var i in items) d.TryAdd(key(i), i);
        return d;
    }

    /// <summary>hp/atk/def = round(base × (1 + growthPct/100 × (level − 1))), làm tròn xa số 0; spd giữ nguyên; cấp kẹp ≥ 1.</summary>
    public static Stats StatsAtLevel(Stats baseStats, int level, double growthPct)
    {
        var lv = Math.Max(1, level);
        var mult = 1 + growthPct / 100.0 * (lv - 1);
        int Scale(int v) => (int)Math.Round(v * mult, MidpointRounding.AwayFromZero);
        return new Stats(Scale(baseStats.Hp), Scale(baseStats.Atk), Scale(baseStats.Def), baseStats.Spd);
    }

    public static UnitTemplate BuildHeroTemplate(string heroId, int level)
    {
        if (!HeroById.TryGetValue(heroId, out var h)) throw new ArgumentException($"Nhân vật không tồn tại: {heroId}", nameof(heroId));
        return new UnitTemplate
        {
            DefId = h.Id, NameKey = h.NameKey, Role = h.Role, Level = Math.Max(1, level),
            Stats = StatsAtLevel(h.BaseStats, level, Balance.HeroGrowthPctPerLevel),
            Skills = h.Skills, Tags = h.Tags,
        };
    }

    public static UnitTemplate BuildEnemyTemplate(string enemyId, int level)
    {
        if (!EnemyById.TryGetValue(enemyId, out var e)) throw new ArgumentException($"Địch không tồn tại: {enemyId}", nameof(enemyId));
        return new UnitTemplate
        {
            DefId = e.Id, NameKey = e.NameKey, Role = e.Role, Level = Math.Max(1, level),
            Stats = StatsAtLevel(e.BaseStats, level, Balance.EnemyGrowthPctPerLevel),
            Skills = e.Skills, Tags = e.Tags, Script = e.Script, IsBoss = e.IsBoss, Inert = e.Inert,
        };
    }
}

using System.Security.Cryptography;
using System.Text;
using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>
/// Gói nội dung tĩnh gửi cho client qua `GET /api/content` — khớp `ContentCatalog` trong src/contracts/api.ts.
/// </summary>
public sealed record ContentCatalog
{
    /// <summary>Băm nội dung (SHA-256, 16 ký tự hex đầu); đổi khi dữ liệu đổi — dùng làm ETag.</summary>
    public string Version { get; init; } = "";
    public IReadOnlyList<HeroDef> Heroes { get; init; } = [];
    public IReadOnlyList<EnemyDef> Enemies { get; init; } = [];
    public IReadOnlyList<ZoneDef> Zones { get; init; } = [];
    public IReadOnlyList<StageDef> Stages { get; init; } = [];
    public IReadOnlyList<ContractDef> Contracts { get; init; } = [];
    public IReadOnlyList<ChallengeDef> Challenges { get; init; } = [];
    public IReadOnlyList<ArenaBotDef> ArenaBots { get; init; } = [];
    public BalanceConfig Balance { get; init; } = new();
    public GuildConfig Guild { get; init; } = new();
    /// <summary>Luật engine đang áp dụng (mặc định đã trộn `Balance.Rules`).</summary>
    public BattleRules Rules { get; init; } = new();
    public IReadOnlyDictionary<string, SkillDef> Skills { get; init; } = new Dictionary<string, SkillDef>();
    /// <summary>heroStats[heroId][level]; phần tử 0 không dùng (đặt giống cấp 1), tới maxLevel.</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<Stats>> HeroStats { get; init; } = new Dictionary<string, IReadOnlyList<Stats>>();
}

public static class ContentCatalogBuilder
{
    private static readonly Lazy<ContentCatalog> Cached = new(() => Build(GameContent.Bundle));
    private static readonly Lazy<string> CachedJson = new(() => EngineJson.Serialize(Cached.Value));

    /// <summary>Catalog của nội dung thật (dựng một lần).</summary>
    public static ContentCatalog Current => Cached.Value;

    /// <summary>JSON đã tuần tự hoá sẵn của <see cref="Current"/> (qua EngineJson.Options).</summary>
    public static string CurrentJson => CachedJson.Value;

    public static ContentCatalog Build(ContentBundle bundle)
    {
        var balance = bundle.Balance;
        var skills = new Dictionary<string, SkillDef>();
        foreach (var s in bundle.Heroes.SelectMany(static h => h.Skills).Concat(bundle.Enemies.SelectMany(static e => e.Skills)))
            skills.TryAdd(s.Id, s);
        var heroStats = new Dictionary<string, IReadOnlyList<Stats>>();
        foreach (var h in bundle.Heroes)
        {
            var list = new List<Stats>(balance.MaxLevel + 1);
            for (int level = 0; level <= balance.MaxLevel; level++)
                list.Add(GameContent.StatsAtLevel(h.BaseStats, Math.Max(1, level), balance.HeroGrowthPctPerLevel));
            heroStats[h.Id] = list;
        }
        var catalog = new ContentCatalog
        {
            Heroes = bundle.Heroes, Enemies = bundle.Enemies, Zones = bundle.Zones, Stages = bundle.Stages,
            Contracts = bundle.Contracts, Challenges = bundle.Challenges, ArenaBots = bundle.ArenaBots, Balance = balance, Guild = bundle.Guild,
            Rules = new BattleRules().Merge(balance.Rules), Skills = skills, HeroStats = heroStats,
        };
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(EngineJson.Serialize(catalog)));
        return catalog with { Version = Convert.ToHexString(hash)[..16].ToLowerInvariant() };
    }
}

using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

internal static class T
{
    /// <summary>Giờ cố định của test (UTC) — hàm miền nhận giờ làm tham số, không chờ đồng hồ thật.</summary>
    public static readonly DateTime Now = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);

    public static Profile Fresh() => ProfileFactory.CreateDefault();

    public static Profile Cleared(Profile p, params string[] stageIds)
    {
        var c = ProfileJson.Clone(p);
        foreach (var id in stageIds) c.Stages[id] = new StageProgress { Clears = 1, BestRounds = 5 };
        return c;
    }

    /// <summary>Hồ sơ đã qua mọi màn tới (và gồm) stageId.</summary>
    public static Profile ClearedUpTo(Profile p, string stageId)
    {
        var ids = GameContent.Stages.TakeWhile(s => s.Id != stageId).Select(s => s.Id).Append(stageId).ToArray();
        return Cleared(p, ids);
    }

    public static Profile WithResources(Profile p, int materials, int tokens)
    {
        var c = ProfileJson.Clone(p);
        c.Resources.Materials = materials;
        c.Resources.Tokens = tokens;
        return c;
    }

    public static Profile WithHeroes(Profile p, params string[] ids)
    {
        var c = ProfileJson.Clone(p);
        foreach (var id in ids) c.Roster.TryAdd(id, new RosterEntry { Level = 1 });
        return c;
    }

    public static BattleResult Res(BattleOutcome o, BattleEndReason r, int rounds = 5, double ally = 0.5, double enemy = 0.0)
        => new() { Outcome = o, Reason = r, Rounds = rounds, AllyScore = ally, EnemyScore = enemy };

    public static BattleResult Win(int rounds = 5) => Res(BattleOutcome.Victory, BattleEndReason.EnemiesDefeated, rounds, 0.8, 0);
    public static BattleResult Loss(int rounds = 5) => Res(BattleOutcome.Defeat, BattleEndReason.AlliesDefeated, rounds, 0, 0.6);
    public static BattleResult Draw(int rounds = 15) => Res(BattleOutcome.Draw, BattleEndReason.TimeoutScore, rounds, 0.4, 0.4);

    public static BattleStats Stats(params string[] allyHeroes)
    {
        var s = new BattleStats();
        int i = 0;
        foreach (var h in allyHeroes) s.Units[$"a{i++}"] = new UnitBattleStats { DefId = h, Side = Side.Ally };
        s.Units["e0"] = new UnitBattleStats { DefId = "kep_neo", Side = Side.Enemy };
        s.Sides.Ally.SkillsUsed = 3;
        return s;
    }

    public static BattleContext Ctx(BattleMode mode, string contentId, string runId, bool forfeited = false)
        => new($"b-{runId}", mode, contentId, runId, forfeited);

    public static string?[] Team(params (int Slot, string Hero)[] units)
    {
        var a = new string?[6];
        foreach (var (s, h) in units) a[s] = h;
        return a;
    }

    public static string?[] Default => [null, "de_chan", null, "tia_noi", null, "va_mach"];

    public static string RepoRoot([System.Runtime.CompilerServices.CallerFilePath] string path = "")
    {
        var dir = new DirectoryInfo(Path.GetDirectoryName(path)!);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "locales"))) dir = dir.Parent;
        return dir?.FullName ?? throw new DirectoryNotFoundException("Không tìm thấy thư mục gốc repo (locales/)");
    }
}

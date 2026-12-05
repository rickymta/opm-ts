using System.Globalization;
using System.Text.Json.Nodes;
using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

public static class ProfileSanitizer
{
    const int MaxResource = 999_999_999;

    /// <summary>Kiểm TỪNG trường của một tài liệu v2 (JsonNode): sai kiểu/thiếu → mặc định, kẹp số, bỏ id lạ, sửa đội
    /// hình sai, luôn có 3 nhân vật khởi đầu. Không bao giờ ném.</summary>
    public static Profile Sanitize(JsonNode? raw)
    {
        try { return SanitizeCore(raw as JsonObject); }
        catch { return ProfileFactory.CreateDefault(); }
    }

    /// <summary>Như <see cref="Sanitize"/> nhưng để ngoại lệ thoát ra — ProfileMigrator.Load dùng để đánh dấu `Recovered`
    /// thay vì âm thầm thay hồ sơ bằng bản mới.</summary>
    internal static Profile SanitizeOrThrow(JsonObject doc) => SanitizeCore(doc);

    // ── Đọc an toàn ────────────────────────────────────────────────────────────────
    static double? Num(JsonNode? n)
    {
        try
        {
            if (n is JsonValue v && v.GetValueKind() == System.Text.Json.JsonValueKind.Number
                && double.TryParse(n.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d)
                && double.IsFinite(d)) return d;
        }
        catch { }
        return null;
    }

    static int? IntIn(JsonNode? n, int min, int max)
    {
        var d = Num(n);
        if (d is null) return null;
        return (int)Math.Clamp(Math.Floor(d.Value), min, max);
    }

    static int IntOr(JsonNode? n, int min, int max, int dflt) => IntIn(n, min, max) ?? dflt;

    static bool? Bool(JsonNode? n)
    {
        try { if (n is JsonValue v && v.GetValueKind() is System.Text.Json.JsonValueKind.True or System.Text.Json.JsonValueKind.False) return v.GetValue<bool>(); }
        catch { }
        return null;
    }

    static string? Str(JsonNode? n)
    {
        try { if (n is JsonValue v && v.GetValueKind() == System.Text.Json.JsonValueKind.String) return v.GetValue<string>(); }
        catch { }
        return null;
    }

    static T? Enm<T>(JsonNode? n) where T : struct, Enum
    {
        var s = Str(n);
        if (s is null) return null;
        foreach (var name in Enum.GetNames<T>())
            if (string.Equals(name, s, StringComparison.OrdinalIgnoreCase)) return Enum.Parse<T>(name);
        return null;
    }

    static JsonObject? Obj(JsonNode? n) => n as JsonObject;

    // ── Lõi ────────────────────────────────────────────────────────────────────────
    static Profile SanitizeCore(JsonObject? doc)
    {
        var p = ProfileFactory.CreateDefault();
        if (doc is null) return p;
        int maxLevel = Math.Max(1, GameContent.Balance.MaxLevel);

        // resources
        var res = Obj(doc["resources"]);
        p.Resources.Materials = IntOr(res?["materials"], 0, MaxResource, p.Resources.Materials);
        p.Resources.Tokens = IntOr(res?["tokens"], 0, MaxResource, p.Resources.Tokens);

        // roster
        p.Roster = [];
        var roster = Obj(doc["roster"]);
        foreach (var id in ContentIds.Heroes)
        {
            if (roster is null || !roster.ContainsKey(id) || Obj(roster[id]) is null) continue;
            int level = IntOr(Obj(roster[id])?["level"], 1, maxLevel, 1);
            p.Roster[id] = new RosterEntry { Level = level };
        }
        foreach (var id in ContentIds.StarterHeroes)
            if (!p.Roster.ContainsKey(id)) p.Roster[id] = new RosterEntry { Level = 1 };

        // stages / challenges
        p.Stages = [];
        var stages = Obj(doc["stages"]);
        foreach (var id in ContentIds.Stages)
            if (Obj(stages?[id]) is { } sp) p.Stages[id] = Progress(sp);
        p.Challenges = [];
        var challenges = Obj(doc["challenges"]);
        foreach (var c in GameContent.Challenges)
            if (Obj(challenges?[c.Id]) is { } cp) p.Challenges[c.Id] = Progress(cp);

        // contracts (+ hero của hợp đồng phải có trong roster)
        p.Contracts = [];
        if (doc["contracts"] is JsonArray ca)
            foreach (var item in ca)
            {
                var id = Str(item);
                if (id is null || p.Contracts.Contains(id) || !GameContent.ContractById.TryGetValue(id, out var def)) continue;
                p.Contracts.Add(id);
                if (GameContent.HeroById.ContainsKey(def.HeroId) && !p.Roster.ContainsKey(def.HeroId))
                    p.Roster[def.HeroId] = new RosterEntry { Level = 1 };
            }

        // formations
        var fm = Obj(doc["formations"]);
        p.Formations = new Formations
        {
            Campaign = SanitizeFormation(fm?["campaign"], p, GameContent.Balance.Campaign.MaxAllyUnits),
            Arena = SanitizeFormation(fm?["arena"], p, GameContent.Balance.Arena.MaxAllyUnits),
        };

        // policies
        var pol = Obj(doc["policies"]);
        p.Policies = new Policies
        {
            Campaign = Enm<PolicyId>(pol?["campaign"]) ?? PolicyId.Reserve,
            Arena = Enm<PolicyId>(pol?["arena"]) ?? PolicyId.Reserve,
        };

        // arena
        var ar = Obj(doc["arena"]);
        p.Arena = new ArenaRecord
        {
            Rating = IntOr(ar?["rating"], 0, MaxResource, GameContent.Balance.Arena.StartRating),
            Wins = IntOr(ar?["wins"], 0, MaxResource, 0),
            Losses = IntOr(ar?["losses"], 0, MaxResource, 0),
            Draws = IntOr(ar?["draws"], 0, MaxResource, 0),
        };
        var bots = Obj(ar?["bots"]);
        foreach (var bot in GameContent.ArenaBots)
            if (Obj(bots?[bot.Id]) is { } b)
                p.Arena.Bots[bot.Id] = new BotRecord
                {
                    Wins = IntOr(b["wins"], 0, MaxResource, 0),
                    Losses = IntOr(b["losses"], 0, MaxResource, 0),
                    Draws = IntOr(b["draws"], 0, MaxResource, 0),
                };

        // giao dịch
        p.ClaimedTx = StringList(doc["claimedTx"]);
        var recent = StringList(doc["recentRunTx"]);
        if (recent.Count > Profile.RecentRunTxCapacity) recent = recent.GetRange(recent.Count - Profile.RecentRunTxCapacity, Profile.RecentRunTxCapacity);
        p.RecentRunTx = recent;
        // Quyền nhận phải khớp tiến độ: mốc đã đạt thì giao dịch mốc coi như đã nhận (không bao giờ cấp lại thưởng lần đầu).
        void Claim(string tx) { if (!p.ClaimedTx.Contains(tx)) p.ClaimedTx.Add(tx); }
        foreach (var (id, prog) in p.Stages) if (prog.Clears > 0) Claim($"stage:{id}:first");
        foreach (var (id, prog) in p.Challenges) if (prog.Clears > 0) Claim($"challenge:{id}:first");
        foreach (var id in p.Contracts) Claim($"contract:{id}");
        foreach (var (id, rec) in p.Arena.Bots) if (rec.Wins > 0) Claim($"arena:{id}:first");
        // Bộ đếm lượt chơi luôn vượt mọi runId còn trong vòng đệm (không cấp lại runId đã ghi nhận), và không tràn số.
        int maxSeen = 0;
        foreach (var tx in recent) if (Rewards.RunSeqOfTx(tx) is int seq) maxSeen = Math.Max(maxSeen, seq);
        p.NextRunSeq = Math.Clamp(Math.Max(IntOr(doc["nextRunSeq"], 1, MaxResource, 1), Math.Min(maxSeen, MaxResource - 1) + 1), 1, MaxResource);

        // tutorial
        bool z1s1Cleared = p.Stages.TryGetValue("z1s1", out var z) && z.Clears > 0;
        p.Tutorial = Enm<TutorialStep>(doc["tutorial"]) ?? (z1s1Cleared ? TutorialStep.Done : TutorialStep.Battle);

        // phe + mốc mở đầu: phe lạ → chưa chọn; mốc lạ hoặc mâu thuẫn với phe → suy lại cho nhất quán
        p.Faction = Enm<FactionId>(doc["faction"]);
        p.Onboarding = Onboarding.Normalize(p, Enm<OnboardingStep>(doc["onboarding"]));

        p.EndingSeen = Bool(doc["endingSeen"]) ?? false;

        // settings
        var st = Obj(doc["settings"]);
        var dflt = new Settings();
        double volume = Num(st?["volume"]) ?? dflt.Volume;
        p.Settings = new Settings
        {
            Muted = Bool(st?["muted"]) ?? dflt.Muted,
            Volume = Math.Clamp(volume, 0, 1),
            ReducedMotion = Enm<ReducedMotion>(st?["reducedMotion"]) ?? dflt.ReducedMotion,
            BattleSpeed = Enm<BattleSpeed>(st?["battleSpeed"]) ?? dflt.BattleSpeed,
            AutoBattle = Bool(st?["autoBattle"]) ?? dflt.AutoBattle,
            LogCollapsed = Bool(st?["logCollapsed"]) ?? dflt.LogCollapsed,
        };

        // stats
        var ss = Obj(doc["stats"]);
        p.Stats = new ProfileStats
        {
            Battles = IntOr(ss?["battles"], 0, MaxResource, 0),
            Wins = IntOr(ss?["wins"], 0, MaxResource, 0),
            Losses = IntOr(ss?["losses"], 0, MaxResource, 0),
            Draws = IntOr(ss?["draws"], 0, MaxResource, 0),
            TotalRounds = IntOr(ss?["totalRounds"], 0, MaxResource, 0),
        };
        var usage = Obj(ss?["heroUsage"]);
        foreach (var id in ContentIds.Heroes)
            if (IntIn(usage?[id], 0, MaxResource) is { } n) p.Stats.HeroUsage[id] = n;

        p.Supply = SanitizeSupply(Obj(doc["supply"]), p);

        p.Version = Profile.CurrentVersion;
        return p;
    }

    /// <summary>Khối `supply` (Trạm Tiếp Tế): mốc sai định dạng → null, chưa mở trạm → mốc null, ngày sai → null,
    /// `recentTx` chỉ giữ `supply:*` (16 cuối), `collectCount` không bao giờ thấp hơn số thứ tự tx nhận đã ghi.</summary>
    static SupplyState SanitizeSupply(JsonObject? raw, Profile p)
    {
        var s = new SupplyState();
        if (raw is null) return s;

        if (Str(raw["accrualStartAt"]) is { } at && GameCalendar.TryParseUtc(at, out var utc))
            s.AccrualStartAt = GameCalendar.FormatUtc(utc);
        if (Str(raw["lastDailyDay"]) is { } day && IsValidGameDay(day)) s.LastDailyDay = day;

        var tx = StringList(raw["recentTx"]).Where(t => t.StartsWith("supply:", StringComparison.Ordinal)).ToList();
        if (tx.Count > SupplyState.RecentTxCapacity) tx = tx.GetRange(tx.Count - SupplyState.RecentTxCapacity, SupplyState.RecentTxCapacity);
        s.RecentTx = tx;

        int count = IntOr(raw["collectCount"], 0, 999_999_999, 0);
        foreach (var t in tx)
            if (t.StartsWith("supply:collect:", StringComparison.Ordinal)
                && int.TryParse(t.AsSpan("supply:collect:".Length), NumberStyles.None, CultureInfo.InvariantCulture, out var n))
                count = Math.Max(count, n);
        s.CollectCount = count;

        // Không tích luỹ khi đang khoá.
        if (!Supply.IsUnlocked(p)) s.AccrualStartAt = null;
        return s;
    }

    static bool IsValidGameDay(string s) =>
        s.Length == 10 && s.All(c => char.IsAsciiDigit(c) || c == '-') && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    static StageProgress Progress(JsonObject o) => new()
    {
        Clears = IntOr(o["clears"], 0, MaxResource, 0),
        BestRounds = IntOr(o["bestRounds"], 0, MaxResource, 0),
    };

    static List<string> StringList(JsonNode? n)
    {
        var list = new List<string>();
        if (n is JsonArray a)
            foreach (var item in a)
                if (Str(item) is { } s && !list.Contains(s)) list.Add(s);
        return list;
    }

    static string?[] SanitizeFormation(JsonNode? node, Profile p, int maxUnits)
    {
        if (node is not JsonArray arr || arr.Count != 6) return ProfileFactory.DefaultTeam();
        var slots = new string?[6];
        int count = 0;
        for (int i = 0; i < 6; i++)
        {
            var id = Str(arr[i]);
            if (id is null || !p.Roster.ContainsKey(id) || Array.IndexOf(slots, id) >= 0) continue;
            if (count >= maxUnits) continue; // quá số lượng → bỏ từ slot lớn
            slots[i] = id;
            count++;
        }
        return count == 0 ? ProfileFactory.DefaultTeam() : slots;
    }
}

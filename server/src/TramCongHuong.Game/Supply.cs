using System.Globalization;
using TramCongHuong.Content;

namespace TramCongHuong.Game;

public sealed record SupplyGrant(Profile Profile, GrantedReward Granted);

/// <summary>
/// Luật Trạm Tiếp Tế (docs/DAC-TA-TRAM-TIEP-TE.md mục 2): kho Đồng Vàng tự tích luỹ theo giờ + rương hằng ngày.
/// Mọi hàm THUẦN: giờ do người gọi truyền vào (`utcNow`, lấy từ CommandContext.Now), số học nguyên `long`, không `double`.
/// </summary>
public static class Supply
{
    public const long HourMs = 3_600_000;
    const string CollectPrefix = "supply:collect:";
    const string DailyPrefix = "supply:daily:";

    static SupplyBalance Cfg => GameContent.Balance.Supply;

    public static bool IsUnlocked(Profile p) => Progression.IsStageCleared(p, Cfg.UnlockStageId);

    /// <summary>`ratePerHour(c) = BaseRatePerHour + RatePerClearedStage·c`, c = số màn chiến dịch đã qua.</summary>
    public static int RatePerHour(Profile p) => Cfg.BaseRatePerHour + Cfg.RatePerClearedStage * Progression.CampaignProgress(p).Cleared;

    public static int Cap(Profile p) => RatePerHour(p) * Cfg.CapHours;

    /// <summary>Lượng trong kho tại `utcNow` (0 khi chưa mở; anchor null → đầy sẵn; đồng hồ lùi → 0).</summary>
    public static int StoredAt(Profile p, DateTime utcNow)
    {
        if (!IsUnlocked(p)) return 0;
        int cap = Cap(p);
        if (!GameCalendar.TryParseUtc(p.Supply.AccrualStartAt, out var anchor)) return cap;
        long elapsedMs = Math.Max(0, ElapsedMs(anchor, utcNow));
        long stored = (long)RatePerHour(p) * elapsedMs / HourMs;
        return (int)Math.Min(cap, stored);
    }

    /// <summary>
    /// Đối chiếu khối `supply` của hồ sơ với SỔ THƯỞNG (nguồn sự thật không thể mất cùng hồ sơ). Nếu hồ sơ bị đặt lại/khôi phục mà sổ còn dòng cũ,
    /// `collectCount` tụt xuống dưới số lớn nhất đã ghi → tx `supply:collect:{n}` kế tiếp sẽ trùng (unique) và kẹt mãi. Hàm nâng `collectCount`
    /// lên `maxCollectTx` và `lastDailyDay` lên `dailyDay` nếu sổ đã có rương của ngày đó. Trả CHÍNH hồ sơ vào nếu không có gì đổi.
    /// Định dạng tx giữ nguyên: `supply:collect:{collectCount+1}`, `supply:daily:{yyyy-MM-dd}`.
    /// </summary>
    public static Profile ReconcileWithLedger(Profile p, int maxCollectTx, string? dailyDayInLedger)
    {
        var raiseCollect = maxCollectTx > p.Supply.CollectCount;
        var raiseDaily = dailyDayInLedger is not null && (p.Supply.LastDailyDay is null || string.CompareOrdinal(p.Supply.LastDailyDay, dailyDayInLedger) < 0);
        if (!raiseCollect && !raiseDaily) return p;
        var c = ProfileJson.Clone(p);
        if (raiseCollect) c.Supply.CollectCount = maxCollectTx;
        if (raiseDaily) c.Supply.LastDailyDay = dailyDayInLedger;
        return c;
    }

    /// <summary>Số n lớn nhất trong các tx `supply:collect:{n}` (0 nếu không có / sai dạng).</summary>
    public static int MaxCollectTx(IEnumerable<string> txIds)
    {
        var max = 0;
        foreach (var t in txIds)
            if (t.StartsWith(CollectPrefix, StringComparison.Ordinal)
                && int.TryParse(t.AsSpan(CollectPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var n))
                max = Math.Max(max, n);
        return max;
    }

    /// <summary>Nhận Đồng Vàng trong kho. Ném Locked("supply") | SupplyEmpty.</summary>
    public static SupplyGrant Collect(Profile p, DateTime utcNow)
    {
        if (!IsUnlocked(p)) throw new GameException(GameErrorCode.Locked, "supply");
        int stored = StoredAt(p, utcNow);
        if (stored < 1) throw new GameException(GameErrorCode.SupplyEmpty);

        int cap = Cap(p);
        int rate = RatePerHour(p);
        string txId = CollectPrefix + (p.Supply.CollectCount + 1).ToString(CultureInfo.InvariantCulture);
        var reward = new Reward(stored, 0);
        var grant = Rewards.Grant(p, txId, reward, RewardScope.Supply);
        // Sanitizer bảo đảm `collectCount` vượt mọi tx đã ghi: tx nhận không thể trùng.
        if (!grant.Granted) throw new InvalidOperationException($"Giao dịch {txId} đã tồn tại dù collectCount chưa tăng.");

        var next = grant.Profile;
        next.Supply.CollectCount = p.Supply.CollectCount + 1;
        if (!GameCalendar.TryParseUtc(p.Supply.AccrualStartAt, out var anchor) || stored >= cap)
        {
            // Lần đầu hoặc đang đầy: mốc = bây giờ (phần dư khi đầy bị bỏ). Cắt về ms như định dạng lưu.
            GameCalendar.TryParseUtc(GameCalendar.FormatUtc(utcNow), out anchor);
            next.Supply.AccrualStartAt = GameCalendar.FormatUtc(anchor);
        }
        else
        {
            // Dời mốc đúng bằng thời gian "đã dùng" để giữ phần lẻ: ceil(stored·H/rate) ≤ elapsed nên không vượt `now`.
            long used = CeilDiv((long)stored * HourMs, rate);
            next.Supply.AccrualStartAt = GameCalendar.FormatUtc(anchor.AddMilliseconds(used));
        }
        return new SupplyGrant(next, new GrantedReward(txId, GrantKind.SupplyCollect, reward));
    }

    /// <summary>Mở rương hằng ngày. Ném Locked("supply") | SupplyDailyClaimed.</summary>
    public static SupplyGrant ClaimDaily(Profile p, DateTime utcNow)
    {
        if (!IsUnlocked(p)) throw new GameException(GameErrorCode.Locked, "supply");
        string day = GameCalendar.GameDay(utcNow);
        // `≥`: đồng hồ lùi không mở lại rương.
        if (p.Supply.LastDailyDay is { } last && string.CompareOrdinal(last, day) >= 0)
            throw new GameException(GameErrorCode.SupplyDailyClaimed);

        var reward = DailyCrate(p);
        string txId = DailyPrefix + day;
        var grant = Rewards.Grant(p, txId, new Reward(reward.Materials, reward.Tokens), RewardScope.Supply);
        if (!grant.Granted) throw new GameException(GameErrorCode.SupplyDailyClaimed);

        var next = grant.Profile;
        next.Supply.LastDailyDay = day;
        return new SupplyGrant(next, new GrantedReward(txId, GrantKind.SupplyDaily, new Reward(reward.Materials, reward.Tokens)));
    }

    public static SupplyDerived Derive(Profile p, DateTime utcNow)
    {
        var cfg = Cfg;
        if (!IsUnlocked(p))
            return new SupplyDerived { Unlocked = false, RequiredStageId = cfg.UnlockStageId, CapHours = cfg.CapHours };

        int rate = RatePerHour(p), cap = Cap(p), stored = StoredAt(p, utcNow);
        bool full = stored >= cap;
        string? anchor = p.Supply.AccrualStartAt;
        string? fullAt = null;
        if (!full && GameCalendar.TryParseUtc(anchor, out var a))
            fullAt = GameCalendar.FormatUtc(a.AddMilliseconds(CeilDiv((long)cap * HourMs, rate)));
        string day = GameCalendar.GameDay(utcNow);
        return new SupplyDerived
        {
            Unlocked = true,
            RequiredStageId = cfg.UnlockStageId,
            RatePerHour = rate,
            CapAmount = cap,
            CapHours = cfg.CapHours,
            StoredAmount = stored,
            AccrualStartAt = anchor,
            FullAt = fullAt,
            IsFull = full,
            DailyAvailable = p.Supply.LastDailyDay is not { } last || string.CompareOrdinal(last, day) < 0,
            NextDailyAt = GameCalendar.FormatUtc(GameCalendar.NextDailyResetUtc(utcNow)),
            DailyCrate = DailyCrate(p),
        };
    }

    static SupplyDailyCrate DailyCrate(Profile p) => new(RatePerHour(p) * Cfg.DailyCrateRateHours, Cfg.DailyCrateTokens);

    static long ElapsedMs(DateTime from, DateTime to)
    {
        if (to.Kind == DateTimeKind.Local) throw new ArgumentException("Giờ phải là UTC, không nhận Local.", nameof(to));
        return (to.Ticks - from.Ticks) / TimeSpan.TicksPerMillisecond;
    }

    static long CeilDiv(long a, long b) => (a + b - 1) / b;
}

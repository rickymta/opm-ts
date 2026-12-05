using static TramCongHuong.Engine.Targeting;

namespace TramCongHuong.Engine;

/// <summary>
/// AI dùng chung cho chế độ Auto, phe địch và bot đấu trường. Thuần và tất định (không RNG; hoà điểm → kỹ năng
/// khai báo trước, neo nhỏ trước). Mọi lựa chọn đều lấy từ <see cref="BattleEngine.GetSkillOptions"/> nên luôn hợp lệ,
/// và được chấm điểm bằng chính bộ giải (preview) — AI không tự tính luật.
/// "Đơn vị giá trị" để so mọi thứ với nhau là HP: sát thương, hồi, khiên tính theo điểm HP; điện và trạng thái
/// quy đổi theo ATK trung bình của đội.
/// </summary>
internal static class BattleAi
{
    private readonly record struct Weights(double Damage, double Kill, double Heal, double Guard, double Debuff, double Cost);

    private static Weights For(AiStyle style) => style switch
    {
        AiStyle.Aggressive => new Weights(Damage: 1.25, Kill: 1.6, Heal: 0.8, Guard: 0.6, Debuff: 0.8, Cost: 0.6),
        AiStyle.Defensive => new Weights(Damage: 0.9, Kill: 1.0, Heal: 1.4, Guard: 1.6, Debuff: 0.9, Cost: 1.0),
        AiStyle.Control => new Weights(Damage: 0.95, Kill: 1.0, Heal: 1.0, Guard: 1.0, Debuff: 1.8, Cost: 0.9),
        _ => new Weights(Damage: 1.0, Kill: 1.0, Heal: 1.0, Guard: 1.0, Debuff: 1.0, Cost: 1.0),
    };

    public static BattleAction Choose(BattleState state)
    {
        var unit = BattleEngine.GetActiveUnit(state) ?? throw new InvalidOperationException("Không có đơn vị nào đang tới lượt.");
        if (unit.Script is not null && BattleResolver.ResolveScripted(state, unit) is { } scripted) return scripted;

        BattleAction? best = null;
        double bestScore = double.NegativeInfinity;
        foreach (var opt in BattleEngine.GetSkillOptions(state, unit.Uid))
        {
            if (!opt.Usable) continue;
            foreach (var target in opt.Targets)
            {
                double score = Score(state, unit, opt.Skill, target);
                if (score > bestScore + 1e-9)
                {
                    bestScore = score;
                    best = new BattleAction(unit.Uid, opt.Skill.Id, target.Anchor);
                }
            }
        }
        return best ?? throw new InvalidOperationException($"Đơn vị {unit.Uid} không có hành động hợp lệ.");
    }

    /// <summary>Chọn đích tốt nhất cho một kỹ năng đã định (dùng khi lập ý định / chọn lại đích của kịch bản).</summary>
    public static TargetOption PickTarget(BattleState state, BattleUnit unit, SkillDef skill, IReadOnlyList<TargetOption> options)
    {
        TargetOption best = options[0];
        double bestScore = double.NegativeInfinity;
        foreach (var o in options)
        {
            double score = Score(state, unit, skill, o);
            if (score > bestScore + 1e-9) { bestScore = score; best = o; }
        }
        return best;
    }

    private static double TeamAtk(BattleState s, Side side)
    {
        double sum = 0; int n = 0;
        foreach (var u in s.Units)
            if (u.Side == side && IsLiving(u) && !u.Inert) { sum += Effective(u).Atk; n++; }
        return n == 0 ? 20 : Math.Max(20, sum / n);
    }

    private static double Score(BattleState s, BattleUnit unit, SkillDef skill, TargetOption option)
    {
        var ai = s.Sides[unit.Side].Ai;
        var w = For(ai.Style);
        var sim = BattleEngine.Simulate(s, unit, skill, option);
        double teamAtk = TeamAtk(s, unit.Side);
        double energyUnit = 0.25 * teamAtk;
        double oppAtkMax = 1;
        foreach (var u in s.Units)
            if (u.Side != unit.Side && IsLiving(u)) oppAtkMax = Math.Max(oppAtkMax, Effective(u).Atk);

        double score = 0;
        foreach (var e in sim.Preview.Entries)
        {
            var before = Find(s, e.Uid);
            if (before is null) continue; // đơn vị vừa được triệu hồi
            var after = Find(sim.After, e.Uid);
            double hpRatio = before.MaxHp > 0 ? (double)before.Hp / before.MaxHp : 0;
            if (e.Side != unit.Side)
            {
                // ── Phe đối phương: sát thương, hạ gục, trạng thái bất lợi ──
                double dmg = e.HpLost + 0.4 * e.ShieldAbsorbed;
                double v = dmg * (1 + 0.5 * (1 - hpRatio)) * RoleWeight(before.Role) * w.Damage;
                if (e.Lethal) v += (1.5 * teamAtk + (before.IsBoss ? 2.0 * teamAtk : 0)) * w.Kill;
                if (ai.FocusTag is { } tag && before.Tags.Contains(tag)) v = v * 2 + (dmg > 0 ? teamAtk : 0);
                double threat = 0.75 + 0.5 * (Effective(before).Atk / oppAtkMax);
                double debuff = 0;
                if (!e.Lethal)
                {
                    foreach (var st in e.Statuses) debuff += DebuffValue(s, before, after, st, teamAtk, threat);
                    foreach (var st in e.PossibleStatuses) debuff += 0.4 * DebuffValue(s, before, after, st, teamAtk, threat);
                }
                score += v + debuff * w.Debuff;
            }
            else
            {
                // ── Phe mình: hồi (chỉ tính lượng hồi thực), khiên, taunt, buff, gỡ trạng thái ──
                double heal = e.Heal * (hpRatio < 0.5 ? 1.5 : 0.6) * w.Heal;
                double guard = e.Shield * (before.Shield > 0 ? 0.25 : 0.7);
                foreach (var st in e.Statuses)
                {
                    bool had = Has(before, st);
                    switch (st)
                    {
                        case StatusId.Taunt:
                            if (!had) guard += 0.9 * teamAtk * (hpRatio < 0.35 ? 0.2 : 1.0);
                            break;
                        case StatusId.DefUp:
                            if (!had) guard += 0.4 * teamAtk;
                            break;
                        case StatusId.AtkUp:
                            if (!had) score += 0.5 * teamAtk * w.Damage;
                            break;
                        case StatusId.Regen:
                            if (after is not null && Status(after, StatusId.Regen) is { } rg)
                                heal += Math.Min(rg.Value * rg.Remaining, Math.Max(before.MaxHp - before.Hp, rg.Value)) * (had ? 0.15 : 0.6) * w.Heal;
                            break;
                    }
                }
                if (after is not null)
                {
                    int removed = before.Statuses.Count(static x => StatusSets.IsNegative(x.Id)) - after.Statuses.Count(static x => StatusSets.IsNegative(x.Id));
                    if (removed > 0) heal += removed * 0.5 * teamAtk * w.Heal;
                }
                score += heal + guard * w.Guard;
            }
        }

        // Đơn vị được triệu hồi
        foreach (var ev in sim.Events)
            if (ev is SummonEvent) score += 1.2 * teamAtk;

        // ── Kinh tế điện: không lãng phí, giữ điện khi kỹ năng chưa đáng ──
        var own = s.Sides[unit.Side];
        int cap = s.Rules.EnergyCap;
        double pressure = 1 - 0.7 * own.Energy / Math.Max(1, cap);
        double costWeight = w.Cost;
        if (ai.Style == AiStyle.Defensive && skill.Kind == SkillKind.Active && skill.Targeting?.Side == TargetSide.Enemy) costWeight *= 1.5;
        score -= skill.Cost * energyUnit * pressure * costWeight;
        int ownDelta = sim.After.Sides[unit.Side].Energy - own.Energy + skill.Cost; // điện nhận thực (đã kẹp trần)
        score += ownDelta * energyUnit;
        var opp = Opponent(unit.Side);
        score += (s.Sides[opp].Energy - sim.After.Sides[opp].Energy) * energyUnit;
        return score;
    }

    /// <summary>Ưu tiên theo vai trò của đích: hạ đơn vị hồi phục/hỗ trợ trước thì cả đội địch yếu đi nhanh hơn.</summary>
    private static double RoleWeight(UnitRole role) => role switch
    {
        UnitRole.Healer => 1.35,
        UnitRole.Support => 1.3,
        UnitRole.Striker or UnitRole.Controller => 1.1,
        _ => 1.0,
    };

    private static double DebuffValue(BattleState s, BattleUnit before, BattleUnit? after, StatusId st, double teamAtk, double threat)
    {
        bool had = Has(before, st);
        switch (st)
        {
            case StatusId.Mark:
                if (had) return 0;
                return (0.8 + (IsCovered(s, before) ? 0.4 : 0)) * teamAtk;
            case StatusId.DefDown:
                return had ? 0 : 0.6 * teamAtk;
            case StatusId.Slow:
                return had || before.Inert ? 0 : 0.35 * teamAtk * threat;
            case StatusId.Stun:
                return had || before.Inert ? 0 : 1.2 * teamAtk * threat;
            case StatusId.Corrode:
                if (after is not null && Status(after, StatusId.Corrode) is { } c)
                    return c.Value * c.Remaining * (had ? 0.2 : 0.8);
                return 0;
            default:
                return 0;
        }
    }
}

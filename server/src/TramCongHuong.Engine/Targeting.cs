namespace TramCongHuong.Engine;

/// <summary>Luật lưới, che chắn và chọn đích (thuần, không sửa trạng thái).</summary>
internal static class Targeting
{
    public static bool IsLiving(BattleUnit u) => u.Alive && u.Hp > 0;
    public static bool InFront(BattleUnit u) => u.Slot < 3;
    public static Side Opponent(Side side) => side == Side.Ally ? Side.Enemy : Side.Ally;

    public static BattleUnit? Find(BattleState s, string? uid)
    {
        if (uid is null) return null;
        foreach (var u in s.Units) if (u.Uid == uid) return u;
        return null;
    }

    /// <summary>Đơn vị sống của một phe, slot tăng dần.</summary>
    public static List<BattleUnit> Living(BattleState s, Side side)
    {
        var list = new List<BattleUnit>(6);
        foreach (var u in s.Units) if (u.Side == side && IsLiving(u)) list.Add(u);
        list.Sort(static (a, b) => a.Slot.CompareTo(b.Slot));
        return list;
    }

    public static StatusInstance? Status(BattleUnit u, StatusId id)
    {
        foreach (var st in u.Statuses) if (st.Id == id) return st;
        return null;
    }

    public static bool Has(BattleUnit u, StatusId id) => Status(u, id) is not null;

    public static bool IsCovered(BattleState s, BattleUnit unit)
    {
        if (unit.Slot < 3) return false;
        foreach (var u in s.Units)
            if (u.Side == unit.Side && u.Slot == unit.Slot - 3 && IsLiving(u)) return true;
        return false;
    }

    public static EffectiveStats Effective(BattleUnit u)
    {
        int atkUp = Status(u, StatusId.AtkUp)?.Value ?? 0;
        int defUp = Status(u, StatusId.DefUp)?.Value ?? 0;
        int defDown = Status(u, StatusId.DefDown)?.Value ?? 0;
        int slow = Status(u, StatusId.Slow)?.Value ?? 0;
        int atk = Math.Max(0, (int)Math.Floor(u.Atk * (100.0 + atkUp) / 100.0 + 1e-9));
        int def = Math.Max(0, (int)Math.Floor(u.Def * (100.0 + defUp - defDown) / 100.0 + 1e-9));
        int spd = Math.Max(0, (int)Math.Floor(u.Spd * (100.0 - slow) / 100.0 + 1e-9));
        return new EffectiveStats(atk, def, spd);
    }

    public static int? AnchorForSlot(TargetShape shape, int slot) => shape switch
    {
        TargetShape.Single => slot,
        TargetShape.Column => slot % 3,
        TargetShape.Row => slot < 3 ? 0 : 3,
        _ => null,
    };

    /// <summary>Thứ tự lượt: SPD hiệu dụng giảm dần; hoà → slot nhỏ; vẫn hoà → ally trước enemy.</summary>
    public static List<BattleUnit> TurnOrder(BattleState s)
    {
        var list = new List<(BattleUnit U, int Spd)>(12);
        foreach (var u in s.Units) if (IsLiving(u)) list.Add((u, Effective(u).Spd));
        list.Sort(static (a, b) =>
        {
            int c = b.Spd.CompareTo(a.Spd);
            if (c != 0) return c;
            c = a.U.Slot.CompareTo(b.U.Slot);
            if (c != 0) return c;
            return ((int)a.U.Side).CompareTo((int)b.U.Side);
        });
        return list.ConvertAll(static x => x.U);
    }

    private static TargetOption Opt(int? anchor, Side side, List<BattleUnit> units) => new()
    {
        Anchor = anchor, Side = side, Slots = units.ConvertAll(static u => u.Slot), Uids = units.ConvertAll(static u => u.Uid),
    };

    /// <summary>Mọi lựa chọn đích hợp lệ của một kỹ năng, neo tăng dần.</summary>
    public static List<TargetOption> Options(BattleState s, BattleUnit actor, SkillDef skill)
    {
        var result = new List<TargetOption>();
        var t = skill.Targeting;
        if (t is null) return result;
        if (t.Side == TargetSide.Self || t.Shape == TargetShape.Self)
        {
            if (IsLiving(actor)) result.Add(Opt(null, actor.Side, [actor]));
            return result;
        }

        bool enemy = t.Side == TargetSide.Enemy;
        Side side = enemy ? Opponent(actor.Side) : actor.Side;
        var living = Living(s, side);
        if (living.Count == 0) return result;

        switch (t.Shape)
        {
            case TargetShape.Single:
            {
                List<BattleUnit> candidates = living;
                if (enemy && !t.Pierce)
                {
                    candidates = living.FindAll(u => !IsCovered(s, u) || Has(u, StatusId.Mark));
                    var taunting = candidates.FindAll(static u => Has(u, StatusId.Taunt));
                    if (taunting.Count > 0) candidates = taunting;
                }
                foreach (var u in candidates) result.Add(Opt(u.Slot, side, [u]));
                break;
            }
            case TargetShape.Column:
                for (int col = 0; col < 3; col++)
                {
                    var units = living.FindAll(u => u.Slot % 3 == col);
                    if (units.Count > 0) result.Add(Opt(col, side, units));
                }
                break;
            case TargetShape.Row:
            {
                var front = living.FindAll(static u => u.Slot < 3);
                var back = living.FindAll(static u => u.Slot >= 3);
                if (enemy && !t.Pierce)
                {
                    if (front.Count > 0) result.Add(Opt(0, side, front));
                    else if (back.Count > 0) result.Add(Opt(3, side, back));
                }
                else
                {
                    if (front.Count > 0) result.Add(Opt(0, side, front));
                    if (back.Count > 0) result.Add(Opt(3, side, back));
                }
                break;
            }
            case TargetShape.All:
                result.Add(Opt(null, side, living));
                break;
        }
        return result;
    }
}

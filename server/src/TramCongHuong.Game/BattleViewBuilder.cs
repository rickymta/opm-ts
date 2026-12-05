using TramCongHuong.Engine;

namespace TramCongHuong.Game;

public static class BattleViewBuilder
{
    /// <summary>Dựng `BattleView` từ trạng thái engine: chỉ số hiệu dụng, covered, cooldown còn lại, ~8 lượt sắp tới, và
    /// lựa chọn kỹ năng của đơn vị đang tới lượt kèm preview của ENGINE cho từng đích (rỗng khi trận kết thúc).</summary>
    public static BattleView Build(BattleState state)
    {
        var units = state.Units.Select(u => ToView(state, u)).ToList();
        IReadOnlyList<SkillOptionView> options = [];
        if (state.Phase == BattlePhase.AwaitAction && state.Result is null && state.ActiveUid is { } active)
            options = BattleEngine.GetSkillOptions(state, active).Select(o => ToOption(state, active, o)).ToList();

        return new BattleView
        {
            Round = state.Round,
            MaxRounds = state.Rules.MaxRounds,
            Wave = state.Wave,
            TotalWaves = state.TotalWaves,
            Units = units,
            Order = [.. state.Order],
            OrderIndex = state.OrderIndex,
            ActiveUid = state.ActiveUid,
            Upcoming = BattleEngine.GetUpcomingTurns(state, 8),
            Energy = new SideMap<int>(state.Sides.Ally.Energy, state.Sides.Enemy.Energy),
            EnergyCap = state.Rules.EnergyCap,
            Policies = new SideMap<PolicyId?>(state.Sides.Ally.Policy, state.Sides.Enemy.Policy),
            FortifyUsed = new SideMap<bool>(state.Sides.Ally.FortifyUsed, state.Sides.Enemy.FortifyUsed),
            Objective = state.Objective,
            Phase = state.Phase,
            Result = state.Result,
            Options = options,
        };
    }

    static UnitView ToView(BattleState state, BattleUnit u)
    {
        var eff = BattleEngine.EffectiveStats(u);
        var skills = u.Skills.Select(s => s.Id).ToList();
        var cooldowns = new Dictionary<string, int>();
        foreach (var s in u.Skills)
        {
            if (s.Kind == SkillKind.Passive) continue;
            int ready = u.Cooldowns.TryGetValue(s.Id, out var r) ? r : 0;
            cooldowns[s.Id] = Math.Max(0, ready - state.Round);
        }
        return new UnitView
        {
            Uid = u.Uid, DefId = u.DefId, NameKey = u.NameKey, Side = u.Side, Slot = u.Slot, Role = u.Role, Level = u.Level,
            IsBoss = u.IsBoss, Inert = u.Inert, Summoned = u.Summoned, Tags = u.Tags, Alive = u.Alive,
            MaxHp = u.MaxHp, Hp = u.Hp, Shield = u.Shield, Atk = eff.Atk, Def = eff.Def, Spd = eff.Spd,
            Statuses = u.Statuses.Select(x => x.Clone()).ToList(),
            Covered = u.Alive && BattleEngine.IsCovered(state, u),
            SkillIds = skills, Cooldowns = cooldowns, Intent = u.Intent,
        };
    }

    static SkillOptionView ToOption(BattleState state, string activeUid, SkillOption o) => new()
    {
        SkillId = o.Skill.Id,
        Usable = o.Usable,
        LockReason = o.LockReason,
        CooldownRemaining = o.CooldownRemaining,
        EnergyShort = o.EnergyShort,
        Targets = o.Targets.Select(t => new TargetOptionView
        {
            Anchor = t.Anchor, Side = t.Side, Slots = t.Slots, Uids = t.Uids,
            Preview = BattleEngine.PreviewAction(state, new BattleAction(activeUid, o.Skill.Id, t.Anchor)),
        }).ToList(),
    };
}

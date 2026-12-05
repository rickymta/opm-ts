using static TramCongHuong.Engine.Targeting;

namespace TramCongHuong.Engine;

/// <summary>
/// API công khai của engine chiến đấu. Thuần và tất định: cùng setup + cùng chuỗi hành động ⇒ cùng kết quả.
/// Không hàm nào sửa trạng thái đầu vào; mọi thay đổi diễn ra trên bản sao trong <see cref="BattleResolver"/>.
/// </summary>
public static class BattleEngine
{
    public static BattleRules DefaultRules { get; } = new();

    // ── Thiết lập ───────────────────────────────────────────────────────────────────
    public static IReadOnlyList<SetupError> ValidateSetup(BattleSetup setup)
    {
        var errors = new List<SetupError>();
        var rules = DefaultRules.Merge(setup.Rules);
        var templates = setup.SummonTemplates ?? new Dictionary<string, UnitTemplate>();
        void Add(SetupErrorCode code, string detail) => errors.Add(new SetupError(code, detail));

        var allies = setup.Ally?.Units ?? [];
        int active = allies.Count(static u => u.Inert != true);
        if (active == 0) Add(SetupErrorCode.NoAllyUnits, "phe ta không có đơn vị nào hành động được");
        if (active > rules.MaxAllyUnits) Add(SetupErrorCode.TooManyAllyUnits, $"{active} > {rules.MaxAllyUnits}");
        CheckSlots(allies, "ally");
        foreach (var g in allies.GroupBy(static u => u.DefId).Where(static g => g.Count() > 1))
            Add(SetupErrorCode.DuplicateUnitId, $"ally: {g.Key}");

        var waves = setup.Enemy?.Waves ?? [];
        if (waves.Count == 0) Add(SetupErrorCode.NoEnemyWaves, "không có đợt địch");
        for (int i = 0; i < waves.Count; i++)
        {
            if (waves[i].Count == 0) Add(SetupErrorCode.EmptyWave, $"đợt {i + 1}");
            CheckSlots(waves[i], $"wave {i + 1}");
        }

        IEnumerable<(UnitTemplate Unit, string Where)> everyone = allies.Select(static u => ((UnitTemplate)u, "ally"))
            .Concat(waves.SelectMany((w, i) => w.Select(u => ((UnitTemplate)u, $"wave {i + 1}"))))
            .Concat(templates.Select(static kv => (kv.Value, $"summon {kv.Key}")));
        foreach (var (unit, where) in everyone)
        {
            if (unit.Inert != true && unit.Script is null && !unit.Skills.Any(static k => k.Kind == SkillKind.Basic))
                Add(SetupErrorCode.MissingBasicSkill, $"{where}: {unit.DefId}");
            foreach (var skill in unit.Skills)
            {
                IEnumerable<EffectDef> effects = skill.Effects;
                if (skill.Channel is not null) effects = effects.Concat(skill.Channel.OnFizzle);
                if (skill.Passives is not null)
                    effects = effects.Concat(skill.Passives.OfType<TriggerPassive>().SelectMany(static p => p.Effects));
                foreach (var e in effects.OfType<SummonEffect>())
                    if (!templates.ContainsKey(e.TemplateId))
                        Add(SetupErrorCode.UnknownSummonTemplate, $"{where}: {unit.DefId}/{skill.Id} → {e.TemplateId}");
            }
        }
        return errors;

        void CheckSlots(IReadOnlyList<UnitPlacement> units, string where)
        {
            foreach (var u in units)
                if (u.Slot is < 0 or > 5) Add(SetupErrorCode.InvalidSlot, $"{where}: {u.DefId} slot {u.Slot}");
            foreach (var g in units.Where(static u => u.Slot is >= 0 and <= 5).GroupBy(static u => u.Slot).Where(static g => g.Count() > 1))
                Add(SetupErrorCode.DuplicateSlot, $"{where}: slot {g.Key}");
        }
    }

    /// <summary>Tạo trận. Ném <see cref="EngineSetupException"/> nếu setup lỗi.</summary>
    public static BattleStart CreateBattle(BattleSetup setup)
    {
        var errors = ValidateSetup(setup);
        if (errors.Count > 0) throw new EngineSetupException(errors);
        var state = new BattleState
        {
            Rules = DefaultRules.Merge(setup.Rules),
            Objective = setup.Objective ?? new ObjectiveDef(),
            RngState = Rng.Create(setup.Seed),
            Round = 0,
            Wave = 0,
            TotalWaves = setup.Enemy.Waves.Count,
            PendingWaves = [.. setup.Enemy.Waves],
            Phase = BattlePhase.AwaitAction,
            SummonTemplates = setup.SummonTemplates ?? new Dictionary<string, UnitTemplate>(),
            NextUidSeq = 1,
            InitialDeployed = new SideMap<int>(setup.Ally.Units.Count, setup.Enemy.Waves.Sum(static w => w.Count)),
        };
        state.Sides = new SideMap<SideState>(
            new SideState { Energy = Math.Min(state.Rules.StartEnergy, state.Rules.EnergyCap), Policy = setup.Ally.Policy, Ai = setup.Ally.Ai ?? new AiProfile() },
            new SideState { Energy = Math.Min(state.Rules.StartEnergy, state.Rules.EnergyCap), Policy = setup.Enemy.Policy, Ai = setup.Enemy.Ai ?? new AiProfile() });
        var resolver = new BattleResolver(state, preview: false);
        resolver.Begin(setup.Ally.Units);
        return new BattleStart(state, resolver.Events);
    }

    // ── Truy vấn ────────────────────────────────────────────────────────────────────
    public static BattleUnit? GetActiveUnit(BattleState state) => Find(state, state.ActiveUid);
    public static BattleUnit? GetUnit(BattleState state, string uid) => Find(state, uid);
    public static EffectiveStats EffectiveStats(BattleUnit unit) => Effective(unit);
    public static bool IsCovered(BattleState state, BattleUnit unit) => Targeting.IsCovered(state, unit);
    public static int ComputeDamage(int atk, double power, int def) => BattleResolver.ComputeDamage(atk, power, def);
    public static int? AnchorForSlot(TargetShape shape, int slot) => Targeting.AnchorForSlot(shape, slot);
    public static UnitSnapshot SnapshotUnit(BattleUnit unit) => BattleResolver.Snapshot(unit);
    public static (double Ally, double Enemy) ComputeScores(BattleState state) => BattleResolver.ComputeScores(state);

    /// <summary>Mọi kỹ năng không passive của đơn vị, kèm lý do khoá đầu tiên và các lựa chọn đích.</summary>
    public static IReadOnlyList<SkillOption> GetSkillOptions(BattleState state, string uid)
    {
        var unit = Find(state, uid);
        var list = new List<SkillOption>();
        if (unit is null) return list;
        foreach (var skill in unit.Skills)
            if (skill.Kind != SkillKind.Passive) list.Add(BuildOption(state, unit, skill));
        return list;
    }

    /// <summary>Thứ tự lý do khoá: battleOver → notYourTurn → passiveSkill/scriptedOnly → onCooldown → notEnoughEnergy → noValidTarget.</summary>
    internal static SkillOption BuildOption(BattleState state, BattleUnit unit, SkillDef skill)
    {
        var targets = Options(state, unit, skill);
        int cooldown = unit.Cooldowns.TryGetValue(skill.Id, out int ready) ? Math.Max(0, ready - state.Round) : 0;
        int energyShort = Math.Max(0, skill.Cost - state.Sides[unit.Side].Energy);
        LockReason? reason =
            state.Phase == BattlePhase.Ended ? LockReason.BattleOver
            : state.ActiveUid != unit.Uid ? LockReason.NotYourTurn
            : skill.Kind == SkillKind.Passive || skill.Targeting is null ? LockReason.PassiveSkill
            : skill.Kind == SkillKind.Scripted && unit.Script is null ? LockReason.ScriptedOnly
            : cooldown > 0 ? LockReason.OnCooldown
            : energyShort > 0 ? LockReason.NotEnoughEnergy
            : targets.Count == 0 ? LockReason.NoValidTarget
            : null;
        return new SkillOption
        {
            Skill = skill, Usable = reason is null, LockReason = reason, CooldownRemaining = cooldown, EnergyShort = energyShort, Targets = targets,
        };
    }

    internal static bool HasLegalAction(BattleState state, BattleUnit unit)
    {
        foreach (var skill in unit.Skills)
            if (skill.Kind != SkillKind.Passive && BuildOption(state, unit, skill).Usable) return true;
        return false;
    }

    /// <summary>Mọi hành động hợp lệ của đơn vị đang tới lượt (rỗng khi trận đã kết thúc).</summary>
    public static IReadOnlyList<BattleAction> GetLegalActions(BattleState state)
    {
        var list = new List<BattleAction>();
        var unit = GetActiveUnit(state);
        if (unit is null || state.Phase == BattlePhase.Ended) return list;
        foreach (var opt in GetSkillOptions(state, unit.Uid))
            if (opt.Usable)
                foreach (var t in opt.Targets) list.Add(new BattleAction(unit.Uid, opt.Skill.Id, t.Anchor));
        return list;
    }

    /// <summary>Bước 1 của một hành động: kiểm tra lượt, kỹ năng, hồi chiêu, điện, đích.</summary>
    internal static LockReason? Validate(BattleState state, BattleAction action, out BattleUnit? actor, out SkillDef? skill, out TargetOption? option)
    {
        actor = null; skill = null; option = null;
        if (state.Phase == BattlePhase.Ended) return LockReason.BattleOver;
        if (action.ActorUid != state.ActiveUid) return LockReason.NotYourTurn;
        actor = Find(state, action.ActorUid);
        if (actor is null) return LockReason.NotYourTurn;
        foreach (var k in actor.Skills) if (k.Id == action.SkillId) { skill = k; break; }
        if (skill is null) return LockReason.UnknownSkill;
        var opt = BuildOption(state, actor, skill);
        if (opt.LockReason is { } reason) return reason;
        foreach (var t in opt.Targets) if (t.Anchor == action.TargetSlot) { option = t; break; }
        return option is null ? LockReason.InvalidTarget : null;
    }

    // ── Hành động ───────────────────────────────────────────────────────────────────
    /// <summary>Áp một hành động: trả TRẠNG THÁI MỚI + sự kiện. Không hợp lệ ⇒ Ok = false, trả lại chính state đầu vào.</summary>
    public static ActionResult ApplyAction(BattleState state, BattleAction action)
    {
        var error = Validate(state, action, out var actor, out var skill, out var option);
        if (error is not null) return new ActionResult { Ok = false, Error = error, State = state, Events = [] };
        var next = state.Clone();
        var resolver = new BattleResolver(next, preview: false);
        resolver.ApplyValidated(Find(next, actor!.Uid)!, skill!, option!);
        return new ActionResult { Ok = true, Error = null, State = next, Events = resolver.Events };
    }

    /// <summary>Dự đoán kết quả một hành động: chạy CÙNG bộ giải (bước 2–4) trên bản sao.</summary>
    public static ActionPreview PreviewAction(BattleState state, BattleAction action)
    {
        var error = Validate(state, action, out var actor, out var skill, out var option);
        if (error is not null)
        {
            var who = Find(state, action.ActorUid);
            return new ActionPreview { Ok = false, LockReason = error, Entries = [], EnergyAfter = who is null ? 0 : state.Sides[who.Side].Energy };
        }
        return Simulate(state, actor!, skill!, option!).Preview;
    }

    internal sealed record SimOutcome(ActionPreview Preview, BattleState After, IReadOnlyList<BattleEvent> Events);

    /// <summary>Chạy bước 2–4 của bộ giải trên bản sao (không kiểm tra lượt) và gom kết quả theo từng đơn vị.</summary>
    internal static SimOutcome Simulate(BattleState state, BattleUnit actor, SkillDef skill, TargetOption option)
    {
        var copy = state.Clone();
        var resolver = new BattleResolver(copy, preview: true);
        var simActor = Find(copy, actor.Uid)!;
        resolver.ExecuteSkill(simActor, skill, option);

        var acc = new Dictionary<string, Acc>();
        Acc Get(string uid) => acc.TryGetValue(uid, out var a) ? a : acc[uid] = new Acc();
        foreach (var uid in option.Uids) Get(uid);
        foreach (var e in resolver.Events)
        {
            switch (e)
            {
                case DamageEvent d: { var a = Get(d.TargetUid); a.Damage += d.Amount; a.Absorbed += d.ShieldAbsorbed; a.HpLost += d.HpLost; break; }
                case HealEvent h: Get(h.TargetUid).Heal += h.Amount; break;
                case ShieldEvent sh: Get(sh.TargetUid).Shield += sh.Amount; break;
                case StatusAppliedEvent st: { var a = Get(st.TargetUid); if (!a.Statuses.Contains(st.Status)) a.Statuses.Add(st.Status); break; }
            }
        }
        foreach (var (uid, status) in resolver.Possible)
        {
            var a = Get(uid);
            if (!a.Possible.Contains(status)) a.Possible.Add(status);
        }
        var entries = new List<PreviewEntry>();
        foreach (var (uid, a) in acc)
        {
            var u = Find(copy, uid);
            if (u is null) continue;
            entries.Add(new PreviewEntry
            {
                Uid = uid, Side = u.Side, Slot = u.Slot, Damage = a.Damage, ShieldAbsorbed = a.Absorbed, HpLost = a.HpLost,
                Lethal = u.Hp <= 0, Heal = a.Heal, Shield = a.Shield, Statuses = a.Statuses, PossibleStatuses = a.Possible,
            });
        }
        entries.Sort(static (x, y) => x.Side != y.Side ? ((int)x.Side).CompareTo((int)y.Side) : x.Slot.CompareTo(y.Slot));
        var preview = new ActionPreview { Ok = true, LockReason = null, Entries = entries, EnergyAfter = copy.Sides[simActor.Side].Energy };
        return new SimOutcome(preview, copy, resolver.Events);
    }

    private sealed class Acc
    {
        public int Damage, Absorbed, HpLost, Heal, Shield;
        public List<StatusId> Statuses = [];
        public List<StatusId> Possible = [];
    }

    /// <summary>AI dùng chung cho auto, địch, bot. Đơn vị có kịch bản trả về hành động theo ý định đã công bố.</summary>
    public static BattleAction ChooseAction(BattleState state) => BattleAi.Choose(state);

    /// <summary>Các lượt sắp tới: phần còn lại của vòng hiện tại, rồi dự đoán các vòng sau theo SPD hiệu dụng hiện tại.</summary>
    public static IReadOnlyList<UpcomingTurn> GetUpcomingTurns(BattleState state, int count)
    {
        var list = new List<UpcomingTurn>();
        if (state.Phase == BattlePhase.Ended || count <= 0) return list;
        for (int i = state.OrderIndex; i < state.Order.Count && list.Count < count; i++)
        {
            var u = Find(state, state.Order[i]);
            if (u is not null && IsLiving(u) && !u.Inert) list.Add(new UpcomingTurn { Uid = u.Uid, Round = state.Round, Projected = false });
        }
        var projected = TurnOrder(state).FindAll(static u => !u.Inert);
        for (int round = state.Round + 1; projected.Count > 0 && list.Count < count && round <= state.Rules.MaxRounds; round++)
            foreach (var u in projected)
            {
                if (list.Count >= count) break;
                list.Add(new UpcomingTurn { Uid = u.Uid, Round = round, Projected = true });
            }
        return list;
    }

    /// <summary>Chạy cả trận bằng AI cho cả hai phe (mô phỏng cân bằng, kiểm thử).</summary>
    public static AutoBattleResult RunAutoBattle(BattleSetup setup, int maxActions = 5000)
    {
        var (state, startEvents) = CreateBattle(setup);
        var events = new List<BattleEvent>(startEvents);
        var actions = new List<BattleAction>();
        while (state.Phase == BattlePhase.AwaitAction && actions.Count < maxActions)
        {
            var action = ChooseAction(state);
            var result = ApplyAction(state, action);
            if (!result.Ok) throw new InvalidOperationException($"AI chọn hành động không hợp lệ: {result.Error} ({action})");
            actions.Add(action);
            events.AddRange(result.Events);
            state = result.State;
        }
        return new AutoBattleResult(state, events, actions);
    }

    // ── RNG ─────────────────────────────────────────────────────────────────────────
    public static uint CreateRng(uint seed) => Rng.Create(seed);
    public static (double Value, uint State) NextRandom(uint rngState) => Rng.Next(rngState);
}

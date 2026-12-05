using static TramCongHuong.Engine.Targeting;

namespace TramCongHuong.Engine;

/// <summary>
/// NƠI DUY NHẤT định nghĩa thứ tự xử lý của trận: áp hiệu ứng, phát sự kiện, giảm thời lượng, knock-out,
/// chuyển đợt, cuối vòng / đầu vòng (xem chú thích "THỨ TỰ XỬ LÝ MỘT HÀNH ĐỘNG" trong src/contracts/battle.ts).
/// Một resolver làm việc trên MỘT bản sao trạng thái mà nó được phép sửa; `preview = true` dùng cho dự đoán
/// (không quay RNG: trạng thái có xác suất chỉ được ghi vào `Possible`).
/// </summary>
internal sealed class BattleResolver(BattleState state, bool preview)
{
    private readonly BattleState s = state;
    public readonly List<BattleEvent> Events = [];
    /// <summary>Preview: trạng thái có chance &lt; 1 có thể áp lên (uid, status).</summary>
    public readonly List<(string Uid, StatusId Status)> Possible = [];
    /// <summary>uid bị đánh → uid người gây sát thương gần nhất (để ghi công hạ gục).</summary>
    private readonly Dictionary<string, string?> lastHit = [];

    private enum Ctx { Skill, Passive, Fizzle }

    // ════════════════════════════════════════════════════════════════════════════════
    // MỞ TRẬN
    // ════════════════════════════════════════════════════════════════════════════════
    public void Begin(IReadOnlyList<UnitPlacement> allies)
    {
        var snapshots = new List<UnitSnapshot>();
        foreach (var p in allies.OrderBy(static p => p.Slot))
            snapshots.Add(Snapshot(MakeUnit(p, Side.Ally, p.Slot, summoned: false)));
        Events.Add(new BattleStartEvent(snapshots, s.TotalWaves));
        DeployNextWave();
        CheckFortify(Side.Ally);
        CheckFortify(Side.Enemy);
        ProcessKnockouts();
        if (CheckEnd()) return;
        StartRound();
        AdvanceToNextActor();
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // MỘT HÀNH ĐỘNG (bước 2–8). Bước 1 (kiểm tra hợp lệ) nằm ở BattleEngine.Validate.
    // ════════════════════════════════════════════════════════════════════════════════
    public void ApplyValidated(BattleUnit actor, SkillDef skill, TargetOption option)
    {
        ExecuteSkill(actor, skill, option); // 2–4
        ProcessKnockouts();                 // 5
        FinishTurn(actor);                  // 6–8
    }

    /// <summary>Bước 2–4: trừ điện, hồi chiêu, skillUsed, (hụt) | effect theo thứ tự, cộng điện + fortify.</summary>
    public void ExecuteSkill(BattleUnit actor, SkillDef skill, TargetOption option)
    {
        var sideStats = s.Stats.Sides[actor.Side];
        if (skill.Cost > 0) AddEnergy(actor.Side, -skill.Cost, EnergyReason.SkillCost);
        if (skill.Cooldown > 0) actor.Cooldowns[skill.Id] = s.Round + skill.Cooldown + 1;
        if (skill.Kind == SkillKind.Basic) sideStats.BasicsUsed++;
        else
        {
            sideStats.SkillsUsed++;
            if (s.Stats.Units.TryGetValue(actor.Uid, out var us)) us.SkillsUsed++;
        }
        Events.Add(new SkillUsedEvent(actor.Uid, skill.Id, skill.Kind, option.Side, option.Anchor,
            skill.Targeting?.Shape ?? TargetShape.Self, option.Slots, skill.Vfx));

        bool fizzled = false;
        if (skill.Channel is { } channel)
        {
            string? linkUid = actor.Intent is { } it && it.SkillId == skill.Id ? it.LinkUid : null;
            var link = Find(s, linkUid);
            if (link is null || !IsLiving(link))
            {
                fizzled = true;
                sideStats.Fizzles++;
                Events.Add(new SkillFizzledEvent(actor.Uid, skill.Id, linkUid));
                ApplyEffects(actor, channel.OnFizzle, [actor], Ctx.Fizzle);
            }
        }

        if (!fizzled)
        {
            var targets = new List<BattleUnit>(option.Uids.Count);
            foreach (var uid in option.Uids)
                if (Find(s, uid) is { } t) targets.Add(t);
            ApplyEffects(actor, skill.Effects, targets, Ctx.Skill);
        }

        if (skill.EnergyGain > 0) AddEnergy(actor.Side, skill.EnergyGain, EnergyReason.Basic);
    }

    /// <summary>Bước 6–8 sau khi đã xử lý knock-out.</summary>
    private void FinishTurn(BattleUnit actor)
    {
        if (CheckEnd()) return;
        if (actor.Script is not null && IsLiving(actor))
        {
            actor.ScriptIndex++;
            actor.Intent = null;
        }
        if (NeedsNextWave())
        {
            // Chuyển đợt: vòng hiện tại kết thúc ngay.
            EndRoundAndBeginNext();
            AdvanceToNextActor();
            return;
        }
        if (actor.Script is not null && IsLiving(actor)) PlanIntent(actor);
        RefreshStaleIntents();
        s.OrderIndex++;
        AdvanceToNextActor();
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // LƯỢT / VÒNG / ĐỢT
    // ════════════════════════════════════════════════════════════════════════════════
    /// <summary>Bước 7: đưa con trỏ tới đơn vị sống kế tiếp cần ra quyết định (tự bỏ lượt stun/inert/noAction).</summary>
    private void AdvanceToNextActor()
    {
        s.ActiveUid = null;
        int guard = 0;
        while (s.Phase != BattlePhase.Ended)
        {
            if (++guard > 100_000) throw new InvalidOperationException("Vòng lặp lượt không kết thúc.");
            if (s.OrderIndex >= s.Order.Count)
            {
                EndRoundAndBeginNext();
                continue;
            }
            var u = Find(s, s.Order[s.OrderIndex]);
            if (u is null || !IsLiving(u)) { s.OrderIndex++; continue; }
            if (u.Inert)
            {
                Events.Add(new TurnSkippedEvent(u.Uid, TurnSkipReason.Inert));
                s.OrderIndex++;
                continue;
            }
            if (Status(u, StatusId.Stun) is { } stun)
            {
                u.Statuses.Remove(stun);
                Events.Add(new TurnSkippedEvent(u.Uid, TurnSkipReason.Stun));
                Events.Add(new StatusExpiredEvent(u.Uid, StatusId.Stun));
                s.OrderIndex++;
                continue;
            }
            s.ActiveUid = u.Uid;
            bool canAct = u.Script is not null ? ResolveScripted(s, u) is not null : BattleEngine.HasLegalAction(s, u);
            if (!canAct)
            {
                s.ActiveUid = null;
                Events.Add(new TurnStartEvent(u.Uid, s.Round));
                Events.Add(new TurnSkippedEvent(u.Uid, TurnSkipReason.NoAction));
                if (u.Script is not null) { u.ScriptIndex++; PlanIntent(u); }
                s.OrderIndex++;
                continue;
            }
            Events.Add(new TurnStartEvent(u.Uid, s.Round));
            return;
        }
        s.ActiveUid = null;
    }

    private bool NeedsNextWave() => s.PendingWaves.Count > 0 && Living(s, Side.Enemy).Count == 0;

    private void EndRoundAndBeginNext()
    {
        EndRound();
        if (s.Phase == BattlePhase.Ended) return;
        if (NeedsNextWave()) DeployNextWave();
        StartRound();
    }

    /// <summary>Bước 8, phần CUỐI VÒNG (a)–(f).</summary>
    private void EndRound()
    {
        // (a) corrode gây sát thương, regen hồi
        foreach (var u in AllLiving())
            if (Status(u, StatusId.Corrode) is { } c && c.Value > 0)
                Damage(Find(s, c.SourceUid), u, c.Value, DamageCause.Corrode, marked: false);
        foreach (var u in AllLiving())
            if (Status(u, StatusId.Regen) is { } r && r.Value > 0)
                Heal(Find(s, r.SourceUid), u, r.Value, HealCause.Regen);
        // (b) nội tại roundEnd
        RunTriggers(PassiveTrigger.RoundEnd);
        // (c) knock-out + kiểm tra kết thúc
        ProcessKnockouts();
        if (CheckEnd()) return;
        // (d) giảm thời lượng (trừ stun)
        foreach (var u in s.Units)
        {
            if (!u.Alive) continue;
            for (int i = 0; i < u.Statuses.Count;)
            {
                var st = u.Statuses[i];
                if (st.Id == StatusId.Stun) { i++; continue; }
                st.Remaining--;
                if (st.Remaining <= 0)
                {
                    u.Statuses.RemoveAt(i);
                    Events.Add(new StatusExpiredEvent(u.Uid, st.Id));
                }
                else i++;
            }
        }
        // (e)
        Events.Add(new RoundEndEvent(s.Round));
        // (f) mục tiêu sống sót + giới hạn vòng
        if (s.Objective.SurviveRounds is int n && s.Round >= n)
        {
            End(BattleOutcome.Victory, BattleEndReason.Survived);
            return;
        }
        if (s.Round >= s.Rules.MaxRounds)
        {
            var (ally, enemy) = Scores();
            var outcome = ally > enemy + 1e-9 ? BattleOutcome.Victory : enemy > ally + 1e-9 ? BattleOutcome.Defeat : BattleOutcome.Draw;
            End(outcome, BattleEndReason.TimeoutScore);
        }
    }

    /// <summary>Bước 8, phần ĐẦU VÒNG: round + 1 → reserve → nội tại roundStart → thứ tự lượt → ý định.</summary>
    private void StartRound()
    {
        s.Round++;
        if (s.Round % 2 == 0)
        {
            if (s.Sides.Ally.Policy == PolicyId.Reserve) AddEnergy(Side.Ally, s.Rules.ReserveAmount, EnergyReason.Reserve);
            if (s.Sides.Enemy.Policy == PolicyId.Reserve) AddEnergy(Side.Enemy, s.Rules.ReserveAmount, EnergyReason.Reserve);
        }
        RunTriggers(PassiveTrigger.RoundStart);
        ProcessKnockouts();
        if (CheckEnd()) return;
        s.Order = TurnOrder(s).ConvertAll(static u => u.Uid);
        s.OrderIndex = 0;
        Events.Add(new RoundStartEvent(s.Round, [.. s.Order]));
        foreach (var u in AllLiving())
            if (u.Script is not null && u.Intent is null) PlanIntent(u);
    }

    private void DeployNextWave()
    {
        s.Units.RemoveAll(static u => u.Side == Side.Enemy && !u.Alive);
        var wave = s.PendingWaves[0];
        s.PendingWaves.RemoveAt(0);
        s.Wave++;
        var snapshots = new List<UnitSnapshot>();
        foreach (var p in wave.OrderBy(static p => p.Slot))
            snapshots.Add(Snapshot(MakeUnit(p, Side.Enemy, p.Slot, summoned: false)));
        Events.Add(new WaveStartEvent(s.Wave, s.TotalWaves, snapshots));
        RunTriggers(PassiveTrigger.WaveStart);
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // KNOCK-OUT & KẾT THÚC
    // ════════════════════════════════════════════════════════════════════════════════
    /// <summary>Bước 5: HP ≤ 0 → loại, xoá trạng thái/khiên/ý định, phát `ko`, rồi chạy nội tại onKill.</summary>
    public void ProcessKnockouts()
    {
        while (true)
        {
            var dead = s.Units.FindAll(static u => u.Alive && u.Hp <= 0);
            if (dead.Count == 0) return;
            dead.Sort(static (a, b) => a.Side != b.Side ? ((int)a.Side).CompareTo((int)b.Side) : a.Slot.CompareTo(b.Slot));
            var killers = new List<BattleUnit>();
            foreach (var u in dead)
            {
                u.Alive = false;
                u.Hp = 0;
                u.Shield = 0;
                u.Statuses.Clear();
                u.Intent = null;
                s.Stats.Sides[u.Side].UnitsLost++;
                if (s.Stats.Units.TryGetValue(u.Uid, out var us)) us.KnockedOut = true;
                lastHit.TryGetValue(u.Uid, out var by);
                Events.Add(new KoEvent(u.Uid, by));
                if (Find(s, by) is { } killer)
                {
                    if (s.Stats.Units.TryGetValue(killer.Uid, out var ks)) ks.Kills++;
                    killers.Add(killer);
                }
            }
            foreach (var killer in killers)
                if (IsLiving(killer)) RunUnitTriggers(killer, PassiveTrigger.OnKill);
        }
    }

    /// <summary>Kiểm tra kết thúc trận. Điều kiện THUA được xét trước điều kiện thắng.</summary>
    private bool CheckEnd()
    {
        if (s.Phase == BattlePhase.Ended) return true;
        if (s.Objective.ProtectTag is { } tag)
            foreach (var u in s.Units)
                if (u.Side == Side.Ally && !IsLiving(u) && u.Tags.Contains(tag))
                {
                    End(BattleOutcome.Defeat, BattleEndReason.DeviceDestroyed);
                    return true;
                }
        bool allyStanding = false;
        foreach (var u in s.Units)
            if (u.Side == Side.Ally && IsLiving(u) && !u.Inert) { allyStanding = true; break; }
        if (!allyStanding)
        {
            End(BattleOutcome.Defeat, BattleEndReason.AlliesDefeated);
            return true;
        }
        if (s.PendingWaves.Count == 0 && Living(s, Side.Enemy).Count == 0)
        {
            End(BattleOutcome.Victory, BattleEndReason.EnemiesDefeated);
            return true;
        }
        return false;
    }

    private (double Ally, double Enemy) Scores() => ComputeScores(s);

    public static (double Ally, double Enemy) ComputeScores(BattleState s)
    {
        double ally = 0, enemy = 0;
        foreach (var u in s.Units)
        {
            if (!IsLiving(u) || u.MaxHp <= 0) continue;
            double ratio = (double)u.Hp / u.MaxHp;
            if (u.Side == Side.Ally) ally += ratio; else enemy += ratio;
        }
        foreach (var w in s.PendingWaves) enemy += w.Count;
        ally = s.InitialDeployed.Ally > 0 ? Math.Min(1.0, ally / s.InitialDeployed.Ally) : 0;
        enemy = s.InitialDeployed.Enemy > 0 ? Math.Min(1.0, enemy / s.InitialDeployed.Enemy) : 0;
        return (ally, enemy);
    }

    private void End(BattleOutcome outcome, BattleEndReason reason)
    {
        var (ally, enemy) = Scores();
        s.Phase = BattlePhase.Ended;
        s.ActiveUid = null;
        s.Result = new BattleResult { Outcome = outcome, Reason = reason, Rounds = Math.Max(1, s.Round), AllyScore = ally, EnemyScore = enemy };
        Events.Add(new BattleEndEvent(s.Result));
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // KỊCH BẢN & Ý ĐỊNH
    // ════════════════════════════════════════════════════════════════════════════════
    private void PlanIntent(BattleUnit u)
    {
        Intent? intent = null;
        if (u.Script is { Pattern.Count: > 0 } script)
        {
            var step = script.Pattern[u.ScriptIndex % script.Pattern.Count];
            intent = TryPlan(u, step.SkillId);
            if (intent is null && step.FallbackSkillId is { } fb) intent = TryPlan(u, fb);
            if (intent is null && u.Skills.FirstOrDefault(static k => k.Kind == SkillKind.Basic) is { } basic) intent = TryPlan(u, basic.Id);
        }
        u.Intent = intent;
        Events.Add(new IntentEvent(u.Uid, intent));
    }

    private Intent? TryPlan(BattleUnit u, string skillId)
    {
        var skill = u.Skills.FirstOrDefault(k => k.Id == skillId);
        if (skill is null || !IsUsableNow(s, u, skill)) return null;
        if (skill.Channel is { } channel)
        {
            var links = Living(s, u.Side).FindAll(l => l.Uid != u.Uid && l.Tags.Contains(channel.LinkTag));
            if (links.Count == 0) return null;
            var opp = Opponent(u.Side);
            var oppLiving = Living(s, opp);
            var withTargets = links.FindAll(l => oppLiving.Exists(o => o.Slot % 3 == l.Slot % 3));
            var pool = withTargets.Count > 0 ? withTargets : links;
            var (value, next) = Rng.Next(s.RngState);
            s.RngState = next;
            var link = pool[Math.Min(pool.Count - 1, (int)(value * pool.Count))];
            int col = link.Slot % 3;
            return new Intent
            {
                SkillId = skill.Id, TargetSide = opp, TargetSlot = col,
                AffectedSlots = oppLiving.FindAll(o => o.Slot % 3 == col).ConvertAll(static o => o.Slot), LinkUid = link.Uid,
            };
        }
        if (HasSummon(skill) && FreeSlot(u.Side) is null) return null;
        var options = Options(s, u, skill);
        if (options.Count == 0) return null;
        var opt = options.Count == 1 ? options[0] : BattleAi.PickTarget(s, u, skill, options);
        return new Intent { SkillId = skill.Id, TargetSide = opt.Side, TargetSlot = opt.Anchor, AffectedSlots = opt.Slots, LinkUid = null };
    }

    /// <summary>
    /// Hành động của đơn vị có kịch bản khi tới lượt: theo ý định; đích không còn hợp lệ → chọn lại bằng heuristic AI;
    /// hết đích → fallback của bước → đòn thường → null (tự bỏ lượt `noAction`). Thuần, không sửa trạng thái.
    /// </summary>
    public static BattleAction? ResolveScripted(BattleState s, BattleUnit u)
    {
        if (u.Script is not { Pattern.Count: > 0 } script) return null;
        var step = script.Pattern[u.ScriptIndex % script.Pattern.Count];
        string? intended = u.Intent?.SkillId;
        if (u.Intent is { } it && u.Skills.FirstOrDefault(k => k.Id == it.SkillId) is { } skill && IsUsableNow(s, u, skill))
        {
            var opts = Options(s, u, skill);
            foreach (var o in opts)
                if (o.Anchor == it.TargetSlot) return new BattleAction(u.Uid, skill.Id, o.Anchor);
            if (opts.Count > 0) return new BattleAction(u.Uid, skill.Id, BattleAi.PickTarget(s, u, skill, opts).Anchor);
        }
        var candidates = new List<string?>();
        if (intended is null) candidates.Add(step.SkillId);
        candidates.Add(step.FallbackSkillId);
        candidates.Add(u.Skills.FirstOrDefault(static k => k.Kind == SkillKind.Basic)?.Id);
        foreach (var id in candidates)
        {
            if (id is null || id == intended) continue;
            var sk = u.Skills.FirstOrDefault(k => k.Id == id);
            if (sk is null || sk.Channel is not null || !IsUsableNow(s, u, sk)) continue;
            if (HasSummon(sk) && FreeSlotOf(s, u.Side) is null) continue;
            var opts = Options(s, u, sk);
            if (opts.Count == 0) continue;
            return new BattleAction(u.Uid, sk.Id, (opts.Count == 1 ? opts[0] : BattleAi.PickTarget(s, u, sk, opts)).Anchor);
        }
        return null;
    }

    /// <summary>Sau khi có đơn vị bị loại: cập nhật ý định đã công bố nếu đích/vùng ảnh hưởng đã đổi (giữ nguyên kỹ năng).</summary>
    private void RefreshStaleIntents()
    {
        foreach (var u in AllLiving())
        {
            if (u.Script is null || u.Intent is not { } it) continue;
            var skill = u.Skills.FirstOrDefault(k => k.Id == it.SkillId);
            if (skill?.Targeting is null) continue;
            Intent? updated = null;
            if (skill.Channel is not null)
            {
                if (it.TargetSlot is int col)
                {
                    var slots = Living(s, it.TargetSide).FindAll(o => o.Slot % 3 == col).ConvertAll(static o => o.Slot);
                    if (!slots.SequenceEqual(it.AffectedSlots)) updated = it with { AffectedSlots = slots };
                }
            }
            else
            {
                var opts = Options(s, u, skill);
                var match = opts.Find(o => o.Anchor == it.TargetSlot);
                if (match is not null)
                {
                    if (!match.Slots.SequenceEqual(it.AffectedSlots)) updated = it with { AffectedSlots = match.Slots };
                }
                else if (opts.Count > 0)
                {
                    var opt = opts.Count == 1 ? opts[0] : BattleAi.PickTarget(s, u, skill, opts);
                    updated = it with { TargetSide = opt.Side, TargetSlot = opt.Anchor, AffectedSlots = opt.Slots };
                }
            }
            if (updated is not null)
            {
                u.Intent = updated;
                Events.Add(new IntentEvent(u.Uid, updated));
            }
        }
    }

    public static bool IsUsableNow(BattleState s, BattleUnit u, SkillDef skill)
    {
        if (skill.Kind == SkillKind.Passive || skill.Targeting is null) return false;
        if (skill.Kind == SkillKind.Scripted && u.Script is null) return false;
        if (u.Cooldowns.TryGetValue(skill.Id, out int ready) && ready > s.Round) return false;
        return skill.Cost <= s.Sides[u.Side].Energy;
    }

    private static bool HasSummon(SkillDef skill)
    {
        foreach (var e in skill.Effects) if (e is SummonEffect) return true;
        return false;
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // NỘI TẠI
    // ════════════════════════════════════════════════════════════════════════════════
    private List<BattleUnit> AllLiving()
    {
        var list = Living(s, Side.Ally);
        list.AddRange(Living(s, Side.Enemy));
        return list;
    }

    private void RunTriggers(PassiveTrigger on)
    {
        foreach (var u in AllLiving())
            if (IsLiving(u)) RunUnitTriggers(u, on);
    }

    private void RunUnitTriggers(BattleUnit owner, PassiveTrigger on)
    {
        foreach (var skill in owner.Skills)
        {
            if (skill.Passives is null) continue;
            foreach (var p in skill.Passives)
                if (p is TriggerPassive t && t.On == on && IsLiving(owner) && Condition(t.Condition, owner, null))
                    ApplyEffects(owner, t.Effects, [], Ctx.Passive);
        }
    }

    private bool Condition(PassiveCondition? c, BattleUnit self, BattleUnit? other)
    {
        if (c is null) return true;
        if (c.SelfInFront is bool front && (self.Slot < 3) != front) return false;
        if (c.SelfInBack is bool back && (self.Slot >= 3) != back) return false;
        if (c.SelfHpBelowPct is double below && !(self.Hp * 100.0 < below * self.MaxHp)) return false;
        if (c.AllyWithTagAlive is { } tag)
        {
            bool found = false;
            foreach (var u in s.Units)
                if (u.Side == self.Side && u.Uid != self.Uid && IsLiving(u) && u.Tags.Contains(tag)) { found = true; break; }
            if (!found) return false;
        }
        if (other is null) return true;
        if (c.OtherHasStatus is StatusId st && !Has(other, st)) return false;
        if (c.OtherHpBelowPct is double ob && !(other.Hp * 100.0 < ob * other.MaxHp)) return false;
        if (c.OtherHpAbovePct is double oa && !(other.Hp * 100.0 >= oa * other.MaxHp)) return false;
        if (c.OtherInBack is bool oback && (other.Slot >= 3) != oback) return false;
        if (c.OtherShielded is bool osh && (other.Shield > 0) != osh) return false;
        return true;
    }

    private double ModifierSum(BattleUnit owner, ModifierStat stat, BattleUnit? other)
    {
        double sum = 0;
        foreach (var skill in owner.Skills)
        {
            if (skill.Passives is null) continue;
            foreach (var p in skill.Passives)
                if (p is ModifierPassive m && m.Stat == stat && Condition(m.Condition, owner, other)) sum += m.Value;
        }
        return sum;
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // EFFECT (bước 3)
    // ════════════════════════════════════════════════════════════════════════════════
    private void ApplyEffects(BattleUnit user, IReadOnlyList<EffectDef> effects, List<BattleUnit> targets, Ctx ctx)
    {
        foreach (var effect in effects)
        {
            switch (effect)
            {
                case DamageEffect d:
                    foreach (var t in Recipients(user, d.To, targets, ctx)) SkillDamage(user, t, d);
                    break;
                case HealEffect h:
                    foreach (var t in Recipients(user, h.To, targets, ctx))
                    {
                        double mult = Math.Max(0.1, 1 + ModifierSum(user, ModifierStat.HealDonePct, t) / 100.0);
                        int amount = (int)Math.Floor(Scaled(user, t, h.AtkScale, h.PctMaxHp) * mult + 1e-9);
                        Heal(user, t, amount, ctx == Ctx.Passive ? HealCause.Passive : HealCause.Skill);
                    }
                    break;
                case ShieldEffect sh:
                    foreach (var t in Recipients(user, sh.To, targets, ctx))
                        GiveShield(user, t, Scaled(user, t, sh.AtkScale, sh.PctMaxHp), ctx == Ctx.Passive ? ShieldCause.Passive : ShieldCause.Skill);
                    break;
                case StatusEffect st:
                    foreach (var t in Recipients(user, st.To, targets, ctx)) ApplyStatus(user, t, st);
                    break;
                case CleanseEffect cl:
                    foreach (var t in Recipients(user, cl.To, targets, ctx)) Cleanse(t, cl.Count);
                    break;
                case EnergyEffect en:
                    AddEnergy(en.Side == EnergySide.Own ? user.Side : Opponent(user.Side), en.Amount, EnergyReason.Effect);
                    break;
                case SummonEffect su:
                    Summon(user, su);
                    break;
            }
        }
    }

    /// <summary>Người nhận một effect, slot tăng dần. Mặc định: đích của kỹ năng; với nội tại / onFizzle: chính chủ.</summary>
    private List<BattleUnit> Recipients(BattleUnit user, EffectSelector? to, List<BattleUnit> targets, Ctx ctx)
    {
        var sel = to ?? EffectSelector.Targets;
        if (sel == EffectSelector.Targets && ctx != Ctx.Skill) sel = EffectSelector.Self;
        switch (sel)
        {
            case EffectSelector.Targets:
            {
                var list = targets.FindAll(IsLiving);
                list.Sort(static (a, b) => a.Slot.CompareTo(b.Slot));
                return list;
            }
            case EffectSelector.Self:
                return IsLiving(user) ? [user] : [];
            case EffectSelector.AllAllies:
                return Living(s, user.Side);
            case EffectSelector.FrontAllies:
                return Living(s, user.Side).FindAll(InFront);
            case EffectSelector.AllEnemies:
                return Living(s, Opponent(user.Side));
            case EffectSelector.LowestHpAlly:
                return LowestHp(Living(s, user.Side));
            case EffectSelector.LowestHpEnemy:
                return LowestHp(Living(s, Opponent(user.Side)));
            case EffectSelector.HighestAtkEnemy:
            {
                BattleUnit? best = null;
                int bestAtk = int.MinValue;
                foreach (var u in Living(s, Opponent(user.Side)))
                {
                    int atk = Effective(u).Atk;
                    if (atk > bestAtk) { best = u; bestAtk = atk; }
                }
                return best is null ? [] : [best];
            }
            default:
                return [];
        }
    }

    private static List<BattleUnit> LowestHp(List<BattleUnit> units)
    {
        BattleUnit? best = null;
        foreach (var u in units)
            // so sánh hp/maxHp bằng tích chéo để tránh sai số thực
            if (best is null || (long)u.Hp * best.MaxHp < (long)best.Hp * u.MaxHp) best = u;
        return best is null ? [] : [best];
    }

    private int Scaled(BattleUnit user, BattleUnit target, double? atkScale, double? pctMaxHp)
    {
        int amount = 0;
        if (atkScale is double a) amount += (int)Math.Floor(Effective(user).Atk * a + 1e-9);
        if (pctMaxHp is double p) amount += (int)Math.Floor(target.MaxHp * p / 100.0 + 1e-9);
        return amount;
    }

    public static int ComputeDamage(int atk, double power, int def)
        => Math.Max(1, (int)Math.Floor(atk * power * 100.0 / (100.0 + Math.Max(0, def)) + 1e-9));

    private void SkillDamage(BattleUnit user, BattleUnit target, DamageEffect d)
    {
        // Modifier cùng nhóm cộng dồn; mỗi nhóm (người đánh / người chịu) có hệ số nhân tối thiểu 0.1.
        double dealt = ModifierSum(user, ModifierStat.DamageDealtPct, target);
        if (d.BonusVsStatus is { Status: StatusId bs } bonus && Has(target, bs)) dealt += bonus.Pct;
        var mark = Status(target, StatusId.Mark);
        double taken = ModifierSum(target, ModifierStat.DamageTakenPct, user) + (mark?.Value ?? 0);
        double coef = d.Power * Math.Max(0.1, 1 + dealt / 100.0) * Math.Max(0.1, 1 + taken / 100.0);
        int amount = ComputeDamage(Effective(user).Atk, coef, Effective(target).Def);
        Damage(user, target, amount, DamageCause.Skill, mark is not null);
    }

    private void Damage(BattleUnit? source, BattleUnit target, int amount, DamageCause cause, bool marked)
    {
        int absorbed = Math.Min(target.Shield, amount);
        target.Shield -= absorbed;
        int hpLost = Math.Min(target.Hp, amount - absorbed);
        target.Hp -= hpLost;
        lastHit[target.Uid] = source?.Uid;

        var defSide = s.Stats.Sides[target.Side];
        defSide.DamageTaken += hpLost;
        defSide.ShieldAbsorbed += absorbed;
        if (s.Stats.Units.TryGetValue(target.Uid, out var ts)) ts.DamageTaken += hpLost;
        if (source is not null)
        {
            s.Stats.Sides[source.Side].DamageDealt += hpLost;
            if (s.Stats.Units.TryGetValue(source.Uid, out var ss)) ss.DamageDealt += hpLost;
        }
        else s.Stats.Sides[Opponent(target.Side)].DamageDealt += hpLost;
        Events.Add(new DamageEvent(source?.Uid, target.Uid, amount, absorbed, hpLost, target.Hp, target.Shield, cause, marked));
    }

    private void Heal(BattleUnit? source, BattleUnit target, int amount, HealCause cause)
    {
        if (!IsLiving(target)) return;
        int actual = Math.Min(amount, target.MaxHp - target.Hp);
        if (actual <= 0) return;
        target.Hp += actual;
        var side = source?.Side ?? target.Side;
        s.Stats.Sides[side].HealingDone += actual;
        if (source is not null && s.Stats.Units.TryGetValue(source.Uid, out var ss)) ss.HealingDone += actual;
        Events.Add(new HealEvent(source?.Uid, target.Uid, actual, target.Hp, cause));
    }

    private void GiveShield(BattleUnit? source, BattleUnit target, int amount, ShieldCause cause)
    {
        if (!IsLiving(target)) return;
        int cap = (int)Math.Floor(target.MaxHp * s.Rules.ShieldCapPct / 100.0 + 1e-9);
        int actual = Math.Min(amount, cap - target.Shield);
        if (actual <= 0) return;
        target.Shield += actual;
        var side = source?.Side ?? target.Side;
        s.Stats.Sides[side].ShieldGiven += actual;
        if (source is not null && s.Stats.Units.TryGetValue(source.Uid, out var ss)) ss.ShieldGiven += actual;
        Events.Add(new ShieldEvent(source?.Uid, target.Uid, actual, target.Shield, cause));
    }

    private void ApplyStatus(BattleUnit? source, BattleUnit target, StatusEffect e)
    {
        if (!IsLiving(target)) return;
        if (e.Chance is double chance && chance < 1)
        {
            if (preview)
            {
                Possible.Add((target.Uid, e.Status));
                return;
            }
            var (roll, next) = Rng.Next(s.RngState);
            s.RngState = next;
            if (roll >= chance)
            {
                Events.Add(new StatusResistedEvent(target.Uid, e.Status));
                return;
            }
        }
        int value = e.Value
            ?? (e.ValueAtkScale is double scale && source is not null
                ? (int)Math.Floor(Effective(source).Atk * scale + 1e-9)
                : s.Rules.StatusDefaults.GetValueOrDefault(e.Status));
        int duration = e.Status == StatusId.Stun ? 1 : Math.Max(1, e.Duration);
        var existing = Status(target, e.Status);
        if (existing is null)
        {
            existing = new StatusInstance { Id = e.Status, Remaining = duration, Value = value, SourceUid = source?.Uid };
            target.Statuses.Add(existing);
        }
        else
        {
            existing.Remaining = Math.Max(existing.Remaining, duration);
            existing.Value = Math.Max(existing.Value, value);
            existing.SourceUid = source?.Uid ?? existing.SourceUid;
        }
        var applied = s.Stats.Sides[source?.Side ?? target.Side].StatusesApplied;
        applied[e.Status] = applied.GetValueOrDefault(e.Status) + 1;
        Events.Add(new StatusAppliedEvent(source?.Uid, target.Uid, e.Status, existing.Remaining, existing.Value));
    }

    private void Cleanse(BattleUnit target, int? count)
    {
        int max = count ?? int.MaxValue;
        var removed = new List<StatusId>();
        for (int i = 0; i < target.Statuses.Count && removed.Count < max;)
        {
            if (StatusSets.IsNegative(target.Statuses[i].Id))
            {
                removed.Add(target.Statuses[i].Id);
                target.Statuses.RemoveAt(i);
            }
            else i++;
        }
        if (removed.Count > 0) Events.Add(new StatusCleansedEvent(target.Uid, removed));
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // ĐIỆN LƯỚI & CHÍNH SÁCH (bước 4)
    // ════════════════════════════════════════════════════════════════════════════════
    private void AddEnergy(Side side, int amount, EnergyReason reason)
    {
        if (amount == 0) return;
        var st = s.Sides[side];
        var stats = s.Stats.Sides[side];
        if (amount > 0)
        {
            int actual = Math.Max(0, Math.Min(amount, s.Rules.EnergyCap - st.Energy));
            int wasted = amount - actual;
            st.Energy += actual;
            stats.EnergyGained += actual;
            stats.EnergyWasted += wasted;
            Events.Add(new EnergyEvent(side, actual, st.Energy, wasted, reason));
            CheckFortify(side);
        }
        else
        {
            int actual = Math.Min(-amount, st.Energy);
            st.Energy -= actual;
            if (reason == EnergyReason.SkillCost) stats.EnergySpent += actual;
            if (actual > 0) Events.Add(new EnergyEvent(side, -actual, st.Energy, 0, reason));
        }
    }

    /// <summary>Gia Cố: lần đầu bể điện đạt ngưỡng, tuyến trước nhận khiên theo % HP tối đa.</summary>
    private void CheckFortify(Side side)
    {
        var st = s.Sides[side];
        if (st.Policy != PolicyId.Fortify || st.FortifyUsed || st.Energy < s.Rules.FortifyThreshold) return;
        st.FortifyUsed = true;
        Events.Add(new PolicyTriggeredEvent(side, PolicyId.Fortify));
        foreach (var u in Living(s, side).FindAll(InFront))
            GiveShield(null, u, (int)Math.Floor(u.MaxHp * s.Rules.FortifyShieldPct / 100.0 + 1e-9), ShieldCause.Fortify);
    }

    // ════════════════════════════════════════════════════════════════════════════════
    // ĐƠN VỊ
    // ════════════════════════════════════════════════════════════════════════════════
    private int? FreeSlot(Side side) => FreeSlotOf(s, side);

    private static int? FreeSlotOf(BattleState s, Side side)
    {
        for (int slot = 0; slot < 6; slot++)
        {
            bool taken = false;
            foreach (var u in s.Units)
                if (u.Side == side && u.Slot == slot && IsLiving(u)) { taken = true; break; }
            if (!taken) return slot;
        }
        return null;
    }

    private void Summon(BattleUnit user, SummonEffect e)
    {
        if (!s.SummonTemplates.TryGetValue(e.TemplateId, out var template)) return;
        for (int i = 0; i < e.Count; i++)
        {
            if (FreeSlot(user.Side) is not int slot) return;
            s.Units.RemoveAll(u => u.Side == user.Side && u.Slot == slot && !IsLiving(u));
            var unit = MakeUnit(template, user.Side, slot, summoned: true);
            Events.Add(new SummonEvent(user.Uid, Snapshot(unit)));
        }
    }

    private BattleUnit MakeUnit(UnitTemplate t, Side side, int slot, bool summoned)
    {
        string uid = side == Side.Ally && !summoned ? $"a{slot}" : side == Side.Enemy ? $"e{s.NextUidSeq++}" : $"s{s.NextUidSeq++}";
        var unit = new BattleUnit
        {
            Uid = uid, DefId = t.DefId, NameKey = t.NameKey, Side = side, Slot = slot, Role = t.Role, Level = t.Level,
            Tags = t.Tags, IsBoss = t.IsBoss ?? false, Inert = t.Inert ?? false, Summoned = summoned,
            MaxHp = Math.Max(1, t.Stats.Hp), Hp = Math.Max(1, t.Stats.Hp), Shield = 0, Atk = t.Stats.Atk, Def = t.Stats.Def, Spd = t.Stats.Spd,
            Alive = true, Skills = t.Skills, Script = t.Script, ScriptIndex = 0, Intent = null,
        };
        s.Units.Add(unit);
        s.Stats.Units[uid] = new UnitBattleStats { DefId = t.DefId, Side = side };
        return unit;
    }

    public static UnitSnapshot Snapshot(BattleUnit u) => new()
    {
        Uid = u.Uid, DefId = u.DefId, NameKey = u.NameKey, Side = u.Side, Slot = u.Slot, Role = u.Role, Level = u.Level,
        IsBoss = u.IsBoss, Inert = u.Inert, Tags = u.Tags, MaxHp = u.MaxHp, Hp = u.Hp, Shield = u.Shield,
    };
}

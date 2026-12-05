using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 11: preview khớp apply, GetLegalActions nhất quán với ApplyAction, AI luôn hợp lệ, state đầu vào không đổi.</summary>
public class PreviewAndLegalityTests
{
    // ── Ca preview có đáp án tính tay ─────────────────────────────────────────────
    [Fact]
    public void Preview_reports_damage_shield_absorption_lethality_certain_and_possible_statuses()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, 1000, 100, 0, 100, Active("skill", 0, FoeAll, 0, Dmg(1.0), St(StatusId.Slow, 2, 30, 0.5), St(StatusId.Mark, 2)))],
            [Dummy("d0", 0, 50), Dummy("d1", 1, 1000)]));
        sim.U("e1").Shield = 20;
        uint rng = sim.S.RngState;
        string before = Json(sim.S);
        var p = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "skill", null));
        Assert.True(p.Ok);
        Assert.Null(p.LockReason);
        Assert.Equal(2, p.Entries.Count);
        var e1 = p.Entries[0];
        Assert.Equal(("e1", Side.Enemy, 0), (e1.Uid, e1.Side, e1.Slot));
        Assert.Equal((100, 20, 50, true), (e1.Damage, e1.ShieldAbsorbed, e1.HpLost, e1.Lethal));
        Assert.Empty(e1.Statuses);          // đích đã chết trước khi nhận trạng thái
        Assert.Empty(e1.PossibleStatuses);
        var e2 = p.Entries[1];
        Assert.Equal(("e2", 1), (e2.Uid, e2.Slot));
        Assert.Equal((100, 0, 100, false), (e2.Damage, e2.ShieldAbsorbed, e2.HpLost, e2.Lethal));
        Assert.Equal([StatusId.Mark], e2.Statuses);
        Assert.Equal([StatusId.Slow], e2.PossibleStatuses);
        Assert.Equal(2, p.EnergyAfter);
        Assert.Equal(before, Json(sim.S));
        Assert.Equal(rng, sim.S.RngState); // preview không quay RNG

        var ev = sim.Do("skill");
        var d = ev.OfType<DamageEvent>().ToList();
        Assert.Equal((100, 20, 50), (d[0].Amount, d[0].ShieldAbsorbed, d[0].HpLost));
        Assert.Equal((100, 0, 100), (d[1].Amount, d[1].ShieldAbsorbed, d[1].HpLost));
    }

    [Fact]
    public void Preview_includes_marked_damage_energy_gain_and_heal_and_shield_amounts()
    {
        var sim = new Sim(Setup(
            [Hero("a", 0, 1000, 100, 0, 100, Active("mend", 0, Friend, 0, Heal(null, 10), Shield(null, 5))), Hero("b", 1, 1000, 50, 0, 50)],
            [Dummy("d0", 0, 1000)]));
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Mark, 2, 25));
        var atk = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "basic", 0));
        Assert.Equal(125, atk.Entries.Single().Damage);
        Assert.Equal(3, atk.EnergyAfter); // 2 + 1 từ đòn thường
        sim.U("a1").Hp = 500;
        var heal = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "mend", 1));
        var entry = heal.Entries.Single();
        Assert.Equal(("a1", Side.Ally), (entry.Uid, entry.Side));
        Assert.Equal((100, 50), (entry.Heal, entry.Shield));
        Assert.Equal(2, heal.EnergyAfter);
        // hồi không vượt tối đa
        sim.U("a1").Hp = 990;
        Assert.Equal(10, BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "mend", 1)).Entries.Single().Heal);
    }

    [Fact]
    public void Preview_of_an_invalid_action_is_not_ok_and_has_the_lock_reason()
    {
        var sim = new Sim(Solo(Active("big", 5, Foe, 0, Dmg(1))));
        var p = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "big", 0));
        Assert.False(p.Ok);
        Assert.Equal(LockReason.NotEnoughEnergy, p.LockReason);
        Assert.Empty(p.Entries);
    }

    // ── Duyệt nhiều trạng thái của các trận auto ──────────────────────────────────
    private static IEnumerable<BattleSetup> Setups()
    {
        yield return Scenarios.Big(1);
        yield return Scenarios.Big(2, AiStyle.Aggressive, AiStyle.Control);
        yield return Scenarios.Big(3, AiStyle.Defensive, AiStyle.Aggressive);
        yield return Scenarios.Big(4, AiStyle.Control, AiStyle.Defensive);
        yield return Scenarios.Big(5);
        yield return Scenarios.BossBattle(1);
        yield return Scenarios.BossBattle(2, AiStyle.Aggressive);
        yield return Scenarios.BossBattle(3, AiStyle.Defensive);
    }

    private static List<BattleEvent> CoreEvents(IReadOnlyList<BattleEvent> events)
    {
        // bước 2–4 của bộ giải: trước knock-out / cuối vòng / chuyển lượt
        var core = new List<BattleEvent>();
        foreach (var e in events)
        {
            if (e is KoEvent or RoundEndEvent or BattleEndEvent or TurnStartEvent or TurnSkippedEvent or IntentEvent or WaveStartEvent or RoundStartEvent or StatusExpiredEvent)
                break;
            // cuối vòng (corrode / regen / nội tại) đến sau bước 4
            if (e is DamageEvent { Cause: DamageCause.Corrode } or HealEvent { Cause: HealCause.Regen or HealCause.Passive } or ShieldEvent { Cause: ShieldCause.Passive })
                break;
            core.Add(e);
        }
        return core;
    }

    private static void CheckPreviewMatchesApply(BattleState state, BattleAction action, ActionPreview preview, IReadOnlyList<BattleEvent> events)
    {
        string label = $"{action.ActorUid}/{action.SkillId}@{action.TargetSlot} vòng {state.Round}";
        var core = CoreEvents(events);
        var actor = BattleEngine.GetUnit(state, action.ActorUid)!;

        var touched = new HashSet<string>();
        foreach (var e in core)
        {
            switch (e)
            {
                case DamageEvent d: touched.Add(d.TargetUid); break;
                case HealEvent h: touched.Add(h.TargetUid); break;
                case ShieldEvent s: touched.Add(s.TargetUid); break;
                case StatusAppliedEvent s: touched.Add(s.TargetUid); break;
            }
        }
        var previewByUid = preview.Entries.ToDictionary(e => e.Uid);
        foreach (var uid in touched) Assert.True(previewByUid.ContainsKey(uid), $"{label}: preview thiếu đơn vị {uid}; core={Json(core)}; entries={Json(preview.Entries)}");

        foreach (var entry in preview.Entries)
        {
            var dmg = core.OfType<DamageEvent>().Where(d => d.TargetUid == entry.Uid).ToList();
            Assert.True(entry.Damage == dmg.Sum(d => d.Amount), $"{label}: damage {entry.Uid} preview={entry.Damage} thật={dmg.Sum(d => d.Amount)}");
            Assert.True(entry.ShieldAbsorbed == dmg.Sum(d => d.ShieldAbsorbed), $"{label}: shieldAbsorbed {entry.Uid}");
            Assert.True(entry.HpLost == dmg.Sum(d => d.HpLost), $"{label}: hpLost {entry.Uid}");
            Assert.True(entry.Heal == core.OfType<HealEvent>().Where(h => h.TargetUid == entry.Uid).Sum(h => h.Amount), $"{label}: heal {entry.Uid}");
            Assert.True(entry.Shield == core.OfType<ShieldEvent>().Where(h => h.TargetUid == entry.Uid).Sum(h => h.Amount), $"{label}: shield {entry.Uid}");

            // HP sau bước 2–4 theo sự kiện (hoặc HP cũ nếu không có sự kiện)
            var unitBefore = BattleEngine.GetUnit(state, entry.Uid);
            int hp = unitBefore?.Hp ?? int.MaxValue;
            foreach (var e in core)
            {
                if (e is DamageEvent d && d.TargetUid == entry.Uid) hp = d.HpAfter;
                else if (e is HealEvent h && h.TargetUid == entry.Uid) hp = h.HpAfter;
            }
            Assert.True(entry.Lethal == (hp <= 0), $"{label}: lethal {entry.Uid} preview={entry.Lethal} hpSauSựKiện={hp}");

            var applied = core.OfType<StatusAppliedEvent>().Where(s => s.TargetUid == entry.Uid).Select(s => s.Status).Distinct().ToList();
            foreach (var st in entry.Statuses) Assert.True(applied.Contains(st), $"{label}: trạng thái chắc chắn {st} không được áp lên {entry.Uid}");
            foreach (var st in applied)
                Assert.True(entry.Statuses.Contains(st) || entry.PossibleStatuses.Contains(st), $"{label}: {st} được áp lên {entry.Uid} nhưng preview không báo");
        }

        int expectedEnergy = state.Sides[actor.Side].Energy;
        foreach (var e in core)
            if (e is EnergyEvent en && en.Side == actor.Side) expectedEnergy = en.Value;
        Assert.True(preview.EnergyAfter == expectedEnergy, $"{label}: energyAfter preview={preview.EnergyAfter} thật={expectedEnergy}");
    }

    private static void CheckLegalityAtState(BattleState state)
    {
        string before = Json(state);
        var unit = BattleEngine.GetActiveUnit(state)!;
        var legal = BattleEngine.GetLegalActions(state);
        Assert.NotEmpty(legal);
        Assert.Equal(legal.Count, legal.Distinct().Count());
        Assert.All(legal, a => Assert.Equal(unit.Uid, a.ActorUid));

        foreach (var action in legal)
        {
            var preview = BattleEngine.PreviewAction(state, action);
            Assert.True(preview.Ok, $"preview từ chối hành động hợp lệ {action}");
            var result = BattleEngine.ApplyAction(state, action);
            Assert.True(result.Ok, $"apply từ chối hành động hợp lệ {action}: {result.Error}");
            Assert.NotSame(state, result.State);
            CheckPreviewMatchesApply(state, action, preview, result.Events);
        }
        Assert.Equal(before, Json(state));

        // hành động ngoài danh sách phải bị từ chối, state là chính đối tượng đầu vào
        var legalSet = legal.ToHashSet();
        var anchors = new int?[] { null, 0, 1, 2, 3, 4, 5 };
        foreach (var skill in unit.Skills)
            foreach (var anchor in anchors)
            {
                var action = new BattleAction(unit.Uid, skill.Id, anchor);
                if (legalSet.Contains(action)) continue;
                var r = BattleEngine.ApplyAction(state, action);
                Assert.False(r.Ok, $"hành động ngoài GetLegalActions lại được chấp nhận: {action}");
                Assert.NotNull(r.Error);
                Assert.Same(state, r.State);
                Assert.Empty(r.Events);
                var p = BattleEngine.PreviewAction(state, action);
                Assert.False(p.Ok);
                Assert.Equal(r.Error, p.LockReason);
            }
        // người không tới lượt
        foreach (var other in state.Units.Where(u => u.Uid != unit.Uid && u.Alive).Take(3))
            Assert.Equal(LockReason.NotYourTurn, BattleEngine.ApplyAction(state, new BattleAction(other.Uid, other.Skills.FirstOrDefault()?.Id ?? "none", null)).Error);
        Assert.Equal(before, Json(state));
    }

    [Fact]
    public void Preview_matches_apply_and_legal_actions_agree_with_apply_across_many_auto_battle_states()
    {
        int states = 0;
        foreach (var setup in Setups())
        {
            var (state, _) = BattleEngine.CreateBattle(setup);
            int step = 0;
            while (state.Phase == BattlePhase.AwaitAction && step < 400)
            {
                CheckLegalityAtState(state);
                states++;
                var legal = BattleEngine.GetLegalActions(state);
                // đa số bước theo AI; thỉnh thoảng đi hành động hợp lệ khác để phủ nhiều trạng thái hơn
                var action = step % 4 == 3 ? legal[(step * 7) % legal.Count] : BattleEngine.ChooseAction(state);
                var r = BattleEngine.ApplyAction(state, action);
                Assert.True(r.Ok);
                state = r.State;
                step++;
            }
            Assert.Equal(BattlePhase.Ended, state.Phase);
        }
        Assert.True(states > 150, $"chỉ kiểm tra {states} trạng thái");
    }

    [Fact]
    public void ApplyAction_does_not_mutate_the_input_state_and_returns_a_new_state()
    {
        var (state, _) = BattleEngine.CreateBattle(Scenarios.Big(8));
        for (int i = 0; i < 25 && state.Phase == BattlePhase.AwaitAction; i++)
        {
            string before = Json(state);
            var r = BattleEngine.ApplyAction(state, BattleEngine.ChooseAction(state));
            Assert.True(r.Ok);
            Assert.Equal(before, Json(state));
            Assert.NotSame(state, r.State);
            state = r.State;
        }
    }

    [Fact]
    public void Invalid_ApplyAction_returns_the_very_same_state_object_with_no_events()
    {
        var (state, _) = BattleEngine.CreateBattle(Scenarios.Big(1));
        string before = Json(state);
        var r = BattleEngine.ApplyAction(state, new BattleAction(state.ActiveUid!, "no_such_skill", null));
        Assert.False(r.Ok);
        Assert.Equal(LockReason.UnknownSkill, r.Error);
        Assert.Same(state, r.State);
        Assert.Empty(r.Events);
        Assert.Equal(before, Json(state));
    }

    // ── AI ────────────────────────────────────────────────────────────────────────
    [Fact]
    public void Ai_is_pure_deterministic_always_legal_and_battles_end_across_thirty_plus_seeds()
    {
        var styles = new[] { AiStyle.Balanced, AiStyle.Aggressive, AiStyle.Defensive, AiStyle.Control };
        int battles = 0;
        for (uint seed = 1; seed <= 36; seed++)
        {
            var setup = seed % 3 == 0
                ? Scenarios.BossBattle(seed, styles[seed % 4])
                : Scenarios.Big(seed, styles[seed % 4], styles[(seed / 4) % 4]);
            var (state, _) = BattleEngine.CreateBattle(setup);
            int actions = 0;
            while (state.Phase == BattlePhase.AwaitAction)
            {
                Assert.True(++actions < 1500, $"seed {seed}: trận không kết thúc");
                string before = Json(state);
                uint rng = state.RngState;
                var chosen = BattleEngine.ChooseAction(state);
                var again = BattleEngine.ChooseAction(state);
                Assert.Equal(chosen, again);
                Assert.Equal(rng, state.RngState); // AI không dùng RNG
                Assert.Equal(before, Json(state)); // AI thuần
                Assert.Contains(chosen, BattleEngine.GetLegalActions(state));
                var r = BattleEngine.ApplyAction(state, chosen);
                Assert.True(r.Ok, $"seed {seed}: {r.Error}");
                state = r.State;
            }
            Assert.NotNull(state.Result);
            Assert.True(state.Result!.Rounds <= state.Rules.MaxRounds);
            battles++;
        }
        Assert.Equal(36, battles);
    }

    [Fact]
    public void RunAutoBattle_ends_with_a_result_and_a_final_battleEnd_event()
    {
        for (uint seed = 1; seed <= 6; seed++)
        {
            var run = BattleEngine.RunAutoBattle(Scenarios.Big(seed));
            Assert.Equal(BattlePhase.Ended, run.State.Phase);
            Assert.NotNull(run.State.Result);
            Assert.IsType<BattleEndEvent>(run.Events[^1]);
            Assert.Single(run.Events.OfType<BattleEndEvent>());
            Assert.Equal(run.State.Result, ((BattleEndEvent)run.Events[^1]).Result);
            Assert.True(run.Actions.Count > 3);
        }
    }

    [Fact]
    public void Aggressive_ai_goes_for_the_target_it_can_kill()
    {
        // "aggressive" dồn sát thương vào đích dễ hạ nhất: đơn vị còn 1 HP thay vì đơn vị đầy máu
        var setup = Setup([Hero("a", 0)], [Dummy("weak", 0, 1), Dummy("full", 1, 100000)]);
        setup = setup with { Ally = setup.Ally with { Ai = new AiProfile(AiStyle.Aggressive) } };
        var sim = new Sim(setup);
        var chosen = BattleEngine.ChooseAction(sim.S);
        Assert.Equal(new BattleAction("a0", "basic", 0), chosen);
    }

    [Fact]
    public void Ai_uses_the_focus_tag_when_it_can_reach_a_tagged_enemy()
    {
        var setup = Setup([Hero("a", 0)], [Dummy("plain", 0, 1000), Dummy("pylon", 1, 1000, 0, 1, "device")]);
        setup = setup with { Ally = setup.Ally with { Ai = new AiProfile(AiStyle.Balanced, "device") } };
        var sim = new Sim(setup);
        Assert.Equal(new BattleAction("a0", "basic", 1), BattleEngine.ChooseAction(sim.S));
    }
}

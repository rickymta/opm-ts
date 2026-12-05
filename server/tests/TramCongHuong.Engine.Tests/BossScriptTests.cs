using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;
using static TramCongHuong.Engine.Tests.Scenarios;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 10: kịch bản boss — ý định, pattern, fallback, channel, summon.</summary>
public class BossScriptTests
{
    private static UnitPlacement Tough(string id, int slot, int spd = 100) => Hero(id, slot, 50000, 1, 0, spd);

    private static ScriptStep[] Steps(params ScriptStep[] s) => s;

    private static IntentEvent LastIntent(IEnumerable<BattleEvent> log, string uid) => log.OfType<IntentEvent>().Last(e => e.Uid == uid);

    // ── Ý định báo trước ──────────────────────────────────────────────────────────
    [Fact]
    public void Intent_is_announced_at_round_start_and_the_boss_follows_it()
    {
        var setup = Setup([Tough("a", 0), Tough("b", 1)], [Boss(1, 50000, 50, 200, Steps(new ScriptStep("slam")), Slam())]);
        var sim = new Sim(setup);
        int roundStart = sim.Start.IndexOf<RoundStartEvent>();
        int intentIdx = sim.Start.IndexOf<IntentEvent>();
        int turnStart = sim.Start.IndexOf<TurnStartEvent>();
        Assert.True(roundStart < intentIdx && intentIdx < turnStart, "roundStart → intent → turnStart");
        var intent = ((IntentEvent)sim.Start[intentIdx]).Intent!;
        Assert.Equal("slam", intent.SkillId);
        Assert.Equal(Side.Ally, intent.TargetSide);
        Assert.Contains(intent.TargetSlot, new int?[] { 0, 1 });
        Assert.Equal([intent.TargetSlot!.Value], intent.AffectedSlots);
        Assert.Null(intent.LinkUid);
        Assert.Equal(intent, sim.U("e1").Intent);

        var chosen = BattleEngine.ChooseAction(sim.S);
        Assert.Equal(new BattleAction("e1", "slam", intent.TargetSlot), chosen);
        var ev = sim.Apply(chosen);
        var dmg = ev.OfType<DamageEvent>().Single();
        Assert.Equal($"a{intent.TargetSlot}", dmg.TargetUid);
        Assert.Equal(50, dmg.Amount);
    }

    [Fact]
    public void Pattern_repeats_each_round_and_the_next_intent_is_announced_right_after_each_turn()
    {
        var setup = Setup([Tough("a", 0), Tough("b", 1)],
            [Boss(1, 50000, 50, 200, Steps(new ScriptStep("slam"), new ScriptStep("sweep")), Slam(), Sweep())]);
        var sim = new Sim(setup);
        Assert.Equal(0, sim.U("e1").ScriptIndex);
        Assert.Equal("slam", sim.U("e1").Intent!.SkillId);

        var first = sim.Auto(); // boss đi vòng 1
        Assert.Equal(1, sim.U("e1").ScriptIndex);
        var next = first.OfType<IntentEvent>().Single(e => e.Uid == "e1").Intent!;
        Assert.Equal("sweep", next.SkillId);
        Assert.InRange(next.TargetSlot!.Value, 0, 2); // neo cột = slot tuyến trước
        Assert.Equal(next, sim.U("e1").Intent);

        while (sim.S.Phase == BattlePhase.AwaitAction && sim.S.Round <= 4) sim.Auto();
        var used = sim.Log.OfType<SkillUsedEvent>().Where(e => e.Uid == "e1").Select(e => e.SkillId).ToList();
        Assert.Equal(["slam", "sweep", "slam", "sweep"], used);
    }

    [Fact]
    public void Announced_intent_tracks_target_changes_when_the_target_is_removed()
    {
        var setup = Setup([Tough("a", 0, 300), Tough("b", 1, 250)],
            [Boss(1, 50000, 50, 50, Steps(new ScriptStep("slam")), Slam())]);
        var sim = new Sim(setup);
        var boss = sim.U("e1");
        boss.Intent = boss.Intent! with { TargetSlot = 1, AffectedSlots = [1] };
        sim.Kill(Side.Ally, 1);
        var ev = sim.Do("basic", 1); // a0 đánh boss (slot 1); a1 đã bị loại
        var updated = ev.OfType<IntentEvent>().Single(e => e.Uid == "e1").Intent!;
        Assert.Equal(0, updated.TargetSlot);
        Assert.Equal([0], updated.AffectedSlots);
        Assert.Equal("slam", updated.SkillId);
        Assert.Equal(updated, sim.U("e1").Intent);
    }

    [Fact]
    public void Announced_column_intent_updates_its_affected_slots_when_a_unit_in_the_column_dies()
    {
        var setup = Setup([Tough("a", 0, 300), Tough("b", 1, 250), Tough("c", 3, 200)],
            [Boss(1, 50000, 50, 50, Steps(new ScriptStep("sweep")), Sweep())]);
        var sim = new Sim(setup);
        var boss = sim.U("e1");
        boss.Intent = boss.Intent! with { TargetSlot = 0, AffectedSlots = [0, 3] };
        sim.Kill(Side.Ally, 3);
        var ev = sim.Do("basic", 1);
        var updated = ev.OfType<IntentEvent>().Single(e => e.Uid == "e1").Intent!;
        Assert.Equal(0, updated.TargetSlot);
        Assert.Equal([0], updated.AffectedSlots);
    }

    [Fact]
    public void Intent_is_not_reannounced_when_nothing_about_it_changed()
    {
        var setup = Setup([Tough("a", 0, 300), Tough("b", 1, 250)],
            [Boss(1, 50000, 50, 50, Steps(new ScriptStep("sweep")), Sweep())]);
        var sim = new Sim(setup);
        var ev = sim.Do("basic", 1);
        Assert.DoesNotContain(ev, e => e is IntentEvent);
    }

    [Fact]
    public void A_knocked_out_boss_loses_its_intent()
    {
        var setup = Setup([Hero("a", 0, 5000, 100, 0, 300)],
            [Boss(1, 1, 50, 50, Steps(new ScriptStep("slam")), Slam()), Dummy("pylon", 2, 5000)]);
        var sim = new Sim(setup);
        Assert.NotNull(sim.U("e1").Intent);
        var ev = sim.Do("basic", 1);
        Assert.Contains(ev, e => e is KoEvent { Uid: "e1" });
        Assert.Null(sim.U("e1").Intent);
        Assert.DoesNotContain(ev, e => e is IntentEvent { Uid: "e1" });
    }

    [Fact]
    public void A_stale_intent_target_is_replaced_by_a_legal_target_when_the_boss_acts()
    {
        var setup = Setup([Tough("a", 0), Tough("b", 1)], [Boss(1, 50000, 50, 200, Steps(new ScriptStep("slam")), Slam())]);
        var sim = new Sim(setup);
        var boss = sim.U("e1");
        boss.Intent = boss.Intent! with { TargetSlot = 1, AffectedSlots = [1] };
        sim.Kill(Side.Ally, 1);
        var action = BattleEngine.ChooseAction(sim.S);
        Assert.Equal("slam", action.SkillId);
        Assert.Equal(0, action.TargetSlot);
        Assert.Contains(action, BattleEngine.GetLegalActions(sim.S));
    }

    // ── Fallback ──────────────────────────────────────────────────────────────────
    [Fact]
    public void Channel_step_without_any_link_device_uses_the_fallback_skill()
    {
        var setup = Setup([Tough("a", 0)],
            [Boss(1, 50000, 50, 200, Steps(new ScriptStep("beam", "slam")), Slam(), Beam())]);
        var sim = new Sim(setup);
        var intent = sim.U("e1").Intent!;
        Assert.Equal("slam", intent.SkillId);
        Assert.Null(intent.LinkUid);
    }

    [Fact]
    public void Script_unit_with_nothing_usable_skips_with_noAction_and_resumes_when_the_cooldown_ends()
    {
        var bigslam = Scripted("bigslam", Foe, 3, Dmg(1));
        var setup = Setup([Hero("a", 0, 100000, 1, 0, 100)], [Boss(1, 100000, 50, 200, Steps(new ScriptStep("bigslam")), bigslam)]);
        var sim = new Sim(setup);
        while (sim.S.Phase == BattlePhase.AwaitAction && sim.S.Round <= 5) sim.Auto();
        var log = sim.Log;
        var usedIdx = Enumerable.Range(0, log.Count).Where(i => log[i] is SkillUsedEvent { Uid: "e1" }).ToList();
        // dùng ở vòng 1 → hồi chiêu 3 → sẵn sàng lại ở vòng 5
        Assert.Equal(2, usedIdx.Count);
        // (sau lần dùng thứ hai ở vòng 5 hồi chiêu lại chạy: vòng 6 lại noAction, nên chỉ xét trước lần dùng thứ hai)
        var skippedIdx = Enumerable.Range(0, log.Count).Where(i => i < usedIdx[1] && log[i] is TurnSkippedEvent { Uid: "e1", Reason: TurnSkipReason.NoAction }).ToList();
        Assert.Equal(3, skippedIdx.Count);
        // mỗi lần bỏ lượt noAction đi liền sau turnStart của chính nó, ở vòng 2, 3, 4
        Assert.Equal([2, 3, 4], skippedIdx.Select(i => Assert.IsType<TurnStartEvent>(log[i - 1]).Round));
        Assert.All(skippedIdx, i => Assert.Equal("e1", ((TurnStartEvent)log[i - 1]).Uid));
        // ngay sau lượt đầu, ý định bị bỏ trống (hồi chiêu); trước lần dùng thứ hai ý định là bigslam
        var firstIntentAfterUse = log.Skip(usedIdx[0]).OfType<IntentEvent>().First(e => e.Uid == "e1");
        Assert.Null(firstIntentAfterUse.Intent);
        var lastIntentBeforeSecondUse = log.Take(usedIdx[1]).OfType<IntentEvent>().Last(e => e.Uid == "e1");
        Assert.Equal("bigslam", lastIntentBeforeSecondUse.Intent!.SkillId);
    }

    [Fact]
    public void Scripted_skills_cannot_be_used_by_units_without_a_script()
    {
        var setup = Setup([Hero("a", 0, 1000, 100, 0, 100, Scripted("boom", Foe, 0, Dmg(9)))], [Dummy("d", 0)]);
        var sim = new Sim(setup);
        Assert.Equal(LockReason.ScriptedOnly, sim.Option("a0", "boom").LockReason);
        Assert.DoesNotContain(BattleEngine.GetLegalActions(sim.S), a => a.SkillId == "boom");
        Assert.Equal(LockReason.ScriptedOnly, BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "boom", 0)).Error);
    }

    // ── Channel ───────────────────────────────────────────────────────────────────
    private static BattleSetup ChannelSetup(uint seed) => Setup(
        [Tough("a0", 0), Tough("a1", 1), Tough("a2", 2), Tough("a3", 3), Tough("a4", 4), Tough("a5", 5)],
        [Dummy("pylonL", 0, 300, 0, 1, "link"),
         Boss(1, 50000, 100, 200, Steps(new ScriptStep("beam", "slam")), Slam(), Beam()),
         Dummy("pylonR", 2, 300, 0, 1, "link")], seed);

    [Fact]
    public void Channel_picks_a_link_device_with_the_battle_rng_and_targets_the_opposite_column_of_that_device()
    {
        var links = new HashSet<string>();
        for (uint seed = 1; seed <= 60; seed++)
        {
            var sim = new Sim(ChannelSetup(seed));
            var intent = sim.Start.OfType<IntentEvent>().Single(e => e.Uid == "e2").Intent!;
            Assert.Equal("beam", intent.SkillId);
            Assert.Equal(Side.Ally, intent.TargetSide);
            Assert.Contains(intent.LinkUid, new[] { "e1", "e3" });
            var link = sim.U(intent.LinkUid!);
            int col = link.Slot % 3;
            Assert.Equal(col, intent.TargetSlot);
            Assert.Equal([col, col + 3], intent.AffectedSlots);
            links.Add(intent.LinkUid!);
        }
        Assert.Equal(2, links.Count); // RNG chọn cả hai thiết bị qua nhiều seed
    }

    [Fact]
    public void Channel_beam_hits_only_the_announced_column_when_the_link_is_alive()
    {
        var sim = new Sim(ChannelSetup(5));
        var intent = sim.U("e2").Intent!;
        int col = intent.TargetSlot!.Value;
        Assert.Equal("e2", sim.S.ActiveUid);
        var action = BattleEngine.ChooseAction(sim.S);
        Assert.Equal(new BattleAction("e2", "beam", col), action);
        var ev = sim.Apply(action);
        Assert.DoesNotContain(ev, e => e is SkillFizzledEvent);
        var damaged = ev.OfType<DamageEvent>().Select(d => d.TargetUid).ToList();
        Assert.Equal([$"a{col}", $"a{col + 3}"], damaged);
        Assert.All(ev.OfType<DamageEvent>(), d => Assert.Equal(180, d.Amount));
        var used = ev.OfType<SkillUsedEvent>().Single();
        Assert.Equal(col, used.TargetSlot);
        Assert.Equal([col, col + 3], used.Slots);
        Assert.Equal(0, sim.S.Stats.Sides.Enemy.Fizzles);
    }

    [Fact]
    public void Channel_fizzles_when_the_link_device_is_destroyed_before_the_boss_acts()
    {
        var setup = Setup([Hero("a", 0, 5000, 100, 0, 300), Tough("b", 2)],
            [Boss(1, 50000, 100, 100, Steps(new ScriptStep("beam", "slam")), Slam(), Beam()), Dummy("pylon", 2, 1, 0, 1, "link")]);
        var sim = new Sim(setup);
        var intent = sim.U("e1").Intent!;
        Assert.Equal("beam", intent.SkillId);
        Assert.Equal("e2", intent.LinkUid);
        Assert.Equal(2, intent.TargetSlot);

        sim.Do("basic", 2); // a0 phá trụ dẫn
        Assert.False(sim.U("e2").Alive);
        Assert.Equal("e1", sim.S.ActiveUid);
        var action = BattleEngine.ChooseAction(sim.S);
        Assert.Equal(new BattleAction("e1", "beam", 2), action);
        var ev = sim.Apply(action);
        int used = ev.IndexOf<SkillUsedEvent>();
        int fizzled = ev.IndexOf<SkillFizzledEvent>();
        Assert.True(used >= 0 && fizzled > used, "skillUsed rồi skillFizzled");
        Assert.Equal(new SkillFizzledEvent("e1", "beam", "e2"), ev[fizzled]);
        Assert.DoesNotContain(ev, e => e is DamageEvent);
        var def = ev.OfType<StatusAppliedEvent>().Single();
        Assert.Equal(("e1", "e1", StatusId.DefDown), (def.SourceUid, def.TargetUid, def.Status)); // onFizzle áp lên người dùng
        Assert.Contains(sim.U("e1").Statuses, s => s.Id == StatusId.DefDown);
        Assert.Equal(1, sim.S.Stats.Sides.Enemy.Fizzles);
        Assert.Equal(0, sim.S.Stats.Sides.Ally.Fizzles);
        Assert.Equal(5000, sim.U("a0").Hp);
        Assert.Equal(50000, sim.U("a2").Hp);
        // ý định kế tiếp: không còn thiết bị ⇒ fallback
        Assert.Equal("slam", LastIntent(ev, "e1").Intent!.SkillId);
    }

    // ── Summon ────────────────────────────────────────────────────────────────────
    private static BattleSetup SummonSetup(int count = 2) => Setup(
        [Hero("a", 0, 100000, 1, 0, 100), Hero("b", 1, 100000, 1, 0, 100)],
        [Boss(1, 100000, 50, 200, Steps(new ScriptStep("call", "slam")), Slam(), Call(count))]) with
    {
        SummonTemplates = new Dictionary<string, UnitTemplate> { ["minion"] = Minion() },
    };

    [Fact]
    public void Summon_fills_empty_slots_smallest_first_and_summoned_units_wait_until_next_round()
    {
        var sim = new Sim(SummonSetup());
        Assert.Equal("call", sim.U("e1").Intent!.SkillId);
        Assert.Null(sim.U("e1").Intent!.TargetSlot);
        var ev = sim.Auto();
        var summons = ev.OfType<SummonEvent>().ToList();
        Assert.Equal(2, summons.Count);
        Assert.All(summons, s => Assert.Equal("e1", s.ByUid));
        Assert.Equal([("e2", 0), ("e3", 2)], summons.Select(s => (s.Unit.Uid, s.Unit.Slot)));
        Assert.Equal(1, sim.S.InitialDeployed.Enemy); // không vào mẫu số điểm
        foreach (var uid in new[] { "e2", "e3" })
        {
            var u = sim.U(uid);
            Assert.True(u.Summoned);
            Assert.True(u.Alive);
            Assert.Equal("minion", u.DefId);
            Assert.DoesNotContain(sim.S.Order, o => o == uid); // chưa có trong thứ tự vòng 1
        }
        while (sim.S.Round == 1) sim.Auto();
        Assert.DoesNotContain(sim.Log, e => e is TurnStartEvent { Round: 1, Uid: "e2" or "e3" });
        while (sim.S.Round == 2) sim.Auto();
        var order2 = sim.Log.OfType<RoundStartEvent>().Single(e => e.Round == 2).Order;
        Assert.Contains("e2", order2);
        Assert.Contains("e3", order2);
        Assert.Contains(sim.Log, e => e is TurnStartEvent { Round: 2, Uid: "e2" });
    }

    [Fact]
    public void Summon_stops_when_the_side_is_full_and_planning_then_uses_the_fallback()
    {
        var sim = new Sim(SummonSetup());
        while (sim.S.Round < 4) sim.Auto(); // vòng 1: slot 0,2 — vòng 2: slot 3,4 — vòng 3: slot 5 (chỉ còn 1 chỗ)
        var summons = sim.Log.OfType<SummonEvent>().Select(s => (s.Unit.Uid, s.Unit.Slot)).ToList();
        Assert.Equal([("e2", 0), ("e3", 2), ("e4", 3), ("e5", 4), ("e6", 5)], summons);
        Assert.Equal(6, sim.S.Units.Count(u => u.Side == Side.Enemy && u.Alive));
        // hết slot: ý định kế tiếp dùng fallback
        Assert.Equal("slam", sim.U("e1").Intent!.SkillId);
        Assert.Equal("slam", LastIntent(sim.Log, "e1").Intent!.SkillId);

        // ép dùng call khi không còn slot: không triệu hồi gì
        Assert.Equal("e1", sim.S.ActiveUid);
        int before = sim.S.Units.Count;
        var ev = sim.Do("call");
        Assert.Contains(ev, e => e is SkillUsedEvent { SkillId: "call" });
        Assert.DoesNotContain(ev, e => e is SummonEvent);
        Assert.Equal(before, sim.S.Units.Count);
    }

    [Fact]
    public void Summon_reuses_the_slot_of_a_dead_unit_and_removes_its_corpse()
    {
        var enemies = new List<UnitPlacement>
        {
            Dummy("d0", 0, 1), Boss(1, 100000, 50, 100, Steps(new ScriptStep("call", "slam")), Slam(), Call(1)),
            Dummy("d2", 2, 100000), Dummy("d3", 3, 100000), Dummy("d4", 4, 100000), Dummy("d5", 5, 100000),
        };
        var setup = Setup([Hero("a", 0, 100000, 100, 0, 300)], enemies.ToArray()) with
        {
            SummonTemplates = new Dictionary<string, UnitTemplate> { ["minion"] = Minion() },
        };
        var sim = new Sim(setup);
        Assert.Equal("slam", sim.U("e2").Intent!.SkillId); // đủ 6 slot ⇒ fallback
        sim.Do("basic", 0); // hạ d0 ở slot 0
        var afterBoss = sim.Auto(); // boss dùng slam theo ý định
        Assert.Contains(afterBoss, e => e is SkillUsedEvent { SkillId: "slam" });
        Assert.Equal("call", LastIntent(afterBoss, "e2").Intent!.SkillId); // slot 0 đã trống ⇒ lập lại ý định call
        sim.Do("basic", 2);
        var ev = sim.Auto();
        var summon = ev.OfType<SummonEvent>().Single();
        Assert.Equal(("e7", 0), (summon.Unit.Uid, summon.Unit.Slot));
        var atSlot0 = sim.S.Units.Where(u => u.Side == Side.Enemy && u.Slot == 0).ToList();
        Assert.Single(atSlot0);
        Assert.True(atSlot0[0].Summoned);
        Assert.True(atSlot0[0].Alive);
    }

    [Fact]
    public void Summoned_unit_uids_continue_the_enemy_sequence_across_waves_and_summons()
    {
        var setup = SetupW(
            [Hero("a", 0, 100000, 100, 0, 300)],
            [[Boss(1, 100000, 50, 100, Steps(new ScriptStep("call")), Call(1)), Dummy("x", 0, 1)], [Dummy("w2", 0, 5)]]) with
        {
            SummonTemplates = new Dictionary<string, UnitTemplate> { ["minion"] = Minion() },
        };
        var sim = new Sim(setup);
        Assert.Equal(["e1", "e2"], sim.S.Units.Where(u => u.Side == Side.Enemy).Select(u => u.Uid).Order());
        sim.Do("basic", 0);          // hạ x (e1, slot 0)
        var ev = sim.Auto();         // boss triệu hồi vào slot 0
        Assert.Equal("e3", ev.OfType<SummonEvent>().Single().Unit.Uid);
    }

    [Fact]
    public void Allies_can_summon_into_their_own_empty_slots_too()
    {
        var caller = Active("call", 0, Me, 0, Summon("minion", 1));
        var setup = Setup([Hero("a", 0, 1000, 100, 0, 100, caller), Hero("b", 1, 1000, 100, 0, 10)], [Dummy("d", 0, 100000)]) with
        {
            SummonTemplates = new Dictionary<string, UnitTemplate> { ["minion"] = Minion() },
        };
        var sim = new Sim(setup);
        var ev = sim.Do("call");
        var s = ev.OfType<SummonEvent>().Single();
        Assert.Equal(("a0", 2), (s.ByUid, s.Unit.Slot)); // slot 0, 1 đã có người
        var unit = sim.U(s.Unit.Uid);
        Assert.Equal(Side.Ally, unit.Side);
        Assert.True(unit.Summoned);
        Assert.Equal(2, sim.S.InitialDeployed.Ally);
        Assert.DoesNotContain(sim.S.Order, o => o == unit.Uid);
    }
}

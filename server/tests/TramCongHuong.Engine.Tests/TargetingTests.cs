using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 2: chọn đích, che chắn.</summary>
public class TargetingTests
{
    /// <summary>Phe địch: 6 thiết bị inert (slot k ⇒ uid e{k+1}); ally a0 (slot 0) có đủ loại kỹ năng nhắm đích, a3 (slot 3) đứng sau.</summary>
    private static Sim Grid()
    {
        var allies = new[]
        {
            Hero("a0", 0, 1000, 100, 0, 100,
                Active("t_pierce", 0, FoePierce, 0, Dmg(0.1)),
                Active("t_col", 0, FoeColumn, 0, Dmg(0.1)),
                Active("t_row", 0, FoeRow, 0, Dmg(0.1)),
                Active("t_rowp", 0, FoeRowPierce, 0, Dmg(0.1)),
                Active("t_all", 0, FoeAll, 0, Dmg(0.1)),
                Active("t_ally", 0, Friend, 0, Heal(null, 1)),
                Active("t_self", 0, Me, 0, Heal(null, 1))),
            Hero("a3", 3, 1000, 100, 0, 90),
        };
        var wave = Enumerable.Range(0, 6).Select(s => Dummy($"d{s}", s, 1000)).ToArray();
        return new Sim(Setup(allies, wave));
    }

    [Fact]
    public void Single_target_only_offers_uncovered_units_and_back_row_is_covered_by_living_front()
    {
        var sim = Grid();
        Assert.Equal([0, 1, 2], sim.Anchors("a0", "basic"));
        Assert.False(BattleEngine.IsCovered(sim.S, sim.At(Side.Enemy, 0)));
        Assert.True(BattleEngine.IsCovered(sim.S, sim.At(Side.Enemy, 3)));
        Assert.True(BattleEngine.IsCovered(sim.S, sim.At(Side.Enemy, 5)));
    }

    [Fact]
    public void Cover_is_lifted_when_the_front_unit_of_that_column_is_gone()
    {
        var sim = Grid();
        var back = sim.At(Side.Enemy, 4);
        sim.Kill(Side.Enemy, 1);
        Assert.False(BattleEngine.IsCovered(sim.S, back));
        Assert.Equal([0, 2, 4], sim.Anchors("a0", "basic"));
        Assert.True(BattleEngine.IsCovered(sim.S, sim.At(Side.Enemy, 3)));
    }

    [Fact]
    public void Cover_is_lifted_in_real_combat_after_the_front_unit_is_knocked_out()
    {
        var allies = new[] { Hero("a", 0, 1000, 100, 0, 100) };
        var wave = new[] { Dummy("front", 0, 1), Dummy("back", 3, 1000), Dummy("other", 1, 1000) };
        var sim = new Sim(Setup(allies, wave));
        Assert.Equal([0, 1], sim.Anchors("a0", "basic"));
        sim.Do("basic", 0);
        Assert.Equal([1, 3], sim.Anchors("a0", "basic"));
    }

    [Fact]
    public void Inert_units_are_valid_targets_and_still_cover_their_column()
    {
        var sim = Grid();
        Assert.All(sim.S.Units.Where(u => u.Side == Side.Enemy), u => Assert.True(u.Inert));
        Assert.Contains(0, sim.Anchors("a0", "basic"));
        Assert.DoesNotContain(3, sim.Anchors("a0", "basic")); // thiết bị inert ở tuyến trước che thiết bị sau
        sim.Do("basic", 0); // đánh thiết bị inert được
        Assert.True(sim.U("e1").Hp < 1000);
    }

    [Fact]
    public void Marked_units_are_targetable_even_when_covered()
    {
        var sim = Grid();
        sim.At(Side.Enemy, 3).Statuses.Add(Stat(StatusId.Mark, 2, 25));
        Assert.Equal([0, 1, 2, 3], sim.Anchors("a0", "basic"));
    }

    [Fact]
    public void Taunt_restricts_single_target_choices_to_taunting_units()
    {
        var sim = Grid();
        sim.At(Side.Enemy, 2).Statuses.Add(Stat(StatusId.Taunt, 2));
        Assert.Equal([2], sim.Anchors("a0", "basic"));
        sim.At(Side.Enemy, 0).Statuses.Add(Stat(StatusId.Taunt, 2));
        Assert.Equal([0, 2], sim.Anchors("a0", "basic"));
    }

    [Fact]
    public void Taunt_on_a_covered_unmarked_unit_is_ignored()
    {
        var sim = Grid();
        sim.At(Side.Enemy, 4).Statuses.Add(Stat(StatusId.Taunt, 2));
        Assert.Equal([0, 1, 2], sim.Anchors("a0", "basic"));
        sim.At(Side.Enemy, 4).Statuses.Add(Stat(StatusId.Mark, 2, 25)); // đã bị đánh dấu ⇒ nhắm được ⇒ taunt có hiệu lực
        Assert.Equal([4], sim.Anchors("a0", "basic"));
    }

    [Fact]
    public void Pierce_single_can_pick_any_living_enemy_ignoring_cover_and_taunt()
    {
        var sim = Grid();
        Assert.Equal([0, 1, 2, 3, 4, 5], sim.Anchors("a0", "t_pierce"));
        sim.At(Side.Enemy, 2).Statuses.Add(Stat(StatusId.Taunt, 2));
        Assert.Equal([0, 1, 2, 3, 4, 5], sim.Anchors("a0", "t_pierce"));
        sim.Kill(Side.Enemy, 5);
        Assert.Equal([0, 1, 2, 3, 4], sim.Anchors("a0", "t_pierce"));
    }

    [Fact]
    public void Column_hits_every_living_unit_of_the_column_anchored_on_the_front_slot()
    {
        var sim = Grid();
        var opts = sim.Option("a0", "t_col").Targets;
        Assert.Equal([0, 1, 2], opts.Select(o => o.Anchor ?? -1));
        Assert.Equal([1, 4], opts.Single(o => o.Anchor == 1).Slots);
        Assert.Equal(["e2", "e5"], opts.Single(o => o.Anchor == 1).Uids);
        Assert.All(opts, o => Assert.Equal(Side.Enemy, o.Side));
        sim.At(Side.Enemy, 2).Statuses.Add(Stat(StatusId.Taunt, 2)); // taunt không ảnh hưởng đòn cột
        Assert.Equal([0, 1, 2], sim.Anchors("a0", "t_col"));
    }

    [Fact]
    public void Column_remains_selectable_while_any_unit_of_it_lives_and_disappears_when_empty()
    {
        var sim = Grid();
        sim.Kill(Side.Enemy, 1);
        var opt = sim.Option("a0", "t_col").Targets.Single(o => o.Anchor == 1);
        Assert.Equal([4], opt.Slots);
        sim.Kill(Side.Enemy, 4);
        Assert.Equal([0, 2], sim.Anchors("a0", "t_col"));
    }

    [Fact]
    public void Row_without_pierce_offers_only_the_front_row_until_it_is_empty()
    {
        var sim = Grid();
        var opts = sim.Option("a0", "t_row").Targets;
        Assert.Single(opts);
        Assert.Equal(0, opts[0].Anchor);
        Assert.Equal([0, 1, 2], opts[0].Slots);
        foreach (var s in new[] { 0, 1, 2 }) sim.Kill(Side.Enemy, s);
        opts = sim.Option("a0", "t_row").Targets;
        Assert.Single(opts);
        Assert.Equal(3, opts[0].Anchor);
        Assert.Equal([3, 4, 5], opts[0].Slots);
    }

    [Fact]
    public void Row_with_pierce_offers_every_row_that_still_has_enemies()
    {
        var sim = Grid();
        Assert.Equal([0, 3], sim.Anchors("a0", "t_rowp"));
        foreach (var s in new[] { 0, 1, 2 }) sim.Kill(Side.Enemy, s);
        Assert.Equal([3], sim.Anchors("a0", "t_rowp"));
    }

    [Fact]
    public void All_has_a_single_null_anchor_and_covers_every_living_enemy()
    {
        var sim = Grid();
        var opts = sim.Option("a0", "t_all").Targets;
        var o = Assert.Single(opts);
        Assert.Null(o.Anchor);
        Assert.Equal([0, 1, 2, 3, 4, 5], o.Slots);
        sim.Kill(Side.Enemy, 3);
        Assert.Equal([0, 1, 2, 4, 5], sim.Option("a0", "t_all").Targets.Single().Slots);
    }

    [Fact]
    public void Ally_skills_target_any_living_ally_without_cover_and_self_skills_target_the_user()
    {
        var sim = Grid();
        var ally = sim.Option("a0", "t_ally").Targets;
        Assert.Equal([0, 3], ally.Select(t => t.Anchor ?? -1)); // a3 đứng sau a0 nhưng vẫn là đích
        Assert.All(ally, t => Assert.Equal(Side.Ally, t.Side));
        var self = Assert.Single(sim.Option("a0", "t_self").Targets);
        Assert.Null(self.Anchor);
        Assert.Equal(["a0"], self.Uids);
        Assert.Equal(Side.Ally, self.Side);
    }

    [Fact]
    public void Covered_target_is_rejected_with_invalidTarget_and_state_is_untouched()
    {
        var sim = Grid();
        string before = Json(sim.S);
        var r = BattleEngine.ApplyAction(sim.S, new BattleAction("a0", "basic", 3));
        Assert.False(r.Ok);
        Assert.Equal(LockReason.InvalidTarget, r.Error);
        Assert.Same(sim.S, r.State);
        Assert.Empty(r.Events);
        Assert.Equal(before, Json(sim.S));
        var p = BattleEngine.PreviewAction(sim.S, new BattleAction("a0", "basic", 3));
        Assert.False(p.Ok);
        Assert.Equal(LockReason.InvalidTarget, p.LockReason);
    }

    [Theory]
    [InlineData("basic", null)] // single cần neo
    [InlineData("t_all", 2)]    // all không có neo
    [InlineData("t_col", 3)]    // neo cột phải là slot tuyến trước
    [InlineData("t_row", 3)]    // hàng sau chưa chọn được khi tuyến trước còn
    [InlineData("t_self", 0)]   // self không có neo
    [InlineData("t_ally", 4)]   // slot 4 không có đồng đội
    [InlineData("basic", 6)]
    [InlineData("basic", -1)]
    public void Wrong_anchor_is_invalidTarget(string skill, int? anchor)
    {
        var sim = Grid();
        string before = Json(sim.S);
        var r = BattleEngine.ApplyAction(sim.S, new BattleAction("a0", skill, anchor));
        Assert.False(r.Ok);
        Assert.Equal(LockReason.InvalidTarget, r.Error);
        Assert.Equal(before, Json(sim.S));
    }

    [Fact]
    public void Enemy_side_uses_the_same_cover_rules_against_allies()
    {
        var allies = new[] { Hero("front", 0, 1000, 100, 0, 50), Hero("back", 3, 1000, 100, 0, 50), Hero("lone", 4, 1000, 100, 0, 50) };
        var sim = new Sim(Setup(allies, [Hero("foe", 0, 1000, 100, 0, 200)]));
        Assert.Equal("e1", sim.S.ActiveUid);
        Assert.Equal([0, 4], sim.Anchors("e1", "basic")); // a3 được a0 che; a4 không ai che
    }
}

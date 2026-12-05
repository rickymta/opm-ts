using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Nhóm 9: seed tái lập.</summary>
public class SeedReproducibilityTests
{
    [Fact]
    public void Same_setup_and_seed_give_byte_identical_event_json_and_final_state()
    {
        foreach (uint seed in new uint[] { 1, 2, 3, 42, 777, 12345, 4294967295 })
        {
            var a = BattleEngine.RunAutoBattle(Scenarios.Big(seed));
            var b = BattleEngine.RunAutoBattle(Scenarios.Big(seed));
            Assert.Equal(EngineJson.Serialize(a.Events), EngineJson.Serialize(b.Events));
            Assert.Equal(EngineJson.Serialize(a.Actions), EngineJson.Serialize(b.Actions));
            Assert.Equal(EngineJson.Serialize(a.State), EngineJson.Serialize(b.State));
        }
    }

    [Fact]
    public void Same_seed_is_reproducible_for_boss_battles_with_rng_driven_intents()
    {
        for (uint seed = 1; seed <= 8; seed++)
        {
            var a = BattleEngine.RunAutoBattle(Scenarios.BossBattle(seed));
            var b = BattleEngine.RunAutoBattle(Scenarios.BossBattle(seed));
            Assert.Equal(EngineJson.Serialize(a.Events), EngineJson.Serialize(b.Events));
        }
    }

    [Fact]
    public void Different_seeds_can_produce_different_battles_when_skills_have_a_chance()
    {
        var jsons = new HashSet<string>();
        for (uint seed = 1; seed <= 20; seed++)
            jsons.Add(EngineJson.Serialize(BattleEngine.RunAutoBattle(Scenarios.Big(seed)).Events));
        Assert.True(jsons.Count > 1, "20 seed khác nhau đều cho cùng một chuỗi sự kiện");
        Assert.True(jsons.Count >= 3, $"chỉ có {jsons.Count} kết quả khác nhau qua 20 seed");
    }

    [Fact]
    public void Battle_rng_state_starts_from_the_seed()
    {
        Assert.Equal(99u, new Sim(Scenarios.Big(99)).S.RngState);
    }

    [Fact]
    public void Resuming_from_serialized_state_continues_identically()
    {
        var setup = Scenarios.Big(31);
        var full = BattleEngine.RunAutoBattle(setup);
        var (state, _) = BattleEngine.CreateBattle(setup);
        int n = 0;
        while (state.Phase == BattlePhase.AwaitAction)
        {
            if (n++ % 3 == 0) state = EngineJson.Deserialize<BattleState>(EngineJson.Serialize(state))!;
            state = BattleEngine.ApplyAction(state, BattleEngine.ChooseAction(state)).State;
        }
        Assert.Equal(EngineJson.Serialize(full.State), EngineJson.Serialize(state));
    }
}

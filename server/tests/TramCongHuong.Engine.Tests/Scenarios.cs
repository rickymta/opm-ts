using TramCongHuong.Engine;
using static TramCongHuong.Engine.Tests.Fx;

namespace TramCongHuong.Engine.Tests;

/// <summary>Các tình huống nhiều thành phần dùng cho kiểm thử seed / preview / AI.</summary>
internal static class Scenarios
{
    /// <summary>Đội 4 người (taunt, burst có chance, hồi + gỡ, sương mù đánh dấu) đấu 2 đợt (có đơn vị gây ăn mòn theo xác suất).</summary>
    public static BattleSetup Big(uint seed, AiStyle allyStyle = AiStyle.Balanced, AiStyle enemyStyle = AiStyle.Balanced)
    {
        var setup = SetupW(
            [
                Hero("tank", 0, 600, 40, 30, 80,
                    Active("guard", 2, Foe, 2, Dmg(1.1), Shield(null, 22, EffectSelector.Self), St(StatusId.Taunt, 2, null, null, EffectSelector.Self))),
                Hero("striker", 1, 300, 90, 20, 110,
                    Active("burst", 3, Foe, 0, Dmg(2.3), St(StatusId.Slow, 2, 30, 0.5)),
                    Passive("hunt", Mod(ModifierStat.DamageDealtPct, 25, new PassiveCondition { OtherHpBelowPct = 50 }),
                        Trig(PassiveTrigger.OnKill, null, Energy(1)))),
                Hero("medic", 3, 320, 60, 30, 95,
                    Active("mend", 2, Friend, 0, Heal(2.0, 10), Cleanse(1)),
                    Active("barrier", 3, Friend, 1, Shield(1.5), St(StatusId.DefUp, 2))),
                Hero("fog", 4, 280, 70, 25, 90,
                    Active("haze", 3, FoeAll, 1, Dmg(0.6), St(StatusId.Mark, 2, null, 0.6)),
                    Active("pin", 2, FoeColumn, 0, Dmg(0.8), St(StatusId.DefDown, 2, null, 0.5)),
                    Active("surge", 2, Me, 0, St(StatusId.AtkUp, 2), St(StatusId.Regen, 2, 12), Energy(1))),
            ],
            [
                [
                    Hero("grunt", 0, 260, 55, 20, 90),
                    Hero("grunt2", 1, 260, 55, 20, 92),
                    Unit("spitter", 4, 200, 60, 15, 100, Basic(),
                        Active("spit", 2, FoePierce, 0, Dmg(1.2), St(StatusId.Corrode, 2, null, 0.5, null, 0.3))),
                ],
                [
                    Hero("brute", 1, 600, 60, 40, 70, Active("smash", 3, FoeRow, 1, Dmg(0.9), St(StatusId.Stun, 1, null, 0.4))),
                    Hero("grunt3", 3, 260, 55, 20, 90),
                ],
            ], seed)
            .AllyPolicy(PolicyId.Reserve).EnemyPolicy(PolicyId.Fortify);
        return setup with
        {
            Ally = setup.Ally with { Ai = new AiProfile(allyStyle) },
            Enemy = setup.Enemy with { Ai = new AiProfile(enemyStyle) },
        };
    }

    public static UnitTemplate Minion() => new()
    {
        DefId = "minion", NameKey = "unit.minion", Role = UnitRole.Minion, Level = 1, Stats = new Stats(80, 30, 0, 70), Skills = [Basic()],
    };

    public static SkillDef Slam() => Scripted("slam", Foe, 0, Dmg(1.0));
    public static SkillDef Sweep() => Scripted("sweep", FoeColumn, 0, Dmg(0.8));
    public static SkillDef Beam() => Scripted("beam", FoeColumn, 0, Dmg(1.8)) with
    {
        Channel = new ChannelDef { LinkTag = "link", OnFizzle = [St(StatusId.DefDown, 2)] },
    };
    public static SkillDef Call(int count = 1) => Scripted("call", Me, 0, Summon("minion", count));

    public static UnitPlacement Boss(int slot, int hp, int atk, int spd, IReadOnlyList<ScriptStep> pattern, params SkillDef[] skills) => Unit("boss", slot, hp, atk, 20, spd, skills) with
    {
        Role = UnitRole.Boss, IsBoss = true, Script = new ScriptDef { Pattern = pattern },
    };

    /// <summary>Trận boss: kịch bản slam → beam(fallback slam) → call(fallback sweep) → sweep, trụ dẫn, triệu hồi.</summary>
    public static BattleSetup BossBattle(uint seed, AiStyle allyStyle = AiStyle.Balanced)
    {
        var boss = Boss(1, 1800, 70, 90,
            [new ScriptStep("slam"), new ScriptStep("beam", "slam"), new ScriptStep("call", "sweep"), new ScriptStep("sweep")],
            Basic("boss_basic"), Slam(), Sweep(), Beam(), Call());
        var setup = SetupW(
            [
                Hero("tank", 0, 700, 40, 30, 80, Active("guard", 2, Foe, 2, Dmg(1.1), St(StatusId.Taunt, 2, null, null, EffectSelector.Self))),
                Hero("striker", 1, 400, 90, 20, 110, Active("burst", 3, FoePierce, 0, Dmg(2.3))),
                Hero("medic", 2, 400, 60, 30, 95, Active("mend", 2, Friend, 0, Heal(2.0, 10), Cleanse())),
                Hero("fog", 4, 380, 70, 25, 100, Active("haze", 3, FoeAll, 1, Dmg(0.6), St(StatusId.Mark, 2, null, 0.6))),
            ],
            [[boss, Dummy("pylon", 2, 300, 0, 1, "link"), Dummy("pylon2", 0, 300, 0, 1, "link")]], seed);
        return setup with
        {
            SummonTemplates = new Dictionary<string, UnitTemplate> { ["minion"] = Minion() },
            Ally = setup.Ally with { Ai = new AiProfile(allyStyle) },
        };
    }
}

using TramCongHuong.Engine;
using static TramCongHuong.Content.D;

namespace TramCongHuong.Content;

/// <summary>8 nhân vật, thứ tự đúng ContentIds.Heroes. Mỗi người [đòn thường, kỹ năng tốn điện, nội tại].</summary>
internal static class HeroData
{
    static HeroDef Hero(string id, UnitRole role, RecommendedRow row, UnlockSource unlock, params SkillDef[] skills) => new()
    {
        Id = id,
        NameKey = $"hero.{id}.name",
        TitleKey = $"hero.{id}.title",
        LoreKey = $"hero.{id}.lore",
        Role = role,
        BaseStats = BalanceData.HeroBase[id],
        Skills = skills,
        Tags = [role.ToString().ToLowerInvariant()],
        Unlock = unlock,
        RecommendedRow = row,
    };

    public static readonly IReadOnlyList<HeroDef> All =
    [
        Hero("de_chan", UnitRole.Tank, RecommendedRow.Front, new StarterUnlock(),
            Basic("de_chan_basic", 1.0),
            Active("de_chan_skill", 2, 2, EnemySingle, SkillVfx.Slam,
                Dmg(1.1),
                Shield(pctMaxHp: 22, to: EffectSelector.Self),
                Status(StatusId.Taunt, 2, to: EffectSelector.Self)),
            Passive("de_chan_passive", Mod(ModifierStat.DamageTakenPct, -15, new PassiveCondition { SelfInFront = true }))),

        Hero("tia_noi", UnitRole.Striker, RecommendedRow.Back, new StarterUnlock(),
            Basic("tia_noi_basic", 1.0, vfx: SkillVfx.Beam),
            Active("tia_noi_skill", 3, 0, EnemySingle, SkillVfx.Beam,
                Dmg(2.3, bonusStatus: StatusId.Mark, bonusPct: 30)),
            Passive("tia_noi_passive", Trig(PassiveTrigger.OnKill, null, Energy(1)))),

        Hero("va_mach", UnitRole.Healer, RecommendedRow.Back, new StarterUnlock(),
            Basic("va_mach_basic", 0.9, vfx: SkillVfx.Pulse),
            Active("va_mach_skill", 2, 0, AllySingle, SkillVfx.Heal,
                Heal(atkScale: 2.0, pctMaxHp: 10),
                Cleanse()),
            Passive("va_mach_passive", Trig(PassiveTrigger.RoundEnd, null, Heal(pctMaxHp: 6, to: EffectSelector.LowestHpAlly)))),

        Hero("canh_vit", UnitRole.Striker, RecommendedRow.Front, new StageRewardUnlock("z1s1"),
            Basic("canh_vit_basic", 1.0, vfx: SkillVfx.Spin),
            Active("canh_vit_skill", 3, 0, EnemyColumn, SkillVfx.Spin, Dmg(1.5)),
            Passive("canh_vit_passive", Mod(ModifierStat.DamageDealtPct, 20, new PassiveCondition { OtherHpAbovePct = 80 }))),

        Hero("diem_neo", UnitRole.Support, RecommendedRow.Front, new ContractUnlock("hd_diem_neo"),
            Basic("diem_neo_basic", 0.9),
            Active("diem_neo_skill", 3, 2, SelfSelf, SkillVfx.Shield,
                Shield(pctMaxHp: 16, to: EffectSelector.AllAllies),
                Status(StatusId.Taunt, 2, to: EffectSelector.Self)),
            Passive("diem_neo_passive", Trig(PassiveTrigger.RoundStart, null, Shield(pctMaxHp: 6, to: EffectSelector.LowestHpAlly)))),

        Hero("do_song", UnitRole.Controller, RecommendedRow.Back, new StageRewardUnlock("z1s4"),
            Basic("do_song_basic", 0.9, vfx: SkillVfx.Pulse),
            Active("do_song_skill", 2, 0, EnemySinglePierce, SkillVfx.Pulse,
                Dmg(1.2),
                Status(StatusId.Mark, 2, value: 25)),
            Passive("do_song_passive", Trig(PassiveTrigger.WaveStart, null,
                Status(StatusId.Mark, 2, value: 25, to: EffectSelector.HighestAtkEnemy)))),

        Hero("mu_suong", UnitRole.Controller, RecommendedRow.Back, new ContractUnlock("hd_mu_suong"),
            Basic("mu_suong_basic", 0.9, vfx: SkillVfx.Mist),
            Active("mu_suong_skill", 3, 1, EnemyAll, SkillVfx.Mist,
                Dmg(0.6),
                Status(StatusId.Slow, 2, value: 30)),
            Passive("mu_suong_passive", Mod(ModifierStat.DamageDealtPct, 25, new PassiveCondition { OtherHasStatus = StatusId.Slow }))),

        Hero("khoan_tang", UnitRole.Striker, RecommendedRow.Back, new StageRewardUnlock("z2s4"),
            Basic("khoan_tang_basic", 1.0, vfx: SkillVfx.Drill),
            Active("khoan_tang_skill", 3, 0, EnemySinglePierce, SkillVfx.Drill,
                Dmg(2.0),
                Status(StatusId.DefDown, 2, value: 25)),
            Passive("khoan_tang_passive", Mod(ModifierStat.DamageDealtPct, 25, new PassiveCondition { OtherInBack = true }))),
    ];
}

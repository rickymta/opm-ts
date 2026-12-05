using TramCongHuong.Engine;
using static TramCongHuong.Content.D;

namespace TramCongHuong.Content;

/// <summary>17 loại địch/thiết bị, thứ tự đúng ContentIds.Enemies.</summary>
internal static class EnemyData
{
    static EnemyDef Enemy(string id, UnitRole role, string[]? tags = null, ScriptDef? script = null, bool boss = false,
        bool inert = false, string? pattern = null, string? counter = null, params SkillDef[] skills) => new()
    {
        Id = id,
        NameKey = $"enemy.{id}.name",
        DescKey = $"enemy.{id}.desc",
        Role = role,
        BaseStats = BalanceData.EnemyBase[id],
        Skills = skills,
        Tags = tags ?? [],
        Script = script,
        IsBoss = boss ? true : null,
        Inert = inert ? true : null,
        PatternKey = pattern,
        CounterKey = counter,
    };

    public static readonly IReadOnlyList<EnemyDef> All =
    [
        // ───────── Khu 1 — Bến Dây Neo ─────────
        Enemy("kep_neo", UnitRole.Minion, skills:
        [
            Basic("kep_neo_basic", 1.0),
            Active("kep_neo_skill", 2, 0, EnemySingle, SkillVfx.Strike, Dmg(1.5)),
        ]),
        Enemy("tru_chan", UnitRole.Tank, skills:
        [
            Basic("tru_chan_basic", 0.8),
            Active("tru_chan_skill", 3, 2, SelfSelf, SkillVfx.Shield,
                Shield(pctMaxHp: 25, to: EffectSelector.Self),
                Status(StatusId.Taunt, 2, to: EffectSelector.Self)),
            Passive("tru_chan_passive", Mod(ModifierStat.DamageTakenPct, -10, new PassiveCondition { SelfInFront = true })),
        ]),
        Enemy("bo_sac", UnitRole.Support, tags: ["charger"],
            script: Script(new ScriptStep("bo_sac_sac")), skills:
        [
            Scripted("bo_sac_sac", SelfSelf, SkillVfx.Heal, null,
                Heal(pctMaxHp: 6, to: EffectSelector.LowestHpAlly)),
        ]),
        Enemy("sung_dinh", UnitRole.Striker, skills:
        [
            Basic("sung_dinh_basic", 0.9, pierce: true, vfx: SkillVfx.Beam),
            Active("sung_dinh_skill", 3, 0, EnemySinglePierce, SkillVfx.Beam,
                Dmg(1.6),
                Status(StatusId.DefDown, 2)),
        ]),
        Enemy("cau_truc", UnitRole.Boss, boss: true, pattern: "enemy.cau_truc.pattern", counter: "enemy.cau_truc.counter",
            script: Script(new ScriptStep("cau_kep"), new ScriptStep("cau_kep"), new ScriptStep("cau_quat_xich")), skills:
        [
            Scripted("cau_kep", EnemySingle, SkillVfx.Slam, null, Dmg(1.3)),
            Scripted("cau_quat_xich", EnemyRow, SkillVfx.Sweep, null, Dmg(1.5)),
            Basic("cau_truc_basic", 1.0, vfx: SkillVfx.Slam),
            Passive("cau_truc_passive", Mod(ModifierStat.DamageTakenPct, -30, new PassiveCondition { AllyWithTagAlive = "charger" })),
        ]),

        // ───────── Khu 2 — Vườn Nổi ─────────
        Enemy("day_leo", UnitRole.Minion, skills:
        [
            Basic("day_leo_basic", 0.8, vfx: SkillVfx.Spore, extra: Status(StatusId.Corrode, 2, valueAtkScale: 0.25, chance: 0.5)),
            Active("day_leo_skill", 2, 0, EnemySingle, SkillVfx.Spore,
                Dmg(1.2),
                Status(StatusId.Corrode, 3, valueAtkScale: 0.35)),
        ]),
        Enemy("bau_bao_tu", UnitRole.Support, skills:
        [
            Basic("bau_bao_tu_basic", 0.6, vfx: SkillVfx.Spore),
            Active("bau_bao_tu_skill", 2, 1, SelfSelf, SkillVfx.Spore,
                Status(StatusId.Regen, 2, valueAtkScale: 0.5, to: EffectSelector.AllAllies)),
        ]),
        Enemy("ong_tho", UnitRole.Minion, skills:
        [
            Basic("ong_tho_basic", 0.8, extra: Status(StatusId.Mark, 1, chance: 0.4)),
            Active("ong_tho_skill", 2, 0, EnemySinglePierce, SkillVfx.Strike,
                Dmg(1.1),
                Status(StatusId.Mark, 2)),
        ]),
        Enemy("tuong_re", UnitRole.Tank, tags: ["wall"], skills:
        [
            Basic("tuong_re_basic", 0.5, vfx: SkillVfx.Slam),
            Passive("tuong_re_passive", Trig(PassiveTrigger.RoundStart, new PassiveCondition { SelfInFront = true },
                Status(StatusId.Taunt, 1, to: EffectSelector.Self))),
        ]),
        Enemy("mam_non", UnitRole.Minion, skills:
        [
            Basic("mam_non_basic", 0.7),
            Passive("mam_non_passive", Mod(ModifierStat.DamageDealtPct, 20, new PassiveCondition { OtherHasStatus = StatusId.Corrode })),
        ]),
        Enemy("tim_re", UnitRole.Boss, boss: true, pattern: "enemy.tim_re.pattern", counter: "enemy.tim_re.counter",
            script: Script(new ScriptStep("tim_gai"), new ScriptStep("tim_nay_mam", "tim_gai"), new ScriptStep("tim_hut_nhua")), skills:
        [
            Scripted("tim_gai", EnemySinglePierce, SkillVfx.Spore, null,
                Dmg(1.2),
                Status(StatusId.Corrode, 3, valueAtkScale: 0.3)),
            Scripted("tim_nay_mam", SelfSelf, SkillVfx.Spore, null, Summon("mam_non", 2)),
            Scripted("tim_hut_nhua", EnemyAll, SkillVfx.Wave, null,
                Dmg(0.6),
                Heal(pctMaxHp: 6, to: EffectSelector.Self)),
            Basic("tim_re_basic", 1.0, vfx: SkillVfx.Spore),
            Passive("tim_re_passive", Trig(PassiveTrigger.RoundEnd, new PassiveCondition { AllyWithTagAlive = "wall" },
                Heal(pctMaxHp: 4, to: EffectSelector.Self))),
        ]),

        // ───────── Khu 3 — Vành Đai Phát Điện ─────────
        Enemy("tu_phong", UnitRole.Striker, skills:
        [
            Basic("tu_phong_basic", 0.9, vfx: SkillVfx.Pulse),
            Active("tu_phong_skill", 3, 1, EnemyRow, SkillVfx.Sweep, Dmg(1.1)),
        ]),
        Enemy("may_ham", UnitRole.Controller, skills:
        [
            Basic("may_ham_basic", 0.8, vfx: SkillVfx.Wave, extra: Status(StatusId.Slow, 2, chance: 0.5)),
            Active("may_ham_skill", 2, 0, EnemySinglePierce, SkillVfx.Wave,
                Dmg(1.0),
                Status(StatusId.Slow, 2),
                Energy(-1, EnergySide.Opponent)),
        ]),
        Enemy("linh_vanh_dai", UnitRole.Striker, skills:
        [
            Basic("linh_vanh_dai_basic", 1.0),
            Active("linh_vanh_dai_skill", 3, 0, EnemySingle, SkillVfx.Slam,
                Dmg(1.7),
                Status(StatusId.AtkUp, 2, value: 20, to: EffectSelector.Self)),
            Passive("linh_vanh_dai_passive", Mod(ModifierStat.DamageDealtPct, 15, new PassiveCondition { OtherHpBelowPct = 50 })),
        ]),
        Enemy("coc_phat_xung", UnitRole.Minion, tags: ["emitter"],
            script: Script(new ScriptStep("coc_xung")), skills:
        [
            Scripted("coc_xung", EnemySinglePierce, SkillVfx.Pulse, null, Dmg(0.5)),
        ]),
        Enemy("bao_vanh_dai", UnitRole.Boss, boss: true, pattern: "enemy.bao_vanh_dai.pattern", counter: "enemy.bao_vanh_dai.counter",
            script: Script(
                new ScriptStep("bao_ho_quang"),
                new ScriptStep("bao_quet", "bao_ho_quang"),
                new ScriptStep("bao_ho_quang"),
                new ScriptStep("bao_quet", "bao_ho_quang"),
                new ScriptStep("bao_tai_lap", "bao_ho_quang")), skills:
        [
            Scripted("bao_ho_quang", EnemySinglePierce, SkillVfx.Beam, null,
                Dmg(1.3),
                Status(StatusId.Slow, 2)),
            Scripted("bao_quet", EnemyColumn, SkillVfx.Wave,
                new ChannelDef { LinkTag = "emitter", OnFizzle = [Status(StatusId.DefDown, 2, value: 40, to: EffectSelector.Self)] },
                Dmg(2.4)),
            Scripted("bao_tai_lap", SelfSelf, SkillVfx.Pulse, null, Summon("coc_phat_xung", 1)),
            Basic("bao_vanh_dai_basic", 1.0, vfx: SkillVfx.Beam),
            Passive("bao_vanh_dai_passive", Mod(ModifierStat.DamageTakenPct, -20, new PassiveCondition { AllyWithTagAlive = "emitter" })),
        ]),

        // ───────── Thiết bị phe ta (thử thách bảo vệ) ─────────
        Enemy("may_phat", UnitRole.Device, tags: ["device"], inert: true),
    ];
}

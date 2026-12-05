namespace TramCongHuong.Engine;

// Mọi enum ra JSON dưới dạng chuỗi camelCase (xem EngineJson). Tên thành viên PascalCase tương ứng 1-1
// với chuỗi trong src/contracts/battle.ts.

public enum Side { Ally, Enemy }
public enum PolicyId { Reserve, Fortify }
public enum UnitRole { Tank, Striker, Healer, Support, Controller, Minion, Boss, Device }
public enum StatusId { Mark, Slow, Taunt, Stun, Corrode, Regen, AtkUp, DefUp, DefDown }
public enum TargetSide { Enemy, Ally, Self }
public enum TargetShape { Single, Column, Row, All, Self }
public enum EffectSelector { Targets, Self, AllAllies, FrontAllies, LowestHpAlly, AllEnemies, HighestAtkEnemy, LowestHpEnemy }
public enum EnergySide { Own, Opponent }
public enum PassiveTrigger { RoundStart, RoundEnd, WaveStart, OnKill }
public enum ModifierStat { DamageDealtPct, DamageTakenPct, HealDonePct }
public enum SkillKind { Basic, Active, Passive, Scripted }
public enum SkillVfx { Strike, Beam, Spin, Drill, Wave, Mist, Heal, Shield, Sweep, Spore, Pulse, Slam }
public enum AiStyle { Balanced, Aggressive, Defensive, Control }
public enum SetupErrorCode
{
    NoAllyUnits, TooManyAllyUnits, NoEnemyWaves, EmptyWave, InvalidSlot, DuplicateSlot, DuplicateUnitId,
    UnknownSummonTemplate, MissingBasicSkill,
}
public enum BattleOutcome { Victory, Defeat, Draw }
public enum BattleEndReason { EnemiesDefeated, AlliesDefeated, DeviceDestroyed, Survived, TimeoutScore }
public enum BattlePhase { AwaitAction, Ended }
public enum LockReason
{
    BattleOver, NotYourTurn, UnknownSkill, PassiveSkill, ScriptedOnly, NotEnoughEnergy, OnCooldown, NoValidTarget, InvalidTarget,
}
public enum EnergyReason { Basic, SkillCost, Reserve, Effect }
public enum TurnSkipReason { Stun, Inert, NoAction }
public enum DamageCause { Skill, Corrode }
public enum HealCause { Skill, Regen, Passive }
public enum ShieldCause { Skill, Passive, Fortify }

public static class StatusSets
{
    public static readonly IReadOnlyList<StatusId> Negative = [StatusId.Mark, StatusId.Slow, StatusId.Stun, StatusId.Corrode, StatusId.DefDown];
    public static readonly IReadOnlyList<StatusId> Positive = [StatusId.Taunt, StatusId.Regen, StatusId.AtkUp, StatusId.DefUp];
    public static bool IsNegative(StatusId id) => id is StatusId.Mark or StatusId.Slow or StatusId.Stun or StatusId.Corrode or StatusId.DefDown;
}

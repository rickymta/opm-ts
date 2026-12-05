using System.Text.Json.Serialization;

namespace TramCongHuong.Engine;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(BattleStartEvent), "battleStart")]
[JsonDerivedType(typeof(WaveStartEvent), "waveStart")]
[JsonDerivedType(typeof(RoundStartEvent), "roundStart")]
[JsonDerivedType(typeof(RoundEndEvent), "roundEnd")]
[JsonDerivedType(typeof(TurnStartEvent), "turnStart")]
[JsonDerivedType(typeof(TurnSkippedEvent), "turnSkipped")]
[JsonDerivedType(typeof(EnergyEvent), "energy")]
[JsonDerivedType(typeof(PolicyTriggeredEvent), "policyTriggered")]
[JsonDerivedType(typeof(SkillUsedEvent), "skillUsed")]
[JsonDerivedType(typeof(SkillFizzledEvent), "skillFizzled")]
[JsonDerivedType(typeof(DamageEvent), "damage")]
[JsonDerivedType(typeof(HealEvent), "heal")]
[JsonDerivedType(typeof(ShieldEvent), "shield")]
[JsonDerivedType(typeof(StatusAppliedEvent), "statusApplied")]
[JsonDerivedType(typeof(StatusResistedEvent), "statusResisted")]
[JsonDerivedType(typeof(StatusExpiredEvent), "statusExpired")]
[JsonDerivedType(typeof(StatusCleansedEvent), "statusCleansed")]
[JsonDerivedType(typeof(KoEvent), "ko")]
[JsonDerivedType(typeof(SummonEvent), "summon")]
[JsonDerivedType(typeof(IntentEvent), "intent")]
[JsonDerivedType(typeof(BattleEndEvent), "battleEnd")]
public abstract record BattleEvent;

public sealed record BattleStartEvent(IReadOnlyList<UnitSnapshot> Allies, int TotalWaves) : BattleEvent;
public sealed record WaveStartEvent(int Wave, int TotalWaves, IReadOnlyList<UnitSnapshot> Units) : BattleEvent;
public sealed record RoundStartEvent(int Round, IReadOnlyList<string> Order) : BattleEvent;
public sealed record RoundEndEvent(int Round) : BattleEvent;
public sealed record TurnStartEvent(string Uid, int Round) : BattleEvent;
public sealed record TurnSkippedEvent(string Uid, TurnSkipReason Reason) : BattleEvent;
public sealed record EnergyEvent(Side Side, int Delta, int Value, int Wasted, EnergyReason Reason) : BattleEvent;
public sealed record PolicyTriggeredEvent(Side Side, PolicyId Policy) : BattleEvent;
public sealed record SkillUsedEvent(string Uid, string SkillId, SkillKind Kind, Side TargetSide, int? TargetSlot, TargetShape Shape,
    IReadOnlyList<int> Slots, SkillVfx? Vfx) : BattleEvent;
public sealed record SkillFizzledEvent(string Uid, string SkillId, string? LinkUid) : BattleEvent;
public sealed record DamageEvent(string? SourceUid, string TargetUid, int Amount, int ShieldAbsorbed, int HpLost, int HpAfter,
    int ShieldAfter, DamageCause Cause, bool Marked) : BattleEvent;
public sealed record HealEvent(string? SourceUid, string TargetUid, int Amount, int HpAfter, HealCause Cause) : BattleEvent;
public sealed record ShieldEvent(string? SourceUid, string TargetUid, int Amount, int ShieldAfter, ShieldCause Cause) : BattleEvent;
public sealed record StatusAppliedEvent(string? SourceUid, string TargetUid, StatusId Status, int Remaining, int Value) : BattleEvent;
public sealed record StatusResistedEvent(string TargetUid, StatusId Status) : BattleEvent;
public sealed record StatusExpiredEvent(string TargetUid, StatusId Status) : BattleEvent;
public sealed record StatusCleansedEvent(string TargetUid, IReadOnlyList<StatusId> Statuses) : BattleEvent;
public sealed record KoEvent(string Uid, string? ByUid) : BattleEvent;
public sealed record SummonEvent(string ByUid, UnitSnapshot Unit) : BattleEvent;
public sealed record IntentEvent(string Uid, Intent? Intent) : BattleEvent;
public sealed record BattleEndEvent(BattleResult Result) : BattleEvent;

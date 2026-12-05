namespace TramCongHuong.Engine;

public sealed record BattleAction
{
    public string ActorUid { get; init; } = "";
    public string SkillId { get; init; } = "";
    public int? TargetSlot { get; init; }
    public BattleAction() { }
    public BattleAction(string actorUid, string skillId, int? targetSlot) { ActorUid = actorUid; SkillId = skillId; TargetSlot = targetSlot; }
}

public sealed record TargetOption
{
    public int? Anchor { get; init; }
    public Side Side { get; init; }
    public IReadOnlyList<int> Slots { get; init; } = [];
    public IReadOnlyList<string> Uids { get; init; } = [];
}

public sealed record SkillOption
{
    public SkillDef Skill { get; init; } = new();
    public bool Usable { get; init; }
    public LockReason? LockReason { get; init; }
    public int CooldownRemaining { get; init; }
    public int EnergyShort { get; init; }
    public IReadOnlyList<TargetOption> Targets { get; init; } = [];
}

public sealed record PreviewEntry
{
    public string Uid { get; init; } = "";
    public Side Side { get; init; }
    public int Slot { get; init; }
    public int Damage { get; init; }
    public int ShieldAbsorbed { get; init; }
    public int HpLost { get; init; }
    public bool Lethal { get; init; }
    public int Heal { get; init; }
    public int Shield { get; init; }
    public IReadOnlyList<StatusId> Statuses { get; init; } = [];
    public IReadOnlyList<StatusId> PossibleStatuses { get; init; } = [];
}

public sealed record ActionPreview
{
    public bool Ok { get; init; }
    public LockReason? LockReason { get; init; }
    public IReadOnlyList<PreviewEntry> Entries { get; init; } = [];
    public int EnergyAfter { get; init; }
}

/// <summary>Kết quả áp hành động. Ok = false ⇒ Error có giá trị, State là CHÍNH trạng thái đầu vào, Events rỗng.</summary>
public sealed record ActionResult
{
    public bool Ok { get; init; }
    public LockReason? Error { get; init; }
    public BattleState State { get; init; } = null!;
    public IReadOnlyList<BattleEvent> Events { get; init; } = [];
}

public sealed record BattleStart(BattleState State, IReadOnlyList<BattleEvent> Events);

public sealed record AutoBattleResult(BattleState State, IReadOnlyList<BattleEvent> Events, IReadOnlyList<BattleAction> Actions);

public sealed record EffectiveStats(int Atk, int Def, int Spd);

public sealed record UpcomingTurn
{
    public string Uid { get; init; } = "";
    public int Round { get; init; }
    public bool Projected { get; init; }
}

public sealed record UnitSnapshot
{
    public string Uid { get; init; } = "";
    public string DefId { get; init; } = "";
    public string NameKey { get; init; } = "";
    public Side Side { get; init; }
    public int Slot { get; init; }
    public UnitRole Role { get; init; }
    public int Level { get; init; }
    public bool IsBoss { get; init; }
    public bool Inert { get; init; }
    public IReadOnlyList<string> Tags { get; init; } = [];
    public int MaxHp { get; init; }
    public int Hp { get; init; }
    public int Shield { get; init; }
}

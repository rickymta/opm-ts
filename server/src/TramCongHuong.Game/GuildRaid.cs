using TramCongHuong.Content;
using TramCongHuong.Engine;

namespace TramCongHuong.Game;

/// <summary>Một nhân vật trong ảnh chụp đội hình của lượt đánh boss (lưu `guild_raids.team`).</summary>
public sealed record RaidTeamUnit(string HeroId, int Level, int Slot);

/// <summary>Ảnh chụp đội hình: JSON `{"policy":"reserve","units":[{"heroId":"de_chan","level":5,"slot":1},…]}`.</summary>
public sealed record RaidTeam(PolicyId Policy, IReadOnlyList<RaidTeamUnit> Units);

/// <param name="DamageRaw">Máu RÒNG boss mất đi (≥ 0; boss tự hồi thì tính phần mất ròng).</param>
/// <param name="Truncated">Vòng lặp dừng do chạm `maxActions` mà trận chưa kết thúc (kết cục ghi hoà, `timeoutScore`).</param>
public sealed record RaidRun(long DamageRaw, BattleOutcome Outcome, BattleEndReason Reason, int Rounds, bool Truncated);

/// <summary>
/// Trận boss bang tự giải trên server (docs/DAC-TA-BANG-HOI.md 2.9). Hàm THUẦN: cùng hồ sơ/đội + boss + máu chung + seed ⇒ cùng kết quả.
/// Phe ta = đội chiến dịch đã lưu (dựng như trận thường); phe địch = một đợt gồm boss (máu trong trận = máu CÒN của máu chung, kẹp `BattleHpCap`) + hộ vệ.
/// </summary>
public static class GuildRaid
{
    public const int MaxActions = 5000;

    /// <summary>Seed của lượt: <c>Rng.HashSeed("guildraid:" + raidId:N)</c> — raidId do server sinh nên client không đoán/chọn được.</summary>
    public static uint SeedFor(Guid raidId) => Rng.HashSeed("guildraid:" + raidId.ToString("N"));

    /// <summary>Chụp đội chiến dịch đã lưu. Ném `FormationInvalid` (+ FormationCodes) khi đội không hợp lệ (rỗng, > 6 người, nhân vật chưa sở hữu…).</summary>
    public static RaidTeam SnapshotTeam(Profile profile)
    {
        var slots = profile.Formations.Campaign;
        var codes = Formation.Validate(profile, slots, Formation.MaxUnits(FormationKind.Campaign));
        if (codes.Count > 0) throw new GameException(GameErrorCode.FormationInvalid, string.Join(",", codes), codes);
        var units = new List<RaidTeamUnit>();
        for (var slot = 0; slot < slots.Length; slot++)
            if (slots[slot] is { } id) units.Add(new RaidTeamUnit(id, profile.Roster.TryGetValue(id, out var e) ? e.Level : 1, slot));
        return new RaidTeam(profile.Policies.Campaign, units);
    }

    /// <summary>Máu của boss TRONG TRẬN: máu chung còn lại, kẹp bởi `BattleHpCap` (xem <see cref="GuildBossDef.BattleHpCap"/>).</summary>
    public static int BattleHp(GuildBossDef boss, long poolHpLeft) => (int)Math.Clamp(Math.Min(poolHpLeft, boss.BattleHpCap), 1, int.MaxValue);

    /// <summary>Setup engine: phe ta từ ảnh chụp, phe địch một đợt boss (máu = <see cref="BattleHp"/>) + hộ vệ + triệu hồi theo content, `MaxRounds` giữ 15.</summary>
    public static BattleSetup BuildSetup(GuildBossDef boss, long bossHp, RaidTeam team, uint seed)
    {
        var bossTemplate = GameContent.BuildEnemyTemplate(boss.EnemyId, boss.Level);
        var hp = BattleHp(boss, bossHp);
        var wave = new List<UnitPlacement> { UnitPlacement.From(bossTemplate, boss.BossSlot) with { Stats = bossTemplate.Stats with { Hp = hp } } };
        wave.AddRange(boss.Escorts.Select(e => UnitPlacement.From(GameContent.BuildEnemyTemplate(e.EnemyId, e.Level), e.Slot)));
        var summons = new Dictionary<string, UnitTemplate>();
        foreach (var r in boss.Summons)
            if (r.EnemyId is { } id) summons[id] = GameContent.BuildEnemyTemplate(id, r.Level);
        return new BattleSetup
        {
            Seed = seed,
            Ally = BattleSetupBuilder.AllyTeam(team.Units.Select(u => (u.HeroId, u.Level, u.Slot)), team.Policy),
            Enemy = new EnemySetup { Waves = [wave], Policy = boss.EnemyPolicy, Ai = boss.EnemyAi },
            SummonTemplates = summons,
            Rules = GameContent.Balance.Rules with { MaxAllyUnits = GameContent.Balance.Campaign.MaxAllyUnits },
        };
    }

    /// <summary>Chạy trận bằng AI cho cả hai phe và trích sát thương lên boss.</summary>
    public static RaidRun Run(GuildBossDef boss, long bossHp, RaidTeam team, uint seed)
    {
        var result = BattleEngine.RunAutoBattle(BuildSetup(boss, bossHp, team, seed), MaxActions);
        return Extract(result.State, boss, BattleHp(boss, bossHp));
    }

    /// <summary>
    /// Sát thương thô = `máu đầu − máu cuối` của đơn vị boss (phe địch, `IsBoss`, không `Summoned`, `DefId == enemyId`), kẹp ≥ 0.
    /// Hộ vệ/triệu hồi không tính. Mọi kết cục (thắng/thua/hoà) đều được tính sát thương.
    /// </summary>
    public static RaidRun Extract(BattleState state, GuildBossDef boss, int startHp)
    {
        var unit = state.Units.FirstOrDefault(u => u.Side == Side.Enemy && u.IsBoss && !u.Summoned && u.DefId == boss.EnemyId)
            ?? throw new InvalidOperationException($"Không thấy đơn vị boss {boss.EnemyId} trong trận.");
        var damage = Math.Max(0L, (long)startHp - unit.Hp);
        if (state.Result is { } r) return new RaidRun(damage, r.Outcome, r.Reason, r.Rounds, false);
        return new RaidRun(damage, BattleOutcome.Draw, BattleEndReason.TimeoutScore, state.Round, true);
    }

    /// <summary>Phần sát thương được áp lên máu chung: `min(thô, máu còn hiện tại)`.</summary>
    public static long Applied(long damageRaw, long hpLeft) => Math.Min(Math.Max(0, damageRaw), Math.Max(0, hpLeft));
}

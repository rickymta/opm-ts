using TramCongHuong.Engine;

namespace TramCongHuong.Content;

/// <summary>
/// Kiểm tra dữ liệu nội dung. Mỗi lỗi là một chuỗi có tiền tố mã ổn định (xem const bên dưới), vd. "brokenRef: …".
/// </summary>
public static class ContentValidator
{
    public const string DuplicateId = "duplicateId", BrokenRef = "brokenRef", NoEnemies = "noEnemies", EmptyWave = "emptyWave",
        InvalidSlot = "invalidSlot", DuplicateSlot = "duplicateSlot", MissingI18n = "missingI18n", HeroSkills = "heroSkills",
        SkillCost = "skillCost", SkillShape = "skillShape", PassiveTarget = "passiveTarget", NoBasic = "noBasic",
        BrokenScript = "brokenScript", UndeclaredSummon = "undeclaredSummon", ChannelLink = "channelLink",
        InvalidLevel = "invalidLevel", ZoneStages = "zoneStages", UnlockMismatch = "unlockMismatch", BotTeam = "botTeam",
        Objective = "objective", BalanceErr = "balance", AllyUnits = "invalidAllyUnits", GuildErr = "guild";

    static readonly string[] FixedI18n =
    [
        "story.prologue.title", "story.prologue.body", "story.ending.title", "story.ending.body", "game.title", "game.tagline",
    ];

    public static IReadOnlyList<string> Validate(ContentBundle? bundle = null, IReadOnlySet<string>? i18nKeys = null)
    {
        bundle ??= GameContent.Bundle;
        var err = new List<string>();
        var maxLevel = bundle.Balance.MaxLevel;

        var heroes = FirstById(bundle.Heroes, h => h.Id);
        var enemies = FirstById(bundle.Enemies, e => e.Id);
        var zones = FirstById(bundle.Zones, z => z.Id);
        var stages = FirstById(bundle.Stages, s => s.Id);
        var contracts = FirstById(bundle.Contracts, c => c.Id);

        // ── ID trùng ──
        Dups(err, "hero", bundle.Heroes.Select(h => h.Id));
        Dups(err, "enemy", bundle.Enemies.Select(e => e.Id));
        Dups(err, "zone", bundle.Zones.Select(z => z.Id));
        Dups(err, "stage", bundle.Stages.Select(s => s.Id));
        Dups(err, "contract", bundle.Contracts.Select(c => c.Id));
        Dups(err, "challenge", bundle.Challenges.Select(c => c.Id));
        Dups(err, "bot", bundle.ArenaBots.Select(b => b.Id));
        Dups(err, "skill", bundle.Heroes.SelectMany(h => h.Skills).Concat(bundle.Enemies.SelectMany(e => e.Skills)).Select(s => s.Id));

        // ── Cân bằng ──
        var b = bundle.Balance;
        if (b.MaxLevel < 1) err.Add($"{BalanceErr}: maxLevel {b.MaxLevel} < 1");
        if (b.LevelUpCost.Count < b.MaxLevel) err.Add($"{BalanceErr}: levelUpCost có {b.LevelUpCost.Count} phần tử, cần ≥ {b.MaxLevel}");
        if (b.DailyResetUtcOffsetMinutes is < -720 or > 840) err.Add($"{BalanceErr}: dailyResetUtcOffsetMinutes {b.DailyResetUtcOffsetMinutes} ngoài -720..840");
        var sp = b.Supply;
        if (!ContentIds.Stages.Contains(sp.UnlockStageId)) err.Add($"{BalanceErr}: supply.unlockStageId '{sp.UnlockStageId}' không phải màn chiến dịch");
        if (sp.BaseRatePerHour < 1) err.Add($"{BalanceErr}: supply.baseRatePerHour {sp.BaseRatePerHour} < 1");
        if (sp.RatePerClearedStage < 0) err.Add($"{BalanceErr}: supply.ratePerClearedStage {sp.RatePerClearedStage} < 0");
        if (sp.CapHours is < 1 or > 48) err.Add($"{BalanceErr}: supply.capHours {sp.CapHours} ngoài 1..48");
        if (sp.DailyCrateRateHours < 0) err.Add($"{BalanceErr}: supply.dailyCrateRateHours {sp.DailyCrateRateHours} < 0");
        if (sp.DailyCrateTokens < 0) err.Add($"{BalanceErr}: supply.dailyCrateTokens {sp.DailyCrateTokens} < 0");

        ValidateGuild(err, bundle, enemies, stages, maxLevel);

        // ── Nhân vật ──
        foreach (var h in bundle.Heroes)
        {
            var k = h.Skills;
            if (k.Count < 3 || k[0].Kind != SkillKind.Basic || k[1].Kind != SkillKind.Active || k[2].Kind != SkillKind.Passive)
                err.Add($"{HeroSkills}: {h.Id} phải có [basic, active, passive] đúng thứ tự");
            CheckSkills(err, h.Id, h.Skills);
            switch (h.Unlock)
            {
                case StageRewardUnlock sr:
                    if (!stages.TryGetValue(sr.StageId, out var us)) err.Add($"{BrokenRef}: hero {h.Id} mở bằng màn lạ {sr.StageId}");
                    else if (!us.FirstClearReward.UnlockHeroes.Contains(h.Id)) err.Add($"{UnlockMismatch}: hero {h.Id} không nằm trong thưởng màn {sr.StageId}");
                    break;
                case ContractUnlock cu:
                    if (!contracts.TryGetValue(cu.ContractId, out var uc)) err.Add($"{BrokenRef}: hero {h.Id} mở bằng hợp đồng lạ {cu.ContractId}");
                    else if (uc.HeroId != h.Id) err.Add($"{UnlockMismatch}: hợp đồng {cu.ContractId} không mở hero {h.Id}");
                    break;
            }
        }
        foreach (var s in bundle.Stages)
            foreach (var hid in s.FirstClearReward.UnlockHeroes)
            {
                if (!heroes.TryGetValue(hid, out var uh)) err.Add($"{BrokenRef}: màn {s.Id} mở hero lạ {hid}");
                else if (uh.Unlock is not StageRewardUnlock sr || sr.StageId != s.Id) err.Add($"{UnlockMismatch}: màn {s.Id} mở {hid} nhưng hero.unlock không trỏ về màn này");
            }
        foreach (var c in bundle.Contracts)
        {
            if (!heroes.TryGetValue(c.HeroId, out var ch)) err.Add($"{BrokenRef}: hợp đồng {c.Id} → hero lạ {c.HeroId}");
            else if (ch.Unlock is not ContractUnlock cu || cu.ContractId != c.Id) err.Add($"{UnlockMismatch}: hợp đồng {c.Id} mở {c.HeroId} nhưng hero.unlock không trỏ về hợp đồng");
            if (c.RequiresStageId is not null && !stages.ContainsKey(c.RequiresStageId)) err.Add($"{BrokenRef}: hợp đồng {c.Id} → màn lạ {c.RequiresStageId}");
        }

        // ── Địch ──
        foreach (var e in bundle.Enemies)
        {
            CheckSkills(err, e.Id, e.Skills);
            var ids = e.Skills.Select(s => s.Id).ToHashSet();
            if (e.Inert != true && e.Script is null && !e.Skills.Any(s => s.Kind == SkillKind.Basic))
                err.Add($"{NoBasic}: địch {e.Id} không inert, không script mà thiếu đòn thường");
            if (e.Script is not null)
            {
                if (e.Script.Pattern.Count == 0) err.Add($"{BrokenScript}: {e.Id} có script rỗng");
                foreach (var step in e.Script.Pattern)
                {
                    if (!ids.Contains(step.SkillId)) err.Add($"{BrokenScript}: {e.Id} script trỏ skill lạ {step.SkillId}");
                    if (step.FallbackSkillId is not null && !ids.Contains(step.FallbackSkillId)) err.Add($"{BrokenScript}: {e.Id} fallback trỏ skill lạ {step.FallbackSkillId}");
                }
            }
        }

        // ── Khu & màn ──
        foreach (var z in bundle.Zones)
        {
            if (z.StageIds.Count != 4) err.Add($"{ZoneStages}: khu {z.Id} có {z.StageIds.Count} màn, cần đúng 4");
            if (!enemies.ContainsKey(z.BossId)) err.Add($"{BrokenRef}: khu {z.Id} → boss lạ {z.BossId}");
            foreach (var sid in z.StageIds)
            {
                if (!stages.TryGetValue(sid, out var st)) { err.Add($"{BrokenRef}: khu {z.Id} → màn lạ {sid}"); continue; }
                if (st.ZoneId != z.Id) err.Add($"{BrokenRef}: màn {sid} thuộc khu {st.ZoneId} nhưng nằm trong khu {z.Id}");
            }
            if (z.StageIds.Count == 4 && stages.TryGetValue(z.StageIds[3], out var boss))
            {
                if (!boss.IsBoss) err.Add($"{ZoneStages}: màn 4 của khu {z.Id} ({boss.Id}) phải là boss");
                if (!boss.Waves.SelectMany(w => w).Any(p => p.EnemyId == z.BossId)) err.Add($"{ZoneStages}: màn boss {boss.Id} không chứa boss {z.BossId}");
            }
            if (z.MechanicKeys.Count == 0) err.Add($"{ZoneStages}: khu {z.Id} chưa có cơ chế nào");
        }
        foreach (var s in bundle.Stages)
        {
            if (!zones.ContainsKey(s.ZoneId)) err.Add($"{BrokenRef}: màn {s.Id} → khu lạ {s.ZoneId}");
            CheckEncounter(err, $"màn {s.Id}", s.Waves, s.Summons, enemies, maxLevel);
        }

        // ── Thử thách ──
        foreach (var c in bundle.Challenges)
        {
            var who = $"thử thách {c.Id}";
            if (c.RequiresStageId is not null && !stages.ContainsKey(c.RequiresStageId)) err.Add($"{BrokenRef}: {who} → màn lạ {c.RequiresStageId}");
            CheckEncounter(err, who, c.Waves, c.Summons, enemies, maxLevel);
            if (c.MaxAllyUnits < 1 || c.MaxAllyUnits > 6) err.Add($"{AllyUnits}: {who} maxAllyUnits {c.MaxAllyUnits}");
            if (c.Kind == ChallengeKind.Survival && (c.Objective.SurviveRounds ?? 0) < 1) err.Add($"{Objective}: {who} survival thiếu surviveRounds");
            if (c.Kind == ChallengeKind.Protect)
            {
                if (string.IsNullOrEmpty(c.Objective.ProtectTag)) err.Add($"{Objective}: {who} protect thiếu protectTag");
                if (c.Device is null) err.Add($"{Objective}: {who} protect thiếu device");
            }
            if (c.Device is { } d)
            {
                if (d.Slot is < 0 or > 5) err.Add($"{InvalidSlot}: {who} thiết bị slot {d.Slot}");
                if (d.Level < 1 || d.Level > maxLevel) err.Add($"{InvalidLevel}: {who} thiết bị cấp {d.Level}");
                if (d.EnemyId is null || !enemies.TryGetValue(d.EnemyId, out var de)) err.Add($"{BrokenRef}: {who} thiết bị → địch lạ {d.EnemyId}");
                else if (c.Objective.ProtectTag is { Length: > 0 } tag && !de.Tags.Contains(tag)) err.Add($"{Objective}: {who} thiết bị {de.Id} không mang tag {tag}");
            }
        }

        // ── Bot ──
        foreach (var bot in bundle.ArenaBots)
        {
            var who = $"bot {bot.Id}";
            if (bot.Team.Count != 3 || bot.Team.Select(m => m.HeroId).Distinct().Count() != 3) err.Add($"{BotTeam}: {who} cần đúng 3 nhân vật không trùng");
            var seen = new HashSet<int>();
            foreach (var m in bot.Team)
            {
                if (!heroes.ContainsKey(m.HeroId)) err.Add($"{BrokenRef}: {who} → hero lạ {m.HeroId}");
                if (m.Slot is < 0 or > 5) err.Add($"{InvalidSlot}: {who} slot {m.Slot}");
                else if (!seen.Add(m.Slot)) err.Add($"{DuplicateSlot}: {who} slot {m.Slot}");
                if (m.Level < 1 || m.Level > maxLevel) err.Add($"{InvalidLevel}: {who} {m.HeroId} cấp {m.Level}");
            }
            foreach (var hid in bot.FirstWinReward.UnlockHeroes) if (!heroes.ContainsKey(hid)) err.Add($"{BrokenRef}: {who} thưởng mở hero lạ {hid}");
        }

        // ── i18n ──
        if (i18nKeys is not null)
            foreach (var key in CollectI18nKeys(bundle).OrderBy(k => k, StringComparer.Ordinal))
                if (!i18nKeys.Contains(key)) err.Add($"{MissingI18n}: {key}");

        return err;
    }

    // ───────────────────────────────────────────────────────────────────────────────

    /// <summary>Bang Hội (docs/DAC-TA-BANG-HOI.md 3.6): cấp, mức góp, nhiệm vụ, boss, cửa hàng, huy hiệu.</summary>
    static void ValidateGuild(List<string> err, ContentBundle bundle, Dictionary<string, EnemyDef> enemies,
        Dictionary<string, StageDef> stages, int maxLevel)
    {
        var g = bundle.Guild;
        void E(string msg) => err.Add($"{GuildErr}: {msg}");

        if (!stages.ContainsKey(g.UnlockStageId)) err.Add($"{BrokenRef}: guild.unlockStageId '{g.UnlockStageId}' không phải màn chiến dịch");
        if (g.CreateCostMaterials < 0) E($"createCostMaterials {g.CreateCostMaterials} < 0");
        if (g.NameMinLength < 1 || g.NameMaxLength < g.NameMinLength || g.NameMaxLength > 16) E($"độ dài tên {g.NameMinLength}..{g.NameMaxLength} không hợp lệ (tối đa 16 vừa cột)");
        if (g.MottoMaxLength is < 0 or > 60) E($"mottoMaxLength {g.MottoMaxLength} ngoài 0..60");
        if (g.NoticeMaxLength is < 0 or > 300) E($"noticeMaxLength {g.NoticeMaxLength} ngoài 0..300");
        if (g.NoticeMaxLines < 1) E($"noticeMaxLines {g.NoticeMaxLines} < 1");
        if (g.MaxOfficers < 0) E($"maxOfficers {g.MaxOfficers} < 0");
        if (g.LeaveCooldownHours < 0 || g.KickCooldownHours < 0) E("hạn chờ âm");
        if (g.DonationsPerDay != 1) E($"donationsPerDay {g.DonationsPerDay} (v1 chỉ hỗ trợ 1)");
        if (g.RaidsPerDay is < 1 or > 20) E($"raidsPerDay {g.RaidsPerDay} ngoài 1..20");
        if (g.ClaimableExpiryDays < 1) E($"claimableExpiryDays {g.ClaimableExpiryDays} < 1");
        if (g.MaxKillRewardsPerWeek is < 1 or > 50) E($"maxKillRewardsPerWeek {g.MaxKillRewardsPerWeek} ngoài 1..50");
        if (g.RaidReward.BaseContribution < 0 || g.RaidReward.DamagePerContribution < 1
            || g.RaidReward.MaxContribution < g.RaidReward.BaseContribution || g.RaidReward.GuildXp < 0) E("raidReward không hợp lệ");

        // Huy hiệu: đúng 12 id duy nhất.
        if (g.Emblems.Count != 12) E($"cần đúng 12 huy hiệu, có {g.Emblems.Count}");
        Dups(err, "guild emblem", g.Emblems);
        foreach (var e in g.Emblems)
            if (e.Length is < 1 or > 16 || !e.All(c => c is (>= 'a' and <= 'z') or '_')) E($"emblem '{e}' sai định dạng (a-z và _, ≤ 16)");

        // Cấp: 1..n liên tiếp, cấp 1 xp 0, xp + sức chứa tăng ngặt, sức chứa ≤ 30 (cột member_count).
        if (g.Levels.Count == 0) E("không có cấp nào");
        for (var i = 0; i < g.Levels.Count; i++)
        {
            var l = g.Levels[i];
            if (l.Level != i + 1) E($"cấp thứ {i + 1} mang số {l.Level} (phải liên tiếp từ 1)");
            if (i == 0 && l.XpRequired != 0) E($"cấp 1 phải có xpRequired 0, có {l.XpRequired}");
            if (l.Capacity is < 1 or > 30) E($"cấp {l.Level} sức chứa {l.Capacity} ngoài 1..30");
            if (i > 0 && l.XpRequired <= g.Levels[i - 1].XpRequired) E($"cấp {l.Level} xpRequired không tăng ngặt");
            if (i > 0 && l.Capacity <= g.Levels[i - 1].Capacity) E($"cấp {l.Level} sức chứa không tăng ngặt");
        }

        // Quyên góp: đủ 3 mức, giá tăng.
        foreach (var tier in Enum.GetValues<GuildDonationTier>())
            if (g.Donations.Count(d => d.Tier == tier) != 1) E($"mức góp {tier} phải có đúng một định nghĩa");
        for (var i = 0; i < g.Donations.Count; i++)
        {
            var d = g.Donations[i];
            if (d.Materials < 1 || d.GuildXp < 0 || d.Contribution < 0) E($"mức góp {d.Tier} có số không hợp lệ");
            if (i > 0 && d.Materials <= g.Donations[i - 1].Materials) E($"mức góp {d.Tier} giá không tăng");
        }

        // Nhiệm vụ.
        Dups(err, "guild quest", g.Quests.Select(q => q.Id));
        if (g.Quests.Count > 31) E($"{g.Quests.Count} nhiệm vụ > 31 (không vừa claimed_mask)");
        foreach (var q in g.Quests)
        {
            if (!Enum.IsDefined(q.Counter)) E($"nhiệm vụ {q.Id} có bộ đếm lạ");
            if (q.Target < 1 || q.Contribution < 0 || q.GuildXp < 0) E($"nhiệm vụ {q.Id} có số không hợp lệ");
        }

        // Boss.
        if (g.Bosses.Count == 0) E("không có boss nào");
        Dups(err, "guild boss", g.Bosses.Select(b => b.Id));
        for (var i = 0; i < g.Bosses.Count; i++)
        {
            var b = g.Bosses[i];
            var who = $"boss bang {b.Id}";
            if (b.Tier != i + 1) E($"{who} bậc {b.Tier} phải bằng vị trí + 1 = {i + 1}");
            if (b.BossSlot is < 0 or > 5) err.Add($"{InvalidSlot}: {who} slot boss {b.BossSlot}");
            var seen = new HashSet<int> { b.BossSlot };
            foreach (var p in b.Escorts)
            {
                if (p.Slot is < 0 or > 5) err.Add($"{InvalidSlot}: {who} hộ vệ slot {p.Slot}");
                else if (!seen.Add(p.Slot)) err.Add($"{DuplicateSlot}: {who} slot {p.Slot}");
                if (p.Level < 1 || p.Level > maxLevel) err.Add($"{InvalidLevel}: {who} {p.EnemyId} cấp {p.Level}");
                if (!enemies.ContainsKey(p.EnemyId)) err.Add($"{BrokenRef}: {who} hộ vệ → địch lạ {p.EnemyId}");
            }
            if (b.Level < 1 || b.Level > maxLevel) err.Add($"{InvalidLevel}: {who} cấp {b.Level}");
            if (!enemies.ContainsKey(b.EnemyId)) err.Add($"{BrokenRef}: {who} → địch lạ {b.EnemyId}");
            foreach (var sm in b.Summons)
            {
                if (sm.EnemyId is null || !enemies.ContainsKey(sm.EnemyId)) err.Add($"{BrokenRef}: {who} triệu hồi → địch lạ {sm.EnemyId}");
                if (sm.Level < 1 || sm.Level > maxLevel) err.Add($"{InvalidLevel}: {who} triệu hồi cấp {sm.Level}");
            }
            if (b.HpPerMember < 1) E($"{who} hpPerMember {b.HpPerMember} < 1");
            if (b.BattleHpCap < 1) E($"{who} battleHpCap {b.BattleHpCap} < 1");
            if (b.MinMemberFactor < 1 || b.MaxMemberFactor < b.MinMemberFactor || b.MaxMemberFactor > 30) E($"{who} hệ số thành viên {b.MinMemberFactor}..{b.MaxMemberFactor} không hợp lệ");
            if ((long)b.HpPerMember * b.MaxMemberFactor > 2_000_000_000L) E($"{who} hpPerMember × maxMemberFactor vượt 2.000.000.000 (int Stats.Hp)");
            if (b.KillReward.UnlockHeroes.Count != 0) E($"{who} thưởng hạ boss không được mở nhân vật");
            if (b.KillReward.Materials < 0 || b.KillReward.Tokens < 0 || b.KillContribution < 0) E($"{who} thưởng hạ boss âm");
        }

        // Cửa hàng.
        Dups(err, "guild shop offer", g.Shop.Select(o => o.Id));
        foreach (var o in g.Shop)
        {
            if (o.Id.Length > 16) E($"món {o.Id} dài hơn 16 ký tự (cột offer_id)");
            if (!g.Levels.Any(l => l.Level == o.RequiredLevel)) E($"món {o.Id} yêu cầu cấp {o.RequiredLevel} chưa định nghĩa");
            if (o.WeeklyLimit < 1) E($"món {o.Id} weeklyLimit {o.WeeklyLimit} < 1");
            if (o.CostContribution < 1) E($"món {o.Id} giá {o.CostContribution} < 1");
            if (o.Reward.UnlockHeroes.Count != 0) E($"món {o.Id} không được mở nhân vật");
            if (o.Reward.Materials < 0 || o.Reward.Tokens < 0) E($"món {o.Id} thưởng âm");
        }
    }

    static Dictionary<string, T> FirstById<T>(IEnumerable<T> items, Func<T, string> id)
    {
        var d = new Dictionary<string, T>();
        foreach (var i in items) d.TryAdd(id(i), i);
        return d;
    }

    static void Dups(List<string> err, string kind, IEnumerable<string> ids)
    {
        foreach (var g in ids.GroupBy(x => x).Where(g => g.Count() > 1)) err.Add($"{DuplicateId}: {kind} {g.Key}");
    }

    static void CheckSkills(List<string> err, string unitId, IReadOnlyList<SkillDef> skills)
    {
        foreach (var s in skills)
        {
            var who = $"{unitId}/{s.Id}";
            switch (s.Kind)
            {
                case SkillKind.Basic:
                    if (s.Cost != 0 || s.EnergyGain != 1 || s.Cooldown != 0) err.Add($"{SkillCost}: basic {who} cần cost 0, energyGain 1, cooldown 0");
                    break;
                case SkillKind.Active:
                    if (s.Cost is < 2 or > 4) err.Add($"{SkillCost}: active {who} cost {s.Cost} ngoài 2..4");
                    if (s.EnergyGain != 0) err.Add($"{SkillCost}: active {who} energyGain phải 0");
                    break;
                case SkillKind.Scripted:
                    if (s.Cost != 0 || s.EnergyGain != 0) err.Add($"{SkillCost}: scripted {who} cần cost 0, energyGain 0");
                    break;
                case SkillKind.Passive:
                    if (s.Targeting is not null || s.Effects.Count != 0) err.Add($"{SkillShape}: passive {who} phải targeting null, effects rỗng");
                    break;
            }
            if (s.Kind != SkillKind.Passive && s.Targeting is null) err.Add($"{SkillShape}: {who} thiếu targeting");
            foreach (var p in s.Passives ?? [])
                if (p is TriggerPassive tp)
                    foreach (var fx in tp.Effects)
                        if (fx is not EnergyEffect && EffectTo(fx) is null or EffectSelector.Targets)
                            err.Add($"{PassiveTarget}: {who} effect trong trigger không được dùng targets/null");
        }
    }

    static EffectSelector? EffectTo(EffectDef fx) => fx switch
    {
        DamageEffect d => d.To, HealEffect h => h.To, ShieldEffect s => s.To, StatusEffect st => st.To, CleanseEffect c => c.To, _ => null,
    };

    static IEnumerable<EffectDef> AllEffects(SkillDef s)
    {
        foreach (var e in s.Effects) yield return e;
        foreach (var p in s.Passives ?? []) if (p is TriggerPassive t) foreach (var e in t.Effects) yield return e;
        if (s.Channel is not null) foreach (var e in s.Channel.OnFizzle) yield return e;
    }

    static void CheckEncounter(List<string> err, string who, IReadOnlyList<IReadOnlyList<EnemyPlacement>> waves,
        IReadOnlyList<SummonRef> summons, Dictionary<string, EnemyDef> enemies, int maxLevel)
    {
        if (waves.Count == 0) { err.Add($"{NoEnemies}: {who} không có đợt địch nào"); return; }
        var present = new List<EnemyDef>();
        for (var i = 0; i < waves.Count; i++)
        {
            var w = waves[i];
            if (w.Count == 0) { err.Add($"{EmptyWave}: {who} đợt {i + 1} rỗng"); continue; }
            var seen = new HashSet<int>();
            foreach (var p in w)
            {
                if (p.Slot is < 0 or > 5) err.Add($"{InvalidSlot}: {who} đợt {i + 1} slot {p.Slot}");
                else if (!seen.Add(p.Slot)) err.Add($"{DuplicateSlot}: {who} đợt {i + 1} slot {p.Slot}");
                if (p.Level < 1 || p.Level > maxLevel) err.Add($"{InvalidLevel}: {who} {p.EnemyId} cấp {p.Level}");
                if (enemies.TryGetValue(p.EnemyId, out var e)) present.Add(e);
                else err.Add($"{BrokenRef}: {who} → địch lạ {p.EnemyId}");
            }
        }
        var summonIds = new HashSet<string>();
        var summonDefs = new List<EnemyDef>();
        foreach (var sm in summons)
        {
            if (sm.EnemyId is null) continue;
            if (sm.Level < 1 || sm.Level > maxLevel) err.Add($"{InvalidLevel}: {who} triệu hồi {sm.EnemyId} cấp {sm.Level}");
            if (enemies.TryGetValue(sm.EnemyId, out var e)) { summonIds.Add(sm.EnemyId); summonDefs.Add(e); }
            else err.Add($"{BrokenRef}: {who} summons → địch lạ {sm.EnemyId}");
        }
        foreach (var e in present.Distinct())
            foreach (var s in e.Skills)
            {
                foreach (var fx in AllEffects(s))
                    if (fx is SummonEffect sf && !summonIds.Contains(sf.TemplateId))
                        err.Add($"{UndeclaredSummon}: {who} — {e.Id}/{s.Id} triệu hồi {sf.TemplateId} chưa khai báo trong summons");
                if (s.Channel is { } ch)
                {
                    var tagged = present.Concat(summonDefs).Any(x => x.Tags.Contains(ch.LinkTag));
                    if (!tagged) err.Add($"{ChannelLink}: {who} — {e.Id}/{s.Id} cần đơn vị mang tag {ch.LinkTag}");
                }
            }
    }

    // ───────────────────────────────────────────────────────────────────────────────

    /// <summary>Mọi khoá i18n mà dữ liệu tham chiếu (cộng các khoá cố định story.* / game.*).</summary>
    public static IReadOnlySet<string> CollectI18nKeys(ContentBundle bundle)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        void Add(string? k) { if (!string.IsNullOrEmpty(k)) keys.Add(k); }
        void AddSkills(IEnumerable<SkillDef> ss) { foreach (var s in ss) { Add(s.NameKey); Add(s.DescKey); } }
        void AddHints(BattleHints h) { Add(h.MechanicKey); Add(h.DefeatKey); }

        foreach (var h in bundle.Heroes) { Add(h.NameKey); Add(h.TitleKey); Add(h.LoreKey); AddSkills(h.Skills); }
        foreach (var e in bundle.Enemies) { Add(e.NameKey); Add(e.DescKey); Add(e.PatternKey); Add(e.CounterKey); AddSkills(e.Skills); }
        foreach (var z in bundle.Zones)
        {
            Add(z.NameKey); Add(z.StoryIntroKey); Add(z.StoryOutroKey);
            foreach (var m in z.MechanicKeys) { Add($"mechanic.{m}.name"); Add($"mechanic.{m}.desc"); }
        }
        foreach (var s in bundle.Stages) { Add(s.NameKey); Add(s.BriefingKey); Add(s.ArchetypeKey); AddHints(s.Hints); }
        foreach (var c in bundle.Contracts) { Add(c.NameKey); Add(c.DescKey); }
        foreach (var c in bundle.Challenges) { Add(c.NameKey); Add(c.DescKey); Add(c.RuleKey); AddHints(c.Hints); }
        foreach (var b in bundle.ArenaBots) { Add(b.NameKey); Add(b.StyleKey); AddHints(b.Hints); }
        foreach (var q in bundle.Guild.Quests) { Add(q.NameKey); Add(q.DescKey); }
        foreach (var b in bundle.Guild.Bosses) { Add(b.NameKey); Add(b.DescKey); }
        foreach (var o in bundle.Guild.Shop) Add(o.NameKey);
        foreach (var e in bundle.Guild.Emblems) Add($"guildEmblem.{e}.name");
        foreach (var k in FixedI18n) Add(k);
        return keys;
    }
}

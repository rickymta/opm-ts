using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests.Guild;

/// <summary>Trận boss bang (docs/DAC-TA-BANG-HOI.md 2.9): tất định, sát thương = máu ròng boss mất, hộ vệ không tính, đội không hợp lệ.</summary>
public class GuildRaidTests
{
    private static Profile Team()
    {
        var p = T.WithHeroes(T.Fresh(), "canh_vit");
        p.Formations.Campaign = [null, "de_chan", "canh_vit", "tia_noi", null, "va_mach"];
        return p;
    }

    private static GuildBossDef Boss(int tier) => GameContent.Guild.Bosses[tier - 1];

    [Fact]
    public void Cung_doi_boss_may_chung_seed_thi_cung_ket_qua()
    {
        var team = GuildRaid.SnapshotTeam(Team());
        var seed = GuildRaid.SeedFor(Guid.Parse("0193a8c2-0000-7000-8000-000000000001"));
        var a = GuildRaid.Run(Boss(1), 200_000, team, seed);
        var b = GuildRaid.Run(Boss(1), 200_000, team, seed);
        Assert.Equal(a, b);
        Assert.True(a.DamageRaw > 0);
    }

    [Fact]
    public void Seed_la_bam_cua_guildraid_va_raidId_dang_N()
    {
        var id = Guid.Parse("0193a8c2-1111-7222-8333-444455556666");
        Assert.Equal(Rng.HashSeed("guildraid:0193a8c211117222833344445555666" + "6"), GuildRaid.SeedFor(id));
        Assert.NotEqual(GuildRaid.SeedFor(id), GuildRaid.SeedFor(Guid.Parse("0193a8c2-1111-7222-8333-444455556667")));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void Sat_thuong_bang_mau_dau_tru_mau_cuoi_cua_don_vi_boss_va_ho_ve_khong_tinh(int tier)
    {
        var boss = Boss(tier);
        var team = GuildRaid.SnapshotTeam(T.WithHeroes(T.ClearedUpTo(T.Fresh(), "z3s4"), "canh_vit", "diem_neo", "khoan_tang", "do_song"));
        const long pool = 1_000_000;
        var setup = GuildRaid.BuildSetup(boss, pool, team, 12345);
        var state = BattleEngine.RunAutoBattle(setup).State;
        var unit = state.Units.Single(u => u.Side == Side.Enemy && u.IsBoss && !u.Summoned && u.DefId == boss.EnemyId);
        var run = GuildRaid.Run(boss, pool, team, 12345);

        Assert.Equal(GuildRaid.BattleHp(boss, pool) - unit.Hp, run.DamageRaw);
        Assert.InRange(run.DamageRaw, 0, boss.BattleHpCap);
        // Hộ vệ/triệu hồi cũng bị đánh nhưng KHÔNG trừ vào máu chung.
        var othersLost = state.Units.Where(u => u.Side == Side.Enemy && u != unit).Sum(u => u.MaxHp - Math.Max(0, u.Hp));
        Assert.True(othersLost > 0, "đội phải làm mất máu hộ vệ để kiểm hộ vệ không bị tính");
        Assert.NotEqual(run.DamageRaw, run.DamageRaw + othersLost);
    }

    [Fact]
    public void Boss_mau_nho_thi_sat_thuong_khong_vuot_mau_chung_va_tran_ket_thuc_som()
    {
        var team = GuildRaid.SnapshotTeam(Team());
        foreach (var tier in new[] { 1, 2, 3 })
        {
            var run = GuildRaid.Run(Boss(tier), 500, team, 7);
            Assert.InRange(run.DamageRaw, 0, 500);
        }
        var weak = GuildRaid.Run(Boss(1), 1, team, 7);
        Assert.Equal(1, weak.DamageRaw);   // boss 1 máu: đòn đầu hạ ngay
        Assert.Equal(BattleOutcome.Victory, weak.Outcome);
    }

    [Fact]
    public void Mau_trong_tran_la_mau_chung_khi_nho_hon_tran_va_bi_kep_khi_lon_hon()
    {
        var boss = Boss(1);
        Assert.Equal(500, GuildRaid.BattleHp(boss, 500));
        Assert.Equal(boss.BattleHpCap, GuildRaid.BattleHp(boss, boss.BattleHpCap));
        Assert.Equal(boss.BattleHpCap, GuildRaid.BattleHp(boss, 1_800_000));
        Assert.Equal(1, GuildRaid.BattleHp(boss, 0));   // không bao giờ dựng boss 0 máu
        var setup = GuildRaid.BuildSetup(boss, 1_800_000, GuildRaid.SnapshotTeam(Team()), 1);
        Assert.Equal(boss.BattleHpCap, setup.Enemy.Waves[0].Single(u => u.DefId == boss.EnemyId).Stats.Hp);
    }

    [Fact]
    public void Ky_nang_hoi_theo_phan_tram_khong_lam_sat_thuong_bang_0_khi_may_chung_lon_hoi_quy()
    {
        // Tim Rễ hồi 4–6 %/vòng máu tối đa: nếu máu trận = cả máu chung thì sát thương ròng = 0 (đã đo). Kẹp BattleHpCap giữ nó dương.
        var profile = new JourneySimulatorHelper().ProfileAfter("z2s4");
        var run = GuildRaid.Run(Boss(2), GuildRules.BossHpMax(Boss(2), 30), GuildRaid.SnapshotTeam(profile), 99);
        Assert.True(run.DamageRaw > 500, $"sát thương tier 2 = {run.DamageRaw}");
    }

    [Fact]
    public void Tai_dung_tu_anh_chup_da_luu_cho_cung_ket_qua_nhu_tu_ho_so()
    {
        var profile = Team();
        profile.Roster["de_chan"].Level = 5;
        var fromProfile = GuildRaid.SnapshotTeam(profile);
        var json = EngineJson.Serialize(fromProfile);
        var stored = EngineJson.Deserialize<RaidTeam>(json)!;
        var seed = GuildRaid.SeedFor(Guid.CreateVersion7());
        Assert.Equal(GuildRaid.Run(Boss(1), 200_000, fromProfile, seed), GuildRaid.Run(Boss(1), 200_000, stored, seed));
        // Hình dạng JSON của `guild_raids.team`.
        using var doc = System.Text.Json.JsonDocument.Parse(json);
        Assert.Equal("reserve", doc.RootElement.GetProperty("policy").GetString());
        var unit = doc.RootElement.GetProperty("units").EnumerateArray().First(u => u.GetProperty("heroId").GetString() == "de_chan");
        Assert.Equal(5, unit.GetProperty("level").GetInt32());
        Assert.Equal(1, unit.GetProperty("slot").GetInt32());
    }

    [Fact]
    public void Doi_hinh_khong_hop_le_nem_FormationInvalid_kem_ma()
    {
        var empty = T.Fresh();
        empty.Formations.Campaign = new string?[6];
        var ex = Assert.Throws<GameException>(() => GuildRaid.SnapshotTeam(empty));
        Assert.Equal(GameErrorCode.FormationInvalid, ex.Code);
        Assert.Contains(FormationErrorCode.EmptyTeam, ex.FormationCodes!);

        var unowned = T.Fresh();
        unowned.Formations.Campaign = [null, "de_chan", "khoan_tang", null, null, null];   // khoan_tang chưa có
        Assert.Contains(FormationErrorCode.NotOwned, Assert.Throws<GameException>(() => GuildRaid.SnapshotTeam(unowned)).FormationCodes!);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void Ca_ba_bac_boss_dung_duoc_setup_hop_le_theo_engine(int tier)
    {
        var setup = GuildRaid.BuildSetup(Boss(tier), 100_000, GuildRaid.SnapshotTeam(Team()), 1);
        Assert.Empty(BattleEngine.ValidateSetup(setup));
        Assert.Equal(15, GameContent.Rules.MaxRounds);
        Assert.Equal(GameContent.Balance.Campaign.MaxAllyUnits, setup.Rules!.MaxAllyUnits);
        Assert.Equal(Boss(tier).Escorts.Count + 1, setup.Enemy.Waves[0].Count);
    }

    [Fact]
    public void Ap_sat_thuong_len_may_chung_kep_theo_may_con()
    {
        Assert.Equal(300, GuildRaid.Applied(5_000, 300));
        Assert.Equal(5_000, GuildRaid.Applied(5_000, 9_000));
        Assert.Equal(0, GuildRaid.Applied(-1, 300));
        Assert.Equal(0, GuildRaid.Applied(5_000, 0));
    }

    [Fact]
    public void Het_gioi_han_hanh_dong_ghi_hoa_timeoutScore_van_tinh_sat_thuong()
    {
        var boss = Boss(1);
        var state = BattleEngine.CreateBattle(GuildRaid.BuildSetup(boss, 100_000, GuildRaid.SnapshotTeam(Team()), 1)).State;   // chưa chạy: chưa Ended
        state.Result = null;
        var run = GuildRaid.Extract(state, boss, 8_000);
        Assert.True(run.Truncated);
        Assert.Equal((BattleOutcome.Draw, BattleEndReason.TimeoutScore), (run.Outcome, run.Reason));
        Assert.Equal(0, run.DamageRaw);
    }

    /// <summary>Hồ sơ của hành trình mô phỏng sau một màn.</summary>
    private sealed class JourneySimulatorHelper
    {
        public Profile ProfileAfter(string stage)
        {
            var sim = new Balance.JourneySimulator();
            Assert.True(sim.RunCampaign(stage));
            return sim.Profile;
        }
    }
}

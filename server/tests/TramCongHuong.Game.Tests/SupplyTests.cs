using System.Text.Json.Nodes;
using TramCongHuong.Content;
using TramCongHuong.Engine;
using TramCongHuong.Game;

namespace TramCongHuong.Game.Tests;

/// <summary>Trạm Tiếp Tế: luật miền (docs/DAC-TA-TRAM-TIEP-TE.md mục 2–3). Giờ truyền thẳng, không chờ.</summary>
public class SupplyTests
{
    static DateTime U(string iso) => GameCalendar.TryParseUtc(iso, out var t) ? t : throw new FormatException(iso);

    /// <summary>Hồ sơ đã qua `stage` (c = số màn tới và gồm màn đó), mốc tích luỹ cho trước.</summary>
    static Profile At(string stage, string? anchor = null, Action<Profile>? edit = null)
    {
        var p = T.ClearedUpTo(T.Fresh(), stage);
        p.Supply.AccrualStartAt = anchor;
        edit?.Invoke(p);
        return p;
    }

    static Profile C3(string? anchor = null) => At("z1s3", anchor);

    static GameException Thrown(Action a) => Assert.Throws<GameException>(a);

    // ── Khoá ────────────────────────────────────────────────────────────────────
    [Fact]
    public void Chua_qua_z1s3_thi_khoa_va_Derive_tra_bang_chua_mo()
    {
        var p = T.ClearedUpTo(T.Fresh(), "z1s2");
        Assert.False(Supply.IsUnlocked(p));
        var e1 = Thrown(() => Supply.Collect(p, T.Now));
        var e2 = Thrown(() => Supply.ClaimDaily(p, T.Now));
        Assert.All(new[] { e1, e2 }, e => { Assert.Equal(GameErrorCode.Locked, e.Code); Assert.Equal("supply", e.Detail); });
        Assert.Equal(0, Supply.StoredAt(p, T.Now));

        var d = Supply.Derive(p, T.Now);
        Assert.Equal(new SupplyDerived
        {
            Unlocked = false, RequiredStageId = "z1s3", RatePerHour = 0, CapAmount = 0, CapHours = 8, StoredAmount = 0,
            AccrualStartAt = null, FullAt = null, IsFull = false, DailyAvailable = false, NextDailyAt = null,
            DailyCrate = new SupplyDailyCrate(0, 0),
        }, d);
    }

    [Fact]
    public void Khong_phu_thuoc_phe_hay_tutorial()
    {
        var p = At("z1s3", edit: x => { x.Tutorial = TutorialStep.Battle; x.Faction = null; });
        Assert.True(Supply.IsUnlocked(p));
    }

    // ── Bảng 2.1 ────────────────────────────────────────────────────────────────
    [Theory]
    [InlineData("z1s3", 3, 15, 120, 45)]
    [InlineData("z1s4", 4, 18, 144, 54)]
    [InlineData("z2s4", 8, 30, 240, 90)]
    [InlineData("z3s4", 12, 42, 336, 126)]
    public void Toc_do_suc_chua_ruong_theo_tien_do(string stage, int c, int rate, int cap, int crate)
    {
        var p = At(stage);
        Assert.Equal(c, Progression.CampaignProgress(p).Cleared);
        Assert.Equal(rate, Supply.RatePerHour(p));
        Assert.Equal(cap, Supply.Cap(p));
        var d = Supply.Derive(p, T.Now);
        Assert.Equal(new SupplyDailyCrate(crate, 1), d.DailyCrate);
        Assert.Equal(cap, d.CapAmount);
        Assert.Equal(rate, d.RatePerHour);
        Assert.Equal(8, d.CapHours);
    }

    // ── Anchor null: kho đầy sẵn ────────────────────────────────────────────────
    [Fact]
    public void Anchor_null_thi_day_san_va_Collect_tra_dung_suc_chua()
    {
        var p = C3();
        Assert.Equal(120, Supply.StoredAt(p, T.Now));
        var d = Supply.Derive(p, T.Now);
        Assert.True(d.IsFull);
        Assert.Null(d.AccrualStartAt);
        Assert.Null(d.FullAt);
        Assert.True(d.DailyAvailable);
        Assert.Equal("2026-12-01T22:00:00.000Z", d.NextDailyAt);

        var r = Supply.Collect(p, T.Now);
        Assert.Equal(p.Resources.Materials + 120, r.Profile.Resources.Materials);
        Assert.Equal("2026-12-01T10:00:00.000Z", r.Profile.Supply.AccrualStartAt);
        Assert.Equal(1, r.Profile.Supply.CollectCount);
        Assert.Equal(["supply:collect:1"], r.Profile.Supply.RecentTx);
        Assert.Equal(new GrantedReward("supply:collect:1", GrantKind.SupplyCollect, new Reward(120, 0)), r.Granted);
        Assert.Equal(0, Supply.StoredAt(r.Profile, T.Now));
    }

    // ── Năm ví dụ 2.4 ───────────────────────────────────────────────────────────
    [Fact]
    public void Vi_du_nhan_mot_phan_giu_phan_le()
    {
        var p = C3("2026-12-01T08:00:00.000Z");
        var now = U("2026-12-01T10:30:00.000Z");
        Assert.Equal(37, Supply.StoredAt(p, now));
        var r = Supply.Collect(p, now);
        Assert.Equal("2026-12-01T10:28:00.000Z", r.Profile.Supply.AccrualStartAt);
        Assert.Equal(37, r.Granted.Reward.Materials);
        Assert.Equal(0, Supply.StoredAt(r.Profile, now));
        Assert.Equal("2026-12-01T18:28:00.000Z", Supply.Derive(r.Profile, now).FullAt);
        // Đơn vị kế tiếp đúng 240 000 ms sau mốc (15/giờ): −1 ms → 0, +0 → 1.
        var next = U("2026-12-01T10:28:00.000Z").AddMilliseconds(240_000);
        Assert.Equal(0, Supply.StoredAt(r.Profile, next.AddMilliseconds(-1)));
        Assert.Equal(1, Supply.StoredAt(r.Profile, next));
        Assert.Equal(U("2026-12-01T10:32:00.000Z"), next);
    }

    [Fact]
    public void Vi_du_nhan_khi_day_mat_phan_vuot()
    {
        var p = C3("2026-12-01T00:00:00.000Z");
        var now = U("2026-12-01T09:00:00.000Z");
        Assert.Equal(120, Supply.StoredAt(p, now));
        var r = Supply.Collect(p, now);
        Assert.Equal(120, r.Granted.Reward.Materials);
        Assert.Equal("2026-12-01T09:00:00.000Z", r.Profile.Supply.AccrualStartAt);
    }

    [Fact]
    public void Vi_du_bam_lai_ngay_la_SupplyEmpty()
    {
        var p = C3("2026-12-01T10:28:00.000Z");
        var e = Thrown(() => Supply.Collect(p, U("2026-12-01T10:28:30.000Z")));
        Assert.Equal(GameErrorCode.SupplyEmpty, e.Code);
        Assert.Null(e.Detail);
    }

    [Fact]
    public void Vi_du_qua_man_moi_ap_dung_hoi_to()
    {
        // c = 5 (qua tới z2s1): 21/giờ, mốc 08:00, giờ nhận 10:00 → 42 (không phải 18 + 21 = 39).
        var p = At("z2s1", "2026-12-01T08:00:00.000Z");
        Assert.Equal(5, Progression.CampaignProgress(p).Cleared);
        Assert.Equal(21, Supply.RatePerHour(p));
        var now = U("2026-12-01T10:00:00.000Z");
        Assert.Equal(42, Supply.StoredAt(p, now));
        var r = Supply.Collect(p, now);
        Assert.Equal(42, r.Granted.Reward.Materials);
        Assert.Equal("2026-12-01T10:00:00.000Z", r.Profile.Supply.AccrualStartAt);
    }

    [Fact]
    public void Kep_suc_chua_sau_100_gio()
    {
        var anchor = U("2026-12-01T08:00:00.000Z");
        var p = C3(GameCalendar.FormatUtc(anchor));
        Assert.Equal(120, Supply.StoredAt(p, anchor.AddHours(100)));
        Assert.True(Supply.Derive(p, anchor.AddHours(100)).IsFull);
    }

    [Fact]
    public void FullAt_khop_thoi_diem_StoredAt_cham_suc_chua()
    {
        var p = C3("2026-12-01T08:00:00.000Z");
        var d = Supply.Derive(p, U("2026-12-01T09:00:00.000Z"));
        Assert.False(d.IsFull);
        Assert.Equal(15, d.StoredAmount);
        Assert.True(GameCalendar.TryParseUtc(d.FullAt, out var full));
        Assert.Equal(U("2026-12-01T16:00:00.000Z"), full);
        Assert.True(Supply.StoredAt(p, full.AddMilliseconds(-1)) < 120);
        Assert.Equal(120, Supply.StoredAt(p, full));
    }

    [Fact]
    public void Dong_ho_lui_kho_dung_yen_khong_nem_va_ruong_van_khoa()
    {
        var p = C3("2026-12-01T12:00:00.000Z");
        var back = U("2026-12-01T11:00:00.000Z");
        Assert.Equal(0, Supply.StoredAt(p, back));
        Assert.Equal(GameErrorCode.SupplyEmpty, Thrown(() => Supply.Collect(p, back)).Code);
        var d = Supply.Derive(p, back);
        Assert.Equal(0, d.StoredAmount);

        var q = At("z1s3", edit: x => x.Supply.LastDailyDay = "2026-12-05");
        Assert.Equal(GameErrorCode.SupplyDailyClaimed, Thrown(() => Supply.ClaimDaily(q, T.Now)).Code);
        Assert.False(Supply.Derive(q, T.Now).DailyAvailable);
    }

    // ── Rương ───────────────────────────────────────────────────────────────────
    [Fact]
    public void Ruong_mo_cong_dung_roi_khoa_cung_ngay_qua_22h_mo_lai()
    {
        var p = At("z1s3", edit: x => x.Resources.Tokens = 5);
        var t1 = U("2026-12-01T21:59:59.000Z");
        var r1 = Supply.ClaimDaily(p, t1);
        Assert.Equal(p.Resources.Materials + 45, r1.Profile.Resources.Materials);
        Assert.Equal(6, r1.Profile.Resources.Tokens);
        Assert.Equal("2026-12-01", r1.Profile.Supply.LastDailyDay);
        Assert.Equal(["supply:daily:2026-12-01"], r1.Profile.Supply.RecentTx);
        Assert.Equal(new GrantedReward("supply:daily:2026-12-01", GrantKind.SupplyDaily, new Reward(45, 1)), r1.Granted);
        Assert.False(Supply.Derive(r1.Profile, t1).DailyAvailable);

        var again = Thrown(() => Supply.ClaimDaily(r1.Profile, U("2026-12-01T21:59:59.500Z")));
        Assert.Equal(GameErrorCode.SupplyDailyClaimed, again.Code);

        var t2 = U("2026-12-01T22:00:01.000Z");
        Assert.True(Supply.Derive(r1.Profile, t2).DailyAvailable);
        var r2 = Supply.ClaimDaily(r1.Profile, t2);
        Assert.Equal("2026-12-02", r2.Profile.Supply.LastDailyDay);
        Assert.Equal(["supply:daily:2026-12-01", "supply:daily:2026-12-02"], r2.Profile.Supply.RecentTx);
        Assert.Equal(7, r2.Profile.Resources.Tokens);
    }

    [Fact]
    public void Ruong_tinh_theo_tien_do_luc_mo()
    {
        var r = Supply.ClaimDaily(At("z3s4"), T.Now);
        Assert.Equal(126, r.Granted.Reward.Materials);
        Assert.Equal(1, r.Granted.Reward.Tokens);
    }

    // ── Kẹp tài nguyên ──────────────────────────────────────────────────────────
    [Fact]
    public void Materials_gan_tran_bi_kep_nhung_moc_van_doi()
    {
        var p = At("z1s3", "2026-12-01T08:00:00.000Z", x => x.Resources.Materials = 999_999_990);
        var now = U("2026-12-01T10:30:00.000Z");
        var r = Supply.Collect(p, now);
        Assert.Equal(999_999_999, r.Profile.Resources.Materials);
        Assert.Equal("2026-12-01T10:28:00.000Z", r.Profile.Supply.AccrualStartAt);
        Assert.Equal(1, r.Profile.Supply.CollectCount);
    }

    // ── Thuần + vòng đệm ────────────────────────────────────────────────────────
    [Fact]
    public void Ham_thuan_dau_vao_khong_doi()
    {
        var p = C3("2026-12-01T08:00:00.000Z");
        var before = ProfileJson.Serialize(p);
        Supply.Collect(p, U("2026-12-01T10:30:00.000Z"));
        Supply.ClaimDaily(p, T.Now);
        Supply.Derive(p, T.Now);
        Assert.Equal(before, ProfileJson.Serialize(p));
    }

    [Fact]
    public void Vong_recentTx_giu_16_phan_tu_cuoi_sau_20_lan_nhan()
    {
        var p = C3();
        var now = U("2026-12-01T10:00:00.000Z");
        for (int i = 0; i < 20; i++)
        {
            now = now.AddHours(1);
            p = Supply.Collect(p, now).Profile;
        }
        Assert.Equal(20, p.Supply.CollectCount);
        Assert.Equal(16, p.Supply.RecentTx.Count);
        Assert.Equal("supply:collect:5", p.Supply.RecentTx[0]);
        Assert.Equal("supply:collect:20", p.Supply.RecentTx[^1]);
    }

    [Fact]
    public void Rewards_Grant_Supply_idempotent_theo_tx_va_vong_16()
    {
        var p = T.Fresh();
        var g = Rewards.Grant(p, "supply:daily:2026-12-01", new Reward(10, 1), RewardScope.Supply);
        Assert.True(g.Granted);
        Assert.Equal(10, g.Profile.Resources.Materials);
        Assert.Contains("supply:daily:2026-12-01", g.Profile.Supply.RecentTx);
        Assert.Empty(g.Profile.ClaimedTx);
        Assert.Empty(g.Profile.RecentRunTx);
        Assert.True(Rewards.IsClaimed(g.Profile, "supply:daily:2026-12-01"));

        var dup = Rewards.Grant(g.Profile, "supply:daily:2026-12-01", new Reward(10, 1), RewardScope.Supply);
        Assert.False(dup.Granted);
        Assert.Same(g.Profile, dup.Profile);

        var cur = p;
        for (int i = 0; i < 20; i++) cur = Rewards.Grant(cur, $"supply:collect:{i + 1}", new Reward(1, 0), RewardScope.Supply).Profile;
        Assert.Equal(16, cur.Supply.RecentTx.Count);
        Assert.Equal("supply:collect:5", cur.Supply.RecentTx[0]);
    }

    // ── Hồ sơ: mặc định, migrate, sanitizer, reset ──────────────────────────────
    [Fact]
    public void Ho_so_moi_co_supply_mac_dinh_va_json_dung_4_truong()
    {
        var p = ProfileFactory.CreateDefault();
        Assert.Null(p.Supply.AccrualStartAt);
        Assert.Null(p.Supply.LastDailyDay);
        Assert.Equal(0, p.Supply.CollectCount);
        Assert.Empty(p.Supply.RecentTx);
        var node = JsonNode.Parse(ProfileJson.Serialize(p))!.AsObject();
        var supply = node["supply"]!.AsObject();
        Assert.Equal(["accrualStartAt", "lastDailyDay", "collectCount", "recentTx"], supply.Select(kv => kv.Key).ToArray());
        Assert.Null(supply["accrualStartAt"]);
        Assert.Null(supply["lastDailyDay"]);
        Assert.Equal(0, (int)supply["collectCount"]!);
        Assert.Empty(supply["recentTx"]!.AsArray());
        Assert.Equal("supply", node.Last().Key); // thuộc tính CUỐI
    }

    const string V3Veteran = """
        { "version": 3, "faction": "pirate", "onboarding": "done",
          "resources": { "materials": 845, "tokens": 3 },
          "roster": { "de_chan": { "level": 5 }, "tia_noi": { "level": 3 }, "va_mach": { "level": 2 } },
          "stages": { "z1s1": { "clears": 3, "bestRounds": 5 }, "z1s2": { "clears": 1, "bestRounds": 7 }, "z1s3": { "clears": 1, "bestRounds": 8 } },
          "claimedTx": ["stage:z1s1:first", "stage:z1s2:first", "stage:z1s3:first"],
          "recentRunTx": ["run:r6:recorded"], "nextRunSeq": 7, "tutorial": "done", "endingSeen": false }
        """;

    [Fact]
    public void Migrate_v3_len_v4_chi_them_supply_va_giu_moi_truong_khac()
    {
        var read = ProfileMigrator.Read(V3Veteran);
        Assert.Equal(ProfileReadStatus.Migrated, read.Status);
        Assert.Equal(3, read.MigratedFromVersion);
        var p = read.Profile!;
        Assert.Equal(4, p.Version);

        var v3 = JsonNode.Parse(V3Veteran)!.AsObject();
        var v4 = JsonNode.Parse(ProfileJson.Serialize(p))!.AsObject();
        Assert.Equal(4, (int)v4["version"]!);
        foreach (var (key, value) in v3)
        {
            if (key == "version") continue;
            Assert.True(JsonNode.DeepEquals(value, v4[key]), $"trường `{key}` bị đổi khi migrate: {value?.ToJsonString()} → {v4[key]?.ToJsonString()}");
        }
        Assert.True(v4.ContainsKey("supply"));
        // Đã qua z1s3 → thấy kho đầy sẵn + rương sẵn sàng (quà mở cửa một lần).
        var d = Supply.Derive(p, T.Now);
        Assert.True(d.Unlocked);
        Assert.True(d.IsFull);
        Assert.True(d.DailyAvailable);
        Assert.Null(p.Supply.AccrualStartAt);
    }

    [Fact]
    public void Migrate_v3_bo_qua_khoi_supply_lac_vao()
    {
        var p = ProfileMigrator.Read("""{"version":3,"supply":{"collectCount":9,"recentTx":["supply:collect:9"]}}""").Profile!;
        Assert.Equal(0, p.Supply.CollectCount);
        Assert.Empty(p.Supply.RecentTx);
    }

    [Theory]
    [InlineData("""{"version":1,"policy":"fortify","tutorial":"done"}""", 1)]
    [InlineData("""{"version":2,"tutorial":"done"}""", 2)]
    public void V1_v2_di_het_chuoi_len_v4(string json, int from)
    {
        var read = ProfileMigrator.Read(json);
        Assert.Equal(ProfileReadStatus.Migrated, read.Status);
        Assert.Equal(from, read.MigratedFromVersion);
        Assert.Equal(4, read.Profile!.Version);
        Assert.NotNull(read.Profile.Supply);
    }

    [Fact]
    public void Sanitizer_moc_sai_dinh_dang_thanh_null_va_chuan_hoa_moc_hop_le()
    {
        static Profile Read(string supply) => ProfileMigrator.Read(
            """{"version":4,"stages":{"z1s1":{"clears":1},"z1s2":{"clears":1},"z1s3":{"clears":1}},"supply":""" + supply + "}").Profile!;

        Assert.Null(Read("""{"accrualStartAt":"2026-12-01T08:00:00Z"}""").Supply.AccrualStartAt);
        Assert.Null(Read("""{"accrualStartAt":"2026-12-01T08:00:00.000+07:00"}""").Supply.AccrualStartAt);
        Assert.Null(Read("""{"accrualStartAt":1234}""").Supply.AccrualStartAt);
        Assert.Null(Read("""{"accrualStartAt":"1999-01-01T00:00:00.000Z"}""").Supply.AccrualStartAt);
        Assert.Equal("2026-12-01T08:00:00.000Z", Read("""{"accrualStartAt":"2026-12-01T08:00:00.000Z"}""").Supply.AccrualStartAt);
        Assert.Equal(0, Read("\"khong-phai-object\"").Supply.CollectCount);
        Assert.Null(Read("[1]").Supply.AccrualStartAt);
    }

    [Fact]
    public void Sanitizer_chua_mo_thi_moc_null()
    {
        var p = ProfileMigrator.Read("""{"version":4,"supply":{"accrualStartAt":"2026-12-01T08:00:00.000Z"}}""").Profile!;
        Assert.False(Supply.IsUnlocked(p));
        Assert.Null(p.Supply.AccrualStartAt);
    }

    [Theory]
    [InlineData("2026-02-30", null)]
    [InlineData("2026-12-1", null)]
    [InlineData("2026-13-01", null)]
    [InlineData("rac", null)]
    [InlineData("2026-12-01", "2026-12-01")]
    public void Sanitizer_lastDailyDay(string day, string? expected) =>
        Assert.Equal(expected, ProfileMigrator.Read("{\"version\":4,\"supply\":{\"lastDailyDay\":\"" + day + "\"}}").Profile!.Supply.LastDailyDay);

    [Fact]
    public void Sanitizer_recentTx_loc_tien_to_bo_trung_cat_16_va_nang_collectCount()
    {
        var tx = Enumerable.Range(1, 20).Select(i => $"\"supply:collect:{i}\"")
            .Concat(["\"run:r1:replay\"", "\"supply:collect:3\"", "\"supply:daily:2026-12-01\""]);
        var json = """{"version":4,"supply":{"collectCount":2,"recentTx":[""" + string.Join(",", tx) + ", 5]}}";
        var s = ProfileMigrator.Read(json).Profile!.Supply;
        Assert.Equal(16, s.RecentTx.Count);
        Assert.All(s.RecentTx, t => Assert.StartsWith("supply:", t));
        Assert.Equal("supply:daily:2026-12-01", s.RecentTx[^1]);
        Assert.Equal(20, s.CollectCount); // max với n lớn nhất trong recentTx (supply:collect:20 còn trong 16 cuối)
        Assert.Equal(s.RecentTx.Distinct().Count(), s.RecentTx.Count);
    }

    [Fact]
    public void Sanitizer_collectCount_kep_mien_va_mac_dinh()
    {
        Assert.Equal(999_999_999, ProfileMigrator.Read("""{"version":4,"supply":{"collectCount":5000000000}}""").Profile!.Supply.CollectCount);
        Assert.Equal(0, ProfileMigrator.Read("""{"version":4,"supply":{"collectCount":-4}}""").Profile!.Supply.CollectCount);
        Assert.Equal(0, ProfileMigrator.Read("""{"version":4,"supply":{"collectCount":"x"}}""").Profile!.Supply.CollectCount);
    }

    [Fact]
    public void Reset_giu_lastDailyDay_va_xoa_phan_con_lai()
    {
        var p = At("z1s3", "2026-12-01T08:00:00.000Z");
        p = Supply.ClaimDaily(p, T.Now).Profile;
        p = Supply.Collect(p, U("2026-12-01T11:00:00.000Z")).Profile;
        Assert.Equal(1, p.Supply.CollectCount);

        var reset = ProfileCommands.Reset(p);
        Assert.Equal("2026-12-01", reset.Supply.LastDailyDay);
        Assert.Null(reset.Supply.AccrualStartAt);
        Assert.Equal(0, reset.Supply.CollectCount);
        Assert.Empty(reset.Supply.RecentTx);
    }

    [Fact]
    public void Ma_loi_va_balance_dung_dac_ta()
    {
        var b = GameContent.Balance;
        Assert.Equal(120, b.DailyResetUtcOffsetMinutes);
        Assert.Equal(new SupplyBalance
        {
            UnlockStageId = "z1s3", BaseRatePerHour = 6, RatePerClearedStage = 3, CapHours = 8, DailyCrateRateHours = 3, DailyCrateTokens = 1,
        }, b.Supply);
        Assert.Equal("supplyCollect", EngineJson.Serialize(GrantKind.SupplyCollect).Trim('"'));
        Assert.Equal("supplyDaily", EngineJson.Serialize(GrantKind.SupplyDaily).Trim('"'));
    }

    // ── Đối chiếu với sổ thưởng (hồ sơ bị đặt lại, sổ còn dòng cũ) ──
    [Fact]
    public void ReconcileWithLedger_nang_collectCount_len_so_lon_nhat_cua_so_va_giu_dinh_dang_tx()
    {
        var p = T.Cleared(T.Fresh(), "z1s1", "z1s2", "z1s3");
        Assert.Equal(0, p.Supply.CollectCount);
        Assert.Same(p, Supply.ReconcileWithLedger(p, 0, null));                       // không đổi gì → trả chính hồ sơ
        var fixedUp = Supply.ReconcileWithLedger(p, 7, null);
        Assert.Equal(7, fixedUp.Supply.CollectCount);
        Assert.Equal(0, p.Supply.CollectCount);                                       // hàm thuần
        var grant = Supply.Collect(fixedUp, T.Now);
        Assert.Equal("supply:collect:8", grant.Granted.TxId);                         // định dạng giữ nguyên, vượt mọi tx đã ghi
        Assert.Same(fixedUp, Supply.ReconcileWithLedger(fixedUp, 5, null));           // sổ thấp hơn hồ sơ: không hạ
    }

    [Fact]
    public void ReconcileWithLedger_nang_lastDailyDay_khi_so_da_co_ruong_cua_ngay_do()
    {
        var p = T.Cleared(T.Fresh(), "z1s1", "z1s2", "z1s3");
        var day = GameCalendar.GameDay(T.Now);
        var r = Supply.ReconcileWithLedger(p, 0, day);
        Assert.Equal(day, r.Supply.LastDailyDay);
        Assert.Equal(GameErrorCode.SupplyDailyClaimed, Assert.Throws<GameException>(() => Supply.ClaimDaily(r, T.Now)).Code);
        var ahead = T.Cleared(T.Fresh(), "z1s3");
        ahead.Supply.LastDailyDay = "2999-01-01";
        Assert.Equal("2999-01-01", Supply.ReconcileWithLedger(ahead, 0, day).Supply.LastDailyDay);   // không hạ lastDailyDay
    }

    [Theory]
    [InlineData(new[] { "supply:collect:1", "supply:collect:2", "supply:collect:10", "supply:collect:9" }, 10)]
    [InlineData(new string[0], 0)]
    [InlineData(new[] { "supply:daily:2026-12-01", "supply:collect:x", "run:r1:z1s1" }, 0)]
    public void MaxCollectTx_lay_so_lon_nhat_theo_so_khong_theo_chuoi(string[] tx, int expected) =>
        Assert.Equal(expected, Supply.MaxCollectTx(tx));
}

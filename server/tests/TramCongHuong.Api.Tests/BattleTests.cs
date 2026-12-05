using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Luồng trận qua HTTP + SignalR thật: client gửi lệnh bằng request, nhận diễn biến qua hub.</summary>
[Collection(ApiCollection.Name)]
public sealed class BattleTests(ApiFixture api)
{
    private const string Tutorial = "z1s1";

    private Task<BattleEntity> BattleRowAsync(string battleId) =>
        api.WithDbAsync(db => db.Battles.AsNoTracking().SingleAsync(b => b.Id == Guid.Parse(battleId)));

    private Task<List<string>> LedgerAsync(Guid userId) =>
        api.WithDbAsync(db => db.RewardLedger.Where(l => l.UserId == userId).Select(l => l.TxId).ToListAsync());

    /// <summary>Lựa chọn hợp lệ đầu tiên mà server đưa ra cho đơn vị đang tới lượt.</summary>
    private static (string SkillId, int? TargetSlot) FirstUsable(JsonElement view)
    {
        foreach (var option in view.GetProperty("options").Items())
        {
            if (!option.GetProperty("usable").GetBoolean()) continue;
            var target = option.GetProperty("targets").Items().First();
            var anchor = target.GetProperty("anchor");
            return (option.GetProperty("skillId").GetString()!, anchor.ValueKind == JsonValueKind.Null ? null : anchor.GetInt32());
        }
        throw new Xunit.Sdk.XunitException("Không có lựa chọn kỹ năng dùng được: " + view.GetProperty("options"));
    }

    private static object ActionBody(JsonElement update)
    {
        var (skillId, targetSlot) = FirstUsable(update.GetProperty("view"));
        return new { expectedSeq = update.GetProperty("seq").GetInt32(), skillId, targetSlot };
    }

    [Fact]
    public async Task Bat_dau_tran_day_battleUpdated_baseSeq_0_roi_profileUpdated_dung_hinh_dang()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        var profile = await p.Hub.WaitForAsync("profileUpdated");

        // BattleUpdate: camelCase, enum chuỗi.
        Assert.True(Guid.TryParse(battleId, out _));
        Assert.Equal("stage", update.GetProperty("mode").GetString());
        Assert.Equal(Tutorial, update.GetProperty("contentId").GetString());
        Assert.Equal("r1", update.GetProperty("runId").GetString());
        Assert.Equal(0, update.GetProperty("baseSeq").GetInt32());
        Assert.Equal(1, update.GetProperty("seq").GetInt32());

        // Sự kiện mở trận: union phân biệt bằng `type`.
        var events = update.GetProperty("events").Items().ToList();
        Assert.NotEmpty(events);
        Assert.Equal("battleStart", events[0].GetProperty("type").GetString());
        Assert.All(events, e => Assert.Equal(JsonValueKind.String, e.GetProperty("type").ValueKind));
        Assert.Contains(events, e => e.GetProperty("type").GetString() == "roundStart");

        // BattleView: khoá `ally`/`enemy`, đơn vị đang tới lượt thuộc phe ta, có lựa chọn kèm preview của engine.
        var view = update.GetProperty("view");
        Assert.Equal("awaitAction", view.GetProperty("phase").GetString());
        Assert.Equal(JsonValueKind.Null, view.GetProperty("result").ValueKind);
        Assert.Equal(1, view.GetProperty("round").GetInt32());
        foreach (var key in new[] { "energy", "policies", "fortifyUsed" })
        {
            Assert.True(view.GetProperty(key).TryGetProperty("ally", out _), $"{key}.ally");
            Assert.True(view.GetProperty(key).TryGetProperty("enemy", out _), $"{key}.enemy");
        }
        Assert.Equal("reserve", view.At("policies", "ally").GetString());
        var units = view.GetProperty("units").Items().ToList();
        Assert.Equal(3, units.Count(u => u.GetProperty("side").GetString() == "ally"));
        Assert.Contains(units, u => u.GetProperty("side").GetString() == "enemy");
        foreach (var unit in units)
            foreach (var key in new[] { "uid", "defId", "nameKey", "slot", "role", "maxHp", "hp", "shield", "statuses", "covered", "skillIds", "cooldowns", "intent", "isBoss", "summoned" })
                Assert.True(unit.TryGetProperty(key, out _), $"unit.{key}");
        var activeUid = view.GetProperty("activeUid").GetString();
        Assert.Equal("ally", units.Single(u => u.GetProperty("uid").GetString() == activeUid).GetProperty("side").GetString());
        var options = view.GetProperty("options").Items().ToList();
        Assert.NotEmpty(options);
        foreach (var option in options)
        {
            Assert.True(option.TryGetProperty("lockReason", out _));
            foreach (var target in option.GetProperty("targets").Items())
                Assert.True(target.GetProperty("preview").TryGetProperty("entries", out _));
        }
        Assert.True(view.GetProperty("upcoming").GetArrayLength() > 0);

        // profileUpdated đến SAU battleUpdated, trỏ tới trận dở và đã cấp runId.
        Assert.Equal(battleId, profile.GetProperty("activeBattleId").GetString());
        Assert.Equal(2, profile.At("profile", "nextRunSeq").GetInt32());
        Assert.Equal(["battleUpdated", "profileUpdated"], p.Hub.ReceivedEvents());

        var row = await BattleRowAsync(battleId);
        Assert.Equal((BattleStatus.Active, 1, p.Id), (row.Status, row.Seq, row.UserId));
    }

    [Fact]
    public async Task Hanh_dong_cua_nguoi_choi_day_su_kien_va_tang_seq()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        var activeUid = update.At("view", "activeUid").GetString();
        var body = ActionBody(update);

        await p.AcceptAsync(p.PostAsync($"/api/battles/{battleId}/actions", body));
        var next = await p.Hub.WaitForAsync("battleUpdated");

        Assert.Equal(1, next.GetProperty("baseSeq").GetInt32());
        Assert.Equal(2, next.GetProperty("seq").GetInt32());
        var events = next.GetProperty("events").Items().ToList();
        var used = events.First(e => e.GetProperty("type").GetString() == "skillUsed");
        Assert.Equal(activeUid, used.GetProperty("uid").GetString());
        // Sau hành động (và mọi lượt địch), lại tới lượt phe ta hoặc trận đã kết thúc.
        var view = next.GetProperty("view");
        if (view.GetProperty("phase").GetString() == "awaitAction")
        {
            var uid = view.GetProperty("activeUid").GetString();
            Assert.Equal("ally", view.GetProperty("units").Items().Single(u => u.GetProperty("uid").GetString() == uid).GetProperty("side").GetString());
        }
        Assert.Equal(2, (await BattleRowAsync(battleId)).Seq);
    }

    [Fact]
    public async Task ExpectedSeq_lech_tra_staleSeq_va_khong_doi_gi()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");
        var (skillId, targetSlot) = FirstUsable(update.GetProperty("view"));
        var before = await BattleRowAsync(battleId);

        foreach (var stale in new[] { 0, 2, 99 })
            ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = stale, skillId, targetSlot }),
                HttpStatusCode.Conflict, "staleSeq");
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 0, auto = true }), HttpStatusCode.Conflict, "staleSeq");

        await p.Hub.ExpectNothingAsync();
        var after = await BattleRowAsync(battleId);
        Assert.Equal((before.Seq, before.State, before.UpdatedAt), (after.Seq, after.State, after.UpdatedAt));
    }

    [Fact]
    public async Task Hai_hanh_dong_trung_gui_dong_thoi_chi_ap_mot()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");
        var body = ActionBody(update);

        var results = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => p.PostAsync($"/api/battles/{battleId}/actions", body)));

        Assert.Single(results, r => r.Status == HttpStatusCode.Accepted);
        Assert.All(results.Where(r => r.Status != HttpStatusCode.Accepted), r => ExpectError(r, HttpStatusCode.Conflict, "staleSeq"));
        var next = await p.Hub.WaitForAsync("battleUpdated");
        Assert.Equal(2, next.GetProperty("seq").GetInt32());
        await p.Hub.ExpectNoneAsync("battleUpdated");
        Assert.Equal(2, (await BattleRowAsync(battleId)).Seq);
    }

    [Fact]
    public async Task Engine_tu_choi_tra_actionRejected_kem_lockReason_va_body_sai_tra_validation()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");
        var path = $"/api/battles/{battleId}/actions";

        var rejected = ExpectError(await p.PostAsync(path, new { expectedSeq = 1, skillId = "khong_co", targetSlot = 0 }),
            HttpStatusCode.Conflict, "actionRejected");
        Assert.Equal("unknownSkill", rejected.Body.GetProperty("lockReason").GetString());

        // Kỹ năng có thật nhưng đang bị khoá (thiếu điện / hồi chiêu / không có đích) → lý do của engine.
        var locked = update.At("view", "options").Items().FirstOrDefault(o => !o.GetProperty("usable").GetBoolean());
        if (locked.ValueKind == JsonValueKind.Object)
        {
            var res = ExpectError(await p.PostAsync(path, new { expectedSeq = 1, skillId = locked.GetProperty("skillId").GetString(), targetSlot = 0 }),
                HttpStatusCode.Conflict, "actionRejected");
            Assert.Equal(locked.GetProperty("lockReason").GetString(), res.Body.GetProperty("lockReason").GetString());
        }

        ExpectError(await p.PostAsync(path, new { expectedSeq = 1 }), HttpStatusCode.BadRequest, "validation"); // thiếu skillId
        ExpectError(await p.PostAsync(path, new { skillId = "x" }), HttpStatusCode.BadRequest, "validation"); // thiếu expectedSeq
        ExpectError(await p.PostAsync(path, new { expectedSeq = 1, skillId = "x", targetSlot = 9 }), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync(path, new { expectedSeq = "mot", auto = true }), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync(path), HttpStatusCode.BadRequest, "validation");

        await p.Hub.ExpectNothingAsync();
        Assert.Equal(1, (await BattleRowAsync(battleId)).Seq);
    }

    [Fact]
    public async Task Thang_man_huong_dan_nhan_thuong_va_mo_canh_vit_dung_mot_lan_thang_lai_chi_nhan_thuong_choi_lai()
    {
        await using var p = await Player.CreateAsync(api);
        var stage = GameContent.StageById[Tutorial];
        var start = GameContent.Balance.StartingResources;

        // ── Lần thắng đầu ──
        var (ended, profile, losses) = await p.PlayUntilVictoryAsync(Tutorial);
        var report = ended.GetProperty("report");
        Assert.Equal(ended.GetProperty("battleId").GetString(), report.GetProperty("battleId").GetString());
        Assert.Equal("stage", report.GetProperty("mode").GetString());
        Assert.Equal(Tutorial, report.GetProperty("contentId").GetString());
        Assert.Equal("victory", report.At("result", "outcome").GetString());
        Assert.False(report.GetProperty("forfeited").GetBoolean());
        var granted = Assert.Single(report.GetProperty("granted").Items());
        Assert.Equal("firstClear", granted.GetProperty("kind").GetString());
        Assert.Equal($"stage:{Tutorial}:first", granted.GetProperty("txId").GetString());
        Assert.Equal(stage.FirstClearReward.Materials, granted.At("reward", "materials").GetInt32());
        Assert.Equal(["canh_vit"], report.GetProperty("unlockedHeroes").Items().Select(h => h.GetString()));
        Assert.True(report.At("stats", "sides").TryGetProperty("ally", out _));
        Assert.True(report.GetProperty("explanation").GetArrayLength() > 0);

        // Thứ tự đẩy cuối trận: battleUpdated cuối → battleEnded → profileUpdated.
        Assert.Equal(["battleUpdated", "battleEnded", "profileUpdated"], p.Hub.ReceivedEvents().TakeLast(3));

        // profileUpdated phản ánh thưởng (các lượt thua trước đó, nếu có, không cho gì).
        Assert.Equal(JsonValueKind.Null, profile.GetProperty("activeBattleId").ValueKind);
        Assert.Equal(1, profile.At("profile", "roster", "canh_vit", "level").GetInt32());
        Assert.Equal(start.Materials + stage.FirstClearReward.Materials, profile.At("profile", "resources", "materials").GetInt32());
        Assert.Equal(start.Tokens + stage.FirstClearReward.Tokens, profile.At("profile", "resources", "tokens").GetInt32());
        Assert.Equal(1, profile.At("profile", "stages", Tutorial, "clears").GetInt32());
        Assert.Contains($"stage:{Tutorial}:first", profile.At("profile", "claimedTx").Items().Select(t => t.GetString()));
        Assert.Equal("reward", profile.At("profile", "tutorial").GetString());
        Assert.Equal(1, profile.At("profile", "stats", "wins").GetInt32());
        Assert.Equal(losses, profile.At("profile", "stats", "losses").GetInt32() + profile.At("profile", "stats", "draws").GetInt32());
        Assert.Contains("z1s2", profile.At("derived", "unlockedStageIds").Items().Select(s => s.GetString()));
        Assert.Equal("z1s2", profile.At("derived", "nextStageId").GetString());

        var row = await BattleRowAsync(ended.GetProperty("battleId").GetString()!);
        Assert.Equal(BattleStatus.Finished, row.Status);
        Assert.NotNull(row.Report);
        Assert.NotNull(row.EndedAt);
        Assert.Single(await LedgerAsync(p.Id), tx => tx == $"stage:{Tutorial}:first");

        // ── Thắng lại: chỉ thưởng chơi lại, không mở lại nhân vật ──
        var (ended2, profile2, _) = await p.PlayUntilVictoryAsync(Tutorial);
        var report2 = ended2.GetProperty("report");
        var replay = Assert.Single(report2.GetProperty("granted").Items());
        Assert.Equal("replay", replay.GetProperty("kind").GetString());
        Assert.Equal($"run:{report2.GetProperty("runId").GetString()}:replay", replay.GetProperty("txId").GetString());
        Assert.Equal(0, report2.GetProperty("unlockedHeroes").GetArrayLength());
        Assert.Equal(start.Materials + stage.FirstClearReward.Materials + stage.ReplayReward.Materials,
            profile2.At("profile", "resources", "materials").GetInt32());
        Assert.Equal(start.Tokens + stage.FirstClearReward.Tokens + stage.ReplayReward.Tokens,
            profile2.At("profile", "resources", "tokens").GetInt32());
        Assert.Equal(2, profile2.At("profile", "stages", Tutorial, "clears").GetInt32());
        Assert.Equal(1, profile2.At("profile", "roster", "canh_vit", "level").GetInt32());

        var ledger = await LedgerAsync(p.Id);
        Assert.Single(ledger, tx => tx == $"stage:{Tutorial}:first");
        Assert.Single(ledger, tx => tx == replay.GetProperty("txId").GetString());
        Assert.Equal(ledger.Count, ledger.Distinct().Count());
    }

    [Fact]
    public async Task Ket_noi_moi_va_sync_giua_tran_nhan_lai_tran_do_roi_choi_tiep()
    {
        await using var p = await Player.CreateAsync(api);
        var (battleId, update) = await p.StartBattleAsync();
        await p.AcceptAsync(p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }));
        var live = await p.Hub.WaitForAsync("battleUpdated", u => u.GetProperty("seq").GetInt32() == 2);
        if (live.At("view", "phase").GetString() == "ended") return; // trận quá ngắn: không còn gì để nối lại

        // "Tải lại trang": kết nối hub mới, gọi sync.
        await using var reloaded = await api.ConnectHubAsync(p.User.Token);
        await p.AcceptAsync(p.PostAsync("/api/session/sync"));
        var profile = await reloaded.WaitForAsync("profileUpdated");
        var resync = await reloaded.WaitForAsync("battleUpdated");

        Assert.Equal(battleId, profile.GetProperty("activeBattleId").GetString());
        Assert.Equal(battleId, resync.GetProperty("battleId").GetString());
        Assert.Equal(0, resync.GetProperty("events").GetArrayLength());
        Assert.Equal(2, resync.GetProperty("baseSeq").GetInt32());
        Assert.Equal(2, resync.GetProperty("seq").GetInt32());
        Assert.Equal(Tutorial, resync.GetProperty("contentId").GetString());
        Assert.Equal(live.GetProperty("view").GetRawText(), resync.GetProperty("view").GetRawText());

        // Chơi tiếp từ trạng thái vừa nhận lại; cả hai kết nối cùng nhận diễn biến.
        await p.AcceptAsync(p.PostAsync($"/api/battles/{battleId}/actions", ActionBody(resync)));
        var onNew = await reloaded.WaitForAsync("battleUpdated", u => u.GetProperty("seq").GetInt32() == 3);
        var onOld = await p.Hub.WaitForAsync("battleUpdated", u => u.GetProperty("seq").GetInt32() == 3);
        Assert.Equal(onNew.GetRawText(), onOld.GetRawText());
        Assert.True(onNew.GetProperty("events").GetArrayLength() > 0);
    }

    [Fact]
    public async Task Bo_cuoc_tinh_thua_khong_thuong_va_choi_lai_duoc()
    {
        await using var p = await Player.CreateAsync(api);
        var before = await p.SyncProfileAsync();
        var (battleId, _) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");

        // Đang có trận dở: không mở được trận khác.
        ExpectError(await p.PostAsync("/api/battles", new { mode = "stage", contentId = Tutorial, slots = DefaultSlots, policy = "reserve" }),
            HttpStatusCode.Conflict, "battleInProgress");

        await p.AcceptAsync(p.PostAsync($"/api/battles/{battleId}/forfeit"));
        var ended = await p.Hub.WaitForAsync("battleEnded");
        var profile = await p.Hub.WaitForAsync("profileUpdated");
        await p.Hub.ExpectNoneAsync("battleUpdated");

        var report = ended.GetProperty("report");
        Assert.True(report.GetProperty("forfeited").GetBoolean());
        Assert.Equal("defeat", report.At("result", "outcome").GetString());
        Assert.Equal(0, report.GetProperty("granted").GetArrayLength());
        Assert.Equal(0, report.GetProperty("unlockedHeroes").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, profile.GetProperty("activeBattleId").ValueKind);
        Assert.Equal(before.At("profile", "resources").GetRawText(), profile.At("profile", "resources").GetRawText());
        Assert.False(profile.At("profile", "roster").TryGetProperty("canh_vit", out _));
        Assert.False(profile.At("profile", "stages").TryGetProperty(Tutorial, out var cleared) && cleared.GetProperty("clears").GetInt32() > 0);
        Assert.Equal(1, profile.At("profile", "stats", "losses").GetInt32());
        Assert.Equal("battle", profile.At("profile", "tutorial").GetString());
        Assert.Equal(BattleStatus.Forfeited, (await BattleRowAsync(battleId)).Status);
        Assert.DoesNotContain(await LedgerAsync(p.Id), tx => tx.StartsWith("stage:", StringComparison.Ordinal));

        // Trận đã đóng: bỏ cuộc lần nữa / hành động đúng seq → battleOver; hành động lệch seq → staleSeq.
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/forfeit"), HttpStatusCode.Conflict, "battleOver");
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }), HttpStatusCode.Conflict, "battleOver");
        ExpectError(await p.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 7, auto = true }), HttpStatusCode.Conflict, "staleSeq");

        // Chơi lại được ngay, với runId mới.
        var (again, update) = await p.StartBattleAsync();
        Assert.NotEqual(battleId, again);
        Assert.Equal("r2", update.GetProperty("runId").GetString());
        Assert.Equal(0, update.GetProperty("baseSeq").GetInt32());
    }

    [Fact]
    public async Task Bat_dau_tran_kiem_mo_khoa_doi_hinh_va_body()
    {
        await using var p = await Player.CreateAsync(api);
        object Body(string contentId = Tutorial, string mode = "stage", string?[]? slots = null, string policy = "reserve") =>
            new { mode, contentId, slots = slots ?? DefaultSlots, policy };

        ExpectError(await p.PostAsync("/api/battles", Body("z1s2")), HttpStatusCode.Forbidden, "locked");
        ExpectError(await p.PostAsync("/api/battles", Body(GameContent.ArenaBots[0].Id, "arena")), HttpStatusCode.Forbidden, "locked");
        ExpectError(await p.PostAsync("/api/battles", Body("khong_co")), HttpStatusCode.NotFound, "notFound");

        var notOwned = ExpectError(await p.PostAsync("/api/battles", Body(slots: ["canh_vit", "de_chan", null, null, null, null])),
            HttpStatusCode.BadRequest, "formationInvalid");
        Assert.Contains("notOwned", notOwned.Body.GetProperty("formationCodes").Items().Select(c => c.GetString()));
        var messy = ExpectError(await p.PostAsync("/api/battles", Body(slots: ["de_chan", "de_chan", null, null, null, null])),
            HttpStatusCode.BadRequest, "formationInvalid");
        Assert.Contains("duplicateHero", messy.Body.GetProperty("formationCodes").Items().Select(c => c.GetString()));
        var empty = ExpectError(await p.PostAsync("/api/battles", Body(slots: new string?[6])), HttpStatusCode.BadRequest, "formationInvalid");
        Assert.Contains("emptyTeam", empty.Body.GetProperty("formationCodes").Items().Select(c => c.GetString()));

        ExpectError(await p.PostAsync("/api/battles", Body(mode: "khong-co")), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync("/api/battles", Body(policy: "la")), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync("/api/battles", new { mode = "stage", contentId = Tutorial, policy = "reserve" }), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync("/api/battles", new { contentId = Tutorial, slots = DefaultSlots, policy = "reserve" }), HttpStatusCode.BadRequest, "validation");
        ExpectError(await p.PostAsync("/api/battles"), HttpStatusCode.BadRequest, "validation");

        // Không lệnh nào ở trên tạo trận hay đẩy gì.
        await p.Hub.ExpectNothingAsync();
        Assert.Equal(0, await api.WithDbAsync(db => db.Battles.CountAsync(b => b.UserId == p.Id)));

        // Đội hình + chính sách gửi lúc vào trận được lưu cho chế độ đó.
        string?[] custom = ["tia_noi", null, "de_chan", null, "va_mach", null];
        await p.AcceptAsync(p.PostAsync("/api/battles", Body(slots: custom, policy: "fortify")));
        var update = await p.Hub.WaitForAsync("battleUpdated");
        var profile = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal("fortify", update.At("view", "policies", "ally").GetString());
        Assert.Equal(custom, profile.At("profile", "formations", "campaign").Items().Select(s => s.GetString()));
        Assert.Equal("fortify", profile.At("profile", "policies", "campaign").GetString());
    }

    [Fact]
    public async Task Hai_nguoi_choi_co_lap_tran_cua_nguoi_khac_tra_404()
    {
        await using var a = await Player.CreateAsync(api);
        await using var b = await Player.CreateAsync(api);
        var (battleId, _) = await a.StartBattleAsync();
        await a.Hub.WaitForAsync("profileUpdated");

        ExpectError(await b.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }), HttpStatusCode.NotFound, "notFound");
        ExpectError(await b.PostAsync($"/api/battles/{battleId}/forfeit"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await b.PostAsync($"/api/battles/{Guid.NewGuid()}/forfeit"), HttpStatusCode.NotFound, "notFound");
        ExpectError(await b.PostAsync("/api/battles/khong-phai-guid/forfeit"), HttpStatusCode.NotFound, "notFound");
        Assert.Equal((BattleStatus.Active, 1), ((await BattleRowAsync(battleId)).Status, (await BattleRowAsync(battleId)).Seq));

        // A đánh tiếp: B không nhận được gì; B sync chỉ thấy hồ sơ của mình, không có trận dở.
        await a.AcceptAsync(a.PostAsync($"/api/battles/{battleId}/actions", new { expectedSeq = 1, auto = true }));
        await a.Hub.WaitForAsync("battleUpdated");
        await b.Hub.ExpectNothingAsync();

        var mine = await b.SyncProfileAsync();
        Assert.Equal(b.Id.ToString(), mine.At("user", "id").GetString());
        Assert.Equal(JsonValueKind.Null, mine.GetProperty("activeBattleId").ValueKind);
        await b.Hub.ExpectNoneAsync("battleUpdated");
        await a.Hub.ExpectNoneAsync("profileUpdated");

        // B vẫn mở được trận riêng trong khi A đang có trận.
        var (other, _) = await b.StartBattleAsync();
        Assert.NotEqual(battleId, other);
    }

    [Fact]
    public async Task Ho_so_luon_doc_qua_migrate_va_sanitize_ke_ca_khi_thieu_hoac_hong()
    {
        await using var p = await Player.CreateAsync(api);

        // Dòng hồ sơ bị mất → sync tạo lại hồ sơ mặc định.
        await api.WithDbAsync(db => db.Profiles.Where(x => x.UserId == p.Id).ExecuteDeleteAsync());
        var recreated = await p.SyncProfileAsync();
        Assert.Equal(TramCongHuong.Game.Profile.CurrentVersion, recreated.At("profile", "version").GetInt32());
        Assert.Equal("battle", recreated.At("profile", "tutorial").GetString());

        // Tài liệu có trường sai kiểu / thiếu → sanitize về giá trị hợp lệ, không sập.
        await api.WithDbAsync(db => db.Profiles.Where(x => x.UserId == p.Id).ExecuteUpdateAsync(s => s
            .SetProperty(x => x.Data, """{"version":2,"resources":{"materials":"nhieu","tokens":-5},"roster":{"khong_co":{"level":99}},"tutorial":"la"}""")));
        var fixedUp = await p.SyncProfileAsync();
        Assert.True(fixedUp.At("profile", "resources", "materials").GetInt32() >= 0);
        Assert.True(fixedUp.At("profile", "resources", "tokens").GetInt32() >= 0);
        Assert.False(fixedUp.At("profile", "roster").TryGetProperty("khong_co", out _));
        foreach (var hero in new[] { "de_chan", "tia_noi", "va_mach" })
            Assert.True(fixedUp.At("profile", "roster").TryGetProperty(hero, out _));

        // Tài liệu không đọc nổi → hồ sơ mới, vẫn chơi được.
        await api.WithDbAsync(db => db.Profiles.Where(x => x.UserId == p.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Data, "[1,2,3]")));
        var recovered = await p.SyncProfileAsync();
        Assert.Equal(1, recovered.At("profile", "nextRunSeq").GetInt32());
        var (_, update) = await p.StartBattleAsync();
        Assert.Equal("r1", update.GetProperty("runId").GetString());
    }
}

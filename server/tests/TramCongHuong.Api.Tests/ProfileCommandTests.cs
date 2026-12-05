using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class ProfileCommandTests(ApiFixture api)
{
    /// <summary>Sửa trực tiếp hồ sơ trong DB (dựng tình huống mà chơi thật tốn nhiều lượt).</summary>
    private Task EditProfileAsync(Guid userId, Action<Profile> edit) => api.WithDbAsync(async db =>
    {
        var row = await db.Profiles.SingleAsync(p => p.UserId == userId);
        var profile = ProfileMigrator.Load(row.Data).Profile;
        edit(profile);
        row.Data = ProfileJson.Serialize(profile);
        row.Revision++;
        await db.SaveChangesAsync();
    });

    [Fact]
    public async Task Sync_day_profileUpdated_day_du_truong_va_derived()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PostAsync("/api/session/sync"));
        var view = await p.Hub.WaitForAsync("profileUpdated");

        Assert.Equal(p.Id.ToString(), view.At("user", "id").GetString());
        Assert.Equal(p.User.Username, view.At("user", "username").GetString());
        Assert.Equal(JsonValueKind.Null, view.GetProperty("activeBattleId").ValueKind);
        Assert.Equal(4, view.At("profile", "version").GetInt32());
        Assert.Equal(JsonValueKind.Null, view.At("profile", "faction").ValueKind);
        Assert.Equal("common", view.At("profile", "onboarding").GetString());
        Assert.Equal("battle", view.At("profile", "tutorial").GetString());
        foreach (var hero in new[] { "de_chan", "tia_noi", "va_mach" })
            Assert.Equal(1, view.At("profile", "roster", hero, "level").GetInt32());
        Assert.Equal("de_chan", view.At("profile", "formations", "campaign", 1).GetString());
        Assert.Equal("z1s1", view.At("derived", "nextStageId").GetString());
        Assert.False(view.At("derived", "campaignComplete").GetBoolean());
        Assert.Equal("z1s1", view.At("derived", "unlockedStageIds", 0).GetString());
        Assert.True(view.At("derived", "ladder").GetArrayLength() > 0);
        Assert.True(view.At("derived", "teamPower", "campaign").GetInt32() > 0);
        Assert.True(view.At("derived", "levelUp").TryGetProperty("de_chan", out _));
        // Không có trận dở: sync không đẩy battleUpdated.
        await p.Hub.ExpectNoneAsync("battleUpdated");
    }

    [Fact]
    public async Task Nang_cap_thanh_cong_tru_vat_lieu_va_thieu_vat_lieu_bi_tu_choi()
    {
        await using var p = await Player.CreateAsync(api);
        var res = await p.PostAsync("/api/roster/de_chan/level-up");
        ExpectError(res, HttpStatusCode.BadRequest, "notEnoughMaterials");
        await p.Hub.ExpectNothingAsync();

        // Số cân bằng lấy từ nội dung (đang được tinh chỉnh), không ghi cứng trong test.
        var cost = GameContent.Balance.LevelUpCost[1];
        await EditProfileAsync(p.Id, pr => pr.Resources.Materials = cost + 7);
        await p.AcceptAsync(p.PostAsync("/api/roster/de_chan/level-up"));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal(2, view.At("profile", "roster", "de_chan", "level").GetInt32());
        Assert.Equal(7, view.At("profile", "resources", "materials").GetInt32());

        ExpectError(await p.PostAsync("/api/roster/canh_vit/level-up"), HttpStatusCode.BadRequest, "notOwned");
        ExpectError(await p.PostAsync("/api/roster/khong_co/level-up"), HttpStatusCode.BadRequest, "notOwned");

        await EditProfileAsync(p.Id, pr => pr.Roster["de_chan"].Level = GameContent.Balance.MaxLevel);
        ExpectError(await p.PostAsync("/api/roster/de_chan/level-up"), HttpStatusCode.BadRequest, "maxLevel");
    }

    [Fact]
    public async Task Doi_hinh_dung_duoc_luu_sai_tra_formationInvalid_kem_ma()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PutAsync("/api/formations/campaign", new { slots = new string?[] { "de_chan", null, null, null, null, null } }));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal("de_chan", view.At("profile", "formations", "campaign", 0).GetString());

        var bad = ExpectError(await p.PutAsync("/api/formations/campaign",
            new { slots = new string?[] { "de_chan", "de_chan", "khong_co", null, null, null } }), HttpStatusCode.BadRequest, "formationInvalid");
        var codes = bad.Body.GetProperty("formationCodes").Items().Select(c => c.GetString()).ToList();
        Assert.Contains("duplicateHero", codes);
        Assert.Contains("notOwned", codes);

        var empty = ExpectError(await p.PutAsync("/api/formations/arena", new { slots = new string?[6] }), HttpStatusCode.BadRequest, "formationInvalid");
        Assert.Contains("emptyTeam", empty.Body.GetProperty("formationCodes").Items().Select(c => c.GetString()));

        ExpectError(await p.PutAsync("/api/formations/nope", new { slots = new string?[6] }), HttpStatusCode.NotFound, "notFound");
        ExpectError(await p.PutAsync("/api/formations/campaign", new { }), HttpStatusCode.BadRequest, "validation");
    }

    [Fact]
    public async Task Chinh_sach_duoc_luu_va_gia_tri_la_bi_tu_choi()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PutAsync("/api/policies/arena", new { policy = "fortify" }));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal("fortify", view.At("profile", "policies", "arena").GetString());
        Assert.Equal("reserve", view.At("profile", "policies", "campaign").GetString());

        var bad = ExpectError(await p.PutAsync("/api/policies/arena", new { policy = "la" }), HttpStatusCode.BadRequest, "validation");
        Assert.False(string.IsNullOrEmpty(bad.Body.GetProperty("detail").GetString()));
        ExpectError(await p.PutAsync("/api/policies/arena", new { }), HttpStatusCode.BadRequest, "validation");
    }

    [Fact]
    public async Task Hop_dong_locked_notEnoughTokens_roi_ky_thanh_cong_va_alreadySigned()
    {
        await using var p = await Player.CreateAsync(api);
        // Lấy một hợp đồng có điều kiện màn + có giá từ nội dung (không ghi cứng id/giá).
        var contract = GameContent.Contracts.First(c => c.RequiresStageId is not null && c.CostTokens > 0);
        var sign = $"/api/contracts/{contract.Id}/sign";
        ExpectError(await p.PostAsync(sign), HttpStatusCode.Forbidden, "locked");
        ExpectError(await p.PostAsync("/api/contracts/khong_co/sign"), HttpStatusCode.NotFound, "notFound");

        // Mở khoá: coi như đã qua mọi màn tới màn yêu cầu; để thiếu đúng 1 thẻ.
        await EditProfileAsync(p.Id, pr =>
        {
            foreach (var stage in GameContent.Stages)
            {
                pr.Stages[stage.Id] = new StageProgress { Clears = 1, BestRounds = 3 };
                if (stage.Id == contract.RequiresStageId) break;
            }
            pr.Resources.Tokens = contract.CostTokens - 1;
        });
        ExpectError(await p.PostAsync(sign), HttpStatusCode.BadRequest, "notEnoughTokens");

        await EditProfileAsync(p.Id, pr => pr.Resources.Tokens = contract.CostTokens + 2);
        await p.AcceptAsync(p.PostAsync(sign));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.True(view.At("profile", "roster").TryGetProperty(contract.HeroId, out _));
        Assert.Equal(2, view.At("profile", "resources", "tokens").GetInt32());
        Assert.Contains(contract.Id, view.At("profile", "contracts").Items().Select(c => c.GetString()));
        Assert.DoesNotContain(contract.Id, view.At("derived", "availableContractIds").Items().Select(c => c.GetString()));

        ExpectError(await p.PostAsync(sign), HttpStatusCode.Conflict, "alreadySigned");
        // Sổ thưởng ghi `contract:<id>` đúng một dòng.
        var txId = $"contract:{contract.Id}";
        var rows = await api.WithDbAsync(db => db.RewardLedger.CountAsync(l => l.UserId == p.Id && l.TxId == txId));
        Assert.Equal(1, rows);
    }

    [Fact]
    public async Task Settings_patch_chi_doi_truong_gui_len()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PatchAsync("/api/settings", new { muted = true, volume = 0.25, battleSpeed = "fast" }));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        var s = view.At("profile", "settings");
        Assert.True(s.GetProperty("muted").GetBoolean());
        Assert.Equal(0.25, s.GetProperty("volume").GetDouble());
        Assert.Equal("fast", s.GetProperty("battleSpeed").GetString());
        Assert.Equal("system", s.GetProperty("reducedMotion").GetString()); // giữ nguyên

        ExpectError(await p.PatchAsync("/api/settings", new { battleSpeed = "sieu-nhanh" }), HttpStatusCode.BadRequest, "validation");
        await p.Hub.ExpectNoneAsync("profileUpdated");
    }

    [Fact]
    public async Task Tutorial_skip_va_ending_seen()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PostAsync("/api/tutorial/skip"));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal("done", view.At("profile", "tutorial").GetString());

        await p.AcceptAsync(p.PostAsync("/api/profile/ending-seen"));
        view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.True(view.At("profile", "endingSeen").GetBoolean());
    }

    [Fact]
    public async Task Reset_can_confirm_huy_tran_do_giu_settings_am_thanh()
    {
        await using var p = await Player.CreateAsync(api);
        await p.AcceptAsync(p.PatchAsync("/api/settings", new { muted = true, volume = 0.1, autoBattle = true }));
        await p.Hub.WaitForAsync("profileUpdated");
        var (battleId, _) = await p.StartBattleAsync();
        await p.Hub.WaitForAsync("profileUpdated");

        ExpectError(await p.PostAsync("/api/profile/reset", new { confirm = false }), HttpStatusCode.BadRequest, "confirmRequired");
        ExpectError(await p.PostAsync("/api/profile/reset", new { }), HttpStatusCode.BadRequest, "confirmRequired");
        ExpectError(await p.PostAsync("/api/profile/reset"), HttpStatusCode.BadRequest, "confirmRequired");
        Assert.Equal("active", await StatusOfAsync(battleId));

        await p.DrainAsync();
        await p.AcceptAsync(p.PostAsync("/api/profile/reset", new { confirm = true }));
        var view = await p.Hub.WaitForAsync("profileUpdated");
        Assert.Equal(JsonValueKind.Null, view.GetProperty("activeBattleId").ValueKind);
        Assert.True(view.At("profile", "settings", "muted").GetBoolean());
        Assert.Equal(0.1, view.At("profile", "settings", "volume").GetDouble());
        Assert.False(view.At("profile", "settings", "autoBattle").GetBoolean()); // phần còn lại về mặc định
        Assert.Equal("battle", view.At("profile", "tutorial").GetString());
        Assert.Equal("abandoned", await StatusOfAsync(battleId));

        // Đánh lại được ngay sau khi đặt lại.
        var (_, update) = await p.StartBattleAsync();
        Assert.Equal(1, update.GetProperty("seq").GetInt32());
    }

    private Task<string> StatusOfAsync(string battleId) =>
        api.WithDbAsync(db => db.Battles.Where(b => b.Id == Guid.Parse(battleId)).Select(b => b.Status).SingleAsync());

    [Fact]
    public async Task Lenh_can_token_thieu_hoac_sai_tra_401_unauthorized()
    {
        using var anon = api.CreateClient();
        foreach (var path in new[] { "/api/session/sync", "/api/battles", "/api/tutorial/skip", "/api/profile/reset" })
        {
            var res = await anon.PostAsync(path, null);
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
            using var doc = await res.ReadJsonAsync();
            Assert.Equal("unauthorized", doc.Code());
        }
    }
}

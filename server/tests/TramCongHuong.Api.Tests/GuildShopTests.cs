using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using TramCongHuong.Content;
using TramCongHuong.Game;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Cửa hàng bang (docs/DAC-TA-BANG-HOI.md 2.11–2.12, 7.2 `GuildShopTests`): mua bằng CH, hạn mức theo user + tuần game, mở theo cấp bang.</summary>
[Collection(ApiCollection.Name)]
public sealed class GuildShopTests(ApiFixture api)
{
    private static string Detail(ApiResult r) => r.Body.GetProperty("detail").GetString()!;
    private static string Week() => GameCalendar.GameWeek(DateTime.UtcNow);

    /// <summary>Thành viên với `contribution` CH; bang cấp theo `xp`.</summary>
    private async Task<(Player Leader, Player Buyer, Guid GuildId)> BuyerAsync(int contribution = 5000, long xp = 0, int materials = 5000)
    {
        var leader = await Player.CreateAsync(api);
        var buyer = await NewUnlockedAsync(api, materials);
        var gid = await SeedGuildAsync(api, null, [new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(buyer.Id)], xp: xp);
        await api.WithDbAsync(db => db.GuildPlayers.Where(p => p.UserId == buyer.Id).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, contribution)));
        return (leader, buyer, gid);
    }

    private static string Buy(string offerId) => $"/api/guild/shop/{offerId}/buy";

    private Task<List<string>> ShopTxAsync(Guid userId) => api.WithDbAsync(db =>
        db.RewardLedger.AsNoTracking().Where(l => l.UserId == userId && l.TxId.StartsWith("guild:shop:")).OrderBy(l => l.Id).Select(l => l.TxId).ToListAsync());

    [Fact]
    public async Task Mua_mon_cap_1_tru_ch_cong_dong_vang_ghi_so_va_chi_nguoi_mua_nhan_view()
    {
        var (leader, buyer, gid) = await BuyerAsync(contribution: 100);
        await using var l = leader;
        await using var b = buyer;
        var revision = (await GuildRowAsync(api, gid))!.Revision;
        await leader.DrainAsync();
        await b.DrainAsync();
        var materials = (await b.SyncProfileAsync()).At("profile", "resources", "materials").GetInt32();
        await b.DrainAsync();

        await b.AcceptAsync(b.PostAsync(Buy("shop_dv_s")));
        var profile = await b.Hub.WaitForAsync("profileUpdated");
        var view = await b.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(["profileUpdated", "guildUpdated"], b.Hub.ReceivedEvents().TakeLast(2));
        Assert.Equal(materials + 100, Materials(profile));
        Assert.Equal(60, Personal(view).GetProperty("contribution").GetInt32());   // 100 − 40
        var shop = Personal(view).GetProperty("shop").Items().ToList();
        Assert.Equal(5, shop.Count);
        Assert.Equal(1, shop.Single(s => s.GetProperty("offerId").GetString() == "shop_dv_s").GetProperty("bought").GetInt32());
        Assert.Equal(0, shop.Single(s => s.GetProperty("offerId").GetString() == "shop_dv_m").GetProperty("bought").GetInt32());

        Assert.Equal([$"guild:shop:{Week()}:shop_dv_s:1"], await ShopTxAsync(b.Id));
        var payload = (await GuildLedgerAsync(api, b.Id)).Single().Payload!;
        using var doc = JsonDocument.Parse(payload);
        Assert.Equal((40, 100, 0), (doc.RootElement.GetProperty("cost").GetInt32(), doc.RootElement.GetProperty("materials").GetInt32(), doc.RootElement.GetProperty("tokens").GetInt32()));
        // Trạng thái chung của bang không đổi (mua chỉ giữ FOR SHARE): revision giữ nguyên, người khác không nhận gì.
        Assert.Equal(revision, (await GuildRowAsync(api, gid))!.Revision);
        Assert.Equal(revision, Hall(view).GetProperty("revision").GetInt64());
        await leader.Hub.ExpectNothingAsync();
        Assert.Equal(60, (await PlayerRowAsync(api, b.Id))!.Contribution);
    }

    [Fact]
    public async Task Mon_cap_cao_hon_cap_bang_403_guildShopLocked_va_mo_khi_bang_du_cap()
    {
        var (leader, buyer, gid) = await BuyerAsync();
        await using var l = leader;
        await using var b = buyer;
        foreach (var (offer, level) in new[] { ("shop_dv_m", 2), ("shop_hl_1", 3), ("shop_dv_l", 4), ("shop_hl_2", 5) })
        {
            var res = ExpectError(await b.PostAsync(Buy(offer)), HttpStatusCode.Forbidden, "guildShopLocked");
            Assert.Equal(offer, Detail(res));
            _ = level;
        }
        Assert.Equal(5000, (await PlayerRowAsync(api, b.Id))!.Contribution);   // không bị trừ
        await b.Hub.ExpectNothingAsync();

        // Đúng ngưỡng xp: cấp 2 (1.000) mở shop_dv_m; cấp 5 (10.000) mở tất cả.
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 999L)));
        ExpectError(await b.PostAsync(Buy("shop_dv_m")), HttpStatusCode.Forbidden, "guildShopLocked");
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 1_000L)));
        await OkAsync(b, HttpMethod.Post, Buy("shop_dv_m"));
        ExpectError(await b.PostAsync(Buy("shop_hl_1")), HttpStatusCode.Forbidden, "guildShopLocked");
        await api.WithDbAsync(db => db.Guilds.Where(g => g.Id == gid).ExecuteUpdateAsync(u => u.SetProperty(g => g.Xp, 10_000L)));
        await OkAsync(b, HttpMethod.Post, Buy("shop_hl_2"));
    }

    [Fact]
    public async Task Mon_la_404_khong_phai_thanh_vien_409_thieu_ch_400_va_het_hang_ngach_409()
    {
        var (leader, buyer, _) = await BuyerAsync(contribution: 39);
        await using var l = leader;
        await using var b = buyer;
        ExpectError(await b.PostAsync(Buy("khong_co")), HttpStatusCode.NotFound, "notFound");
        ExpectError(await b.PostAsync(Buy("shop_dv_s")), HttpStatusCode.BadRequest, "notEnoughContribution");   // 39 < 40
        Assert.Empty(await ShopTxAsync(b.Id));
        Assert.Equal(39, (await PlayerRowAsync(api, b.Id))!.Contribution);
        await b.Hub.ExpectNothingAsync();
        await api.WithDbAsync(db => db.GuildPlayers.Where(p => p.UserId == b.Id).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, 40)));
        await OkAsync(b, HttpMethod.Post, Buy("shop_dv_s"));                                                     // đúng 40: được
        Assert.Equal(0, (await PlayerRowAsync(api, b.Id))!.Contribution);

        await using var outsider = await NewUnlockedAsync(api);
        ExpectError(await outsider.PostAsync(Buy("shop_dv_s")), HttpStatusCode.Conflict, "guildNotMember");
        ExpectError(await outsider.PostAsync(Buy("khong_co")), HttpStatusCode.Conflict, "guildNotMember");
    }

    [Fact]
    public async Task Het_hang_ngach_tuan_7_lan_dv_s_va_1_lan_hl_1_thu_tu_so_giao_dich_1_den_n()
    {
        var (leader, buyer, _) = await BuyerAsync(contribution: 10_000, xp: 3_000);
        await using var l = leader;
        await using var b = buyer;
        for (var i = 0; i < 7; i++) await OkAsync(b, HttpMethod.Post, Buy("shop_dv_s"));
        var res = ExpectError(await b.PostAsync(Buy("shop_dv_s")), HttpStatusCode.Conflict, "guildShopLimit");
        Assert.Equal("shop_dv_s", Detail(res));
        await OkAsync(b, HttpMethod.Post, Buy("shop_hl_1"));
        ExpectError(await b.PostAsync(Buy("shop_hl_1")), HttpStatusCode.Conflict, "guildShopLimit");
        // Hạn mức TỪNG món; món khác vẫn mua được.
        await OkAsync(b, HttpMethod.Post, Buy("shop_dv_m"));
        Assert.Equal(Enumerable.Range(1, 7).Select(n => $"guild:shop:{Week()}:shop_dv_s:{n}")
            .Concat([$"guild:shop:{Week()}:shop_hl_1:1", $"guild:shop:{Week()}:shop_dv_m:1"]), await ShopTxAsync(b.Id));
        var row = await api.WithDbAsync(db => db.GuildShopPurchases.AsNoTracking().SingleAsync(p => p.UserId == b.Id && p.OfferId == "shop_dv_s"));
        Assert.Equal((Week(), (short)7), (row.GameWeek, row.Count));
        Assert.Equal(10_000 - 7 * 40 - 250 - 120, (await PlayerRowAsync(api, b.Id))!.Contribution);
    }

    [Fact]
    public async Task Han_muc_theo_user_di_theo_nguoi_khi_doi_bang_khong_lam_moi()
    {
        var (leader, buyer, _) = await BuyerAsync(contribution: 10_000);
        await using var l = leader;
        await using var b = buyer;
        for (var i = 0; i < 7; i++) await OkAsync(b, HttpMethod.Post, Buy("shop_dv_s"));
        await OkAsync(b, HttpMethod.Post, "/api/guild/leave");
        await ClearCooldownAsync(api, b.Id);
        await using var other = await Player.CreateAsync(api);
        var gid2 = await SeedGuildAsync(api, new SeedMember(other.Id, GuildRoles.Leader));
        await JoinAsync(b, gid2);
        ExpectError(await b.PostAsync(Buy("shop_dv_s")), HttpStatusCode.Conflict, "guildShopLimit");
        Assert.Equal(7, Personal(await ViewAsync(b)).GetProperty("shop").Items().Single(s => s.GetProperty("offerId").GetString() == "shop_dv_s").GetProperty("bought").GetInt32());
    }

    [Fact]
    public async Task Sau_khi_bi_moi_roi_mua_409_guildNotMember_va_CH_giu_nguyen()
    {
        var (leader, buyer, _) = await BuyerAsync(contribution: 500);
        await using var l = leader;
        await using var b = buyer;
        await OkAsync(l, HttpMethod.Post, $"/api/guild/members/{b.Id}/kick");
        ExpectError(await b.PostAsync(Buy("shop_dv_s")), HttpStatusCode.Conflict, "guildNotMember");
        Assert.Equal(500, (await PlayerRowAsync(api, b.Id))!.Contribution);   // CH là của người chơi, giữ nguyên khi rời/bị mời rời
    }

    [Fact]
    public async Task Tran_ca_tuan_o_cap_6_dv_toi_da_2510_hl_3_va_ch_can_1640_khong_mua_vuot_duoc()
    {
        var (leader, buyer, _) = await BuyerAsync(contribution: 5_000, xp: 15_000, materials: 0);
        await using var l = leader;
        await using var b = buyer;
        var cfg = GameContent.Guild;
        var attempts = cfg.Shop.Sum(o => o.WeeklyLimit) + 5;
        foreach (var offer in cfg.Shop)
            for (var i = 0; i < offer.WeeklyLimit + 2; i++)   // cố mua vượt hạn mức mỗi món
            {
                var res = await b.PostAsync(Buy(offer.Id));
                Assert.True(i < offer.WeeklyLimit ? res.Status == HttpStatusCode.Accepted : res.Code == "guildShopLimit", $"{offer.Id} lần {i + 1}: {(int)res.Status} {res.Code}");
            }
        var profile = await b.SyncProfileAsync();
        Assert.Equal(2_510, Materials(profile));                                // đúng trần của bảng 2.12 (cấp 5–6)
        Assert.Equal(3, profile.At("profile", "resources", "tokens").GetInt32());
        Assert.Equal(5_000 - 1_640, (await PlayerRowAsync(api, b.Id))!.Contribution);
        Assert.Equal(cfg.Shop.Sum(o => o.WeeklyLimit), (await ShopTxAsync(b.Id)).Count);
        _ = attempts;
    }

    [Fact]
    public async Task Cap_6_nhieu_nguoi_mua_cung_luc_FOR_SHARE_khong_chan_nhau()
    {
        var players = new List<Player>();
        for (var i = 0; i < 8; i++) players.Add(await NewUnlockedAsync(api));
        try
        {
            var gid = await SeedGuildAsync(api, null, players.Select((p, i) => new SeedMember(p.Id, i == 0 ? GuildRoles.Leader : GuildRoles.Member)).ToList(), xp: 15_000);
            await api.WithDbAsync(db => db.GuildPlayers.Where(p => players.Select(x => x.Id).Contains(p.UserId)).ExecuteUpdateAsync(u => u.SetProperty(p => p.Contribution, 1000)));
            var revision = (await GuildRowAsync(api, gid))!.Revision;
            var results = await Task.WhenAll(players.Select(p => p.PostAsync(Buy("shop_dv_s"))));
            Assert.All(results, r => Assert.Equal(HttpStatusCode.Accepted, r.Status));
            Assert.Equal(revision, (await GuildRowAsync(api, gid))!.Revision);   // mua không đổi trạng thái chung
            foreach (var p in players) Assert.Equal(960, (await PlayerRowAsync(api, p.Id))!.Contribution);
        }
        finally { foreach (var p in players) await p.DisposeAsync(); }
    }
}

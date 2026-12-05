using System.Net;
using System.Text.Json;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Tests.Infrastructure;
using static TramCongHuong.Api.Tests.Infrastructure.GuildKit;
using static TramCongHuong.Api.Tests.Infrastructure.Player;

namespace TramCongHuong.Api.Tests;

/// <summary>Ai nhận đẩy `guildUpdated` (docs/DAC-TA-BANG-HOI.md 4.5, 7.2 `GuildPushTests`) và quy tắc tăng revision (4.4).</summary>
[Collection(ApiCollection.Name)]
public sealed class GuildPushTests(ApiFixture api)
{
    private sealed record Trio(Player Leader, Player Member, Player Outsider, Guid GuildId) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync()
        {
            await Leader.DisposeAsync();
            await Member.DisposeAsync();
            await Outsider.DisposeAsync();
        }
    }

    private async Task<Trio> NewTrioAsync()
    {
        var leader = await NewUnlockedAsync(api);
        var member = await NewUnlockedAsync(api);
        var outsider = await NewUnlockedAsync(api);
        var gid = await SeedGuildAsync(api, new SeedMember(leader.Id, GuildRoles.Leader), new SeedMember(member.Id));
        return new Trio(leader, member, outsider, gid);
    }

    private static long Rev(JsonElement view) => Hall(view).GetProperty("revision").GetInt64();
    private static long PRev(JsonElement view) => Personal(view).GetProperty("revision").GetInt64();

    [Fact]
    public async Task Gop_quy_thanh_vien_khac_nhan_guildUpdated_revision_tang_nguoi_ngoai_khong_nhan_gi()
    {
        await using var t = await NewTrioAsync();
        await t.Leader.DrainAsync();
        await t.Outsider.DrainAsync();
        var before = Rev(await ViewAsync(t.Leader));
        await t.Leader.DrainAsync();

        await DonateAsync(t.Member, "small");
        var pushed = await t.Leader.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(before + 1, Rev(pushed));
        Assert.Equal(10, Hall(pushed).GetProperty("xp").GetInt64());
        Assert.Equal("leader", Personal(pushed).GetProperty("role").GetString());
        // View đẩy cho người khác KHÔNG chứa dữ liệu cá nhân của người góp.
        Assert.Equal(0, Personal(pushed).GetProperty("contribution").GetInt32());
        Assert.Equal(JsonValueKind.Null, Personal(pushed).At("today", "donationTier").ValueKind);
        Assert.True(MemberOf(pushed, t.Member.Id).GetProperty("donatedToday").GetBoolean());
        await t.Leader.Hub.ExpectNoneAsync("profileUpdated");   // hồ sơ của người khác không bị đẩy
        await t.Outsider.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Moi_roi_nan_nhan_nhan_view_hall_null_thanh_vien_con_lai_nhan_view_va_revision_ca_nhan_tang()
    {
        await using var t = await NewTrioAsync();
        await using var third = await NewUnlockedAsync(api);
        await api.WithDbAsync(async db =>
        {
            db.GuildMembers.Add(new GuildMemberEntity { UserId = third.Id, GuildId = t.GuildId, Role = GuildRoles.Member, JoinedAt = DateTime.UtcNow, LastActiveAt = DateTime.UtcNow });
            var g = await db.Guilds.FindAsync(t.GuildId);
            g!.MemberCount++;
            await db.SaveChangesAsync();
        });
        var victimBefore = PRev(await ViewAsync(t.Member));
        await t.Leader.DrainAsync();
        await third.DrainAsync();

        await t.Leader.AcceptAsync(t.Leader.PostAsync($"/api/guild/members/{t.Member.Id}/kick"));
        var victim = await t.Member.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(JsonValueKind.Null, victim.GetProperty("hall").ValueKind);
        Assert.Equal(JsonValueKind.Null, Personal(victim).GetProperty("guildId").ValueKind);
        Assert.NotEqual(JsonValueKind.Null, Personal(victim).GetProperty("joinCooldownUntil").ValueKind);
        Assert.Equal(victimBefore + 1, PRev(victim));   // mục tiêu của kick: phần cá nhân đổi

        var others = await third.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(2, Hall(others).GetProperty("memberCount").GetInt32());
        Assert.Equal("kicked", Hall(others).At("log", 0, "kind").GetString());
        var caller = await t.Leader.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(2, Hall(caller).GetProperty("memberCount").GetInt32());
        await t.Outsider.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Phong_thoi_chuc_trao_quyen_day_cho_muc_tieu_va_ca_bang_va_tang_revision_ca_nhan_dung_nguoi()
    {
        await using var t = await NewTrioAsync();
        await t.Leader.DrainAsync();
        var leaderBefore = PRev(await ViewAsync(t.Leader));
        var memberBefore = PRev(await ViewAsync(t.Member));
        var outsiderBefore = PRev(await ViewAsync(t.Outsider));
        await t.Leader.DrainAsync();
        await t.Member.DrainAsync();

        await t.Leader.AcceptAsync(t.Leader.PostAsync($"/api/guild/members/{t.Member.Id}/promote"));
        var asTarget = await t.Member.Hub.WaitForAsync("guildUpdated");
        Assert.Equal("officer", Personal(asTarget).GetProperty("role").GetString());
        Assert.Equal(memberBefore + 1, PRev(asTarget));
        var asCaller = await t.Leader.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(leaderBefore, PRev(asCaller));   // phong không đổi phần cá nhân của người phong
        Assert.Equal("officer", MemberOf(asCaller, t.Member.Id).GetProperty("role").GetString());
        await t.Outsider.Hub.ExpectNothingAsync();

        await t.Leader.AcceptAsync(t.Leader.PostAsync($"/api/guild/members/{t.Member.Id}/transfer"));
        var newLeader = await t.Member.Hub.WaitForAsync("guildUpdated", v => Personal(v).GetProperty("role").GetString() == "leader");
        Assert.Equal(memberBefore + 2, PRev(newLeader));
        var oldLeader = await t.Leader.Hub.WaitForAsync("guildUpdated", v => Personal(v).GetProperty("role").GetString() == "officer");
        Assert.Equal(leaderBefore + 1, PRev(oldLeader));   // người trao quyền: phần cá nhân đổi (vai trò)
        Assert.Equal(outsiderBefore, PRev(await ViewAsync(t.Outsider)));
    }

    [Fact]
    public async Task Vao_bang_thanh_vien_cu_nhan_view_nguoi_ngoai_khong_nhan_va_giai_tan_chi_nguoi_goi_nhan()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var joiner = await NewUnlockedAsync(api);
        await using var outsider = await NewUnlockedAsync(api);
        var view = await CreateAsync(leader);
        await leader.DrainAsync();
        await outsider.DrainAsync();

        await JoinAsync(joiner, GuildIdOf(view));
        var pushed = await leader.Hub.WaitForAsync("guildUpdated");
        Assert.Equal(2, Hall(pushed).GetProperty("memberCount").GetInt32());
        await outsider.Hub.ExpectNothingAsync();

        await OkAsync(joiner, HttpMethod.Post, "/api/guild/leave");
        await leader.Hub.WaitForAsync("guildUpdated");
        await leader.DrainAsync();
        await OkAsync(leader, HttpMethod.Post, "/api/guild/disband", new { confirm = true });
        await joiner.Hub.ExpectNoneAsync("guildUpdated");   // đã rời từ trước: không còn nhận gì
        await outsider.Hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Lap_bang_chi_nguoi_goi_nhan_va_guildSync_khong_tang_revision()
    {
        await using var leader = await NewUnlockedAsync(api);
        await using var bystander = await NewUnlockedAsync(api);
        await bystander.DrainAsync();
        var view = await CreateAsync(leader);
        await bystander.Hub.ExpectNothingAsync();
        var rev = PRev(view);
        Assert.Equal(rev, PRev(await ViewAsync(leader)));
        Assert.Equal(rev, PRev(await ViewAsync(leader)));
        Assert.Equal(2, rev);   // dòng người chơi tạo lúc lập (revision 1) rồi tăng 1 khi lập
    }

    [Fact]
    public async Task Lenh_bi_tu_choi_khong_day_gi_cho_ai()
    {
        await using var t = await NewTrioAsync();
        await t.Leader.DrainAsync();
        await t.Member.DrainAsync();
        ExpectError(await t.Member.PatchAsync("/api/guild/settings", new { open = false }), HttpStatusCode.Forbidden, "guildForbidden");
        ExpectError(await t.Outsider.PostAsync("/api/guild/donate", new { tier = "small" }), HttpStatusCode.Conflict, "guildNotMember");
        await t.Leader.Hub.ExpectNothingAsync();
        await t.Member.Hub.ExpectNothingAsync();
        await t.Outsider.Hub.ExpectNothingAsync();
    }
}

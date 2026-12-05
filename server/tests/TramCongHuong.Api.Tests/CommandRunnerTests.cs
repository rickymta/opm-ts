using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Tests.Infrastructure;

namespace TramCongHuong.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class CommandRunnerTests(ApiFixture api)
{
    private async Task<IResult> RunAsync(Guid userId, Func<CommandContext, CancellationToken, Task> handler)
    {
        await using var scope = api.Factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<CommandRunner>().RunAsync(userId, handler, CancellationToken.None);
    }

    private static void AddRows(CommandContext ctx, string tx)
    {
        ctx.Db.RewardLedger.Add(new RewardLedgerEntity { UserId = ctx.UserId, TxId = tx, CreatedAt = ctx.Now });
        ctx.Db.Battles.Add(new BattleEntity
        {
            Id = Guid.NewGuid(), UserId = ctx.UserId, Mode = "stage", ContentId = "z1s1", RunId = "r1",
            Status = BattleStatus.Active, State = "{}", CreatedAt = ctx.Now, UpdatedAt = ctx.Now,
        });
    }

    private Task<(int Ledger, int Battles)> CountAsync(Guid userId) => api.WithDbAsync(async db =>
        (await db.RewardLedger.CountAsync(x => x.UserId == userId), await db.Battles.CountAsync(x => x.UserId == userId)));

    [Fact]
    public async Task Thanh_cong_tra_202_luu_du_lieu_va_day_hub()
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        using var _ = user;
        await using var __ = hub;

        var result = await RunAsync(user.Id, (ctx, _) =>
        {
            AddRows(ctx, "tx-ok");
            ctx.Push("profileUpdated", new { marker = "ok" });
            return Task.CompletedTask;
        });

        Assert.Equal(202, Assert.IsAssignableFrom<IStatusCodeHttpResult>(result).StatusCode);
        Assert.Equal(new CommandAccepted(true), Assert.IsAssignableFrom<IValueHttpResult>(result).Value);
        Assert.Equal((1, 1), await CountAsync(user.Id));
        var msg = await hub.WaitForAsync("profileUpdated");
        Assert.Equal("ok", msg.GetProperty("marker").GetString());
    }

    [Fact]
    public async Task Bi_tu_choi_thi_rollback_va_khong_day_hub()
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        using var _ = user;
        await using var __ = hub;

        var ex = await Assert.ThrowsAsync<ApiException>(() => RunAsync(user.Id, (ctx, _) =>
        {
            AddRows(ctx, "tx-reject");
            ctx.Push("profileUpdated", new { marker = "khong" });
            throw new ApiException(ApiErrorCode.NotOwned);
        }));

        Assert.Equal(ApiErrorCode.NotOwned, ex.Error.Code);
        Assert.Equal((0, 0), await CountAsync(user.Id));
        await hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Loi_luu_tra_saveFailed_khong_doi_nua_voi_va_khong_day_hub()
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        using var _ = user;
        await using var __ = hub;

        var ex = await Assert.ThrowsAsync<ApiException>(() => RunAsync(user.Id, (ctx, _) =>
        {
            ctx.Db.RewardLedger.Add(new RewardLedgerEntity { UserId = ctx.UserId, TxId = "trung", CreatedAt = ctx.Now });
            ctx.Db.RewardLedger.Add(new RewardLedgerEntity { UserId = ctx.UserId, TxId = "trung", CreatedAt = ctx.Now });
            ctx.Db.Battles.Add(new BattleEntity
            {
                Id = Guid.NewGuid(), UserId = ctx.UserId, Mode = "stage", ContentId = "z1s1", RunId = "r1",
                Status = BattleStatus.Active, State = "{}", CreatedAt = ctx.Now, UpdatedAt = ctx.Now,
            });
            ctx.Push("profileUpdated", new { marker = "khong" });
            return Task.CompletedTask;
        }));

        Assert.Equal(ApiErrorCode.SaveFailed, ex.Error.Code);
        Assert.Equal(500, ex.StatusCode);
        Assert.Equal((0, 0), await CountAsync(user.Id));
        await hub.ExpectNothingAsync();
    }

    [Fact]
    public async Task Thu_tu_gui_dung_thu_tu_push()
    {
        var (user, hub) = await api.RegisterAndConnectAsync();
        using var _ = user;
        await using var __ = hub;

        await RunAsync(user.Id, (ctx, _) =>
        {
            ctx.Push("battleUpdated", new { n = 1 });
            ctx.Push("battleEnded", new { n = 2 });
            ctx.Push("profileUpdated", new { n = 3 });
            return Task.CompletedTask;
        });

        await hub.WaitForAsync("battleUpdated");
        await hub.WaitForAsync("battleEnded");
        await hub.WaitForAsync("profileUpdated");
        Assert.Equal(["battleUpdated", "battleEnded", "profileUpdated"], hub.ReceivedEvents());
    }

    [Fact]
    public async Task Tuan_tu_theo_user_khong_bao_gio_chay_chong()
    {
        using var user = await api.RegisterAsync();
        int current = 0, max = 0;

        Func<CommandContext, CancellationToken, Task> handler = async (_, _) =>
        {
            var now = Interlocked.Increment(ref current);
            int seen;
            while ((seen = Volatile.Read(ref max)) < now && Interlocked.CompareExchange(ref max, now, seen) != seen) { }
            await Task.Delay(150);
            Interlocked.Decrement(ref current);
        };

        await Task.WhenAll(Task.Run(() => RunAsync(user.Id, handler)), Task.Run(() => RunAsync(user.Id, handler)));
        Assert.Equal(1, max);
        Assert.Equal(0, current);
    }

    [Fact]
    public async Task User_khong_ton_tai_tra_Unauthorized()
    {
        var ex = await Assert.ThrowsAsync<ApiException>(() => RunAsync(Guid.NewGuid(), (_, _) => Task.CompletedTask));
        Assert.Equal(ApiErrorCode.Unauthorized, ex.Error.Code);
    }
}

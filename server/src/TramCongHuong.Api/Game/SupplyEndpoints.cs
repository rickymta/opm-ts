using Microsoft.EntityFrameworkCore;
using TramCongHuong.Api.Commands;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Game;

/// <summary>Trạm Tiếp Tế: nhận kho Đồng Vàng + mở rương hằng ngày. Lệnh không có tham số; kết quả chỉ phụ thuộc hồ sơ + giờ server.</summary>
public static class SupplyEndpoints
{
    public static void MapSupplyEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        api.MapPost("/supply/collect", (HttpContext http, CommandRunner runner) => Run(http, runner, Supply.Collect));
        api.MapPost("/supply/daily", (HttpContext http, CommandRunner runner) => Run(http, runner, Supply.ClaimDaily));
    }

    private static async Task<Profile> ReconcileAsync(GameSession s, Profile profile, CancellationToken ct)
    {
        var top = await s.Db.RewardLedger.AsNoTracking().Where(l => l.UserId == s.UserId && l.TxId.StartsWith("supply:collect:"))
            .OrderByDescending(l => l.TxId.Length).ThenByDescending(l => l.TxId).Select(l => l.TxId).Take(1).ToListAsync(ct);
        var day = GameCalendar.GameDay(s.Now);
        var dailyTx = "supply:daily:" + day;
        var dailyDone = await s.Db.RewardLedger.AsNoTracking().AnyAsync(l => l.UserId == s.UserId && l.TxId == dailyTx, ct);
        return Supply.ReconcileWithLedger(profile, Supply.MaxCollectTx(top), dailyDone ? day : null);
    }

    private static Task<IResult> Run(HttpContext http, CommandRunner runner, Func<Profile, DateTime, SupplyGrant> command) =>
        runner.RunGameAsync(http, async (s, ct) =>
        {
            var loaded = await s.ProfileAsync(ct);
            // Sổ thưởng là sự thật cuối: hồ sơ bị đặt lại/khôi phục không được làm tx kế tiếp trùng dòng sổ cũ (→ 500 saveFailed mãi mãi).
            var profile = await ReconcileAsync(s, loaded, ct);
            var r = command(profile, s.Now);
            s.SaveProfile(r.Profile, granted: [r.Granted]);
            var battle = await s.ActiveBattleAsync(ct);
            s.PushProfile(r.Profile, battle?.Id.ToString());
        });
}

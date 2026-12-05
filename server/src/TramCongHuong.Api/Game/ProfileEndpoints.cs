using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Guild;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Game;

namespace TramCongHuong.Api.Game;

/// <summary>Phiên + các lệnh hồ sơ. Mỗi lệnh thành công đẩy `profileUpdated`.</summary>
public static class ProfileEndpoints
{
    public static void MapProfileEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        // Client gọi ngay sau khi nối (hoặc nối lại) hub: nhận lại hồ sơ và, nếu có, trận đang dở.
        api.MapPost("/session/sync", (HttpContext http, CommandRunner runner, IGuildTextFilter filter) => runner.RunGameAsync(http, async (s, ct) =>
        {
            var profile = await s.ProfileAsync(ct);
            var battle = await s.ActiveBattleAsync(ct);
            var state = battle is null ? null : BattleFlow.ReadStateOrAbandon(s, battle);
            s.PushProfile(profile, state is null ? null : battle!.Id.ToString());
            if (state is not null)
                s.Ctx.Push(HubEvents.BattleUpdated, BattleFlow.Update(battle!, baseSeq: battle!.Seq, events: [], state));
            // Bang Hội: luôn đẩy thêm `guildUpdated` của người gọi (kể cả khi chưa vào bang) + làm mới last_active_at.
            await GuildCommands.SessionSyncAsync(new GuildCtx(s, filter), ct);
        }));

        api.MapPost("/roster/{heroId}/level-up", (string heroId, HttpContext http, CommandRunner runner) =>
            ChangeProfile(http, runner, p => Roster.LevelUp(p, heroId)));

        api.MapPut("/formations/{kind}", (string kind, SetFormationRequest? req, HttpContext http, CommandRunner runner) =>
        {
            var formation = ParseKind(kind);
            if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
            if (req.Slots is not { } slots) throw new ApiException(ApiErrorCode.Validation, "slots");
            return ChangeProfile(http, runner, p => Formation.Set(p, formation, slots));
        });

        api.MapPut("/policies/{kind}", (string kind, SetPolicyRequest? req, HttpContext http, CommandRunner runner) =>
        {
            var formation = ParseKind(kind);
            if (req?.Policy is not { } policy) throw new ApiException(ApiErrorCode.Validation, "policy");
            return ChangeProfile(http, runner, p => Formation.SetPolicy(p, formation, policy));
        });

        api.MapPost("/contracts/{contractId}/sign", (string contractId, HttpContext http, CommandRunner runner) =>
            ChangeProfile(http, runner, p => Roster.SignContract(p, contractId)));

        api.MapPatch("/settings", (SettingsPatch? patch, HttpContext http, CommandRunner runner) =>
        {
            if (patch is null) throw new ApiException(ApiErrorCode.Validation, "body");
            if (patch.Volume is { } volume && !(volume >= 0 && volume <= 1))
                throw new ApiException(ApiErrorCode.Validation, "volume");
            return ChangeProfile(http, runner, p => ProfileCommands.ApplySettings(p, patch));
        });

        // ── Phần mở đầu tân thủ: common → (chọn phe) → mentor → done. Lệnh idempotent; lệnh không đổi gì vẫn 202 + profileUpdated.
        api.MapPost("/onboarding/common-seen", (HttpContext http, CommandRunner runner) => ChangeProfile(http, runner, Onboarding.CommonSeen));
        api.MapPost("/onboarding/faction", (ChooseFactionRequest? req, HttpContext http, CommandRunner runner) =>
        {
            if (req is null) throw new ApiException(ApiErrorCode.Validation, "body");
            if (req.Faction is not { } faction) throw new ApiException(ApiErrorCode.Validation, "faction");
            return ChangeProfile(http, runner, p => Onboarding.ChooseFaction(p, faction));
        });
        api.MapPost("/onboarding/mentor-seen", (HttpContext http, CommandRunner runner) => ChangeProfile(http, runner, Onboarding.MentorSeen));

        api.MapPost("/tutorial/reward-seen", (HttpContext http, CommandRunner runner) => ChangeProfile(http, runner, Tutorial.RewardSeen));
        api.MapPost("/tutorial/skip", (HttpContext http, CommandRunner runner) => ChangeProfile(http, runner, Tutorial.Skip));
        api.MapPost("/profile/ending-seen", (HttpContext http, CommandRunner runner) => ChangeProfile(http, runner, ProfileCommands.EndingSeen));

        api.MapPost("/profile/reset", (ResetProfileRequest? req, HttpContext http, CommandRunner runner) =>
        {
            if (req?.Confirm != true) throw new ApiException(ApiErrorCode.ConfirmRequired);
            return runner.RunGameAsync(http, async (s, ct) =>
            {
                var profile = await s.ProfileAsync(ct);
                // Bỏ trận dở (không ghi nhận kết quả) và xoá sổ thưởng: hồ sơ mới bắt đầu lại từ đầu.
                if (await s.ActiveBattleAsync(ct) is { } battle) BattleFlow.Abandon(s, battle);
                await s.ClearLedgerAsync(ct);
                var next = ProfileCommands.Reset(profile);
                s.SaveProfile(next);
                s.PushProfile(next, activeBattleId: null);
            });
        });
    }

    /// <summary>Lệnh hồ sơ thuần: đọc → áp hàm miền (ném GameException để từ chối) → ghi (nếu có đổi) → đẩy `profileUpdated`.</summary>
    private static Task<IResult> ChangeProfile(HttpContext http, CommandRunner runner, Func<Profile, Profile> change) =>
        runner.RunGameAsync(http, async (s, ct) =>
        {
            var profile = await s.ProfileAsync(ct);
            var next = change(profile);
            // Hàm miền trả lại CHÍNH hồ sơ đầu vào khi lệnh không đổi gì (lệnh idempotent gửi lại): không ghi DB, vẫn đẩy.
            if (!ReferenceEquals(next, profile)) s.SaveProfile(next);
            var battle = await s.ActiveBattleAsync(ct);
            s.PushProfile(next, battle?.Id.ToString());
        });

    private static FormationKind ParseKind(string kind) => kind switch
    {
        "campaign" => FormationKind.Campaign,
        "arena" => FormationKind.Arena,
        _ => throw new ApiException(ApiErrorCode.NotFound),
    };
}

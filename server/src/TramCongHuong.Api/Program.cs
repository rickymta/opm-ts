using System.Net;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using TramCongHuong.Api.Auth;
using TramCongHuong.Api.Commands;
using TramCongHuong.Api.Data;
using TramCongHuong.Api.Game;
using TramCongHuong.Api.Guild;
using TramCongHuong.Api.Infrastructure;
using TramCongHuong.Api.Realtime;
using TramCongHuong.Engine;
using TramCongHuong.Game;

var builder = WebApplication.CreateBuilder(args);

// URL request (có thể mang `access_token` của hub trong query) không được vào log.
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics", LogLevel.Warning);

builder.Services.AddSingleton(TimeProvider.System);

// ── JSON: một cấu hình duy nhất (EngineJson) cho HTTP lẫn SignalR ───────────────────
builder.Services.ConfigureHttpJsonOptions(o => EngineJson.Apply(o.SerializerOptions));
// Body sai định dạng → ném BadHttpRequestException ở mọi môi trường để middleware trả `validation`.
builder.Services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);

// ── Lưu trữ ─────────────────────────────────────────────────────────────────────────
builder.Services.AddDbContext<GameDbContext>((sp, o) =>
{
    var cs = sp.GetRequiredService<IConfiguration>().GetConnectionString("Default");
    if (string.IsNullOrWhiteSpace(cs))
        throw new InvalidOperationException("ConnectionStrings:Default chưa cấu hình.");
    o.UseNpgsql(cs);
    // Điểm móc cho kiểm thử (vd. giả lập lỗi lưu); bản chạy thật không đăng ký interceptor nào.
    o.AddInterceptors(sp.GetServices<IInterceptor>());
});

// ── Tài khoản: JWT HS256 ────────────────────────────────────────────────────────────
builder.Services.AddOptions<JwtOptions>().BindConfiguration(JwtOptions.Section).ValidateOnStart();
builder.Services.AddSingleton<IValidateOptions<JwtOptions>, JwtOptionsValidator>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((o, jwt) =>
    {
        o.MapInboundClaims = true; // `sub` → ClaimTypes.NameIdentifier (SignalR định tuyến theo claim này)
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Value.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Value.Audience,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = jwt.Value.SigningKey(),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromSeconds(30),
        };
        o.Events = new JwtBearerEvents
        {
            // Trình duyệt không gửi được header Authorization cho WebSocket: SignalR đưa token vào query.
            OnMessageReceived = ctx =>
            {
                if (ctx.HttpContext.Request.Path.StartsWithSegments(GameHub.Path))
                {
                    var token = ctx.Request.Query["access_token"].ToString();
                    if (!string.IsNullOrEmpty(token)) ctx.Token = token;
                }
                return Task.CompletedTask;
            },
        };
    });
builder.Services.AddAuthorization();

// ── IP thật của client sau reverse proxy ────────────────────────────────────────────
// Chỉ tin `X-Forwarded-For` khi request đến TỪ proxy tin cậy: mặc định chỉ loopback (vd. proxy Vite / nginx cùng máy);
// thêm proxy khác bằng `ForwardedHeaders:KnownProxies` (IP) hoặc `ForwardedHeaders:KnownNetworks` (CIDR).
builder.Services.AddOptions<ForwardedHeadersOptions>().Configure<IConfiguration>((o, config) =>
{
    var cfg = config.GetSection("ForwardedHeaders");
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.ForwardLimit = Math.Max(1, cfg.GetValue("ForwardLimit", 1));
    foreach (var proxy in cfg.GetSection("KnownProxies").Get<string[]>() ?? [])
        o.KnownProxies.Add(IPAddress.Parse(proxy));
    foreach (var network in cfg.GetSection("KnownNetworks").Get<string[]>() ?? [])
        o.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
});

// ── Giới hạn tần suất /api/auth/* (theo IP thật) + đăng nhập theo tài khoản ─────────
builder.Services.AddSingleton<LoginThrottle>();
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = async (ctx, _) =>
        await ApiErrors.WriteAsync(ctx.HttpContext, new ApiError { Code = ApiErrorCode.RateLimited });
    o.AddPolicy(AuthEndpoints.RateLimitPolicy, http =>
    {
        var cfg = http.RequestServices.GetRequiredService<IConfiguration>().GetSection("RateLimit");
        var permit = Math.Max(1, cfg.GetValue("AuthPermitPerMinute", 20));
        return RateLimitPartition.GetFixedWindowLimiter(
            http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    });
});

// ── SignalR + khung xử lý lệnh + nội dung ───────────────────────────────────────────
builder.Services.AddSignalR().AddJsonProtocol(o => EngineJson.Apply(o.PayloadSerializerOptions));
builder.Services.AddSingleton<IGamePusher, GamePusher>();
builder.Services.AddOptions<HubOutboxOptions>().BindConfiguration(HubOutboxOptions.Section);
builder.Services.AddSingleton<HubOutbox>();
builder.Services.AddSingleton<UserLocks>();
builder.Services.AddScoped<CommandRunner>();
builder.Services.AddSingleton<ContentCatalogProvider>();
builder.Services.AddSingleton<IProfileReader, ProfileReader>();
builder.Services.AddSingleton<GuildThrottle>();
builder.Services.AddSingleton<IGuildTextFilter, ConfiguredGuildTextFilter>();

// ── Đồng hồ thử nghiệm E2E (chỉ Development/Testing; mặc định tắt, route không tồn tại) ──
builder.Services.AddOptions<TestClockOptions>().BindConfiguration(TestClockOptions.Section).ValidateOnStart();
builder.Services.AddSingleton<IValidateOptions<TestClockOptions>, TestClockOptionsValidator>();
builder.Services.AddSingleton<IGameClock, GameClock>();
builder.Services.AddSingleton<ITestClockOffsets>(sp =>
    sp.GetRequiredService<IOptions<TestClockOptions>>().Value.Enabled ? new InMemoryTestClockOffsets() : new NoTestClockOffsets());

var app = builder.Build();

// Đọc `.Value` ở đây (trước khi chạm DB): cấu hình TestClock sai môi trường ném OptionsValidationException ngay.
var testClockEnabled = app.Services.GetRequiredService<IOptions<TestClockOptions>>().Value.Enabled;
if (testClockEnabled)
    app.Logger.LogWarning("TestClock đang BẬT: POST /api/test/clock/advance cho phép lệch giờ theo từng người chơi (chỉ Development/Testing).");

if (app.Configuration.GetValue("Database:MigrateOnStartup", true))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<GameDbContext>().Database.MigrateAsync();
}

// Thứ tự: IP thật từ proxy tin cậy → bắt ngoại lệ → điền thân ApiError cho phản hồi rỗng 4xx/5xx → định tuyến → giới hạn → xác thực.
app.UseForwardedHeaders();
app.UseMiddleware<ApiExceptionMiddleware>();
app.UseStatusCodePages(ctx => ApiErrors.WriteAsync(ctx.HttpContext, ctx.HttpContext.Response.StatusCode,
    ApiErrors.ForStatus(ctx.HttpContext.Response.StatusCode)));
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", () => Results.Json(new { ok = true })).AllowAnonymous();
app.MapAuthEndpoints();
app.MapContentEndpoints();
app.MapProfileEndpoints();
app.MapSupplyEndpoints();
app.MapBattleEndpoints();
app.MapGuildEndpoints();
if (testClockEnabled) app.MapTestClockEndpoints();
app.MapHub<GameHub>(GameHub.Path);

app.Run();

/// <summary>Để `WebApplicationFactory&lt;Program&gt;` trong test tham chiếu được.</summary>
public partial class Program;

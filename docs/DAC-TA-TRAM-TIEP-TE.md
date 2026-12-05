# Đặc tả tính năng — Trạm Tiếp Tế

> Phạm vi: nghiệp vụ + hợp đồng kỹ thuật của Trạm Tiếp Tế trên server (.NET 10 + PostgreSQL) và client (React + TS).
> **Trạng thái: đã làm.** Tài liệu mô tả bản ĐÃ CÀI ĐẶT; mã là chuẩn — chỗ nào tài liệu lệch mã thì sửa tài liệu.
> Mọi số, tên kiểu, endpoint, mã lỗi, `data-testid`, khoá i18n, khoá cấu hình, tên test dưới đây đã đối chiếu với mã.
> Trích dẫn mã theo dạng `tệp:dòng` (theo mã ngày 2026-12-02; dòng chỉ để định hướng).

Mục lục: Khác với bản đặc tả ban đầu · 0. Nền tảng thời gian dùng chung · 1. Mục tiêu và phạm vi · 2. Luật nghiệp vụ · 3. Mô hình dữ liệu · 4. API · 5. Client · 6. Giao diện (cảnh) · 7. Kiểm thử · 8. Kế hoạch thực hiện (đã làm)

---

## Khác với bản đặc tả ban đầu

Mỗi dòng: thay đổi so với bản kế hoạch — lý do.

1. **TestClock tắt mặc định cả ở Development** (`appsettings.Development.json`: `"TestClock": { "Enabled": false }`); bật tường minh bằng biến môi trường `TestClock__Enabled=true` (E2E đặt sẵn trong `playwright.config.ts`), vẫn bị từ chối khởi động ngoài Development/Testing — độ lệch chỉ nằm trong bộ nhớ, bật mặc định sẽ để lại dữ liệu "ở tương lai" sau mỗi lần khởi động lại.
2. **"Bây giờ" của lệnh lấy qua `IGameClock.NowFor(userId)`** (`GameClock` = `TimeProvider` + độ lệch thử của chính người đó); `CommandRunner` nhận `IGameClock` thay vì `ITestClockOffsets`, và `CommandContext.Clock` cho phép hỏi giờ của người chơi khác — dùng chung với Bang Hội (phụ lục 0.B của `DAC-TA-BANG-HOI.md`).
3. **Lệnh nhận/mở rương đối chiếu sổ thưởng trước khi chạy** (`SupplyEndpoints.ReconcileAsync` → `Supply.ReconcileWithLedger`, `Supply.MaxCollectTx`): nâng `collectCount`/`lastDailyDay` theo `reward_ledger` — khối `supply` bị mất/cũ hơn sổ không còn làm tx kế tiếp trùng dòng sổ (500 `saveFailed` mãi mãi).
4. **Lỗi trả thân `ApiError` chuẩn** (`code`, `detail`; không có trường riêng của trạm) — giống mọi lệnh khác, test 7.2 kiểm tập trường.
5. **`serverClock` giữ mẫu tốt nhất trong cửa sổ 3 phút và nhận ngay bước nhảy > 5 s** (thay vì ghi đè độ lệch mỗi lần nhận) — nhiễu độ trễ mạng không làm đồng hồ hiển thị nhảy lùi, còn tua đồng hồ thử/đổi giờ thật vẫn được nhận ngay.
6. **Client chịu được khối thiếu**: helper `logic.ts` là hàm toàn phần (`MaybeSupply`, `supplyOf`), sảnh hiện toà/ô khoá "Chưa sẵn sàng" (`app.featureUnavailable`); thêm cổng tương thích `src/state/compat.ts` chặn dựng game khi máy chủ thiếu `derived.supply`/`serverNow`/`profile.supply`/`balance.supply` — máy chủ cũ hơn client không làm vỡ giao diện.
7. **Ví dụ "Giữ phần lẻ" (7.2) sửa lệch một phút**: sau khi nhận 37 còn dư 2 phút (0,5 đơn vị), nên +2 phút đã đủ 1 đơn vị; kịch bản đúng là +1 phút → 409 `supplyEmpty`, +1 phút nữa → +1.
8. **`supply-meter` là phần tử `role="meter"` riêng** (cảnh: `div.st-meter`; màn đáp ứng: `div.meter__track` có `.meter__fill`), không dùng component `Meter` — để testid và thuộc tính `aria-value*` nằm trên cùng một phần tử ở cả hai bản.
9. **Màn đáp ứng**: khối khoá là `Notice tone="signal" role="note"`; `supply-full-at` là `span` bọc `IconTag`; nút nhận chỉ đặt `aria-disabled` khi không nhận được và không bận — theo bộ thành phần sẵn có của màn đáp ứng.
10. **Cửa sổ khoá của cảnh** là `.st-window.sp-locked` rộng 640, `left: 1230px` (giữa vùng B + C), tranh kho vẫn hiện (cửa đóng, xích, ổ khoá) — không che tranh, bố cục giữ nguyên khi mở khoá.
11. **Rương SVG 136 × 119** (viewBox 160 × 140); nắp mở tĩnh (`−35°`) khi đã nhận, tia sáng bùng 900 ms khi vừa mở — vừa khung giấy cao 230–330.
12. **Ô lối vào ở sảnh dọc là `<li>` thứ 5** (ô Bang Hội là thứ 6, sau nó); khi khoá có thêm thẻ `hub.stage.closed` — Bang Hội gộp sau.
13. **Hồ sơ vẫn là v4**: Bang Hội không nâng phiên bản hồ sơ, nên không xảy ra đụng số phiên bản dự phòng ở 3.2.
14. **Test client của controller chỉ kiểm trạng thái tĩnh** (`renderToString`); phần theo hiệu ứng (lượng đã nhận từ chênh lệch, xử lý lỗi) kiểm qua helper thuần `collectGain`/`dailyGain`/`failureAction` trong `logic.test.ts`; không có test riêng cho sảnh — controller dùng hook, môi trường Vitest không có DOM.
15. **E2E là một test có `test.step`**, bước "tải lại" chạy ngay sau bước 3, nhánh cảnh/màn đáp ứng chọn theo `isStageMode(page)` — giữ một tài khoản xuyên suốt, giảm thời gian chạy.

---

## 0. Nền tảng thời gian dùng chung

> **Đã làm**, dùng chung với Bang Hội. Bang Hội thêm `IGameClock` (phụ lục 0.B của `DAC-TA-BANG-HOI.md`), Trạm Tiếp Tế dùng lại (0.6).

### 0.1 Ngày game — `GameCalendar` (thư viện thuần `TramCongHuong.Game`)

Ngày game sang ngày lúc **05:00 Asia/Ho_Chi_Minh** (UTC+7, không DST), tức `gameDay(utcNow) = ngày của (utcNow + 7h − 5h)` = ngày của `(utcNow + 120 phút)`, định dạng `yyyy-MM-dd`. `gameWeek(utcNow)` = mã tuần ISO-8601 (`yyyy-'W'ww`, tuần bắt đầu thứ Hai, năm là **năm ISO**) của cùng ngày đã dịch. Độ dịch nằm ở cấu hình `Balance` (`DailyResetUtcOffsetMinutes = 120`) và có trong catalog.

```csharp
// server/src/TramCongHuong.Game/GameCalendar.cs
public static class GameCalendar
{
    public const string UtcFormat = "yyyy-MM-dd'T'HH:mm:ss.fff'Z'";
    public static int OffsetMinutes => GameContent.Balance.DailyResetUtcOffsetMinutes;

    public static string GameDay(DateTime utcNow) => GameDay(utcNow, OffsetMinutes);
    public static string GameDay(DateTime utcNow, int offsetMinutes);          // "2026-12-01"
    public static string GameWeek(DateTime utcNow) => GameWeek(utcNow, OffsetMinutes);
    public static string GameWeek(DateTime utcNow, int offsetMinutes);         // "2026-W49" (ISOWeek.GetYear/GetWeekOfYear)
    public static DateTime NextDailyResetUtc(DateTime utcNow);                  // mốc reset KẾ TIẾP, luôn > utcNow
    public static DateTime NextWeeklyResetUtc(DateTime utcNow);                 // thứ Hai 00:00 (giờ đã dịch) kế tiếp, luôn > utcNow
    public static string FormatUtc(DateTime utc);                               // theo UtcFormat, InvariantCulture
    public static bool TryParseUtc(string? s, out DateTime utc);                // CHỈ nhận đúng UtcFormat (24 ký tự), năm 2000..2200; Kind = Utc
}
```

Quy ước: mọi tham số `DateTime` là UTC (`Kind` Utc hoặc Unspecified coi như UTC); `Kind == Local` → `ArgumentException`. `NextDailyResetUtc(t) = (ngày(t + off) + 1 ngày, 00:00) − off`.

| `utcNow` | `GameDay` | `GameWeek` | `NextDailyResetUtc` | `NextWeeklyResetUtc` |
|---|---|---|---|---|
| `2026-12-01T10:00:00Z` | `2026-12-01` | `2026-W49` | `2026-12-01T22:00:00Z` | `2026-12-06T22:00:00Z` |
| `2026-12-01T21:59:59Z` | `2026-12-01` | `2026-W49` | `2026-12-01T22:00:00Z` | `2026-12-06T22:00:00Z` |
| `2026-12-01T22:00:00Z` (= 05:00 ICT 02/12) | `2026-12-02` | `2026-W49` | `2026-12-02T22:00:00Z` | `2026-12-06T22:00:00Z` |
| `2026-12-06T22:00:00Z` (thứ Hai 05:00 ICT) | `2026-12-07` | `2026-W50` | `2026-12-07T22:00:00Z` | `2026-12-13T22:00:00Z` |
| `2027-01-03T12:00:00Z` | `2027-01-03` | `2026-W53` (năm ISO) | `2027-01-03T22:00:00Z` | `2027-01-03T22:00:00Z` |

Cấu hình: `BalanceConfig.DailyResetUtcOffsetMinutes` (C#, `ContentModels.cs:186`) = `120` trong `BalanceData.Config` (`Balance.cs:24`); TS `BalanceConfig.dailyResetUtcOffsetMinutes: number` (`src/contracts/content.ts:245`). `ContentValidator` kiểm `-720 ≤ giá trị ≤ 840` (`ContentValidator.cs:48`).

### 0.2 Giờ server tới client

- C#: `ProfileView(UserInfo User, Profile Profile, ProfileDerived Derived, string? ActiveBattleId, string ServerNow)` (`GameDtos.cs:12`); `GameSession.View` (`GameSession.cs:152-154`) đặt `GameCalendar.FormatUtc(ctx.Now)` — chỗ DUY NHẤT dựng `ProfileView`. `ctx.Now = IGameClock.NowFor(userId)` (`CommandRunner.cs:91`, xem 0.6). `GuildView` của Bang Hội cũng mang `ServerNow`.
- TS: `ProfileView.serverNow: string` (ISO-8601 UTC, dạng `2026-12-01T10:00:00.000Z`) trong `src/contracts/api.ts:239`.
- Client giữ độ lệch đồng hồ trong store `src/state/serverClock.ts`; hook `useServerNow(tickMs)` trong `src/state/hooks.tsx:76`:

```ts
// src/state/serverClock.ts
export interface ServerClockState { offsetMs: number }
export interface ServerClock extends Store<ServerClockState> {
  /** Mẫu = Date.parse(serverNow) − deps.now() lúc nhận; chuỗi không parse được → bỏ qua. Luật nhận mẫu: xem dưới. */
  adopt(serverNowIso: string): void;
  /** Giờ server ước lượng (epoch ms) = deps.now() + offsetMs. */
  now(): number;
  /** Đăng xuất: offsetMs = 0, quên mẫu tốt nhất. */
  reset(): void;
}
export const CLOCK_WINDOW_MS = 3 * 60_000; // cửa sổ giữ mẫu tốt nhất
export const CLOCK_JUMP_MS = 5_000;        // lệch hơn ngưỡng này = đồng hồ thật sự đổi
export function createServerClock(deps?: { now?: () => number }): ServerClock; // mặc định now = Date.now

// src/state/hooks.tsx
/** Giờ server (epoch ms), render lại mỗi `tickMs` (mặc định 1000) và khi offset đổi. */
export function useServerNow(tickMs = 1000): number;
```

**Luật nhận mẫu:** mẫu lớn hơn = độ trễ một chiều nhỏ hơn = chính xác hơn. Mẫu mới bị **bỏ qua** khi đồng thời: đã có mẫu tốt nhất, mẫu tốt nhất được nhận cách đây `< CLOCK_WINDOW_MS` (3 phút), mẫu mới **nhỏ hơn** độ lệch hiện tại, và nhỏ hơn không quá `CLOCK_JUMP_MS` (5 s). Mọi trường hợp khác → nhận mẫu mới (mẫu tốt hơn; hết cửa sổ; hoặc bước nhảy > 5 s như tua đồng hồ thử cả giờ).

`Game` (`src/state/types.ts:357-368`) có `clock: ServerClock`; `createGame` (`src/state/game.ts`) gọi `clock.adopt(view.serverNow)` **trước** `profile.set(view)` với mỗi `profileUpdated` (và trước `guild.adopt` với mỗi `guildUpdated`); `onSignedOut` gọi `clock.reset()`. Độ lệch đo lúc nhận thấp hơn giờ server đúng bằng độ trễ một chiều → client luôn **ước lượng thấp** (không bao giờ hiện "có hàng" sớm hơn server).

### 0.3 Kiểm thử phía server: đồng hồ điều khiển được

- Không thêm gói `Microsoft.Extensions.TimeProvider.Testing`; **viết tay** `ManualTimeProvider`.

```csharp
// server/tests/TramCongHuong.Api.Tests/Infrastructure/ManualTimeProvider.cs
public sealed class ManualTimeProvider : TimeProvider
{
    public ManualTimeProvider(DateTimeOffset? start = null);  // mặc định giờ thật (cắt về ms) để JWT luôn hợp lệ, xem 0.5
    public override DateTimeOffset GetUtcNow();               // có lock
    public DateTime UtcNow { get; }                           // = GetUtcNow().UtcDateTime
    public void Advance(TimeSpan by);                         // by < 0 → ArgumentOutOfRangeException
    public void SetUtcNow(DateTimeOffset value);              // value < hiện tại → ArgumentOutOfRangeException (chỉ tiến)
}
```

- `ApiFixture.CreateClocked(Action<IWebHostBuilder>? configure = null)` dựng factory riêng (cùng DB) với `AddSingleton<TimeProvider>(clock)`; `ClockedApi : IAsyncDisposable` (`Infrastructure/ClockedApi.cs`) giữ `Fixture`, `Factory`, `Clock` và `Task<Player> CreatePlayerAsync()` (HTTP + hub trỏ vào server của chính nó). Quy tắc dùng: luật phụ thuộc thời gian chỉ kiểm bằng `Clock.Advance`/`SetUtcNow`, **không bao giờ** `Task.Delay`; tổng thời gian tiến trên một `ClockedApi` ≤ 6 ngày (dưới `Jwt:LifetimeDays = 7`).
- Thư viện `Game` là thuần: hàm nhận `DateTime utcNow` làm tham số, test truyền thẳng giá trị (`T.Now = 2026-12-01T10:00:00Z` trong `TestSupport.cs:10`).

### 0.4 Mock transport: đồng hồ điều khiển được

`src/api/mock/index.ts`: `now = () => Date.now() + st.clockOffsetMs` (`index.ts:114`; `clockOffsetMs` lưu trong `Persisted`, sống qua tải lại như phần còn lại của `tch.mock`; giá trị hỏng khi đọc → 0); MỌI logic theo thời gian của mock dùng `now()`; `profileView()` (`index.ts:115`) đặt `serverNow: new Date(now()).toISOString()`. Bảng điều khiển dev: `__tchMock.advanceTime(ms: number): void` (`index.ts:460`) — `ms` hữu hạn > 0 (sai → `RangeError`), cộng vào `clockOffsetMs`, `persist()`, rồi nếu đang kết nối thì đẩy `profileUpdated` và `guildUpdated` mới. README của mock có mục này.

### 0.5 Chi tiết triển khai bắt buộc

1. **JWT không đi theo đồng hồ giả.** `TokenService(IOptions<JwtOptions> options)` dùng `TimeProvider.System` cố định (`JwtOptions.cs:51-53`): kiểm hạn token của Microsoft.IdentityModel dựa trên đồng hồ hệ thống, đồng hồ giả đi trước giờ thật sẽ làm token có `nbf` ở tương lai → 401.
2. **Một nơi duy nhất cho "bây giờ" của lệnh game**: `CommandContext.Now` (`CommandRunner.cs:43`). Logic miền KHÔNG gọi `DateTime.UtcNow`/`TimeProvider` trực tiếp; luôn nhận `s.Now`. Cần giờ của người chơi KHÁC (view đẩy cho thành viên bang…) → `CommandContext.Clock.NowFor(otherId)` (`CommandRunner.cs:45`).

### 0.6 Đồng hồ thử nghiệm cho E2E trên server thật (chỉ Development/Testing)

E2E chạy server thật bằng `TestClock__Enabled=true dotnet run --project server/src/TramCongHuong.Api` (`playwright.config.ts:29`) với `ASPNETCORE_ENVIRONMENT=Development` (`Properties/launchSettings.json`), 4 worker song song (`playwright.config.ts:20`). Cơ chế: **độ lệch theo từng người chơi**, chỉ cộng vào giờ của lệnh — không đụng `TimeProvider`, nên không ảnh hưởng JWT hay người chơi khác chạy cùng lúc. Mã: `server/src/TramCongHuong.Api/Infrastructure/TestClock.cs`, `Commands/GameClock.cs`, `Program.cs:130-141,166`.

| Thành phần | Đặc tả |
|---|---|
| Cấu hình | mục `TestClock` → `TestClockOptions { bool Enabled }`. `appsettings.json` **và** `appsettings.Development.json` đều `"TestClock": { "Enabled": false }`. Bật tường minh: biến môi trường `TestClock__Enabled=true` (hoặc `TestClock:Enabled=true` qua cấu hình). |
| Chốt khởi động | `TestClockOptionsValidator(IHostEnvironment env)`, đăng ký `ValidateOnStart`: `Enabled && !(env.IsDevelopment() \|\| env.IsEnvironment("Testing"))` → `Fail("TestClock:Enabled chỉ được bật ở Development/Testing — từ chối khởi động.")`. `Program.cs` đọc `.Value` trước khi chạm DB nên cấu hình sai môi trường ném ngay. |
| Dịch vụ | `ITestClockOffsets { long OffsetMsFor(Guid userId); long Advance(Guid userId, long ms); }`. Tắt → `NoTestClockOffsets` (luôn 0; `Advance` ném `InvalidOperationException`). Bật → `InMemoryTestClockOffsets` (`ConcurrentDictionary<Guid,long>` + lock khi cộng, mất khi khởi động lại) + log Warning lúc khởi động "TestClock đang BẬT…". Giới hạn ở `TestClockLimits`: `MaxAdvanceMs = 2_592_000_000` (30 ngày/lần), `MaxOffsetMs = 34_560_000_000` (400 ngày tổng). |
| Áp dụng | `IGameClock { DateTime NowFor(Guid userId); }`, bản `GameClock(TimeProvider time, ITestClockOffsets offsets)`: `NowFor = time.GetUtcNow().UtcDateTime.AddMilliseconds(offsets.OffsetMsFor(userId))` (singleton). `CommandRunner(GameDbContext db, UserLocks locks, HubOutbox outbox, IGameClock clock)` đặt `Now = clock.NowFor(userId)`, `Clock = clock`. Tắt TestClock → `NowFor` đúng bằng `TimeProvider`. |
| Endpoint | Chỉ **map** khi `Enabled` (tắt → route không tồn tại → 404 `notFound`). `POST /api/test/clock/advance`, cần đăng nhập (thiếu → 401), body `TestClockAdvanceRequest(double? Ms)`. Thân null → 400 `validation` `detail = "body"`; `ms` thiếu, không hữu hạn, không nguyên, `< 1` hoặc `> 2_592_000_000` → 400 `validation` `detail = "ms"`; tổng độ lệch sau khi cộng `> 34_560_000_000` → 400 `validation` `detail = "offset"`. Thành công → **200** `{ "offsetMs": number, "serverNow": string }` (`serverNow` = `TimeProvider` + độ lệch mới). Không phải lệnh game: không qua `CommandRunner`, không đẩy hub; muốn có `profileUpdated` mới thì gọi `POST /api/session/sync`. |
| Kiểm | 7.2, nhóm "Chốt TestClock". |

---

## 1. Mục tiêu và phạm vi

**Trạm Tiếp Tế** là toà nhà kho hàng trên phố cảng (thay chỗ toà "Chưa mở" cũ; nay ở `HubWorld.tsx:530-545`). Ý tưởng gốc: "Supply Depot — màn kho tiếp tế với thao tác mở" (`research/one-piece/08-kho-va-trang-bi.md:24`), theo nhận diện hàng hải (giấy hải đồ, đồng thau, biển sâu — `research/one-piece/CLAUDE.md`, mục Triển khai 2).

Tính năng làm đúng hai việc, do **server** tính hoàn toàn từ giờ server:

1. **Kho Đồng Vàng tự tích luỹ**: Đồng Vàng (`resources.materials`) về kho theo giờ, tốc độ tăng theo tiến độ chiến dịch, chứa tối đa 8 giờ; người chơi bấm **Nhận** để chuyển vào kho tàu.
2. **Rương tiếp tế hằng ngày**: mỗi ngày game một rương miễn phí, nội dung cố định theo công thức (một ít Hải Lệnh + Đồng Vàng).

Mục tiêu sản phẩm: lý do quay lại mỗi ngày, bổ trợ (không thay) việc đánh màn; không phá phễu tân thủ.

**Ngoài phạm vi (không làm):** thanh toán, quảng cáo, tăng tốc bằng tiền/vật phẩm; ngẫu nhiên (rương có nội dung cố định); thông báo đẩy/email khi kho đầy; nâng cấp trạm; nhiều loại tài nguyên; kho/trang bị (phần "kho" khác trong `08-kho-va-trang-bi.md`); chuỗi điểm danh nhiều ngày; bảng xếp hạng; hiển thị giờ theo múi giờ thiết bị (chỉ hiện thời lượng còn lại); thay đổi `JourneySimulator`.

---

## 2. Luật nghiệp vụ

### 2.1 Bảng số (cấu hình `Balance.Supply`)

| Khoá C# / TS | Giá trị | Ý nghĩa |
|---|---|---|
| `UnlockStageId` / `unlockStageId` | `"z1s3"` | màn phải qua để mở trạm |
| `BaseRatePerHour` / `baseRatePerHour` | `6` | Đồng Vàng/giờ nền |
| `RatePerClearedStage` / `ratePerClearedStage` | `3` | cộng thêm mỗi màn chiến dịch đã qua |
| `CapHours` / `capHours` | `8` | sức chứa = số giờ tích luỹ |
| `DailyCrateRateHours` / `dailyCrateRateHours` | `3` | Đồng Vàng trong rương = tốc độ × 3 |
| `DailyCrateTokens` / `dailyCrateTokens` | `1` | Hải Lệnh trong rương |
| (chung) `DailyResetUtcOffsetMinutes` | `120` | 0.1 |

Giá trị ở `Balance.cs:25-29`. Công thức (`c` = `derived.campaignProgress.cleared` = số màn chiến dịch đã qua, 0..12 — `Progression.CampaignProgress`):

```
ratePerHour(c) = 6 + 3·c
capAmount(c)   = ratePerHour(c) · 8
dailyCrate(c)  = { materials: ratePerHour(c) · 3, tokens: 1 }
HOUR_MS        = 3 600 000
```

| Mốc | c | Đồng Vàng/giờ | Sức chứa | Rương: Đồng Vàng + Hải Lệnh |
|---|---|---|---|---|
| Vừa mở (qua z1s3) | 3 | 15 | 120 | 45 + 1 |
| Hết khu 1 | 4 | 18 | 144 | 54 + 1 |
| Hết khu 2 | 8 | 30 | 240 | 90 + 1 |
| Hết chiến dịch | 12 | 42 | 336 | 126 + 1 |

### 2.2 Mở khoá

- **Điều kiện:** đã qua màn `z1s3` (`Supply.IsUnlocked` = `Progression.IsStageCleared(p, Balance.Supply.UnlockStageId)`). Không phụ thuộc phe hay bước hướng dẫn (test `Khong_phu_thuoc_phe_hay_tutorial`).
- **Vì sao z1s3:** chuỗi hướng dẫn kết thúc ở lượt đánh sau bước `nextBattle` (tức lần đánh z1s2), nên khi qua z1s3 hướng dẫn chắc chắn đã `done` (hoặc đã bỏ qua) — không chen vào phễu tân thủ. z1s2 đã mở Đấu trường và giấy `hd_diem_neo` (`Extras.cs:14`); dồn thêm một tính năng ở cùng mốc là quá tải, z1s3 rải đều hơn (mở cùng thử thách `tt_song_sot_1`).
- Khi chưa mở: mọi lệnh của trạm → 403 `locked` (`detail = "supply"`); giao diện hiện trạng thái khoá kèm lý do (6.4).

### 2.3 Tích luỹ (mốc `accrualStartAt`)

Hồ sơ lưu một mốc `accrualStartAt` (UTC, chuỗi `GameCalendar.UtcFormat`) hoặc `null`.

```
storedAt(p, now):
  nếu chưa mở                    → 0
  nếu accrualStartAt không parse được (null) → capAmount      (kho "đầy sẵn" lần đầu — 2.6)
  elapsedMs = max(0, now − accrualStartAt)                    (đồng hồ lùi → 0, xem 2.8)
  → min(capAmount, floor(ratePerHour · elapsedMs / HOUR_MS))  (số nguyên long, không dùng double)
fullAt(p) = accrualStartAt + ceil(capAmount · HOUR_MS / ratePerHour) ms   (null khi chưa mở, khi anchor null, hoặc khi đã đầy)
isFull    = mở && storedAt ≥ capAmount      (anchor null → isFull = true)
```

- **Làm tròn:** luôn làm tròn xuống tới đơn vị; phần lẻ không mất (xem 2.4).
- **Khi đầy:** dừng tăng; thời gian vượt quá không được tính (mất). Giao diện nhắc "Kho đã đầy — nhận ngay kẻo phí".
- **Tốc độ đổi (qua màn mới):** áp dụng **ngay cho cả khoảng đang tích** (hồi tố). Lợi tối đa cho người chơi mỗi lần qua màn = `3 × 8 = 24` Đồng Vàng; đổi lại không phải đưa đồng hồ vào `BattleRecorder` (thuần, không có thời gian).

### 2.4 Nhận (lệnh `POST /api/supply/collect`)

Trước khi áp luật, endpoint đối chiếu hồ sơ với sổ thưởng (3.5). Điều kiện: đã mở (không → `locked`); `stored = storedAt(p, now) ≥ 1` (không → `supplyEmpty`). Kết quả trong **một** hồ sơ mới (`Supply.Collect`, `Supply.cs:67-96`):

1. `resources.materials += stored` (kẹp `999 999 999` trong `Rewards.Grant`).
2. Tx `supply:collect:<collectCount + 1>` ghi vào `supply.recentTx` (vòng 16) và `reward_ledger` (3.5); `supply.collectCount += 1`.
3. Mốc mới:
   - anchor null **hoặc** `stored ≥ capAmount` (đang đầy) → `accrualStartAt = now` (cắt về ms; phần dư khi đầy bị bỏ).
   - ngược lại → `accrualStartAt += ceil(stored · HOUR_MS / ratePerHour)` ms (giữ phần lẻ; vì `ceil(s·H/r) ≤ elapsed` nên mốc không vượt `now`, và phần còn lại `< H/r` ms nên ngay sau khi nhận `storedAt = 0`).

**Ví dụ** (c = 3: 15/giờ, chứa 120; 1 Đồng Vàng mỗi 240 000 ms = 4 phút):

| Tình huống | Mốc trước | Giờ nhận | `stored` | Mốc sau | Ghi chú |
|---|---|---|---|---|---|
| Nhận một phần | `08:00:00.000Z` | `10:30:00.000Z` | floor(15 × 9 000 000 / 3 600 000) = floor(37,5) = **37** | `08:00 + ceil(37 × 3 600 000 / 15) = 08:00 + 8 880 000 ms` = `10:28:00.000Z` | dư 2 phút (0,5 đơn vị) giữ lại; đơn vị kế tiếp lúc `10:32:00Z`; `fullAt` = `18:28:00Z` |
| Nhận khi đầy | `00:00:00.000Z` | `09:00:00.000Z` | min(120, 135) = **120** | `09:00:00.000Z` | 15 đơn vị vượt sức chứa bị mất |
| Lần đầu (anchor null) | `null` | bất kỳ | **120** (= sức chứa) | `now` | quà mở cửa, 2.6 |
| Bấm lại sớm | `10:28:00.000Z` | `10:28:30.000Z` | floor(15 × 30 000 / 3 600 000) = 0 | — | 409 `supplyEmpty` |
| Vừa qua màn mới (c 4→5, 18→21/giờ) | `08:00Z` (qua màn lúc 09:00) | `10:00Z` | floor(21 × 2) = **42** (thay vì 18 + 21 = 39) | `10:00Z` | hồi tố, 2.3 |

### 2.5 Rương hằng ngày (lệnh `POST /api/supply/daily`)

- Trước khi áp luật, endpoint đối chiếu sổ thưởng (3.5). Điều kiện: đã mở (không → `locked`); `day = GameCalendar.GameDay(now)`; nếu `supply.lastDailyDay != null` và `string.CompareOrdinal(lastDailyDay, day) ≥ 0` → `supplyDailyClaimed` (dùng `≥` để đồng hồ lùi không mở lại rương). Tx `supply:daily:<day>` đã có trong `recentTx` → cũng `supplyDailyClaimed`.
- Kết quả: `materials += ratePerHour · 3`, `tokens += 1` (tính theo tiến độ **lúc mở**), `lastDailyDay = day`, giao dịch `supply:daily:<day>` (3.5).
- Đặt lại: rương mới lúc `NextDailyResetUtc(now)` (05:00 giờ Việt Nam). Không cộng dồn ngày bỏ lỡ.
- Ví dụ: mở lúc `2026-12-01T21:59:59Z` (ngày `2026-12-01`) → mở lại lúc `2026-12-01T22:00:01Z` (ngày `2026-12-02`) **được**; mở lần hai lúc `2026-12-01T21:59:59.5Z` → 409.

### 2.6 Trạng thái đầu tiên

| Trường hợp | `supply` lưu | Hiển thị |
|---|---|---|
| Hồ sơ mới (`ProfileFactory.CreateDefault`) | `{ accrualStartAt: null, lastDailyDay: null, collectCount: 0, recentTx: [] }` | khoá tới khi qua z1s3 |
| Vừa qua z1s3 | không đổi (không ghi gì lúc mở khoá — `BattleRecorder` không có thời gian) | **kho đầy sẵn** (`storedAt = capAmount` = 120 ở c=3) + chip "Trạm vừa mở cửa: kho đã chất đầy sẵn cho bạn"; rương hôm nay sẵn sàng |
| Tài khoản CŨ (v3) migrate lên v4 | như hồ sơ mới; nếu đã qua z1s3 thì vào trạm thấy kho đầy sẵn + rương sẵn sàng | quà mở cửa một lần (giá trị ≤ 336 + 126 + 1 Hải Lệnh ở c = 12) |
| Đặt lại hồ sơ (`ProfileCommands.Reset`, `ProfileCommands.cs:26-35`) | hồ sơ mới **nhưng giữ `supply.lastDailyDay`**; endpoint xoá toàn bộ sổ thưởng của người chơi (`ClearLedgerAsync`, gồm dòng `supply:*`) | không mở lại được rương của cùng ngày bằng cách đặt lại hồ sơ; kho thì thấy đầy sẵn lại (anchor null) |

Chọn "đầy sẵn khi anchor null" thay cho "ghi mốc lúc mở khoá" vì mở khoá xảy ra trong `BattleRecorder` (thuần, không nhận giờ); cách này không cần chạm luồng trận và chỉ cho đúng một lần mỗi hồ sơ.

### 2.7 Chống lạm dụng

| Mối nguy | Chặn bằng |
|---|---|
| Bấm nhận hai lần / gửi lại sau mất mạng | mốc đã dời → lần sau chỉ nhận phần tích thêm thật sự (thường 0 → 409 `supplyEmpty`); không bao giờ nhận lại cùng một khoảng thời gian |
| Mở rương hai lần | `lastDailyDay` + tx `supply:daily:<day>` duy nhất |
| Gửi đồng thời | `UserLocks` tuần tự hoá lệnh mỗi user (`CommandRunner.cs:16-35`); một transaction cho hồ sơ + sổ thưởng (`CommandRunner.cs:87-99`); `revision` là concurrency token; unique `(user_id, tx_id)` trên `reward_ledger` |
| Phát lại request (replay) | lệnh không có tham số; kết quả chỉ phụ thuộc trạng thái hồ sơ + sổ thưởng + giờ server |
| Chỉnh đồng hồ thiết bị | client không gửi giờ; server dùng `IGameClock` (`TimeProvider` + độ lệch thử, 0.6); client chỉ hiển thị theo `serverNow` (0.2) |
| Sửa JSON hồ sơ trong DB | sanitizer (3.3): mốc sai định dạng → null; hồ sơ chưa mở → mốc null; `collectCount` ≥ số thứ tự lớn nhất trong `recentTx` |
| Khối `supply` mất/cũ hơn sổ thưởng (khôi phục, sửa tay, sanitizer đặt lại khối) | đối chiếu sổ trước mỗi lệnh (3.5): `collectCount` nâng lên số lớn nhất trong sổ → tx mới không trùng; sổ đã có rương hôm nay → 409 `supplyDailyClaimed` (không 500) |
| Đặt lại hồ sơ để lấy lại rương | giữ `lastDailyDay` (2.6) |

Hai endpoint không có giới hạn tần suất riêng (chính sách `RateLimit` chỉ áp cho xác thực và Bang Hội); mỗi lệnh đã tuần tự theo user và rẻ.

### 2.8 Đồng hồ thay đổi

- **Server lùi giờ** (NTP, khôi phục): `elapsedMs = max(0, …)` → kho đứng yên tới khi giờ vượt lại mốc; rương dùng so sánh `≥` (2.5). Không âm, không ném.
- **Server tiến giờ đột ngột:** kho tối đa đầy (cắt ở sức chứa) và tối đa một rương — thiệt hại bị chặn.
- **Đồng hồ E2E** (0.6): chỉ tiến, theo từng user; client nhận bước nhảy > 5 s ngay (0.2).
- **Đồng hồ thiết bị sai:** không ảnh hưởng (0.2).

### 2.9 Tác động kinh tế

Nguồn thu hiện có (Đồng Vàng): thưởng lần đầu theo khu — khu 1: 120+150+180+260 = **710**, khu 2: 380+430+480+640 = **1 930**, khu 3: 760+840+920+1 200 = **3 720** (`Campaign.cs:64-111`); cày lại = 30 % lần đầu (z1s3 54, z1s4 78, z2s4 192, z3s4 360); thử thách lần đầu tổng 1 800, cày lại 66–228 (`Extras.cs`); đấu trường lần đầu 700 tổng, thắng lặp lại 40/trận (`Balance.cs:20`). Chi phí: lên cấp 1→12 = **2 250**/nhân vật, 8 nhân vật = 18 000 (`Balance.cs:16`). Hải Lệnh toàn game: 15 (màn) + 10 (thử thách) + 8 (bot) = 33; tiêu duy nhất: 2 giấy chiêu mộ = 8 (`Extras.cs:14-17`).

| Giai đoạn (c) | Trạm / ngày, thực tế (nhận 2 lần đầy + rương) | Trạm / ngày, tối đa (3 lần, đủ 24 h) | Quy đổi lượt cày màn biên | Một bậc cấp điển hình |
|---|---|---|---|---|
| Đầu (3) | 2·120 + 45 = **285** | 360 + 45 = 405 | ≈ 5,3 lượt z1s3 (54) | 4→5: 110 |
| Hết khu 1 (4) | 2·144 + 54 = **342** | 432 + 54 = 486 | ≈ 4,4 lượt z1s4 (78) | 5→6: 140 |
| Hết khu 2 (8) | 2·240 + 90 = **570** | 720 + 90 = 810 | ≈ 3,0 lượt z2s4 (192) | 8→9: 270 |
| Cuối (12) | 2·336 + 126 = **798** | 1 008 + 126 = 1 134 | ≈ 2,2 lượt z3s4 (360) | 11→12: 450 |

Nhận định: trạm ≈ 2–5 lượt cày mỗi ngày — đáng quay lại nhưng không thay việc đánh màn; tỉ trọng **giảm dần** theo tiến độ (5,3 → 2,2 lượt) nên không làm cuối game vô nghĩa. Hải Lệnh +1/ngày không tạo lạm phát (nguồn đã dư so với chỗ tiêu 8).

**Test cân bằng hiện có:** `Game.Tests/Balance/BalanceTests.cs` + `JourneySimulator.cs` **không bị ảnh hưởng** và không sửa — mô phỏng chỉ gọi luồng trận/nâng cấp/hợp đồng, không gọi `Supply`; khối `supply` mặc định giống hệt nhau ở hai lượt mô phỏng nên phép so `ProfileJson.Serialize(a) == …(b)` vẫn đúng; giới hạn "≤ 2 lần cày lại/màn" đo hành trình KHÔNG có trạm — trạm chỉ làm người chơi thật dễ hơn, không khó hơn.

---

## 3. Mô hình dữ liệu

### 3.1 Khối hồ sơ `Profile.Supply` (lưu trong JSON hồ sơ)

| Trường JSON | C# | TS | Mặc định | Ý nghĩa |
|---|---|---|---|---|
| `accrualStartAt` | `string?` | `string \| null` | `null` | mốc tích luỹ, đúng `GameCalendar.UtcFormat` (`2026-12-01T08:00:00.000Z`); null = chưa nhận lần nào (kho coi như đầy khi đã mở) |
| `lastDailyDay` | `string?` | `string \| null` | `null` | ngày game `yyyy-MM-dd` của lần mở rương gần nhất |
| `collectCount` | `int` | `number` | `0` | số lần đã nhận; sinh số thứ tự tx |
| `recentTx` | `List<string>` | `string[]` | `[]` | `supply:collect:<n>` / `supply:daily:<yyyy-MM-dd>`, vòng đệm **16** (bỏ phần tử cũ nhất) |

Mốc lưu dạng chuỗi (không phải `DateTime`) để định dạng JSON cố định, độc lập cấu hình serializer chung `EngineJson`.

```csharp
// server/src/TramCongHuong.Game/Models/ProfileModels.cs
public sealed class SupplyState                         // :131
{
    public const int RecentTxCapacity = 16;
    public string? AccrualStartAt { get; set; }
    public string? LastDailyDay { get; set; }
    public int CollectCount { get; set; }
    public List<string> RecentTx { get; set; } = [];
}
// class Profile: CurrentVersion = 4 (:100); thuộc tính CUỐI CÙNG (:127):
public SupplyState Supply { get; set; } = new();
// GrantKind (:19): { FirstClear, Replay, ArenaFirstWin, ArenaRepeat, SupplyCollect, SupplyDaily } — hai giá trị mới chỉ xuất hiện trong payload sổ thưởng
```

```ts
// src/contracts/profile.ts
export const PROFILE_VERSION = 4;
export interface SupplyState {                            // :100
  /** ISO-8601 UTC `yyyy-MM-ddTHH:mm:ss.sssZ`; null = chưa từng nhận. */
  accrualStartAt: string | null;
  /** Ngày game `yyyy-MM-dd` của lần mở rương gần nhất; null = chưa từng. */
  lastDailyDay: string | null;
  collectCount: number;
  /** `supply:collect:<n>` | `supply:daily:<yyyy-MM-dd>` — vòng đệm tối đa 16. */
  recentTx: string[];
}
// interface Profile: `supply: SupplyState;` (cuối, :144)
// GrantedReward.kind: 'firstClear' | 'replay' | 'arenaFirstWin' | 'arenaRepeat' | 'supplyCollect' | 'supplyDaily' (:152)
```

### 3.2 Phiên bản schema 3 → 4 và bước migrate

- `Profile.CurrentVersion = 4`; TS `PROFILE_VERSION = 4`. Hồ sơ là JSON trong bảng `profiles` — không có migration EF Core cho tính năng này.
- `ProfileMigrator.Read` (`ProfileMigrator.cs:63-65`): `if (version <= 3) MigrateV3ToV4(doc);` sau bước v2→v3; chú thích "v1 → v2 → v3 → v4" (`:32`).

```csharp
/// <summary>v3 → v4 (Trạm Tiếp Tế): thêm khối `supply` mặc định; KHÔNG đụng trường nào khác. …</summary>
static void MigrateV3ToV4(JsonObject doc)                 // ProfileMigrator.cs:139-143
{
    doc.Remove("supply");
    doc["version"] = 4;
}
```

- Bang Hội không nâng phiên bản hồ sơ (dữ liệu bang nằm ở bảng riêng), nên không có bước v4 → v5.
- Mock: `migrateLegacyProfile` (`src/api/mock/profile.ts:87`, thêm `supply` mặc định khi thiếu) và `newProfile` (`:16`) có `supply` mặc định.

### 3.3 Sanitizer (`ProfileSanitizer.SanitizeSupply`, gọi trước dòng `p.Version = …`, `ProfileSanitizer.cs:206-237`)

| Trường | Luật |
|---|---|
| `supply` không phải object | dùng mặc định |
| `accrualStartAt` | `GameCalendar.TryParseUtc` đúng định dạng → giữ (chuẩn hoá lại bằng `FormatUtc`); khác → `null` |
| `lastDailyDay` | chuỗi dài 10, chỉ chữ số và `-`, `DateOnly.TryParseExact("yyyy-MM-dd", InvariantCulture)` thành công → giữ; khác → `null` (vd. `2026-02-30` → null) |
| `recentTx` | `StringList` (bỏ trùng, chỉ chuỗi), chỉ giữ phần tử bắt đầu `supply:`, giữ 16 phần tử CUỐI |
| `collectCount` | `IntOr(…, 0, 999_999_999, 0)`, rồi `max` với số `n` lớn nhất trong các `supply:collect:<n>` của `recentTx` |
| tính nhất quán | chưa qua `UnlockStageId` → `accrualStartAt = null` (không tích luỹ khi đang khoá) |

### 3.4 Luật miền `Supply` (`server/src/TramCongHuong.Game/Supply.cs`)

```csharp
public sealed record SupplyGrant(Profile Profile, GrantedReward Granted);

public static class Supply
{
    public const long HourMs = 3_600_000;
    public static bool IsUnlocked(Profile p);                 // Progression.IsStageCleared(p, Balance.Supply.UnlockStageId)
    public static int RatePerHour(Profile p);                 // 2.1
    public static int Cap(Profile p);                         // 2.1
    public static int StoredAt(Profile p, DateTime utcNow);   // 2.3
    /// <summary>Nâng collectCount lên maxCollectTx và lastDailyDay lên dailyDayInLedger (không bao giờ hạ); không đổi → trả CHÍNH hồ sơ vào.</summary>
    public static Profile ReconcileWithLedger(Profile p, int maxCollectTx, string? dailyDayInLedger);
    /// <summary>Số n lớn nhất trong các tx `supply:collect:{n}` (so theo số; 0 nếu không có / sai dạng).</summary>
    public static int MaxCollectTx(IEnumerable<string> txIds);
    /// <summary>Ném Locked("supply") | SupplyEmpty. Trả hồ sơ MỚI (bản sao) + GrantedReward(kind SupplyCollect).</summary>
    public static SupplyGrant Collect(Profile p, DateTime utcNow);
    /// <summary>Ném Locked("supply") | SupplyDailyClaimed. GrantedReward(kind SupplyDaily).</summary>
    public static SupplyGrant ClaimDaily(Profile p, DateTime utcNow);
    public static SupplyDerived Derive(Profile p, DateTime utcNow);
}
```

`Rewards` (`Rewards.cs`): `RewardScope { Milestone, Run, Supply }`; `Grant(…, RewardScope.Supply)` thêm tx vào `p.Supply.RecentTx` (vòng 16); `IsClaimed` xét cả `Supply.RecentTx` (`:56`). `Collect`/`ClaimDaily` dùng `Rewards.Grant(..., RewardScope.Supply)`; `Granted == false` với tx collect là trạng thái không thể có (sanitizer + đối chiếu sổ bảo đảm) → `InvalidOperationException` (500 `internal`); với tx daily → `SupplyDailyClaimed`. Mọi hàm thuần; `ReconcileWithLedger` sao chép hồ sơ khi cần đổi.

### 3.5 Sổ thưởng (idempotency)

| Tx id | Khi ghi | Vào đâu |
|---|---|---|
| `supply:collect:<n>` (`n` = `collectCount` sau khi tăng, bắt đầu từ 1) | mỗi lệnh nhận thành công | `supply.recentTx` + `reward_ledger` (payload `GrantedReward{ txId, kind: "supplyCollect", reward: { materials: stored, tokens: 0, … } }`) |
| `supply:daily:<yyyy-MM-dd>` (ngày game) | mỗi lần mở rương thành công | `supply.recentTx` + `reward_ledger` (payload `kind: "supplyDaily"`, `reward: { materials: ratePerHour·3, tokens: 1, … }`) |

Độ dài ≤ 24 ký tự (cột `tx_id` tối đa 128). `GameSession.SaveProfile` (`GameSession.cs:111-129`) dò `ClaimedTx ∪ RecentRunTx ∪ Supply.RecentTx` ở cả tập "đã biết" (`previous`) lẫn tập dò (`next`) (`:114-115`); endpoint truyền `granted: [r.Granted]` để có payload. `ClearLedgerAsync` khi đặt lại hồ sơ (và khi thay hồ sơ không đọc được) xoá cả các dòng này.

**Đối chiếu sổ trước mỗi lệnh** (`SupplyEndpoints.ReconcileAsync`, `SupplyEndpoints.cs:18-26`), chạy trong transaction và dưới khoá user của lệnh:

1. Lấy tx `supply:collect:*` lớn nhất của người chơi trong `reward_ledger` (sắp theo độ dài rồi theo chuỗi, giảm dần, lấy 1) → `Supply.MaxCollectTx`.
2. Kiểm sổ có `supply:daily:<GameDay(now)>` không.
3. `Supply.ReconcileWithLedger(profile, maxCollectTx, dailyDone ? day : null)` → hồ sơ đưa vào `Collect`/`ClaimDaily`.

Hồ sơ đã đối chiếu chỉ được lưu khi lệnh thành công (lỗi → rollback, không ghi gì). Định dạng tx không đổi; sau khi đối chiếu, tx nhận kế tiếp là `supply:collect:<max + 1>`.

### 3.6 Phần suy ra `ProfileDerived.Supply`

`ProfileDerivedBuilder.Build(Profile profile, DateTime utcNow)` (`ProfileDerivedBuilder.cs:8`, không còn overload không có giờ); `Supply = Supply.Derive(profile, utcNow)` (`:28`); `GameSession.View` truyền `ctx.Now`.

| Trường | Kiểu | Khi chưa mở | Khi đã mở |
|---|---|---|---|
| `unlocked` | bool | `false` | `true` |
| `requiredStageId` | StageId | `"z1s3"` | `"z1s3"` |
| `ratePerHour` | int | `0` | 2.1 |
| `capAmount` | int | `0` | 2.1 |
| `capHours` | int | `8` | `8` |
| `storedAmount` | int | `0` | `storedAt(p, now)` |
| `accrualStartAt` | string \| null | `null` | bản sao `profile.supply.accrualStartAt` |
| `fullAt` | string \| null | `null` | 2.3 (`null` khi anchor null hoặc đã đầy) |
| `isFull` | bool | `false` | `storedAmount ≥ capAmount` (anchor null → `true`) |
| `dailyAvailable` | bool | `false` | `lastDailyDay` null hoặc `< GameDay(now)` (so ordinal) |
| `nextDailyAt` | string \| null | `null` | `FormatUtc(NextDailyResetUtc(now))` |
| `dailyCrate` | `{ materials, tokens }` | `{0, 0}` | `{ ratePerHour·3, 1 }` |

```csharp
// server/src/TramCongHuong.Game/Models/ViewModels.cs:25-42; ProfileDerived có: public SupplyDerived Supply { get; init; } = new();
public sealed record SupplyDailyCrate(int Materials, int Tokens);
public sealed record SupplyDerived
{
    public bool Unlocked { get; init; }
    public string RequiredStageId { get; init; } = "";
    public int RatePerHour { get; init; }
    public int CapAmount { get; init; }
    public int CapHours { get; init; }
    public int StoredAmount { get; init; }
    public string? AccrualStartAt { get; init; }
    public string? FullAt { get; init; }
    public bool IsFull { get; init; }
    public bool DailyAvailable { get; init; }
    public string? NextDailyAt { get; init; }
    public SupplyDailyCrate DailyCrate { get; init; } = new(0, 0);
}
```

```ts
// src/contracts/api.ts:193-212 (ProfileDerived có `supply: SupplyDerived;`, ProfileView có `serverNow: string;`)
export interface SupplyDerived {
  unlocked: boolean;
  /** Màn phải qua để mở trạm (dùng để VIẾT lý do khoá). */
  requiredStageId: StageId;
  ratePerHour: number;
  capAmount: number;
  capHours: number;
  /** Lượng trong kho tại `ProfileView.serverNow`. */
  storedAmount: number;
  /** Mốc tích luỹ (để hiển thị đồng hồ chạy giữa hai lần đẩy); null = kho đầy sẵn / chưa mở. */
  accrualStartAt: string | null;
  /** Lúc kho đầy (ISO UTC); null khi chưa mở, đầy sẵn hoặc đã đầy. */
  fullAt: string | null;
  isFull: boolean;
  dailyAvailable: boolean;
  /** Lúc rương mới xuất hiện (05:00 giờ Việt Nam kế tiếp); null khi chưa mở. */
  nextDailyAt: string | null;
  dailyCrate: { materials: number; tokens: number };
}
```

### 3.7 Cấu hình cân bằng và catalog

```csharp
// server/src/TramCongHuong.Content/ContentModels.cs:164-173 (SupplyBalance), BalanceConfig (:186-187):
//   public int DailyResetUtcOffsetMinutes { get; init; }
//   public SupplyBalance Supply { get; init; } = new();
public sealed record SupplyBalance
{
    public string UnlockStageId { get; init; } = "";
    public int BaseRatePerHour { get; init; }
    public int RatePerClearedStage { get; init; }
    public int CapHours { get; init; }
    public int DailyCrateRateHours { get; init; }
    public int DailyCrateTokens { get; init; }
}
// Balance.cs:24-29, trong BalanceData.Config:
//   DailyResetUtcOffsetMinutes = 120,
//   Supply = new SupplyBalance { UnlockStageId = "z1s3", BaseRatePerHour = 6, RatePerClearedStage = 3,
//                                CapHours = 8, DailyCrateRateHours = 3, DailyCrateTokens = 1 },
```

```ts
// src/contracts/content.ts:245-255 — BalanceConfig có:
dailyResetUtcOffsetMinutes: number;
supply: {
  unlockStageId: StageId;
  baseRatePerHour: number;
  ratePerClearedStage: number;
  capHours: number;
  dailyCrateRateHours: number;
  dailyCrateTokens: number;
};
```

Catalog tự có (serialize `BalanceConfig`); `Version`/ETag đổi (bình thường). `ContentValidator` (`ContentValidator.cs:49-55`): `UnlockStageId` thuộc `ContentIds.Stages`; `BaseRatePerHour ≥ 1`; `RatePerClearedStage ≥ 0`; `1 ≤ CapHours ≤ 48`; `DailyCrateRateHours ≥ 0`; `DailyCrateTokens ≥ 0`. Mock `BALANCE.supply` (`src/api/mock/content.ts:264`) có đúng các giá trị trên. Client **không** đọc các hằng này để tính luật — chỉ dùng `derived.supply` (mock thì dùng, vì mock đóng vai server).

---

## 4. API

Theo mẫu lệnh hiện có: khung `CommandRunner` → 202 `{ ok: true }` + hub `profileUpdated`; lỗi → 4xx/5xx thân `ApiError`, không đẩy gì. Tệp `server/src/TramCongHuong.Api/Game/SupplyEndpoints.cs` (`MapSupplyEndpoints`, gọi trong `Program.cs:163` sau `MapProfileEndpoints`); nhóm `/api` có `RequireAuthorization()`.

```csharp
api.MapPost("/supply/collect", (HttpContext http, CommandRunner runner) => Run(http, runner, Supply.Collect));
api.MapPost("/supply/daily",   (HttpContext http, CommandRunner runner) => Run(http, runner, Supply.ClaimDaily));

static Task<IResult> Run(HttpContext http, CommandRunner runner, Func<Profile, DateTime, SupplyGrant> command) =>
    runner.RunGameAsync(http, async (s, ct) =>
    {
        var loaded = await s.ProfileAsync(ct);
        var profile = await ReconcileAsync(s, loaded, ct);   // 3.5
        var r = command(profile, s.Now);
        s.SaveProfile(r.Profile, granted: [r.Granted]);
        var battle = await s.ActiveBattleAsync(ct);
        s.PushProfile(r.Profile, battle?.Id.ToString());
    });
```

### 4.1 Bảng endpoint

| Method + path | Body | Thành công | Lỗi |
|---|---|---|---|
| `POST /api/supply/collect` | không | 202 `{ ok: true }`; hồ sơ: `materials += stored`, mốc mới, tx `supply:collect:<n>`; đẩy `profileUpdated` | 401 `unauthorized` · 403 `locked` · 409 `supplyEmpty` · 500 `saveFailed`/`internal` |
| `POST /api/supply/daily` | không | 202; `materials += dailyCrate.materials`, `tokens += 1`, `lastDailyDay = gameDay`, tx `supply:daily:<day>`; đẩy `profileUpdated` | 401 · 403 `locked` · 409 `supplyDailyClaimed` · 500 |
| `POST /api/test/clock/advance` (chỉ khi `TestClock:Enabled`, 0.6) | `{ ms: number }` | **200** `{ offsetMs, serverNow }` | 401 · 400 `validation` (`body`/`ms`/`offset`) · 404 `notFound` (tắt) |

Được phép gọi khi đang có trận dở (`profileUpdated` mang `activeBattleId`). Bảng endpoint trong chú thích `src/contracts/api.ts:406-408` có hai lệnh của trạm (không liệt kê endpoint thử nghiệm).

### 4.2 Mã lỗi

Thân lỗi là `ApiError` chuẩn (`ApiErrors.cs:68-75`; TS `src/contracts/api.ts:119-124`): `{ code, detail, formationCodes?, lockReason? }` — trạm chỉ dùng `code` và `detail`.

| Mã (C# `GameErrorCode` = `ApiErrorCode`, JSON camelCase) | HTTP | Điều kiện | `detail` | i18n (`common.json`) |
|---|---|---|---|---|
| `Locked` / `locked` (có sẵn) | 403 | chưa qua `z1s3` | `"supply"` | `error.locked` (có sẵn) |
| `SupplyEmpty` / `supplyEmpty` | 409 | `storedAt(now) < 1` khi nhận | null | `error.supplyEmpty` |
| `SupplyDailyClaimed` / `supplyDailyClaimed` | 409 | đã mở rương của ngày game hiện tại (theo hồ sơ hoặc theo sổ thưởng sau đối chiếu) | null | `error.supplyDailyClaimed` |

Nơi khai báo: `GameException.cs:7` (enum), `ApiErrors.cs:35-36` (enum, nhóm 409) và `StatusOf` (`ApiErrors.cs:104-105`, nhánh 409), `GameErrors.ToApi` (`GameSession.cs:219-220`), TS `ApiErrorCode` (`src/contracts/api.ts:90-91`).

### 4.3 Gửi lại an toàn (client)

| `CommandName` | `COMMAND_RESEND_SAFETY` (`src/state/gameCommands.ts:36-37`) | Lý do |
|---|---|---|
| `collectSupply` | `'safe'` | gửi lại không bao giờ nhận lại cùng khoảng thời gian (2.7); tệ nhất 409 `supplyEmpty` |
| `claimSupplyDaily` | `'safe'` | server từ chối bản lặp (409 `supplyDailyClaimed`) |

---

## 5. Client

### 5.1 Hợp đồng và transport

| Tệp | Nội dung |
|---|---|
| `src/contracts/profile.ts` | 3.1 (`SupplyState`, `Profile.supply`, `PROFILE_VERSION = 4`, `GrantedReward.kind`) |
| `src/contracts/api.ts` | `SupplyDerived`, `ProfileDerived.supply`, `ProfileView.serverNow`, 2 mã lỗi, bảng endpoint |
| `src/contracts/content.ts` | `BalanceConfig.dailyResetUtcOffsetMinutes`, `BalanceConfig.supply` |
| `src/api/transport.ts:98-100` | `GameTransport`: `collectSupply(): Promise<void>;` (`POST /api/supply/collect`), `claimSupplyDaily(): Promise<void>;` (`POST /api/supply/daily`) |
| `src/api/commands.ts:64-65` | `collectSupply: () => request<void>('POST', '/api/supply/collect')`, `claimSupplyDaily: () => request<void>('POST', '/api/supply/daily')` |
| `src/api/realTransport.ts` | không đổi (trải `...commands`) |
| `src/api/testing/fakeTransport.ts:111-112` | hai hàm qua `invoke` |
| `src/state/types.ts` | `CommandName` có `'collectSupply' \| 'claimSupplyDaily'` (`:168-169`); `GameCommands` có `collectSupply(): Promise<CommandResult>; claimSupplyDaily(): Promise<CommandResult>;` (`:212-214`); `Game.clock: ServerClock` (`:368`) |
| `src/state/gameCommands.ts:132-133` | 4.3; `collectSupply: () => run('collectSupply', () => transport.collectSupply())`, tương tự `claimSupplyDaily` |
| `src/state/serverClock.ts`, `game.ts`, `hooks.tsx` | 0.2 |
| `src/state/compat.ts` | `REQUIRED_CATALOG_BLOCKS = ['guild', 'balance.supply']`, `REQUIRED_VIEW_BLOCKS = ['derived.supply', 'serverNow', 'profile.supply']`; `checkCompat` → `ok \| serverOlder \| serverNewer \| incomplete`; `App.tsx` hiện `IncompatibleNotice` thay cho game khi khác `ok` |

### 5.2 Mock transport (`src/api/mock/`)

- `src/api/mock/supply.ts`: bản TS **đúng công thức 2.1–2.5** (dùng `BALANCE.supply`, `STAGES`, số nguyên): `deriveSupply(p, nowMs): SupplyDerived`, `collect(p, nowMs): number` (sửa `p` tại chỗ; ném `ApiFailure(403,'locked',{detail:'supply'})` / `ApiFailure(409,'supplyEmpty')`), `claimDaily(p, nowMs)` (403 / 409 `supplyDailyClaimed`). Ngày game theo `dailyResetUtcOffsetMinutes`. Mock không có sổ thưởng riêng nên không đối chiếu.
- `derive(p, nowMs)` (`profile.ts:34`) có `supply: deriveSupply(p, nowMs)`.
- `index.ts:317-318`: `collectSupply`/`claimSupplyDaily` qua `cmd((push) => { …; push(pushProfile()); })` (tính vào bộ đếm `fail` như lệnh khác); `__tchMock.advanceTime(ms)` (0.4).

### 5.3 Route, router, đăng ký cảnh

| Tệp | Nội dung |
|---|---|
| `src/app/route.ts` | `\| { name: 'supply' }` (`:37`); chú thích `#/supply  supply (Trạm Tiếp Tế)` (`:15`) |
| `src/app/router.ts:45` | `case 'supply':` trong nhóm route một đoạn (`n === 1 ? { name: head } : notFound()`); `formatRoute` dùng nhánh mặc định `#/supply` |
| `src/app/App.tsx` | `SCENES.supply = () => <SupplyScene />` (`:50`); `TITLE_KEY.supply = 'nav.supply'` (`:62`); `renderScreen` `case 'supply': return <SupplyScreen />;` (`:96`); import từ `../ui/screens/meta` |
| `src/ui/screens/meta/index.ts:30-31` | export `SupplyScreen`, `SupplyScene` |
| `src/ui/screens/meta/i18nKeys.test.ts:30` | `'supply'` trong `META_PREFIXES` |

### 5.4 Logic thuần + controller dùng chung (`src/ui/screens/meta/supply/`)

`logic.ts` (thuần, có test). Chỉ dùng `derived.supply` + giờ server — không dùng hằng cân bằng. Mọi hàm **toàn phần** với khối thiếu (`null`/`undefined` → giá trị trung tính, không ném):

```ts
export const HOUR_MS = 3_600_000;
export type MaybeSupply = SupplyDerived | null | undefined;
/** derived.supply ?? null. */
export function supplyOf(derived: { supply?: MaybeSupply }): SupplyDerived | null;
/** Lượng trong kho tại nowMs (cùng công thức 2.3). Thiếu/khoá → 0; anchor null → capAmount; anchor không parse được → d.storedAmount;
 *  còn lại min(capAmount, floor(ratePerHour · max(0, nowMs − anchor) / HOUR_MS)). */
export function storedAt(d: MaybeSupply, nowMs: number): number;
/** 0..5 bậc thùng hàng: stored ≤ 0 → 0; stored ≥ cap → 5; ngược lại min(5, ceil(5·stored/cap)); cap ≤ 0 → 0. */
export function fillLevel(stored: number, cap: number): 0 | 1 | 2 | 3 | 4 | 5;
/** ms tới lúc đầy = Date.parse(fullAt) − nowMs, kẹp ≥ 0; null nếu thiếu/chưa mở/isFull/fullAt null/không parse được. */
export function msUntilFull(d: MaybeSupply, nowMs: number): number | null;
/** Rương sẵn sàng: d.unlocked && (d.dailyAvailable || (nextDailyAt parse được && nowMs >= nextDailyAt)). */
export function dailyAvailableAt(d: MaybeSupply, nowMs: number): boolean;
/** ms tới rương mới; null nếu đang sẵn sàng/chưa mở/thiếu. */
export function msUntilDaily(d: MaybeSupply, nowMs: number): number | null;
/** "hh:mm", làm tròn LÊN theo phút: ≤0 → "00:00"; 59 000 → "00:01"; 17 970 000 (4:59:30) → "05:00"; 28 800 000 → "08:00"; 360 000 000 → "100:00". */
export function formatHhMm(ms: number): string;
/** t('supply.time.spoken', {h, m}) hoặc t('supply.time.spokenMinutes', {m}) khi h = 0 (cùng cách làm tròn). */
export function formatDurationSpoken(ms: number): string;
/** Huy hiệu ở sảnh: 'daily' nếu dailyAvailableAt; ngược lại 'full' nếu capAmount > 0 && storedAt ≥ capAmount; ngược lại null. Thiếu/chưa mở → null. */
export function supplyHubBadge(d: MaybeSupply, nowMs: number): 'daily' | 'full' | null;
/** Lượng đã nhận = max(0, materials − snap.materials) khi count > snap.count; null nếu hồ sơ chưa phản ánh lệnh. */
export function collectGain(snap: { count: number; materials: number }, count: number, materials: number): number | null;
/** Phần thưởng rương = chênh lệch materials/tokens khi lastDailyDay ≠ snap.day; null nếu chưa phản ánh. */
export function dailyGain(snap: { day: string | null; materials: number; tokens: number }, day: string | null, materials: number, tokens: number): { materials: number; tokens: number } | null;
/** code === benign → 'sync'; code ∈ RETRYABLE_CODES (network, saveFailed, internal) → 'silent'; còn lại → 'show'. */
export function failureAction(code: ClientErrorCode, benign: 'supplyEmpty' | 'supplyDailyClaimed'): 'sync' | 'silent' | 'show';
```

`useSupplyController.ts` — **một** controller cho cả `SupplyScene` và `SupplyScreen` (quy tắc 3.13 của `DAC-TA-GIAO-DIEN.md`):

```ts
export interface SupplyOutcome { kind: 'ok' | 'error'; text: string; /** tăng mỗi lần, làm key để chạy lại hoạt ảnh */ seq: number; amount?: number }
export interface SupplyController {
  view: ProfileView; content: ContentIndex; motionReduced: boolean;   // motionReduced = usePrefs().motionReduced
  unlocked: boolean;
  lockText: string;          // lockReasonText(requirementLockReason(d.requiredStageId, view), content)
  lockTarget: Route | null;  // { name: 'campaign', stageId: lockTargetStage(reason, view) } hoặc null
  lockGoLabel: string;       // t('supply.locked.go', { code: stageCode(...) }); '' khi không có đích
  stored: number; cap: number; rate: number; capHours: number;
  fill: number;              // min(1, stored / cap), cap 0 → 0
  fillLevel: 0 | 1 | 2 | 3 | 4 | 5;
  isFull: boolean;           // cap > 0 && stored ≥ cap
  firstFill: boolean;        // unlocked && d.accrualStartAt === null
  fullInText: string | null; // formatHhMm(msUntilFull); null khi đầy
  fullInSpoken: string | null;
  canCollect: boolean;       // unlocked && stored ≥ 1 && !collecting
  collecting: boolean;       // usePending('collectSupply')
  collect(): Promise<void>;
  collectOutcome: SupplyOutcome | null;
  daily: {
    available: boolean;      // dailyAvailableAt(d, now)
    materials: number; tokens: number;   // d.dailyCrate
    nextInText: string | null; nextInSpoken: string | null;
    claiming: boolean;       // usePending('claimSupplyDaily')
    claim(): Promise<void>;
    outcome: SupplyOutcome | null;
  };
}
export function useSupplyController(): SupplyController;
```

Quy tắc controller:
- `now = useServerNow(1000)`; mọi số hiển thị tính từ `logic.ts` với `now`. Controller đọc thẳng `view.derived.supply` (cổng tương thích 5.1 đã bảo đảm có).
- **Lượng đã nhận chính xác:** trước khi gửi, chụp `{ count: profile.supply.collectCount, materials }`; khi hồ sơ mới có `collectCount` lớn hơn → `amount = collectGain(...)` → `collectOutcome = { kind:'ok', text: t('supply.collectOk', { amount }), amount, seq }`, `audio.play('reward')`. Rương: chụp `{ day: lastDailyDay, materials, tokens }`; khi `lastDailyDay` đổi → `t('supply.daily.ok', { materials, tokens })` từ `dailyGain`, `audio.play('reward')`. (Không dựa vào thứ tự 202 / hub — hub đẩy chạy nền trong `HubOutbox`.)
- Lỗi (theo `failureAction`): `supplyEmpty` / `supplyDailyClaimed` → **không** hiện lỗi, gọi `game.commands.sync()`; lỗi thử lại được → không làm gì (toast "Thử lại" của `gameCommands` lo); `locked` và lỗi khác → `outcome = { kind:'error', text: errorText(code) }`.
- Không lưu state ngoài React (không sessionStorage): rời màn là mất thông báo — chấp nhận.

### 5.5 Sảnh: toà nhà thật thay chỗ "Chưa mở"

**Cảnh (`HubWorld.tsx:458-545`):** toà nằm giữa bến tàu và toà Bang Hội:

```tsx
<Building
  id="supply" x={3640} w={360} h={300} name={names.supply} icon="gift"
  to={{ name: 'supply' }} locked={!supplyOpen}
  testId="hub-shortcut-supply" destination="supply"
  badge={supplyBadge ? { text: '!', testId: 'hub-shortcut-supply-badge' } : undefined}
  note={supplyNote.join('. ')} art={<SupplyArt />}
  plate={supply !== null && supply.unlocked
    ? <span className="hw-b__rating">{t('hub.status.supply', { amount: formatNumber(supplyStored), cap: formatNumber(supply.capAmount) })}</span>
    : <span className="hw-b__reason" data-testid="hub-shortcut-supply-reason"><Icon name="lock" size={20} />{supplyLockText}</span>}
/>
```

với `supply = supplyOf(derived)`, `supplyOpen = supply !== null && supply.unlocked`, `supplyNow = useServerNow(30_000)`, `supplyStored = storedAt(supply, supplyNow)`, `supplyBadge = supplyHubBadge(supply, supplyNow)`, `supplyLockText` = `t('app.featureUnavailable')` khi khối thiếu, `''` khi mở, ngược lại lý do khoá như 5.4; `supplyNote` = [trạng thái (`hub.status.supply` hoặc `supplyLockText`)] + (`'daily'` → `t('hub.supply.daily')`; `'full'` → `t('hub.supply.full')`). Tranh toà `SupplyArt` (`HubWorld.tsx:281`). Toà vẫn là `<a>` khi khoá (giống Đấu trường): vào trạm để xem lý do.

**Màn đáp ứng (`HubScreen.tsx`):** **không** thêm vào `SHORTCUTS` vì `HarborPromenade` cố định 4 điểm dừng. Component `SupplyShortcutTile` (`HubScreen.tsx:293-322`) render trong `<li>` thứ 5 của `ul.mt-hub__shortcut-list` (`:137`; ô Bang Hội là `<li>` thứ 6), lớp `mt-hub__shortcut`: `<a href="#/supply" data-destination="supply" data-testid="hub-shortcut-supply">`, biểu tượng `gift`, nhãn `t('hub.shortcut.supply')`; huy hiệu `IconTag icon="gift" tone="signal" testId="hub-shortcut-supply-badge"` (chữ `hub.supply.daily`/`hub.supply.full`) khi `badge`; khoá (hoặc khối thiếu) → thêm `IconTag icon="lock"` chữ `hub.stage.closed` và dòng trạng thái `span.mt-hub__shortcut-status[data-testid="hub-shortcut-supply-reason"]` (lý do khoá hoặc `app.featureUnavailable`); mở → dòng trạng thái `hub.status.supply` (không testid). `useServerNow(30_000)`. Vùng chạm ≥ 44 (e2e `layout-360.mobile.spec.ts:339-345` quét `a[data-testid^="hub-shortcut-"]`).

### 5.6 Màn đáp ứng `SupplyScreen` (viewport không phải sân khấu)

Tệp `supply/SupplyScreen.tsx` + `SupplyScreen.css` (`.mt-screen--supply` rộng tối đa 720, căn giữa); dùng `useSupplyController()`; khung `ScreenFrame name="supply"` (→ `data-testid="screen-supply"`), `title = t('supply.title')`, `subtitle = t('supply.subtitle')`, `back = { to: { name: 'hub' }, label: t('common.backToHub') }`. Một cột ở 360 px, không cuộn ngang:

1. **Khoá:** `Notice tone="signal" icon="lock" role="note" testId="supply-locked"` — tiêu đề `strong` `supply.locked.title`, `p[data-testid="supply-locked-reason"]` (`lockText`), `p` `supply.locked.preview`, `LinkButton variant="primary" icon="campaign" data-testid="supply-locked-go"` tới `lockTarget` (không dựng khi `lockTarget = null`). Không dựng hai thẻ dưới.
2. **Thẻ kho** (`section.panel.panel--default.sl-card[data-testid="supply-storage"]`, `h2.panel__title` `supply.storage.title`): `p[data-testid="supply-stored"]` (`data-amount`, `data-cap`, `aria-label = supply.storage.amountLabel`, chữ `supply.storage.amount`); thanh `div.meter__track.meter__track--ok[role="meter"][data-testid="supply-meter"]` (`aria-valuemin=0`, `aria-valuemax=cap`, `aria-valuenow=stored`, `aria-label=supply.storage.title`, `.meter__fill` rộng `round(fill·100)%`); `IconTag icon="warning" tone="amber" testId="supply-full-chip"` khi đầy, hoặc `span[data-testid="supply-full-at"]` (`aria-label` dùng `fullInSpoken`) bọc `IconTag icon="hourglass" tone="signal"`; `IconTag icon="gift" tone="amber" testId="supply-first-fill"` khi `firstFill`; `p[data-testid="supply-rate"]` (`supply.storage.rate` + `span` `supply.storage.rateHint`); `Button variant="primary" size="lg" block icon="materials" data-testid="supply-collect"` (`aria-disabled` khi `!canCollect && !collecting`, `busy` khi `collecting`, bấm khi không nhận được thì bỏ qua); `p[role="status"][data-testid="supply-collect-status"]` (kết quả: `IconTag` `check`/`ok` hoặc `warning`/`danger`; chưa có kết quả và `stored < 1` → chữ `supply.storage.empty`).
3. **Thẻ rương** (`section.panel…[data-testid="supply-daily"][data-state="available|claimed"]`, `h2` `supply.daily.title`): `div[data-testid="supply-daily-contents"]` (nhãn `supply.daily.contents` + `IconTag materials amber` "+N Đồng Vàng" + `IconTag tokens signal` "+N Hải Lệnh"); sẵn sàng → `Button variant="secondary" size="md" block icon="gift" data-testid="supply-daily-claim"` (`busy` khi `claiming`, nhãn `supply.daily.claimBusy` lúc bận); đã nhận → `IconTag icon="check" tone="ok" testId="supply-daily-claimed"` + `span[data-testid="supply-daily-next"]` (`aria-label` dùng `nextInSpoken`); `p` `supply.daily.resetNote`; `p[role="status"][data-testid="supply-daily-status"]`.

Cùng `data-testid`, nhãn, khoá i18n với cảnh (6.6). Không hoạt ảnh ngoài chuyển màu.

---

## 6. Giao diện (cảnh `SupplyScene`)

Tệp `supply/SupplyScene.tsx`, `SupplyScene.css`, `SupplyArt.tsx` (SVG: `SupplyDepotArt`, `SupplyChestArt`). Chỉ dùng bộ kit: `SceneFrame`, `StageCta`, lớp `st-*`; `position: absolute`, px thiết kế; không `@media` bề rộng, không `vw/vh`, không `fixed/sticky` (`DAC-TA-GIAO-DIEN.md` 3.13 quy tắc 1–7). Gốc: `<SceneFrame name="supply" title={t('supply.title')} subtitle={t('supply.subtitle')} backdrop="sea" tone="day">` (→ `screen-supply`, nút `scene-back` về bến cảng mặc định, pill tài nguyên `res-materials`/`res-tokens` có sẵn).

### 6.1 Bản đồ vùng (sân khấu 1600 × H, H = 900–1000; dải đầu 0–110 thuộc `SceneFrame`)

| Vùng | Định vị (px thiết kế) | Vật liệu | Nội dung |
|---|---|---|---|
| A. Kho hàng (tranh) | `.sp-depot`: `left 40; top 130; width 820; bottom 40` | SVG nội tuyến `viewBox 0 0 820 760`, `preserveAspectRatio="xMidYMax meet"`, `aria-hidden` | 6.2; luôn dựng (cả khi khoá) |
| B. Bảng kho | `.sp-storage`: `left 900; top 130; width 660; height 470` | `.st-frame.st-frame--dark` + `h2.st-plate` đè mép trên (`top −26`) | 6.3 |
| C. Rương hằng ngày | `.sp-daily`: `left 900; top 630; width 660; bottom 40` (cao 230–330) | `.st-paper.st-paper--note` | 6.3 |
| D. Cửa sổ khoá (chỉ khi khoá) | `.st-window.sp-locked`: rộng 640, `left 1230px; top 50%` (tâm nằm giữa vùng B + C) | khung tối của kit, `h2.st-plate.st-window__title` | 6.4; khi khoá KHÔNG dựng B và C, tranh A ở trạng thái khoá (`data-locked`) |

### 6.2 Tranh kho hàng (CSS/SVG gốc, không ảnh ngoài)

`<div className="sp-depot" data-testid="supply-depot" data-fill-level={0..5} data-full={isFull} data-locked={!unlocked || undefined} data-anim={'collect' | undefined} role="img" aria-label={t('supply.depot.label', { percent })}>` (`percent = round(fill·100)`).

Màu là hằng trong `SupplyArt.tsx` (mực `#1b2a33`, tường giấy `#d9c9a0`, mái `#2c6c86`, gỗ thùng `#a2683a`/`#b98a55`, đồng thau `#c9973f`/`#efc56e`), lấy từ tranh toà ở sảnh (`HubWorld.tsx:281`) để nhất quán.

- Nền trước: bến gỗ, cọc neo + dây thừng.
- Nhà kho: thân giấy, mái xanh, viền mực; khung cửa lớn (gỗ `x 128–432`, sàn `y 640`).
- **Chồng thùng 5 bậc** trong cửa (`g.sp-tier--1` dưới cùng … `--5` trên cùng, mỗi bậc cao 72, 3 thùng ở `x 150/240/330`): bậc `i ≤ fillLevel` → thùng gỗ; bậc `i > fillLevel` → chỉ nét đứt đồng thau sáng (opacity .3, `9 7`) — "chỗ trống".
- Hàng thùng phuy bên phải cửa (`x 560/612/664`): hiện `ceil(fillLevel/2)` phuy (0–3); khoá → 0.
- Cần cẩu gỗ (`x ≈ 596–762`) với dây + móc treo bao tải; móc lắc (`@keyframes sp-sway` 4 s, ±3°).
- Cờ đuôi nheo trên mái: hạ (`translateY(26px)`) khi chưa đầy; **kéo lên + quầng sáng nhấp nháy 2 s** (`sp-glow`) khi `data-full="true"` và không khoá.
- Khoá (`data-locked`): `filter: grayscale(.8) brightness(.8)`, cửa đóng (hai cánh ván) + hai xích chéo và ổ khoá đồng, không thùng/phuy, móc đứng yên, cờ hạ.

### 6.3 Bảng kho (B) và rương (C)

B — `section.sp-storage.st-frame.st-frame--dark` `data-testid="supply-storage"` `aria-labelledby` → `h2.st-plate` "Kho Đồng Vàng". Thứ tự dọc:

| Thứ tự | Phần tử | `data-testid` | Ghi chú |
|---|---|---|---|
| 1 | Số lớn `stored/cap` (`p.sp-stored`, biểu tượng `materials` 44, chữ 64/900 `tabular-nums`) | `supply-stored` (`data-amount`, `data-cap`) | `aria-label = t('supply.storage.amountLabel', { amount, cap })`; chữ nhìn thấy `aria-hidden` |
| 2 | Thanh `div.st-meter.sp-meter` rộng 596, cao 28, `--value: fill` | `supply-meter` | `role="meter"`, `aria-valuemin=0`, `aria-valuemax=cap`, `aria-valuenow=stored`, `aria-label=t('supply.storage.title')`; đầy → thêm `.st-meter--coral` |
| 3a | Chip `.st-chip--info` (icon `hourglass`) "Đầy sau 05:12" | `supply-full-at` | khi chưa đầy và có `fullInText`; `aria-label = t('supply.storage.fullIn', { time: fullInSpoken })`; không nằm trong vùng live |
| 3b | Chip `.st-chip--warn` (icon `warning`) "Kho đã đầy — nhận ngay kẻo phí" | `supply-full-chip` | khi đầy |
| 4 | Chip `.st-chip--brass` (icon `gift`) "Trạm vừa mở cửa: kho đã chất đầy sẵn cho bạn" | `supply-first-fill` | chỉ khi `firstFill`; cùng hàng `.sp-chips` với 3a/3b |
| 5 | `div.sp-rate`: dòng 18 px `--text-dim` "+15 Đồng Vàng mỗi giờ · chứa tối đa 8 giờ" + dòng gợi ý 16 px `supply.storage.rateHint` | `supply-rate` | |
| 6 | Dòng trạng thái `p.sp-status` | `supply-collect-status` | `role="status"`; ok: chip `--ok` icon `check`; lỗi: chip `--warn` icon `warning`; chưa có kết quả và `stored < 1` → chữ `supply.storage.empty` |
| 7 | `StageCta className="btn--primary sp-collect"` neo `left 32; right 32; bottom 32` (cao ≥ 84), icon `materials` | `supply-collect` | nhãn: bận → `supply.collectBusy`; `stored ≥ 1` → `t('supply.collect', { amount })`; ngược lại `supply.collectNone`. `disabled = !canCollect`, `busy = collecting` (kit đặt `aria-disabled="true"` khi tắt hoặc bận, `aria-busy="true"` khi bận). **Nút chính duy nhất** của cảnh |

C — `section.sp-daily.st-paper.st-paper--note` `data-testid="supply-daily"` `data-state="available|claimed"`, `aria-labelledby` → `h2.sp-daily__title` `supply.daily.title` (chữ `--ink`):

| Phần tử | `data-testid` | Ghi chú |
|---|---|---|
| Rương SVG `svg.sp-chest` 136 × 119 (viewBox 160 × 140) bên trái; `data-open` khi `claimed` (nắp xoay −35°, rỗng), `data-burst` khi vừa mở; `available` → 3 tia sáng | — (`aria-hidden`) | |
| Nội dung: nhãn `supply.daily.contents` + chip `.st-chip--brass` "+45 Đồng Vàng" (icon `materials`) + chip `.st-chip--info` "+1 Hải Lệnh" (icon `tokens`) | `supply-daily-contents` | tên tài nguyên qua `resourceName` |
| Nút `button.st-btn.sp-daily__claim` (cao ≥ 56, rộng ≥ 200, icon `gift`) "Mở rương" | `supply-daily-claim` | chỉ khi `available`; bấm phát âm `tap`; bận: `aria-busy` + `aria-disabled`, nhãn `supply.daily.claimBusy`, bấm lại bị bỏ qua |
| Chip `.st-chip--ok` (icon `check`) "Đã nhận hôm nay" | `supply-daily-claimed` | khi `claimed` |
| `span.sp-daily__next` "Rương mới sau 13:04" | `supply-daily-next` | khi `claimed` và có `nextInText`; `aria-label` dùng `nextInSpoken` |
| Ghi chú 16 px `--ink-soft` "Rương mới mỗi ngày lúc 05:00 (giờ Việt Nam)." | — | |
| Trạng thái `p.sp-status` | `supply-daily-status` | `role="status"`; ẩn khi rỗng |

### 6.4 Trạng thái khoá

`div.st-window.sp-locked` `data-testid="supply-locked"`: `h2.st-plate.st-window__title` `supply.locked.title`; thân: `p.sp-locked__reason` `data-testid="supply-locked-reason"` (icon `lock` 26 + `lockText`, vd. "Qua màn 1-3 — Quán Rượu Ven Cầu để mở"), `p` `supply.locked.preview`, `StageCta className="btn--primary sp-locked__cta" icon="campaign" to={lockTarget}` `testId="supply-locked-go"` nhãn `lockGoLabel` (nút chính duy nhất khi khoá; `lockTarget = null` → không dựng nút). Tranh A vẫn hiện ở trạng thái khoá (6.2).

### 6.5 Phản hồi, hoạt ảnh, giảm chuyển động

Cờ thời gian bằng `useFlash(key, ms, motionReduced)` trong `SupplyScene.tsx`: bật khi `seq` của kết quả `ok` đổi, tắt hẳn khi giảm chuyển động. CSS tắt mọi `animation`/`transition` liên quan dưới `[data-motion='reduced']` và `@media (prefers-reduced-motion: reduce)`.

| Sự kiện | Hoạt ảnh (bình thường) | Giảm chuyển động (`motionReduced`) |
|---|---|---|
| Đang gửi nhận/mở | CTA `aria-busy`; depot không đổi | như nhau |
| Nhận thành công (`collectOutcome.seq` mới) | `data-anim="collect"` 600 ms: một chồng thùng "bóng" (`g.sp-ghost`, `fillLevel(amount, cap)` bậc) trượt phải 120 px + mờ dần (`sp-take`, ease-out); chữ nổi `+N` (`span.sp-float`, `data-testid="supply-collect-float"`, `aria-hidden`) bay lên 60 px trong 900 ms rồi biến mất; âm `reward` (từ controller) | không `data-anim`, không bóng, không chữ nổi; bậc thùng đổi ngay; vẫn có `supply-collect-status` + âm |
| Mở rương thành công | tia sáng bùng 900 ms (`data-burst`, `sp-rays`); nắp xoay −35° trong 300 ms khi chuyển sang `claimed` | không bùng; nắp mở tĩnh |
| Lỗi | chip `--warn` trong `*-status`, không rung | như nhau |
| Kho đầy | cờ kéo lên + quầng nhấp nháy 2 s lặp | cờ kéo lên tĩnh, không nhấp nháy |
| Móc cẩu | lắc 4 s lặp | đứng yên |
| Kho trống | mọi bậc nét đứt; CTA tắt "Chưa có gì để nhận" | như nhau |

### 6.6 `data-testid` (chung cho cảnh và màn đáp ứng trừ chỗ ghi "chỉ cảnh")

| testid | Phần tử | Thuộc tính kiểm được |
|---|---|---|
| `screen-supply` | gốc màn | — |
| `supply-depot` | tranh kho (chỉ cảnh) | `data-fill-level`, `data-full`, `data-locked` (`"true"` khi khoá), `data-anim` |
| `supply-storage` | thẻ/bảng kho | — |
| `supply-stored` | số trong kho | `data-amount`, `data-cap` |
| `supply-meter` | thanh chứa (phần tử `role="meter"` riêng) | `aria-valuenow`, `aria-valuemax` |
| `supply-full-at` | "Đầy sau hh:mm" | `aria-label` |
| `supply-full-chip` | "Kho đã đầy…" | — |
| `supply-first-fill` | chip quà mở cửa | — |
| `supply-rate` | dòng tốc độ | — |
| `supply-collect` | nút nhận | `aria-disabled`, `aria-busy` |
| `supply-collect-status` | kết quả nhận | `role=status` |
| `supply-collect-float` | chữ `+N` (chỉ cảnh, không có khi giảm chuyển động) | — |
| `supply-daily` | thẻ rương | `data-state` = `available` \| `claimed` |
| `supply-daily-contents` | nội dung rương | — |
| `supply-daily-claim` | nút mở rương | `aria-busy` |
| `supply-daily-claimed` | chip đã nhận | — |
| `supply-daily-next` | đếm ngược rương mới | — |
| `supply-daily-status` | kết quả mở rương | `role=status` |
| `supply-locked` | khối khoá | — |
| `supply-locked-reason` | lý do khoá | — |
| `supply-locked-go` | nút tới màn yêu cầu | `href` = `#/campaign/<stageId>` |
| `hub-shortcut-supply` | toà nhà (cảnh sảnh) / ô lối vào (sảnh dọc) | `data-locked` (cảnh), `data-destination="supply"` |
| `hub-shortcut-supply-badge` | huy hiệu | — |
| `hub-shortcut-supply-reason` | lý do khoá ở sảnh (chỉ khi khoá) | — |

### 6.7 Khoá i18n

`locales/vi/meta.json`:

| Khoá | Tiếng Việt |
|---|---|
| `supply.title` | Trạm Tiếp Tế |
| `supply.subtitle` | Kho hàng của bến — Đồng Vàng tự về mỗi giờ |
| `supply.depot.label` | Kho hàng đã đầy {percent}% |
| `supply.storage.title` | Kho Đồng Vàng |
| `supply.storage.amount` | {amount}/{cap} |
| `supply.storage.amountLabel` | Đang chứa {amount} trên tối đa {cap} Đồng Vàng |
| `supply.storage.fullIn` | Đầy sau {time} |
| `supply.storage.full` | Kho đã đầy — nhận ngay kẻo phí |
| `supply.storage.rate` | +{rate} Đồng Vàng mỗi giờ · chứa tối đa {hours} giờ |
| `supply.storage.rateHint` | Qua thêm màn chiến dịch để tăng lượng mỗi giờ. |
| `supply.storage.empty` | Kho đang trống — quay lại sau ít phút. |
| `supply.firstFill` | Trạm vừa mở cửa: kho đã chất đầy sẵn cho bạn |
| `supply.collect` | Nhận {amount} Đồng Vàng |
| `supply.collectNone` | Chưa có gì để nhận |
| `supply.collectBusy` | Đang chuyển hàng… |
| `supply.collectOk` | Đã chuyển {amount} Đồng Vàng lên tàu. |
| `supply.daily.title` | Rương tiếp tế hằng ngày |
| `supply.daily.contents` | Trong rương |
| `supply.daily.claim` | Mở rương |
| `supply.daily.claimBusy` | Đang mở… |
| `supply.daily.claimed` | Đã nhận hôm nay |
| `supply.daily.next` | Rương mới sau {time} |
| `supply.daily.ok` | Đã nhận {materials} Đồng Vàng và {tokens} Hải Lệnh. |
| `supply.daily.resetNote` | Rương mới mỗi ngày lúc 05:00 (giờ Việt Nam). |
| `supply.locked.title` | Trạm Tiếp Tế chưa mở |
| `supply.locked.preview` | Khi mở, Đồng Vàng tự tích luỹ theo giờ và mỗi ngày có một rương tiếp tế miễn phí. |
| `supply.locked.go` | Tới màn {code} |
| `supply.time.spoken` | {h} giờ {m} phút |
| `supply.time.spokenMinutes` | {m} phút |
| `hub.shortcut.supply` | Trạm Tiếp Tế |
| `hub.status.supply` | {amount}/{cap} Đồng Vàng trong kho |
| `hub.supply.full` | Kho đầy, nhận ngay |
| `hub.supply.daily` | Rương hôm nay chưa mở |

Dùng lại khoá có sẵn: lý do khoá `meta.unlock.stage` ("Qua màn {code} — {name} để mở"), tên toà `hub.stage.b.supply`, thẻ khoá ở sảnh dọc `hub.stage.closed` ("Chưa mở").

`locales/vi/common.json`:

| Khoá | Tiếng Việt |
|---|---|
| `nav.supply` | Trạm Tiếp Tế |
| `error.supplyEmpty` | Kho chưa có Đồng Vàng để nhận. |
| `error.supplyDailyClaimed` | Hôm nay bạn đã mở rương tiếp tế rồi. |

Dùng lại: `app.featureUnavailable` ("Chưa sẵn sàng") khi máy chủ không gửi khối `supply` (5.5).

---

## 7. Kiểm thử

### 7.1 Unit — `TramCongHuong.Game.Tests` (giờ truyền thẳng, không chờ)

`GameCalendarTests.cs`: `Bang_dac_ta_muc_0_1` (năm dòng bảng 0.1), `Bien_21_59_59_999_va_22_00_00_000`, `Nam_ISO_khong_phai_nam_lich` (`2027-01-03`, `2026-12-28` → `2026-W53`), `Kind_Local_bi_tu_choi_con_Unspecified_coi_nhu_UTC`, `Do_dich_tuy_chinh_duoc_va_mac_dinh_lay_tu_Balance`, `FormatUtc_va_TryParseUtc_khu_hoi`, `TryParseUtc_tu_choi` (thiếu `.fff`, `…+07:00`, năm 1999/2201, rác), `TryParseUtc_nhan_bien_nam_2000_va_2200`.

`SupplyTests.cs` (dựng hồ sơ bằng `T.ClearedUpTo`/`T.Cleared`, `TestSupport.cs`):

| Nhóm | Test |
|---|---|
| Khoá | `Chua_qua_z1s3_thi_khoa_va_Derive_tra_bang_chua_mo`, `Khong_phu_thuoc_phe_hay_tutorial` |
| Bảng 2.1 | `Toc_do_suc_chua_ruong_theo_tien_do` (c = 3, 4, 8, 12) |
| Ví dụ 2.4 | `Anchor_null_thi_day_san_va_Collect_tra_dung_suc_chua`, `Vi_du_nhan_mot_phan_giu_phan_le` (gồm `−1 ms` → 0, `+0` → 1 ở `10:32:00Z`), `Vi_du_nhan_khi_day_mat_phan_vuot`, `Vi_du_bam_lai_ngay_la_SupplyEmpty`, `Vi_du_qua_man_moi_ap_dung_hoi_to` |
| Sức chứa, đồng hồ | `Kep_suc_chua_sau_100_gio`, `FullAt_khop_thoi_diem_StoredAt_cham_suc_chua`, `Dong_ho_lui_kho_dung_yen_khong_nem_va_ruong_van_khoa` |
| Rương | `Ruong_mo_cong_dung_roi_khoa_cung_ngay_qua_22h_mo_lai`, `Ruong_tinh_theo_tien_do_luc_mo` |
| Biên, thuần | `Materials_gan_tran_bi_kep_nhung_moc_van_doi`, `Ham_thuan_dau_vao_khong_doi`, `Vong_recentTx_giu_16_phan_tu_cuoi_sau_20_lan_nhan`, `Rewards_Grant_Supply_idempotent_theo_tx_va_vong_16` |
| Hồ sơ, migrate | `Ho_so_moi_co_supply_mac_dinh_va_json_dung_4_truong`, `Migrate_v3_len_v4_chi_them_supply_va_giu_moi_truong_khac`, `Migrate_v3_bo_qua_khoi_supply_lac_vao`, `V1_v2_di_het_chuoi_len_v4` |
| Sanitizer (3.3) | `Sanitizer_moc_sai_dinh_dang_thanh_null_va_chuan_hoa_moc_hop_le`, `Sanitizer_chua_mo_thi_moc_null`, `Sanitizer_lastDailyDay`, `Sanitizer_recentTx_loc_tien_to_bo_trung_cat_16_va_nang_collectCount`, `Sanitizer_collectCount_kep_mien_va_mac_dinh` |
| Đặt lại, hằng | `Reset_giu_lastDailyDay_va_xoa_phan_con_lai`, `Ma_loi_va_balance_dung_dac_ta` |
| Đối chiếu sổ (3.5) | `ReconcileWithLedger_nang_collectCount_len_so_lon_nhat_cua_so_va_giu_dinh_dang_tx`, `ReconcileWithLedger_nang_lastDailyDay_khi_so_da_co_ruong_cua_ngay_do`, `MaxCollectTx_lay_so_lon_nhat_theo_so_khong_theo_chuoi` |

Test cũ đã sửa theo phiên bản/chữ ký: `OnboardingTests.cs` (`Profile.CurrentVersion` = 4; migrate v2 → hiện hành thêm đúng 3 khoá `faction`, `onboarding`, `supply`), `LadderViewTests.cs` (`ProfileDerivedBuilder.Build(p, T.Now)`), `Api.Tests/ProfileCommandTests.cs` (version 4). Không sửa `Balance/*` (2.9).

### 7.2 Tích hợp — `TramCongHuong.Api.Tests/SupplyTests.cs` (đồng hồ giả, 0.3)

Hầu hết test: `await using var api2 = api.CreateClocked();` rồi `UnlockedAsync(api2)` — tạo người chơi, sync, sửa hồ sơ trong DB tới "đã qua z1s1–z1s3, tutorial xong" bằng `EditProfileAsync`.

| Test | Các bước | Kỳ vọng |
|---|---|---|
| `Khoa_khi_chua_qua_z1s3` | hồ sơ mới; collect, daily | 403 `locked`, `detail` `supply`; không có `profileUpdated` (`Hub.ExpectNothingAsync`) |
| `Sync_co_serverNow_va_derived_supply` | sync | `serverNow` = `FormatUtc(clock)`; `unlocked`, `requiredStageId z1s3`, `ratePerHour 15`, `capAmount 120`, `capHours 8`, `storedAmount 120`, `accrualStartAt null`, `fullAt null`, `isFull true`, `dailyAvailable true`, `nextDailyAt` đúng, `dailyCrate 45/1`; `profile.supply` đúng 4 trường; version 4 |
| `Qua_mo_cua_va_nhan_lai` | collect; collect | 202 + `materials` +120, mốc = giờ đồng hồ giả, `collectCount 1`, `storedAmount 0`; lần 2 → 409 `supplyEmpty`, không đẩy hub |
| `Tich_luy_theo_gio` | collect; `Advance(1h)`; sync; collect | `storedAmount 15`; nhận +15 |
| `Giu_phan_le_khi_nhan_mot_phan` | collect; `Advance(150 min)`; collect (+37, mốc lùi 2 phút so với giờ hiện tại); `Advance(1 min)`; collect; `Advance(1 min)`; collect | 409 `supplyEmpty` (mới 3 phút = 0,75 đơn vị); rồi +1 (đủ 4 phút) |
| `Suc_chua_kep_va_khi_day_thi_nhan_het` | collect; `Advance(30h)`; sync; collect | `storedAmount 120`, `isFull true`, `fullAt null`; nhận +120 |
| `Ruong_qua_bien_reset_05h_gio_Viet_Nam` | `SetUtcNow(NextDailyResetUtc(now) − 1 s)`; daily; daily; `Advance(2 s)`; daily | 202 (+45, +1, `lastDailyDay`, `dailyAvailable false`); 409 `supplyDailyClaimed`; 202; `tokens` +2 tổng; sổ có `supply:daily:<ngày 1>`, `supply:daily:<ngày 2>` |
| `Dong_thoi_hai_lenh_nhan_chi_mot_thanh_cong` | `Task.WhenAll` 2× collect (kho đầy sẵn) | đúng một 202 + một 409 `supplyEmpty`; `materials` +120 một lần; một `profileUpdated`; sổ đúng `supply:collect:1` |
| `Dong_thoi_ba_lenh_mo_ruong_chi_mot_thanh_cong` | `Task.WhenAll` 3× daily | một 202, hai 409 `supplyDailyClaimed`; sổ một dòng |
| `So_thuong_co_payload` | collect; daily | dòng `supply:collect:1` payload `kind "supplyCollect"`, `reward.materials 120`, `reward.tokens 0`; dòng daily `kind "supplyDaily"`, 45/1 |
| `Dang_co_tran_do_van_nhan_duoc_va_profileUpdated_mang_activeBattleId` | bắt đầu trận z1s4; collect; daily | 202; `activeBattleId` = id trận ở cả hai |
| `Dat_lai_ho_so_van_khoa_ruong_cua_cung_ngay` | daily; collect; reset; sửa hồ sơ qua z1s3; daily; collect | sau reset: `collectCount 0`, `recentTx` rỗng, `lastDailyDay` giữ, sổ `supply:*` rỗng; daily → 409; collect → kho đầy sẵn (+120) |
| `Hinh_dang_loi_409_supplyEmpty` | collect; collect | thân lỗi chỉ gồm trường của `ApiError` (`code`, `detail` = null, …) |
| `Ho_so_v3_trong_DB_len_v4_va_nhan_duoc_qua_mo_cua` | hạ hồ sơ trong DB về v3 (bỏ `supply`); sync | version 4 (cả cột `version` trong DB), `storedAmount 120`, `dailyAvailable true` |
| `Ho_so_mat_khoi_supply_nhung_so_con_dong_cu_van_nhan_duoc_tx_nang_len_khong_ket_500` | 2× collect (sổ: `:1`, `:2`); thay khối `supply` bằng mặc định (mốc = bây giờ); `Advance(1h)`; collect; `Advance(1h)`; collect | hồ sơ trước lệnh `collectCount 0`; lệnh thành công với `collectCount 3`, sổ `:1, :2, :3`; lần sau `:4` |
| `Ho_so_mat_lastDailyDay_nhung_so_da_co_ruong_hom_nay_thi_409_chu_khong_500` | daily; xoá khối `supply`; daily; `Advance(1 ngày)`; daily | 409 `supplyDailyClaimed`, không đẩy hub, sổ một dòng daily; ngày kế tiếp 202 |

Nhóm "Chốt TestClock" (0.6):

| Test | Kỳ vọng |
|---|---|
| `Production_cung_TestClock_Enabled_tu_choi_khoi_dong` | `UseEnvironment("Production")` + `TestClock:Enabled=true` (+ `Jwt:Key` thử) → `CreateClient()` ném, thông điệp chứa `TestClock:Enabled` |
| `Moi_truong_khac_Development_Testing_cung_tu_choi` (`Staging`) | khởi động ném |
| `Production_tat_TestClock_khoi_dong_binh_thuong_va_route_khong_ton_tai` | `POST /api/test/clock/advance` → 404 |
| `Development_khong_tu_bat_TestClock_phai_bat_tuong_minh_va_van_duoc_chap_nhan_khi_bat` | Development mặc định → 404; Development + `TestClock:Enabled=true` → 200 |
| `Testing_mac_dinh_endpoint_clock_tra_404_notFound` | 404, `code "notFound"` |
| `Testing_bat_TestClock_advance_lech_rieng_tung_nguoi_choi` | không đăng nhập → 401; advance `3_600_000` → 200 `offsetMs 3600000`, `serverNow` = giờ + 1 h, không đẩy hub; sync → `serverNow` lệch đúng +1 h; người chơi khác không lệch; advance `1` → `offsetMs 3600001` |
| `TestClock_ms_sai_tra_400_validation_ms` | `ms` = `0`, `-5`, `1.5`, `2592000001`, `1e30`, thiếu → 400 `validation`, `detail "ms"` |
| `TestClock_vuot_tong_do_lech_400_validation_offset` | 13 × 30 ngày được; lần 14 → 400 `validation`, `detail "offset"` |
| `TestClock_lech_gio_lam_kho_cua_chinh_nguoi_do_tang` | collect; advance 1 h; sync → `storedAmount 15`; collect → +15 |
| `GameClock_NowFor_theo_tung_nguoi_khi_TestClock_bat` | `NowFor(a)` = giờ + 5 s sau advance 5 000, `NowFor(b)` không lệch, theo `Clock.Advance`, `Kind = Utc` |
| `GameClock_NowFor_bang_TimeProvider_khi_TestClock_tat` | `NowFor` = `TimeProvider` |
| `Appsettings_da_commit_deu_TAT_TestClock_ke_ca_Development_phai_bat_tuong_minh_bang_bien_moi_truong` | `appsettings.json` và `appsettings.Development.json` đều `TestClock:Enabled == false` |
| `ManualTimeProvider_chi_tien` | `Advance` âm / `SetUtcNow` lùi → `ArgumentOutOfRangeException` |

### 7.3 Client — Vitest

- `src/state/serverClock.test.ts`: offset = `serverNow − now` lúc nhận và `now()` cộng offset; nhiễu độ trễ bị bỏ qua, mẫu tốt hơn được nhận, bước nhảy > `CLOCK_JUMP_MS` nhận ngay, hết `CLOCK_WINDOW_MS` thì lấy mẫu mới; chuỗi hỏng giữ offset, `reset()` về 0; `createGame` gọi `adopt` TRƯỚC `profile.set`.
- `src/state/compat.test.ts`: `checkCompat` (`ok`, chưa có dữ liệu → `ok`, thiếu `guild`/`balance.supply` → `incomplete`, `serverOlder`/`serverNewer`, khối `null` tính là thiếu) và `hasPath`.
- `supply/logic.test.ts`: `storedAt` (khoá → 0, anchor null → cap, đồng hồ lùi → 0, làm tròn xuống, kẹp cap, các ví dụ 2.4); `fillLevel`; `msUntilFull`; `dailyAvailableAt`/`msUntilDaily` (qua `nextDailyAt` → true dù `dailyAvailable` false); `formatHhMm` (mọi mẫu ở 5.4), `formatDurationSpoken`; `supplyHubBadge` (ưu tiên `daily` > `full`, khoá → null, đầy theo đồng hồ chạy); `collectGain`, `dailyGain`, `failureAction`; khối thiếu (`null`/`undefined`) → không ném, giá trị trung tính; `supplyOf`.
- `supply/useSupplyController.test.ts` (`renderToString` với `FakeTransport` + `createGame` + `derive` của mock, trạng thái tĩnh): khoá có lý do + đích + nhãn, không nhận được; mở với anchor null → đầy sẵn, `firstFill`, 5 bậc, nhận được, rương sẵn sàng; kho trống → nút tắt, còn đếm ngược tới lúc đầy, rương đã nhận có đếm ngược.
- `gameCommands.test.ts`: `COMMAND_RESEND_SAFETY` của 2 lệnh là `'safe'`; gọi đúng transport; lỗi `network` và `supplyDailyClaimed` trả `{ ok: false, code }`.
- `router.test.ts`: `#/supply` ↔ `{ name: 'supply' }`; `#/supply/x` → notFound.
- `i18nKeys.test.ts`: chạy với tiền tố `supply`.
- Sảnh (`HubWorld`/`HubScreen`) không có test đơn vị riêng; phủ bằng E2E (7.5) và `layout-360.mobile.spec.ts`.

### 7.4 Mock — `src/api/mock/mock.test.ts` (`describe('mock supply')`)

- Hồ sơ mới: collect/daily → 403 `locked`.
- `mid` (đã qua z1s3): `derived.supply` đúng bảng 2.1; collect lần đầu = `capAmount`, `collectCount 1`, `recentTx ['supply:collect:1']`; collect lại → 409 `supplyEmpty`.
- `__tchMock.advanceTime(3_600_000)` → một `profileUpdated` mới, `serverNow` +1 h, `storedAmount = ratePerHour`; `advanceTime(0)`/`NaN` → `RangeError`.
- Rương một lần/ngày game; `advanceTime` qua `nextDailyAt` → mở lại được (2 tx `supply:daily:*`).
- `fail=n` tính cả hai lệnh mới; lệnh bị từ chối không đổi gì.

### 7.5 E2E (Playwright, server thật)

> Phần này mô tả theo nội dung `e2e/` và `playwright.config.ts` lúc viết; hai nơi này đang được chỉnh song song.

Helper trong `e2e/support/api.ts` (lớp `ApiSession`):

```ts
/** Đồng hồ thử của server (0.6): lệch giờ RIÊNG tài khoản này rồi đồng bộ để trang và phiên API nhận `profileUpdated` mới. */
async advanceClock(ms: number): Promise<void>;
//  POST /api/test/clock/advance { ms } với token; 404 → throw new Error('Server chưa bật TestClock (chạy API ở Development)');
//  khác 200 → throw; rồi await this.sync() và chờ `view.serverNow` đổi.
async collectSupply(): Promise<HttpResult<ApiError>>;   // POST /api/supply/collect (không chờ hồ sơ)
async claimSupplyDaily(): Promise<HttpResult<ApiError>>; // POST /api/supply/daily
```

`advanceClock` cũng được `e2e/support/guild.ts` dùng. Helper trong `e2e/support/app.ts`: `openSupplyFromHub(page)` — `goHub(page)`, click `hub-shortcut-supply` (cả hai chế độ cùng testid), chờ `screen-supply`.

Tệp `e2e/supply.spec.ts`: **một** test "Trạm Tiếp Tế: khoá → quà mở cửa → thời gian trôi → rương → đầy → tải lại" (timeout 420 s), chạy ở cả `desktop` 1440 × 900 và `mobile-360`; nhánh cảnh dùng `stage = await isStageMode(page)`. Chuẩn bị: `registerViaUi` → `passOnboarding` → `api = await apiFor(page)` → `api.skipTutorial()`; cuối cùng `api.dispose()`. Các bước theo thứ tự chạy:

1. **Khoá.** `goHub`: `hub-shortcut-supply-reason` chứa "1-3"; `openSupplyFromHub` → `supply-locked` hiện, `supply-locked-reason` chứa "Quán Rượu Ven Cầu", `supply-locked-go` có `href` khớp `#/campaign/(z1s1|<derived.nextStageId>)$`; không có `supply-collect`; cảnh: `supply-depot` `data-locked="true"`.
2. **Quà mở cửa + nhận.** `api.advanceCampaign('z1s4')` → `goHub` → `hub-shortcut-supply-badge` hiện → mở trạm. `s = api.view.derived.supply` (`unlocked`). Kỳ vọng `supply-stored` `data-amount = s.capAmount`, `supply-first-fill` hiện; cảnh: `supply-depot` `data-full="true"`, `data-fill-level="5"`. Click `supply-collect` → `supply-collect-status` chứa `capAmount`; Đồng Vàng của phiên API tăng đúng `capAmount`; `supply-collect` `aria-disabled="true"`; `supply-stored` `data-amount="0"`.
3. **Thời gian trôi.** `api.advanceClock(3_600_000)` → `supply-stored` `data-amount = s.ratePerHour` trong ≤ 10 s; `supply-full-at` chứa `"07:00"` (`formatHhMm` làm tròn LÊN theo phút, đúng khi bước chạy dưới 60 s sau lần nhận); click `supply-collect` → Đồng Vàng +`ratePerHour`.
4. **Tải lại** (bước 8 của danh sách cũ, chạy ở đây). `page.reload()` → `screen-supply` hiện; `api.sync()`; `supply-stored` `data-amount = derived.supply.storedAmount`.
5. **Rương.** `supply-daily` `data-state="available"`, `supply-daily-contents` chứa `"45"` và `"1"`; click `supply-daily-claim` → `supply-daily-status` chứa "Đã nhận"; Hải Lệnh +1; `data-state="claimed"`; `supply-daily-next` hiện. `api.claimSupplyDaily()` → `status 409`, `data.code = 'supplyDailyClaimed'`. `api.advanceClock(Date.parse(nextDailyAt) − Date.parse(serverNow) + 1000)` → `data-state="available"` lại.
6. **Đầy.** `api.advanceClock(9 * 3_600_000)` → `supply-full-chip` hiện; cảnh: `supply-depot` `data-full="true"`; `goHub` → `hub-shortcut-supply-badge` hiện.
7. **Bố cục (chỉ mobile-360):** `expectTapTarget(hub-shortcut-supply)`; mở trạm; `expectNoHorizontalScroll(page)`; `expectTapTarget(supply-collect)`, `expectTapTarget(supply-daily-claim)` (helper `e2e/support/app.ts:304,357`).
8. **Giảm chuyển động (chỉ cảnh):** `api.patchSettings({ reducedMotion: 'on' })` → mở trạm → nhận → `supply-collect-status` chứa "Đã chuyển"; không có `supply-collect-float`; `supply-depot` không có `data-anim`.

Ghi chú: mọi so sánh số lấy từ `api.view.derived.supply`, trừ nội dung rương `45`/`1` — cố định theo 2.1 cho c = 3 (`advanceCampaign('z1s4')` dừng TRƯỚC z1s4, tức đã qua z1s1–z1s3); đồng hồ chỉ lệch cho tài khoản thử nên chạy song song 4 worker an toàn. Server E2E phải bật `TestClock__Enabled=true` (đặt sẵn trong lệnh `webServer`; với `reuseExistingServer: true`, server tự chạy trước đó cũng phải bật biến này).

---

## 8. Kế hoạch thực hiện (đã làm)

Thứ tự đã theo: (0) nền tảng → (A) server và (B) client song song. Trạng thái từng phần:

| Phần | Trạng thái | Tệp chính |
|---|---|---|
| (0) Nền tảng thời gian | **đã làm** | `GameCalendar.cs` (+ `GameCalendarTests.cs`); `GameDtos.cs`/`GameSession.cs` (`ServerNow`); `JwtOptions.cs` (`TokenService` giờ thật); `Infrastructure/TestClock.cs`, `Commands/GameClock.cs`, `CommandRunner.cs`, `Program.cs`, `appsettings*.json`; `ManualTimeProvider.cs`, `ClockedApi.cs`, `ApiFixture.cs`; `src/state/serverClock.ts` (+ test), `game.ts`, `hooks.tsx`, `types.ts`; `src/api/mock/index.ts`, `README.md` |
| (A) Server | **đã làm** | `ContentModels.cs`, `Balance.cs`, `ContentValidator.cs`; `ProfileModels.cs`, `ViewModels.cs`, `ProfileMigrator.cs`, `ProfileSanitizer.cs`, `ProfileCommands.cs`, `Rewards.cs`, `Supply.cs`, `GameException.cs`, `ProfileDerivedBuilder.cs`; `ApiErrors.cs`, `GameSession.cs`, `SupplyEndpoints.cs`; test 7.1, 7.2 |
| (B) Client | **đã làm** | `src/contracts/*`; `src/api/transport.ts`, `commands.ts`, `testing/fakeTransport.ts`, `mock/{supply,profile,index,content}.ts`; `src/state/types.ts`, `gameCommands.ts`, `compat.ts`; `src/app/{route,router,App}.ts(x)`; `src/ui/screens/meta/supply/*`, `meta/index.ts`, `hub/HubWorld.tsx`, `hub/HubScreen.tsx`; `locales/vi/{meta,common}.json`; test 7.3, 7.4 |
| (B) E2E | **đã làm** (đang chỉnh song song, xem 7.5) | `e2e/support/api.ts`, `e2e/support/app.ts`, `e2e/supply.spec.ts`, `playwright.config.ts` |
| (B) Đồng bộ `docs/DAC-TA-GIAO-DIEN.md` (bảng 3.11/3.13 thêm `supply`, mục màn mới, toà Trạm Tiếp Tế ở 4.3) | **chưa làm** | `docs/DAC-TA-GIAO-DIEN.md` chưa nhắc tới `supply` |

Tiêu chí hoàn thành đã đặt: `dotnet test` và `npm run check` (typecheck, vitest, build, e2e cả 2 project) xanh; `GET /api/content` có `balance.supply` + `dailyResetUtcOffsetMinutes`; hồ sơ v3 đọc lên thành v4 không mất trường; ledger có payload; không chỗ nào trong `TramCongHuong.Game` gọi `DateTime.UtcNow`; `?mock=1` chơi trọn (khoá → qua z1s3 → kho đầy sẵn → nhận → `advanceTime` → nhận → rương → `advanceTime` qua 05:00 → rương mới); cảnh và màn đáp ứng cùng testid; một nút chính mỗi trạng thái; giảm chuyển động tắt mọi hoạt ảnh lặp.

### Rủi ro (sau khi làm)

| Rủi ro | Xử lý |
|---|---|
| Đụng số phiên bản hồ sơ với Bang Hội | không xảy ra: Bang Hội không nâng phiên bản (3.2) |
| Đồng hồ giả làm token 401 | `TokenService` dùng giờ thật (0.5); `ManualTimeProvider` bắt đầu ở giờ thật, chỉ tiến, tổng ≤ 6 ngày |
| TestClock lọt production | tắt trong mọi `appsettings*.json` + chỉ map endpoint khi bật + validator từ chối khởi động ngoài Development/Testing + test đọc cả hai tệp cấu hình |
| Khối `supply` lệch sổ thưởng làm kẹt lệnh | đối chiếu sổ trước mỗi lệnh (3.5) + test tích hợp |
| Client tự "suy luật" khi nội suy kho | chỉ nội suy hiển thị từ `derived.supply` (công thức 2.3 viết một lần ở `logic.ts`), server luôn quyết; client ước lượng thấp và lọc nhiễu độ trễ (0.2) |
| Máy chủ cũ hơn client | cổng tương thích `compat.ts` + helper toàn phần (5.1, 5.4) |
| Hồi tố tốc độ khi qua màn | lợi bị chặn 24 Đồng Vàng/màn (2.3), chấp nhận |
| Quà mở cửa cho tài khoản cũ | một lần/hồ sơ, ≤ 336 + 126 + 1 Hải Lệnh |
| Sảnh dựng lại định kỳ vì `useServerNow` | chỉ `HubWorld`/`SupplyShortcutTile` dùng, chu kỳ 30 000 ms |

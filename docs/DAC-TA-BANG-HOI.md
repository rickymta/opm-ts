# Đặc tả tính năng — Bang Hội

> Phân tích nghiệp vụ + hợp đồng kỹ thuật của Bang Hội — server (.NET 10 + PostgreSQL + SignalR) và client (React + TypeScript).
> **Trạng thái: đã làm.** Tài liệu mô tả mã **như đã xây** (server `server/src/TramCongHuong.Api/Guild/*`, `TramCongHuong.Game/Guild*.cs`, `TramCongHuong.Content/Guild.cs`; client `src/contracts/guild.ts`, `src/state/guild*.ts`, `src/ui/screens/meta/guild/**`, `src/api/mock/guild.ts`). Khi tài liệu và mã khác nhau, mã đúng; sửa tài liệu cho khớp.
> Mọi tên kiểu, endpoint, mã lỗi, con số, `data-testid` và khoá i18n trong tài liệu này là **hợp đồng**: đổi một chỗ thì đổi ở đây cùng lúc.
> Trích dẫn `tệp:dòng` của mã có sẵn trước tính năng (mục 1.4, 2, 3, 4.5–4.6) ghi theo mã ngày 01/12/2026 và có thể đã xê dịch; tên tệp + tên ký hiệu là chuẩn.

Mục lục: Khác với bản đặc tả ban đầu · 0 Nền tảng thời gian dùng chung · 1 Mục tiêu và phạm vi · 2 Luật nghiệp vụ · 3 Mô hình dữ liệu · 4 API · 5 Client · 6 Giao diện · 7 Kiểm thử · 8 Kế hoạch thực hiện (đã làm) · Phụ lục A Khoá i18n

## Khác với bản đặc tả ban đầu

Mỗi dòng: thay đổi so với bản kế hoạch — lý do. Thân tài liệu đã sửa theo các dòng này.

| # | Thay đổi | Mục |
|---|---|---|
| 1 | NFC và bỏ dấu viết tay cho bộ chữ Việt (`ViText` trong `GuildText.cs`) thay cho `string.Normalize` — dự án bật `InvariantGlobalization`, `Normalize` không đổi chữ ngoài ASCII. | 2.2 |
| 2 | Thứ tự chuẩn hoá: (tên, khẩu hiệu) mọi khoảng trắng kể cả `\n`/`\t` → dấu cách **trước** khi xoá ký tự điều khiển, rồi NFC, rồi gộp khoảng trắng — xoá `Cc` trước thì `\n` biến mất và hai từ dính nhau. | 2.2 |
| 3 | Emoji và chữ ngoài BMP không bị xoá lặng lẽ: tên bị bác `chars`; khẩu hiệu và bảng tin giữ nguyên — tránh tên bị biến dạng mà người chơi không thấy. | 2.2 |
| 4 | Từ dành riêng: một danh sách 14 từ (`GuildText.ReservedWords`), chặn khi **một từ nguyên vẹn** hoặc **cả khoá** bằng một mục; bỏ luật "khoá chứa" — luật đó chặn nhầm tên thường ("Badminton", "Admins Club"). | 2.2 |
| 5 | PATCH settings: chuẩn hoá và kiểm nội dung **trước** khi kiểm tư cách thành viên và quyền; `guildForbidden` của khẩu hiệu/huy hiệu có `detail = "settings"`. | 2.6, 4.2 |
| 6 | Boss: thêm `BattleHpCap = 8.000` — máu boss trong trận = `min(máu chung còn lại, trần)`; máu trận bằng cả máu chung làm kỹ năng hồi theo % máu tối đa vượt sát thương của đội (sát thương ròng 0). Hệ quả: sát thương mỗi lượt ≤ 8.000, CH mỗi lượt thực tế ≤ 13. | 2.9 |
| 7 | `HpPerMember` 12.000 / 30.000 / 60.000 → **40.000 / 10.000 / 17.000** để `GuildBossBalanceTests` nằm trong [4, 9] (số cũ cho tỉ lệ 1,8 / ∞ / 21). Bang mới lập có boss 200.000 máu. | 2.3, 2.9 |
| 8 | `formationInvalid` của lệnh đánh boss gần như không xảy ra: bộ làm sạch hồ sơ thay đội chiến dịch rỗng bằng đội mặc định trước khi lệnh đọc. Đội khởi đầu 3 người gây sát thương rất thấp (có thể 0). | 2.9 |
| 9 | Thưởng hạ boss thêm luật **thâm niên** và **trần `MaxKillRewardsPerWeek = 4`** mỗi người mỗi tuần game — chặn "nhảy bang" nhận thưởng; biến "≤ 4 lần hạ boss/tuần" của 2.12 từ mục tiêu thành luật được ép. | 2.9, 2.12 |
| 10 | Giới hạn tần suất: thêm xô chung cho lệnh (30/phút), xô đọc (60/phút: `guild/sync`, nhật ký) và giới hạn đổi vai trò theo bang (10 / 10 phút, `429 rateLimited` `detail = "roleChanges"`) — chặn spam đẩy hub và làm đầy nhật ký. | 4.7 |
| 11 | Nhật ký gộp dòng "lật trạng thái" cùng (họ, người làm, mục tiêu) trong 5 phút — một người không đẩy được lịch sử thật ra khỏi 200 dòng. | 3.2 |
| 12 | `lastActiveAt` trên dây làm tròn xuống giờ (UTC); DB giữ giá trị chính xác — không lộ giờ online chính xác cho thành viên khác. Mua cửa hàng (C14) không cập nhật `last_active_at`. | 4.1, 4.3 |
| 13 | Dọn dữ liệu cơ hội thêm vào `session/sync` (lô 200 dòng; lượt đánh cũ theo bang tối đa 1 lần / 10 phút / tiến trình) và dọn lượt mua tuần cũ khi mua — không có job nền. | 2.10, 3.2 |
| 14 | Thư mục giữ tìm "chứa" (`LIKE '%key%'`, quét bảng `guilds`); ghi chú hướng chỉ mục (tiền tố hoặc trigram) khi số bang lớn. | 4.8 |
| 15 | `hall.today` định nghĩa chính xác: `donations` đếm thành viên **hiện tại** đã góp; `raids`/`damage` cộng mọi lượt của bang trong ngày (kể cả người đã rời). | 0.B, 4.3 |
| 16 | Nhận thưởng hạ boss (C15) cộng CH vào số dư nhưng **không** cộng `contribution_in_guild` — người nhận có thể đã rời bang. | 2.10 |
| 17 | `personal.revision` của **người gọi** không tăng ở PATCH, phong, thôi chức, mời rời (chỉ mục tiêu tăng). | 4.4 |
| 18 | `IGameClock.NowFor(userId)` + `CommandContext.Clock` được nhận vào nền tảng (phụ lục 0.B); Q1–Q3 không phụ thuộc giờ nên không gọi `NowFor`. | 0.B |
| 19 | Client: một `GuildScene` cho thư mục + sảnh, dải tab là kit `StageTabs` (tablist nút `role="tab"`, không phải liên kết); controller khung + controller riêng cho từng tab (`panels.ts`); thêm trạng thái lỗi tải (`guild-error`). | 5.7, 6 |
| 20 | Khẩu hiệu, huy hiệu và mở/đóng sửa qua hộp thoại "Thiết lập bang" ở tab Sảnh; công tắc mở/đóng có ở cả tab Thành viên. | 6.4 |
| 21 | Gửi lại lệnh `safe` nhận mã "đã xong": chỉ áp cho `createGuild` (`guildAlreadyMember`) và `donateGuild` (`guildDonationLimit`), có bước chờ view (≤ 2 s) trước khi quyết định. | 5.2 |
| 22 | `syncGuildIfStale`: một chuyến bay mỗi `Game`, lỗi (kể cả 429) thì chờ ≥ 30 s mới thử lại — tránh vòng lặp gọi khi view cũ. | 5.4 |
| 23 | Mock: 4 bang NPC (thêm bang đầy người), sát thương đồ chơi theo bậc và kẹp `battleHpCap`, thêm lệnh NPC và tiện ích dev; áp cả giới hạn tần suất. | 5.5 |
| 24 | Thêm 55 khoá i18n trong `meta.json` cho các phần giao diện mới. | Phụ lục A |

---

## 0. Nền tảng thời gian dùng chung

> **Nguồn sự thật duy nhất: `docs/DAC-TA-TRAM-TIEP-TE.md`, mục 0 (0.1–0.6).** Nền tảng đã làm **một lần** cho cả hai tính năng (bước (0) ở mục 8). Đặc tả này **không nhắc lại** chữ ký, ví dụ biên hay cơ chế ở đó — chỉ ghi Bang Hội dùng chúng thế nào (0.A) và **phụ lục mở rộng** cho trạng thái dùng chung giữa nhiều người (0.B, đã nhận vào nền tảng).

### 0.A Bang Hội dùng nền tảng thế nào

| Mục nền tảng | Bang Hội dùng |
|---|---|
| 0.1 `GameCalendar` | `GameCalendar.GameDay(now)` cho mọi bộ đếm ngày (lưu cột `date`: `DateOnly.ParseExact(GameCalendar.GameDay(now), "yyyy-MM-dd", CultureInfo.InvariantCulture)` — helper `GuildClock.GameDate(now)` trong `TramCongHuong.Game`, không thêm hàm vào `GameCalendar`); `GameCalendar.GameWeek(now)` cho hạn mức cửa hàng; `NextDailyResetUtc`/`NextWeeklyResetUtc` cho các trường đếm ngược của `GuildView`. **Mọi trường thời gian trên dây của Bang Hội** là chuỗi `GameCalendar.FormatUtc(...)` (cùng định dạng `serverNow` của 0.2). |
| 0.2 `serverNow` / `serverClock` | `GuildView.serverNow` = `FormatUtc(now của người nhận)` (0.B); client gọi `game.clock.adopt(view.serverNow)` trong handler `guildUpdated` **trước** `guild.adopt(view)`, giống `profileUpdated`. Đếm ngược dùng `useServerNow(tickMs)`. |
| 0.3 `ManualTimeProvider` + `ApiFixture.CreateClocked()` | mọi test thời gian của Bang Hội (`GuildTimeTests`, 7.2) dùng `ClockedApi` — **không** dùng `FakeTimeProvider` (không csproj nào tham chiếu gói đó), không `Task.Delay`; tổng thời gian tiến trên một `ClockedApi` ≤ 6 ngày ⇒ ca "thưởng chờ nhận hết hạn sau 7 ngày" sửa `expires_at` qua DB về `Clock + 1 phút` rồi `Advance(2 phút)`. |
| 0.4 mock `__tchMock.advanceTime(ms)` | thế giới bang giả (5.5) đọc `now()` của mock; qua 05:00 làm mới bộ đếm ngày, qua thứ Hai 05:00 làm mới hạn mức tuần, đẩy thêm `guildUpdated`. |
| 0.5 (JWT theo `TimeProvider.System`; `ctx.Now` là "bây giờ" duy nhất của lệnh) | logic bang là hàm thuần nhận `now`; không gọi `DateTime.UtcNow`/`TimeProvider` trực tiếp ngoài 0.B. |
| 0.6 đồng hồ e2e theo từng người (`ITestClockOffsets`, `POST /api/test/clock/advance`, chỉ map khi `TestClock:Enabled`, từ chối khởi động ngoài Development/Testing) | áp dụng nguyên trạng cho lệnh của người gọi; tương tác với trạng thái dùng chung ở 0.B. |

**Hồ sơ**: Bang Hội **không** tăng version schema hồ sơ (Trạm Tiếp Tế lấy v3 → v4) và **không** thêm gì vào `ProfileDerived`/`ProfileView` ngoài `serverNow` của nền tảng — nên không đụng tới việc Trạm Tiếp Tế đổi `ProfileDerivedBuilder.Build(p, utcNow)`. Mọi dữ liệu bang nằm trong `GuildView`. Lệnh bang ghi hồ sơ (trừ ĐV, cộng ĐV/HL) chỉ qua `GameSession.ProfileAsync`/`SaveProfile`, nên chạy đúng với bất kỳ version nào migrator đang đưa về.

### 0.B Phụ lục mở rộng 0.6 — đồng hồ cho trạng thái dùng chung nhiều người (đã nhận vào nền tảng)

**Vấn đề.** 0.6 chỉ cộng độ lệch vào `CommandContext.Now` của **người gọi**. Bang Hội có (a) view dựng cho **người khác** trong cùng lệnh (đẩy cho thành viên khác, 4.5), (b) mốc do người này đặt và người kia kiểm (hạn chờ khi bị mời rời, hạn thưởng chờ nhận). Nếu chỉ dùng `ctx.Now` của người gọi, view đẩy cho B sẽ tính "hôm nay" theo đồng hồ của A.

**Mở rộng (không đổi hành vi hiện có của 0.6):**

```csharp
// server/src/TramCongHuong.Api/Commands/GameClock.cs (singleton)
public interface IGameClock
{
    /// "Bây giờ" của một người chơi = TimeProvider.GetUtcNow().UtcDateTime + ITestClockOffsets.OffsetMsFor(userId).
    /// Tắt TestClock → luôn đúng bằng TimeProvider (offset 0).
    DateTime NowFor(Guid userId);
}
public sealed class GameClock(TimeProvider time, ITestClockOffsets offsets) : IGameClock { … }
```
- `CommandRunner` dựng `Now = clock.NowFor(userId)` (tương đương công thức ở 0.6 — gom vào một chỗ). `CommandContext` có `public required IGameClock Clock { get; init; }` để handler hỏi giờ của người khác.
- Truy vấn Q1–Q3 không đọc giờ (thư mục, chi tiết công khai, nhật ký không có trường phụ thuộc ngày) nên không gọi `NowFor`.

**Luật áp cho Bang Hội** (đúng cả khi không có độ lệch nào — khi đó mọi `NowFor` bằng nhau):

| Loại dữ liệu | Giờ dùng |
|---|---|
| Mốc của trạng thái dùng chung ghi trong lệnh (`created_at` nhật ký, `spawned_at`/`defeated_at` boss, `notice_edited_at`, `joined_at`, `last_active_at`, `created_at` lượt đánh) | `ctx.Now` của **người gọi** |
| Ngày/tuần của bộ đếm cá nhân (`guild_member_days.game_day`, `guild_raids.game_day` + `raid_index`, `guild_shop_purchases.game_week`, tx id sổ thưởng) | `ctx.Now` của **chủ dòng** — luôn là người gọi, vì chỉ chính người đó tạo các dòng này (kể cả bộ đếm trận ở 2.8) |
| Phần `personal` của view dựng cho người nhận R (đẩy hoặc `guildSync`), các trường `serverNow`/`gameDay`/`next*ResetAt` | `ctx.Clock.NowFor(R)` |
| Phần `hall` dùng chung: `today` (tổng cả bang), cột `donatedToday`/`raidsToday` của thành viên, bảng sát thương hôm nay | `gameDay` theo `NowFor(R)` của **người nhận** (mỗi người xem "hôm nay" của chính mình). `GuildViewBuilder` dựng `hall` **một lần cho mỗi (bang, ngày game)** rồi chia cho mọi người nhận cùng ngày; chỉ `boss.myRank`/`myDamageToday` riêng từng người |
| `join_cooldown_until` khi bị mời rời | `ctx.Clock.NowFor(nạn nhân) + 2 giờ` (đặt theo đồng hồ của người sẽ bị kiểm); rời tự nguyện: `ctx.Now + 24 giờ` |
| `guild_claimables.expires_at` | `ctx.Clock.NowFor(người nhận thưởng) + 7 ngày` |
| Tuần game của trần thưởng hạ boss (2.9) | `GameCalendar.NextWeeklyResetUtc(ctx.Clock.NowFor(người nhận))` − 7 ngày … mốc đó |
| Kiểm hạn (hạn chờ, hạn thưởng) | `ctx.Now` của người gọi (cũng là chủ dòng) |

Hệ quả: hai tài khoản thử có độ lệch khác nhau vẫn mỗi người thấy bộ đếm/hạn mức đúng theo đồng hồ của mình; điều duy nhất "lệch" là thứ tự thời gian của mốc dùng chung (nhật ký có thể không đơn điệu theo giờ) — **nhật ký sắp theo `id`**, không theo giờ, nên không ảnh hưởng hiển thị. Boss, máu chung, quyền nhận thưởng hạ boss **không phụ thuộc thời gian**.

**Quy ước e2e**: spec Bang Hội nào tua giờ phải **tua mọi tài khoản tham gia cùng một lượng** (`POST /api/test/clock/advance` với cùng `ms` cho từng token) **trước** lệnh bang kế tiếp, rồi `POST /api/session/sync` cho từng tài khoản (helper `advanceAllClocks` ở `e2e/support/guild.ts` làm đúng việc này rồi gọi thêm `guildSync`). Vì độ lệch theo người, spec chạy song song bình thường với các spec khác (không cần project tuần tự).

## 1. Mục tiêu và phạm vi

### 1.1 Mục tiêu
Bang hội THẬT giữa các tài khoản trên server: người chơi lập/tìm/gia nhập bang, góp quỹ, làm nhiệm vụ hằng ngày, cùng săn một boss chung và đổi Điểm Cống Hiến lấy tài nguyên — tạo lý do quay lại mỗi ngày mà **không phá cân bằng chiến dịch** và **không đổi schema hồ sơ JSON**.

### 1.2 Trong phạm vi (v1)

| Nhóm | Nội dung |
|---|---|
| Lõi | Lập bang (tên, huy hiệu trong bộ 12 huy hiệu nguyên bản, khẩu hiệu ngắn), duyệt/tìm bang, gia nhập (bang mở vào ngay; bang có thể đóng cửa), rời bang, danh sách thành viên với vai trò (Thuyền trưởng bang / Phó bang / Thành viên), quản lý theo quyền (phong/thôi chức, mời rời, trao quyền, sửa bảng tin, mở/đóng), bảng tin, nhật ký, giải tán. |
| Quỹ bang | Quyên góp Đồng Vàng theo 3 mức → kinh nghiệm bang (cấp bang) + Điểm Cống Hiến cá nhân. |
| Nhiệm vụ | 5 nhiệm vụ cố định mỗi ngày game, đếm từ sự kiện server đã có. |
| Boss bang | Boss chung, máu chung mỗi bang; 3 lượt/ngày/người; trận **tự giải trên server** bằng engine thật (AI hai bên, seed lưu lại); thưởng mỗi lượt + thưởng hạ boss dạng "chờ nhận"; boss bậc kế xuất hiện theo chu kỳ trong content. |
| Cửa hàng | 5 món đổi bằng Điểm Cống Hiến, hạn mức theo tuần, mở theo cấp bang. |

### 1.3 Ngoài phạm vi (không làm, không chuẩn bị)
- Chat, thư, bất kỳ chữ tự do nào giữa người chơi ngoài **tên bang, khẩu hiệu, bảng tin**.
- Đơn xin vào bang / lời mời / duyệt đơn (bang đóng cửa = không nhận ai).
- Bang đấu bang, xếp hạng giữa các bang, sự kiện bang theo mùa, bản đồ khám phá, công trình, kho chung, cường hoá theo bang.
- Xin/tặng mảnh nhân vật.
- Thanh toán, vật phẩm mua bằng tiền thật.
- Luật tự động cho thành viên/Thuyền trưởng không hoạt động (**v1 không có** tự chuyển quyền, tự mời rời).
- Công cụ kiểm duyệt độc lập với Thuyền trưởng (vd. quản trị viên xoá bảng tin) — **ngoài phạm vi**; chỉ có điểm móc blocklist phía server (2.2).
- Chế độ trận mới trong đường ống trận tương tác: `BattleMode` (`ProfileModels.cs:16`) **giữ nguyên**, boss bang không tạo `BattleEntity`.
- Đổi schema hồ sơ JSON: Bang Hội **không** tăng `Profile.CurrentVersion` (`ProfileModels.cs:100`); Trạm Tiếp Tế lấy lần tăng v3 → v4. Không thêm trường bang vào `ProfileDerived`.

### 1.4 Ràng buộc kiến trúc rút ra từ mã
| Ràng buộc | Nguồn | Hệ quả cho Bang Hội |
|---|---|---|
| Mọi lệnh chạy dưới khoá **theo user** + một transaction, đẩy hub chỉ cho **người gọi** | `CommandRunner.cs:65–92`, `CommandContext.Push` `:49`, `outbox.Enqueue(userId, …)` `:90` | Khoá theo user KHÔNG bảo vệ dòng dùng chung của bang → khoá dòng DB (3.4). Phải mở rộng `CommandContext` để đẩy cho người khác (`PushTo`, 4.5). |
| Thưởng idempotent qua `ClaimedTx` (vĩnh viễn) / `RecentRunTx` (vòng đệm 64) + sổ `reward_ledger` unique `(user_id, tx_id)` | `Rewards.cs:16–36`, `GameSession.cs:111–129`, `GameDbContext.cs:54` | KHÔNG dùng `Rewards.Grant` cho thưởng bang: `ClaimedTx` sẽ phình mãi, còn `RecentRunTx` sẽ đẩy giao dịch trận ra khỏi vòng đệm mà `BattleRecorder.WasRecorded` (`BattleRecorder.cs:114–122`) dựa vào. Thưởng bang cộng thẳng tài nguyên và ghi `reward_ledger` trực tiếp (3.5). |
| Rate limiter chạy **trước** xác thực | `Program.cs` (`UseRateLimiter` trước `UseAuthentication`) | Không phân vùng giới hạn theo user bằng policy của middleware → dùng bộ giới hạn trong handler, khoá theo user id (`GuildThrottle`, 4.7), giống `LoginThrottle` (`AuthEndpoints.cs`). |
| `InvariantGlobalization` bật | `server/Directory.Build.props` | `string.Normalize`/ICU không xử lý chữ ngoài ASCII → NFC và bỏ dấu tiếng Việt viết tay (`ViText`, 2.2). |

---

## 2. Luật nghiệp vụ

Ký hiệu: **ĐV** = Đồng Vàng (`resources.materials`), **HL** = Hải Lệnh (`resources.tokens`), **CH** = Điểm Cống Hiến (cá nhân, nằm trong bảng bang, không trong hồ sơ). Mọi lệnh dùng **một mốc thời gian duy nhất** `ctx.Now` (`CommandRunner.cs:73`) cho ngày game/tuần game; lệnh gửi lúc 04:59:59,9 và xử lý xong lúc 05:00:00,1 tính theo ngày của `ctx.Now`.

Mọi số dưới đây nằm trong `GuildConfig` của content (3.6) và lộ ra client qua `ContentCatalog.guild`.

### 2.1 Điều kiện dùng tính năng

| Luật | Giá trị | Ghi chú / biên |
|---|---|---|
| Mở khoá | Đã qua màn **`z1s4`** (`profile.stages.z1s4.clears > 0`) | Boss khu 1. Chuỗi hướng dẫn kết thúc sớm hơn nhiều (bước `done` sau trận kế tiếp sau nâng cấp — `BattleRecorder.cs:103–104`; Đấu trường mở ở `z1s2` — `Progression.cs:7`), nên tân thủ không bao giờ thấy Bang Hội giữa hướng dẫn. Phần mở đầu (`Onboarding.cs`) không bị đụng tới. |
| Áp khi | **Lập bang** và **gia nhập** | Thành viên hiện tại luôn giữ quyền truy cập (vd. sau khi đặt lại hồ sơ). `personal.unlocked = isMember \|\| z1s4 đã qua`. |
| Vi phạm | `403 locked`, `detail = "guild"` | |
| Đặt lại hồ sơ (`/api/profile/reset`) | **Không** đụng dữ liệu bang | Thành viên, CH, hạn mức giữ nguyên. `ClearLedgerAsync` (`GameSession.cs:132`) xoá cả dòng sổ của bang — chấp nhận được vì bảng bang là chốt chặn chính (3.5). |

### 2.2 Tên, khẩu hiệu, bảng tin (nội dung do người chơi viết)

**Tên bang, khẩu hiệu và bảng tin là nội dung người chơi tự viết và HIỂN THỊ cho người chơi khác.** Xử lý an toàn bắt buộc:

| Lớp | Biện pháp |
|---|---|
| Server | Giới hạn độ dài; NFC cho bộ chữ Việt; **xoá ký tự điều khiển/định dạng** (Unicode `Cc`, `Cf`, `Cs`, `Co`, `Cn` — gồm ký tự rộng 0, đảo chiều bidi, nửa cặp thay thế mồ côi), trừ `\n` trong bảng tin; tên chỉ nhận bảng ký tự trắng; từ dành riêng; **điểm móc blocklist** `IGuildTextFilter` (`ConfiguredGuildTextFilter`, cấu hình `Guild:Blocklist: []`, mặc định rỗng; mỗi mục được gập như `nameKey`, nội dung bị chặn khi bản gập **chứa** một mục). Mọi đường ghi (lập bang, PATCH) đi qua cùng hàm chuẩn hoá. |
| Client | Chỉ render dạng **chữ thuần** (node văn bản React; bảng tin `white-space: pre-line`); không dùng `dangerouslySetInnerHTML`, không đưa vào `href`/`src`/`style`/`title` dạng HTML. Tên trong câu nhật ký chèn bằng tham số i18n. Test ở mức logic: `'<b>x</b>'` trong bảng tin và tên người chơi giữ nguyên chữ (`hall/logic.test.ts`, `guild/logic.test.ts`). |
| Kiểm duyệt | Cách xoá bảng tin không phụ thuộc Thuyền trưởng (quản trị viên) **ngoài phạm vi** v1. |

**NFC tự viết.** Dự án chạy `InvariantGlobalization` nên `string.Normalize` không đổi chữ ngoài ASCII. `ViText` (trong `GuildText.cs`) có bảng 12 hàng nguyên âm × mũ/móc × 5 thanh: `ComposeNfc` gộp "chữ cái + dấu tổ hợp" (huyền, sắc, ngã, hỏi, nặng, trăng, mũ, móc — mọi thứ tự) thành chữ dựng sẵn khi hợp lệ, còn lại giữ nguyên; `FoldLower` hạ chữ thường, bỏ dấu (dựng sẵn lẫn tổ hợp) và `đ`→`d`. Chữ ngoài bộ chữ Việt đi qua nguyên trạng (không gộp dạng tổ hợp).

**Xoá ký tự (`StripInvalid`)** duyệt theo Rune:
- tên, khẩu hiệu (một dòng): mọi ký tự khoảng trắng (`Rune.IsWhiteSpace`, kể cả `\t`, `\n`, `\r`) → `' '` **trước**, rồi xoá `Cc/Cf/Cs/Co/Cn`;
- bảng tin: giữ `\n`, xoá mọi ký tự điều khiển khác (kể cả tab) và `Cf/Cs/Co/Cn`;
- chữ ngoài BMP hợp lệ (emoji) **không** bị xoá: trong tên bị bước kiểm ký tự bác (`chars`); trong khẩu hiệu và bảng tin được giữ nguyên (tính 2 đơn vị UTF-16 vào độ dài).

**Tên bang** — thuật toán `GuildText.NormalizeName(raw, filter)` (thuần, trong `TramCongHuong.Game`):

| Bước | Thao tác | Lỗi |
|---|---|---|
| 1 | `null` | `400 validation`, `detail = "name"` |
| 2 | `StripInvalid` (khoảng trắng → `' '`, xoá `Cc/Cf/Cs/Co/Cn`) → `ComposeNfc` | |
| 3 | Gộp khoảng trắng: mọi `char.IsWhiteSpace` → `' '`, cắt hai đầu, nhiều khoảng trắng thành một | |
| 4 | Độ dài (UTF-16, sau NFC) ∈ **[3, 16]** | `400 guildNameInvalid`, `detail = "length"` |
| 5 | Mọi ký tự ∈ `AllowedNameChars` = `A–Z a–z 0–9`, khoảng trắng, và 134 chữ tiếng Việt dựng sẵn: `àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ` + bản hoa tương ứng `ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ` | `guildNameInvalid`, `detail = "chars"` |
| 6 | **Khoá duy nhất** `nameKey` = `GuildText.Fold`: `FoldLower` (chữ thường, bỏ dấu, `đ`→`d`) → bỏ mọi khoảng trắng. Độ dài `nameKey` ≥ 3 | `detail = "length"` |
| 7 | **Từ dành riêng** `GuildText.ReservedWords` (14 mục): `admin`, `moderator`, `quantri`, `hethong`, `tramconghuong`, `gamemaster`, `dieuhanh`, `chinhthuc`, `official`, `gm`, `mod`, `system`, `server`, `maychu`. Bị chặn khi **một từ nguyên vẹn** của bản gập còn khoảng trắng (`FoldKeepSpaces`, tách theo khoảng trắng) bằng một mục, **hoặc toàn bộ** `nameKey` bằng một mục. Phần con trong từ dài hơn **không** bị chặn | `detail = "reserved"` |
| 8 | `IGuildTextFilter.IsBlocked(nameKey)` | `detail = "blocked"` |
| 9 | Trùng `nameKey` với bang đang tồn tại: kiểm trước khi ghi, và unique index `ux_guilds_name_key` khi hai request đua nhau (vi phạm → `guildNameTaken`) | `409 guildNameTaken` |

Ví dụ (đều có trong `GuildTextTests`): `"  Hải   Âu  "` → tên `"Hải Âu"`, khoá `"haiau"`; `"HAI AU"` trùng khoá với `"Hải Âu"` → `guildNameTaken`; `"Ab"` → `length`; `"A B"` → khoá `"ab"` (2) → `length`; `"Đội GM"`, `"Sao Admin"`, `"Mod Team"` → `reserved` (một từ bằng một mục); `"Hệ Thống"`, `"Quản Trị"`, `"a d m i n"`, `"Admin​"` → `reserved` (cả khoá bằng một mục); `"Badminton"`, `"Admins Club"`, `"Hệ Thống Biển"`, `"Quản Trị Viên"`, `"Bigman"`, `"Gmail"`, `"Serverless"` → **hợp lệ**; `"Bão☠"`, `"Bão😀"` → `chars`; `"Hải​Âu"` → ký tự rộng 0 bị xoá ở bước 2 → `"HảiÂu"`; `"Hải"` viết bằng dấu tổ hợp = `"Hải"` dựng sẵn.

Mô hình theo luật tên tài khoản (`AuthEndpoints.cs`: regex, chuẩn hoá chữ thường, bắt unique violation khi hai request đua nhau) nhưng mạnh hơn: bỏ dấu và khoảng trắng trong khoá để chặn tên giả mạo gần giống.

**Khẩu hiệu** (`motto`, `NormalizeMotto`): `null` → `400 validation` `detail = "motto"`; bước 2–3 của tên (một dòng; xuống dòng → khoảng trắng); độ dài **0–60**; emoji được giữ; blocklist trên bản gập (khi không rỗng). Lỗi: `400 guildTextInvalid`, `detail = "motto:length" | "motto:blocked"`.

**Bảng tin** (`notice`, `NormalizeNotice`): `null` → `400 validation` `detail = "notice"`; `\r\n`/`\r` → `\n`; `StripInvalid` giữ `\n`; `ComposeNfc`; cắt khoảng trắng cuối mỗi dòng và các dòng trống cuối; tối đa **300** ký tự và **6** dòng; được để trống; markup (`<b>x</b>`) lưu và trả **nguyên văn**. Lỗi: `guildTextInvalid`, `detail = "notice:length" | "notice:lines" | "notice:blocked"`.

**Client** dùng bản TS cùng luật (`src/state/guildText.ts`: `normalizeGuildName`, `normalizeMotto`, `normalizeNotice`, `guildNameKey`, `guildSearchKey`; dùng `String.prototype.normalize` của trình duyệt) cho kiểm tại chỗ và mock; server luôn kiểm lại.

**Huy hiệu** (`emblemId`) ∈ 12 id cố định: `neo`, `la_ban`, `buom`, `hai_au`, `song`, `sao_bien`, `ca_voi`, `hai_dang`, `banh_lai`, `bach_tuoc`, `vo_oc`, `mai_cheo`. Sai → `400 validation`, `detail = "emblemId"`. Hình vẽ: SVG nội tuyến nguyên bản (6.1).

### 2.3 Lập bang

| Luật | Giá trị |
|---|---|
| Điều kiện (đúng thứ tự kiểm) | body có đủ `name`, `emblemId`, `motto` khác null (`400 validation`, `detail = "body" \| "name" \| "emblemId" \| "motto"`); đã mở khoá (2.1, `403 locked`); **không** ở bang nào (`409 guildAlreadyMember`); hết hạn chờ (`409 guildJoinCooldown`, `detail` = mốc ISO hết hạn); `emblemId` thuộc 12 huy hiệu (`400 validation` `detail = "emblemId"`); tên, khẩu hiệu hợp lệ (2.2); tên chưa có (`409 guildNameTaken`); đủ ĐV |
| Phí | **500 ĐV**, trừ qua đường lưu hồ sơ (`GameSession.SaveProfile`, đẩy `profileUpdated`); thiếu → `400 notEnoughMaterials`; không ghi sổ thưởng |
| Kết quả | bang mới: cấp 1, xp 0, `open = true`, bảng tin rỗng, `member_count = 1`, `revision = 1`; người lập = Thuyền trưởng bang; boss bậc 1 xuất hiện (chu kỳ 1, hệ số thành viên = 5 → 40.000 × 5 = **200.000** máu); nhật ký `created` + `bossSpawned` |
| Giới hạn tần suất | 5 lần/giờ/người (`429 rateLimited`; đếm cả lần bị từ chối) |
| Gửi lại | `safe`: lần lặp sau khi đã thành công nhận `guildAlreadyMember`; client coi là thành công nếu view cho thấy mình là Thuyền trưởng một bang (5.2) |

### 2.4 Cấp bang

Cấp suy ra từ `xp` (không lưu cấp): cấp = cấp lớn nhất có `xpRequired ≤ xp`. XP không bao giờ giảm nên cấp không giảm.

| Cấp | XP tích luỹ cần | Sức chứa | Mở món cửa hàng |
|---|---|---|---|
| 1 | 0 | 15 | `shop_dv_s` |
| 2 | 1.000 | 18 | + `shop_dv_m` |
| 3 | 3.000 | 21 | + `shop_hl_1` |
| 4 | 6.000 | 24 | + `shop_dv_l` |
| 5 | 10.000 | 27 | + `shop_hl_2` |
| 6 (tối đa) | 15.000 | 30 | — |

Bậc boss **không** phụ thuộc cấp bang (2.9). Ví dụ: xp 999 → cấp 1; xp 1.000 → cấp 2; xp 20.000 → cấp 6, `nextLevelXp = null`. Lên cấp ghi nhật ký `levelUp` (một dòng cho mỗi cấp vượt qua trong cùng lệnh).

### 2.5 Gia nhập, rời, hạn chờ

| Luật | Giá trị / hành vi |
|---|---|
| Gia nhập | thứ tự kiểm: đã mở khoá (`403 locked`), không ở bang nào (`409 guildAlreadyMember`), bang tồn tại (`404 notFound`), hết hạn chờ (`409 guildJoinCooldown`), bang `open = true` (`409 guildClosed`), `memberCount < capacity` (`409 guildFull`). Vào ngay với vai trò Thành viên. Nhật ký `joined`. |
| Mỗi người tối đa 1 bang | PK `guild_members.user_id` |
| Rời bang (tự nguyện) | Thành viên/Phó bang: rời ngay. Thuyền trưởng khi còn người khác: `409 guildLeaderMustTransfer` (`detail = "transfer"`). Thuyền trưởng là người duy nhất: `409 guildLeaderMustTransfer` (`detail = "disband"`) — phải dùng Giải tán. |
| Hạn chờ trước khi vào/lập bang khác | rời tự nguyện **24 giờ**; bị mời rời **2 giờ** (tính theo đồng hồ của nạn nhân, phụ lục 0.B); giải tán **0** |
| Người rời GIỮ | số dư CH; thưởng chờ nhận (hạn 7 ngày, 2.10); bộ đếm ngày hôm nay (đã góp, đã nhận nhiệm vụ, số lượt boss — không thể làm lại ở bang khác trong cùng ngày game); số lượt đã đổi cửa hàng tuần này |
| Người rời MẤT | vai trò; `contributionInGuild` (cống hiến trong bang đó); quyền nhận thưởng hạ boss của bang cũ cho những boss gục **sau** khi rời |
| Giải tán | chỉ Thuyền trưởng **khi là thành viên duy nhất**; body `{ "confirm": true }` kiểm **đầu tiên** (thiếu → `400 confirmRequired`), rồi tư cách thành viên, quyền (`403 guildForbidden` `detail="disband"`), số người (`409 guildLeaderMustTransfer` `detail="members"`). Xoá bang (cascade thành viên, nhật ký, boss, lượt đánh). Tên được giải phóng ngay. Thưởng chờ nhận của người chơi vẫn giữ (`guild_id` → NULL) và vẫn nhận được. |
| Không hoạt động | **v1 không có luật tự động** (không tự trao quyền, không tự mời rời). `lastActiveAt` chỉ để hiển thị (làm tròn xuống giờ trên dây, 4.3). |

### 2.6 Vai trò và ma trận quyền

Tối đa **3 Phó bang**. Ô "✓*" = chỉ khi mục tiêu là Thành viên.

| Hành động | Thuyền trưởng bang | Phó bang | Thành viên | Lỗi khi thiếu quyền |
|---|---|---|---|---|
| Sửa bảng tin | ✓ | ✓ | ✗ | `403 guildForbidden` `detail="notice"` |
| Mở/đóng nhận người | ✓ | ✓ | ✗ | `detail="open"` |
| Sửa khẩu hiệu, huy hiệu | ✓ | ✗ | ✗ | `detail="settings"` |
| Mời rời | ✓ (mọi người trừ mình) | ✓* | ✗ | `detail="kick"` |
| Phong Phó bang | ✓ | ✗ | ✗ | `detail="promote"`; đủ 3 → `409 guildOfficerLimit` |
| Thôi chức Phó bang | ✓ | ✗ | ✗ | `detail="demote"` |
| Trao quyền Thuyền trưởng | ✓ | ✗ | ✗ | `detail="transfer"` |
| Giải tán | ✓ (một mình) | ✗ | ✗ | `detail="disband"`; còn người → `409 guildLeaderMustTransfer` `detail="members"` |
| Góp quỹ, nhiệm vụ, đánh boss, cửa hàng, rời bang | ✓ | ✓ | ✓ | — |

Luật bổ sung (`GuildRules.Can`, `GuildCommands`):
- Mục tiêu là chính mình (kick/promote/demote/transfer) → `400 validation` `detail="self"` — kiểm **trước** mọi thứ khác (cả tư cách thành viên).
- Thứ tự kiểm sau đó: người gọi là thành viên (`409 guildNotMember`) → quyền theo vai trò người gọi (`403 guildForbidden`) → mục tiêu thuộc bang (`404 notFound`). Riêng mời rời: Thành viên → `403` ngay; Phó bang/Thuyền trưởng với mục tiêu không thuộc bang → `404`; Phó bang với mục tiêu là Phó bang/Thuyền trưởng → `403`.
- PATCH settings: `detail` của `guildForbidden` là `notice`, `open` hoặc `settings` (khẩu hiệu và huy hiệu cùng `settings`), theo trường đầu tiên vi phạm (4.2).
- Phong người đã là Phó bang, thôi chức người đã là Thành viên → **không đổi gì**, vẫn `202` + đẩy view cho người gọi (idempotent; không tính vào giới hạn đổi vai trò, 4.7).
- Đổi vai trò thật (phong, thôi chức, trao quyền) tính vào giới hạn **theo bang** 10 lần / 10 phút; vượt → `429 rateLimited` `detail="roleChanges"`, không đổi gì.
- **Trao quyền**: mục tiêu (Phó bang hoặc Thành viên) thành Thuyền trưởng; Thuyền trưởng cũ thành **Phó bang** nếu sau khi đổi số Phó bang ≤ 3, ngược lại thành **Thành viên**. Ví dụ: 3 Phó bang, trao cho Phó bang P1 → cũ thành Phó bang (P1 rời ghế Phó bang); 3 Phó bang, trao cho Thành viên M → cũ thành Thành viên.
- Thứ tự cập nhật bắt buộc khi trao quyền (do unique index một Thuyền trưởng mỗi bang, 3.2): **(1)** hạ vai trò Thuyền trưởng cũ, **(2)** nâng mục tiêu — hai câu `ExecuteUpdateAsync` riêng, đúng thứ tự, trong transaction của lệnh.

### 2.7 Quỹ bang (quyên góp)

| Mức (`GuildDonationTier`) | ĐV | XP bang | CH |
|---|---|---|---|
| `small` "Túi nhỏ" | 100 | 10 | 10 |
| `medium` "Hòm vừa" | 300 | 35 | 30 |
| `large` "Rương lớn" | 800 | 100 | 70 |

- **1 lần/người/ngày game** (bất kỳ mức nào; tính theo user, không theo bang — góp ở bang A rồi sang bang B cùng ngày vẫn là "đã góp"). Thứ tự kiểm: body/`tier` (`400 validation` `detail = "body" | "tier"`) → thành viên (`409 guildNotMember`) → đã góp (`409 guildDonationLimit`) → đủ ĐV (`400 notEnoughMaterials`).
- Ghi nhật ký `donated` (`params.tier`), rồi `levelUp` nếu vượt cấp (id lớn hơn). Cộng `contributionInGuild` của thành viên bằng CH nhận được. Đẩy `profileUpdated` cho người góp và `guildUpdated` cho cả bang.
- Ví dụ: có 250 ĐV, góp `medium` → `notEnoughMaterials`; góp `small` lúc 04:59 rồi `small` lúc 05:01 → cả hai thành công (hai ngày game khác nhau).

### 2.8 Nhiệm vụ hằng ngày

Bộ cố định 5 nhiệm vụ; tiến độ tính trong **ngày game** của người chơi và **chỉ khi đang là thành viên** của một bang (trận thắng trước khi gia nhập trong ngày không tính). Không mang sang ngày sau; nhiệm vụ chưa nhận khi qua 05:00 bị mất.

| `questId` | Bộ đếm (`GuildQuestCounter`) | Mục tiêu | CH | XP bang | Sự kiện tăng bộ đếm |
|---|---|---|---|---|---|
| `q_campaign` | `stageWins` | 3 | 20 | 30 | trận `stage` **thắng** (lần đầu hoặc chơi lại) |
| `q_arena` | `arenaWins` | 2 | 20 | 30 | trận `arena` **thắng** |
| `q_challenge` | `challengeClears` | 1 | 20 | 30 | trận `challenge` **thắng** |
| `q_donate` | `donations` | 1 | 10 | 20 | quyên góp thành công (2.7) |
| `q_raid` | `raids` | 1 | 15 | 20 | đánh boss bang thành công (2.9) |

**Điểm móc đếm trận**: `BattleFlow.FinishAsync` (`BattleEndpoints.cs`), sau `BattleRecorder.Record` và `SaveProfile`, nếu `!recorded.AlreadyRecorded && !forfeited && result.Outcome == Victory` thì `await GuildProgress.CountBattleAsync(s, context.Mode)`. Ba chỗ gọi trong `BattleEndpoints` đều `await BattleFlow.FinishAsync(...)`. `CountBattleAsync` → `CountAsync(db, userId, day, now, mode)` chạy **một câu upsert nguyên tử** (không khoá tường minh, không đẩy hub, không tăng revision):

```sql
INSERT INTO guild_member_days (user_id, game_day, stage_wins, arena_wins, challenge_clears, donation_tier, raids_used, claimed_mask, updated_at)
SELECT {userId}, {gameDay}, {s}, {a}, {c}, NULL, 0, 0, {now}
WHERE EXISTS (SELECT 1 FROM guild_members WHERE user_id = {userId})
ON CONFLICT (user_id, game_day) DO UPDATE SET
  stage_wins       = LEAST(guild_member_days.stage_wins + EXCLUDED.stage_wins, 999),
  arena_wins       = LEAST(guild_member_days.arena_wins + EXCLUDED.arena_wins, 999),
  challenge_clears = LEAST(guild_member_days.challenge_clears + EXCLUDED.challenge_clears, 999),
  updated_at       = EXCLUDED.updated_at;
```
(`{s},{a},{c}` ∈ {0,1}, đúng một số bằng 1 theo `mode`; `{gameDay}` = `GuildClock.GameDate(s.Now)` (0.A)). Bỏ cuộc (`forfeited`) không bao giờ tính. Hub: lệnh trận không đẩy `guildUpdated`; client đánh dấu view bang "cũ" khi nhận `battleEnded` và gọi `guildSync` khi vào lại sảnh/cảnh Bang Hội (5.4).

`donations` = `donation_tier IS NOT NULL ? 1 : 0`; `raids` = `raids_used`.

**Nhận thưởng nhiệm vụ** `POST /api/guild/quests/{questId}/claim`, thứ tự kiểm: phải là thành viên (`409 guildNotMember`); `questId` lạ → `404 notFound`; đã nhận hôm nay (bit trong `claimed_mask`, bit i = vị trí nhiệm vụ trong content, `q_campaign` = bit 0 … `q_raid` = bit 4) → `409 guildQuestClaimed` (`detail = questId`); tiến độ < mục tiêu → `409 guildQuestIncomplete` (`detail = questId`). Thành công: CH + XP bang (+ `levelUp`) + `contributionInGuild`, ghi sổ (3.5); đẩy `guildUpdated` cho cả bang, không đẩy `profileUpdated`. Rời bang rồi vào bang khác trong cùng ngày: bộ đếm và các bit đã nhận đi theo người.

Ví dụ: thắng 3 trận chiến dịch lúc 04:50, nhận `q_campaign` lúc 05:10 → `guildQuestIncomplete` (ngày mới, tiến độ 0/3).

### 2.9 Boss bang

**Định nghĩa trong content** (dùng lại địch và đội hình boss khu sẵn có, tên mới nguyên bản):

| Bậc | `bossId` | Tên | Boss (`enemyId`, slot, cấp) | Hộ vệ (enemyId@slot, cấp) | Triệu hồi | Lệnh/AI địch | Máu mỗi thành viên (`hpPerMember`) | Thưởng hạ boss / người |
|---|---|---|---|---|---|---|---|---|
| 1 | `gb_ham_sat` | Pháo Đài Hàm Sắt | `cau_truc` @1, C6 | `kep_neo`@0, `kep_neo`@2, `bo_sac`@4 (C6) | — | Reserve / Balanced | **40.000** | 50 CH + 150 ĐV |
| 2 | `gb_san_ho` | Rạn San Hô Mẹ | `tim_re` @4, C9 | `tuong_re`@0, `tuong_re`@1, `bau_bao_tu`@5 (C9) | `mam_non` C9 | Reserve / Balanced | **10.000** | 50 CH + 250 ĐV |
| 3 | `gb_mat_bao` | Mắt Bão Vành Đai | `bao_vanh_dai` @4, C12 | `coc_phat_xung`@0,@1,@2, `may_ham`@3, `linh_vanh_dai`@5 (C12) | `coc_phat_xung` C12 | Fortify / Balanced | **17.000** | 50 CH + 350 ĐV |

(Đội hình chép từ `z1s4`, `z2s4`, `z3s4` ở `Campaign.cs`. Mọi bậc: `BattleHpCap = 8.000`, `MinMemberFactor = 5`, `MaxMemberFactor = 30`; thưởng hạ boss không có HL.)

**Chu kỳ**: bậc 1 → 2 → 3 → 3 → 3 … (`GuildRules.BossForCycle`: sau bậc cuối lặp lại bậc cuối). `cycle` tăng 1 mỗi lần boss xuất hiện.

**Máu chung**: `hpMax = hpPerMember × clamp(memberCount lúc xuất hiện, 5, 30)`; ví dụ bang 1 người: bậc 1 = 200.000; bang 12 người: bậc 2 = 120.000; bang 30 người: bậc 3 = 510.000. Máu không đổi khi số thành viên đổi sau đó.

**Cân bằng** (`GuildBossBalanceTests`, 7.1): với đội tham chiếu (hồ sơ `JourneySimulator` sau `z1s4` / `z2s4` / `z3s4`), `HpPerMember / sát thương trung bình một lượt (10 seed) ∈ [4, 9]` — mục tiêu ≈ 6 lượt/người/boss. Số khởi đầu 12.000 / 30.000 / 60.000 cho tỉ lệ 1,8 / ∞ (sát thương ròng 0 vì Tim Rễ hồi máu theo %) / 21; sau khi thêm `BattleHpCap`, `HpPerMember` chỉnh thành 40.000 / 10.000 / 17.000. Sát thương tham chiếu ghi ở mock (`src/api/mock/guild.ts`) là ≈ 6.900 / 1.700 / 2.800 (tỉ lệ ≈ 5,8 / 5,9 / 6,1); bảng đo hiện hành in ra khi chạy test.

**Đội khởi đầu**: đội 3 người lúc mới tạo tài khoản gây sát thương rất thấp lên boss (có thể 0 trong 15 vòng) — bang là nội dung sau `z1s4`, khi người chơi đã có đội đầy đủ hơn. Hạ tầng test API (`GuildKit.UnlockAsync`) vì vậy dùng đội 6 người cấp 5.

**Lượt đánh**: **3 lượt/người/ngày game** (tính theo user). Hết → `409 guildRaidLimit`.

**Dựng trận và chạy engine** (hàm thuần `GuildRaid` trong `TramCongHuong.Game`):
1. Phe ta = **đội chiến dịch** đã lưu (`profile.formations.campaign`, `profile.policies.campaign`), chụp bằng `GuildRaid.SnapshotTeam` thành `RaidTeam(Policy, Units[{HeroId, Level, Slot}])` (cấp lấy từ `roster`, không từ client). Kiểm bằng `Formation.Validate(profile, slots, Formation.MaxUnits(FormationKind.Campaign))`; lỗi → `400 formationInvalid` + `formationCodes`. Trên thực tế mã này gần như không xảy ra: `ProfileSanitizer` sửa đội chiến dịch rỗng/hỏng về đội mặc định (`de_chan`, `tia_noi`, `va_mach`) khi nạp hồ sơ, trước khi lệnh đọc; `formationInvalid` còn là lưới an toàn (kiểm ở `GuildRaidTests`). Phe ta dựng bằng `BattleSetupBuilder.AllyTeam(units, policy)` (tách từ `BattleSetupBuilder.Build`, không đổi hành vi).
2. Phe địch = một đợt: boss `UnitPlacement.From(GameContent.BuildEnemyTemplate(enemyId, level), bossSlot) with { Stats = template.Stats with { Hp = battleHp } }` với **`battleHp = clamp(min(máu chung còn lại, BattleHpCap), 1, int.MaxValue)`** (`GuildRaid.BattleHp`; engine đặt `MaxHp = Hp = Stats.Hp`) + hộ vệ theo content; `SummonTemplates` theo content; `Rules = GameContent.Balance.Rules with { MaxAllyUnits = Campaign.MaxAllyUnits }` (giữ `MaxRounds = 15`). Lý do của trần: kỹ năng hồi máu theo % máu tối đa (vd. Tim Rễ hồi 4–6 %/vòng) vượt xa sát thương của đội khi máu trận bằng cả máu chung → sát thương ròng 0. Khi máu chung ≤ trần thì máu trận = máu chung còn lại.
3. `raidId = Guid.CreateVersion7()` (server sinh); `seed = GuildRaid.SeedFor(raidId) = Rng.HashSeed("guildraid:" + raidId.ToString("N"))`. Seed và ảnh chụp đội hình lưu vào `guild_raids` để tái hiện được.
4. `BattleEngine.RunAutoBattle(setup, GuildRaid.MaxActions = 5000)` (AI chọn cho **cả hai phe**, như mô phỏng `JourneySimulator`).
5. **Sát thương thô** = `battleHp − bossUnit.Hp` với `bossUnit` = đơn vị phe địch, `IsBoss`, không `Summoned`, `DefId == enemyId` trong `state.Units`; kẹp ≥ 0 (boss tự hồi máu thì tính theo **máu ròng mất đi**). Sát thương lên hộ vệ/triệu hồi **không** trừ vào máu chung. Vì `battleHp ≤ 8.000`, sát thương thô một lượt ≤ 8.000.
6. Kết thúc: thắng/thua/hoà theo `state.Result` (timeout 15 vòng = `timeoutScore`); **mọi kết cục đều được tính sát thương**. Nếu vòng lặp dừng do chạm `MaxActions` mà chưa kết thúc: kết cục ghi `draw`, `reason = timeoutScore`, ghi log cảnh báo, vẫn tính sát thương.

**Áp kết quả** (dưới khoá, 3.4): `applied = min(sát thương thô, hpLeft hiện tại)`; `hpLeft -= applied`. Thưởng mỗi lượt: **CH = min(25, 5 + floor(applied / 1000))**, **XP bang +5** (+ `levelUp`), `contributionInGuild += CH`. Ví dụ: applied 0 → 5 CH; 7.999 → 12 CH; 8.000 → 13 CH. Vì `applied ≤ 8.000`, CH một lượt thực tế ≤ **13**; trần 25 của công thức chỉ còn là chặn trên dùng trong tính kinh tế (2.12). Lệnh đánh không đẩy `profileUpdated`.

**Boss gục** (`hpLeft` về 0 trong lượt này): boss `defeated`, `defeated_at`, `killer_id`/`killer_name` = người đánh; nhật ký `bossDefeated`; tạo **thưởng chờ nhận** (`guild_claimables`, nguồn `bossKill`, hạn 7 ngày theo đồng hồ người nhận) = thưởng hạ boss của bậc cho từng người trong **danh sách nhận** (dưới đây); xả trạng thái `defeated` xuống DB (unique "một boss sống mỗi bang") rồi boss bậc kế xuất hiện ngay trong cùng lệnh (máu theo số thành viên lúc đó); nhật ký `bossSpawned`; xoá lượt đánh của bang có `game_day < hôm nay − 14`. Người chơi offline nhận qua thưởng chờ nhận, **không** cấp đẩy vào hồ sơ của họ (lệnh của người khác không bao giờ ghi hồ sơ của user khác).

**Danh sách nhận thưởng hạ boss** (`GuildCommands.EligibleKillRecipientsAsync`). Ứng viên = người **đang là thành viên** lúc boss gục **và** có ≥ 1 lượt đánh boss này (kể cả người kết liễu). Giữ lại người thoả **cả hai**:
1. **Thâm niên**: `joined_at ≤ spawned_at` của boss (vào bang không muộn hơn lúc boss xuất hiện), **hoặc** đã đánh boss này vào một **ngày game trước** ngày kết liễu. Chặn "nhảy bang": vào bang có boss sắp chết, đánh một lượt, nhận thưởng, rời (hạn chờ 24 giờ không đủ chặn). Người lập bang và người vào trước khi boss xuất hiện đủ thâm niên ngay.
2. **Trần tuần** (chỉ khi thưởng hạ boss có ĐV hoặc HL): số dòng `guild_claimables` nguồn `bossKill` có `materials > 0 || tokens > 0` của người đó, `created_at` trong tuần game **của chính người đó** (`[NextWeeklyResetUtc(NowFor(u)) − 7 ngày, NextWeeklyResetUtc(NowFor(u)))`, đã nhận hay chưa đều tính) **< `MaxKillRewardsPerWeek` (4)**.

Người bị loại vẫn được tính sát thương, CH, XP của lượt mình; boss vẫn gục và bang vẫn sang boss kế — họ chỉ không có dòng thưởng chờ nhận. `personal.revision` của người nhận (trừ người gọi) tăng 1.

**Lượt đang bay khi boss gục**: mô phỏng chạy **trước** khi khoá trên ảnh chụp `AsNoTracking`; khi áp, nếu không còn boss `alive` hoặc boss sống có id khác ảnh chụp → `409 guildBossChanged`, **không** tốn lượt, không ghi gì (rollback). Cũng trả `guildBossChanged` nếu lúc chụp bang không có boss sống. Client hiện toast "Boss vừa bị hạ — hãy đánh boss mới" và cho đánh lại.

**Thứ tự kiểm của lệnh đánh**: body/`requestId` (`400 validation` `detail = "body" | "requestId"`; `Guid.Empty` cũng sai) → `requestId` đã có (→ `202`, chỉ đẩy lại view) → thành viên (`409 guildNotMember`) → hết lượt (`409 guildRaidLimit`, kiểm cả trước mô phỏng lẫn dưới khoá) → đội hình (`400 formationInvalid`) → boss trong ảnh chụp (`409 guildBossChanged`).

**Idempotency của lệnh đánh**: body bắt buộc `requestId` (UUID client sinh mỗi lần bấm, giữ nguyên khi gửi lại). Unique `(user_id, request_id)`. Gặp lại `requestId` đã có → không chạy trận, không tốn lượt, trả `202` và đẩy lại view (kết quả lượt cũ trong `personal.lastRaid`). Vì seed sinh từ `raidId` do server cấp và lượt đã lưu, **gửi lại cùng request không thể tạo lượt thứ hai hay kết quả khác**.

### 2.10 Thưởng chờ nhận

| Luật | Giá trị |
|---|---|
| Nguồn | v1 chỉ `bossKill` |
| Hạn | 7 ngày từ lúc tạo (`expires_at`) |
| Nhận | `POST /api/guild/claimables/{id}/claim` — **không cần đang ở bang** (người đã rời, kể cả khi bang đã giải tán, vẫn nhận); không thuộc mình/không có → `404 notFound`; đã nhận hoặc `expires_at ≤ now` → `409 guildClaimGone`. Thành công: ĐV/HL vào hồ sơ (`profileUpdated` khi có ĐV/HL), CH vào số dư `guild_players.contribution`; **không** cộng `contribution_in_guild` (người nhận có thể đã rời bang) |
| Hiển thị | `personal.claimables`: chưa nhận và `expires_at > now` của người nhận, mới nhất trước; có ở **cả** trạng thái chưa vào bang |
| Dọn dẹp | `guildSync` xoá dòng của chính người gọi có `expires_at < now − 1 ngày`; `session/sync` làm việc tương tự theo lô 200 dòng (4.1) |

### 2.11 Cửa hàng bang

| `offerId` | Tên | Giá (CH) | Nhận | Hạn mức / tuần game | Cấp bang cần |
|---|---|---|---|---|---|
| `shop_dv_s` | Túi Đồng Vàng nhỏ | 40 | 100 ĐV | 7 | 1 |
| `shop_dv_m` | Rương Đồng Vàng | 120 | 320 ĐV | 3 | 2 |
| `shop_hl_1` | Một tờ Hải Lệnh | 250 | 1 HL | 1 | 3 |
| `shop_dv_l` | Két Đồng Vàng lớn | 300 | 850 ĐV | 1 | 4 |
| `shop_hl_2` | Hai tờ Hải Lệnh | 450 | 2 HL | 1 | 5 |

Luật mua `POST /api/guild/shop/{offerId}/buy`, thứ tự kiểm: thành viên (`409 guildNotMember`, kiểm lại sau khi giữ `FOR SHARE` bang); món lạ → `404 notFound`; cấp bang < cần → `403 guildShopLocked` (`detail = offerId`); đã mua đủ hạn mức tuần (theo **user** và tuần game của người mua, không theo bang — đổi bang không làm mới) → `409 guildShopLimit` (`detail = offerId`); thiếu CH → `400 notEnoughContribution`. Mỗi lệnh mua **một** món; trước khi đếm, xoá các dòng mua của tuần khác của chính người mua. Chỉ người mua nhận `profileUpdated` + `guildUpdated`; lệnh mua không cập nhật `last_active_at`. Ví dụ: tuần `2026-W49` đã mua 7 `shop_dv_s`, mua thêm lúc 2026-12-06T21:59Z → `guildShopLimit`; lúc 22:00Z (tuần W50) → thành công.

### 2.12 Kinh tế

**Thu nhập CH tối đa / người** (chặn trên, không tốn ĐV): nhiệm vụ 85/ngày (20+20+20+10+15) + đánh boss tối đa 75/ngày (3 × 25) = **160/ngày ⇒ 1.120/tuần**, cộng 50 mỗi lần hạ boss, **tối đa 4 lần/tuần** (luật `MaxKillRewardsPerWeek`, 2.9) ⇒ ≤ 200 ⇒ **≤ 1.320 CH/tuần**. Thực tế thấp hơn: `BattleHpCap` giữ CH mỗi lượt ≤ 13 (2.9). Quyên góp cho thêm 10–70 CH/ngày nhưng **tốn** 100–800 ĐV.

**Không có vòng lặp sinh lời**: đổi CH lấy ĐV ở tỉ lệ ≤ 2,83 ĐV/CH; quyên góp trả ≤ 0,1 CH/ĐV (+10 CH nhiệm vụ góp quỹ) ⇒ góp 100 ĐV nhận tối đa 20 CH ≈ 57 ĐV. Quỹ bang là **bể hút ĐV ròng**.

**Trần ĐV / HL mỗi người theo cấp bang** (cửa hàng đổi đủ hạn mức + hạ boss tối đa 4 lần/tuần — trần được mã ép, nên đây là trường hợp xấu nhất):

| Cấp bang | Cửa hàng ĐV / tuần (CH cần) | HL / tuần | Hạ boss ĐV / tuần (bậc 1 → 3) | Tổng ĐV / tuần tối đa | Trung bình / ngày | Trần trong MỘT ngày (dồn mua cả tuần) |
|---|---|---|---|---|---|---|
| 1 | 700 (280) | 0 | 600 → 1.400 | 1.300 → 2.100 | 186 → 300 | 700 + 350 × số boss gục hôm đó |
| 2 | 1.660 (640) | 0 | 600 → 1.400 | 2.260 → 3.060 | 323 → 437 | 1.660 + … |
| 3 | 1.660 (640) | 1 (250) | 600 → 1.400 | 2.260 → 3.060 | 323 → 437 | 1.660 + … |
| 4 | 2.510 (940) | 1 (250) | 600 → 1.400 | 3.110 → 3.910 | 444 → 559 | 2.510 + … |
| 5–6 | 2.510 (940) | 3 (700) | 600 → 1.400 | 3.110 → 3.910 | 444 → 559 | 2.510 + … |

Ở cấp 5, mua hết cần 1.640 CH/tuần > 1.320 CH kiếm được ⇒ trần thực tế thấp hơn bảng. CH cần để mua hết theo cấp (ĐV + HL): 280 / 640 / 890 / 1.190 / 1.640 / 1.640.

**So với thu nhập sẵn có**: thắng chơi lại khu 1: 36–78 ĐV, khu 2: 114–192, khu 3: 228–360 (`Campaign.cs:64–112`); thắng lặp Đấu trường 40 (`Balance.cs:20`); chơi lại thử thách 66–228 (`Extras.cs:31–46`). Một người cày 10 trận khu 3/ngày ≈ 2.300–3.600 ĐV. Bang ở trần ≈ **≤ 560 ĐV/ngày ≈ 2 trận khu 3** (~16–24 % thu nhập cày), trừ đi quỹ đã góp.

**Hải Lệnh**: nguồn hiện có tổng 33 (chiến dịch 15, thử thách 10, Đấu trường 8), chỗ tiêu chỉ 8 (hai giấy chiêu mộ, `Extras.cs:12–18`) ⇒ ≤ 3 HL/tuần từ bang **không** ảnh hưởng tiến độ hiện tại. Khi thêm chỗ tiêu HL mới phải xét lại trần này.

**Vì sao test cân bằng chiến dịch vẫn đúng**: `JourneySimulator` (`server/tests/TramCongHuong.Game.Tests/Balance/JourneySimulator.cs`) mô phỏng chiến dịch bằng chính hàm miền và **không gọi mã bang** ⇒ test không đổi. Tính hợp lệ về thiết kế được giữ vì: (1) bang mở sau `z1s4`, chiến dịch phải chơi được không cần bang (simulator chứng minh); (2) thu nhập bang chỉ **cộng thêm** và bị chặn bởi hạn mức tuần ≈ 16–24 % thu nhập cày; (3) quỹ bang hút ĐV ròng. Test `GuildEconomyTests` (7.1) tính trần từ content và khoá: cửa hàng theo cấp đúng bảng trên; ĐV/tuần ở mọi cấp × mọi bậc ≤ 4.000 (cấp 1 bậc 1 = 1.300; xấu nhất cấp 5–6 bậc 3 = **3.910**, tính từ `MaxKillRewardsPerWeek = 4` × 350 + 2.510); thêm một lần hạ boss là vượt 4.000 (trần không còn dư chỗ); HL/tuần ≤ 3 và boss không cấp HL; CH tối đa 160/ngày, 1.120/tuần, **1.320/tuần** kể cả hạ boss; 1.640 CH cần ở cấp 5 > 1.320; không vòng lặp sinh lời (tốt nhất 0,2 CH/ĐV × ≤ 2,83 ĐV/CH < 1); ≤ 560 ĐV/ngày và < 25 % của 10 trận chơi lại `z3s1` — đổi content làm vượt trần là test đỏ.

---

## 3. Mô hình dữ liệu

### 3.1 Nguyên tắc
- **Không đổi hồ sơ JSON.** Thành viên, CH, bộ đếm ngày, lượt boss, lượt mua nằm ở bảng bang. ĐV/HL cấp cho người chơi đi qua `GameSession.SaveProfile` (đường lưu hồ sơ, concurrency token `revision`, `GameDbContext.cs:39`) + dòng `reward_ledger`.
- Thời gian: `timestamptz` (kiểu `DateTime` UTC như các bảng có sẵn); ngày game: `date` (`DateOnly`); tuần game: `varchar(8)` (`2026-W49`).
- Tên cột snake_case, cấu hình trong `GameDbContext.OnModelCreating` như các bảng hiện có (`GameDbContext.cs:18–96`).

### 3.2 Bảng

**`guilds`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | uuid | PK, `ValueGeneratedNever` (server sinh `Guid.CreateVersion7()`) |
| `name` | varchar(16) | not null — tên hiển thị đã chuẩn hoá (2.2) |
| `name_key` | varchar(16) | not null; **unique** `ux_guilds_name_key` |
| `emblem_id` | varchar(16) | not null |
| `motto` | varchar(60) | not null, mặc định `''` |
| `notice` | varchar(300) | not null, mặc định `''` |
| `notice_edited_at` | timestamptz | null |
| `notice_edited_by` | uuid | null, FK `users(id)` ON DELETE SET NULL |
| `open` | boolean | not null, mặc định `true` |
| `xp` | bigint | not null, `ck_guilds_xp`: `xp >= 0` |
| `member_count` | integer | not null, `ck_guilds_member_count`: `member_count between 0 and 30` |
| `revision` | bigint | not null; **concurrency token** (`IsConcurrencyToken`); tăng 1 mỗi lần đổi trạng thái chung |
| `created_at`, `updated_at` | timestamptz | not null |

Index: `ix_guilds_directory` (`open` desc, `xp` desc, `member_count` desc, `created_at`).

**`guild_members`** (một người tối đa một bang)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `user_id` | uuid | **PK**, FK `users` ON DELETE CASCADE |
| `guild_id` | uuid | not null, FK `guilds` ON DELETE CASCADE |
| `role` | varchar(8) | `ck_guild_members_role`: `role in ('leader','officer','member')` |
| `joined_at`, `last_active_at` | timestamptz | not null |
| `contribution_in_guild` | bigint | not null (không có check; chỉ được cộng) |

Khoá chính tên `pk_guild_members` (`GameDbContext.GuildMemberPrimaryKey`; vi phạm → `409 guildAlreadyMember`). Index: `ix_guild_members_guild` (`guild_id`, `role`); **unique có điều kiện** `ux_guild_members_one_leader` (`guild_id`) `WHERE role = 'leader'`.

**`guild_players`** (mỗi người chơi một dòng, tồn tại xuyên các bang; tạo lười)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `user_id` | uuid | PK, FK `users` CASCADE |
| `contribution` | integer | not null, `ck_guild_players_contribution`: `contribution between 0 and 999999999` |
| `join_cooldown_until` | timestamptz | null |
| `revision` | bigint | not null, mặc định 1; **concurrency token**; = `personal.revision` của view (tăng 1 mỗi lần đổi phần cá nhân, 4.4) |
| `updated_at` | timestamptz | not null |

**`guild_member_days`** (bộ đếm theo ngày game, theo **user**)
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `user_id` | uuid | PK(1), FK `users` CASCADE |
| `game_day` | date | PK(2) |
| `stage_wins`, `arena_wins`, `challenge_clears` | smallint | not null, `ck_guild_member_days_counters`: mỗi cột `between 0 and 999` |
| `donation_tier` | varchar(8) | null, `ck_guild_member_days_tier`: `in ('small','medium','large')` |
| `raids_used` | smallint | not null, `ck_guild_member_days_raids`: `between 0 and 20` |
| `claimed_mask` | integer | not null, `ck_guild_member_days_mask`: `>= 0` |
| `updated_at` | timestamptz | not null |

Index: `ix_guild_member_days_day` (`game_day`). Dọn: `guildSync` và `session/sync` (lô 200) xoá dòng của chính user có `game_day < hôm nay − 14`.

**`guild_log`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | bigint | PK identity always |
| `guild_id` | uuid | FK `guilds` CASCADE |
| `kind` | varchar(24) | `ck_guild_log_kind`: một trong 13 giá trị `GuildLogKind` (4.3) |
| `actor_id`, `target_id` | uuid | null (không FK — tên đã chụp lại) |
| `actor_name`, `target_name` | varchar(20) | null (username tại thời điểm ghi; username bất biến) |
| `data` | jsonb | null — tham số (`tier`, `level`, `bossId`, `open`…) |
| `created_at` | timestamptz | not null |

Index: `ix_guild_log_guild_id` (`guild_id`, `id` desc). Giữ **200** dòng mới nhất mỗi bang: sau mỗi lần xả (`GuildCtx.FlushAsync`), `DELETE FROM guild_log WHERE guild_id = @g AND id < (SELECT id FROM guild_log WHERE guild_id = @g ORDER BY id DESC OFFSET 199 LIMIT 1)`.

**Gộp dòng "lật trạng thái"** (`GuildCtx`, trước khi chèn): hai họ — vai trò `{promoted, demoted}` (mục tiêu = người bị phong/thôi chức) và chỉnh sửa `{noticeEdited, settingsChanged}` (mục tiêu null). Dòng mới thuộc một họ **thay thế mọi dòng cùng (họ, người làm, mục tiêu)** có `|Δ created_at| ≤ 5 phút`, tìm ngược trong 50 dòng mới nhất và **dừng ở dòng đầu tiên không thuộc họ nào** (dòng của họ khác hoặc cặp khác xen giữa không cản việc gộp — vd. phong A, phong B, thôi chức A, thôi chức B lặp lại chỉ còn một dòng cho mỗi cặp). Dòng khác (vào/rời/mời rời/trao quyền/góp/lên cấp/boss) không bao giờ bị gộp và chặn việc gộp ngược về trước. Cùng giới hạn đổi vai trò theo bang (4.7), một người không làm đầy nhật ký được.

**`guild_bosses`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | uuid | PK |
| `guild_id` | uuid | FK `guilds` CASCADE |
| `cycle` | integer | not null, `ck_guild_bosses_cycle`: ≥ 1 |
| `tier` | smallint | not null, `ck_guild_bosses_tier`: ≥ 1 |
| `boss_def_id` | varchar(32) | not null |
| `hp_max` | bigint | not null, `ck_guild_bosses_hp_max`: `> 0` |
| `hp_left` | bigint | not null, `ck_guild_bosses_hp`: `hp_left between 0 and hp_max` |
| `status` | varchar(10) | `ck_guild_bosses_status`: `in ('alive','defeated')` |
| `spawned_at` | timestamptz | not null |
| `defeated_at` | timestamptz | null |
| `killer_id` | uuid | null |
| `killer_name` | varchar(20) | null |

Index: **unique có điều kiện** `ux_guild_bosses_one_alive` (`guild_id`) `WHERE status = 'alive'`; `ix_guild_bosses_guild_cycle` (`guild_id`, `cycle` desc).

**`guild_raids`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | uuid | PK (= `raidId`) |
| `guild_id` | uuid | FK `guilds` CASCADE |
| `boss_id` | uuid | FK `guild_bosses` CASCADE |
| `user_id` | uuid | FK `users` CASCADE |
| `request_id` | uuid | not null; **unique** `ux_guild_raids_request` (`user_id`, `request_id`) |
| `game_day` | date | not null |
| `raid_index` | smallint | not null, `ck_guild_raids_index`: `between 1 and 20` (luật hiện tại 1..3); **unique** `ux_guild_raids_user_day_index` (`user_id`, `game_day`, `raid_index`) |
| `seed` | bigint | not null (uint) |
| `team` | jsonb | not null — `{"policy":"reserve","units":[{"heroId":"de_chan","level":5,"slot":1},…]}` |
| `damage_raw`, `damage` | integer | not null, `ck_guild_raids_damage`: cả hai ≥ 0 (`damage` = đã kẹp theo máu còn) |
| `outcome` | varchar(8) | `ck_guild_raids_outcome`: `in ('victory','defeat','draw')` |
| `reason` | varchar(16) | `BattleEndReason` camelCase |
| `rounds` | smallint | not null |
| `contribution` | integer | not null |
| `killed_boss` | boolean | not null |
| `created_at` | timestamptz | not null |

Index: `ix_guild_raids_guild_day` (`guild_id`, `game_day`); `ix_guild_raids_boss_user` (`boss_id`, `user_id`). Dọn: (1) khi boss gục, xoá lượt của bang có `game_day < hôm nay − 14`; (2) `session/sync` của một thành viên, tối đa 1 lần / 10 phút / bang trong một tiến trình, xoá tối đa 200 lượt có `game_day < hôm nay − 14` **của boss đã gục** (lượt của boss đang sống được giữ để xét thưởng hạ boss).

**`guild_claimables`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users` CASCADE |
| `guild_id` | uuid | null, FK `guilds` ON DELETE SET NULL |
| `source` | varchar(16) | `ck_guild_claimables_source`: `in ('bossKill')` |
| `source_id` | uuid | not null (id boss); **unique** `ux_guild_claimables_source` (`user_id`, `source`, `source_id`) |
| `contribution`, `materials`, `tokens` | integer | not null, `ck_guild_claimables_amounts`: cả ba ≥ 0 |
| `data` | jsonb | not null — `{"bossId":"gb_ham_sat","tier":1,"guildName":"Hải Âu"}` |
| `created_at`, `expires_at` | timestamptz | not null |
| `claimed_at` | timestamptz | null |

Index: `ix_guild_claimables_open` (`user_id`) `WHERE claimed_at IS NULL`.

**`guild_shop_purchases`**
| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `user_id` | uuid | PK(1), FK `users` CASCADE |
| `game_week` | varchar(8) | PK(2) |
| `offer_id` | varchar(16) | PK(3) |
| `count` | smallint | not null, `ck_guild_shop_purchases_count`: ≥ 1 |
| `updated_at` | timestamptz | not null |

Dọn: khi mua, xoá dòng của chính người mua có `game_week ≠ tuần hiện tại`; `session/sync` (lô 200) xoá dòng của chính user có `game_week < tuần hiện tại`.

### 3.3 Entity EF Core và migration

Tệp `server/src/TramCongHuong.Api/Data/Entities.cs` có 9 lớp: `GuildEntity`, `GuildMemberEntity`, `GuildPlayerEntity`, `GuildMemberDayEntity`, `GuildLogEntity`, `GuildBossEntity`, `GuildRaidEntity`, `GuildClaimableEntity`, `GuildShopPurchaseEntity` (tên thuộc tính PascalCase ↔ cột snake_case như trên; vai trò/trạng thái lưu chuỗi camelCase, hằng số trong lớp tĩnh `GuildRoles`, `GuildBossStatus` giống `BattleStatus`). Cấu hình ở `GameDbContext.ConfigureGuilds`; hằng tên: `GuildNameIndex = "ux_guilds_name_key"`, `GuildOneLeaderIndex`, `GuildOneAliveBossIndex`, `GuildRaidRequestIndex`, `GuildRaidUserDayIndex`, `GuildClaimSourceIndex`, `GuildMemberPrimaryKey = "pk_guild_members"`.

**Một migration duy nhất**: `server/src/TramCongHuong.Api/Data/Migrations/20261201090000_Guilds.cs` (+ `.Designer.cs`, cập nhật `GameDbContextModelSnapshot.cs`), lớp `Guilds`.

### 3.4 An toàn đồng thời trên dòng dùng chung

`UserLocks` (`CommandRunner.cs:16–35`) chỉ tuần tự hoá lệnh **của cùng một người** trong **một tiến trình**; dòng bang bị nhiều người đổi cùng lúc (và có thể từ nhiều instance). Quy tắc chọn:

| Cơ chế | Dùng cho | Lý do |
|---|---|---|
| **Khoá bi quan** `SELECT … FOR UPDATE` trên dòng `guilds` trong transaction của lệnh | **mọi** lệnh đổi trạng thái chung của bang | Transaction ngắn (ms), ≤ 30 người/bang; đơn giản và đúng; kiểm sức chứa bắt buộc phải bi quan nên thống nhất một cách. |
| `FOR SHARE` trên `guilds` | mua cửa hàng (đọc cấp + tư cách thành viên, không đổi bang) | Cho các lượt mua song song; vẫn chặn khi có kick/trao quyền đang giữ `FOR UPDATE`. |
| Upsert nguyên tử (`ON CONFLICT DO UPDATE SET x = x + n`) | bộ đếm trận (2.8) | Một câu SQL, không cần đọc-trước; không đụng dòng bang. |
| Concurrency token `guilds.revision`, `guild_players.revision` | lưới an toàn | Đã khoá thì token không bao giờ lệch; nếu một đường code quên khoá, `SaveChanges` ném `DbUpdateConcurrencyException` → `500 saveFailed` (client: thử lại / đồng bộ) thay vì mất cập nhật. Không có vòng thử lại lạc quan. |

**Thứ tự khoá cố định (chống deadlock)**: `guilds` → `guild_members` (theo `user_id` tăng dần) → `guild_players` (theo `user_id` tăng dần) → `guild_member_days` → `guild_bosses` → `guild_claimables`. Lệnh không cần `guilds` (nhận thưởng chờ nhận) bắt đầu từ `guild_players`.

**Bẫy EF bắt buộc tránh**: EF trả về **bản đang theo dõi** nếu thực thể đã nạp trước đó trong cùng `DbContext` và KHÔNG ghi đè giá trị mới đọc ⇒ câu khoá phải là lần nạp **đầu tiên** của dòng đó trong lệnh; mọi lần đọc trước khoá (vd. ảnh chụp trước khi mô phỏng boss) dùng `AsNoTracking()`. Dòng thành viên luôn nạp `AsNoTracking` (khoá qua câu SQL) và đổi bằng `ExecuteUpdate`/`ExecuteDelete`. Helper `GuildLocks`:

```csharp
static Task<GuildEntity?> LockGuildAsync(GameDbContext db, Guid id, CancellationToken ct) =>
    db.Guilds.FromSqlInterpolated($"SELECT * FROM guilds WHERE id = {id} FOR UPDATE").SingleOrDefaultAsync(ct);
static Task<GuildEntity?> ShareGuildAsync(...)               // … FOR SHARE, AsNoTracking
static Task<List<GuildMemberEntity>> LockMembersAsync(db, guildId, userIds, ct)
    // một câu: SELECT * FROM guild_members WHERE guild_id = {g} AND user_id = ANY({ids}) ORDER BY user_id FOR UPDATE (AsNoTracking)
static Task<GuildPlayerEntity> EnsureAndLockPlayerAsync(...)
    // INSERT INTO guild_players(user_id, contribution, revision, updated_at) VALUES ({u}, 0, 1, {now}) ON CONFLICT DO NOTHING;
    // rồi SELECT * FROM guild_players WHERE user_id = {u} FOR UPDATE
static Task<GuildMemberDayEntity> EnsureAndLockDayAsync(...) // tương tự trên (user_id, game_day)
static Task<GuildBossEntity?> LockAliveBossAsync(...)        // SELECT * FROM guild_bosses WHERE guild_id = {g} AND status = 'alive' FOR UPDATE
```

`GuildCtx.LockOwnGuildAsync(ct, extraMembers)` = đọc `guild_id` của người gọi (`AsNoTracking`) → `LockGuildAsync` → `LockMembersAsync(người gọi + mục tiêu)` → cập nhật `last_active_at` của người gọi; không còn là thành viên → `409 guildNotMember`. `GuildCtx.FlushAsync` ánh xạ lỗi lưu: unique `ux_guilds_name_key` → `guildNameTaken`, `pk_guild_members` → `guildAlreadyMember`, mọi lỗi lưu khác (kể cả lệch token) → `500 saveFailed`. Revision của người khác (mục tiêu, người nhận thưởng) tăng bằng upsert nguyên tử `GuildCtx.BumpPlayerRevisionAsync` theo `user_id` tăng dần, sau mọi khoá thành viên.

Kịch bản đua bắt buộc (có test song song, 7.2):

| Kịch bản | Diễn biến | Kết quả bảo đảm |
|---|---|---|
| Hai người vào **chỗ trống cuối** | cả hai `LockGuildAsync`; người thứ hai chờ; sau khi người đầu commit, đọc `member_count = capacity` | đúng 1 × `202`, 1 × `409 guildFull`; `member_count` = sức chứa |
| Một người vào hai bang cùng lúc (hai instance) | PK `guild_members.user_id` | 1 thành công, 1 `409 guildAlreadyMember` (bắt unique violation như `AuthEndpoints.cs:67`) |
| Quyên góp đồng thời (N người) | tuần tự hoá trên dòng `guilds` | `xp` cuối = Σ XP; không mất cập nhật |
| Đánh boss đồng thời khi boss gần chết | mô phỏng song song **ngoài khoá**; áp tuần tự dưới khoá; người áp trước làm `hp_left` về 0 → boss mới; người sau thấy id boss khác | đúng 1 lượt `killedBoss = true`; các lượt sau nhận `409 guildBossChanged`, không tốn lượt; `Σ damage` của boss cũ = `hp_max`; đúng một boss `alive` |
| Kick ↔ rời bang | cả hai khoá `guilds` trước | kick trước → rời nhận `409 guildNotMember`; rời trước → kick nhận `404 notFound`; `member_count` đúng |
| Trao quyền ↔ người nhận rời bang | như trên | trao trước → người nhận thành Thuyền trưởng, lệnh rời của họ nhận `409 guildLeaderMustTransfer`; rời trước → trao nhận `404`; luôn đúng 1 Thuyền trưởng (`ux_guild_members_one_leader`) |
| Kick ↔ nạn nhân mua cửa hàng | kick `FOR UPDATE`, mua `FOR SHARE` | tuần tự; mua sau kick → `409 guildNotMember` |
| Hạ boss ↔ thành viên khác nhận thưởng chờ nhận | hạ boss tăng revision người nhận bằng upsert theo `user_id` tăng dần; nhận thưởng cập nhật `last_active_at` (dòng thành viên) rồi khoá `guild_players` của mình, không khoá `guilds` | không có vòng chờ; số dư CH đúng |
| Hai người lập bang cùng tên khác dấu | unique `ux_guilds_name_key` | đúng 1 bang; người kia `409 guildNameTaken` |
| Một người góp / mua / nhận cùng thưởng hai lần song song | khoá theo user + khoá dòng | chỉ một lần có hiệu lực; không trừ/cộng hai lần |

### 3.5 Idempotency và sổ thưởng

Hai lớp chốt: (1) **trạng thái dòng bang dưới khoá** (cờ/bộ đếm) là chốt chính; (2) dòng `reward_ledger` unique `(user_id, tx_id)` (`GameDbContext.cs:54`) là chốt cuối ở mức DB (vi phạm ⇒ `500 saveFailed`, không bao giờ cấp hai lần). Thêm vào `GameSession`:

```csharp
/// Ghi một dòng sổ thưởng cho giao dịch bang (không đi qua ClaimedTx/RecentRunTx).
public void AddLedger(string txId, object payload);   // Db.RewardLedger.Add(new { UserId, TxId, BattleId = null, Payload = EngineJson.Serialize(payload), CreatedAt = Now })
```

Cấp ĐV/HL: hàm thuần `GuildEconomy.Credit(Profile, int materials, int tokens)` → bản sao hồ sơ với tài nguyên cộng (kẹp 999.999.999 như `Rewards.cs:11`), rồi `s.SaveProfile(next)`. Trừ ĐV: `GuildEconomy.Spend(Profile, int materials)` (ném `GameException(NotEnoughMaterials)`).

| Thao tác | `tx_id` (≤ 128 ký tự) | Payload | Chốt chính |
|---|---|---|---|
| Quyên góp | `guild:donate:{gameDay}` | `{ "tier", "materials":-n, "contribution", "guildXp", "guildId" }` | `guild_member_days.donation_tier` |
| Nhận nhiệm vụ | `guild:quest:{gameDay}:{questId}` | `{ "contribution", "guildXp", "guildId" }` | bit `claimed_mask` |
| Lượt đánh boss | `guild:raid:{raidId:N}` | `{ "contribution", "damage", "guildXp", "bossId" }` | `ux_guild_raids_request` |
| Nhận thưởng hạ boss | `guild:kill:{bossId:N}` | `{ "contribution", "materials", "tokens" }` | `guild_claimables.claimed_at` + `ux_guild_claimables_source` |
| Mua cửa hàng | `guild:shop:{gameWeek}:{offerId}:{n}` (n = số thứ tự lượt mua trong tuần, 1..hạn mức) | `{ "cost", "materials", "tokens" }` | `guild_shop_purchases.count` |
| Lập bang (chi) | — (không ghi sổ, như nâng cấp) | — | PK `guild_members.user_id` |

`gameDay` dạng `yyyy-MM-dd`; ledger đã phân vùng theo `user_id` nên tx không cần user id.

### 3.6 Cấu hình content

`server/src/TramCongHuong.Content/ContentModels.cs` thêm (và `ContentBundle.Guild`, `ContentCatalog.Guild`, `GameContent.Guild` + chỉ mục `GuildQuestById`, `GuildBossById`, `GuildShopById`); dữ liệu ở tệp mới `Guild.cs` (`internal static class GuildData`):

```csharp
public enum GuildDonationTier { Small, Medium, Large }
public enum GuildQuestCounter { StageWins, ArenaWins, ChallengeClears, Donations, Raids }

public sealed record GuildConfig
{
    public string UnlockStageId { get; init; } = "";        // "z1s4"
    public int CreateCostMaterials { get; init; }            // 500
    public int NameMinLength { get; init; }                  // 3
    public int NameMaxLength { get; init; }                  // 16
    public int MottoMaxLength { get; init; }                 // 60
    public int NoticeMaxLength { get; init; }                // 300
    public int NoticeMaxLines { get; init; }                 // 6
    public int MaxOfficers { get; init; }                    // 3
    public int LeaveCooldownHours { get; init; }             // 24
    public int KickCooldownHours { get; init; }              // 2
    public int DonationsPerDay { get; init; }                // 1
    public int RaidsPerDay { get; init; }                    // 3
    public int ClaimableExpiryDays { get; init; }            // 7
    public int MaxKillRewardsPerWeek { get; init; } = 4;     // trần thưởng hạ boss có tài nguyên / người / tuần game (2.9)
    public IReadOnlyList<string> Emblems { get; init; } = [];
    public IReadOnlyList<GuildLevelDef> Levels { get; init; } = [];
    public IReadOnlyList<GuildDonationDef> Donations { get; init; } = [];
    public IReadOnlyList<GuildQuestDef> Quests { get; init; } = [];
    public GuildRaidRewardDef RaidReward { get; init; } = new(5, 1000, 25, 5);
    public IReadOnlyList<GuildBossDef> Bosses { get; init; } = [];   // thứ tự = chu kỳ; sau phần tử cuối lặp phần tử cuối
    public IReadOnlyList<GuildShopOfferDef> Shop { get; init; } = [];
}
public sealed record GuildLevelDef(int Level, long XpRequired, int Capacity);
public sealed record GuildDonationDef(GuildDonationTier Tier, int Materials, int GuildXp, int Contribution);
public sealed record GuildQuestDef(string Id, GuildQuestCounter Counter, int Target, int Contribution, int GuildXp, string NameKey, string DescKey);
public sealed record GuildRaidRewardDef(int BaseContribution, int DamagePerContribution, int MaxContribution, int GuildXp);
public sealed record GuildBossDef
{
    public string Id { get; init; } = "";
    public int Tier { get; init; }
    public string NameKey { get; init; } = "";               // guildBoss.<id>.name
    public string DescKey { get; init; } = "";               // guildBoss.<id>.desc
    public string EnemyId { get; init; } = "";
    public int Level { get; init; }
    public int BossSlot { get; init; }
    public int HpPerMember { get; init; }                    // 40.000 / 10.000 / 17.000
    public int BattleHpCap { get; init; } = 8_000;           // máu boss trong trận = min(máu chung còn lại, BattleHpCap)
    public int MinMemberFactor { get; init; } = 5;
    public int MaxMemberFactor { get; init; } = 30;
    public IReadOnlyList<EnemyPlacement> Escorts { get; init; } = [];
    public IReadOnlyList<SummonRef> Summons { get; init; } = [];
    public PolicyId? EnemyPolicy { get; init; }
    public AiProfile EnemyAi { get; init; } = new();
    public Reward KillReward { get; init; } = new();          // ĐV/HL, UnlockHeroes phải rỗng
    public int KillContribution { get; init; }                // 50
}
public sealed record GuildShopOfferDef(string Id, string NameKey, int CostContribution, Reward Reward, int WeeklyLimit, int RequiredLevel);
```

`ContentValidator.ValidateGuild` kiểm (lỗi mang tiền tố `guild`, trừ các mã chung `brokenRef`/`invalidSlot`/`duplicateSlot`/`invalidLevel`): `UnlockStageId` là màn chiến dịch; `CreateCostMaterials ≥ 0`; độ dài tên `1 ≤ min ≤ max ≤ 16`; `MottoMaxLength` 0..60; `NoticeMaxLength` 0..300; `NoticeMaxLines ≥ 1`; `MaxOfficers ≥ 0`; hạn chờ không âm; `DonationsPerDay = 1` (v1 chỉ hỗ trợ 1); `RaidsPerDay` 1..20; `ClaimableExpiryDays ≥ 1`; `MaxKillRewardsPerWeek` 1..50; `RaidReward` hợp lệ; đúng 12 emblem id duy nhất dạng `a–z_` ≤ 16 ký tự; cấp 1..n liên tiếp, cấp 1 có `XpRequired = 0`, XP và sức chứa tăng ngặt, sức chứa 1..30; 3 mức góp mỗi mức đúng một định nghĩa, số dương, giá tăng; `Quests` id duy nhất, ≤ 31 nhiệm vụ (vừa `claimed_mask`), `Counter` hợp lệ, số không âm; boss: có ít nhất một, id duy nhất, `Tier` = vị trí + 1, slot 0–5 không trùng kể cả `BossSlot`, cấp trong giới hạn, `EnemyId`/hộ vệ/triệu hồi tồn tại, `HpPerMember ≥ 1`, `BattleHpCap ≥ 1`, hệ số thành viên `1 ≤ min ≤ max ≤ 30`, `HpPerMember × MaxMemberFactor ≤ 2.000.000.000`, `KillReward.UnlockHeroes` rỗng, thưởng không âm; cửa hàng: id duy nhất ≤ 16 ký tự (cột `offer_id`), `RequiredLevel` ∈ cấp đã định nghĩa, `WeeklyLimit ≥ 1`, giá ≥ 1, `Reward.UnlockHeroes` rỗng, thưởng không âm. Khoá i18n bắt buộc (khối thu thập khoá của `ContentValidator`): `guildBoss.<id>.name|desc`, `guildQuest.<id>.name|desc`, `guildShop.<id>.name`, `guildEmblem.<id>.name` — nằm trong `locales/vi/content.json`.

---

## 4. API

Quy ước giữ nguyên `src/contracts/api.ts:1–18`: lệnh → `202 { "ok": true }` + kết quả qua hub; truy vấn trả dữ liệu. JSON camelCase, enum chuỗi camelCase (`EngineJson`). Mọi endpoint cần Bearer JWT.

### 4.1 Bảng endpoint

| # | Method + path | Body | Thành công | Lỗi (ngoài `401`, `429`, `500 saveFailed/internal`) | Gửi lại |
|---|---|---|---|---|---|
| Q1 | `GET /api/guilds?q={q}&page={n}&onlyOpen={bool}` | — | `200 GuildDirectoryPage` | `400 validation` (`detail = "q"` khi `q` sau cắt > 16 ký tự; `"page"` khi `page` ∉ 1..50; thiếu `page` = 1) | (truy vấn) |
| Q2 | `GET /api/guilds/{guildId}` | — | `200 GuildPublicView` | `404 notFound` (cả khi id không phải UUID) | (truy vấn) |
| Q3 | `GET /api/guild/log?beforeId={id}` | — | `200 GuildLogPage` (30 dòng mới nhất có `id < beforeId`; thiếu `beforeId` = 30 dòng mới nhất) | `400 validation` (`detail = "beforeId"` khi < 1), `409 guildNotMember` | (truy vấn) |
| C1 | `POST /api/guild/sync` | — | `202`; đẩy `guildUpdated` | — | `safe` |
| C2 | `POST /api/guilds` | `CreateGuildRequest` | `202`; đẩy `profileUpdated` + `guildUpdated` | `400 validation\|guildNameInvalid\|guildTextInvalid\|notEnoughMaterials`, `403 locked`, `409 guildNameTaken\|guildAlreadyMember\|guildJoinCooldown` | `safe` |
| C3 | `POST /api/guilds/{guildId}/join` | — | `202` | `403 locked`, `404`, `409 guildAlreadyMember\|guildJoinCooldown\|guildClosed\|guildFull` | `safe` |
| C4 | `POST /api/guild/leave` | — | `202` | `409 guildNotMember\|guildLeaderMustTransfer` | `safe` |
| C5 | `POST /api/guild/disband` | `{ "confirm": true }` | `202` | `400 confirmRequired`, `403 guildForbidden`, `409 guildNotMember\|guildLeaderMustTransfer` | `safe` |
| C6 | `PATCH /api/guild/settings` | `GuildSettingsPatch` | `202` | `400 validation\|guildTextInvalid`, `403 guildForbidden`, `409 guildNotMember` | `unsafe` |
| C7 | `POST /api/guild/members/{userId}/promote` | — | `202` | `400 validation(self)`, `403 guildForbidden`, `404`, `409 guildNotMember\|guildOfficerLimit`, `429 rateLimited(roleChanges)` | `safe` |
| C8 | `POST /api/guild/members/{userId}/demote` | — | `202` | như C7 (trừ `guildOfficerLimit`) | `safe` |
| C9 | `POST /api/guild/members/{userId}/kick` | — | `202` | `400 validation(self)`, `403 guildForbidden`, `404`, `409 guildNotMember` | `safe` |
| C10 | `POST /api/guild/members/{userId}/transfer` | — | `202` | `400 validation(self)`, `403 guildForbidden`, `404`, `409 guildNotMember`, `429 rateLimited(roleChanges)` | `safe` |
| C11 | `POST /api/guild/donate` | `DonateRequest` | `202`; + `profileUpdated` | `400 validation\|notEnoughMaterials`, `409 guildNotMember\|guildDonationLimit` | `safe` |
| C12 | `POST /api/guild/quests/{questId}/claim` | — | `202` | `404`, `409 guildNotMember\|guildQuestClaimed\|guildQuestIncomplete` | `safe` |
| C13 | `POST /api/guild/boss/raid` | `RaidRequest` | `202` | `400 validation(body\|requestId)\|formationInvalid`, `409 guildNotMember\|guildRaidLimit\|guildBossChanged` | `safe` (nhờ `requestId`) |
| C14 | `POST /api/guild/shop/{offerId}/buy` | — | `202`; + `profileUpdated` | `400 notEnoughContribution`, `403 guildShopLocked`, `404`, `409 guildNotMember\|guildShopLimit` | `unsafe` |
| C15 | `POST /api/guild/claimables/{claimableId}/claim` | — | `202`; + `profileUpdated` nếu có ĐV/HL | `404`, `409 guildClaimGone` | `safe` |

Thứ tự kiểm chi tiết của từng lệnh: 2.3 (C2), 2.5 (C3, C5), 2.6 (C6–C10), 2.7 (C11), 2.8 (C12), 2.9 (C13), 2.11 (C14), 2.10 (C15). Tham số path kiểu UUID (`{guildId:guid}`, `{userId:guid}`, `{claimableId:guid}`) sai dạng → `404` của định tuyến.

**Thay đổi endpoint có sẵn**: `POST /api/session/sync` (`ProfileEndpoints.cs`) sau các thông điệp hiện có gọi `GuildCommands.SessionSyncAsync`: cập nhật `guild_members.last_active_at = now` nếu cũ hơn 10 phút, **dọn dữ liệu cũ cơ hội** (`PruneAsync`, mỗi câu xoá tối đa 200 dòng: của chính người gọi — bộ đếm ngày cũ hơn 14 ngày game, thưởng chờ nhận quá hạn hơn 1 ngày, lượt mua của tuần game trước; nếu là thành viên, tối đa 1 lần / 10 phút / bang trong tiến trình — lượt đánh cũ hơn 14 ngày game của boss đã gục), rồi **đẩy `guildUpdated`** của người gọi (kể cả khi chưa vào bang). Không bao giờ xoá: thưởng chưa nhận còn hạn, thưởng quá hạn ≤ 1 ngày, dòng của hôm nay, lượt của boss đang sống.

**`last_active_at`** được cập nhật: C1 (luôn), mọi lệnh đi qua `LockOwnGuildAsync` (C4–C13), C15 (nếu là thành viên); C2/C3 đặt khi chèn dòng thành viên; `session/sync` khi cũ hơn 10 phút. **C14 (mua) không cập nhật.**

Thứ tự đẩy cho người gọi: `profileUpdated` (nếu hồ sơ đổi) → `guildUpdated`.

### 4.2 Body request

```ts
// src/contracts/guild.ts
export interface CreateGuildRequest { name: string; emblemId: GuildEmblemId; motto: string; }
/** Trường vắng/null = giữ nguyên. Patch rỗng → 400 validation detail "body". */
export interface GuildSettingsPatch { notice?: string | null; open?: boolean | null; motto?: string | null; emblemId?: GuildEmblemId | null; }
export interface DonateRequest { tier: GuildDonationTier; }
/** UUID v4 do client sinh mỗi lần bấm "Ra khơi"; giữ nguyên khi gửi lại. */
export interface RaidRequest { requestId: string; }
export interface DisbandGuildRequest { confirm: boolean; }
```

```csharp
// server/src/TramCongHuong.Api/Guild/GuildDtos.cs — mọi trường nullable để tự kiểm, giống GameDtos.cs:20–26
public sealed record CreateGuildRequest(string? Name, string? EmblemId, string? Motto);
public sealed record GuildSettingsPatch(string? Notice, bool? Open, string? Motto, string? EmblemId);
public sealed record DonateRequest(GuildDonationTier? Tier);
public sealed record RaidRequest(Guid? RequestId);
public sealed record DisbandGuildRequest(bool? Confirm);
```

PATCH (`GuildCommands.SettingsAsync`), thứ tự: body null hoặc mọi trường null → `400 validation` `detail = "body"`; `emblemId` lạ → `400 validation` `detail = "emblemId"`; chuẩn hoá `notice`/`motto` (2.2, lỗi `guildTextInvalid`) — **trước** khi khoá bang; rồi tư cách thành viên (`409 guildNotMember`); rồi quyền: mỗi trường kiểm riêng theo 2.6 (`notice`/`open`: leader+officer; `motto`/`emblemId`: leader), một trường không đủ quyền ⇒ cả lệnh `403 guildForbidden` với `detail` của trường đầu tiên vi phạm theo thứ tự `notice` → `"notice"`, `open` → `"open"`, `motto` → `"settings"`, `emblemId` → `"settings"`. Nhật ký: `noticeEdited` nếu đổi bảng tin (đặt `notice_edited_at`, `notice_edited_by`); `settingsChanged` (`params.open` = giá trị mới, `params.motto: true`, `params.emblem: true`) nếu đổi phần còn lại. Không đổi gì thực sự → không ghi nhật ký, không tăng revision, vẫn `202`, chỉ người gọi nhận view.

### 4.3 Kiểu dữ liệu trả về (TypeScript ↔ C#)

```ts
// src/contracts/guild.ts
import type { BattleEndReason, BattleOutcome } from './battle';

export type GuildRole = 'leader' | 'officer' | 'member';
export type GuildEmblemId = 'neo' | 'la_ban' | 'buom' | 'hai_au' | 'song' | 'sao_bien' | 'ca_voi' | 'hai_dang' | 'banh_lai' | 'bach_tuoc' | 'vo_oc' | 'mai_cheo';
export type GuildDonationTier = 'small' | 'medium' | 'large';
export type GuildQuestCounter = 'stageWins' | 'arenaWins' | 'challengeClears' | 'donations' | 'raids';
export type GuildLogKind =
  | 'created' | 'joined' | 'left' | 'kicked' | 'promoted' | 'demoted' | 'leaderTransferred'
  | 'noticeEdited' | 'settingsChanged' | 'donated' | 'levelUp' | 'bossDefeated' | 'bossSpawned';
export type GuildClaimSource = 'bossKill';
export type GuildTab = 'hall' | 'members' | 'quests' | 'boss' | 'shop' | 'log';
// Hằng thứ tự hiển thị: GUILD_EMBLEM_IDS (12), GUILD_TABS (6), GUILD_DONATION_TIERS (3).

/** Đẩy qua hub `guildUpdated`. Hai phần có revision riêng — client gộp theo 5.3. */
export interface GuildView {
  serverNow: string;            // ISO UTC
  gameDay: string;              // yyyy-MM-dd
  nextDailyResetAt: string;     // ISO UTC
  nextWeeklyResetAt: string;    // ISO UTC
  personal: GuildPersonalView;
  /** null khi không ở bang nào. Khi khác null: hall.id === personal.guildId. */
  hall: GuildHallView | null;
}

export interface GuildPersonalView {
  /** guild_players.revision (0 khi chưa có dòng). Tăng mỗi lần phần cá nhân đổi. */
  revision: number;
  guildId: string | null;
  unlocked: boolean;
  joinCooldownUntil: string | null;
  contribution: number;                 // số dư CH
  role: GuildRole | null;
  joinedAt: string | null;
  today: GuildTodayView;
  quests: GuildQuestProgress[];         // đúng thứ tự content; rỗng khi không ở bang
  shop: GuildShopPurchaseView[];        // mọi món, bought = số đã mua tuần này
  lastRaid: GuildRaidResult | null;     // lượt gần nhất trong NGÀY GAME hiện tại
  claimables: GuildClaimable[];         // chưa nhận, chưa hết hạn, mới nhất trước
}
export interface GuildTodayView {
  stageWins: number; arenaWins: number; challengeClears: number;
  donationTier: GuildDonationTier | null;
  raidsUsed: number; raidsMax: number;
}
export interface GuildQuestProgress { questId: string; progress: number; target: number; claimed: boolean; }
export interface GuildShopPurchaseView { offerId: string; bought: number; }
export interface GuildRaidResult {
  raidId: string; requestId: string; bossId: string; tier: number; raidIndex: number;
  damage: number; outcome: BattleOutcome; reason: BattleEndReason; rounds: number;
  contribution: number; killedBoss: boolean; at: string;
}
export interface GuildClaimable {
  id: string; source: GuildClaimSource; bossId: string; tier: number; guildName: string;
  contribution: number; materials: number; tokens: number; createdAt: string; expiresAt: string;
}

export interface GuildHallView {
  id: string;
  /** guilds.revision. */
  revision: number;
  name: string; emblemId: GuildEmblemId; motto: string;
  notice: string; noticeEditedAt: string | null; noticeEditedBy: string | null;
  open: boolean;
  level: number; xp: number;
  /** XP mốc đầu cấp hiện tại; nextLevelXp null khi cấp tối đa. */
  levelXp: number; nextLevelXp: number | null;
  capacity: number; memberCount: number; createdAt: string;
  /** Sắp: leader → officer → member, rồi contributionInGuild giảm dần, rồi joinedAt tăng dần. */
  members: GuildMemberView[];
  /** 30 dòng mới nhất (id giảm dần). */
  log: GuildLogEntry[];
  logHasMore: boolean;
  boss: GuildBossView;
  /** Theo gameDay của người nhận: donations = số thành viên HIỆN TẠI đã góp; raids/damage = mọi lượt của bang trong ngày (kể cả người đã rời). */
  today: { donations: number; raids: number; damage: number };
}
export interface GuildMemberView {
  userId: string; username: string; role: GuildRole;
  /** lastActiveAt làm tròn XUỐNG giờ (UTC) trên dây; DB giữ giá trị chính xác. */
  joinedAt: string; lastActiveAt: string; contributionInGuild: number;
  donatedToday: boolean; raidsToday: number;
}
export interface GuildLogEntry {
  id: number; kind: GuildLogKind; at: string;
  actorName: string | null; targetName: string | null;
  /** donated: { tier } · levelUp: { level } · bossDefeated/bossSpawned: { bossId, tier } · settingsChanged: { open?, motto?, emblem? } */
  params: Record<string, string | number | boolean>;
}
export interface GuildBossView {
  id: string; bossId: string; tier: number; cycle: number;
  hpMax: number; hpLeft: number; spawnedAt: string;
  /** Top 10 sát thương hôm nay trong bang (mọi boss), damage giảm dần rồi username tăng dần (so sánh ordinal). */
  ranking: GuildDamageRow[];
  /** Hạng trong toàn bộ bảng (không chỉ top 10); null khi chưa đánh hôm nay. */
  myRank: number | null; myDamageToday: number;
  /** Boss đã gục có cycle lớn nhất. */
  lastDefeated: { bossId: string; tier: number; killerName: string | null; defeatedAt: string } | null;
}
export interface GuildDamageRow { rank: number; userId: string; username: string; damage: number; raids: number; }

export interface GuildDirectoryEntry {
  id: string; name: string; emblemId: GuildEmblemId; motto: string;
  level: number; memberCount: number; capacity: number; open: boolean; leaderName: string;
}
export interface GuildDirectoryPage { items: GuildDirectoryEntry[]; page: number; pageSize: number; hasMore: boolean; }
/** officerNames theo joinedAt tăng dần; bossTier = bậc của boss đang sống. */
export interface GuildPublicView extends GuildDirectoryEntry { createdAt: string; bossTier: number; officerNames: string[]; }
export interface GuildLogPage { entries: GuildLogEntry[]; hasMore: boolean; }
```

```csharp
// server/src/TramCongHuong.Api/Guild/GuildDtos.cs (mọi mốc thời gian là string GameCalendar.FormatUtc — 0.A; enum ở TramCongHuong.Game/GuildModels.cs: GuildRole, GuildLogKind, GuildClaimSource; GuildDonationTier ở Content)
public sealed record GuildView(string ServerNow, string GameDay, string NextDailyResetAt, string NextWeeklyResetAt,
    GuildPersonalView Personal, GuildHallView? Hall);
public sealed record GuildPersonalView(long Revision, Guid? GuildId, bool Unlocked, string? JoinCooldownUntil, int Contribution,
    GuildRole? Role, string? JoinedAt, GuildTodayView Today, IReadOnlyList<GuildQuestProgress> Quests,
    IReadOnlyList<GuildShopPurchaseView> Shop, GuildRaidResult? LastRaid, IReadOnlyList<GuildClaimableView> Claimables);
public sealed record GuildTodayView(int StageWins, int ArenaWins, int ChallengeClears, GuildDonationTier? DonationTier, int RaidsUsed, int RaidsMax);
public sealed record GuildQuestProgress(string QuestId, int Progress, int Target, bool Claimed);
public sealed record GuildShopPurchaseView(string OfferId, int Bought);
public sealed record GuildRaidResult(Guid RaidId, Guid RequestId, string BossId, int Tier, int RaidIndex, int Damage,
    BattleOutcome Outcome, BattleEndReason Reason, int Rounds, int Contribution, bool KilledBoss, string At);
public sealed record GuildClaimableView(Guid Id, GuildClaimSource Source, string BossId, int Tier, string GuildName,
    int Contribution, int Materials, int Tokens, string CreatedAt, string ExpiresAt);
public sealed record GuildHallView(Guid Id, long Revision, string Name, string EmblemId, string Motto, string Notice,
    string? NoticeEditedAt, string? NoticeEditedBy, bool Open, int Level, long Xp, long LevelXp, long? NextLevelXp,
    int Capacity, int MemberCount, string CreatedAt, IReadOnlyList<GuildMemberView> Members,
    IReadOnlyList<GuildLogEntryView> Log, bool LogHasMore, GuildBossView Boss, GuildHallToday Today);
public sealed record GuildHallToday(int Donations, int Raids, long Damage);
public sealed record GuildMemberView(Guid UserId, string Username, GuildRole Role, string JoinedAt, string LastActiveAt,
    long ContributionInGuild, bool DonatedToday, int RaidsToday);
public sealed record GuildLogEntryView(long Id, GuildLogKind Kind, string At, string? ActorName, string? TargetName,
    IReadOnlyDictionary<string, object> Params);
public sealed record GuildBossView(Guid Id, string BossId, int Tier, int Cycle, long HpMax, long HpLeft, string SpawnedAt,
    IReadOnlyList<GuildDamageRow> Ranking, int? MyRank, long MyDamageToday, GuildDefeatedBoss? LastDefeated);
public sealed record GuildDefeatedBoss(string BossId, int Tier, string? KillerName, string DefeatedAt);
public sealed record GuildDamageRow(int Rank, Guid UserId, string Username, long Damage, int Raids);
public sealed record GuildDirectoryEntry(Guid Id, string Name, string EmblemId, string Motto, int Level, int MemberCount,
    int Capacity, bool Open, string LeaderName);
public sealed record GuildDirectoryPage(IReadOnlyList<GuildDirectoryEntry> Items, int Page, int PageSize, bool HasMore);
public sealed record GuildPublicView(Guid Id, string Name, string EmblemId, string Motto, int Level, int MemberCount,
    int Capacity, bool Open, string LeaderName, string CreatedAt, int BossTier, IReadOnlyList<string> OfficerNames);
public sealed record GuildLogPage(IReadOnlyList<GuildLogEntryView> Entries, bool HasMore);
```

Ví dụ JSON `guildUpdated` (rút gọn mảng; mọi mốc thời gian dạng `GameCalendar.UtcFormat` = `yyyy-MM-ddTHH:mm:ss.fffZ`):

```json
{
  "serverNow": "2026-12-01T10:15:00.000Z", "gameDay": "2026-12-01",
  "nextDailyResetAt": "2026-12-01T22:00:00.000Z", "nextWeeklyResetAt": "2026-12-06T22:00:00.000Z",
  "personal": {
    "revision": 7, "guildId": "0193a8c2-…", "unlocked": true, "joinCooldownUntil": null, "contribution": 85,
    "role": "officer", "joinedAt": "2026-11-28T09:00:00.000Z",
    "today": { "stageWins": 1, "arenaWins": 0, "challengeClears": 0, "donationTier": "small", "raidsUsed": 1, "raidsMax": 3 },
    "quests": [{ "questId": "q_campaign", "progress": 1, "target": 3, "claimed": false }, { "questId": "q_donate", "progress": 1, "target": 1, "claimed": true }],
    "shop": [{ "offerId": "shop_dv_s", "bought": 2 }, { "offerId": "shop_dv_m", "bought": 0 }],
    "lastRaid": { "raidId": "…", "requestId": "…", "bossId": "gb_ham_sat", "tier": 1, "raidIndex": 1, "damage": 7420,
                  "outcome": "defeat", "reason": "alliesDefeated", "rounds": 9, "contribution": 12, "killedBoss": false, "at": "2026-12-01T10:14:58.412Z" },
    "claimables": []
  },
  "hall": {
    "id": "0193a8c2-…", "revision": 41, "name": "Hải Âu", "emblemId": "hai_au", "motto": "Cùng ra khơi",
    "notice": "Tối nay 20h đánh boss!", "noticeEditedAt": "2026-12-01T08:00:00.000Z", "noticeEditedBy": "thuyen_truong",
    "open": true, "level": 2, "xp": 1450, "levelXp": 1000, "nextLevelXp": 3000, "capacity": 18, "memberCount": 6,
    "createdAt": "2026-11-20T12:00:00.000Z",
    "members": [{ "userId": "…", "username": "thuyen_truong", "role": "leader", "joinedAt": "…", "lastActiveAt": "2026-12-01T10:00:00.000Z", "contributionInGuild": 640, "donatedToday": true, "raidsToday": 2 }],
    "log": [{ "id": 118, "kind": "donated", "at": "…", "actorName": "bao_cat", "targetName": null, "params": { "tier": "small" } }],
    "logHasMore": true,
    "boss": { "id": "…", "bossId": "gb_ham_sat", "tier": 1, "cycle": 1, "hpMax": 240000, "hpLeft": 219230, "spawnedAt": "…",
              "ranking": [{ "rank": 1, "userId": "…", "username": "bao_cat", "damage": 9100, "raids": 2 }],
              "myRank": 2, "myDamageToday": 7420, "lastDefeated": null },
    "today": { "donations": 4, "raids": 7, "damage": 20770 }
  }
}
```

### 4.4 Revision và quy tắc tăng
- `hall.revision` = `guilds.revision`, tăng 1 trong **mọi** lệnh đổi trạng thái chung: lập, vào, rời, kick, phong/thôi chức, trao quyền, PATCH có thay đổi, quyên góp, nhận nhiệm vụ (XP), đánh boss.
- `personal.revision` = `guild_players.revision` (dòng tạo lười với revision 1; chưa có dòng → view trả 0), tăng 1 cho **mỗi người có phần cá nhân đổi**: người gọi của C2, C3, C4, C5, C10 (trao quyền), C11, C12, C13, C14, C15; mục tiêu của kick/phong/thôi chức/trao quyền; người nhận thưởng chờ nhận khi boss gục (trừ người gọi, đã tăng). Người gọi của PATCH, phong, thôi chức, mời rời **không** tăng (phần cá nhân của họ không đổi). Bộ đếm trận (2.8) **không** tăng revision (client nhận view bằng revision và lấy bản đến sau — 5.3). `guildSync`, `session/sync`, lệnh no-op không tăng.

### 4.5 Ai nhận đẩy hub
`CommandContext` (`CommandRunner.cs`) có `public void PushTo(Guid userId, string eventName, object payload)` (gom theo user, giữ thứ tự gọi; `OthersOutbox`); `CommandRunner` sau commit gọi `outbox.Enqueue(uid, batch)` cho **người gọi trước**, rồi từng user khác. `Push` = `PushTo(UserId, …)`. Không đẩy gì nếu lệnh bị từ chối. Trong lệnh bang, `GuildCtx.PushViewsAsync(others)` dựng view cho người gọi + `others` (bỏ trùng) rồi `PushTo` từng người.

| Sự kiện | Người gọi | Người khác |
|---|---|---|
| `guildSync`, `session/sync`, nhận thưởng chờ nhận, mua cửa hàng, PATCH không đổi gì, promote/demote không đổi gì, gửi lại `requestId` đã có | view của mình | — |
| Lập bang | view của mình | — |
| Vào, rời, quyên góp, nhận nhiệm vụ, PATCH có đổi, đánh boss (không gục) | view của mình | **mọi thành viên còn lại** của bang: view của từng người |
| Kick | view của mình | **nạn nhân**: view (hall = null); thành viên còn lại: view |
| Phong / thôi chức / trao quyền | view của mình | mục tiêu + thành viên còn lại: view |
| Boss gục | view của mình | mọi thành viên: view (có thưởng chờ nhận mới) |
| Giải tán | view (hall = null) | — (chỉ còn một người) |

Dựng view cho nhiều người (`GuildViewBuilder.BuildForAsync(db, userIds, clock)`, gọi **sau** khi lệnh đã xả xuống DB; giờ của từng người nhận = `clock.NowFor(R)`, phụ lục 0.B): phần `hall` dựng **một lần cho mỗi (bang, ngày game)**; phần `personal` của tất cả lấy bằng truy vấn gộp theo danh sách id — `guild_members`, `guild_players`, `guild_member_days` (ngày của từng người), `guild_shop_purchases` (tuần của từng người), `guild_claimables` (chưa nhận), `guild_raids` (ngày của từng người) + boss của các lượt đó; hồ sơ chỉ đọc cho người ngoài bang (tính `unlocked`). Chỉ gửi cho **thành viên của bang đó** (và nạn nhân bị kick); `Clients.User` không có kết nối thì bỏ qua. An toàn: view không bao giờ chứa dữ liệu cá nhân của người khác ngoài các cột của `GuildMemberView` (với `lastActiveAt` làm tròn xuống giờ).

Hub: `HubEvents.GuildUpdated = "guildUpdated"` (`GameHub.cs`), `HUB_EVENTS.guildUpdated` + `HubServerToClient.guildUpdated(view: GuildView)` (`src/contracts/api.ts`), có trong `EVENT_NAMES` và `handlers` của `src/api/hub.ts`.

### 4.6 Mã lỗi mới

Thêm vào `GameErrorCode` (`GameException.cs:4–8`, tầng miền) và `ApiErrorCode` (`ApiErrors.cs:8–40`) cùng tên, ánh xạ 1-1 trong `GameErrors.ToApi` (`GameSession.cs:191–207`); `StatusOf` (`ApiErrors.cs:68–81`); `ApiErrorCode` trong `src/contracts/api.ts:62–92`; khoá `error.<code>` trong `locales/vi/common.json`.

| Mã (JSON) | HTTP | Kích hoạt | `detail` | Khoá i18n |
|---|---|---|---|---|
| `guildNameInvalid` | 400 | tên sai luật 2.2 | `length\|chars\|reserved\|blocked` | `error.guildNameInvalid` (+ `guild.create.error.<detail>`) |
| `guildTextInvalid` | 400 | khẩu hiệu/bảng tin sai | `motto:length\|motto:blocked\|notice:length\|notice:lines\|notice:blocked` | `error.guildTextInvalid` |
| `notEnoughContribution` | 400 | thiếu CH khi mua | — | `error.notEnoughContribution` |
| `guildForbidden` | 403 | vai trò không đủ quyền | `notice\|open\|settings\|kick\|promote\|demote\|transfer\|disband` (`GuildRules.ActionName`, 2.6) | `error.guildForbidden` |
| `guildShopLocked` | 403 | cấp bang thấp hơn yêu cầu | `offerId` | `error.guildShopLocked` |
| `guildNameTaken` | 409 | trùng `nameKey` | — | `error.guildNameTaken` |
| `guildAlreadyMember` | 409 | đang ở một bang | — | `error.guildAlreadyMember` |
| `guildNotMember` | 409 | lệnh của thành viên khi không ở bang | — | `error.guildNotMember` |
| `guildFull` | 409 | hết chỗ | — | `error.guildFull` |
| `guildClosed` | 409 | bang đóng cửa | — | `error.guildClosed` |
| `guildJoinCooldown` | 409 | còn hạn chờ | mốc ISO UTC hết hạn | `error.guildJoinCooldown` |
| `guildLeaderMustTransfer` | 409 | Thuyền trưởng rời/giải tán sai trường hợp | `transfer\|disband\|members` | `error.guildLeaderMustTransfer` |
| `guildOfficerLimit` | 409 | đã đủ 3 Phó bang | — | `error.guildOfficerLimit` |
| `guildDonationLimit` | 409 | đã góp hôm nay | — | `error.guildDonationLimit` |
| `guildQuestIncomplete` | 409 | chưa đủ tiến độ | `questId` | `error.guildQuestIncomplete` |
| `guildQuestClaimed` | 409 | đã nhận hôm nay | `questId` | `error.guildQuestClaimed` |
| `guildRaidLimit` | 409 | hết lượt hôm nay | — | `error.guildRaidLimit` |
| `guildBossChanged` | 409 | boss trong ảnh chụp đã gục | — | `error.guildBossChanged` |
| `guildShopLimit` | 409 | hết hạn mức tuần | `offerId` | `error.guildShopLimit` |
| `guildClaimGone` | 409 | đã nhận/hết hạn | — | `error.guildClaimGone` |

Dùng lại mã có sẵn: `validation` (`detail`: `body`, `name`, `emblemId`, `motto`, `notice`, `tier`, `requestId`, `self`, `q`, `page`, `beforeId`), `confirmRequired`, `notEnoughMaterials`, `formationInvalid` (+`formationCodes`), `locked` (`detail="guild"`), `notFound`, `rateLimited` (không `detail`, hoặc `detail="roleChanges"` cho giới hạn đổi vai trò theo bang), `saveFailed`, `internal`.

### 4.7 Giới hạn tần suất
`GuildThrottle` (singleton, các `PartitionedRateLimiter<Guid>` cửa sổ cố định, `QueueLimit = 0`), gọi **đầu handler** trước khi mở transaction — đếm mọi lần gọi, kể cả lần bị từ chối; vượt → `429 rateLimited`. Mỗi endpoint dùng **đúng một** xô theo user (C2 chỉ xô lập bang, C6 chỉ xô ghi). Cấu hình trong `appsettings.json` mục `RateLimit`:

| Khoá | Mặc định | Phân vùng | Áp cho |
|---|---|---|---|
| `GuildCreatePerHourPerUser` | 5 / giờ | user | C2 |
| `GuildSearchPerMinutePerUser` | 30 / phút | user | Q1, Q2 (chung một xô) |
| `GuildWritePerMinutePerUser` | 20 / phút | user | C6 |
| `GuildActionPerMinutePerUser` | 30 / phút | user | mọi lệnh còn lại, chung một xô: C3–C5, C7–C15 |
| `GuildReadPerMinutePerUser` | 60 / phút | user | C1 (`guild/sync`), Q3 (`guild/log`) |
| `GuildRoleChangesPer10MinutesPerGuild` | 10 / 10 phút | **bang** | đổi vai trò **thật** ở C7, C8, C10 (no-op không tính); kiểm **sau** khi khoá bang và biết lệnh có đổi; vượt → `429 rateLimited` `detail = "roleChanges"`, giao dịch rollback |

`session/sync` không đi qua `GuildThrottle`. `ApiFixture` của test đặt cả sáu khoá = `1000000`; test 429 dựng factory riêng với giới hạn thấp. Client e2e (`ApiSession`) tự giãn nhịp ≤ 25 lệnh bang/phút để không chạm xô 30/phút.

### 4.8 Truy vấn thư mục (Q1)
`q`: `GuildText.SearchKey` — xoá ký tự điều khiển, NFC, gập như `nameKey` (2.2 bước 6), rồi chỉ giữ `a–z0–9` thành `qKey` (không còn ký tự đại diện của `LIKE`; vd. `"100%_"` → `"100"`, `"%"` → `""`). `qKey` rỗng → mọi bang. Điều kiện **chứa**: `name_key LIKE '%' || @qKey || '%'` (+ `open = true` nếu `onlyOpen`). Sắp: `open` desc, `xp` desc, `member_count` desc, `created_at` asc, `id`. `pageSize = 20`, lấy 21 dòng để tính `hasMore`. `leaderName` qua subquery `guild_members (role='leader')` + `users`. Không trả danh sách thành viên.

**Hiệu năng**: ký tự đại diện đầu chuỗi nên không dùng được B-tree index → quét bảng `guilds`; chấp nhận ở quy mô hiện tại. Khi số bang lớn: đổi sang khớp tiền tố (`name_key LIKE 'key%'` + index `text_pattern_ops`) hoặc giữ ngữ nghĩa "chứa" bằng chỉ mục trigram (`pg_trgm`, `gin (name_key gin_trgm_ops)`). `ix_guilds_directory` phục vụ thứ tự sắp khi không có `q`.

### 4.9 Endpoint tệp
`server/src/TramCongHuong.Api/Guild/`:

| Tệp | Vai trò |
|---|---|
| `GuildEndpoints.cs` | `MapGuildEndpoints` (gọi trong `Program.cs`); kiểm `GuildThrottle` đầu handler; lệnh chạy qua `runner.RunGameAsync(http, …)` để `GameException` của tầng miền đổi thành `ApiException` |
| `GuildCommands.cs` | C1–C15 + `SessionSyncAsync`, `PruneAsync`, `EligibleKillRecipientsAsync` |
| `GuildQueries.cs` | Q1–Q3: nhận `GameDbContext` trực tiếp, không khoá, `AsNoTracking` |
| `GuildCtx.cs` | ngữ cảnh lệnh: khoá theo thứ tự, ghi + gộp + cắt nhật ký, xả + ánh xạ lỗi, tăng revision, đẩy view |
| `GuildLocks.cs` | câu khoá dòng (3.4) |
| `GuildViewBuilder.cs` | dựng `GuildView` cho một/nhiều người nhận |
| `GuildProgress.cs` | upsert bộ đếm trận (2.8) |
| `GuildThrottle.cs`, `GuildTextFilter.cs`, `GuildDtos.cs` | giới hạn tần suất (4.7), blocklist cấu hình (2.2), kiểu trên dây (4.2–4.3) |

DI trong `Program.cs`: `AddSingleton<GuildThrottle>()`, `AddSingleton<IGuildTextFilter, ConfiguredGuildTextFilter>()`.

---

## 5. Client

### 5.1 Hợp đồng và transport
| Tệp | Thay đổi |
|---|---|
| `src/contracts/guild.ts` (mới) | toàn bộ kiểu ở 4.2–4.3 |
| `src/contracts/content.ts` | `GuildConfig`, `GuildLevelDef`, `GuildDonationDef`, `GuildQuestDef`, `GuildRaidRewardDef`, `GuildBossDef`, `GuildShopOfferDef` (khớp 3.6, camelCase); `BalanceConfig.dailyResetUtcOffsetMinutes` (bước 0) |
| `src/contracts/api.ts` | `ContentCatalog.guild: GuildConfig`; `ApiErrorCode` + 20 mã (4.6); `HUB_EVENTS.guildUpdated`; `HubServerToClient.guildUpdated`; bảng endpoint trong chú thích `BẢNG ENDPOINT`; `ProfileView.serverNow` (bước 0) |
| `src/api/transport.ts` | thêm vào `GameTransport`: `searchGuilds(q: string, page: number, onlyOpen: boolean): Promise<GuildDirectoryPage>`; `getGuild(id: string): Promise<GuildPublicView>`; `getGuildLog(beforeId: number): Promise<GuildLogPage>`; `guildSync()`; `createGuild(req)`; `joinGuild(id)`; `leaveGuild()`; `disbandGuild()` (luôn gửi `{confirm:true}`); `updateGuildSettings(patch)`; `promoteMember(userId)`; `demoteMember(userId)`; `kickMember(userId)`; `transferLeadership(userId)`; `donate(tier)`; `claimGuildQuest(questId)`; `raidGuildBoss(requestId)`; `buyGuildOffer(offerId)`; `claimGuildReward(claimableId)` — tất cả `Promise<void>` trừ ba truy vấn |
| `src/api/commands.ts` | mỗi hàm một endpoint (4.1), `encodeURIComponent` cho tham số path; query string dựng bằng `URLSearchParams` |
| `src/api/hub.ts` | `guildUpdated` trong `EVENT_NAMES` và `handlers` |
| `src/state/guildText.ts` | luật chữ 2.2 bản TS, dùng chung cho kiểm tại chỗ và mock |

### 5.2 Lệnh và độ an toàn khi gửi lại
`CommandName` (`src/state/types.ts`) có: `guildSync`, `createGuild`, `joinGuild`, `leaveGuild`, `disbandGuild`, `updateGuildSettings`, `promoteMember`, `demoteMember`, `kickMember`, `transferLeadership`, `donateGuild`, `claimGuildQuest`, `raidGuildBoss`, `buyGuildOffer`, `claimGuildReward`. `GameCommands` có hàm cùng tên (trả `CommandResult`; `donateGuild` gọi `transport.donate`). `COMMAND_RESEND_SAFETY` (`gameCommands.ts`):

| Lệnh | Lớp | Vì sao |
|---|---|---|
| `guildSync`, `createGuild`, `joinGuild`, `leaveGuild`, `disbandGuild`, `promoteMember`, `demoteMember`, `kickMember`, `transferLeadership`, `donateGuild`, `claimGuildQuest`, `claimGuildReward`, `raidGuildBoss` | `safe` | Bản lặp bị server từ chối bằng mã nghiệp vụ hoặc là no-op; `raidGuildBoss` được `requestId` bảo vệ — `useBossController` sinh `requestId` khi bấm nút chính mà chưa có lượt đang chờ, **giữ nguyên** khi gửi lại (toast "Thử lại" gửi lại đúng closure; bấm lại sau lỗi mạng cũng dùng lại id), bỏ đi khi `personal.lastRaid.requestId` khớp hoặc server từ chối bằng lỗi nghiệp vụ |
| `updateGuildSettings`, `buyGuildOffer` | `unsafe` | Ghi đè bảng tin mới hơn của người khác / mua thêm một lượt |

**Gửi lại nhận mã "đã xong"** (`gameCommands.ts` + `guildStore.resendCandidate`/`resendAlreadyDone`): chỉ áp cho hai cặp — `createGuild` + `guildAlreadyMember` (đích: `view.hall !== null` và `personal.role === 'leader'`) và `donateGuild` + `guildDonationLimit` (đích: `personal.today.donationTier !== null`). Khi một lần **gửi lại** nhận mã đó mà view chưa phản ánh đích, controller chờ một bước "settle" (`settleGuildView`: đợi `guildUpdated` kế tiếp, đồng thời gọi `transport.guildSync()`, tối đa 2 s) rồi quyết định: view đã đúng đích ⇒ trả `{ ok: true }`, không hiện lỗi; ngược lại trả lỗi như thường. Các mã khác (`guildNotMember` sau rời/giải tán, `guildQuestClaimed`, `guildClaimGone`, `guildAlreadyMember` sau `joinGuild`) hiện như lỗi nghiệp vụ (`guild-action-error`).

### 5.3 `guildStore`
Tệp `src/state/guildStore.ts`; nối trong `src/state/game.ts` (`transport.on('guildUpdated', v => { clock.adopt(v.serverNow); guild.adopt(v); })`; `transport.on('battleEnded', () => guild.markStale())`; khi đăng xuất `guild.reset()`); `Game.guild: GuildStore` (`types.ts`). `createGameCommands` nhận thêm `guildView()` và `settleGuildView()` (5.2).

```ts
export interface GuildState {
  /** null cho tới guildUpdated đầu tiên (đến cùng session/sync). */
  view: GuildView | null;
  /** true sau battleEnded: controller gọi guildSync khi vào sảnh/cảnh Bang Hội. */
  stale: boolean;
  directory: { q: string; onlyOpen: boolean; status: 'idle' | 'loading' | 'ready' | 'error';
               items: GuildDirectoryEntry[]; page: number; hasMore: boolean; error: ClientErrorCode | null };
  detail: { id: string | null; status: 'idle' | 'loading' | 'ready' | 'error'; data: GuildPublicView | null; error: ClientErrorCode | null };
  olderLog: { status: 'idle' | 'loading' | 'ready' | 'error'; entries: GuildLogEntry[]; hasMore: boolean };
}
export interface GuildStore extends Store<GuildState> {
  adopt(view: GuildView): void;
  markStale(): void;
  search(q: string, onlyOpen: boolean): Promise<void>;   // trang 1, thay danh sách
  loadMore(): Promise<void>;                             // trang kế, nối thêm
  openDetail(id: string | null): Promise<void>;
  loadOlderLog(): Promise<void>;                         // beforeId = id nhỏ nhất đang có
  reset(): void;
}
```

**Luật gộp `adopt(incoming)`** (thuần, `mergeGuildView(cur, incoming)` có test):
1. `cur == null` → lấy `incoming`.
2. `personal` = `incoming.personal.revision >= cur.personal.revision ? incoming.personal : cur.personal`.
3. `hall` = trong `{cur.hall, incoming.hall}` các bản có `id === personal.guildId`, lấy `revision` lớn nhất (bằng nhau → bản đến sau); không có bản nào → `null`.
4. `serverNow`/`gameDay`/`next*ResetAt` lấy từ bản có `serverNow` muộn hơn.
5. `olderLog` bị xoá khi `hall.id` đổi. `stale = false` sau mỗi `adopt`.

Hàm thuần dùng chung trong `guildStore.ts`: `mergeGuildView`, `claimableQuestCount`, `raidsLeft`, `guildBadgeCount`, `resendCandidate`, `resendAlreadyDone`, `oldestLogId`, `logHasMore`. Truy vấn mang "thế hệ" để bỏ kết quả về trễ (gõ tìm liên tiếp, đổi bang đang xem).

Hook (`src/state/hooks.tsx`): `useGuild(): GuildState`, `useGuildView(): GuildView | null`, `useGuildBadge(): number` (5.6), `useGuildUnlocked(): boolean` (có view → `personal.unlocked`; chưa có → `profile.stages[catalog.guild.unlockStageId].clears > 0`), `useGuildSyncWhenStale()`, `useServerNow(tickMs)` (bước 0).

Độ lệch đồng hồ: handler `guildUpdated` trong `game.ts` gọi `clock.adopt(view.serverNow)` (store `serverClock` của nền tảng, Trạm Tiếp Tế 0.2) **trước** `guild.adopt(view)`.

### 5.4 Khi nào làm mới
| Lúc | Hành động |
|---|---|
| Kết nối/kết nối lại hub | transport gọi `session/sync` → server đẩy `guildUpdated` |
| Vào cảnh/màn Bang Hội hoặc sảnh (toà nhà / ô lối tắt) khi view đã có và `stale` | `useGuildSyncWhenStale()` (trong `useGuildController` và `useGuildHubModel`) → `syncGuildIfStale(game)`: **một chuyến bay mỗi `Game`** (nhiều component cùng mount chỉ gửi một lần); lệnh lỗi (kể cả 429) ⇒ chờ ≥ 30 s mới thử lại |
| Trạng thái lỗi tải (`view == null` khi mất kết nối hoặc `guildSync` thất bại), bấm "Thử lại" | `commands.guildSync()` |
| Vào thư mục lần đầu (`directory.status === 'idle'`) | `guild.search('', false)` |
| Tab Nhật ký bấm "Xem cũ hơn" | `guild.loadOlderLog()` |

### 5.5 Mock transport
Tệp `src/api/mock/guild.ts` (thế giới bang giả tự đủ, trạng thái JSON thuần `MockGuildWorld` trong `Persisted.guild`), nối trong `src/api/mock/index.ts`; ghi vào cùng `sessionStorage['tch.mock']`; giờ lấy từ đồng hồ mock của bước 0. Hàm của `guild.ts` chỉ đổi trạng thái / ném `ApiFailure`; `index.ts` lo đẩy hub (`profileUpdated` rồi `guildUpdated`).

| Hạng mục | Hành vi |
|---|---|
| Thư mục sẵn | 4 bang NPC: `Hải Âu Bạc` (mở, cấp 3, 12/21, `hai_au`), `Sóng Ngầm` (đóng, cấp 5, 20/27, `song`), `Đèn Biển Xa` (mở, cấp 1, 3/15, `hai_dang`), `Neo Vàng Đầy` (mở nhưng **đủ người** 18/18, `neo`); mỗi bang có nhật ký dài, boss đang đánh dở, vài lượt sát thương hôm nay; tìm theo `guildSearchKey` (2.2) |
| Thành viên NPC | khi người chơi lập bang: thêm `thuyen_pho_lan` (officer), `bao_cat`, `neo_vang`, `muoi_bien` (member) với cống hiến/hoạt động giả (nên boss đầu tiên tính theo 5 thành viên) |
| Luật | tên (độ dài, ký tự, dành riêng, trùng khoá), phí 500 ĐV, hạn chờ, sức chứa, quyền, 1 lần góp/ngày, nhiệm vụ (thắng trận thật trong mock tự tính), 3 lượt boss/ngày, hạn mức tuần, gộp nhật ký 5 phút, giới hạn tần suất (cùng các xô của 4.7, cả `roleChanges` 10 / 10 phút / bang) — cùng mã lỗi như server |
| Đánh boss (đồ chơi, KHÔNG phải luật thật) | `damage = round(teamPower(campaign) × 5,3 × hệ số bậc [1; 0,25; 0,4] × (0,9 + 0,2 × rand(hash("guildraid:" + requestId))))`, kẹp `min(máu chung còn lại, battleHpCap)`; `outcome = 'defeat'`, `reason = 'alliesDefeated'`, `rounds = 9`. Đội không hợp lệ ⇒ đánh bằng sức mạnh đội mặc định (`de_chan`, `va_mach`, `tia_noi`), không trả `formationInvalid`. Boss trong bang đổi giữa lúc gửi và lúc áp ⇒ `guildBossChanged` |
| Cờ URL | `guild=none\|member\|officer\|leader` (trạng thái khởi đầu; mặc định `none`; đổi cờ so với lần trước thì dựng lại thế giới bang, hồ sơ giữ nguyên; `member\|officer\|leader` = ngồi một ghế trong `Hải Âu Bạc`) |
| Bảng điều khiển dev | `__tchMock.advanceTime(ms)` (qua 05:00 ⇒ bộ đếm ngày về 0, qua thứ Hai 05:00 ⇒ hạn mức tuần về 0; đều đẩy `guildUpdated`); `__tchMock.guild.npc(action)` với `action ∈ 'donate' \| 'raid' \| 'join' \| 'kickMe' \| 'promoteMe' \| 'demoteMe' \| 'killBoss' \| 'editNotice' \| 'leaderMe' \| 'levelUp'` — mỗi lệnh đẩy `guildUpdated` như server đẩy khi người khác hành động; `__tchMock.guild.giveMaterials(n)`, `.countWin('stage'\|'arena'\|'challenge', n)`, `.giveClaimable()`, `.fillDirectory(n)` |
| README | `src/api/mock/README.md` mô tả cờ `guild=` và `__tchMock.guild.*` |

### 5.6 Route, cảnh, sảnh
**Route theo tab bằng sub-route** (không dùng state cục bộ) — lý do: URL là thứ duy nhất còn lại khi đổi giữa cảnh ↔ màn đáp ứng (`DAC-TA-GIAO-DIEN.md` 3.11, 3.13), cho phép huy hiệu sảnh dẫn thẳng `#/guild/boss`, nút Back hoạt động, e2e vào thẳng tab.

| Hash | Route | Hành vi |
|---|---|---|
| `#/guild` | `{ name: 'guild' }` | thành viên → tab `hall`; chưa vào bang → thư mục; chưa mở → khoá |
| `#/guild/<tab>` | `{ name: 'guild'; tab: GuildTab }` | chưa vào bang ⇒ `navigate({name:'guild'}, {replace:true})` |
| `#/guild/<khác>` hoặc sâu hơn | `notFound` | |

`src/app/route.ts` có biến thể `{ name: 'guild'; tab?: GuildTab }`; `router.ts` `parseHash` `case 'guild'` (tab hợp lệ theo `GUILD_TABS`), `formatRoute` → `#/guild` / `#/guild/<tab>`; `App.tsx`: `SCENES.guild = () => <GuildScene />` (cùng khoá `guild` cho mọi tab nên đổi tab không dựng lại cảnh), `TITLE_KEY.guild = 'nav.guild'`, `renderScreen` `case 'guild': return <GuildScreen />`.

**Sảnh** — dữ liệu chung ở `guild/useGuildHub.ts` (`useGuildHubModel(view, content)` → `{ unlocked, lockText, status, badge }`; gọi `useGuildSyncWhenStale()`; server chưa có `catalog.guild` thì coi như khoá với chữ `hub.stage.closed`).
- Cảnh (`hub/HubWorld.tsx`): toà nhà `guild` `to={{ name: 'guild' }}`, `testId="hub-shortcut-guild"`, `destination="guild"`, `locked={!unlocked}`; biển dưới toà nhà: đã mở → `hub.status.guild` / `hub.status.guildNone`, chưa mở → lý do (`hub-shortcut-guild-reason`, chữ từ `lockReasonText(requirementLockReason(unlockStageId, view), content)`); `badge = { text: String(n), testId: 'hub-guild-badge' }` khi `n > 0`; `GuildArt` treo huy hiệu bang (`GuildEmblemGlyph`) trên mái khi đã vào bang.
- Màn đáp ứng (`hub/HubScreen.tsx`): ô riêng `GuildShortcutTile` (ô thứ 6, không nằm trong mảng `SHORTCUTS`): liên kết `#/guild`, `data-testid="hub-shortcut-guild"`, `data-locked="true"` khi khoá + nhãn `hub.shortcut.guildLocked`; huy hiệu `hub-guild-badge` (`hub.shortcut.guildBadge`); dòng trạng thái hoặc lý do (`hub-shortcut-guild-reason`).
- Biểu tượng SVG nguyên bản `'guild'` (hai lá cờ hiệu bắt chéo) trong `IconName` (`src/ui/art/Icon.tsx`).

`useGuildBadge()` = `guildBadgeCount(view)`:
```
if (!view || !view.personal.unlocked) return 0
n = claimables.length
if (hall) n += quests.filter(q => q.progress >= q.target && !q.claimed).length + (today.raidsUsed < today.raidsMax ? 1 : 0)
return n
```
Trước khi `view` về, `useGuildUnlocked()` tính tạm bằng `profile.stages[catalog.guild.unlockStageId]?.clears > 0`.

### 5.7 Controller dùng chung (một controller cho cả cảnh và màn đáp ứng)
Thư mục `src/ui/screens/meta/guild/`. **Một** `GuildScene` (cảnh) và **một** `GuildScreen` (màn đáp ứng) cho cả thư mục lẫn sảnh; mỗi tab nằm trong thư mục riêng với panel cảnh + panel màn đáp ứng + controller riêng (panel không nhận props).

| Phần | Controller | Cách vẽ |
|---|---|---|
| Khung (chế độ, dải tab, chấm đỏ, điều hướng tab, đồng bộ khi cũ, thông báo trực tiếp 6.6) | `useGuildController()` → `mode: 'locked' \| 'loading' \| 'error' \| 'directory' \| 'hall'`, `tab`, `tabs`, `lock`, `walletText`, `retry()` | `GuildScene` · `GuildScreen` |
| Thư mục + lập bang (chưa vào bang) | `directory/useGuildDirectoryController()` | `directory/GuildDirectoryScenePanel` · `GuildDirectoryScreenPanel` (+ `GuildCreateDialog`, `GuildClaimables`) |
| Tab `hall` | `hall/useHallTabController()` (+ `useOpenToggle`) | `hall/HallScene` · `HallScreen` (+ `HallDialogs`: bảng tin, thiết lập) |
| Tab `members` | `members/useMembersController()` | `members/MembersScene` · `MembersScreen` |
| Tab `quests` | `quests/useQuestsController()` | `quests/QuestsPanel` |
| Tab `boss` | `boss/useBossController()` | `boss/BossPanel` |
| Tab `shop` | `shop/useShopController()` | `shop/ShopPanel` |
| Tab `log` | `log/useLogController()` | `log/LogScene` · `LogScreen` |

`panels.ts` (`GUILD_TAB_PANELS: Record<GuildTab, { Scene, Screen }>`) là bảng tab → panel; khung chỉ tra bảng này. Panel của tab đọc `useGuildHall()` (view đã thu hẹp: `hall` chắc chắn khác null, kèm `config`, `content`, `role`) — không đọc `useGuildController`. Mỗi controller dùng `useGuildAction()` để chạy lệnh và giữ lỗi **nghiệp vụ** (`error`, `code`, `busy`); lỗi thử lại được (mạng/lưu/nội bộ) đã có toast "Thử lại" của `gameCommands` nên không hiện thêm.

Khung chọn: chưa mở → `GuildLocked`; `view == null` → đang tải, hoặc **lỗi** khi mất kết nối / `guildSync` thất bại (nút "Thử lại"); `hall == null` → thư mục; còn lại → sảnh. `#/guild/<tab>` khi chưa vào bang → `navigate({ name: 'guild' }, { replace: true })`. Mọi lệnh, luật hiển thị (lý do khoá nút, thứ tự, đếm ngược) nằm trong controller hoặc các tệp `logic.ts` thuần có test (`guild/logic.ts`, `<tab>/logic.ts`, `directory/directoryLogic.ts`, `directory/createDraft.ts`); panel không gọi `game.commands`.

Giữ khi đổi chế độ: tab (URL); bản nháp form lập bang (tên, huy hiệu, khẩu hiệu) trong store mức module `directory/createDraft.ts` (chỉ bộ nhớ, xoá khi lập xong hoặc đăng xuất) — giống `loginDraft`. Mọi state khác (dòng đang chọn, hộp thoại) đặt lại.

Màn đáp ứng (dọc, < 768 hoặc không khớp `STAGE_QUERY`): một cột; dải tab là `nav` chứa `role="tablist"` cuộn ngang trong khối (không cuộn ngang trang), cùng testid với cảnh; chi tiết bang (`guild-dir-sheet`) và thành viên (`guild-member-sheet`) mở `BottomSheet`; tab Cửa hàng hiện chi tiết món ngay trong khối; vùng chạm ≥ 44 px.

---

## 6. Giao diện (các cảnh)

Chung: `SceneFrame name="guild"` (`data-testid="screen-guild"`), `<h1>` "Bang Hội", quay lại về sảnh; px thiết kế 1600 × 900–1000; vùng nội dung bắt đầu từ top 130 (dải đầu 0–110); cụm dưới neo `bottom`; vùng dài cuộn trong `.st-scroll`; không `fixed/sticky`, không `@media` theo bề rộng (`DAC-TA-GIAO-DIEN.md` 3.13 quy tắc 1–5). Dòng phụ (`subtitle`): chip `st-chip--brass` biểu tượng `guild` "Điểm Cống Hiến: {n}" (`guild-wallet-chip`) khi đã có view. Mỗi view **tối đa một** nút chính (`StageCta` + lớp `btn--primary`).

### 6.1 Hình vẽ nguyên bản
| Phần | Mô tả (CSS/SVG nội tuyến, không ảnh ngoài) |
|---|---|
| Huy hiệu `GuildEmblem` (`guild/GuildEmblem.tsx`) | khiên tròn viền đồng thau `--brass` 4, nền xanh biển `--sea-1`, hình nét mực `--ink` trên giấy `--paper`: mỏ neo, la bàn 8 cánh, cánh buồm tam giác, hải âu sải cánh, ngọn sóng cuộn, sao biển 5 cánh, cá voi phun nước, hải đăng có tia, bánh lái 8 tay cầm, bạch tuộc 4 xúc tu, vỏ ốc xoắn, hai mái chèo bắt chéo. `size` 32/48/64/96/140/160; `decorative` (mặc định true) → `aria-hidden`, ngược lại `role="img"` + `aria-label` = tên huy hiệu; `data-testid="guild-emblem-<emblemId>"`. `GuildEmblemGlyph` là phần SVG dùng lại trong toà nhà ở sảnh. |
| Toà nhà sảnh `GuildArt` | giữ hình hiện có ở `HubWorld.tsx`; thêm lá cờ huy hiệu bang treo trên mái khi đã vào bang |
| Cờ phướn sảnh bang | dải vải buồm `--paper-2` có đuôi nhạn, viền mực, mang huy hiệu và tên |
| Bảng tin | tấm gỗ đóng đinh (như `ct-board` của Chiêu mộ) ghim một tờ `.st-paper--note` |
| Boss | nền hang ổ SVG (`boss/BossArt.tsx` `BossLairArt`: vòm đá, trăng quầng, sóng, cọc đèn); boss đứng giữa bằng `StageFigure` của `enemyId` (rộng 262), hộ vệ thu nhỏ hai bên; màn đáp ứng dùng `Portrait`; thanh máu chung khung đồng (`.st-meter--coral` khi máu thấp, `boss/logic.isHpLow`) |
| Rương thưởng chờ nhận | rương gỗ SVG nắp hé, ánh `--brass-hi` (`ChestArt`, `ClaimChestArt`) |

### 6.2 Trạng thái chung
| Trạng thái | Hiển thị | `data-testid` |
|---|---|---|
| Khoá | lớp tối + `.st-window` rộng 640: biển tên "Bang Hội chưa mở", câu lý do, chip tiến độ "{x}/{y} màn", nút chính "Tới màn {mã}" → `#/campaign/<stageId>` | `guild-locked`, `guild-locked-progress`, `guild-locked-next` |
| Đang tải (`view == null`) | `.st-window` có biểu tượng `hourglass` + "Đang mở sổ bang…" | `guild-loading` |
| Lỗi tải (`view == null` và mất kết nối hoặc `guildSync` thất bại) | `.st-window` `role="alert"`: "Chưa mở được sổ bang." + "Kiểm tra kết nối rồi thử lại." + nút chính "Thử lại" (gọi `guildSync`) | `guild-error`, `guild-retry` |
| Lỗi truy vấn thư mục | `InlineError` trong vùng danh sách + "Thử lại" gọi lại `search` | `guild-dir-error`, `guild-dir-retry` |
| Lỗi lệnh thử lại được | toast của `gameCommands` (không có ở cảnh) | — |
| Lỗi nghiệp vụ | `InlineError` cạnh nút đã bấm, chữ `errorText(code)` hoặc khoá chuyên biệt | `guild-action-error` |

### 6.3 (a) Chưa vào bang — Thư mục (`GuildScene` chế độ `directory`, nền `sea` tông `dusk`)

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trái trên (left 24, top 130, w 760, h 72) | ô tìm (`<input type="search">`, nhãn ẩn "Tìm bang theo tên", maxLength 16) + nút "Tìm" (`st-btn`) + công tắc "Chỉ bang đang nhận người" (`StageSwitch`) | `guild-search-input`, `guild-search-submit`, `guild-only-open`; Enter trong ô = Tìm |
| Trái (left 24, top 214, w 760, bottom 24) | danh sách `.st-scroll` các hàng `.st-row` cao 96: huy hiệu 64 · tên 22/800 · chip "Cấp {n}" · "{n}/{max} thành viên" · chip "Đang nhận người" (`--ok`, `unlock`) / "Đóng cửa" (`--lock`, `lock`) / "Đã đủ người" (`--warn`) · khẩu hiệu 16 (cắt 1 dòng) · "Thuyền trưởng bang: {name}"; cuối danh sách nút "Xem thêm" khi `hasMore` | `guild-dir-list` (`aria-label`), `guild-dir-row-<guildId>` (`aria-current` khi chọn), `guild-dir-more`; trống: `guild-dir-empty` (EmptyState) |
| Phải trên (left 808, right 24, top 130, h 120) — chỉ khi có thưởng chờ nhận | dải "Thưởng chờ nhận" (6.5) | `guild-claimables` |
| Phải (left 808, right 24, top 130 — hoặc 270 khi có dải thưởng chờ nhận, bottom 24) | `.st-frame--dark`: chưa chọn → "Chọn một bang để xem chi tiết."; đã chọn → huy hiệu 160, tên 36/900, chip cấp, thành viên, Thuyền trưởng, Phó bang, ngày lập, "Boss đang săn: bậc {n}", khẩu hiệu (giấy ghi chú); chân: nút chính "Gia nhập {tên}" hoặc lý do khoá dưới nút | `guild-dir-detail`, `guild-join`, `guild-join-reason`, `guild-cooldown` (khi có hạn chờ: "Bạn vừa rời bang — có thể gia nhập lại sau {thời gian}") |
| Phải chân trái (trong khung chi tiết, trên nút chính) | nút phụ "Lập bang mới" (`st-btn`) — trở thành **nút chính** khi danh sách trống hoặc chưa chọn bang | `guild-create-open` |

- Không cần bấm trước: tự chọn **một lần** bang đầu tiên có thể gia nhập (mở, còn chỗ) trong trang 1; không có → không chọn. Chọn bang → `guild.openDetail(id)` (Q2).
- `guild-join` `aria-disabled` + lý do khi (thứ tự như server kiểm, `logic.joinBlock`): còn hạn chờ (`guild.dir.joinBlocked.cooldown`) → bang đóng (`…closed`) → đủ người (`…full`); đang gửi (`busy`). Đếm ngược hạn chờ dùng `useServerNow` (1 s khi còn hạn, 30 s khi không).
- Bàn phím: danh sách là một điểm dừng, lên/xuống đổi hàng (không vòng), Home/End về đầu/cuối (`directoryLogic.listKeyTarget`); thứ tự focus: ô tìm → Tìm → công tắc → danh sách → Gia nhập → Lập bang mới.
- `data-testid` thêm: `guild-directory` (khung), `guild-dir-loading` (đang tải danh sách), `guild-dir-sheet` (BottomSheet chi tiết, màn đáp ứng), `guild-claimable-error`.

**Cửa sổ "Lập bang mới"** (`GuildCreateDialog`, `Dialog` qua portal, rộng 640):

| Phần | Chi tiết | `data-testid` |
|---|---|---|
| Tiêu đề | "Lập bang mới" | `guild-create-dialog` |
| Tên | `<input>` maxLength 16, nhãn "Tên bang", gợi ý "{min}–{max} ký tự: chữ (có dấu), số và khoảng trắng.", bộ đếm "{n}/{max}"; kiểm tại chỗ (cùng luật 2.2 bước 2–7, `directory/createDraft.ts` bọc `state/guildText.ts`) sau khi rời ô hoặc sau 400 ms ngừng gõ; "Tên hiển thị: {name}" khi bản chuẩn hoá khác chữ đã gõ; lỗi `aria-describedby` | `guild-create-name`, `guild-create-name-error`, `guild-create-name-preview` |
| Huy hiệu | `role="radiogroup"` lưới 6 × 2 ô 72, mũi tên trái/phải vòng quanh, lên/xuống nhảy một hàng, Home/End (`directoryLogic.gridKeyTarget`), chọn sẵn `neo` | `guild-create-emblem-<emblemId>` (`role="radio"`, `aria-checked`) |
| Khẩu hiệu | `<input>` maxLength 60, bộ đếm; lỗi `guild.create.error.motto` / `mottoBlocked` | `guild-create-motto`, `guild-create-motto-error` |
| Hạn chờ | còn hạn chờ → dòng báo, nút "Lập bang" khoá | `guild-create-cooldown` |
| Ghi chú an toàn | "Tên, khẩu hiệu và bảng tin hiển thị cho người chơi khác. Hãy giữ lời lẽ lịch sự." | — |
| Phí | "Phí lập bang: 500 Đồng Vàng · đang có {have}"; thiếu → dòng `--coral` "Còn thiếu {n} Đồng Vàng." | `guild-create-cost` |
| Nút | "Lập bang" (primary; `aria-disabled` khi tên/khẩu hiệu chưa hợp lệ, thiếu ĐV, còn hạn chờ hoặc đang gửi — `createDraft.submitBlock`) · "Huỷ" | `guild-create-submit`, `dialog-cancel` |
| Lỗi server | `guildNameTaken` / `guildNameInvalid` → dưới ô tên; lỗi khẩu hiệu → dưới ô khẩu hiệu; khác → `guild-action-error` trong hộp thoại | |
| Thành công | đóng hộp thoại, toast `guild.create.ok`, cảnh chuyển sang sảnh `#/guild` | |

### 6.4 (b) Sảnh bang (`GuildScene` chế độ `hall`, nền `cabin` tông `day`)

**Tab**: kit `StageTabs` (`role="tablist"` `aria-label="Khu vực của bang"`; mỗi tab là `<button role="tab">` có `aria-selected`, `aria-controls`, biểu tượng `guild` / `user` / `quest` / `boss` / `materials` / `book`); mũi tên trái/phải chuyển tab. Đổi tab = đổi URL `#/guild/<tab>` (`navigate`), không state cục bộ. Huy hiệu `!` trên tab "Nhiệm vụ" khi có nhiệm vụ chờ nhận, trên "Boss bang" khi còn lượt hoặc có thưởng chờ nhận (`logic.tabNeedsAttention`). Thân tab là `StageTabPanel` (`role="tabpanel"`), lớp `position: absolute; inset: 0` (toạ độ bên dưới tính theo sân khấu; dải tab nằm trên lớp đó).
`data-testid`: `guild-tabs`, `guild-tab-hall`, `guild-tab-members`, `guild-tab-quests`, `guild-tab-boss`, `guild-tab-shop`, `guild-tab-log`. `guild-hall` bọc ngoài, `guild-panel-<tab>` cho từng thân.

#### Tab Sảnh bang (`hall`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Trái trên (left 24, top 190, w 520, h 300) | cờ phướn: huy hiệu 140, tên 36/900, chip "Cấp {n}", chip mở/đóng, "{n}/{max} thành viên", thanh XP (`Meter`, nhãn "Kinh nghiệm bang {xp}/{next}" hoặc "… · cấp tối đa"), khẩu hiệu (rỗng → "Chưa có khẩu hiệu."); Thuyền trưởng/Phó bang có nút "Thiết lập bang" (`st-btn--sm`); lên cấp → băng rôn "Bang lên cấp {level}!" | `guild-banner` (`data-levelup`), `guild-name`, `guild-level`, `guild-xp-meter`, `guild-member-count`, `guild-open-state`, `guild-motto`, `guild-settings-open`, `guild-levelup` |
| Trái dưới (left 24, top 510, w 520, bottom 24) | bảng tin gỗ: chữ thuần `pre-line`, "Sửa bởi {name} · {thời gian}"; rỗng → "Chưa có tin nào được ghim."; Thuyền trưởng/Phó bang có nút "Sửa bảng tin" (`st-btn--sm`) mở `Dialog` (textarea maxLength 300, bộ đếm "{n}/{max} ký tự · tối đa {lines} dòng" sau chuẩn hoá, lỗi tại chỗ `guild.notice.error.length`/`lines`, nút "Huỷ" / "Ghim bảng tin"; không đổi so với hiện tại thì không lưu được) | `guild-notice-board`, `guild-notice`, `guild-notice-edited`, `guild-notice-edit`, `guild-notice-dialog`, `guild-notice-input`, `guild-notice-counter`, `guild-notice-problem`, `guild-notice-cancel`, `guild-notice-save` |
| Giữa (left 568, top 190, w 520, h 440) | "Góp quỹ bang": 3 thẻ mức `role="radio"` (giá ĐV, "+{xp} kinh nghiệm bang · +{ch} Điểm Cống Hiến"; thiếu ĐV → chip `--warn` "Thiếu {n} Đồng Vàng"), "Bạn đang có {n} Đồng Vàng", lý do khoá (thứ tự: đã góp → thiếu ĐV), **nút chính** "Quyên góp" (thành nút phụ khi "Tới Boss bang" là nút chính); đã góp → giấy ghi chú "Hôm nay bạn đã góp {mức}. Quay lại sau {thời gian}." | `guild-donate`, `guild-donate-small`, `guild-donate-medium`, `guild-donate-large`, `guild-donate-short-<tier>`, `guild-donate-balance`, `guild-donate-reason`, `guild-donate-submit`, `guild-donate-done` |
| Giữa dưới (left 568, top 650, w 520, bottom 24) | dải thưởng chờ nhận (6.5) nếu có | `guild-claimables` |
| Phải (left 1112, right 24, top 190, bottom 24) | `.st-frame--dark` "Hôm nay": Điểm Cống Hiến (số 40/900), "Lượt đánh boss: còn {n}/{max}", "Nhiệm vụ chờ nhận: {n}", "Cả bang hôm nay: …", "Làm mới sau {thời gian}" (`useServerNow(30000)`), hai nút phụ "Tới Boss bang" / "Tới Nhiệm vụ"; khi đã góp và còn lượt boss, "Tới Boss bang" thành **nút chính** | `guild-today`, `guild-wallet`, `guild-today-raids`, `guild-today-quests`, `guild-today-guild`, `guild-reset-countdown`, `guild-go-boss`, `guild-go-quests` |

**Hộp thoại "Thiết lập bang"** (`HallDialogs.SettingsDialog`, mở từ `guild-settings-open`): công tắc "Nhận thành viên mới" (`guild-open-switch`, Thuyền trưởng + Phó bang; đổi ngay bằng PATCH `{ open }`); Thuyền trưởng thêm ô khẩu hiệu (maxLength 60, bộ đếm) và lưới 12 huy hiệu `role="radiogroup"` (mũi tên di chuyển), nút "Lưu thiết lập" (chỉ bật khi có đổi và khẩu hiệu hợp lệ; gửi PATCH `{ motto?, emblemId? }`); Phó bang thấy dòng "Chỉ Thuyền trưởng bang đổi được khẩu hiệu và huy hiệu.". `data-testid`: `guild-settings-dialog`, `guild-open-switch`, `guild-settings-motto`, `guild-settings-emblem-<emblemId>`, `guild-settings-save`, `guild-settings-cancel`, `guild-settings-leader-only`, lỗi `guild-action-error`.

#### Tab Thành viên (`members`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Trái (left 24, top 190, w 1000, bottom 24) | tiêu đề "Thành viên ({n}/{max})"; bảng `role="grid"`/danh sách `.st-row` cao 72: chip vai trò (biểu tượng `star` Thuyền trưởng, `shield` Phó bang) · tên (+ "Bạn") · cống hiến · hôm nay ("Đã góp" ✓, "{n}/{max} lượt boss") · hoạt động ("Vừa xong"/"{n} phút trước"/"{n} giờ trước"/"{n} ngày trước") | `guild-members`, `guild-member-<userId>` (`data-role`, `aria-current` khi chọn) |
| Phải trên (left 1048, right 24, top 190, h 420) | chi tiết người đang chọn + thao tác theo quyền (chỉ hiện nút được phép; nút bị chặn vì giới hạn có lý do): "Phong Phó bang", "Thôi chức Phó bang", "Mời rời bang" (`st-btn--danger`), "Trao quyền Thuyền trưởng" — mỗi nút mở `ConfirmDialog` (`testId="guild-confirm"`, `confirmTestId="guild-confirm-ok"`, `tone="danger"` cho mời rời/trao quyền) | `guild-member-detail`, `guild-member-promote`, `guild-member-demote`, `guild-member-kick`, `guild-member-transfer`, `guild-member-reason` |
| Phải dưới (left 1048, right 24, top 634, bottom 24) | "Quản lý bang". Thuyền trưởng/Phó bang: công tắc "Nhận thành viên mới" (`GuildSwitch` "Đang mở"/"Đang đóng"); mọi người: "Rời bang" (`st-btn--danger`) hoặc với Thuyền trưởng còn thành viên khác: nút khoá + "Thuyền trưởng phải trao quyền cho người khác trước khi rời bang."; Thuyền trưởng một mình: "Bạn là thành viên duy nhất — chỉ có thể giải tán bang." + "Giải tán bang" (`st-btn--danger`) + `ConfirmDialog` | `guild-open-switch`, `guild-leave`, `guild-disband`, `guild-leave-reason`, lỗi `guild-action-error` |

Không có nút chính ở tab này (chủ ý: thao tác quản lý không phải hành động mời gọi). Chọn sẵn: chính mình. Thao tác theo quyền do `members/logic.ts` tính (Thuyền trưởng với Thành viên: phong, mời rời, trao quyền; với Phó bang: thôi chức, mời rời, trao quyền; Phó bang với Thành viên: mời rời; "Phong" bị chặn kèm lý do `guild.members.officerLimit` khi đủ 3 Phó bang). Thành công → toast `guild.members.done.<action>`. `data-testid` thêm: `guild-member-detail-name`, `guild-members-page` (màn đáp ứng), `guild-member-sheet` (BottomSheet, màn đáp ứng). Cột "Hoạt động" đọc `lastActiveAt` đã làm tròn xuống giờ nên "Vừa xong"/"{n} phút trước" chỉ xuất hiện trong giờ đầu sau mốc tròn.

#### Tab Nhiệm vụ (`quests`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Đầu (left 24, right 24, top 190, h 56) | "Nhiệm vụ hằng ngày" + "Làm mới sau {thời gian}" + ghi chú cách tính | `guild-quests-reset` |
| Thân (left 24, right 24, top 270, bottom 150; dải tổng ở chân: bottom 24, h 100) | 5 thẻ giấy (`.st-paper`), lưới 5 cột rộng 296: tên, mô tả, `Meter` "{n}/{target}", thưởng "+{ch} Điểm Cống Hiến · +{xp} kinh nghiệm bang", nút "Nhận" (thẻ chờ nhận đầu tiên theo thứ tự mang `btn--primary`, các thẻ còn lại `st-btn`) / chip "Đã nhận" (`--ok`) / chip "Đang làm" + nút dẫn tới nơi làm ("Tới Chiến dịch" / "Tới Đấu trường" / "Tới Thử thách" / "Tới Sảnh bang" / "Tới Boss bang"); dòng tổng "Đã nhận {n}/{max} nhiệm vụ hôm nay"; nhận hết → "Xong hết nhiệm vụ hôm nay!" | `guild-quests`, `guild-quests-summary`, `guild-quest-<questId>` (`data-state = progress \| claimable \| claimed`), `guild-quest-progress-<questId>`, `guild-quest-claim-<questId>`, `guild-quest-go-<questId>` |

#### Tab Boss bang (`boss`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Trái (left 24, top 190, w 760, bottom 24) | sân boss "Hang ổ của {boss}": hình boss đứng giữa, hộ vệ thu nhỏ hai bên ("Hộ vệ"), tên + chip "Bậc {n}" + "Lần săn thứ {n}"; thanh máu chung rộng 680 (`Meter`, "{left}/{max} máu"); "Còn {n}/{max} lượt hôm nay"; đội ra trận (`MiniGrid` đội chiến dịch, sức mạnh, liên kết "Sửa đội chiến dịch" → `formationEditRoute(view)` của `hub/logic.ts:209`); chú thích "Trận đánh tự động trên máy chủ: hai bên do máy điều khiển."; **nút chính** "Ra khơi đánh boss" (bận: "Đang giao chiến…"), khoá kèm lý do: hết lượt ("Hết lượt hôm nay — làm mới sau {thời gian}.") / đội không hợp lệ ("Cần đội chiến dịch hợp lệ để đánh boss.") | `guild-boss`, `guild-boss-name`, `guild-boss-tier`, `guild-boss-hp` (`data-hp-left`, `data-hp-max`), `guild-boss-raids-left`, `guild-boss-team`, `guild-boss-raid`, `guild-boss-raid-reason` |
| Phải (cột `left 808, right 24, top 190, bottom 24`, xếp dọc) — khối 1 | "Lượt đánh vừa rồi": sát thương 40/900, kết cục, số vòng, "+{ch} Điểm Cống Hiến", băng rôn "Đòn kết liễu! Boss đã gục." khi `killedBoss`; chưa đánh hôm nay → "Bạn chưa đánh boss hôm nay." | `guild-raid-result` (`data-raid-id`, `data-damage`), `guild-raid-kill` |
| Phải — khối 2 | "Bảng sát thương hôm nay" (top 10, dòng của mình `aria-current` + viền trái `--signal`), "Hạng của bạn: {rank}"; rỗng → "Chưa ai ra khơi hôm nay." | `guild-boss-ranking`, `guild-rank-<userId>` |
| Phải — khối 3 | thưởng chờ nhận (6.5) + "Lần trước: {boss} bậc {n} gục dưới tay {name}." + ghi chú điều kiện nhận thưởng hạ boss | `guild-claimables`, `guild-boss-last` |

Luồng đánh (`useBossController`): bấm → sinh `requestId` (hoặc dùng lại id của lượt đang chờ, 5.2) → `raidGuildBoss` → trong lúc chờ hiện "Đội ta đang giao chiến với {boss}…" → khi `personal.lastRaid.requestId === requestId` thì hiện kết quả (âm `victory`/`defeat` hiện có), thanh máu chạy về giá trị mới (tắt khi giảm chuyển động). `guildBossChanged` → toast thông tin `guild.boss.changed` + dòng báo cạnh nút (hết khi bấm đánh lại), không coi là lỗi. Boss bị thay (do mình hoặc người khác hạ) → khoảnh khắc "{boss} đã gục!" + boss mới hiện dần, tự tắt sau 9 s. Đội chiến dịch trống → lý do khoá "Chưa có thuỷ thủ nào trong đội chiến dịch.". `data-testid` thêm: `guild-boss-myrank`, `guild-boss-edit-team` (liên kết sửa đội), `guild-boss-inflight`, `guild-boss-moment`, `guild-boss-changed`.

#### Tab Cửa hàng (`shop`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Đầu (left 24, right 24, top 190, h 56) | "Điểm Cống Hiến: {n}" + "Hạn mức làm mới sau {thời gian}" | `guild-shop-points`, `guild-shop-reset` |
| Trái (left 24, top 270, w 1000, bottom 24) | lưới thẻ món (5): biểu tượng tài nguyên lớn, tên, giá, "Đã đổi {n}/{max} tuần này", trạng thái: khoá cấp ("Cần bang cấp {n}", `data-locked`), hết lượt ("Hết lượt tuần này"), thiếu điểm ("Thiếu {n} Điểm Cống Hiến") | `guild-shop`, `guild-offer-<offerId>` (`data-state = available \| short \| soldOut \| locked`, `aria-current` khi chọn) |
| Phải (left 1048, right 24, top 262, bottom 24) | chi tiết món chọn + **nút chính** "Đổi" → `ConfirmDialog` ("Đổi {cost} Điểm Cống Hiến lấy {item}?"); khoá → lý do | `guild-shop-detail`, `guild-shop-buy`, `guild-shop-reason` |

Chọn sẵn: món mua được đầu tiên; không có → món đầu. Chi tiết món có "Nhận được", "Còn lại {n} lượt đổi tuần này", "Bạn đang có: {items}" (`guild-shop-have`); mua xong → "Đã đổi {item}. Còn {n} Điểm Cống Hiến." (`guild-shop-ok`). Màn đáp ứng hiện chi tiết ngay trong khối (không BottomSheet).

#### Tab Nhật ký (`log`)
| Vùng | Cụm | `data-testid` |
|---|---|---|
| Thân (left 24, right 24, top 190, bottom 24) | cuộn `.st-scroll` trên giấy hải đồ: dòng nhóm theo ngày game (`log/logic.groupLogByDay`; đầu nhóm "Hôm nay" / "Hôm qua" / `dd/MM`), mỗi dòng "{HH:mm giờ Việt Nam} · {câu theo `guild.log.kind.<kind>`}" (`logic.logLine`; dạng đầy đủ `HH:mm dd/MM` trong thuộc tính); cuối: "Xem cũ hơn" khi còn (`guildStore.logHasMore`: trước lần tải đầu theo `hall.logHasMore`, sau đó theo trang vừa về); tải lỗi → "Chưa tải được nhật ký cũ."; rỗng → "Chưa có sự kiện nào." | `guild-log`, `guild-log-day-<key>`, `guild-log-entry-<id>`, `guild-log-more`, `guild-log-error`, `guild-log-empty` |

Tên trong câu nhật ký chèn bằng tham số i18n (chuỗi thuần), không bao giờ HTML.

### 6.5 Dải thưởng chờ nhận (dùng ở 6.3, tab Sảnh, tab Boss)
Mỗi mục: rương SVG, "{boss} bậc {tier} — {guild}", thưởng (CH, ĐV, HL), "Hết hạn sau {thời gian}", nút "Nhận" (`st-btn`). `data-testid`: `guild-claimables` (khung), `guild-claimable-<id>`, `guild-claimable-claim-<id>`, lỗi `guild-claimable-error`. Thành công: toast `guild.claim.ok` (tab Boss còn hiện dòng `guild-claim-ok`). Thư mục dùng `directory/GuildClaimables.tsx`; tab Sảnh và tab Boss vẽ dải riêng theo cùng testid.

### 6.6 Cập nhật trực tiếp khi thành viên khác hành động
| Khi người khác… | Màn đang mở thay đổi |
|---|---|
| vào/rời/bị mời rời | danh sách thành viên, "{n}/{max}", nhật ký |
| góp quỹ / nhận nhiệm vụ / đánh boss | thanh XP, cấp (khi đang mở tab Sảnh: toast `guild.toast.levelUp` + băng rôn `guild-levelup` khi lên cấp), "Cả bang hôm nay", nhật ký, cột "Hôm nay" của thành viên |
| đánh boss | thanh máu boss, bảng sát thương |
| hạ boss | boss mới thay thế (khoảnh khắc `guild-boss-moment`, hiệu ứng mờ dần), dải thưởng chờ nhận xuất hiện nếu đủ điều kiện (2.9), nhật ký |
| sửa bảng tin / mở-đóng / khẩu hiệu / huy hiệu | bảng tin, chip mở/đóng, cờ phướn |
| mời **mình** rời | toast `guild.toast.removed`, cảnh chuyển về thư mục (`replace` `#/guild`) |
| phong / thôi chức / trao quyền cho **mình** | toast `guild.toast.promoted` / `demoted` / `leader`; nút thao tác hiện/ẩn theo vai trò mới |

Phát hiện (`useGuildController`): "bị mời rời" = `personal.guildId` đổi từ X sang `null` khi không có lệnh `leaveGuild`/`disbandGuild` đang chờ **và** không trong 4 s sau khi lệnh đó xong (view `hall = null` có thể về muộn). Toast vai trò: `member → officer` = promoted, `officer → member` = demoted, `* → leader` = leader (cùng bang).

### 6.7 Giảm chuyển động và truy cập
Tắt chạy thanh máu, mờ dần boss, nghiêng giấy khi `prefers-reduced-motion`/`[data-motion='reduced']`. Mọi nút có tên truy cập; trạng thái luôn có chữ + biểu tượng (không chỉ màu); vùng cuộn chỉ nhận Tab khi tràn (`useScrollable`); kết quả đánh boss và lỗi đặt trong vùng `aria-live="polite"`.

---

## 7. Kiểm thử

### 7.1 Unit test server
| Tệp | Nội dung chính |
|---|---|
| `TramCongHuong.Game.Tests/GameCalendarTests.cs` (bước 0) | dòng biên ở mục 0 của Trạm Tiếp Tế; năm có 53 tuần ISO; `NextWeeklyResetUtc` đúng lúc 05:00 thứ Hai trả mốc tuần sau |
| `…/Guild/GuildTextTests.cs` | mọi ví dụ 2.2; NFC (chữ tổ hợp = chữ dựng sẵn, cả chữ hoa và ơ/ư); bảng ký tự cho phép đúng 134 chữ Việt; ký tự `Cc/Cf/Cs/Co/Cn` (RLO, RLM, LRI, NUL, BEL, DEL, BOM, dùng riêng, nửa cặp mồ côi, chưa gán) bị xoá; tab/xuống dòng → khoảng trắng; emoji trong tên → `chars`; 16/17 ký tự; khoá trùng giữa có dấu/không dấu/hoa thường/khoảng trắng; từ dành riêng chặn khi cả từ hoặc cả khoá bằng một mục, tên thường chứa chuỗi con ("Badminton", "Admins Club", "Gamemasters"…) hợp lệ; tập 14 từ; blocklist giả trả true; khẩu hiệu một dòng 0–60, giữ markup nguyên văn; bảng tin trống được, `\r\n`, cắt cuối dòng, 6/7 dòng, 300/301 ký tự, giữ markup; `SearchKey` |
| `…/Guild/GuildRulesTests.cs` | cấp + sức chứa theo XP (0, 999, 1.000, 2.999, 3.000, 6.000, 9.999, 10.000, 14.999, 15.000, 20.000, 10⁹); mốc đầu cấp/kế tiếp; cấp vượt qua trong một lần cộng; ma trận quyền **đủ mọi cặp** so với bảng 2.6; tên hành động = `detail`; trao quyền khi có 0/1/2/3 Phó bang; CH lượt boss; máu boss theo số thành viên; chu kỳ 1→2→3→3 |
| `…/Guild/GuildRaidTests.cs` | cùng đội + boss + máu chung + seed ⇒ cùng kết quả; seed = băm `guildraid:` + raidId dạng N; sát thương = máu đầu − máu cuối của boss, hộ vệ không tính (3 bậc); boss máu nhỏ ⇒ sát thương ≤ máu chung, trận kết thúc sớm; máu trận = máu chung khi nhỏ hơn trần, bị kẹp khi lớn hơn; kỹ năng hồi theo % không làm sát thương = 0 khi máu chung lớn; tái dựng từ ảnh chụp đã lưu cho cùng kết quả; đội không hợp lệ ⇒ `FormationInvalid` kèm mã; ba bậc dựng được setup hợp lệ; `Applied` kẹp theo máu còn; chạm giới hạn hành động ⇒ hoà `timeoutScore`, vẫn tính sát thương |
| `…/Guild/GuildEconomyTests.cs` | tính từ content (2.12): cửa hàng theo cấp (700/0/280 … 2.510/3/1.640); ĐV/tuần ở mọi cấp × mọi bậc ≤ 4.000 (1.300 … **3.910**); `MaxKillRewardsPerWeek = 4` và thêm 1 lần là vượt 4.000; **1.320** CH/tuần xấu nhất; HL/tuần ≤ 3, boss không cấp HL; CH 85 + 75 = 160/ngày, 1.120/tuần; 1.640 > 1.320 ở cấp 5; không vòng lặp sinh lời (0,2 CH/ĐV tốt nhất, góp 100 ĐV ≈ 56–57 ĐV); ≤ 560 ĐV/ngày và < 25 % của 10 trận chơi lại `z3s1` |
| `…/Balance/GuildBossBalanceTests.cs` | đội tham chiếu = hồ sơ `JourneySimulator` sau `z1s4` (bậc 1), `z2s4` (bậc 2), `z3s4` (bậc 3); sát thương trung bình 10 seed trên máu chung của bang 30 người (máu trận bị kẹp nên như bang 5 người); khẳng định `HpPerMember / D ∈ [4, 9]`; in bảng đo (D, min..max, số trận thắng, tỉ lệ, đội) |
| `TramCongHuong.Content.Tests/ContentTests.cs` | `GuildConfig` qua `ContentValidator`; mọi khoá i18n bang có trong `content.json`; bản hỏng bị bắt |

### 7.2 Test tích hợp API (Testcontainers, nhiều người dùng)
Hạ tầng: `Infrastructure/GuildKit.cs` — `UnlockAsync(Player, materials = 5000)` ghi thẳng hồ sơ qua `WithDbAsync` (stages `z1s1..z1s4` `clears = 1`, ĐV, **đội 6 người cấp 5** `RaidHeroes` vì đội khởi đầu 3 người không gây được sát thương lên boss); `NewUnlockedAsync`, `CreateAsync`, `JoinAsync`, `DonateAsync`, `ViewAsync` (chờ `guildUpdated`), `SeedGuildAsync` (dựng bang qua DB), các hàm đọc dòng DB. `HubClient.Events` có `"guildUpdated"`. `ApiFixture` đặt mọi khoá `RateLimit:Guild*` = 1.000.000. Test song song dùng `Task.WhenAll` với nhiều `HttpClient` riêng.

| Lớp test | Ca |
|---|---|
| `GuildCoreTests` | lập (phí trừ 500, `profileUpdated` rồi `guildUpdated`, boss bậc 1 = 5 × `HpPerMember`); chưa mở khoá → 403 `locked` + `unlocked = false`; lỗi validation tên/khẩu hiệu/huy hiệu; thiếu/đủ ĐV; tên trùng khoá → 409, giải phóng khi giải tán; lập khi đã ở bang → 409 (gửi lại an toàn); vào bang mở/đóng/đầy (cấp 2 nhận thêm); id lạ / không phải UUID → 404; rời: hạn chờ 24 h (`detail` đúng mốc), `hall = null`; rời khi không ở bang → 409; Thuyền trưởng rời → 409 `transfer`/`disband`; giải tán cần confirm, một mình, cascade; Phó bang/Thành viên giải tán → 403; PATCH ma trận quyền theo từng trường và `detail`; PATCH vô ích/body rỗng/emblem lạ; bảng tin lưu nguyên văn markup, xoá ký tự bidi; PATCH không đổi gì → chỉ người gọi nhận view, không nhật ký, không tăng revision; nhật ký `noticeEdited`/`settingsChanged` có tham số; phong/thôi chức, giới hạn 3 Phó bang; mời rời + hạn chờ 2 h; trao quyền đúng thứ tự cập nhật, vai trò cũ theo số Phó bang; nhật ký giữ 200 dòng, view 30 dòng + `hasMore`; đặt lại hồ sơ không đụng thành viên; `guildSync` dọn dữ liệu cũ, không tăng revision; `session/sync` đẩy `guildUpdated` cả khi chưa vào bang, cập nhật `last_active_at` |
| `GuildDonateQuestTests` | góp mỗi mức (ĐV, XP, CH, sổ `guild:donate:{day}`, nhật ký); lần 2 cùng ngày → 409, không trừ, không ghi sổ; thiếu ĐV → 400, không dấu vết; lên cấp ghi `levelUp` mỗi cấp; lỗi đầu vào / không phải thành viên; góp ở bang khác cùng ngày vẫn là đã góp; thắng trận thật qua API đếm đúng chiến dịch/đấu trường/thử thách; bỏ cuộc và trận trước khi vào bang không tính; nhận thưởng nhiệm vụ (CH, XP, sổ, đẩy cả bang, không `profileUpdated`); lỗi chưa đủ/lạ/không phải thành viên; 5 bit riêng; đổi bang cùng ngày giữ bộ đếm và bit; bị mời rời rồi vào lại; upsert 20 kết nối song song không mất đếm, kẹp 999 |
| `GuildBossTests` | đánh: sát thương > 0, lượt 1/3, seed + đội + sổ `guild:raid:…`, view `lastRaid`; tái dựng trận từ dòng đã lưu cho cùng sát thương; gửi lại cùng `requestId` ⇒ 202, không thêm lượt; lượt 4 → 409 `guildRaidLimit`, không đổi máu; lỗi `requestId`; đội rỗng được sửa về đội mặc định (lượt vẫn chạy); đội lấy từ hồ sơ, không từ client; hạ boss ⇒ thưởng chờ nhận đúng người, boss bậc 2, `cycle = 2`; nhận thưởng (ĐV vào hồ sơ, sổ `guild:kill:…`), nhận lại → 409 `guildClaimGone`; người đã rời (kể cả bang đã giải tán) vẫn nhận; thưởng chờ nhận hiện cả khi chưa vào bang, hết hạn không hiện; xếp hạng, `myRank`, tổng của bang; đánh boss không đẩy `profileUpdated`, thành viên khác nhận `guildUpdated` |
| `GuildKillRewardTests` | trần 4 thưởng hạ boss / người / tuần: vượt trần vẫn tính cho bang nhưng không có thưởng mới; dưới trần vẫn nhận; thưởng tuần game trước không tính; trần đếm theo tuần game của người nhận; "nhảy bang" vào bang có boss sắp chết, đánh một lượt kết liễu → không nhận; vào sau khi boss xuất hiện nhưng đã đánh ở ngày game trước → nhận; người lập và người vào trước boss đủ thâm niên ngay |
| `GuildShopTests` | mua món cấp 1 (CH, ĐV, sổ, chỉ người mua nhận view); món cấp cao hơn → 403, mở khi đủ cấp; món lạ 404, không thành viên 409, thiếu CH 400, hết hạn mức 409; số giao dịch 1..n; hạn mức theo user khi đổi bang; sau khi bị mời rời → 409, CH giữ nguyên; trần cả tuần ở cấp 6; nhiều người mua cùng lúc (`FOR SHARE` không chặn nhau) |
| `GuildConcurrencyTests` (song song thật) | nhiều người vào **chỗ cuối** ⇒ đúng 1 × 202, còn lại `guildFull` (lặp 20 lần); một người `join` hai bang ⇒ 1 thành viên; hai người lập cùng tên khác dấu ⇒ 1 bang; 10 người góp ⇒ `xp` = Σ; một người góp hai lần song song ⇒ một lần; kick ‖ rời, trao quyền ‖ người nhận rời (lặp 20 lần) ⇒ trạng thái hợp lệ, đúng 1 Thuyền trưởng; phong song song giữ giới hạn 3; unique index chặn hai Thuyền trưởng / hai boss sống ở mức DB; nhiều người đánh boss còn 1 máu ⇒ đúng 1 lần hạ, không âm máu, không mất đếm lượt; hạ boss ‖ nhận thưởng không deadlock (lặp 10 lần); nhận cùng thưởng hai lần ⇒ một lần; nhiều người nhận nhiệm vụ ⇒ `xp` = Σ; một người mua vượt hạn mức song song; mua ‖ bị mời rời (lặp 15 lần) |
| `GuildPushTests` | góp quỹ ⇒ thành viên khác nhận `guildUpdated` có `hall.revision` tăng, người ngoài không nhận; kick ⇒ nạn nhân nhận `hall = null`, revision cá nhân tăng; phong/thôi chức/trao quyền đẩy cho mục tiêu và cả bang, tăng revision đúng người; vào bang ⇒ thành viên cũ nhận, giải tán ⇒ chỉ người gọi; lập bang chỉ người gọi, `guildSync` không tăng revision; lệnh bị từ chối không đẩy gì |
| `GuildTimeTests` (`ApiFixture.CreateClocked()` + `ManualTimeProvider`, nền tảng 0.3; tổng tiến ≤ 6 ngày mỗi `ClockedApi`) | góp qua ranh giới 05:00 (hai ngày game) đều thành công; 21:59:59Z chưa đổi ngày, 22:00:00Z đổi ngày; hạn chờ 24 h hết đúng mốc, không bị ranh giới ngày rút ngắn/kéo dài; hạn chờ 2 h khi bị mời rời; view mang `serverNow`/`gameDay`/mốc đếm ngược; boss hết lượt 21:59:59Z, còn 3 lượt lúc 22:00:00Z; thắng 3 trận lúc 04:50, nhận lúc 05:10 → `guildQuestIncomplete`; thưởng chờ nhận hết hạn đúng mốc (sửa `expires_at` qua DB) và không còn hiện; hạn mức cửa hàng làm mới thứ Hai 05:00 giờ Việt Nam |
| `GuildClockTests` (bật `ITestClockOffsets` trong factory riêng) | A và B lệch khác nhau ⇒ view đẩy cho B tính `gameDay`/`donatedToday` theo đồng hồ B; kick đặt `join_cooldown_until` theo đồng hồ nạn nhân, bộ đếm ngày của họ theo ngày của họ; rời tự nguyện 24 h theo đồng hồ người rời; endpoint tua giờ chỉ có khi bật |
| `GuildQueryTests` | thư mục: tìm có dấu/không dấu/hoa thường, có tên Thuyền trưởng, cấp, sức chứa; `onlyOpen` và thứ tự sắp; phân trang 20 + `hasMore`; tham số sai → 400; chi tiết công khai và 404; nhật ký theo `beforeId`, 409 khi không ở bang; không token → 401; 429: Q1+Q2 chung một xô, lập bang (đếm cả lần bị từ chối), PATCH 20/phút, mọi lệnh chung xô `GuildAction`, sync + log chung xô `GuildRead`; giá trị mặc định trong `appsettings` là 30 và 60 |
| `GuildHardeningTests` | phong ↔ thôi chức lặp 250 lần không đẩy được lịch sử thật ra khỏi nhật ký; không gộp khi khác mục tiêu/người làm hoặc có sự kiện xen giữa, hoặc cũ hơn 5 phút; sửa bảng tin/thiết lập lặp lại chỉ còn một dòng mỗi người; vẫn cắt 200 dòng; `lastActiveAt` trong view tròn giờ, DB giữ chính xác; phong A/B, thôi chức A/B lặp lại → một dòng mỗi cặp; giới hạn đổi vai trò theo bang vượt → 429, lệnh no-op không tính; mặc định 10 / 10 phút; `session/sync` dọn dòng cũ của chính mình mà không xoá dòng còn cần; dọn lượt đánh cũ tối đa 1 lần / 10 phút / bang; mỗi câu dọn chặn theo lô 200 |
| `GuildTextSafetyTests` | tên có ký tự điều khiển/bidi/rộng 0 bị xoá trước khi lưu và trả về; tên 17 ký tự / có HTML / ký tự lạ bị từ chối, không tạo bang; tên giả mạo gần giống (chữ tổ hợp, chữ cái khác bảng) bị chặn; khẩu hiệu và bảng tin có markup lưu và trả nguyên văn ở mọi đường đọc; mọi đường ghi ép luật; nhật ký và view không chứa ký tự điều khiển; blocklist cấu hình chặn trên bản bỏ dấu, không khoảng trắng |
| `ErrorShapeTests`, `DbSchemaTests` | mã lỗi mới ra camelCase đúng HTTP status; bảng/index/check mới tồn tại |

### 7.3 Test mock và client
| Tệp | Nội dung |
|---|---|
| `src/state/guildStore.test.ts` | `mergeGuildView`: personal mới hơn/cũ hơn/bằng; hall khác bang bị bỏ; rời bang ⇒ hall null; vào bang khác ⇒ hall mới; `olderLog` xoá khi đổi bang; `markStale`; huy hiệu; `resendAlreadyDone` |
| `src/state/guildSync.test.ts` | `syncGuildIfStale`: một chuyến bay, không lặp khi lỗi (chờ 30 s) |
| `src/state/guildText.test.ts` | luật chữ 2.2 bản TS khớp ví dụ server |
| `src/state/gameCommands.test.ts` | mọi lệnh bang có trong `COMMAND_RESEND_SAFETY` đúng lớp ở 5.2; gửi lại `createGuild`/`donateGuild` nhận mã "đã xong" (có bước settle) ⇒ thành công, không toast lỗi |
| `src/app/router.test.ts` | `#/guild`, `#/guild/boss`, `#/guild/xyz` → notFound, `#/guild/boss/x` → notFound; `formatRoute` hai chiều |
| `src/api/hub.test.ts` | `guildUpdated` được chuyển tới handler |
| `src/ui/screens/meta/guild/logic.test.ts` | tiến độ mở khoá, thời lượng, "hoạt động", chấm đỏ tab, lý do khoá gia nhập, câu nhật ký (tên `<b>x</b>` giữ nguyên chữ) |
| `…/guild/{hall,members,quests,boss,shop,log}/logic.test.ts`, `…/guild/directory/createDraft.test.ts` | luật hiển thị từng tab (bảng tin 6/7 dòng, 300/301 ký tự, markup giữ nguyên; thứ tự khoá góp quỹ; thao tác theo quyền; lý do khoá đánh boss/mua; nhóm nhật ký theo ngày) và form lập bang |
| `src/ui/screens/meta/i18nKeys.test.ts` | `'guild'` trong `META_PREFIXES` |
| `src/api/mock/guild.test.ts` | lập/vào/góp/nhiệm vụ/đánh/cửa hàng/kick qua mock; `advanceTime` qua 05:00 làm mới bộ đếm; `__tchMock.guild.npc('kickMe')` đẩy view `hall = null` |
| `src/state/compat.test.ts` | catalog thiếu `guild` (server cũ) → báo `catalog.guild` thiếu |

Không có test component dựng DOM cho chữ thuần; bảo đảm bằng mã (node văn bản, không `dangerouslySetInnerHTML`) và các test logic ở trên.

### 7.4 E2E — chung
> Phần e2e mô tả theo nội dung tệp ở thời điểm viết; đang được chỉnh song song nên cần đối chiếu lại.

`playwright.config.ts`: project `desktop` (1440 × 900, bỏ `*.mobile.spec.ts`) và `mobile-360` (360 × 740, `hasTouch`, bỏ `*.desktop.spec.ts`); server API khởi động với `TestClock__Enabled=true`.

Tệp hỗ trợ `e2e/support/guild.ts`:
- `seedGuildReady(minMaterials = GUILD_READY_MATERIALS = 650): Promise<Seeded>` — `seedAccount({ skipTutorial: true })`, `winNextStages(api, 4, true)`, rồi chơi lại `z1s1` bằng auto của server tới khi `materials ≥ minMaterials` (tối đa 30 trận, quá thì ném lỗi).
- `uniqueGuildName()` — `"Hải Âu " + 6 chữ a–z ngẫu nhiên` (13 ký tự, hợp lệ, gần như không trùng giữa các worker).
- `openGuildTab(page, tab)` — bấm `guild-tab-<tab>` và chờ `guild-panel-<tab>`.
- `advanceAllClocks(sessions, ms)` — với từng phiên: `advanceClock(ms)` (tua đồng hồ thử + `session/sync`) rồi `guildSync()`.
- `msUntilNextDailyReset(session)` — `nextDailyResetAt − serverNow + 60 s` từ view bang của phiên.
- `directoryCount(token, name)` — số bang khớp `q` qua `GET /api/guilds`.

`ApiSession` (`e2e/support/api.ts`): trường `guild: GuildView | null` (cập nhật từ `guildUpdated`) + getter `guildView`; `guildSync()`, `createGuild(req)`, `joinGuild(id)`, `donate(tier)`, `raid(requestId?)` (trả `{ requestId, res }`), `claimGuildQuest`, `leaveGuild`, `disbandGuild`, `patchGuild`, `guildMemberAction(action, userId)`, `untilGuild(pred, what, timeoutMs?)`, `advanceClock(ms)`; lệnh bang tự giãn nhịp ≤ 25 / phút.

### 7.5 E2E — kịch bản

**7.5.1 `e2e/guild.desktop.spec.ts`** (project `desktop`, hai context cho A và B; mọi bước kiểm qua UI, API chỉ để chuẩn bị/đối chiếu; giới hạn 900 s):

| # | Bước | Kiểm |
|---|---|---|
| 1 | `a = seedGuildReady()`, `b = seedGuildReady()`; `signInAt(pageA, a.creds, '#/')` | `hub-shortcut-guild` không `data-locked="true"` |
| 2 | A bấm `hub-shortcut-guild` | `screen-guild`; `guild-dir-list` gắn vào DOM (thư mục có thể trống) |
| 3 | A bấm `guild-create-open`, điền `guild-create-name` = `uniqueGuildName()`, chọn `guild-create-emblem-hai_au`, điền `guild-create-motto` "Cùng ra khơi", bấm `guild-create-submit` | `guild-hall` hiện; `guild-name` = tên; URL `#/guild` hoặc `#/guild/hall`; ĐV giảm đúng `createCostMaterials` |
| 4 | `signInAt(pageB, b.creds, '#/guild', 'guild')`; tìm tên; bấm `guild-dir-row-<guildId>`; bấm `guild-join` | `guild-hall`; `guild-member-count` chứa "2/15" |
| 5 | A: tab `members` | trong 10 s `guild-member-<bId>` xuất hiện (đẩy trực tiếp) |
| 6 | B: tab `hall`, `guild-donate-small`, `guild-donate-submit` | `guild-donate-done`; ĐV của B giảm 100; `guild-xp-meter` chứa "10" |
| 7 | B: tab `quests`, `guild-quest-q_donate` `data-state="claimable"`, bấm nhận | `data-state="claimed"`; server: số dư CH ≥ 10 + 10 |
| 8 | A: tab `boss` (ghi `data-hp-left` = h0). B: tab `boss`, bấm `guild-boss-raid` | B: `guild-raid-result` `data-damage` > 0; `guild-boss-raids-left` chứa "2/3". A: trong 10 s `data-hp-left` < h0; server: `hpLeft = h0 − damage` |
| 9 | B: tab `quests`, nhận `q_raid` | `data-state="claimed"` |
| 10 | B: tab `shop`, chọn món rẻ nhất mua được với CH hiện có, `guild-shop-buy`, `guild-confirm-ok` | `guild-shop-points` giảm đúng giá; thẻ chứa "1/<hạn mức>"; ĐV tăng đúng thưởng (món ĐV) |
| 11 | A: tab `members`, chọn B, `guild-member-promote`, `guild-confirm-ok` | `data-role="officer"`; pageB toast "Bạn được phong Phó bang." |
| 12 | A: `guild-member-transfer`, `guild-confirm-ok` | A `officer`, B `leader`; pageB toast "Bạn giờ là Thuyền trưởng bang." |
| 13 | B: tab `members`, chọn A, `guild-member-kick`, `guild-confirm-ok` | pageA: toast "Bạn không còn là thành viên của …", `guild-dir-list`, `guild-cooldown`; chọn lại bang ⇒ `guild-join` `aria-disabled="true"` |
| 14 | B: `guild-disband`, `guild-confirm-ok` | pageB: `guild-dir-list`; thư mục server không còn bang (`directoryCount = 0`) |
| 15 | đóng context B, dispose cả hai `ApiSession` | — |

**7.5.2 `e2e/guild.mobile.spec.ts`** (project `mobile-360`): A lập bang bằng API; B: `signInAt(page, b.creds, '#/')` → `expectTapTarget(hub-shortcut-guild)` → bấm → `expectNoHorizontalScroll` → tìm tên → chạm `guild-dir-row-<id>` → `guild-dir-sheet` hiện → `expectTapTarget(guild-join)` → gia nhập → "2/15" → `expectNoHorizontalScroll(page)` ở **mỗi** tab của `GUILD_TABS` → góp `small` (`expectTapTarget(guild-donate-submit)`) → nhận `q_donate` → `expectTapTarget(guild-boss-raid)` → đánh → `data-damage` > 0 → tab `members` → `guild-leave` + `guild-confirm-ok` → thư mục + `guild-cooldown` chứa `leaveCooldownHours` ("24").

**7.5.3 `e2e/guild-reset.desktop.spec.ts`** (làm mới hằng ngày, đồng hồ e2e theo người + phụ lục 0.B): A lập bang, B gia nhập (API); cả hai đánh đủ 3 lượt, B góp nhỏ (API); UI của B: `guild-boss-raid` `aria-disabled="true"` + `guild-boss-raid-reason` chứa "Hết lượt hôm nay", `guild-donate-done` hiện. `ms = msUntilNextDailyReset(aApi)`; `advanceAllClocks([aApi, bApi], ms)`. Kiểm: `gameDay` của A và B bằng nhau, `raidsUsed` của A = 0; UI của B (nhận view mới qua hub, không tải lại): `guild-donate-small` chọn được, không còn `guild-donate-done`, `guild-boss-raids-left` chứa "3/3", `guild-boss-raid` không khoá. Không cần project tuần tự.

---

## 8. Kế hoạch thực hiện (đã làm)

Tất cả các bước đã làm. Thứ tự đã theo: **(0)** → (A1 → A2 → A3 → A4) song song với (B1 → B2 → B3); hợp đồng mục 4 là ranh giới. Bảng dưới giữ lại để tra tệp.

| Bước | Trạng thái | Nội dung | Tệp chính |
|---|---|---|---|
| (0) Nền tảng thời gian | đã làm | `GameCalendar`, `serverNow`, `ManualTimeProvider` + `CreateClocked()`, `TestClock` + `ITestClockOffsets`, `IGameClock`/`CommandContext.Clock` (0.B), `serverClock` + `useServerNow`, đồng hồ mock | `TramCongHuong.Game/GameCalendar.cs`, `Api/Commands/GameClock.cs`, `CommandRunner.cs`, `src/state/serverClock.ts` |
| A1 Lõi bang | đã làm | content + validator, luật thuần, 9 bảng + migration, Q1–Q3, C1–C11, `PushTo`, hub, mã lỗi, `session/sync`, giới hạn tần suất, blocklist | `Content/Guild.cs`, `Game/Guild{Models,Text,Rules,Economy,Clock}.cs`, `Api/Data/*`, `Api/Guild/*` |
| A2 Nhiệm vụ | đã làm | `BattleFlow.FinishAsync` + upsert bộ đếm, C12 | `Api/Game/BattleEndpoints.cs`, `Api/Guild/GuildProgress.cs` |
| A3 Boss | đã làm | `GuildRaid`, `BattleSetupBuilder.AllyTeam`, C13, C15, gục/spawn/thưởng chờ nhận (thâm niên + trần tuần), `BattleHpCap`, chỉnh `HpPerMember` | `Game/GuildRaid.cs`, `Api/Guild/GuildCommands.cs` |
| A4 Cửa hàng | đã làm | C14, hạn mức tuần, `GuildEconomyTests` | `Api/Guild/GuildCommands.cs`, `Game.Tests/Guild/GuildEconomyTests.cs` |
| B1 Hợp đồng / store / mock | đã làm | kiểu, transport, lệnh, hub, `guildStore`, `guildText`, mock, route | `src/contracts/guild.ts`, `src/state/guild*.ts`, `src/api/mock/guild.ts`, `src/app/route.ts`, `router.ts` |
| B2 Thư mục + lập bang + sảnh phố | đã làm | khung `GuildScene`/`GuildScreen`, khoá, thư mục, hộp thoại lập bang, toà nhà + ô lối tắt, biểu tượng | `guild/{GuildScene,GuildScreen,GuildLocked,GuildEmblem,useGuildController,useGuildHub}.*`, `guild/directory/*`, `hub/HubWorld.tsx`, `hub/HubScreen.tsx` |
| B3 Sảnh 6 tab + e2e | đã làm | sáu tab (thư mục riêng mỗi tab), `panels.ts`, khoá i18n, ba spec e2e | `guild/{hall,members,quests,boss,shop,log}/*`, `e2e/guild*.spec.ts`, `e2e/support/guild.ts` |

### Rủi ro (sau khi làm)
| Rủi ro | Mức | Giảm thiểu đã có |
|---|---|---|
| **Tăng dữ liệu** (nhật ký, lượt đánh, bộ đếm ngày, thưởng chờ nhận, lượt mua) — không có job nền | TB | cắt tỉa cơ hội: nhật ký 200/bang khi chèn + gộp dòng lật trạng thái; lượt đánh > 14 ngày khi boss gục và khi `session/sync` (boss đã gục, 1 lần / 10 phút / bang); bộ đếm/thưởng chờ nhận/lượt mua của user khi `guildSync`/`session/sync` (lô 200); lượt mua tuần cũ khi mua. Người chơi bỏ game để lại dòng cũ — chấp nhận ở v1. |
| **Lạm dụng tên/khẩu hiệu/bảng tin** | Cao | luật ký tự trắng, khoá bỏ dấu chống giả mạo, từ dành riêng, blocklist cấu hình được không cần deploy mã, render chữ thuần, giới hạn 20 lần sửa/phút. Chưa có công cụ kiểm duyệt độc lập (ngoài phạm vi) — cần trước khi mở rộng người chơi. |
| **Spam đẩy hub / làm đầy nhật ký** | TB | xô lệnh chung 30/phút/người, giới hạn đổi vai trò 10 / 10 phút / bang, gộp dòng nhật ký 5 phút. |
| **Dòng nóng** `guilds` (mọi lệnh bang khoá cùng một dòng) | TB | transaction ngắn; mô phỏng boss chạy **ngoài** khoá; ≤ 30 người/bang. Theo dõi thời gian chờ khoá; nếu cần, tách `xp`/`member_count` sang cập nhật nguyên tử. |
| **Giới hạn tần suất và dọn lượt đánh theo tiến trình** | Thấp | `GuildThrottle` và mốc dọn lượt đánh theo bang nằm trong bộ nhớ một tiến trình; chạy nhiều instance thì hạn mức thực tế nhân theo số instance. |
| **Đồng hồ** (biên 05:00; độ lệch e2e theo từng người) | TB | mọi lệnh dùng một `ctx.Now`; `IGameClock.NowFor` cho view/mốc của người khác; tua giờ chỉ khi `TestClock:Enabled` ở Development/Testing; e2e tua mọi tài khoản cùng lượng. |
| **Bẫy EF identity resolution** khi khoá sau khi đã đọc | Cao | quy tắc 3.4 (đọc trước khoá dùng `AsNoTracking`, dòng thành viên luôn không theo dõi); test đua chạy lặp. |
| **`ClearLedgerAsync` khi đặt lại hồ sơ xoá cả dòng sổ của bang** | Thấp | bảng bang là chốt chính; tx id gắn ngày/id dòng nên không trùng lại. |
| **Cân bằng boss** | TB | `HpPerMember` khoá bằng `GuildBossBalanceTests`; đổi đội hình boss, `BattleHpCap` hoặc chỉ số nhân vật phải chạy lại test. |

Cập nhật `docs/DAC-TA-GIAO-DIEN.md` (bảng cảnh 3.13 + route mới) không nằm trong đặc tả này.

---

## Phụ lục A. Khoá i18n mới

### A.1 `locales/vi/content.json`
| Khoá | Tiếng Việt |
|---|---|
| `guildBoss.gb_ham_sat.name` | Pháo Đài Hàm Sắt |
| `guildBoss.gb_ham_sat.desc` | Chiến thuyền bọc thép của bọn cướp cảng, quăng móc xích quét cả một hàng. |
| `guildBoss.gb_san_ho.name` | Rạn San Hô Mẹ |
| `guildBoss.gb_san_ho.desc` | Rạn san hô sống đẻ ra cua con và hút nhựa sống của cả đội. |
| `guildBoss.gb_mat_bao.name` | Mắt Bão Vành Đai |
| `guildBoss.gb_mat_bao.desc` | Lõi bão phóng điện theo cột và dựng cột thu lôi giữa trận. |
| `guildQuest.q_campaign.name` / `.desc` | Ra khơi chiến dịch / Thắng {target} trận chiến dịch trong ngày. |
| `guildQuest.q_arena.name` / `.desc` | Giao hữu đấu trường / Thắng {target} trận đấu trường trong ngày. |
| `guildQuest.q_challenge.name` / `.desc` | Vượt thử thách / Vượt {target} thử thách trong ngày. |
| `guildQuest.q_donate.name` / `.desc` | Góp quỹ bang / Quyên góp cho bang {target} lần trong ngày. |
| `guildQuest.q_raid.name` / `.desc` | Đánh boss bang / Đánh boss bang {target} lần trong ngày. |
| `guildShop.shop_dv_s.name` | Túi Đồng Vàng nhỏ |
| `guildShop.shop_dv_m.name` | Rương Đồng Vàng |
| `guildShop.shop_hl_1.name` | Một tờ Hải Lệnh |
| `guildShop.shop_dv_l.name` | Két Đồng Vàng lớn |
| `guildShop.shop_hl_2.name` | Hai tờ Hải Lệnh |
| `guildEmblem.neo.name` … | `neo` Mỏ neo · `la_ban` La bàn · `buom` Cánh buồm · `hai_au` Hải âu · `song` Ngọn sóng · `sao_bien` Sao biển · `ca_voi` Cá voi · `hai_dang` Hải đăng · `banh_lai` Bánh lái · `bach_tuoc` Bạch tuộc · `vo_oc` Vỏ ốc · `mai_cheo` Mái chèo bắt chéo |

### A.2 `locales/vi/common.json`
| Khoá | Tiếng Việt |
|---|---|
| `nav.guild` | Bang Hội |
| `error.guildNameInvalid` | Tên bang chưa hợp lệ. |
| `error.guildTextInvalid` | Nội dung quá dài hoặc không được phép. |
| `error.notEnoughContribution` | Không đủ Điểm Cống Hiến. |
| `error.guildForbidden` | Bạn không có quyền làm việc này. |
| `error.guildShopLocked` | Bang chưa đủ cấp để mở món này. |
| `error.guildNameTaken` | Tên bang đã có người dùng. |
| `error.guildAlreadyMember` | Bạn đang ở trong một bang. |
| `error.guildNotMember` | Bạn không còn ở trong bang này. |
| `error.guildFull` | Bang đã đủ người. |
| `error.guildClosed` | Bang đang đóng cửa với thành viên mới. |
| `error.guildJoinCooldown` | Bạn vừa rời bang — hãy chờ hết thời gian chờ. |
| `error.guildLeaderMustTransfer` | Thuyền trưởng bang phải trao quyền trước khi rời bang. |
| `error.guildOfficerLimit` | Bang đã đủ Phó bang. |
| `error.guildDonationLimit` | Hôm nay bạn đã góp quỹ rồi. |
| `error.guildQuestIncomplete` | Nhiệm vụ chưa hoàn thành. |
| `error.guildQuestClaimed` | Thưởng nhiệm vụ này đã nhận. |
| `error.guildRaidLimit` | Bạn đã hết lượt đánh boss hôm nay. |
| `error.guildBossChanged` | Boss vừa bị hạ — hãy đánh boss mới. |
| `error.guildShopLimit` | Món này đã hết lượt đổi tuần này. |
| `error.guildClaimGone` | Phần thưởng đã nhận hoặc đã hết hạn. |

### A.3 `locales/vi/meta.json`
| Khoá | Tiếng Việt |
|---|---|
| `guild.title` | Bang Hội |
| `guild.loading` | Đang mở sổ bang… |
| `guild.wallet` | Điểm Cống Hiến: {n} |
| `guild.locked.title` | Bang Hội chưa mở |
| `guild.locked.text` | Hạ boss khu đầu tiên để lập hoặc gia nhập bang. |
| `guild.locked.progress` | {x}/{y} màn |
| `guild.locked.go` | Tới màn {code} |
| `guild.dir.title` | Các bang trên bến |
| `guild.dir.search.label` | Tìm bang theo tên |
| `guild.dir.search.placeholder` | Nhập tên bang… |
| `guild.dir.search.submit` | Tìm |
| `guild.dir.onlyOpen` | Chỉ bang đang nhận người |
| `guild.dir.list` | Danh sách bang |
| `guild.dir.empty.title` | Chưa thấy bang nào |
| `guild.dir.empty.text` | Thử tên khác, hoặc tự lập một bang mới. |
| `guild.dir.error` | Chưa tải được danh sách bang. |
| `guild.dir.more` | Xem thêm |
| `guild.dir.level` | Cấp {level} |
| `guild.dir.members` | {n}/{max} thành viên |
| `guild.dir.open` | Đang nhận người |
| `guild.dir.closed` | Đóng cửa |
| `guild.dir.full` | Đã đủ người |
| `guild.dir.leader` | Thuyền trưởng bang: {name} |
| `guild.dir.officers` | Phó bang: {names} |
| `guild.dir.noOfficers` | Chưa có Phó bang |
| `guild.dir.created` | Lập ngày {date} |
| `guild.dir.boss` | Boss đang săn: bậc {tier} |
| `guild.dir.none` | Chọn một bang để xem chi tiết. |
| `guild.dir.join` | Gia nhập {name} |
| `guild.dir.joinBlocked.closed` | Bang đang đóng cửa với thành viên mới. |
| `guild.dir.joinBlocked.full` | Bang đã đủ {max} người. |
| `guild.dir.joinBlocked.cooldown` | Bạn vừa rời bang — có thể gia nhập lại sau {time}. |
| `guild.dir.create` | Lập bang mới |
| `guild.dir.joined` | Đã gia nhập {name}! |
| `guild.create.title` | Lập bang mới |
| `guild.create.name` | Tên bang |
| `guild.create.nameHint` | {min}–{max} ký tự: chữ (có dấu), số và khoảng trắng. |
| `guild.create.counter` | {n}/{max} |
| `guild.create.emblem` | Huy hiệu |
| `guild.create.motto` | Khẩu hiệu (không bắt buộc) |
| `guild.create.textNote` | Tên, khẩu hiệu và bảng tin hiển thị cho người chơi khác. Hãy giữ lời lẽ lịch sự. |
| `guild.create.cost` | Phí lập bang: {cost} Đồng Vàng · đang có {have} |
| `guild.create.short` | Còn thiếu {n} Đồng Vàng. |
| `guild.create.submit` | Lập bang |
| `guild.create.ok` | Đã lập bang {name}! |
| `guild.create.error.length` | Tên bang cần {min}–{max} ký tự. |
| `guild.create.error.chars` | Tên bang chỉ gồm chữ cái tiếng Việt, số và khoảng trắng. |
| `guild.create.error.reserved` | Tên này dành riêng cho hệ thống. Hãy chọn tên khác. |
| `guild.create.error.blocked` | Tên này không được phép. Hãy chọn tên khác. |
| `guild.create.error.taken` | Tên bang đã có người dùng (không phân biệt dấu và hoa thường). |
| `guild.tabs.label` | Khu vực của bang |
| `guild.tab.hall` | Sảnh bang |
| `guild.tab.members` | Thành viên |
| `guild.tab.quests` | Nhiệm vụ |
| `guild.tab.boss` | Boss bang |
| `guild.tab.shop` | Cửa hàng |
| `guild.tab.log` | Nhật ký |
| `guild.role.leader` | Thuyền trưởng bang |
| `guild.role.officer` | Phó bang |
| `guild.role.member` | Thành viên |
| `guild.hall.xp` | Kinh nghiệm bang {xp}/{next} |
| `guild.hall.xpMax` | Kinh nghiệm bang {xp} · cấp tối đa |
| `guild.notice.title` | Bảng tin |
| `guild.notice.empty` | Chưa có tin nào được ghim. |
| `guild.notice.edited` | Sửa bởi {name} · {time} |
| `guild.notice.edit` | Sửa bảng tin |
| `guild.notice.label` | Nội dung bảng tin |
| `guild.notice.counter` | {n}/{max} ký tự · tối đa {lines} dòng |
| `guild.notice.save` | Ghim bảng tin |
| `guild.notice.saved` | Đã cập nhật bảng tin. |
| `guild.donate.title` | Góp quỹ bang |
| `guild.donate.tier.small` | Túi nhỏ |
| `guild.donate.tier.medium` | Hòm vừa |
| `guild.donate.tier.large` | Rương lớn |
| `guild.donate.cost` | {n} Đồng Vàng |
| `guild.donate.gain` | +{xp} kinh nghiệm bang · +{ch} Điểm Cống Hiến |
| `guild.donate.short` | Thiếu {n} Đồng Vàng |
| `guild.donate.submit` | Quyên góp |
| `guild.donate.done` | Hôm nay bạn đã góp {tier}. Quay lại sau {time}. |
| `guild.donate.ok` | Đã góp quỹ: +{ch} Điểm Cống Hiến. |
| `guild.today.title` | Hôm nay |
| `guild.today.wallet` | Điểm Cống Hiến của bạn |
| `guild.today.raids` | Lượt đánh boss: còn {n}/{max} |
| `guild.today.quests` | Nhiệm vụ chờ nhận: {n} |
| `guild.today.guild` | Cả bang hôm nay: {donations} lượt góp · {raids} lượt đánh boss · {damage} sát thương |
| `guild.today.reset` | Làm mới sau {time} |
| `guild.today.goBoss` | Tới Boss bang |
| `guild.today.goQuests` | Tới Nhiệm vụ |
| `guild.time.hm` | {h} giờ {m} phút |
| `guild.time.m` | {m} phút |
| `guild.time.d` | {d} ngày {h} giờ |
| `guild.members.title` | Thành viên ({n}/{max}) |
| `guild.members.col.name` | Tên |
| `guild.members.col.role` | Vai trò |
| `guild.members.col.contribution` | Cống hiến |
| `guild.members.col.today` | Hôm nay |
| `guild.members.col.active` | Hoạt động |
| `guild.members.you` | Bạn |
| `guild.members.raids` | {n}/{max} lượt boss |
| `guild.members.donated` | Đã góp |
| `guild.members.active.now` | Vừa xong |
| `guild.members.active.minutes` | {n} phút trước |
| `guild.members.active.hours` | {n} giờ trước |
| `guild.members.active.days` | {n} ngày trước |
| `guild.members.promote` | Phong Phó bang |
| `guild.members.demote` | Thôi chức Phó bang |
| `guild.members.kick` | Mời rời bang |
| `guild.members.transfer` | Trao quyền Thuyền trưởng |
| `guild.members.confirm.promote` | Phong {name} làm Phó bang? |
| `guild.members.confirm.demote` | Đưa {name} về Thành viên? |
| `guild.members.confirm.kick` | Mời {name} rời bang? Họ có thể gia nhập bang khác sau {hours} giờ. |
| `guild.members.confirm.transfer` | Trao quyền Thuyền trưởng bang cho {name}? Bạn sẽ trở thành Phó bang (hoặc Thành viên nếu đã đủ Phó bang). |
| `guild.members.officerLimit` | Đã đủ {n} Phó bang. |
| `guild.open.label` | Nhận thành viên mới |
| `guild.open.on` | Đang mở |
| `guild.open.off` | Đang đóng |
| `guild.leave` | Rời bang |
| `guild.leave.confirm` | Rời {name}? Bạn giữ Điểm Cống Hiến nhưng phải chờ {hours} giờ mới gia nhập được bang khác. |
| `guild.leave.leaderBlocked` | Thuyền trưởng phải trao quyền cho người khác trước khi rời bang. |
| `guild.disband` | Giải tán bang |
| `guild.disband.confirm` | Giải tán {name}? Bang sẽ bị xoá vĩnh viễn và không khôi phục được. |
| `guild.left` | Bạn đã rời bang. |
| `guild.toast.removed` | Bạn không còn là thành viên của {name}. |
| `guild.toast.promoted` | Bạn được phong Phó bang. |
| `guild.toast.demoted` | Bạn đã trở lại làm Thành viên. |
| `guild.toast.leader` | Bạn giờ là Thuyền trưởng bang. |
| `guild.toast.levelUp` | Bang lên cấp {level}! |
| `guild.quests.title` | Nhiệm vụ hằng ngày |
| `guild.quests.reset` | Làm mới sau {time} |
| `guild.quests.note` | Chỉ tính các trận thắng từ khi bạn ở trong bang, theo ngày game (làm mới lúc 05:00). |
| `guild.quests.progress` | {n}/{target} |
| `guild.quests.reward` | +{ch} Điểm Cống Hiến · +{xp} kinh nghiệm bang |
| `guild.quests.claim` | Nhận |
| `guild.quests.claimed` | Đã nhận |
| `guild.quests.inProgress` | Đang làm |
| `guild.quests.ok` | +{ch} Điểm Cống Hiến |
| `guild.boss.tier` | Bậc {tier} |
| `guild.boss.cycle` | Lần săn thứ {n} |
| `guild.boss.hp` | {left}/{max} máu |
| `guild.boss.raidsLeft` | Còn {n}/{max} lượt hôm nay |
| `guild.boss.team` | Đội ra trận (đội chiến dịch) |
| `guild.boss.editTeam` | Sửa đội chiến dịch |
| `guild.boss.auto` | Trận đánh tự động trên máy chủ: hai bên do máy điều khiển. |
| `guild.boss.raid` | Ra khơi đánh boss |
| `guild.boss.raidBusy` | Đang giao chiến… |
| `guild.boss.noRaids` | Hết lượt hôm nay — làm mới sau {time}. |
| `guild.boss.needTeam` | Cần đội chiến dịch hợp lệ để đánh boss. |
| `guild.boss.changed` | Boss vừa bị hạ — hãy đánh boss mới. |
| `guild.boss.killNote` | Ai đã đánh boss này và còn trong bang khi boss gục sẽ nhận thưởng. |
| `guild.boss.result.title` | Lượt đánh vừa rồi |
| `guild.boss.result.damage` | Sát thương: {n} |
| `guild.boss.result.outcome.victory` | Hạ toàn bộ đội địch |
| `guild.boss.result.outcome.defeat` | Đội ta rút lui |
| `guild.boss.result.outcome.draw` | Hết giờ |
| `guild.boss.result.rounds` | {n} vòng |
| `guild.boss.result.reward` | +{ch} Điểm Cống Hiến |
| `guild.boss.result.kill` | Đòn kết liễu! Boss đã gục. |
| `guild.boss.result.none` | Bạn chưa đánh boss hôm nay. |
| `guild.boss.ranking.title` | Bảng sát thương hôm nay |
| `guild.boss.ranking.row` | {damage} · {raids} lượt |
| `guild.boss.ranking.empty` | Chưa ai ra khơi hôm nay. |
| `guild.boss.ranking.you` | Hạng của bạn: {rank} |
| `guild.boss.lastDefeated` | Lần trước: {boss} bậc {tier} gục dưới tay {name}. |
| `guild.claim.title` | Thưởng chờ nhận |
| `guild.claim.item` | {boss} bậc {tier} — {guild} |
| `guild.claim.expires` | Hết hạn sau {time} |
| `guild.claim.button` | Nhận |
| `guild.claim.ok` | Đã nhận thưởng hạ boss. |
| `guild.shop.title` | Cửa hàng bang |
| `guild.shop.points` | Điểm Cống Hiến: {n} |
| `guild.shop.reset` | Hạn mức làm mới sau {time} |
| `guild.shop.cost` | {n} Điểm Cống Hiến |
| `guild.shop.limit` | Đã đổi {n}/{max} tuần này |
| `guild.shop.lockedLevel` | Cần bang cấp {level} |
| `guild.shop.soldOut` | Hết lượt tuần này |
| `guild.shop.short` | Thiếu {n} Điểm Cống Hiến |
| `guild.shop.select` | Chọn một món để xem chi tiết. |
| `guild.shop.buy` | Đổi |
| `guild.shop.confirm` | Đổi {cost} Điểm Cống Hiến lấy {item}? |
| `guild.shop.ok` | Đã nhận {item}. |
| `guild.log.title` | Nhật ký bang |
| `guild.log.empty` | Chưa có sự kiện nào. |
| `guild.log.more` | Xem cũ hơn |
| `guild.log.kind.created` | {actor} lập bang. |
| `guild.log.kind.joined` | {actor} gia nhập bang. |
| `guild.log.kind.left` | {actor} rời bang. |
| `guild.log.kind.kicked` | {actor} mời {target} rời bang. |
| `guild.log.kind.promoted` | {actor} phong {target} làm Phó bang. |
| `guild.log.kind.demoted` | {actor} đưa {target} về Thành viên. |
| `guild.log.kind.leaderTransferred` | {actor} trao quyền Thuyền trưởng cho {target}. |
| `guild.log.kind.noticeEdited` | {actor} sửa bảng tin. |
| `guild.log.kind.settingsChanged` | {actor} đổi thiết lập bang. |
| `guild.log.kind.donated` | {actor} góp {tier} cho quỹ bang. |
| `guild.log.kind.levelUp` | Bang lên cấp {level}! |
| `guild.log.kind.bossDefeated` | {boss} bậc {tier} gục — đòn cuối của {actor}. |
| `guild.log.kind.bossSpawned` | {boss} bậc {tier} xuất hiện. |
| `hub.status.guild` | {name} · cấp {level} |
| `hub.status.guildNone` | Chưa vào bang nào |
| `hub.shortcut.guild` | Bang Hội |
| `hub.shortcut.guildBadge` | {n} việc chờ ở bang |
| `hub.shortcut.guildLocked` | Bang Hội chưa mở |

Khoá thêm khi làm (cùng tệp):

| Khoá | Tiếng Việt |
|---|---|
| `guild.boss.escorts` | Hộ vệ |
| `guild.boss.fell` | {boss} đã gục! |
| `guild.boss.inFlight` | Đội ta đang giao chiến với {boss}… |
| `guild.boss.lair` | Hang ổ của {boss} |
| `guild.boss.myDamage` | Sát thương của bạn hôm nay: {n} |
| `guild.boss.rank` | Hạng {rank} |
| `guild.boss.shared` | Máu chung của cả bang |
| `guild.boss.teamEmpty` | Chưa có thuỷ thủ nào trong đội chiến dịch. |
| `guild.boss.teamPower` | Sức mạnh đội: {n} |
| `guild.create.error.motto` | Khẩu hiệu tối đa {max} ký tự. |
| `guild.create.error.mottoBlocked` | Khẩu hiệu này không được phép. Hãy viết lại. |
| `guild.create.preview` | Tên hiển thị: {name} |
| `guild.dir.loading` | Đang mở danh sách bang… |
| `guild.disband.done` | Đã giải tán {name}. |
| `guild.donate.balance` | Bạn đang có {n} Đồng Vàng |
| `guild.donate.tiers` | Mức góp |
| `guild.frame.error` | Chưa mở được sổ bang. |
| `guild.frame.errorHint` | Kiểm tra kết nối rồi thử lại. |
| `guild.log.day.yesterday` | Hôm qua |
| `guild.log.moreFailed` | Chưa tải được nhật ký cũ. |
| `guild.members.detail.title` | Chi tiết thành viên |
| `guild.members.done.demote` | Đã đưa {name} về Thành viên. |
| `guild.members.done.kick` | Đã mời {name} rời bang. |
| `guild.members.done.promote` | Đã phong {name} làm Phó bang. |
| `guild.members.done.transfer` | Đã trao quyền Thuyền trưởng cho {name}. |
| `guild.members.joined` | Vào bang {time} |
| `guild.members.leaderAlone` | Bạn là thành viên duy nhất — chỉ có thể giải tán bang. |
| `guild.members.list` | Danh sách thành viên |
| `guild.members.manage` | Quản lý bang |
| `guild.members.notDonated` | Chưa góp |
| `guild.members.reason.none` | Bạn không có thao tác nào với người này. |
| `guild.members.reason.self` | Đây là bạn. |
| `guild.motto.empty` | Chưa có khẩu hiệu. |
| `guild.notice.error.length` | Bảng tin tối đa {max} ký tự. |
| `guild.notice.error.lines` | Bảng tin tối đa {lines} dòng. |
| `guild.quests.allDone` | Xong hết nhiệm vụ hôm nay! |
| `guild.quests.allDoneHint` | Nhiệm vụ mới sau {time}. |
| `guild.quests.error` | Chưa nhận được thưởng nhiệm vụ. |
| `guild.quests.go.q_arena` | Tới Đấu trường |
| `guild.quests.go.q_campaign` | Tới Chiến dịch |
| `guild.quests.go.q_challenge` | Tới Thử thách |
| `guild.quests.go.q_donate` | Tới Sảnh bang |
| `guild.quests.go.q_raid` | Tới Boss bang |
| `guild.quests.pending` | Đang chờ nhận: +{ch} Điểm Cống Hiến · +{xp} kinh nghiệm bang |
| `guild.quests.summary` | Đã nhận {n}/{max} nhiệm vụ hôm nay |
| `guild.settings.leaderOnly` | Chỉ Thuyền trưởng bang đổi được khẩu hiệu và huy hiệu. |
| `guild.settings.open` | Thiết lập bang |
| `guild.settings.save` | Lưu thiết lập |
| `guild.settings.saved` | Đã lưu thiết lập bang. |
| `guild.settings.title` | Thiết lập bang |
| `guild.shop.afterBuy` | Đã đổi {item}. Còn {n} Điểm Cống Hiến. |
| `guild.shop.confirmTitle` | Đổi vật phẩm |
| `guild.shop.contents` | Nhận được |
| `guild.shop.have` | Bạn đang có: {items} |
| `guild.shop.remaining` | Còn lại {n} lượt đổi tuần này |

Khoá có sẵn được dùng lại: `hub.stage.b.guild`, `common.retry`, `common.cancel`, `common.close`, `common.backToHub`, `common.confirm`, `meta.unlock.stage`, `meta.unlock.boss`, `error.locked`, `error.notEnoughMaterials`, `error.formationInvalid`. `hub.stage.closed` chỉ còn dùng cho lối vào Bang Hội khi server chưa có `catalog.guild` (`useGuildHubModel`).

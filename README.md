# Băng Sóng Bạc

Game web RPG đội hình chiến thuật theo lượt, chủ đề hải tặc **nguyên bản**. Người chơi là thuyền trưởng tàu Sóng Bạc,
gom thuỷ thủ và đưa họ qua ba vùng biển (3 khu × 4 màn, mỗi khu một boss) để thắp lại các ngọn hải đăng của quần đảo
Triều Gãy. Ngoài chiến dịch còn có hướng dẫn tương tác, chiêu mộ thuỷ thủ, nâng cấp, thử thách sống sót/bảo vệ, đấu
băng đối thủ (3v3 với bot), **Trạm Tiếp Tế** (Đồng Vàng tự tích luỹ theo giờ + rương hằng ngày,
[docs/DAC-TA-TRAM-TIEP-TE.md](docs/DAC-TA-TRAM-TIEP-TE.md)), **Bang Hội** (lập/gia nhập bang, góp quỹ, nhiệm vụ, boss
chung, cửa hàng, nhật ký giữa nhiều người chơi thật, [docs/DAC-TA-BANG-HOI.md](docs/DAC-TA-BANG-HOI.md)) và tổng kết.
Toàn bộ chữ trong game là tiếng Việt có dấu.

> **Tên nội bộ còn mang chủ đề cũ.** Game ban đầu là "Trạm Cộng Hưởng" (thành phố nổi, lưới điện) và vừa được đổi
> sang chủ đề hải tặc — **chỉ đổi chữ hiển thị** trong `locales/vi/*.json`, `index.html` và chuỗi dự phòng của chế độ
> giả. Vì vậy namespace .NET `TramCongHuong.*`, gói npm `tram-cong-huong`, DB `tram_cong_huong`, khoá localStorage
> `tch.*`, ID nội dung (`de_chan`, `kep_neo`, `z1s1`…), khoá i18n, tag (`charger`, `wall`…) và `data-testid` đều giữ
> tên cũ có chủ đích. Ví dụ: `de_chan` hiển thị là "Trụ Buồm", "Điện Lưới" trong chú thích mã là "Sĩ Khí" trên giao
> diện, "Vật Liệu"/"Thẻ Điều Phối" là "Đồng Vàng"/"Hải Lệnh", "hợp đồng" là "giấy chiêu mộ".

## Điểm lệch so với `PROMPT-CLAUDE.md`

`PROMPT-CLAUDE.md` là yêu cầu gốc; người dùng đã đổi yêu cầu giữa chừng nên bản bàn giao **khác** prompt ở các điểm sau:

| Prompt gốc | Thực tế trong repo |
|---|---|
| Bản offline một người, engine TypeScript thuần chạy trong trình duyệt | Server **.NET 10** nắm toàn quyền (luật trận, AI, thưởng, hồ sơ). Client không có engine. |
| Lưu hồ sơ bằng localStorage | Hồ sơ lưu trong **PostgreSQL** theo tài khoản (đăng ký/đăng nhập JWT). localStorage chỉ giữ token và tuỳ chọn thiết bị. |
| Chủ đề "Trạm Cộng Hưởng", art "bản đồ trạm năng lượng" | Chữ đã đổi sang hải tặc "Băng Sóng Bạc"; chân dung và favicon đã vẽ lại theo hàng hải. Giao diện đã chuyển sang hệ thiết kế hàng hải (nền biển sâu `#102B33`, nút đồng, ngọc cho trạng thái chọn, san hô cho cảnh báo; lưới 12 cột, mốc kiểm 1440 × 900 và 360 px). |
| Luồng "Roger → chọn phe → Akainu/Shirohige", chân dung One Piece tạm | **Làm phần chức năng bằng nhân vật nguyên bản:** Lão Đăng dẫn phần chung → chọn Hải quân hoặc Hải tặc → Hạm trưởng Thạch Vi hoặc Thuyền trưởng Gió Nồm tiếp quản; phe và mốc lưu trong hồ sơ (schema v3). **Không dùng** tên, nhân vật hay ảnh One Piece: chân dung là bộ SVG nguyên bản, bảng ảnh thay thế `src/ui/art/portraitImages.ts` để rỗng. |
| Vitest cho engine | Engine/luật được kiểm bằng xUnit phía server; Vitest kiểm logic client. |

Đặc tả giao diện (token, bố cục từng màn, trạng thái, thứ tự focus) nằm ở [docs/DAC-TA-GIAO-DIEN.md](docs/DAC-TA-GIAO-DIEN.md).

**Chế độ cửa sổ game.** Trên viewport ngang (`(min-aspect-ratio: 4/3) and (min-width: 768px) and (min-height: 540px)`,
`STAGE_QUERY` trong `src/ui/stage/useStageMode.ts`), **toàn bộ** giao diện dựng trong một "sân khấu"
(`src/ui/stage/Stage.tsx`): hộp thiết kế rộng 1600 px, cao 900–1000 px (tỉ lệ kẹp giữa 16:9 và 16:10), căn giữa và co
giãn nguyên khối bằng CSS `transform`, có dải đen khi tỉ lệ màn hình nằm ngoài khoảng đó. Trong sân khấu **mọi route là
một cảnh game dựng riêng** theo chất liệu hàng hải (giấy hải đồ, nét mực, khung truyện tranh nhiều lớp, biển sâu, vải
buồm sáng, đồng thau, nhấn san hô), không có thanh trên/điều hướng của `Shell`:

- Bảng cảnh ở `src/app/App.tsx`: `SCENES` (route → cảnh: `HubScene`, `CampaignScene`, `RosterScene` cho cả
  `#/roster` và `#/roster/<id>`, `FormationScene`, `BattleScene`, `ResultScene`, `ContractsScene`, `ArenaScene`,
  `IntroScene`, `EndingScene`, `SettingsScene`, `DrillScene`, `SupplyScene`, `GuildScene`, `NotFoundScene`) và
  `PRE_AUTH_SCENES` (`LoginScene`, `SplashScene`).
- Điều hướng: sảnh Bến cảng là một phố cảng có các toà nhà (Quán Chiêu Mộ, Bảng Thử Thách, Đấu trường, Bảng Xếp Hạng,
  Bến Tàu, Trạm Tiếp Tế, Bang Hội, Thao trường Hải quân cho phe Hải quân) cùng các ô Bố trí đội / Thuỷ thủ đoàn / Hải đồ;
  bấm chân dung trên thẻ người chơi để chọn nhân vật đi dạo sảnh (lưu theo tài khoản trong localStorage của trình
  duyệt); mỗi cảnh quay về bằng nút `scene-back` hoặc `nav-hub`.
- Khung chung `SceneFrame` (tiêu đề `<h1>` trái trên; cụm `SceneHud` bên phải: tài nguyên, tắt tiếng, Cài đặt, về bến
  cảng, quay lại), nền `StageBackdrop` và bộ kit dùng chung (`kit.tsx`, `kitExtra.tsx`: tab, popover, khung nhân vật,
  huy hiệu, biển khoá; `stage.css`, `stage-kit.css`) trong `src/ui/stage/`, theo một bộ quy tắc nhà (đặc tả giao diện 2.13).
- Mỗi màn có **một controller** dùng chung (`use*Controller`); cảnh (`*Scene`) và màn đáp ứng (`*Screen`) là hai cách vẽ.

Khi viewport không khớp (dọc, gần vuông, thấp, hoặc < 768 px), mọi màn chạy như web đáp ứng bình thường trong `Shell`.
Đổi chế độ giữa chừng dựng lại màn; chỉ những gì controller giữ ngoài React (bản nháp đăng nhập, bản chụp trước trận,
bộ lọc/cuộn Thuỷ thủ đoàn, tab Chiêu mộ…) còn lại. Lớp trang (`StagePage`, `.stage-page`, plugin PostCSS
`scripts/postcss-stage-desktop.ts`) vẫn còn làm đường dự phòng cho route chưa có cảnh: nó dựng `Shell` + màn đáp ứng ở
bố cục desktop bên trong sân khấu. Chi tiết: mục 2.12 và 3.11–3.13 của đặc tả giao diện.

## Yêu cầu môi trường

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | `^22.12.0`, `^24` hoặc `>=26` | Ràng buộc chặt nhất là `engines` của Vitest 5 (Vite 8 cần `^20.19 \|\| >=22.12`). Đã thấy chạy trên Node 26.8 / npm 11.19. |
| npm | đi kèm Node | Có `package-lock.json`. |
| .NET SDK | 10.x | `server/Directory.Build.props` đặt `net10.0`. |
| Docker | bản có `docker compose` | Chạy PostgreSQL 17 cho dev/E2E; test API dùng Testcontainers. |
| Trình duyệt Playwright | Chromium | Lần đầu chạy E2E: `npx playwright install chromium`. |

Cổng dùng:

| Cổng | Dịch vụ | Cấu hình ở |
|---|---|---|
| 5442 | PostgreSQL (chỉ bind `127.0.0.1`) | `docker-compose.yml` |
| 5080 | API .NET (`http://localhost:5080`) | `server/src/TramCongHuong.Api/Properties/launchSettings.json` |
| 5173 | Vite dev | `vite.config.ts` (`strictPort: false` — cổng bận thì Vite tự lấy cổng kế tiếp, xem dòng log) |
| 4173 | `vite preview` (E2E dùng cổng này) | `vite.config.ts` (`strictPort: true`) |

Vite dev và preview proxy `/api` và `/hubs` (WebSocket) tới `TCH_API_URL`, mặc định `http://localhost:5080`.

## Chạy nhanh

Cách chính — một lệnh khởi động cả stack (kiểm công cụ, bật CSDL và chờ healthy, `npm install` khi cần, rồi chạy API + Vite):

```bash
./run.sh                      # macOS / Linux
.\run.ps1                     # Windows (nếu bị chặn: powershell -ExecutionPolicy Bypass -File .\run.ps1)
```

- `--client-only`: chỉ chạy Vite (không cần Docker/.NET); xem chế độ giả ở `http://localhost:5173/?mock=1`.
- `--stop`: dừng container CSDL (giữ dữ liệu).
- Tham số khác được chuyển cho Vite. Cổng 5080 đang bận, hoặc dự án đang có sẵn một phiên Vite dev (Vite 8 không cho chạy hai phiên cùng lúc), thì script báo lỗi ngay và không tự tắt tiến trình nào.

Hoặc làm từng bước thủ công:

```bash
docker compose up -d          # PostgreSQL 17 ở 127.0.0.1:5442 (DB tram_cong_huong, user/mật khẩu dev trong docker-compose.yml)
npm install
npm run dev                   # server .NET + Vite cùng lúc
```

`npm run dev` chạy `scripts/dev.mjs`:
- chạy `dotnet run --project server/src/TramCongHuong.Api` (môi trường Development, cổng 5080; migration EF Core tự áp lúc khởi động) và Vite cùng lúc, log có tiền tố `[server]` / `[client]`;
- nếu không có `dotnet` hoặc server dừng, in cảnh báo và **vẫn giữ Vite chạy**;
- `npm run dev -- --client-only` bỏ qua server; các tham số khác được chuyển cho Vite;
- Ctrl+C tắt cả hai.

Khi server khởi động, migration EF Core tạo/cập nhật bảng (gồm các bảng Bang Hội); hồ sơ cũ được nâng lên schema v4
(khối Trạm Tiếp Tế) khi đọc. Client mới hơn server đang chạy (thiếu khối dữ liệu hoặc phiên bản hồ sơ khác) hiện
**cửa sổ không tương thích** thay vì vào game: khởi động lại server (bản mới) rồi bấm "Thử lại"; nếu server mới hơn
client thì tải lại trang (đặc tả giao diện 3.14).

Mở địa chỉ Vite in ra (thường `http://localhost:5173`). **Tài khoản**: tạo ngay ở màn đăng nhập (nút chuyển sang
"đăng ký"); tên 3–20 ký tự `[A-Za-z0-9_]`, mật khẩu tối thiểu 8 ký tự. Không có tài khoản mẫu.

Chạy riêng từng phần:

```bash
cd server && dotnet run --project src/TramCongHuong.Api   # API; kiểm tra: GET http://localhost:5080/api/health → {"ok":true}
npm run dev:client                                         # chỉ Vite (cần API đang chạy, hoặc dùng chế độ giả)
```

Bản production của client:

```bash
npm run build      # tsc --noEmit rồi vite build → dist/ (index.html, favicon.svg, assets/*.js + *.css)
npm run preview    # phục vụ dist/ ở cổng 4173, proxy /api và /hubs tới API
```

`vite.config.ts` nạp plugin PostCSS `scripts/postcss-stage-desktop.ts` (`css.postcss.plugins`) cho mọi CSS của client,
cả khi dev lẫn build; plugin dùng gói `postcss` (devDependency) và có thể dừng build bằng lỗi hoặc in cảnh báo
`postcss-stage-desktop: …` khi một `@media` theo bề rộng viết sai quy ước (đặc tả giao diện, mục 3.12).

`dist/` chỉ là tệp tĩnh; server .NET **không** phục vụ `dist/`. Khi triển khai cần một web server/reverse proxy phục
vụ `dist/` và chuyển `/api` + `/hubs` (có WebSocket) tới API. Repo chưa có cấu hình triển khai (Dockerfile, nginx…).

### Chế độ giả (`?mock=1`, chỉ khi dev)

`npm run dev:client` rồi mở `http://localhost:5173/?mock=1` — không cần server/DB. Một "server giả" chạy trong trình
duyệt (`src/api/mock/`), giữ trạng thái trong bộ nhớ + `sessionStorage` khoá `tch.mock`, tự đăng nhập (thêm
`&autologin=0` để thấy màn đăng nhập). Chỉ nạp khi `import.meta.env.DEV` và URL có `mock` (`src/main.tsx`), nên không
có trong bản build.

- `scenario=fresh|mid|late|complete|battle` — hồ sơ mới / giữa chiến dịch / cuối / đã xong / đang đánh boss z3s4
  (mở `#/battle`). Ví dụ: `http://localhost:5173/?mock=1&scenario=battle#/battle`.
- `latency=<ms>` (mặc định 120), `fail=<n>` (cứ n lệnh thì một lệnh lỗi mạng, để thử nút "Thử lại").
- Console dev: `__tchMock.dropConnection(ms)`, `__tchMock.expireSession()`.

**Mô phỏng trận trong chế độ giả là xấp xỉ đồ chơi, không phải luật thật** — chỉ dùng để xem giao diện.

### Màn thử `#/drill` (Thao trường Hải quân)

Màn thử riêng cho bộ hoạt ảnh 2D của Akainu (đứng thở, chạy, đánh thường, kỹ năng dung nham): `src/ui/screens/meta/drill/`.
Mở bằng toà nhà "Thao trường Hải quân" ở sảnh (chỉ hiện khi hồ sơ thuộc phe Hải quân) hoặc gõ thẳng `#/drill` — hồ sơ nào đã đăng nhập cũng
vào được. Có công tắc "Lớp dung nham" và "Nền tương phản" để soi viền alpha. Xem nhanh bằng mock:
`http://localhost:5173/?mock=1#/drill`. E2E: `e2e/drill.spec.ts`.

## Kiểm thử

| Lệnh | Bộ | Bao phủ |
|---|---|---|
| `npm run typecheck` | `tsc --noEmit` (TypeScript strict) | `src/`, `tests/`, `e2e/`, `vite.config.ts` (kéo theo `scripts/postcss-stage-desktop.ts`), `playwright.config.ts` |
| `npm test` | Vitest (môi trường `node`, `src/**/*.test.ts` và `tests/**/*.test.ts`) | Logic client: HTTP/hub transport, các store (auth, battle, prefs, lệnh, phát diễn biến), router, i18n (mọi khoá `t('…')` tĩnh phải tồn tại), âm thanh, chân dung SVG, chế độ giả, logic thuần của màn trận và các màn ngoài trận, số đo sân khấu (`useStageMetrics.test.ts`); plugin PostCSS của cửa sổ game (`tests/postcss-stage-desktop.test.ts`). Không render component trong DOM. |
| `cd server && dotnet test` | xUnit, 4 dự án trong `server/TramCongHuong.sln` | xem dưới |
| `npm run e2e` | Playwright | xem dưới |
| `npm run check` | typecheck → test → build → e2e | Không gồm `dotnet test`. |

Có thể chạy từng dự án test .NET: `cd server && dotnet test tests/TramCongHuong.Engine.Tests` (tương tự
`Content.Tests`, `Game.Tests`, `Api.Tests`).

- **Engine.Tests** — thứ tự lượt, chọn đích/che chắn, Sĩ Khí (điện), khiên, trạng thái, knock-out và kết thúc trận,
  chuyển đợt, giới hạn vòng, seed tái lập, kịch bản boss, preview/tính hợp lệ, hình dạng JSON.
- **Content.Tests** — dữ liệu thật hợp lệ (ID trùng, tham chiếu hỏng, màn không có địch, slot sai, thiếu khoá i18n
  trong `locales/vi/content.json`, không emoji), cấu trúc 3 khu × 4 màn, mở khoá nhân vật, JSON camelCase.
- **Game.Tests** — hồ sơ (migration, sanitize), nhận thưởng đúng một lần, ghi kết quả trận, luật mở khoá, dựng trận,
  bảng xếp hạng đấu băng, **mô phỏng hành trình cân bằng** (`Balance/`).
- **Api.Tests** — đăng ký/đăng nhập, lệnh hồ sơ, trận đấu, hub SignalR, hình dạng lỗi, schema DB, xử lý lệnh đồng thời.
  **Cần Docker đang chạy**: Testcontainers tự kéo và khởi động `postgres:17-alpine` riêng (không dùng DB ở cổng 5442).

**E2E** (`playwright.config.ts`, thư mục `e2e/`) chạy với server thật + bản build production, ở hai project:
`desktop` (1440×900) và `mobile-360` (360×740, có touch). `*.desktop.spec.ts` chỉ chạy desktop, `*.mobile.spec.ts`
chỉ chạy 360px, còn lại chạy cả hai. Ở 1440×900 viewport khớp `STAGE_QUERY` nên project `desktop` chạy **mọi** màn
dưới dạng cảnh của cửa sổ game (hệ số co 0,9); `mobile-360` chạy các màn đáp ứng ngoài sân khấu. Trợ giúp trong
`e2e/support/app.ts` (đọc lúc viết tài liệu này): `isStageMode()` (đang ở chế độ nào), `stageScale()` (đổi số đo về px
thiết kế), `expectTapTarget()` (vùng chạm ≥ 44 px thiết kế), `expectNoHorizontalScroll()` /
`expectVisibleWithoutScroll()` / `pageScroller()` (kiểm theo hộp sân khấu hoặc vùng cuộn `stage-page`, theo window khi
không ở sân khấu).
`webServer` tự khởi động nếu chưa có:
1. `docker compose up -d --wait && TestClock__Enabled=true dotnet run --project server/src/TramCongHuong.Api`, chờ
   `GET <API>/api/health` = 200;
2. `npx vite build && npx vite preview` ở 4173.

Cả hai dùng `reuseExistingServer: true`: nếu cổng 5080/4173 đã có tiến trình (kể cả của người khác) thì E2E dùng luôn
tiến trình đó — bản preview cũ sẽ không được build lại. Cần Docker, .NET SDK và Chromium của Playwright.

- **Đồng hồ thử:** test Trạm Tiếp Tế/Bang Hội tua giờ qua `POST /api/test/clock/advance`; API tự chạy tay mà được dùng lại
  cũng phải có `TestClock__Enabled=true` (và môi trường Development), nếu không các test đó báo lỗi.
- **API riêng cho E2E:** `TCH_API_URL` (mặc định `http://localhost:5080`) đổi API mà Playwright, trợ giúp
  `e2e/support/api.ts` và proxy của Vite/`vite preview` dùng. `webServer` chỉ tự khởi động API ở cổng mặc định, nên với
  cổng khác hãy tự chạy API ở cổng đó (vd. `ASPNETCORE_URLS=http://localhost:5090 TestClock__Enabled=true dotnet run …`)
  và chạy `vite preview` với cùng `TCH_API_URL`.

(Phần E2E này phản ánh `e2e/` và `playwright.config.ts` tại thời điểm viết; các tệp đang được sửa.)

| Tệp | Kiểm tra |
|---|---|
| `smoke.spec.ts` | đăng ký → mở đầu → bố trí → một lượt tay rồi auto → kết quả |
| `first-flow.spec.ts` | luồng đầu: trận hướng dẫn → thưởng → tuyển → nâng cấp → tải lại → màn kế |
| `account.spec.ts` | sai mật khẩu, tên trùng, kiểm tra phía client, autocomplete, đăng xuất/đăng nhập lại |
| `reward-once.spec.ts` | thưởng lần đầu chỉ một lần; tải lại ở màn kết quả không cộng thêm |
| `defeat-replay.spec.ts` | bỏ cuộc/thua không thưởng → chơi lại → thắng; huỷ hộp bỏ cuộc bằng nút và Esc |
| `reload-battle.spec.ts` | tải lại giữa trận dựng lại đúng trận; tiếp tục trận dở từ màn tàu |
| `rapid-input.spec.ts` | bấm dồn xác nhận, đổi lựa chọn nhanh, bật/tắt auto, tốc độ cao, bấm đúp ra khơi, rời màn khi auto |
| `keyboard.desktop.spec.ts` | một lượt trận, đổi đội hình, điều hướng và hộp thoại chỉ bằng bàn phím |
| `campaign-journey.desktop.spec.ts` | hành trình đủ chiến dịch (phần giữa tăng tốc bằng API) → tổng kết → thử thách, đấu băng, chơi lại |
| `layout-360.mobile.spec.ts` | 360px: không cuộn ngang, bảng lệnh ghim đáy, vùng chạm ≥ 44px |
| `layout-1440.desktop.spec.ts` | 1440×900: bản đồ vùng của từng cảnh (sảnh và các toà nhà nhận focus, Tân thủ, Hải đồ, Thuỷ thủ đoàn, Chiêu mộ, Đấu trường, Cài đặt, Bố trí, Trận, Kết quả) đo bằng px thiết kế, một nút chính mỗi màn, vùng chạm, đường đi qua mọi route giữ nguyên node `stage-root`/`stage` |
| `supply.spec.ts` | Trạm Tiếp Tế: khoá → quà mở cửa → thời gian trôi (đồng hồ thử) → rương → kho đầy → tải lại |
| `guild.desktop.spec.ts` | Bang Hội hai tài khoản: lập → gia nhập → thấy nhau trực tiếp → góp quỹ → nhiệm vụ → boss → cửa hàng → phong / trao quyền… |
| `guild.mobile.spec.ts` | Bang Hội ở 360px: sảnh → thư mục → gia nhập → các tab không cuộn ngang → góp → nhiệm vụ → boss → rời bang |
| `guild-reset.desktop.spec.ts` | hết lượt boss + đã góp → tua đồng hồ cả hai tài khoản qua mốc làm mới hằng ngày → lượt và mức góp làm mới |

### Kết quả kiểm thử gần nhất

Chạy ngày 30/11/2026 trên bản cuối (sau khi đổi chủ đề hải tặc, thêm luồng chọn phe và áp hệ thiết kế hàng hải).

| Bộ | Lệnh | Kết quả |
|---|---|---|
| Typecheck | `npm run typecheck` | Sạch, 0 lỗi |
| Vitest | `npm test` | 657/657 xanh (40 tệp) |
| Build | `npm run build` | Tạo được `dist/` |
| Engine.Tests | `dotnet test tests/TramCongHuong.Engine.Tests` | 226/226 xanh |
| Content.Tests | `dotnet test tests/TramCongHuong.Content.Tests` | 26/26 xanh |
| Game.Tests | `dotnet test tests/TramCongHuong.Game.Tests` | 182/182 xanh |
| Api.Tests | `dotnet test tests/TramCongHuong.Api.Tests` | 103/103 xanh (PostgreSQL thật qua Testcontainers) |
| E2E cả hai khung | `npm run e2e` | 133 qua, 3 bỏ qua, 0 đỏ (3,5 phút; server thật) |
| E2E theo khung | `--project=desktop` (1440 × 900) · `--project=mobile-360` (360 × 740) | 66 · 67 qua; 3 test bỏ qua là test chỉ dành cho một khung |

## Cấu trúc thư mục

```
.
├─ index.html                 trang gốc của client (tiêu đề, favicon)
├─ public/favicon.svg         favicon SVG (hải đăng trên sóng)
├─ locales/vi/                MỌI chuỗi hiển thị: common, battle, meta (client) · content, report (nội dung, giải thích trận)
├─ src/
│  ├─ contracts/              hợp đồng dây client ↔ server: api.ts (endpoint, view, lỗi), guild.ts, battle.ts (luật + kiểu engine), content.ts, profile.ts
│  ├─ api/                    transport thật (HTTP + SignalR) · mock/ (server giả cho dev, gồm guild.ts)
│  ├─ state/                  store: auth, content, profile, prefs, connection, battle, toasts, lệnh, guildStore +
│  │                          guildText (Bang Hội), serverClock (giờ máy chủ), compat (cổng tương thích)
│  ├─ app/                    App (bảng cảnh SCENES / PRE_AUTH_SCENES, cổng tương thích), Shell, Splash + SplashScene,
│  │                          NotFoundScene, IncompatibleNotice, ErrorBoundary, useResourceChips, router theo hash
│  ├─ ui/                     components/, screens/battle (BattleScreen + BattleScene), screens/meta (các màn ngoài trận, gồm màn
│  │                          thử `drill`, `supply/` Trạm Tiếp Tế, `guild/` Bang Hội; mỗi màn: *Screen đáp ứng + *Scene
│  │                          cửa sổ game + use*Controller dùng chung; hub/ gồm hộp chọn nhân vật sảnh),
│  │                          art/ (SVG), vfx/, theme/,
│  │                          stage/ (cửa sổ game: Stage, SceneFrame, SceneHud, StageBackdrop, bộ kit kit.tsx + kitExtra.tsx
│  │                                  + useScrollFade, vật liệu stage.css + stage-kit.css,
│  │                                  useStageMode/STAGE_QUERY, useStageMetrics, lớp trang dự phòng StagePage + pageContext)
│  ├─ audio/                  hiệu ứng âm thanh tổng hợp bằng Web Audio
│  └─ i18n/index.ts           hàm t(), đăng ký ngôn ngữ
├─ server/
│  ├─ src/TramCongHuong.Engine   engine chiến đấu thuần C#, tất định (BattleEngine, BattleResolver, BattleAi, Targeting, Rng)
│  ├─ src/TramCongHuong.Content  dữ liệu nội dung + cân bằng (gồm Trạm Tiếp Tế trong Balance.cs, Guild.cs), kiểm tra dữ liệu, catalog
│  ├─ src/TramCongHuong.Game     hồ sơ, migration, thưởng, tiến trình, đội hình, dựng/ghi trận, bảng hạng, Supply.cs,
│  │                             GameCalendar.cs (ngày game), Guild*.cs + GuildRaid.cs (luật Bang Hội)
│  ├─ src/TramCongHuong.Api      ASP.NET Core Minimal API + EF Core/PostgreSQL + SignalR + JWT; Game/SupplyEndpoints.cs,
│  │                             Guild/ (endpoint, lệnh, truy vấn, lọc chữ, giới hạn tần suất), Commands/ (CommandRunner,
│  │                             GameClock), Infrastructure/TestClock.cs (đồng hồ thử)
│  └─ tests/                     Engine.Tests, Content.Tests, Game.Tests, Api.Tests
├─ e2e/                       Playwright (support/ chứa trợ giúp UI và API)
├─ scripts/dev.mjs            chạy server + Vite cùng lúc
├─ scripts/postcss-stage-desktop.ts  plugin PostCSS ép bố cục desktop trong lớp trang của cửa sổ game (nạp ở vite.config.ts)
├─ tests/                     Vitest ngoài src/: postcss-stage-desktop.test.ts
├─ docker-compose.yml         PostgreSQL dev
├─ research/                  tài liệu nghiên cứu thể loại/UI — KHÔNG thuộc game, không vào build
└─ PROMPT-CLAUDE.md           yêu cầu gốc (đã lệch, xem trên)
```

## Luồng dữ liệu

Client **gửi lệnh bằng HTTP**, **nhận trạng thái qua SignalR**:

```
client ──HTTP (Bearer JWT)──▶ API: kiểm tra → Game/Engine → lưu PostgreSQL → 202 Accepted
client ◀──SignalR /hubs/game── API: profileUpdated · battleUpdated · battleEnded · guildUpdated (tới mọi kết nối của người chơi)
```

Ngoại lệ trả dữ liệu ngay trong response: đăng ký/đăng nhập (cần token mới mở được hub) và `GET /api/content`
(dữ liệu tĩnh, ETag). Sau mỗi lần kết nối/kết nối lại hub, client gọi `POST /api/session/sync` để server đẩy lại
trạng thái. Lệnh bị từ chối trả 4xx + `ApiError` và không đẩy gì. Hành động trong trận mang `expectedSeq`; request
trễ/trùng nhận `409 staleSeq`.

**Nguồn chính là bảng endpoint trong `src/contracts/api.ts`** (cuối tệp). Tóm tắt:

| Endpoint | Việc |
|---|---|
| `GET /api/health` | tín hiệu sẵn sàng (không cần token) |
| `POST /api/auth/register`, `POST /api/auth/login` | trả `AuthResponse` (token, hạn, user) |
| `GET /api/content` | catalog nội dung + luật + chỉ số theo cấp (công khai) |
| `POST /api/session/sync` | đẩy lại `profileUpdated` (+ `battleUpdated` nếu có trận dở) |
| `POST /api/roster/{heroId}/level-up` | nâng cấp |
| `PUT /api/formations/{campaign\|arena}`, `PUT /api/policies/{campaign\|arena}` | đội hình, Lệnh Thuyền Trưởng |
| `POST /api/contracts/{contractId}/sign` | dùng giấy chiêu mộ |
| `PATCH /api/settings` | âm lượng, tắt tiếng, chuyển động… |
| `POST /api/tutorial/reward-seen`, `POST /api/tutorial/skip` | tiến độ hướng dẫn |
| `POST /api/profile/ending-seen`, `POST /api/profile/reset` | đã xem tổng kết; đặt lại hồ sơ (`confirm: true`) |
| `POST /api/battles` | vào trận (màn, thử thách, đấu băng) |
| `POST /api/battles/{battleId}/actions`, `POST /api/battles/{battleId}/forfeit` | hành động, bỏ cuộc |
| `POST /api/supply/collect`, `POST /api/supply/daily` | Trạm Tiếp Tế: nhận Đồng Vàng trong kho, mở rương hằng ngày |
| `GET /api/guilds`, `GET /api/guilds/{guildId}`, `POST /api/guilds`, `POST /api/guilds/{guildId}/join` | Bang Hội: thư mục, xem, lập, gia nhập |
| `/api/guild/*` (`sync`, `log`, `leave`, `disband`, `settings`, `members/{userId}/…`, `donate`, `quests/{id}/claim`, `boss/raid`, `shop/{id}/buy`, `claimables/{id}/claim`) | Bang Hội của mình; đẩy về qua sự kiện hub `guildUpdated` |
| `POST /api/test/clock/advance` | chỉ khi bật đồng hồ thử (xem dưới) |

Phía server: endpoint ở `server/src/TramCongHuong.Api/Auth/AuthEndpoints.cs`, `Game/ProfileEndpoints.cs`,
`Game/BattleEndpoints.cs`, `Game/ContentCatalog.cs`; hub ở `Realtime/GameHub.cs`. JSON dùng chung một cấu hình
`TramCongHuong.Engine.EngineJson` (camelCase, enum chuỗi).

## Luật chiến đấu (tóm tắt)

Định nghĩa đầy đủ: **chú thích đầu tệp `src/contracts/battle.ts`**; thứ tự xử lý một hành động được hiện thực tại
một nơi là lớp `BattleResolver` (`server/src/TramCongHuong.Engine/BattleResolver.cs`), API công khai ở
`BattleEngine.cs`, AI ở `BattleAi.cs`, chọn đích ở `Targeting.cs`, RNG có seed ở `Rng.cs`.

- Mỗi phe một lưới 2 hàng × 3 cột (`slot = row*3 + col`; slot 0–2 tuyến trước, 3–5 tuyến sau). Chiến dịch tối đa 6
  người, đấu băng tối đa 3.
- Đơn vị tuyến sau **được che** khi còn đồng đội sống cùng cột ở tuyến trước. Kỹ năng khai báo hình dạng đòn (đơn,
  cột, hàng, toàn đội, bản thân) và có xuyên che chắn hay không; `taunt` và `mark` thay đổi đích hợp lệ.
- Đầu vòng sắp đơn vị sống theo SPD giảm dần (hoà: slot nhỏ trước, rồi phe ta trước); thứ tự chốt cho cả vòng.
  Tối đa 15 vòng; hết vòng so điểm tỷ lệ HP còn lại trên số slot đã triển khai, có thể hoà.
- Sĩ Khí (tên mã: energy/"điện") là bể chung mỗi phe: bắt đầu 2, trần 8; đòn thường +1, kỹ năng tiêu 2–4, có hồi chiêu.
  Lệnh Thuyền Trưởng chọn trước trận: Dưỡng Sức (`reserve`, +1 đầu vòng chẵn) hoặc Cố Thủ (`fortify`, khiên cho tuyến
  trước khi lần đầu đạt 5).
- Sát thương = `max(1, floor(ATK × hệ số × 100 / (100 + DEF)))`, không chí mạng, không ngẫu nhiên; khiên trừ trước HP.

Engine hiện thực **cộng dồn** các modifier cùng nhóm: hệ số = power × max(0.1, 1 + Σ%người đánh/100) × max(0.1, 1 +
Σ%người chịu/100) (`BattleResolver.cs`), trong khi chú thích `battle.ts` ghi tích Π từng modifier. Engine C# là thực
tế; chú thích hợp đồng chưa sửa.

## Chỉnh cân bằng và nội dung

Mọi nội dung nằm trong `server/src/TramCongHuong.Content/`:

| Tệp | Nội dung |
|---|---|
| `Balance.cs` | `BalanceData.Config` (cấp tối đa 12, tăng trưởng %/cấp, chi phí nâng cấp, tài nguyên ban đầu, đấu băng: rating/thưởng, `Rules` ghi đè luật engine) và bảng chỉ số cấp 1 của nhân vật/địch |
| `Heroes.cs` | 8 nhân vật: đòn thường, kỹ năng tốn Sĩ Khí, nội tại (hệ số kỹ năng nằm ở đây) |
| `Enemies.cs` | 17 loại địch/thiết bị, kịch bản boss |
| `Campaign.cs` | 3 khu × 4 màn: đợt địch, vị trí, Lệnh/AI địch, thưởng lần đầu và thưởng chơi lại |
| `Extras.cs` | giấy chiêu mộ, thử thách, băng đối thủ |
| `Dsl.cs`, `ContentModels.cs` | hàm dựng kỹ năng/effect và kiểu dữ liệu |
| `ContentValidator.cs` | kiểm tra dữ liệu (chạy trong `Content.Tests`) |

Giá trị mặc định của luật (15 vòng, Sĩ Khí 2/8, khiên Cố Thủ 20%, trần khiên 60%…) ở `BattleRules` trong
`server/src/TramCongHuong.Engine/Models/Defs.cs`; chỉnh qua `BalanceData.Config.Rules` thay vì sửa engine.
Catalog gửi client tự tính lại `version` (băm SHA-256) khi dữ liệu đổi.

Sau khi chỉnh, chạy mô phỏng hành trình (in bảng từng màn):

```bash
cd server
dotnet test tests/TramCongHuong.Game.Tests --filter "FullyQualifiedName~Balance" --logger "console;verbosity=detailed"
dotnet test tests/TramCongHuong.Content.Tests
```

Các ca trong `tests/TramCongHuong.Game.Tests/Balance/BalanceTests.cs` khẳng định, ví dụ, đội xuất phát + Nòng Đôi
qua được khu 1 với nâng cấp nhận trên đường, cả chiến dịch hoàn thành được với tối đa hai lần chơi lại mỗi màn, và
đội cấp 1 không hạ được boss khu 2/3. Bộ mô phỏng ở `JourneySimulator.cs`.

Thêm ID mới (nhân vật, kỹ năng, màn…) thì thêm khoá tương ứng vào `locales/vi/content.json` — `Content.Tests` báo lỗi
nếu thiếu. Chân dung mới thêm ở `src/ui/art/` (xem `src/ui/art/README.md`).

### Thêm ngôn ngữ

1. Tạo `locales/<mã>/` với đủ 5 tệp `common.json`, `battle.json`, `meta.json`, `content.json`, `report.json` (khoá
   phẳng dạng chấm, tham số `{name}`).
2. Trong `src/i18n/index.ts`: import các tệp, thêm mã vào kiểu `LocaleId` và vào `LOCALES`.
3. Thêm mã và khoá tên ngôn ngữ vào `LOCALE_NAME_KEYS` trong `src/ui/screens/meta/settings/logic.ts` (kèm khoá
   `settings.language.name.<mã>` trong `meta.json`). Ô "Ngôn ngữ" trong Cài đặt (`setting-language`) chỉ bật khi có từ
   hai ngôn ngữ; lựa chọn đổi ngay bằng `setLocale()` nhưng **chưa được lưu** qua lần tải lại.
4. Server chỉ trả khoá i18n (không trả chuỗi) nên không cần sửa server; test `Content.Tests` hiện chỉ kiểm khoá của
   `locales/vi/content.json`.

## Lưu trữ và độ bền

Bảng PostgreSQL (`server/src/TramCongHuong.Api/Data/`, migration EF Core ở `Data/Migrations/`, tự áp khi khởi động
nếu `Database:MigrateOnStartup` = true):

| Bảng | Nội dung |
|---|---|
| `users` | tài khoản; tên chuẩn hoá unique; mật khẩu băm bằng `PasswordHasher` của ASP.NET Core Identity |
| `profiles` | tài liệu hồ sơ dạng jsonb + `version` + `revision` (concurrency token) |
| `reward_ledger` | sổ thưởng, unique (`user_id`, `tx_id`) |
| `battles` | trận: trạng thái engine jsonb, `seq` (concurrency token), status `active\|finished\|forfeited\|abandoned`, tối đa một trận `active` mỗi người |
| `profile_backups` | bản sao hồ sơ hỏng + sổ thưởng trước khi thay mới |
| `guilds`, `guild_members`, `guild_players`, `guild_member_days`, `guild_bosses`, `guild_raids`, `guild_claimables`, `guild_shop_purchases`, `guild_log` | Bang Hội (migration `20261201090000_Guilds`; chi tiết ở `docs/DAC-TA-BANG-HOI.md` mục 3) |

- **Schema version + migration:** hồ sơ hiện ở `Profile.CurrentVersion = 4`
  (`server/src/TramCongHuong.Game/Models/ProfileModels.cs`). `ProfileMigrator` đọc → migrate v1 → v2 → v3 → v4 → sanitize (kẹp giá
  trị, bỏ mục hỏng, đối chiếu quyền nhận với tiến độ).
- **Nhận thưởng đúng một lần:** mỗi phần thưởng có ID giao dịch (vd. `stage:<id>:first` cho mốc, `run:<runId>:…` cho
  lượt chơi). `Rewards.Grant` cộng tài nguyên, mở nhân vật và ghi txId trong **cùng** một hồ sơ mới; txId đã có thì bỏ
  qua. API ghi thêm `reward_ledger` (unique) trong cùng transaction. Ghi kết quả trận lần hai cùng `runId` không đổi gì.
- **Hồ sơ hỏng:** tài liệu không đọc được (không phải object, thiếu `version` hợp lệ) → chép bản gốc + sổ thưởng sang
  `profile_backups`, bỏ trận dở (`abandoned`), tạo hồ sơ mới — trong một transaction. Hồ sơ có version **mới hơn**
  server hoặc lỗi bất ngờ khi sanitize thì **không** bị thay: lệnh trả `500 internal`, DB giữ nguyên.
- **Đặt lại hồ sơ:** Cài đặt → nút đặt lại, xác nhận hai bước → `POST /api/profile/reset` với `confirm: true`. Bỏ trận
  dở, tạo hồ sơ mới, xoá dòng `reward_ledger` của người chơi, giữ tắt tiếng/âm lượng/giảm chuyển động.
- Lỗi lưu phía server trả `saveFailed`; client hiện toast có "Thử lại". Một số lệnh không an toàn để gửi lại (nâng
  cấp, đặt lại, đội hình, Lệnh) khi lỗi mạng sẽ tự `sync` thay vì gửi lại (`src/state/gameCommands.ts`).

## Bảo mật khi triển khai thật

- **`Jwt:Key`** (biến môi trường `Jwt__Key`): khoá HS256 ≥ 32 byte. `appsettings.json` để trống; khoá trong
  `appsettings.Development.json` là khoá dev công khai. Ngoài môi trường Development, server **từ chối khởi động** nếu
  thiếu khoá, khoá quá ngắn hoặc trùng khoá dev (`Auth/JwtOptions.cs`). Token hết hạn sau `Jwt:LifetimeDays` (mặc định 7).
- **Chuỗi kết nối** `ConnectionStrings:Default` (`ConnectionStrings__Default`): để trống trong `appsettings.json`,
  thiếu thì server không chạy. Chuỗi trong `appsettings.Development.json` và tài khoản `tch_dev`/`tch_dev_local_only`
  trong `docker-compose.yml` **chỉ dành cho dev cục bộ**.
- **Giới hạn tần suất:** `/api/auth/*` theo IP (`RateLimit:AuthPermitPerMinute`, mặc định 20/phút) và đăng nhập theo
  tài khoản (`RateLimit:LoginPermitPerMinutePerUser`, mặc định 10). Bản Development nới lên 600. Bang Hội theo người dùng:
  `RateLimit:GuildCreatePerHourPerUser` (5/giờ), `GuildSearchPerMinutePerUser` (30), `GuildWritePerMinutePerUser`
  (thiết lập, 20), `GuildActionPerMinutePerUser` (lệnh, 30), `GuildReadPerMinutePerUser` (đọc, 60) và theo bang
  `GuildRoleChangesPer10MinutesPerGuild` (10 / 10 phút); vượt → 429 `rateLimited`. Danh sách chặn tên/khẩu hiệu bổ sung:
  `Guild:Blocklist`.
- **Đồng hồ thử** (`TestClock:Enabled`, biến môi trường `TestClock__Enabled=true`): mở `POST /api/test/clock/advance` để
  tua giờ theo từng người chơi (dùng cho E2E Trạm Tiếp Tế/Bang Hội). **Mặc định tắt**, kể cả ở Development; server từ
  chối bật ngoài môi trường Development/Testing.
- **Proxy tin cậy:** IP thật lấy từ `X-Forwarded-For` chỉ khi request đến từ proxy tin cậy — mặc định chỉ loopback.
  Sau reverse proxy khác máy, khai báo `ForwardedHeaders:KnownProxies` (IP) hoặc `KnownNetworks` (CIDR) và
  `ForwardLimit`, nếu không mọi người dùng chung một bucket giới hạn.
- Token hub đi qua query `access_token`; log truy cập của ASP.NET Hosting đã hạ xuống Warning để URL không vào log.
  Hãy kiểm tra cả log của reverse proxy.
- Chạy sau HTTPS. `AllowedHosts` đang là `*`.

## Khả năng truy cập đã có trong mã

- Điều khiển bằng bàn phím: phím mũi tên di chuyển trong lưới ô (`src/ui/components/SlotGrid.tsx`), hộp thoại giữ
  focus bên trong và đóng bằng Esc (`Dialog.tsx`), link "bỏ qua tới nội dung" (`src/app/Shell.tsx`), focus chuyển về
  `#main-content` khi đổi màn. Có E2E bàn phím (`keyboard.desktop.spec.ts`).
- Viền focus `:focus-visible` màu hổ phách toàn cục (`src/ui/theme/base.css`).
- Vùng chạm tối thiểu 44px qua biến `--tap` (`src/ui/theme/tokens.css`), được E2E 360px kiểm.
- Giảm chuyển động: tuỳ chọn Theo hệ thống / Bật / Tắt trong Cài đặt, theo `prefers-reduced-motion`, đặt
  `<html data-motion="reduced">`. Có tốc độ trận thường/nhanh và nút bỏ qua diễn biến.
- Bố cục điện thoại 360px không cuộn ngang, bảng lệnh ghim đáy (`layout-360.mobile.spec.ts`).
- Trạng thái dùng biểu tượng kèm chữ; nhãn ARIA cho lưới/ô/thanh; `aria-busy` khi đang xử lý lệnh; `lang="vi"`.

Chưa có kiểm tra tự động bằng công cụ a11y (axe…) và chưa có ghi nhận kiểm thử bằng trình đọc màn hình.

## Giới hạn đã biết / chưa làm

- Chỉ có tiếng Việt; ô chọn ngôn ngữ trong Cài đặt bị vô hiệu khi chỉ có một ngôn ngữ, và lựa chọn chưa được lưu.
- Token JWT lưu trong `localStorage` (`tch.auth`) — dễ bị lấy nếu trang dính XSS. Không có refresh token, không thu hồi
  token; hết hạn phải đăng nhập lại. Không có đổi/quên mật khẩu, xoá tài khoản.
- Không có chế độ offline: cần server + DB (chế độ giả chỉ để xem giao diện khi dev).
- Không có cấu hình triển khai; server không phục vụ tệp tĩnh của client.
- Đổi chủ đề mới đổi **chữ** và chân dung/favicon/biểu trưng; bảng màu, nền, âm thanh và cơ chế vẫn theo thiết kế
  cũ. Một số chú thích trong mã còn tên cũ (vd. `Portrait.tsx`, `src/contracts/content.ts`).
- Không có cửa hàng tiền thật, sự kiện, trang bị, gacha, bảng hạng trực tuyến: các nhóm này trong `research/ui-atlas`
  chỉ để tham khảo (Bang Hội có cửa hàng đổi Điểm Cống Hiến riêng). "Bảng hạng" đấu băng là bảng cục bộ với các băng bot.
- Lệch nhỏ giữa chú thích hợp đồng và engine (xem mục luật); danh sách góp ý hợp đồng chưa xử lý nằm ngoài repo, trong
  ghi chú bàn giao của nhóm client.
- Hợp đồng không gửi **lý do khoá** của màn/thử thách/giấy chiêu mộ, nên giao diện chỉ báo chung "chưa mở".
- Bản build là một chunk JS duy nhất (khoảng 680 KB chưa nén lúc viết tài liệu này; chưa tách mã).
- `research/` (khoảng 95 MB, gồm ảnh của bên thứ ba) không bị `.gitignore` loại trừ — xem mục dưới trước khi công bố repo.

## Tham khảo

`research/` chỉ dùng để nghiên cứu thể loại và luồng giao diện (atlas ảnh chụp một game di động cùng thể loại, bộ ảnh
anime/manga hàng hải, ghi chú phân tích). Thư mục này **không nằm trong build**: không có import hay đường dẫn nào từ
`src/`, `index.html`, `public/` hay `vite.config.ts` tới `research/`. Quyền đối với các ảnh trong đó thuộc chủ sở hữu
tương ứng (nguồn ghi trong các README của từng thư mục); nếu công bố repo, cân nhắc loại `research/` ra.

Game **không** dùng hình, tên, nhân vật, thuật ngữ hay nội dung của tác phẩm nào khác. Danh mục tài nguyên thực tế dùng
trong game và nguồn: [ASSETS.md](ASSETS.md).

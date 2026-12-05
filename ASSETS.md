# Danh mục tài nguyên — Băng Sóng Bạc

Danh mục tài nguyên **thực tế dùng trong game** và nguồn của chúng. Kiểm tra ngày 30/11/2026 bằng cách đọc mã và liệt kê
`public/`, `src/`, `dist/`; cập nhật 01/12/2026 theo các cảnh của cửa sổ game và 02/12/2026 theo Trạm Tiếp Tế, Bang Hội, hộp chọn nhân vật sảnh (chỉ đọc mã `src/` và liệt kê `public/art/`).

## Tóm tắt

- Sảnh Foosha dùng tranh nền cuộn ngang trên cả hai chế độ hiển thị. Coby thời nhỏ là nhân vật mặc định. Các màn Tân thủ và Cài đặt dùng ảnh nền `harbor` riêng.
- Các cảnh của cửa sổ game (hải đồ, bảng ghim chiêu mộ, sân đấu, sân tập, màn đăng nhập, huy hiệu phe, nền) đều là tranh SVG/CSS nguyên bản trong mã, không thêm tệp ảnh.
- Hộp chọn nhân vật ở sảnh dùng các bộ hình nhân vật có sẵn trong `public/art/` (trước đây chỉ nạp ở công cụ xem thử khi dev) — xem bảng dưới.
- Chân dung dự phòng, biểu tượng và hiệu ứng khác dùng SVG/CSS trong mã. Âm thanh được tổng hợp lúc chạy bằng Web Audio API. Chữ dùng phông có sẵn của hệ điều hành.

## Hình ảnh

| Tài nguyên | Tệp | Ghi chú |
|---|---|---|
| Chân dung SVG dự phòng của 8 thuỷ thủ | `src/ui/art/heroes.tsx` | `de_chan`, `tia_noi`, `va_mach`, `canh_vit`, `diem_neo`, `do_song`, `mu_suong`, `khoan_tang` |
| Chân dung địch khu 1 (băng Móc Sắt) | `src/ui/art/enemiesHarbor.tsx` | 5 địch, gồm boss `cau_truc` |
| Chân dung địch khu 2 (sinh vật rạn) | `src/ui/art/enemiesReef.tsx` | 6 địch, gồm boss `tim_re` |
| Chân dung địch khu 3 (hạm đội Sấm) + Đèn Hiệu | `src/ui/art/enemiesStorm.tsx` | 5 địch, gồm boss `bao_vanh_dai`, và vật cần giữ `may_phat` |
| Gộp chân dung địch | `src/ui/art/enemies.tsx` | chỉ gộp ba tệp trên |
| Bộ nét/màu/phụ kiện chung | `src/ui/art/kit.tsx` | |
| Khung chân dung, hình dự phòng | `src/ui/art/Portrait.tsx`, `Portrait.css` | |
| Bộ biểu tượng giao diện | `src/ui/art/Icon.tsx` | trạng thái, tài nguyên, vai trò, điều hướng, chỉ số, hình dạng đòn, nút; dùng `currentColor` |
| Nền sơ đồ, băng rôn 3 khu, biểu trưng game (hải đăng trên sóng) | `src/ui/art/Backdrop.tsx`, `Backdrop.css` | `GameMark` hiện ở thanh trên (`src/app/Shell.tsx`), màn chờ (`src/app/Splash.tsx`, `src/app/SplashScene.tsx`) và màn đăng nhập (`LoginScreen.tsx`, `LoginScene.tsx`) |
| Hiệu ứng trận (VFX) | `src/ui/vfx/` (`VfxLayer.tsx`, `effects/Skill.tsx`, `effects/Pop.tsx`, `effects/Banner.tsx`, `effects/glyphs.tsx`, `vfx.css`) | SVG/CSS, có biến thể giảm chuyển động |
| Làng cối xay gió Foosha | `public/art/foosha.jpg` | Khung anime đăng lại trên [Gear5World](https://gear5world.com/en/blogs/one-piece-actualites-tops-analyses/15-plus-beaux-paysages-de-one-piece). Dùng ở: nền phố của sảnh dạng web đáp ứng (`HarborPromenade.tsx`, chỉ khi **không** ở biến thể `stage`) và lớp ảnh mờ của nền `harbor` (`src/ui/stage/StageBackdrop.tsx`), dùng bởi cảnh Tân thủ (`IntroScene.tsx`) và Cài đặt (`SettingsScene.tsx`). Sảnh của cửa sổ game **không** dùng ảnh này |
| Coby đứng chính diện | `public/art/coby-young-idle.webp` | ImageGen, dùng khi vào sảnh hoặc dừng chạy (cả sảnh web đáp ứng và phố cảng của cửa sổ game, `HarborPromenade.tsx`) |
| Coby thời nhỏ trong sảnh | `public/art/coby-young-run.png` | ImageGen, một khung đứng và bảy khung chạy, nền trong suốt |
| Coby đánh thường | `public/art/coby-young-attack.webp` | ImageGen, 8 khung trong lưới 4 × 2, dùng trong sảnh (cả hai dạng) |
| Coby dùng kỹ năng | `public/art/coby-young-skill.webp` | ImageGen, 8 khung tích và tung xung lực trong lưới 4 × 2, dùng trong sảnh (cả hai dạng) |
| Akainu đứng thở | `public/art/akainu-idle.webp` | vẽ vector trong dự án bằng `scripts/art/akainu-sprites.mjs`, tham chiếu tạo hình `research/one-piece/anh/akainu.jpg`; 1 ô vuông 512 × 512, chính diện, dùng ở màn `#/drill` (cả `DrillScreen` và `DrillScene`, qua `DrillActor.tsx` ở cảnh) |
| Akainu chạy | `public/art/akainu-run.webp` | vẽ vector trong dự án bằng `scripts/art/akainu-sprites.mjs`, tham chiếu tạo hình `research/one-piece/anh/akainu.jpg`; lưới 4 × 2 (ô 0 là dáng đứng nghiêng không dùng, chạy = ô 1–7), lặp 760 ms |
| Akainu đánh thường | `public/art/akainu-attack.webp` | vẽ vector trong dự án bằng `scripts/art/akainu-sprites.mjs`, tham chiếu tạo hình `research/one-piece/anh/akainu.jpg`; 8 khung lưới 4 × 2, one-shot 720 ms, khung impact 3 |
| Akainu kỹ năng dung nham (thân) | `public/art/akainu-skill.webp` | vẽ vector trong dự án bằng `scripts/art/akainu-sprites.mjs`, tham chiếu tạo hình `research/one-piece/anh/akainu.jpg`; 8 khung lưới 4 × 2, one-shot 1280 ms, khung impact 5 |
| Akainu kỹ năng dung nham (hiệu ứng) | `public/art/akainu-skill-fx.webp` | vẽ vector trong dự án bằng `scripts/art/akainu-sprites.mjs`, tham chiếu tạo hình `research/one-piece/anh/akainu.jpg`; 8 khung khớp từng ô với `akainu-skill.webp`, chỉ chứa dung nham, xếp chồng lên thân |
| Mihawk | `public/art/mihawk-*.webp` (`-idle`, `-run`, `-attack`, `-skill`) | Bộ ImageGen từ demo Mihawk. Chém Yoru và sóng chém lấy cảm hứng từ Marineford. [Hồ sơ](https://one-piece.com/character/Dracule_Mihawk/index.html) |
| Crocodile | `public/art/crocodile-*.webp` | ImageGen, móc vàng và lốc cát dựa trên Suna Suna no Mi. [Hồ sơ](https://one-piece.com/character/Crocodile/index.html) |
| Jinbe | `public/art/jinbe-*.webp` | ImageGen, Fish-Man Karate và Onigawara Seiken. [Tập 1040](https://one-piece.com/anime/o6327/index.html) |
| Gecko Moria | `public/art/moria-*.webp` | ImageGen, hiệu ứng phân thân bóng dựa trên Kage Kage no Mi. [Hồ sơ](https://one-piece.com/character/Gecko_Moria/index.html) |
| Bartholomew Kuma | `public/art/kuma-*.webp` | ImageGen, bàn tay đệm thịt và sóng xung kích Ursus Shock. [Hồ sơ](https://one-piece.com/character/Bartholomew_Kuma/index.html) · [Manga tập 50](https://one-piece.com/comics/o50/index.html) |
| Boa Hancock | `public/art/hancock-*.webp` | ImageGen, đòn đá và Mero Mero Mellow. [Tập 412](https://one-piece.com/anime/412/index.html) |
| Doflamingo | `public/art/doflamingo-*.webp` | ImageGen, đòn đá và Goshiki Ito. [Tư liệu tập 707](https://one-piece.com/greg/o20151104_0483/index.html) |
| Akainu bản 2 (sảnh) | `public/art/akainu-v2-idle.webp`, `-run.webp`, `-attack.webp`, `-skill.webp`, `-formation.webp` | bộ hình dùng cho Akainu trong hộp chọn nhân vật sảnh (`sheet` `akainu-v2` trong `lobbyCharacters.ts`); nguồn: chưa ghi trong danh mục này |
| Shirohige (sảnh) | `public/art/shirohige-idle.webp`, `-run.webp`, `-attack.webp`, `-skill.webp` | dùng trong hộp chọn nhân vật sảnh; nguồn: chưa ghi trong danh mục này |
| Nhân vật sảnh có thể chọn | `src/ui/screens/meta/hub/lobbyCharacters.ts` | Coby (`coby-young-*`), Akainu (`akainu-v2-*`), Shirohige, Mihawk, Crocodile, Jinbe, Gecko Moria, Bartholomew Kuma, Boa Hancock và Doflamingo. Mỗi nhân vật có WebP cho đứng nghỉ, chạy, đánh thường, dùng kỹ năng và một ảnh tĩnh riêng cho nút “Tư thế đội hình”. |
| Coby hướng dẫn tân thủ | `public/art/portraits/coby-young.png` | Chân dung trích từ khung đứng của bộ hình Coby thời nhỏ; cảnh Tân thủ hiện ở khung người nói 300 × 300 |
| Chân dung One Piece tạm | `public/art/portraits/` | [Danh mục ảnh và nguồn](research/one-piece/NGUON-ANH.md). Bảng ánh xạ `src/ui/art/portraitImages.ts`. Mỗi ảnh có siêu dữ liệu `shape` (`full` toàn thân / `bust` bán thân) và `focus` (điểm lấy nét); `Portrait.tsx` phát `data-portrait-shape` và `--portrait-focus`. Trong cảnh của cửa sổ game (`StageFigure`), ảnh `full` hiện khung đứng 2:3, ảnh `bust` khung vuông cắt theo `focus`; chân dung SVG giữ ô vuông. `bust`: `jinbe.jpg` (`de_chan`), `coby-young.png`, `akainu.jpg`, `shirohige.jpg` |
| Tranh nền sảnh làng Foosha | `public/art/foosha-village.webp` | Tranh nền cuộn ngang với cối xay trên đồi, quán ven đường, làng và bến cảng. `HubWorld.tsx` đặt các lối vào tính năng trên nền làng. |
| Trạm Tiếp Tế: kho hàng và rương | `src/ui/screens/meta/supply/SupplyArt.tsx`, `SupplyScene.css` | SVG nội tuyến + hoạt ảnh CSS, sáng tác trong dự án: nhà kho mái xanh, tối đa 5 tầng thùng, thùng phuy, cần cẩu có móc đung đưa, cọc và dây neo, cờ đồng kéo lên khi kho đầy, cửa gỗ xích khoá khi chưa mở; rương tiếp tế mở nắp, tia sáng |
| Huy hiệu bang (12 mẫu) | `src/ui/screens/meta/guild/GuildEmblem.tsx`, `GuildEmblem.css` | SVG nội tuyến, sáng tác trong dự án: mỏ neo, la bàn, cánh buồm, hải âu, ngọn sóng, sao biển, cá voi, hải đăng, bánh lái, bạch tuộc, vỏ ốc, mái chèo bắt chéo |
| Sảnh bang và bảng tin | `src/ui/screens/meta/guild/hall/HallScene.css`, `hall/HallArt.tsx` | CSS (băng rôn vải, bảng gỗ, đinh, tờ giấy) + SVG nội tuyến (túi/hòm/rương góp quỹ, rương quà), sáng tác trong dự án |
| Hang boss bang | `src/ui/screens/meta/guild/boss/BossArt.tsx`, `boss/Boss.css` | SVG nội tuyến, sáng tác trong dự án (hang 760 × 460, rương thưởng) |
| Tranh hải đồ ba kiểu vùng biển | `src/ui/screens/meta/campaign/CampaignArt.tsx`, `CampaignScene.css` | SVG nội tuyến, sáng tác trong dự án: vịnh (hải đăng, cầu tàu, xác tàu, mỏ neo gãy), rạn (đảo nhỏ, san hô, sứa, bọt), bão (xoáy, mây, sét, đảo cột thu lôi), hoa gió, khung viền |
| Bảng ghim chiêu mộ | `src/ui/screens/meta/contracts/ContractsScene.tsx`, `ContractsScene.css` | CSS (gỗ, đinh, mặt giấy, con dấu) + SVG nội tuyến (mẩu bản đồ trang trí), sáng tác trong dự án |
| Sân đấu | `src/ui/screens/meta/arena/ArenaScene.css` | CSS (thảm, dây chia sân, viền nét đứt, huy hiệu VS), sáng tác trong dự án |
| Sân tập Thao trường | `src/ui/screens/meta/drill/DrillScene.tsx`, `DrillScene.css` | CSS + SVG nội tuyến (tháp canh, cọc neo, đảo, cánh buồm), sáng tác trong dự án |
| Màn đăng nhập: tàu và hải đăng trên đường chân trời | `src/ui/screens/meta/login/LoginScene.tsx` | SVG nội tuyến, sáng tác trong dự án |
| Hồi kết: tàu và hải đăng | `src/ui/screens/meta/ending/EndingScene.tsx`, `EndingScene.css` | SVG nội tuyến + hoạt ảnh CSS, sáng tác trong dự án |
| Huy hiệu phe (Hải quân, Hải tặc) | `src/ui/screens/meta/intro/FactionEmblem.tsx` | SVG nội tuyến, sáng tác trong dự án (khiên có đèn; hai kiếm chéo và ngọn lửa) |
| Nền cửa sổ game | `src/ui/stage/StageBackdrop.tsx`, `backdrop.css` | SVG nội tuyến, sáng tác trong dự án: `chart` (hải đồ), `deck` (boong tàu), `cabin` (phòng thuyền trưởng), `sea` (biển, ba sắc trời); `harbor` dùng `public/art/foosha.jpg` (dòng Foosha ở trên) |
| Vật liệu giao diện cửa sổ game | `src/ui/stage/stage.css`, `scene-frame.css`, các tệp `*Scene.css` | CSS thuần: giấy hải đồ, khung truyện tranh, bảng tên đồng thau, băng rôn, công tắc, khung hình nhân vật |
| Favicon | `public/favicon.svg` (chép nguyên vào `dist/favicon.svg` khi build) | hải đăng trên sóng, cùng bảng màu giao diện |

Chân dung SVG được kiểm bởi `src/ui/art/portraits.test.ts`.

## Âm thanh (tổng hợp bằng Web Audio)

| Tệp | Vai trò |
|---|---|
| `src/audio/recipes.ts` | bảng "công thức" khai báo cho từng âm: các lớp sóng (`sine`, `triangle`…, có quét tần số) và lớp nhiễu trắng qua bộ lọc (`bandpass`, `lowpass`…), kèm thời điểm, độ dài, âm lượng |
| `src/audio/index.ts` | engine phát: `AudioContext`, gain tổng (tắt tiếng/âm lượng), giới hạn 10 tiếng cùng lúc, chặn phát lặp quá dày, mở khoá âm thanh ở lần chạm/phím đầu tiên (`installAudioUnlock`), ánh xạ kỹ năng → âm (`sfxForSkill`) |
| `src/ui/vfx/sfx.ts` | chọn âm theo sự kiện trận |

Không có tệp âm thanh: bộ đệm nhiễu được sinh bằng `Math.random()` lúc chạy. Có 34 âm (`SfxName`):

- Giao diện: `tap`, `confirm`, `cancel`, `error`
- Đòn đánh/kỹ năng: `basic`, `skillStrike`, `skillBeam`, `skillSpin`, `skillDrill`, `skillWave`, `skillMist`,
  `skillHeal`, `skillShield`, `skillSweep`, `skillSpore`, `skillPulse`, `skillSlam`
- Phản hồi trận: `hit`, `shieldUp`, `shieldBreak`, `heal`, `statusBad`, `statusGood`, `ko`, `bossIntent`, `energy`,
  `roundStart`, `waveStart`
- Kết quả/tiến trình: `victory`, `defeat`, `draw`, `unlockHero`, `levelUp`, `reward`

Nguồn: sáng tác trong dự án. Âm thanh chưa được đổi theo chủ đề hải tặc (giữ nguyên từ thiết kế cũ).

## Phông chữ

Phông hệ thống, khai báo ở `src/ui/theme/tokens.css`:

- `--font: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
- `--font-mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace`

Không nhúng tệp phông, không dùng web font.

## Thư viện bên thứ ba ở runtime

### Client (`package.json` → `dependencies`)

Giấy phép đọc từ `node_modules/<gói>/package.json`.

| Gói | Phiên bản cài | Giấy phép |
|---|---|---|
| `react` | 19.3.1 | MIT |
| `react-dom` | 19.3.1 | MIT |
| `scheduler` (phụ thuộc của `react-dom`) | 0.28.0 | MIT |
| `@microsoft/signalr` | 11.0.0 | MIT |

Phụ thuộc của `@microsoft/signalr` dành cho môi trường Node (`abort-controller` MIT, `eventsource` MIT,
`fetch-cookie` Unlicense, `node-fetch` MIT, `ws` MIT, và các gói con `tough-cookie` BSD-3-Clause,
`webidl-conversions` BSD-2-Clause, còn lại MIT). Việc chúng có bị đóng gói vào bản build trình duyệt hay không:
**chưa xác minh**.

Gói chỉ dùng khi phát triển (`devDependencies`: Vite, Vitest, TypeScript, Playwright, `@vitejs/plugin-react`, `@types/*`)
không nằm trong bản chạy và không liệt kê ở đây.

### Server (`PackageReference` trong `server/src/**/*.csproj`)

Giấy phép đọc từ tệp `.nuspec` trong bộ đệm NuGet cục bộ (`~/.nuget/packages`).

| Gói | Phiên bản | Dự án | Giấy phép |
|---|---|---|---|
| `Microsoft.AspNetCore.Authentication.JwtBearer` | 10.0.15 | Api | MIT |
| `Npgsql.EntityFrameworkCore.PostgreSQL` | 10.0.4 | Api | PostgreSQL License |
| `Microsoft.EntityFrameworkCore.Design` | 10.0.15 | Api (`PrivateAssets=all`, chỉ dùng lúc thiết kế/migration) | MIT |

`TramCongHuong.Engine`, `.Content`, `.Game` không có `PackageReference`. ASP.NET Core, SignalR server và
`PasswordHasher` thuộc shared framework của .NET 10 (MIT). Giấy phép của các gói phụ thuộc bắc cầu (EF Core, Npgsql,
Microsoft.IdentityModel.*): **chưa xác minh từng gói**.

Gói chỉ dùng cho kiểm thử (xUnit, Testcontainers.PostgreSql, Microsoft.AspNetCore.Mvc.Testing,
Microsoft.AspNetCore.SignalR.Client, coverlet) không nằm trong bản chạy.

### Hạ tầng dev

Ảnh Docker `postgres:17-alpine` (`docker-compose.yml`, và Testcontainers trong `Api.Tests`) — chỉ dùng cho dev/kiểm thử,
không đóng gói cùng game.

## Ảnh trong `research/` không được đóng gói

`research/` chứa ảnh chụp màn hình và ảnh anime/manga của bên thứ ba, lưu để nghiên cứu thể loại và luồng giao diện;
quyền thuộc chủ sở hữu tương ứng (nguồn ghi trong các README của thư mục đó). Các ảnh này **không** là tài nguyên của game:

- `grep` chuỗi `research` trong `src/`, `index.html`, `public/`, `scripts/`, `vite.config.ts`, `tsconfig.json`,
  `playwright.config.ts`: không có kết quả.
- `dist/` không chứa tệp ảnh nào và JS/HTML build không chứa chuỗi `research`.
- Vite chỉ chép `public/` vào bản build; `research/` nằm ngoài `public/` và không được import.

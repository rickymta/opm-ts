# Đặc tả giao diện — Băng Sóng Bạc

Phiên bản 1 · 30/11/2026 · Áp dụng cho client React trong `src/`. Tài liệu này là đầu vào trực tiếp cho hai nhóm triển khai: **nhóm nền tảng** (token, khung ứng dụng, thành phần dùng chung, màn trận) và **nhóm màn meta** (`src/ui/screens/meta/**`). Mỗi màn có mục **Khác với mã hiện tại** liệt kê việc phải làm.

---

## 1. Nguyên tắc và phạm vi

| # | Nguyên tắc |
|---|---|
| 1.1 | Atlas `research/ui-atlas/` (15 nhóm, 181 ảnh) chỉ dùng để đối chiếu **chức năng** và **thứ tự thao tác** (cái gì cần thấy trước khi bấm, trạng thái nào phải có). Không sao chép bố cục, biểu tượng, hình, tên hay chữ trong ảnh. |
| 1.2 | `research/one-piece/` chỉ dùng cho **hướng mỹ thuật hàng hải** (hải đồ, vải buồm, đồng, nhấn san hô) và **chức năng** luồng chọn phe (người hướng dẫn chung → chọn phe → người hướng dẫn của phe tiếp quản sau khi lưu). Không dùng nhân vật, tên, ảnh hay bảng chân dung One Piece trong tệp đó. |
| 1.3 | Nhân vật và hình **nguyên bản**: ba người hướng dẫn `mentor_common` (Lão Đăng), `mentor_marine` (Hạm trưởng Thạch Vi), `mentor_pirate` (Thuyền trưởng Gió Nồm) và toàn bộ chân dung SVG trong `src/ui/art/`. Bảng ảnh thay thế `src/ui/art/portraitImages.ts` (`PORTRAIT_IMAGES`) **giữ rỗng**; không trỏ tới `research/`. |
| 1.4 | Không đòi dữ liệu hay endpoint server chưa có. Mọi màn chỉ dùng `src/contracts/*.ts` hiện tại: `Profile`, `ProfileDerived`, `ContentCatalog`, `BattleView`, `BattleReport`, các lệnh trong `game.commands`. Hệ thống chỉ có trong atlas (kho, trang bị, sự kiện…) **không có route**; Trạm Tiếp Tế (4.17) và Bang Hội (4.18) là tính năng có hợp đồng và endpoint riêng (`api.ts`, `guild.ts`) — xem mục 5. |
| 1.5 | Giữ nguyên: mọi `data-testid`, ID nội dung, khoá i18n đang có, router hash (`src/app/route.ts`), luật trận, **vị trí tướng trên lưới 2×3 của hai phe** (desktop: ta trái, địch phải; mobile: địch trên, ta dưới; hàng trước luôn quay về phía đối phương). Chế độ cửa sổ game (3.11) theo quy ước desktop: ta trái, địch phải. |
| 1.6 | Mỗi trạng thái quan trọng luôn có **chữ hoặc biểu tượng** đi kèm màu (chọn, khoá, nguy hiểm, mục tiêu, thắng/thua, đã nhận). Không trạng thái nào chỉ dựa vào màu. |
| 1.7 | Mỗi trạng thái của một màn có **đúng một** nút `variant="primary"`. Các nút khác là `secondary`, `ghost` hoặc `danger`. |
| 1.8 | Không ảnh raster, không font nhúng, không bộ icon ngoài (theo `src/ui/art/README.md`). Font vẫn là `--font` (system-ui). |

Thuật ngữ hiển thị dùng trong tài liệu: Bến cảng (màn `#/`), Hải đồ (chiến dịch), Thuỷ thủ đoàn (danh sách nhân vật), Chiêu mộ (giấy chiêu mộ + thử thách), Đấu trường (đấu băng đối thủ), Sĩ Khí (năng lượng trận), Đồng Vàng (`materials`), Hải Lệnh (`tokens`), Lệnh Thuyền Trưởng (`PolicyId`), Ra khơi (bắt đầu trận). Xem bảng đổi nhãn ở 3.6.

---

## 2. Token thiết kế

Tệp: `src/ui/theme/tokens.css` (giá trị), `src/ui/theme/base.css` (áp dụng). Quy tắc: **giữ tên biến đang có, đổi giá trị**; chỉ thêm biến mới khi chưa có biến tương ứng.

### 2.1 Màu

Bảy màu gốc do người dùng chốt được đánh dấu ★. Các màu còn lại suy ra từ bảy màu đó.

| Vai trò | Biến CSS | Hex | Giá trị cũ | Ghi chú dùng |
|---|---|---|---|---|
| ★ Nền biển sâu (nền trang) | `--bg-0` | `#102B33` | `#07141c` | `body`, nền khung màn |
| Nền sâu hơn (thanh trên, thanh dưới, ô bị khoá) | `--bg-deep` *(mới)* | `#0B2027` | — | thay `rgba(7,20,28,.94)` ở `.topbar`, `.nav` |
| ★ Bề mặt (panel, thẻ) | `--bg-1` | `#163941` | `#0b1d28` | `Panel`, `Dialog`, thẻ danh sách |
| Bề mặt nổi (thẻ trong panel, ô lưới, mục đang chọn) | `--bg-2` | `#1C444E` | `#102a38` | xem giới hạn chữ ở 2.2 |
| Hover / nhấn | `--bg-3` | `#1F4A54` | `#173a4c` | chỉ là trạng thái tạm; chữ trên nó luôn `--text` |
| Viền trang trí (chia khối) | `--line` | `#2E5A63` | `#1f4a5f` | không dùng làm viền của điều khiển |
| Viền điều khiển (input, nút phụ, ô trống, thẻ bấm được) | `--line-strong` | `#6E9A95` | `#2f6f8c` | ≥ 3:1 trên `--bg-0/1/2` |
| ★ Chữ sáng | `--text` | `#F8E9CB` | `#e9f5fb` | chữ chính |
| ★ Chữ phụ | `--text-dim` | `#ACC5BC` | `#a9c2cf` | phụ đề, nhãn |
| Chữ mờ (chú thích ít quan trọng) | `--text-faint` | `#8FAAA3` | `#7f9aa8` | **chỉ** trên `--bg-0`, `--bg-1`, `--bg-deep` |
| Chữ/viền vô hiệu | `--disabled-fg` *(mới)* | `#6E8A86` | — (đang dùng `--text-faint`) | luôn kèm viền nét đứt + biểu tượng/khoá |
| ★ Nút chính, điểm nhấn đồng | `--amber` | `#EFBC6E` | `#ffb347` | nền `.btn--primary`, viền boss, thẻ nhắc hướng dẫn |
| Đồng — hover | `--amber-hover` *(mới)* | `#F5CC8A` | — (`#6bccff` cứng trong Button.css) | |
| Đồng — nhấn | `--amber-press` *(mới)* | `#E0AE62` | — | |
| Đồng — nền nhạt 16 % | `--amber-soft` | `rgba(239,188,110,.16)` | `rgba(255,179,71,.16)` | chỉ trên `--bg-0`/`--bg-1` |
| ★ Trạng thái chọn / mục tiêu hợp lệ / liên kết | `--signal` | `#6ED9C1` | `#3fb8ff` | `aria-pressed`, `aria-current`, ô đang nhắm, liên kết |
| Ngọc — đậm (viền khung chân dung phe ta, vùng ảnh hưởng) | `--signal-dim` | `#4FB8A2` | `#2386c2` | |
| Ngọc — nền nhạt 16 % | `--signal-soft` | `rgba(110,217,193,.16)` | `rgba(63,184,255,.14)` | |
| ★ Cảnh báo, lỗi, nguy hiểm | `--danger` | `#F4907D` | `#ff6b5e` | lỗi, đòn sắp tới, bỏ cuộc, mất kết nối |
| San hô — nền nhạt 16 % | `--danger-soft` | `rgba(244,144,125,.16)` | `rgba(255,107,94,.16)` | |
| Thành công / đã xong / đã nhận | `--ok` | `#9FD98A` | `#4fe0a8` | |
| Thành công — nền nhạt 16 % | `--ok-soft` | `rgba(159,217,138,.16)` | `rgba(79,224,168,.14)` | |
| Phe ta | `--ally` | `#7CC4F2` | `#3fb8ff` | nhãn "Ta", vạch góc ô lưới phe ta |
| Phe địch | `--enemy` | `#F08BA8` | `#ff8a5c` | nhãn "Địch", khung bát giác chân dung địch |
| Sĩ Khí | `--energy` | `#F5D06B` | `#ffd76a` | `EnergyPips`, ô đang hành động |
| Máu | `--hp` | `#9FD98A` | `#4fe0a8` | = `--ok` |
| Máu thấp (≤ 30 %) | `--hp-low` | `#F4907D` | `#ff6b5e` | = `--danger`, kèm số % |
| Khiên | `--shield` | `#B9DCF0` | `#b9e6ff` | |
| Chữ tối trên nền màu (đồng, ngọc, san hô, xanh lá, vàng) | `--text-on-accent` | `#102B33` | `#06121a` | = `--bg-0` |
| Vòng focus | `--focus` *(mới)* | `#F8E9CB` | — (đang dùng `--amber`) | `outline: 2px solid; outline-offset: 2px` |
| Nền phủ (hộp thoại, bottom sheet) | `--scrim` *(mới)* | `rgba(6,20,24,.72)` | `rgba(3,9,13,.78)` cứng trong Dialog.css | |
| Bóng nổi | `--shadow-1` *(mới)* | `0 2px 8px rgba(0,0,0,.35)` | — | thẻ nổi |
| Bóng hộp thoại/sheet/toast | `--shadow-2` *(mới)* | `0 8px 32px rgba(0,0,0,.5)` | cứng trong từng tệp | |

Màu cứng phải bỏ (thay bằng token): `#6bccff` (Button.css), `#2a1a1f` (ToastHost.css), `#2b2210` (ConnectionBanner.css), `rgba(7,20,28,.94/.97)` (Shell.css), `rgba(7,20,28,.82)` (BattleScreen.css `.bt-end` → `--scrim`), `rgba(63,184,255,.04)` (lưới nền base.css — bỏ hẳn, xem 2.9).

### 2.2 Tỷ lệ tương phản (tính theo công thức WCAG 2.x, độ chói tương đối sRGB)

Ngưỡng: chữ thường AA ≥ 4.5; chữ lớn (≥ 24 px, hoặc ≥ 18.66 px đậm) và thành phần giao diện/biểu tượng AA ≥ 3.0.

**Chữ và biểu tượng trên các nền tối**

| Màu chữ \ nền | `--bg-deep` #0B2027 | `--bg-0` #102B33 | `--bg-1` #163941 | `--bg-2` #1C444E | `--bg-3` #1F4A54 |
|---|---|---|---|---|---|
| `--text` #F8E9CB | 14.01 AA | 12.37 AA | 10.33 AA | 8.82 AA | 8.08 AA |
| `--text-dim` #ACC5BC | 9.17 AA | 8.10 AA | 6.76 AA | 5.77 AA | 5.29 AA |
| `--text-faint` #8FAAA3 | 6.76 AA | 5.97 AA | 4.98 AA | **4.25 ✗** | **3.90 ✗** |
| `--amber` #EFBC6E | 9.67 AA | 8.54 AA | 7.13 AA | 6.09 AA | 5.58 AA |
| `--signal` #6ED9C1 | 9.89 AA | 8.73 AA | 7.29 AA | 6.22 AA | 5.71 AA |
| `--danger` #F4907D | 7.30 AA | 6.45 AA | 5.39 AA | 4.60 AA | **4.22 ✗** |
| `--ok` #9FD98A | 10.21 AA | 9.02 AA | 7.53 AA | 6.43 AA | 5.89 AA |
| `--ally` #7CC4F2 | 8.83 AA | 7.80 AA | 6.51 AA | 5.56 AA | 5.10 AA |
| `--enemy` #F08BA8 | 7.17 AA | 6.33 AA | 5.29 AA | 4.51 AA (sát ngưỡng) | **4.14 ✗** |
| `--energy` #F5D06B | 11.29 AA | 9.97 AA | 8.33 AA | 7.11 AA | 6.52 AA |
| `--shield` #B9DCF0 | 11.65 AA | 10.29 AA | 8.59 AA | 7.33 AA | 6.72 AA |
| `--signal-dim` #4FB8A2 (viền) | — | 6.15 ≥3 | 5.14 ≥3 | 4.39 ≥3 | — |
| `--line-strong` #6E9A95 (viền điều khiển) | 5.37 ≥3 | 4.75 ≥3 | 3.96 ≥3 | 3.38 ≥3 | 3.10 ≥3 |
| `--line` #2E5A63 (trang trí) | 2.21 | 1.95 | 1.63 | — | — |
| `--disabled-fg` #6E8A86 | 4.51 | 3.99 | 3.33 | 2.84 | 2.61 |
| `--focus` #F8E9CB (vòng focus, cách 2 px nên đứng trên nền) | 14.01 | 12.37 | 10.33 | 8.82 | — |

**Chữ tối `--text-on-accent` #102B33 trên nền màu** (dùng cho nút và huy hiệu đặc)

| Nền | Tỷ lệ | Kết luận |
|---|---|---|
| `--amber` #EFBC6E (nút chính) | 8.54 | AA (AAA) |
| `--amber-hover` #F5CC8A | 9.81 | AA |
| `--amber-press` #E0AE62 | 7.35 | AA |
| `--signal` #6ED9C1 (huy hiệu "Đang chọn" đặc, nút bật) | 8.73 | AA |
| `--danger` #F4907D (huy hiệu lỗi đặc, nút xác nhận bỏ cuộc) | 6.45 | AA |
| `--ok` #9FD98A (huy hiệu "Đã nhận" đặc) | 9.02 | AA |
| `--energy` #F5D06B (chấm Sĩ Khí có số) | 9.97 | AA |

**Nền nhạt 16 % (pha trên nền đứng dưới)**

| Nền nhạt | Hex sau pha | `--text` | `--text-dim` | Chữ cùng màu nhấn |
|---|---|---|---|---|
| ngọc trên `--bg-0` | #1F474A | 8.51 | 5.57 | 6.00 AA |
| ngọc trên `--bg-1` | #245355 | 7.17 | 4.69 | 5.06 AA |
| đồng trên `--bg-0` | #34423C | 8.80 | 5.76 | 6.07 AA |
| đồng trên `--bg-1` | #394E48 | 7.43 | — | 5.13 AA |
| san hô trên `--bg-0` | #343B3F | 9.50 | 6.22 | 4.95 AA |
| san hô trên `--bg-1` | #3A474B | 8.02 | — | **4.18 ✗** |
| xanh lá trên `--bg-1` | #2C534D | 7.14 | — | — |
| bất kỳ nền nhạt nào trên `--bg-2` | — | ≥ 6.25 | ≤ 4.60 | ngọc 4.42 ✗, đồng 4.49 ✗, san hô 3.66 ✗ |

**Các cặp không đạt hoặc có rủi ro — cách dùng an toàn (không đổi 7 màu gốc)**

| Vấn đề | Số đo | Quy tắc bắt buộc |
|---|---|---|
| `--text-faint` trên `--bg-2`/`--bg-3` | 4.25 / 3.90 | Trên bề mặt nổi dùng `--text-dim` thay `--text-faint`. Lint thủ công: không có `.mt-faint` bên trong `.sg__cell`, thẻ danh sách đang chọn, `.bt-unit`. |
| `--danger` (#F4907D) và `--enemy` làm chữ nhỏ trên `--bg-3` | 4.22 / 4.14 | Nút `danger` khi hover đổi chữ sang `--text`, giữ viền san hô. Không đặt chữ san hô/hồng trên nền hover. |
| Chữ san hô trên nền san hô nhạt đặt trên `--bg-1` | 4.18 | Trong `Notice` tone danger, `InlineError`, dải mất kết nối: chữ dùng `--text`, chỉ biểu tượng và viền trái dùng `--danger` (biểu tượng cần ≥ 3:1 → đạt). |
| Mọi chữ màu nhấn trên nền nhạt đặt trên `--bg-2` | 3.66–4.49 | Không đặt nền nhạt lên `--bg-2`. Ô lưới đang chọn dùng nền `--signal-soft` trên `--bg-1` (ô lưới đổi nền gốc sang `--bg-1`, xem 3.5). |
| ★ **Ngọc `--signal` (chọn) và đồng `--amber` (nút chính) gần như cùng độ chói** | **1.02 : 1** | Với người mù màu đỏ–lục, hai màu này dễ lẫn. Trạng thái chọn **luôn** có: viền 2 px (nút chính không có viền riêng), biểu tượng `check` 16 px và/hoặc chữ "Đang chọn"; nút chính luôn là khối đặc có chữ tối, mục chọn luôn là viền + nền nhạt có chữ sáng. Không bao giờ dùng nền ngọc đặc cho điều khiển nằm cạnh nút chính. |
| San hô `--danger` và đồng `--amber` | 1.32 : 1 | Cảnh báo luôn có biểu tượng `warning` + chữ; nhắc nhở hướng dẫn (đồng) dùng biểu tượng `flag`/`info`. |
| `--enemy` (hồng san hô, tông 342°) và `--danger` (tông 9°) chỉ cách 27° | — | Phe địch luôn có nhãn "Địch" + biểu tượng `skull` ở tiêu đề lưới và khung chân dung bát giác; ô bị đe doạ dùng hoạ tiết sọc chéo + `warning`, không dùng màu phe. |
| Sĩ Khí `--energy` và đồng `--amber` | 1.17 : 1 | Chấm Sĩ Khí luôn kèm số "3/5" và nhãn "Sĩ Khí"; ô đang hành động có hình thoi ◆ dưới ô. |
| `--line` làm viền điều khiển | 1.63 trên `--bg-1` | Chỉ dùng chia khối. Viền của ô trống, input, nút phụ, thẻ bấm được dùng `--line-strong`. |

### 2.3 Khoảng cách

| Biến | px | Dùng cho |
|---|---|---|
| `--sp-1` | 4 | khe biểu tượng–chữ trong chip |
| `--sp-2` | 8 | khe giữa nút trong một hàng, khe trong thẻ |
| `--sp-3` | 12 | khe giữa phần tử trong cụm (mobile), đệm thẻ danh sách |
| `--sp-4` | 16 | lề mobile, khe giữa cụm (mobile), đệm panel mobile |
| `--sp-5` | 24 | khoảng cột desktop, khe giữa cụm (desktop), đệm panel desktop |
| `--sp-6` | 32 | lề desktop, khe trước khối lớn |
| `--sp-7` *(mới)* | 48 | khe đầu/cuối màn kết quả, màn tân thủ |
| `--sp-8` *(mới)* | 64 | khe trang đăng nhập |

Quy tắc: khe **giữa cụm** = 24 desktop / 16 mobile; khe **trong cụm** = 12 desktop & mobile; khe giữa các mục danh sách = 8.

### 2.4 Bo góc, viền, bóng

| Biến | Giá trị | Cũ | Dùng cho |
|---|---|---|---|
| `--radius-1` | 4 px | 4 | chip, tag, ô lưới mini (`MiniGrid`) |
| `--radius-2` | 8 px | 8 | nút, input, thẻ danh sách, ô lưới `SlotGrid`, toast |
| `--radius-3` | 12 px | 14 | panel, hộp thoại desktop |
| `--radius-sheet` *(mới)* | 16 px | — | hai góc trên của bottom sheet |
| `--bw-1` *(mới)* | 1 px | — | viền mặc định |
| `--bw-2` *(mới)* | 2 px | — | chọn, mục tiêu hợp lệ, ô đang hành động, focus |
| `--bw-3` *(mới)* | 3 px | — | vạch nhấn trái (thông báo), vạch dưới tab đang mở, vạch che chắn |

Bỏ kiểu "cắt góc" khoa học viễn tưởng: `clip-path` và chấm `::after` của `.btn`, vạch góc `.panel__tick`, vạch tín hiệu ngắn dưới `.mt-screen__head` và `.topbar::after`. Thay bằng góc bo `--radius-2`/`--radius-3` và đường kẻ đơn `--line`. Điểm nhấn hàng hải: tiêu đề panel có biểu tượng mỏ neo nhỏ thay chấm tròn (`.panel__title::before` dùng mask SVG nội tuyến 12 px, màu `--pc`).

### 2.5 Chữ

Font: `--font` (system-ui). Số liệu: `font-variant-numeric: tabular-nums` (lớp `.num`). **Không chữ nào nhỏ hơn 12 px** (hiện màn trận có 9–11 px — phải sửa, xem 4.8).

| Cấp | Biến cỡ | Cỡ / dòng | Đậm | Dùng cho |
|---|---|---|---|---|
| Hiển thị | `--fs-3xl` *(mới)* | 40 / 48 | 800 | "Thắng"/"Thua" ở kết quả (desktop), tên game ở đăng nhập (desktop) |
| Tiêu đề màn desktop | `--fs-2xl` | 28 / 36 | 700 | `h1` ≥ 768 px |
| Tiêu đề màn mobile, H2 desktop | `--fs-xl` | 22 / 28 | 700 | `h1` < 768 px; tên khu, tên màn ở chi tiết |
| H3, tiêu đề panel | `--fs-lg` | 18 / 26 | 700 | `.panel__title`, tên thuỷ thủ trong thẻ lớn |
| Thân | `--fs-md` | **16** / 24 | 400 | đoạn văn, nút (600) — cũ 15 |
| Phụ | `--fs-sm` | **14** / 20 | 400–600 | phụ đề, mô tả, nhãn trường — cũ 13 |
| Chú thích | `--fs-xs` | 12 / 16 | 600 | chip, tag, nhãn hàng/cột, chữ trong ô lưới, nhãn thanh dưới |
| Số liệu lớn | `--fs-2xl` | 28 / 36 | 700 `.num` | tổng điểm Arena, số thưởng ở kết quả |
| Số liệu thường | `--fs-lg` | 18 / 26 | 700 `.num` | Đồng Vàng/Hải Lệnh trong panel, cấp |

Thêm biến dòng: `--lh-tight: 1.2` (tiêu đề), `--lh-body: 1.5` (thân), `--lh-ui: 1.25` (nút, chip). Lời thoại tân thủ: 18 / 28 desktop, 16 / 26 mobile.

### 2.6 Chân dung

Đổi giá trị trong `src/ui/art/Portrait.css`; tên cỡ giữ nguyên, `PortraitSize` không đổi.

| Cỡ | Cũ | Mới | Mức chi tiết | Dùng ở |
|---|---|---|---|---|
| `xs` | 28 | 28 | low | **chỉ phần tử không chọn được**: dải thứ tự lượt, người đang hành động trong bảng lệnh, nhật ký, ý định địch. Không dùng trong danh sách chọn. |
| `sm` | 44 | **48** | low | **danh sách**: thuỷ thủ dự bị ở đội hình, danh sách Thuỷ thủ đoàn, danh sách băng đối thủ, boss trong hải đồ, Đèn Hiệu, người dẫn trong thẻ phe, ô lưới đội địch xem trước, ô lưới trận trên mobile |
| `md` | 72 | 72 | high | **đội hình**: ô lưới bố trí (desktop + mobile), ô lưới trận desktop, thẻ nhắc hướng dẫn, người dẫn ở bảng hướng dẫn trận |
| `lg` | 120 | 120 | high | hồ sơ thuỷ thủ trên mobile, người hướng dẫn ở tân thủ trên mobile, nhân vật mới mở ở kết quả, bảng xem đơn vị trận, boss ở chi tiết màn |
| `xl` | 220 | **160** | high | **hồ sơ thuỷ thủ desktop**, người hướng dẫn ở tân thủ desktop. Bỏ `max-width:100%; height:auto` (cỡ cố định 160). |

Quy ước khung giữ nguyên: phe ta góc bo, phe địch bát giác, boss viền `--amber` + vương miện; `dimmed` = xám + 45 % — luôn kèm chữ "Chưa có"/"Đã ngã".

### 2.7 Vùng chạm, kích thước điều khiển

| Phần tử | Kích thước | Ghi chú |
|---|---|---|
| Mọi nút, liên kết dạng nút, ô lưới, mục danh sách, tab, chip lọc | tối thiểu 44 × 44 | `--tap: 44px` (giữ) |
| `Button` md / sm | cao 44, đệm ngang 16 / 12 | `sm` chỉ nhỏ chữ (14), **không** nhỏ hơn 44 |
| `Button` lg | cao 52, đệm ngang 24, chữ 18 | nút chính của màn |
| `IconButton` | 44 × 44, biểu tượng 20 | |
| Input, select | cao 44, chữ 16 (tránh iOS phóng to) | |
| Tag / chip trạng thái (không bấm) | cao 24, chữ 12, biểu tượng 12–14 | không cần 44 vì không tương tác |
| Mục danh sách có chân dung 48 | cao tối thiểu 64, đệm 8 / 12 | |
| Khoảng cách giữa hai vùng chạm kề nhau | ≥ 8 | |

### 2.8 Lưới bố cục và điểm gãy

CSS không cho dùng biến trong `@media`; dùng số trực tiếp và ghi chú tên điểm gãy.

| Tên | Khoảng rộng | Cột | Lề | Khoảng cột | Khung | Điều hướng |
|---|---|---|---|---|---|---|
| mobile | < 768 | 4 (luồng một cột) | 16 | 12 | đầy chiều rộng | thanh dưới 64 px |
| trung gian | 768–1199 | 8 | 24 | 16 | đầy chiều rộng | thanh dưới 64 px |
| desktop | ≥ 1200 | 12 | 32 | 24 | `max-width: 1440px` căn giữa | tab trong thanh trên |

Ở mốc **1440 × 900**: chiều rộng nội dung = 1440 − 2×32 = 1376; một cột = (1376 − 11×24)/12 = **92,67 px**. Bề rộng theo số cột: 1 cột 93 · 2 → 209 · 3 → 326 · 4 → 443 · 5 → 559 · 6 → 676 · 7 → 793 · 8 → 909 · 9 → 1026 · 10 → 1143 · 11 → 1259 · 12 → 1376. Chiều cao khả dụng cho nội dung = 900 − 64 (thanh trên) − 24 (đệm trên) − 32 (đệm dưới) = **780 px**.

Ở mốc **360**: chiều rộng nội dung = 328. Chiều cao tham chiếu 360 × 740 (dự án Playwright `mobile-360`); chiều cao khả dụng khung đầy đủ = 740 − 56 − 64 = **620 px**.

Quy tắc ánh xạ trung gian: bố cục desktop "cột 1–8 / 9–12" → trung gian "cột 1–5 / 6–8"; "cột 1–4 / 5–12" → "cột 1–3 / 4–8"; bố cục căn giữa "cột 3–10" → "cột 1–8". Bottom sheet chỉ dùng < 768; từ 768 trở lên chi tiết nằm cạnh danh sách.

**Ngoại lệ — chế độ cửa sổ game:** `STAGE_QUERY` (3.11) được xét **trước** bảng trên, cho mọi route. Khi khớp (viewport ngang ≥ 4:3, rộng ≥ 768, cao ≥ 540), toàn bộ ứng dụng dựng trong sân khấu 1600 × 900–1000 px thiết kế co giãn nguyên khối:
- mọi route, cùng đăng nhập và màn chờ, là **cảnh** dựng riêng (3.13, chương 4): bố cục neo theo mép sân khấu ở px thiết kế, không dùng lưới cột của bảng trên;
- route chưa có cảnh (hiện không có) rơi về **lớp trang** dự phòng (3.12): luôn là hàng **desktop** của bảng trên ở px thiết kế, bất kể viewport thật. Trang rộng 1600 nên `.shell__inner` chạm trần `max-width: 1440px`: một cột = (1440 − 11 × 24) / 12 = **98** px thiết kế (4 cột 464, 5 cột 586, 8 cột 952).

Bảng điểm gãy theo viewport thật chỉ còn áp khi viewport **không** khớp (rộng < 768, dọc/gần vuông, hoặc thấp hơn 540).

Thay mọi `@media (min-width: 900px)` / `(max-width: 899px)` hiện có bằng 768/767; các khối cần hai cột rộng (cột phải màn trận, chi tiết Thuỷ thủ đoàn 8 cột) dùng 1200/1199 như ghi ở từng màn. `useMediaQuery('(min-width: 900px)')` trong `BattleScreen.tsx` và `StageDetail.tsx` đổi theo.

### 2.9 Nền và hoạ tiết hàng hải

- `body`: nền đặc `--bg-0`, **bỏ** lưới 32 px. Có thể thêm một lớp đường đồng mức hải đồ: SVG nội tuyến (data URI) gồm 3–4 đường cong, nét 1 px `rgba(172,197,188,.06)`, lặp 480 px, `background-attachment: fixed`. Không được làm giảm tương phản chữ quá 0,1 (đo lại nếu thêm).
- Panel: nền `--bg-1` phẳng (bỏ gradient `--bg-2 → --bg-1`), viền `--line` 1 px, bo `--radius-3`.
- Hải đồ (màn chiến dịch) được phép dùng nền "giấy hải đồ" tối: `--bg-1` + đường kẻ ô 64 px `rgba(248,233,203,.04)` và la bàn trang trí SVG 96 px ở góc phải trên mỗi khu (`aria-hidden`).

### 2.10 Chuyển động

| Biến | Giá trị (cũ) | Dùng cho |
|---|---|---|
| `--dur-fast` | 120 ms (120) | hover, nhấn, đổi màu viền |
| `--dur` | 200 ms (220) | hiện toast, đổi người nói ở tân thủ, mở chip |
| `--dur-slow` | 320 ms (420) | mở bottom sheet, lớp phủ kết thúc trận |
| `--ease` *(mới)* | `cubic-bezier(.2,.8,.2,1)` | mọi chuyển động vào |

Giảm chuyển động (`html[data-motion='reduced']`, suy từ `Settings.reducedMotion` qua `prefs.motionReduced` — đã có):
- Không dịch chuyển/phóng to (`transform`) ở bất kỳ đâu; chỉ được mờ dần ≤ 100 ms hoặc hiện ngay.
- `.mt-pulse` (nhấp nháy gợi ý) **tắt**, thay bằng viền tĩnh 2 px `--amber` + tag "Gợi ý" (biểu tượng `flag`).
- `scrollIntoView` dùng `behavior: 'auto'` (đã làm ở hải đồ, cần áp cho mọi nơi).
- Bottom sheet, toast, hộp thoại: hiện ngay hoặc mờ 100 ms.
- Hiệu ứng trận (`VfxLayer`) đã nhận `reducedMotion`; số sát thương vẫn hiện (không bay), giữ 600 ms rồi ẩn.
- Thay `@keyframes rise-in` bằng `fade-in` khi reduced (đã có cho toast/dialog; áp cho `.app__route`).

### 2.11 Lớp xếp chồng (giữ)

`--z-nav 20 · --z-sticky 30 · --z-overlay 40 · --z-dialog 50 · --z-toast 60`. Thêm `--topbar-h: 56px` (mobile, cũ 52) và `--topbar-h-lg: 64px` (≥ 1200); `--bottomnav-h: 64px` (cũ 60).

### 2.12 Vật liệu cửa sổ game (chỉ trong `.stage`)

Các cảnh của cửa sổ game (3.11–3.13) dùng một bộ vật liệu hàng hải riêng: giấy hải đồ, nét mực, khung truyện tranh nhiều lớp, biển sâu, vải buồm sáng, đồng thau, nhấn san hô. Tệp: `src/ui/stage/stage.css` (vật liệu), `backdrop.css` + `StageBackdrop.tsx` (nền). Mọi vật liệu là CSS/SVG nội tuyến, không ảnh ngoài.

**Biến bổ sung** (khai báo trên `.stage`, cộng với token 2.1):

| Biến | Giá trị | Dùng cho |
|---|---|---|
| `--paper` / `--paper-2` | `#f3e7c9` / `#e4d3aa` | nền giấy hải đồ, hàng chọn trên giấy |
| `--paper-bg` | gradient: kinh vĩ tuyến mờ 36/48 px + vân sợi + loang ố, trên `--paper` | nền `.st-paper`, `.st-frame--paper` |
| `--ink` / `--ink-soft` | `#1b2a33` / `#3f5661` | viền mực, chữ trên giấy / chữ phụ trên giấy |
| `--brass` / `--brass-hi` / `--brass-lo` | `#c9973f` / `#efc56e` / `#8f6a26` | bảng tên, viền ô biểu tượng, công tắc bật, huy hiệu |
| `--coral` | `#f0806a` | cảnh báo, nút nguy hiểm, thanh tiến độ cảnh báo |
| `--sea` / `--sea-1` | `var(--bg-deep)` / `var(--bg-1)` | khung tối |

**Lớp vật liệu:**

| Lớp | Hình | Khi dùng |
|---|---|---|
| `.st-paper` (`--note` ghim nghiêng −1,2°, `--scroll` cuộn giấy có hai trục) | giấy hải đồ, viền mực 3, góc bo lệch, chữ `--ink` 18 | nội dung **đọc**: truyện, ghi chú, giải thích, thông báo "không tìm thấy" |
| `.st-frame` (`--dark` biển sâu, `--paper` giấy) | khung truyện tranh: viền mực dày + hai lớp lệch phía sau (đồng thau, xanh biển) | bảng nội dung lớn (chi tiết, thẻ chọn phe, thẻ đăng nhập) |
| `.st-window` (+ `__title`, `__body`) | khung tối căn giữa (left 50 %, top 52 %, rộng 720), bảng tên đè mép trên | cửa sổ giữa sân khấu (cài đặt, màn chờ, Đấu trường chưa mở) |
| `.st-plate` | bảng tên đồng thau, đinh tán hai đầu | tiêu đề khối, nhãn khung |
| `.st-chip` (`--ok`, `--warn`, `--lock`, `--info`, `--brass`) | nhãn nhỏ: màu + biểu tượng + chữ | trạng thái; luôn có biểu tượng/chữ (1.6); có bản phối riêng khi nằm trên giấy |
| `.st-btn` (`--sm`, `--ghost`, `--danger`, `--block`) | nút phụ khối tối, viền đồng thau khi hover | hành động phụ; nút chính vẫn là `StageCta` / `.btn--primary` |
| `.st-row` | hàng/thẻ chọn; đang chọn (`aria-pressed`/`aria-current`/`aria-selected`) có vạch trái; `data-locked` nét đứt, xám | danh sách chọn |
| `.st-stat` (`__label`, `__value`) | dòng thông số có đường chấm dẫn | chỉ số, thống kê |
| `.st-meter` (`--value` 0–1; `--coral`) | thanh tiến độ khung đồng | cấp, tiến độ |
| `.st-rule` | vạch mực có mặt la bàn ở giữa | ngăn khối |
| `.st-dialogue` (`__name`, `__hint`) | hộp thoại kiểu truyện dính đáy | hội thoại người dẫn |
| `.st-ribbon` (`--ok`, `--warn`, `--neutral`) | băng rôn nghiêng, hai đuôi gấp | tiêu đề kết quả trận |
| `.st-switch` (`StageSwitch`) | công tắc đồng thau, `role="switch"` + `aria-checked`, chữ trạng thái cạnh công tắc | bật/tắt (cài đặt, thao trường) |
| `.st-figure` (`--ally`, `--enemy`, `--frame`, `--bare`) | hình nhân vật đứng có bóng tiếp đất, rộng theo `--figure-w` | nhân vật đứng (quy tắc dưới) |

**Chọn nền khối:** giấy (`.st-paper`, `.st-frame--paper`) cho nội dung để đọc và tài liệu "trong thế giới" (hải đồ, ghi chú, truyện, thẻ phe, đăng nhập); khung biển sâu (`.st-frame--dark`, `.st-window`, `.st-panel`) cho bảng điều khiển, chi tiết có nút, HUD đè lên tranh; đồng thau (`.st-plate`, `--brass*`) chỉ cho tên/nhãn, huy hiệu và trạng thái bật — không dùng làm nền vùng chữ dài. Trên giấy, chữ luôn `--ink`/`--ink-soft`; trên nền tối, chữ `--text`/`--text-dim`; chữ đặt thẳng lên tranh dùng `.st-outline`.

**Nền (`StageBackdrop`, `aria-hidden`):**

| `kind` | Hình | Dùng ở |
|---|---|---|
| `chart` | giấy hải đồ: đường hướng la bàn, bờ biển gạch chéo, số đo sâu, hoa gió (SVG) | Hải đồ, Không tìm thấy |
| `deck` | ván boong, đường xảm, lan can (SVG) | Đấu trường, Kết quả |
| `cabin` | phòng thuyền trưởng: vách ván, ô cửa tròn, đèn treo (SVG) | Chiêu mộ, Thuỷ thủ đoàn, Bang Hội (đã vào bang) |
| `sea` (mặc định) | trời + mặt trời/trăng, mây, biển có sóng trôi (SVG); `tone` đổi bảng màu | Đăng nhập, Màn chờ, Hồi kết, Trạm Tiếp Tế, Bang Hội (chưa vào bang); cửa sổ không tương thích (3.14) |
| `harbor` | ảnh `public/art/foosha.jpg` làm mờ, tối dần (ảnh duy nhất) | Tân thủ, Cài đặt |

`tone` = `day` | `dusk` | `night`: đổi màu trời/biển của `sea`; với các nền khác chỉ phủ một lớp màu nhẹ (`dusk` hồng cam, `night` tối xanh). Sóng trôi tắt khi giảm chuyển động. `SceneFrame` cũng nhận một node tuỳ ý làm nền (vd. trời của Thao trường, phòng hải đồ của Bố trí đội).

**Hình nhân vật:** xem quy tắc khung và cắt ảnh ở 2.13 (`StageFigure`, `shape` `full`/`bust`).

**Cỡ chữ trong cảnh:** chữ nhìn thấy tối thiểu **16 px thiết kế**, thân **18 px** (thang chữ ở 2.13). Vì cảnh co giãn (2.8, 3.11), 16 px thiết kế còn 10,2 px thật ở scale 0,64 — đây là lý do không đặt chữ nhỏ hơn 16. Trong CSS của các cảnh (`src/ui/stage/*.css` trừ lớp trang, `*Scene.css`, `HubWorld.css`) không còn cỡ chữ dưới 16; cỡ 14 duy nhất còn lại là `.reschip__delta` của lớp trang dự phòng (`stage-page.css`).

### 2.13 Quy tắc thống nhất cửa sổ game và bộ kit

Mọi cảnh theo cùng một bộ quy tắc nhà (khung, chữ, màu, nút, hình nhân vật, bố cục, từ ngữ, chuyển động); thành phần dùng chung ở `src/ui/stage/` (`kit.tsx`, `kitExtra.tsx`, `SceneHud.tsx`, `useScrollFade.ts`, `stage.css`, `stage-kit.css`). Cảnh không tự vẽ lại thứ bộ kit đã có.

**Quy tắc nhà:**

| Chủ đề | Quy tắc |
|---|---|
| Dải đầu | `<h1>` `StageTitle` trái (left 0, top 14, 40/900); cụm phải (right 16, top 14, cao 72, khe 12) theo thứ tự tài nguyên → công cụ → tắt tiếng (56) → Cài đặt (56) → `nav-hub` (56) → `scene-back` (72, nền đồng). Nút ở cụm phải không có chú thích; nút trong thân cảnh có. Nhãn nút quay lại là "Về <đích>" |
| Chữ | tối thiểu 16, thân 18. Thang: `st-h1` 40/900 · `st-h2` 22/900 (`--brass-hi` trên nền tối, `--ink` trên giấy) · `st-h3` 18/900 · `st-plate` 22/900 · `st-num-xl` 40/900 · `st-num-lg` 30/900. Chữ viền chỉ qua `.st-outline`. Chỉ phông của ứng dụng |
| Màu | CSS cảnh chỉ dùng `--paper*`, `--ink*`, `--brass*`, `--coral`, `--sea*`, `--text*`, `--signal`, `--ok`, `--ally`, `--enemy` và các token vai trò; mỗi nghĩa một token (bí danh bên dưới) |
| Vai trò khung | cột chi tiết kết thúc bằng nút chính = `st-frame--paper` có dải chân; hộp điều khiển/chỉ số = `st-frame--dark` hoặc `st-frame--sm`; cửa sổ giữa = `st-window` + `st-plate`; ghi chú = `st-paper--note`; dải HUD = `st-panel` |
| Trạng thái | ok = `--ok` (`st-chip--ok`); khoá = xám nét đứt + biểu tượng khoá + chữ **"Chưa mở"** (`st-chip--lock`, `StageLockPlate`); đang chọn = vòng `--brass-hi` 4 px + vòng mực 3 px + nhô 8 + dấu check đồng; không dùng màu `--focus` cho chọn/mở. Huy hiệu = một `StageBadge` san hô |
| Nút | `StageCta` `md` (cao 84, chữ 34) cho hàng hành động/cửa sổ giữa, `sm` (64, chữ 26) cho chân cột; nút chính nằm **phải cùng** trong vùng. Phụ: `st-btn`, `st-btn--lg` (56, chữ 20). `st-btn--ghost` không trộn với `st-btn` thường trong cùng hàng. Không dùng `.btn`/`Button` của web trong thân cảnh. Tab: `StageTabs`. Bật/tắt: `StageSwitch`. Nhãn: `st-chip*`. Popover: `StagePopover` |
| Bố cục | HUD cách mép 16, nội dung cách trái/phải 24; nội dung từ top 130 tới bottom 24; khe 12 giữa phần tử cùng cụm, 24 giữa vùng; bo 12 (nút, hàng, chip), 14 (bảng); hai mức bóng; vùng cuộn dùng `st-scroll--fade` |
| Từ ngữ | đích: "Hải đồ", "Bố trí đội" ("Đội hình" chỉ là danh từ chỉ đội đang xếp), "Thuỷ thủ đoàn", "Chiêu mộ", "Đấu trường", "Bến cảng" (quay lại: "Về bến cảng"); tài nguyên: "Đồng Vàng", "Hải Lệnh", "Sĩ Khí"; sức mạnh: "Sức mạnh đội" + chip ngữ cảnh; nhãn cấp trên thẻ "C9" (ARIA "Cấp 9"). Biểu tượng: mở Bố trí đội dùng `play`, chỉ nút vào trận dùng `battle`, quay lại `back`, về sảnh `hub` |
| Chuyển động | hover nhô 3 + viền `--brass-hi`; nhấn dịch 1–2; focus `outline` 3 px `--focus` cách 3 (trên giấy: mực); thân cảnh vào bằng `st-enter` (mờ dần 200 ms + nhô 8); giảm chuyển động tắt các dịch chuyển này |

Hai ngoại lệ đã chốt: nút âm thanh và Cài đặt của sảnh ở góc dưới trái (chỉ đổi kiểu cho giống cụm phải); Bố trí đội và Trận giữ nguyên vị trí vùng của mình.

**Token bổ sung** (khai báo cùng 2.12 trên `.stage`, và trên `.app-err`, nền hộp thoại và toast khi `html[data-stage='on']` — để hộp thoại/toast ngoài sân khấu dùng cùng bảng màu):

| Token | Giá trị | Ghi chú |
|---|---|---|
| `--amber` / `--amber-press` | `var(--brass-hi)` / `var(--brass)` | bí danh trong sân khấu (toàn cục `--amber` là `#EFBC6E`, 2.1) |
| `--danger` | `var(--coral)` | một màu cảnh báo |
| `--ally-rim` / `--enemy-rim` | `var(--signal)` / `var(--enemy)` | viền hình nhân vật hai phe |
| `--ink-danger` / `--ink-ok` / `--ink-accent` | `#8a2a18` / `#1f5a2a` / `#7a2e1f` | chữ trạng thái/liên kết trên giấy |
| `--role-<vai trò>` / `--role-<vai trò>-bg` | tank `#7cc4f2`/`#2b7089` · striker `#f4907d`/`#b4472f` · healer `#9fd98a`/`#2f7a5c` · support `#efc56e`/`#8f6a26` · controller `#c1a8f2`/`#5a4a9a` · minion `#acc5bc`/`#4a6a72` · boss `#f0806a`/`#8a2a18` · device `#6ed9c1`/`#2f6f66` | `stage-kit.css`; dùng bởi `StageRoleBadge` và khối vai trò |
| `--focus` trong `.st-paper`/`.st-frame--paper` | `var(--ink)` | vòng focus đọc được trên giấy |

**Bộ kit:**

| Thành phần | Dùng cho | Ghi chú |
|---|---|---|
| `SceneHud` (+ `SceneHudMute`, `SceneHudSettings`, `SceneHudHome`, `SceneHudBack`) | cụm phải của dải đầu | 3.13 |
| `StageTabs` + `StageTabPanel` (`stageTabIds`) | tab kiểu bìa hồ sơ (`.st-ftabs`, cao 50, tab chọn 58, chữ 20/900, đếm và huy hiệu tuỳ chọn) | `role=tablist/tab/tabpanel`, `aria-selected`, Tab dừng ở tab đang chọn; `←/→` vòng, Home/End, bỏ qua tab vô hiệu, focus theo tab |
| `StagePopover` | bảng nổi neo vào nút (`placement` right/left/bottom/top, `align` start/center/end, `variant` dark/paper, `width` mặc định 400) | nút mở nhận `aria-expanded`, `aria-haspopup="dialog"`; popover `role="dialog"`, tiêu đề `h2.st-h2`; mỗi lúc một cái; đóng khi bấm ra ngoài, `Esc` (focus về nút mở), focus rời; tự kẹp trong hộp sân khấu (lề 8) |
| `StageFigure` | **khung hình nhân vật duy nhất** (`.st-figure`): `w`, `side` ally/enemy/neutral, `frame` card/frame/bare, `level` (bảng "C{n}", ARIA "Cấp {n}"), `role`, `name` (dải tên 16/900), `tall`, `boss`, `dimmed`, `tags`, `label`, `selected` | `label` = tên truy cập của ảnh (rỗng → `aria-hidden`); `selected` thêm vòng chọn và dấu check, `data-selected` |
| `StageBadge` | huy hiệu số/chấm san hô (tối thiểu 26) | có `label` → `role="img"`, không → `aria-hidden` |
| `StageRoleBadge` | đĩa vai trò 28 | `role="img"`, nhãn = tên vai trò |
| `StageLockPlate` | biển khoá (mặc định "Chưa mở") | chữ nhìn thấy |
| `StageCta` `size` | `md` (mặc định) / `sm` | xem quy tắc nút |
| `StageSwitch` với nhãn | hàng nhãn + công tắc (`.st-switch-row`, chữ 18/700, công tắc bên phải) | `children`/`caption` là nhãn nhìn thấy |
| `useScrollFade` + `.st-scroll--fade` | vùng cuộn có mờ dần mép trên/dưới chỉ khi tràn | đặt `data-overflow` |
| Lớp mới (`stage-kit.css`) | `.st-btn--lg`, `.st-frame--sm`, `.st-h2`, `.st-h3`, `.st-h2--rule`, `.st-num-xl`, `.st-num-lg`, `.st-chip--toggle`, `.st-input` (52), `.st-select` (44), `.st-range`, `.st-enter`, `.st-switch-row` | |

Biểu tượng mới trong `src/ui/art/Icon.tsx`: `search`, `surrender`, `quest`, `compare`, `guild`.

**Quy tắc khung và cắt ảnh chân dung:** ảnh trong `PORTRAIT_IMAGES` (`src/ui/art/portraitImages.ts`) mang `shape`: `full` (toàn thân, mặc định) hoặc `bust` (bán thân), và `focus` (vị trí lấy nét, mặc định `50% 50%`). `Portrait.tsx` phát `data-portrait-source` (`image` / `art` / `fallback`), với ảnh thêm `data-portrait-shape` và biến `--portrait-focus`. Trong `.st-figure`: ảnh `full` (hoặc `tall`) → khung **đứng 2:3**, cắt giữa; ảnh `bust`, chân dung SVG và hình dự phòng → khung **vuông**, ảnh `bust` cắt theo `focus`; trong khung đứng, hình vuông đặt sát đáy. Hiện `bust`: `de_chan` (50% 42%), `mentor_common` (50% 40%), `mentor_marine` (50% 55%), `mentor_pirate` (40% 28%); các ảnh thuỷ thủ còn lại là `full`.

**Hộp thoại và toast trong chế độ sân khấu** (`html[data-stage='on']`; vẫn ở ngoài hộp sân khấu, cỡ nhân với `max(--stage-scale, 0,8889)`):
- Hộp thoại (`Dialog.css`): nền phủ căn giữa; khung tối (gradient biển sâu) viền mực 4, hai lớp lệch phía sau (đồng thau, xanh biển) như `st-frame`; tiêu đề là bảng tên đồng thau đè mép trên; nút đóng tròn viền đồng; thân 18; hàng nút căn giữa, nút cao 52, nút chính gradient đồng viền mực; biến thể nguy hiểm dùng san hô. Rộng `min(640, 94vw)` (hộp chọn nhân vật 1200).
- Toast (`ToastHost.css`): **một chỗ neo** cho mọi cảnh — căn giữa theo trục dọc của sân khấu, mép trên cách đỉnh hộp 118 px thiết kế (ngay dưới dải đầu 110), rộng 460; khung tối viền 3 màu theo loại (thông tin đồng, thành công `--ok`, lỗi san hô), chữ 18/700, biểu tượng 26. Lớp trang dự phòng giữ chỗ neo phải trên (3.7).

---

## 3. Khung ứng dụng

Tệp: `src/app/Shell.tsx`, `Shell.css`, `App.tsx`, `ConnectionBanner.*`, `Splash.*`, `src/ui/components/ToastHost.*`; cửa sổ game: `src/ui/stage/*` (3.11–3.13).

### 3.1 Hai biến thể khung (giữ cơ chế `variant`)

| Biến thể | Route | Thanh trên | Điều hướng chính |
|---|---|---|---|
| `full` | hub, campaign, roster, hero, formation, contracts, arena, settings, notFound | đầy đủ | có |
| `focus` | intro, battle, result, ending | rút gọn: thương hiệu, phụ đề, (Về bến cảng ở result/ending), tắt tiếng, kết nối | không |
| không khung | login (chưa đăng nhập), Splash | — | — |
| cảnh sân khấu (`Stage`, không có `Shell`) | **mọi** route có cảnh trong `SCENES`/`PRE_AUTH_SCENES` (hiện là tất cả) — **chỉ khi** khớp `STAGE_QUERY` | không có (mỗi cảnh có dải đầu `SceneFrame` hoặc HUD riêng, 3.13) | không có (điều hướng bằng toà nhà ở sảnh, 3.13) |

Khi viewport khớp `STAGE_QUERY` (3.11), mọi route có cảnh đăng ký rời `Shell` và dựng thành cảnh (3.13; mục 3.2–3.4 và 3.10 không áp cho chúng). Hiện mọi route và cả đăng nhập, màn chờ đều có cảnh. Route không có cảnh (nếu sau này thêm route mà chưa có cảnh) giữ đúng biến thể `full`/`focus`/không khung ở bảng trên nhưng dựng trong lớp trang dự phòng (3.12). Khi không khớp, mọi route dùng `Shell` ở kích thước thật như bảng trên.

### 3.2 Thanh trên

| Thuộc tính | Desktop ≥ 1200 | Mobile < 768 và trung gian |
|---|---|---|
| Chiều cao | 64 | 56 (+ safe-area trên) |
| Nền | `--bg-deep` đặc 100 %, viền dưới `--line` 1 px. **Bỏ** `backdrop-filter` (nếu không, thanh dưới `position:fixed` nằm trong header sẽ định vị theo header) | như desktop |
| Trái | `GameMark` 32 + tên "Băng Sóng Bạc" 18/700 (ẩn tên khi < 1360, chỉ còn biểu tượng 44×44) → liên kết `#/` | `GameMark` 28 trong vùng 44×44; tên ẩn < 480 |
| Giữa | 5 tab điều hướng (3.3) | — (tab chuyển xuống thanh dưới) |
| Phải (thứ tự) | chip Đồng Vàng, chip Hải Lệnh (`ResourceChip`, cao 32) · nút tắt tiếng 44 (`mute-toggle`) · nút Cài đặt 44 (`nav-settings`, `aria-current="page"` khi ở settings) · trạng thái kết nối | nút tắt tiếng 44 · nút Cài đặt 44 · biểu tượng kết nối 24 (chữ ẩn bằng `.visually-hidden`). **Không** hiện chip tài nguyên (không đủ chỗ ở 328 px); màn cần tài nguyên tự hiện chip ở đầu màn |
| Trạng thái kết nối | đã kết nối: biểu tượng `signal` `--signal`, chữ ẩn; đang kết nối/nối lại: `hourglass` `--amber` + chữ 12; mất: `signalOff` `--danger` + chữ 12 | chỉ biểu tượng; hình khác nhau cho 3 trạng thái |
| Biến thể `focus` | thương hiệu · phụ đề màn (`useShellSubtitle`, 14 `--text-dim`, cắt "…") · [Về bến cảng ghost sm ở result/ending] · tắt tiếng · kết nối | như desktop, phụ đề tối đa 1 dòng |

Kiểm tra độ rộng 1200 px: 64 (đệm) + 44 (thương hiệu) + 650 (5 tab, đệm 12) + 220 (2 chip) + 88 (2 nút) + 24 (kết nối) + 6 khe × 8 = 1138 ≤ 1200.

Trong lớp trang dự phòng của cửa sổ game (3.12, hiện không route nào dùng), thanh trên luôn theo cột Desktop ở bề rộng 1600 px thiết kế và mang kiểu game (bảng so sánh ở 3.12); markup và `data-testid` như trên.

### 3.3 Điều hướng chính

Năm đích (bỏ Cài đặt khỏi thanh điều hướng, chuyển lên thanh trên):

| id (`data-testid`) | Nhãn đầy đủ (desktop, tab) | Nhãn ngắn (thanh dưới) | Biểu tượng | Route | Đánh dấu |
|---|---|---|---|---|---|
| `nav-hub` | Bến cảng | Cảng | `hub` | `#/` | chấm `--amber` 8 px + chữ ẩn "Đang có trận dở" khi `activeBattleId` |
| `nav-campaign` | Hải đồ | Hải đồ | `campaign` | `#/campaign` | |
| `nav-roster` | Thuỷ thủ đoàn | Thuỷ thủ | `roster` | `#/roster` | |
| `nav-contracts` | Chiêu mộ | Chiêu mộ | `contracts` | `#/contracts` | |
| `nav-arena` | Đấu trường | Đấu trường | `arena` | `#/arena` | biểu tượng `lock` 12 khi chưa mở |

- Desktop: tab cao 64 (vùng bấm 44 căn giữa), biểu tượng 20 + nhãn 16/600, đệm ngang 12. Mặc định chữ `--text-dim`; hover nền `--bg-3`, chữ `--text`; đang mở (`aria-current="page"`) chữ `--text` 700 + vạch dưới 3 px `--signal` + biểu tượng `--signal`.
- Thanh dưới (< 1200): `position: fixed; bottom: 0`, cao 64 + safe-area, nền `--bg-deep`, viền trên `--line-strong`. 5 ô chia đều (72 px ở 360), biểu tượng 24 + nhãn 12/600 dòng 16. Đang mở: chữ và biểu tượng `--signal` + vạch trên 3 px rộng 40 % ô.
- `activeNav()` giữ logic hiện có; settings không còn trong thanh điều hướng nhưng nút Cài đặt nhận `aria-current`.

### 3.4 Vùng nội dung

| | Desktop ≥ 1200 | Trung gian | Mobile |
|---|---|---|---|
| Khung | `max-width: 1440px`, lề 32, `.shell__inner` = lưới 12 cột khoảng 24 | lề 24, 8 cột khoảng 16 | lề 16 |
| Đệm trên / dưới | 24 / 32 | 24 / 64 + 24 + safe-area | 16 / 64 + 24 + safe-area (có thanh dưới); 16 / 16 (focus) |
| Đầu màn (`ScreenFrame`) | `h1` 28/36, phụ đề 14 `--text-dim`, nút quay lại ghost sm bên trái, vùng `actions` bên phải; cao tối thiểu 56; kẻ dưới `--line` 1 px; khe tới nội dung 24 | | `h1` 22/28; khe 16 |

Bỏ `max-width: 1180px` của `.shell__inner` và bỏ rail 92 px bên trái.

Trong lớp trang dự phòng (3.12) luôn dùng cột Desktop, tính bằng px thiết kế: trang rộng 1600, lề 32, `.shell__inner` chạm trần 1440 (cột 98 px, xem 2.8).

### 3.5 Thành phần dùng chung (đổi trong `src/ui/components/`)

| Thành phần | Đặc tả |
|---|---|
| `Button` primary | nền `--amber`, chữ `--text-on-accent` 16/600, không viền, bo 8; hover `--amber-hover`; nhấn `--amber-press` (không dịch xuống 1 px khi reduced) |
| `Button` secondary | nền `--bg-1`, viền 1 px `--line-strong`, chữ `--text`; hover nền `--bg-3` |
| `Button` ghost | trong suốt, chữ `--text-dim`; hover nền `--bg-3`, chữ `--text` |
| `Button` danger | nền `--bg-1`, viền 1 px `--danger`, chữ `--danger` (5.39 trên `--bg-1`); hover nền `--danger-soft`, chữ `--text` |
| Vô hiệu (`disabled` / `aria-disabled`) | nền trong suốt, viền 1 px nét đứt `--line-strong`, chữ `--disabled-fg`; nếu do khoá thì biểu tượng `lock` thay biểu tượng gốc và lý do hiện ngay dưới nút (`aria-describedby`) |
| Đang bận (`busy`) | `Spinner` 16 thay biểu tượng, giữ nguyên nhãn, `aria-busy` |
| `Panel` | nền `--bg-1`, viền `--line`, bo 12, đệm 24 desktop / 16 mobile; tiêu đề 18/700; tone amber/danger/ok: viền trái 3 px màu tone (không đổi màu cả viền) |
| `Notice` | nền nhạt 16 % của tone trên nền đứng dưới, viền trái 3 px tone, biểu tượng tone 18, **chữ `--text`** |
| `InlineError` | như Notice danger + nút "Thử lại" secondary sm khi có `onRetry` |
| `Tag` / `IconTag` | cao 24, bo 4, chữ 12/600, biểu tượng 12; nền nhạt tone + chữ `--text` (tone default: nền `--bg-2`, chữ `--text-dim`) |
| `SlotGrid` ô | nền `--bg-1`; viền 1 px `--line-strong`; bo 8. Trạng thái: **chọn** viền 2 px `--signal` + nền `--signal-soft` + biểu tượng `check` 16 góc phải trên + nhãn ARIA; **mục tiêu hợp lệ** viền 2 px nét đứt `--signal` + `target` 14; **vùng ảnh hưởng** sọc chéo `--signal-soft`; **đang hành động** viền 2 px `--energy` + ◆ dưới ô; **bị đe doạ** sọc chéo `--danger-soft` + `warning` 16 `--danger`; **khoá** nền `--bg-deep` sọc xám, viền nét đứt, `lock` 16 + **chữ lý do 12 `--text-dim` trong ô**; **che chắn** viền dưới 3 px `--shield` + `cover`; **trống** viền nét đứt, biểu tượng `plus` + "Trống" |
| `Dialog` | < 640: bottom sheet (đã có) — góc trên `--radius-sheet`, tay nắm 36×4 `--line-strong` cách đỉnh 8, nền `--bg-1`, nền phủ `--scrim`, `max-height: 85dvh`; ≥ 640: hộp giữa rộng 520, bo 12 |
| `BottomSheet` *(mới, dựng trên `Dialog`)* | dùng cho chi tiết màn (hải đồ) và chi tiết băng đối thủ trên mobile: đầu 56 (tiêu đề + nút đóng 44), thân cuộn, **chân ghim** chứa cụm hành động; Esc, chạm nền phủ, nút đóng đều đóng; focus vào tiêu đề khi mở, trả về phần tử mở khi đóng |
| `ToastHost` | xem 3.7 |
| `ResourceChip` | cao 32, nền `--bg-1`, viền `--line`, biểu tượng 16 (Đồng Vàng `--amber`, Hải Lệnh `--signal`), số 14/700 `.num` |

### 3.6 Đổi nhãn (chỉ giá trị chuỗi trong `locales/vi/*.json`, khoá giữ nguyên)

| Khoá | Hiện tại | Mới |
|---|---|---|
| `nav.hub` | Tàu | Bến cảng |
| `nav.campaign` | Chiến dịch | Hải đồ |
| `nav.roster` | Đội | Thuỷ thủ đoàn |
| `nav.contracts` | Chiêu mộ | Chiêu mộ (giữ) |
| `nav.arena` | Đấu băng | Đấu trường |
| `hub.title` | Boong tàu Sóng Bạc | Bến cảng |
| `campaign.title` | Chiến dịch | Hải đồ chiến dịch |
| `arena.title` | Đấu băng | Đấu trường |
| `common.backToHub` | Về tàu | Về bến cảng |
| *(khoá mới)* `nav.short.hub` … `nav.short.arena` | — | Cảng · Hải đồ · Thuỷ thủ · Chiêu mộ · Đấu trường |

Lưu ý: bảng thuật ngữ trước đó (`theme-hai-tac.md`) dùng "Tàu" và "Đấu băng"; tài liệu này theo yêu cầu bố cục mới nhất ("Bến cảng", "Hải đồ", "Thuỷ thủ đoàn", "Đấu trường"). Các từ "băng đối thủ", "Đấu băng" bên trong nội dung màn Arena giữ nguyên.

### 3.7 Thông báo nổi (toast)

| | Desktop ≥ 768 | Mobile |
|---|---|---|
| Vị trí | phải trên, cách thanh trên 12, cách mép phải 32, rộng 380 | trái/phải 16, đáy = 64 (thanh dưới) + 12 + safe-area; khung `focus`: đáy 12; màn trận: đáy = chiều cao bảng lệnh + 8 (`--toast-bottom`) |
| Tối đa | 3 cái xếp chồng, khe 8 | 2 cái |
| Kiểu | nền `--bg-2`, viền trái 4 px tone (`--signal` thông tin, `--ok` thành công, `--danger` lỗi), biểu tượng 20 tone, chữ 14 `--text`, nút đóng 44, bóng `--shadow-2` | như desktop |
| Thời gian | thành công/thông tin tự ẩn 5 s (dừng khi hover/focus); lỗi không tự ẩn, có "Thử lại" nếu lệnh thử lại được | như desktop |
| ARIA | `role="status"` (lỗi: `role="alert"`) | |

Chế độ cửa sổ game: `ToastHost` nằm ngoài sân khấu (px thật, không co giãn) nhưng **neo theo hộp sân khấu** qua biến `Stage` ghi lên `<html>` (3.11). Mọi cảnh dùng **một chỗ neo**: căn giữa theo trục dọc sân khấu (`left = --stage-x + 800 × scale − 230 × k`), `top = --stage-y + 118 × scale` (ngay dưới dải đầu), rộng `460 × k` với `k = max(scale, 0,8889)` (`ToastHost.css`); hình dạng ở 2.13. Lớp trang dự phòng: phải trên, `top = --stage-y + (64 + 12) × scale`, `right = --stage-x + 32 × scale`, rộng 380 (`stage.css`).

### 3.8 Dải mất kết nối (`ConnectionBanner`)

- Vị trí: ngay dưới thanh trên, `position: sticky; top: var(--topbar-h)`, rộng toàn vùng, cao tối thiểu 40.
- Kiểu: nền `--danger-soft` trên `--bg-0` (= #343B3F), viền dưới 1 px nét đứt `--danger`, `Spinner` 16 + biểu tượng `signalOff` 16 `--danger`, chữ 14/600 **`--text`** (9.50:1; không dùng chữ san hô — 4.18 trên nền nhạt).
- Nội dung: "Mất kết nối — đang thử lại…" (`conn.bannerLost`) hoặc "Không kết nối được máy chủ — đang thử lại…" (`conn.bannerNever`). Không thêm nút (kết nối lại tự động; lệnh trong trận đã tự khoá khi `offline`).
- Trên màn trận mobile: dải nằm trên HUD, không che bảng lệnh.
- Ở cảnh sân khấu (3.13): dải nằm trong `.stage-root__banner`, neo mép trên **viewport** (`position: static` bên trong, không bị co giãn), đè lên phần trên của sân khấu. Ở lớp trang (3.12): dải của `Shell` như trên, dính dưới thanh trên bên trong vùng cuộn, co giãn cùng trang.

### 3.9 Màn chờ (`Splash`)

- Toàn màn, nền `--bg-0`, cột căn giữa rộng tối đa 360, khe 16. `GameMark` 72 → tên game 28/36 → dòng trạng thái (`Spinner` 16 + "Đang tải nội dung…"/"Đang đồng bộ…" 14 `--text-dim`, `role="status"`) → trạng thái kết nối 14.
- Sau 6 s hoặc lỗi nội dung: chữ "Kết nối chậm…" + hàng nút: **"Thử lại" primary** (`splash-retry`) + "Đăng xuất" ghost (`splash-logout`). Lỗi: `InlineError` phía trên hàng nút.
- Chế độ cửa sổ game (`src/app/SplashScene.tsx`, `SplashScene.css`; controller `useSplashController.ts` dùng chung với `Splash.tsx`): không `SceneFrame`; gốc `splash`, nền `sea` ban ngày; cửa sổ `.st-window` rộng 640 căn giữa, huy hiệu `GameMark` 140 đè mép trên, `<h1>` "Băng Sóng Bạc" 48, dòng trạng thái `role=status` + trạng thái kết nối; sau 6 s (`SPLASH_SLOW_MS`) hoặc lỗi nội dung: "Kết nối chậm…", `splash-retry` (`btn--primary`, vô hiệu khi đang chạy) và `splash-logout`.

### 3.10 Thứ tự focus của khung

1. Liên kết "Bỏ qua tới nội dung" (`.shell__skip`, hiện khi focus, nền `--amber` chữ `--text-on-accent`).
2. Thương hiệu (liên kết `#/`).
3. 5 mục điều hướng (desktop: trong thanh trên; < 1200: cùng phần tử DOM nhưng `position:fixed` ở đáy).
4. Nút tắt tiếng.
5. Nút Cài đặt.
6. `main#main-content` (nhận focus khi đổi route — đã có).

Đổi route: tiêu đề tài liệu, cuộn lên đầu, focus `main` (giữ logic `App.tsx`).

Lớp trang của cửa sổ game giữ nguyên thứ tự này (cùng markup `Shell`); "cuộn lên đầu" là `scrollTop = 0` của `.stage-page`. Ở cảnh, landmark là `div.stage[role=main]#main-content` và thứ tự focus theo mục "Chế độ cửa sổ game" của từng màn ở chương 4 (với `SceneFrame`: dải đầu trước, thân sau — 3.13).

**Khác với mã hiện tại (khung):**
- `Shell.tsx`: chuyển `<nav>` vào trong `<header>` (sau thương hiệu); bỏ mục `settings` khỏi `NAV`, thêm `IconButton` Cài đặt (`data-testid="nav-settings"`, `icon="settings"`) trước `ConnStatus`; dùng nhãn `nav.short.*` cho thanh dưới; ẩn `.topbar__res` khi < 1200.
- `Shell.css`: thanh trên 56/64, nền `--bg-deep`, bỏ `backdrop-filter`, bỏ `.topbar::after`; thanh dưới 5 cột, 64 px; desktop ≥ 1200 tab ngang thay rail 92 px; bỏ `padding-left: calc(92px + …)`; `.shell__inner` thành lưới 12/8 cột như 3.4.
- `ConnectionBanner.css`: màu theo 3.8 (bỏ `#2b2210`, chữ hổ phách).
- `ToastHost.css`: bỏ `#2a1a1f`; vị trí theo 3.7.
- `App.tsx`: không đổi logic; `renderScreen` cho `login`/`notFound` dùng khối mới ở 4.15.
- `tests`: thêm dự án Playwright `desktop-1440` (`viewport: 1440×900`) bên cạnh `desktop` 1280×800 hiện có.

### 3.11 Khung cửa sổ game (`Stage`)

Tệp: `src/ui/stage/` — `useStageMode.ts` (`STAGE_QUERY`, `useStageMode()`), `useStageMetrics.ts` (số đo, `computeStageMetrics`), `Stage.tsx` (khung), `SceneFrame.tsx` + `scene-frame.css` (khung chung của cảnh, 3.13), `StageBackdrop.tsx` + `backdrop.css` (nền, 2.12), `kit.tsx`, `kitExtra.tsx`, `SceneHud.tsx`, `useScrollFade.ts` + `stage.css`, `stage-kit.css` (bộ kit và vật liệu, 2.12, 2.13, 3.13), `StagePage.tsx` + `pageContext.ts` + `stage-page.css` (lớp trang dự phòng, 3.12), `index.ts`. Nối dây ở `src/app/App.tsx` (`SCENES`, `PRE_AUTH_SCENES`, `preAuthFrame`, `pageFrame`). Plugin PostCSS: `scripts/postcss-stage-desktop.ts` (nối ở `vite.config.ts`).

**Khi nào áp dụng.** Khi `useStageMode()` đúng, **mọi** màn dựng trong một sân khấu co giãn, ở một trong hai lớp:

| Lớp | Route | Dựng bởi `App.tsx` | Bố cục |
|---|---|---|---|
| **Cảnh** (3.13) | mọi route trong bảng `SCENES`: `hub`, `campaign`, `roster` + `hero` (cùng `RosterScene`), `formation`, `battle`, `result`, `contracts`, `arena`, `intro`, `ending`, `settings`, `drill`, `supply`, `guild`, `notFound`; trước khi vào game: đăng nhập và màn chờ (`PRE_AUTH_SCENES`) | `<Stage scene={route.name}>` → `div.app__route.stage-fill` (khoá `hero` = `roster` nên đổi giữa `#/roster` và `#/roster/<id>` không dựng lại cảnh) → cảnh; trước khi vào game: `preAuthFrame` → `<Stage scene="login" \| "splash">` | cảnh dựng riêng ở px thiết kế; không có `Shell` |
| **Lớp trang** (3.12, dự phòng) | route **không** có trong `SCENES` (hiện: không route nào; `#/login` khi đã đăng nhập chuyển về `#/`) | `pageFrame()` = `<Stage scene="page" bare>` → `<StagePage>` → `Shell` + màn đáp ứng | màn đáp ứng ở bố cục desktop, cuộn trong `.stage-page` |

Khi `useStageMode()` sai, mọi màn là màn đáp ứng ở kích thước thật của viewport (trong `Shell`, trừ đăng nhập và màn chờ), dựng qua `pageFrame` với các lớp bọc "trong suốt" (`active = false`).

```
STAGE_QUERY = '(min-aspect-ratio: 4/3) and (min-width: 768px) and (min-height: 540px)'
```

| Điều kiện | Lý do |
|---|---|
| `min-aspect-ratio: 4/3` | chỉ viewport ngang; viewport dọc hoặc gần vuông (vd. 768 × 1024, 1280 × 1024) giữ màn web đáp ứng |
| `min-width: 768px` | dưới 768 là điểm gãy mobile (2.8): luôn giữ bố cục mobile |
| `min-height: 540px` | điện thoại xoay ngang (vd. 844 × 390) giữ bố cục cũ; nếu không, chữ trong sân khấu co còn khoảng 7 px và mỗi lần xoay máy lại đổi chế độ |

`useStageMode()` đọc `matchMedia` qua `useSyncExternalStore` và tự cập nhật khi đổi kích thước.

**Không gian thiết kế và quy tắc co giãn** (`computeStageMetrics(vw, vh)`):

- Rộng cố định **1600** px thiết kế. Tỉ lệ khung = tỉ lệ viewport kẹp trong [1,6 (16:10) ; 16/9] → cao = 1600 ÷ tỉ lệ, tức **900–1000** px.
- `scale = min(vw ÷ 1600, vh ÷ cao)`; không có trần, nên màn lớn phóng to (1920 × 1080 → 1,2).
- Hộp `.stage` đặt `left/top: 50%` + `transform: translate(-50%, -50%) scale(scale)`, căn giữa viewport. Viewport rộng hơn 16:9 → dải đen hai bên (pillarbox); hẹp hơn 16:10 → dải đen trên dưới (letterbox); nền ngoài hộp `#04090b`.
- Ví dụ (đã có trong `useStageMetrics.test.ts`): 1440 × 900 → 1600 × 1000, scale 0,9 (phủ kín); 1920 × 1080 → 1600 × 900, scale 1,2; 1024 × 768 → 1600 × 1000, scale 0,64 (dải 64 px trên/dưới); 2560 × 1080 → 1600 × 900, scale 1,2 (dải hai bên).
- Scale nhỏ nhất trong vùng áp dụng ≈ 0,48 (768 × 576, tỉ lệ 4:3: 768 ÷ 1600); ở 960 × 540 là 0,6.

**Cấu trúc DOM.** `Stage` luôn dựng `div` → `div` (không đổi kiểu phần tử theo lớp):

| Phần tử | Cảnh (`bare` = false) | Lớp trang (`bare`) |
|---|---|---|
| gốc `div.stage-root` (`data-testid="stage-root"`, `position: fixed; inset: 0`) | + liên kết "Bỏ qua tới nội dung" (`.shell__skip`) + `ConnectionBanner` trong `.stage-root__banner` (neo mép trên viewport, không co giãn) | không có (Shell tự có liên kết bỏ qua và dải kết nối) |
| hộp `div.stage` (`data-testid="stage"`, `data-scene` = tên route của cảnh, `login`, `splash` hoặc `page`, `data-stage-h` = cao thiết kế làm tròn; style `--stage-h`, `--stage-scale`) | mang landmark: `role="main"`, `id="main-content"`, `tabIndex=-1` | không landmark; con là `div.stage-page.st-scroll` (`data-testid="stage-page"`) → `Shell` có `<main id="main-content" class="shell__main">`; đăng nhập/splash tự có `<main>` |

Khi đang bật, `Stage` ghi lên `<html>`: `data-stage="on"` (tắt cuộn `html`/`body`), `data-stage-kind` = `scene` | `page`, `data-stage-scene` = tên cảnh hoặc `page`, và biến `--stage-scale`, `--stage-x`, `--stage-y` (mép trái/trên của hộp đã co, px thật) — dùng cho phần tử nằm ngoài sân khấu như toast (3.7).

**Cây ổn định và đổi chế độ.**
- Nhánh cảnh và nhánh trang đều có gốc là `<Stage>` ở cùng vị trí, nên điều hướng giữa các cảnh trong chế độ sân khấu giữ nguyên node `stage-root` và `stage`; chỉ phần bên trong đổi.
- Route có cảnh **đổi component** khi đổi chế độ (vd. `CampaignScene` ↔ `Shell` + `CampaignScreen`): màn dựng lại, state React cục bộ mất. Thứ còn lại là state server, URL và những gì controller giữ **ngoài** React (bảng ở 3.13). Nếu focus rơi về `body`, `App.tsx` đưa focus về `#main-content` (hoặc `main` đầu tiên).
- Route chỉ có màn trang (lớp trang dự phòng): `pageFrame` dựng cùng một cây ở hai chế độ; `Stage`/`StagePage` nhận cờ `active`, khi `false` các phần tử bọc mang lớp `.stage-off` (`display: contents`): không transform, không cuộn, không `data-stage`, `useBreakpoint` không bị ép. Đổi chế độ không dựng lại màn: giữ state, hộp thoại đang mở và focus. Ngoài chế độ sân khấu điều này áp cho mọi route (cùng cây `pageFrame`).
- Đổi route: `useLayoutEffect` đưa `.stage-page` (nếu có) về `scrollTop = 0` (`resetStagePageScroll`; không có: `window.scrollTo(0, 0)`), rồi đặt tiêu đề và focus `#main-content`. Cảnh không có vùng cuộn trang; vùng cuộn nội bộ (`.st-scroll`) do từng cảnh quản.

### 3.12 Lớp trang dự phòng (`StagePage`, `stage-page.css`)

Lớp trang chứa `Shell` và màn đáp ứng **không sửa**, dựng ở px thiết kế trong hộp sân khấu. Từ khi mọi route có cảnh, lớp này chỉ còn là **đường dự phòng** cho route chưa có cảnh (bảng ở 3.11); cơ chế vẫn được giữ và kiểm (plugin, unit test) để thêm route mới không phá cửa sổ game. Quy ước cho người viết màn chạy trong lớp trang:

| Chủ đề | Quy ước |
|---|---|
| Bố cục | Luôn là **desktop (≥ 1200)** của đặc tả, ở bề rộng 1600 px thiết kế (`.shell__inner` 1440, cột 98 — 2.8). CSS: plugin PostCSS (dưới). JS: `useBreakpoint()` (`meta/_shared/useBreakpoint.ts`) trả `desktop` khi nằm trong `StagePageContext` (`useInStagePage()`); quyết định bố cục trong JS phải đi qua `useBreakpoint`, không gọi `matchMedia`/`useMediaQuery` theo bề rộng. |
| Đơn vị | px thiết kế. Không dùng `vh`/`dvh`/`vw` trực tiếp: viết `var(--app-h, 100dvh)` / `var(--app-w, 100vw)`; `.stage-page` đặt `--app-h: var(--stage-h)`, `--app-w: 1600px`, ngoài sân khấu giá trị dự phòng áp dụng. Đang dùng ở `roster.css`, `ContractsScreen.css`, `ArenaScreen.css`, `CampaignScreen.css`, `LoginScreen.css`, `DrillScreen.css`. |
| Cuộn | `.stage-page` (`position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable`) là vùng cuộn **duy nhất**, không phải `window`. Đo vị trí theo trang phải trừ mép trên vùng cuộn, cộng `scrollTop` và chia cho hệ số co (`rect.width ÷ offsetWidth`) — như `useRowTop` (`meta/_shared/useRowTop.ts`, dùng `stagePageOf(node)`). |
| Dính | Thanh trên `Shell` là `position: sticky; top: 0`, cao **64** (giá trị desktop của `--topbar-h`) ở đầu vùng cuộn, nên offset dính viết theo thanh trên vẫn đúng: cột dính dùng `top: calc(var(--topbar-h) + var(--sp-5))` (= 88) hoặc `88px`, `max-height` trừ cùng khoảng đó khỏi `--app-h`. |
| `position: fixed` | Neo theo hộp sân khấu (tổ tiên có transform), không theo viewport. `Dialog`, `BottomSheet`, toast render qua portal ra ngoài sân khấu nên ở px thật và theo viewport thật (luôn ≥ 768 rộng, nên `Dialog` luôn là hộp giữa, không phải bottom sheet). |
| Nền | `.stage-page` vẽ lại nền `body` (`--bg-0` + đường đồng mức 480 px) vì `body` bị tắt nền khi `data-stage="on"`. |

**Plugin `postcss-stage-desktop`** (`scripts/postcss-stage-desktop.ts`, chạy cho mọi CSS qua `css.postcss.plugins` trong `vite.config.ts`; phần tử ngoài `.stage-page` không bị ảnh hưởng). Mỗi `@media` gồm toàn `(min-width: Npx)`/`(max-width: Npx)` nối bằng `and` được phân loại theo bề rộng trang 1600 và viewport thật nhỏ nhất của chế độ sân khấu 768:

| Loại | Điều kiện | Xử lý |
|---|---|---|
| `up` — đúng ở 1600, có thể sai ở viewport thật | `min ≤ 1600 ≤ max`, trừ trường hợp `min ≤ 768` không có `max` (vd. `min-width: 1200px`) | giữ khối gốc; chèn **ngay sau** nó bản sao không điều kiện, mỗi selector `S` → `:where(.stage-page) S` (độ đặc hiệu không đổi nên thứ tự cascade = thứ tự nguồn); selector mở đầu bằng `:root`/`html`/`body` trần → chính `.stage-page` |
| `down` — sai ở 1600 | không chứa 1600 và `max ≥ 768` (vd. `max-width: 1199px`, `768–1199`, `1200–1359`, cả `min-width` > 1600) | luật bên trong không áp trong lớp trang: thêm `:not(:where(.stage-page, .stage-page *))` vào compound chủ thể (trước pseudo-element) |
| `keep` | luôn đúng trong chế độ sân khấu (`min-width` ≤ 768, không `max`), không bao giờ đúng (`max-width` < 768), hoặc truy vấn không phải bề rộng px (vd. `prefers-reduced-motion`) | giữ nguyên |

`@keyframes`, `@font-face`… không bị sửa; at-rule lồng nhau xử lý đệ quy (bản sao bỏ luật nằm trong khối `down` lồng bên trong).

Thêm luật theo điểm gãy an toàn:
1. Chỉ dùng `min-width`/`max-width` bằng **px**, nối bằng `and`. Truy vấn có `width` mà plugin không phân loại được (`screen and (…)`, danh sách phẩy, cú pháp range `width >= …`, đơn vị `em`) bị giữ theo viewport thật và build phát **cảnh báo** PostCSS — lớp trang sẽ không được ép desktop.
2. Trong khối `down`, chủ thể selector không được là `:root`/`html`/`body`: build **báo lỗi** (biến/kiểu đặt ở gốc sẽ rò vào lớp trang qua kế thừa). Đặt luật đó ở khối không điều kiện hoặc đổi selector.
3. Selector mở đầu bằng gốc có bộ lọc (`html[data-motion='reduced'] .x`, `:root:has(.shell--focus) .toasts`) được chép thành `html[…] :where(.stage-page) .x` — đúng. Nhưng thuộc tính của `<html>` viết **không** kèm `html`/`:root` (`[data-motion='reduced'] .x`) trong khối `up` sẽ chép thành `:where(.stage-page) [data-motion='reduced'] .x`, không khớp: viết `html[data-motion=…]` hoặc thêm luật riêng cho `.stage-page` trong `stage-page.css`.
4. Luật chỉ cho màn rất rộng (`min-width` > 1600) không bao giờ áp trong lớp trang.
5. Kiểm bằng `tests/postcss-stage-desktop.test.ts` (Vitest) khi đổi plugin.

**Thanh trên kiểu game** (chỉ CSS dưới `.stage-page` trong `stage-page.css`; markup, `data-testid`, nhãn và thứ tự focus của 3.2/3.3/3.10 **không đổi**):

| Phần | `Shell` thường (desktop) | Lớp trang |
|---|---|---|
| Thanh | cao 64, nền `--bg-deep` đặc, viền dưới `--line` 1 px | cao 64, đệm ngang 32; nền gradient tối bán trong suốt + `backdrop-filter: blur(6px)`; không viền dưới, thay bằng sợi hổ phách 1 px + bóng đổ xuống nội dung |
| Thương hiệu | tên 700, ẩn ở 1200–1359 | tên 800, giãn chữ; luôn hiện (khối 1200–1359 bị loại khỏi lớp trang) |
| Tab điều hướng | đệm 12, chữ 16/600, biểu tượng 20; đang mở: chữ `--text` + vạch dưới 3 px `--signal` | đệm 20, chữ 16/700, biểu tượng 22; hover nền hổ phách 8 %; đang mở: chữ và biểu tượng `--amber` 800 có quầng sáng, nền gradient hổ phách từ dưới lên, vạch dưới 4 px `--amber` có quầng |
| Tài nguyên (`.reschip`) | chip cao 32 | viên cao 40, biểu tượng tròn 42 viền 3 `--amber` tràn trái (như `.st-pill`; Hải Lệnh biểu tượng `--signal`), số 20/700 |
| Nút tắt tiếng, Cài đặt (`.iconbtn`) | 44 bo 8, trong suốt, viền 1 `--line-strong`; bật: viền 2 `--signal` | tròn 44, nền tối, viền 2; hover viền `--amber`; `aria-pressed`/`aria-current` → nền `--amber-soft`, viền và biểu tượng `--amber` |

Giảm chuyển động: tắt `transition` và `transform` của nút/tab trong thanh này.

### 3.13 Cảnh (`SCENES`, `SceneFrame`)

**Bảng cảnh.** `App.tsx` giữ hai bảng: `SCENES` (route → cảnh) và `PRE_AUTH_SCENES` (`login` → `LoginScene`, `splash` → `SplashScene`, dùng ngoài `ReadyApp`). Thêm cảnh cho một route = thêm một dòng vào bảng; route không có dòng nào rơi về lớp trang dự phòng (3.12).

| Route | Cảnh | Tệp (dưới `src/ui/screens/meta/` trừ khi ghi khác) | Controller dùng chung với màn đáp ứng |
|---|---|---|---|
| `#/` | `HubScene` (+ `HubWorld`, `HarborPromenade variant="stage"`) | `hub/` | `useHubModel` (`hub/HubScreen.tsx`) |
| `#/campaign`, `#/campaign/<id>` | `CampaignScene` (+ `CampaignArt`, `chartLayout`) | `campaign/` | `useCampaignController.ts` (cả `StageDetail`) |
| `#/roster`, `#/roster/<id>` | `RosterScene` | `roster/` | `useRosterController.ts` (cả `RosterList`, `RosterFrame`, `HeroScreen`) |
| `#/formation/<mode>/<id>` | `FormationScene` | `formation/` | `useFormationController.ts` |
| `#/battle` | `BattleScene` | `src/ui/screens/battle/` | `useBattleController.tsx` |
| `#/result` | `ResultScene` | `result/` | `useResultController.ts` |
| `#/contracts` | `ContractsScene` | `contracts/` | `useContractsController.ts` |
| `#/arena` | `ArenaScene` | `arena/` | `useArenaController.ts` |
| `#/intro` | `IntroScene` (+ `FactionEmblem`) | `intro/` | `useIntroController.ts` |
| `#/ending` | `EndingScene` | `ending/` | `useEndingController.ts` |
| `#/settings` | `SettingsScene` | `settings/` | `useSettingsController.ts` (+ `SettingsDialogs`) |
| `#/drill` | `DrillScene` (+ `DrillActor`) | `drill/` | `useDrillController.ts` |
| `#/supply` | `SupplyScene` (+ `SupplyArt`) | `supply/` | `useSupplyController.ts` (+ `logic.ts`) |
| `#/guild`, `#/guild/<tab>` | `GuildScene` (thư mục + sảnh bang, tab từ `panels.ts`) | `guild/` | `useGuildController.ts` + một controller mỗi tab (4.18) |
| không khớp route | `NotFoundScene` | `src/app/` | — |
| chưa đăng nhập | `LoginScene` | `login/` | `useLoginController.ts` (+ `loginDraft.ts`) |
| đang nạp | `SplashScene` | `src/app/` | `useSplashController.ts` |

**Quy tắc một controller.** Mỗi màn có **một** controller (hook) giữ toàn bộ dữ liệu, quy tắc tương tác, lệnh gửi server, phím tắt và focus; màn đáp ứng (`*Screen`) và cảnh (`*Scene`) chỉ là **hai cách vẽ** của cùng controller. Sửa hành vi = sửa controller; cảnh không tự gọi `game.commands` hay tự suy luật. `data-testid` của phần tử cùng chức năng giống nhau ở hai cách vẽ (id chỉ có ở cảnh ghi trong bảng vùng của từng mục chương 4).

**Còn gì sau khi đổi chế độ** (cảnh ↔ màn đáp ứng là hai cây khác nhau, 3.11): ngoài state server và URL (vd. màn đang chọn `#/campaign/<id>`, thuỷ thủ `#/roster/<id>`), chỉ những gì controller giữ ngoài React:

| Màn | Được giữ | Ở đâu |
|---|---|---|
| Đăng nhập | chế độ đăng nhập/đăng ký, tên, mật khẩu, hiện/ẩn mật khẩu, mốc hết chờ gửi lại | `loginDraft` (`login/loginDraft.ts`), một store mức module **chỉ trong bộ nhớ** (không localStorage/sessionStorage/URL); xoá khi xác thực xong hoặc rời trạng thái đã đăng nhập; mất khi tải lại trang |
| Kết quả | bản chụp trước trận (khu, giấy, thử thách mở, Đấu trường, màn kế, hạng) để tính "mốc mới"; dấu đã phát âm kết quả cho trận | `_shared/preBattle.ts`: `stored` (ghi trước khi vào trận ở `useFormationController`, xoá khi rời màn kết quả) và `soundPlayedFor` (`claimResultSound` — âm thắng/thua/hoà chỉ phát một lần mỗi trận, kể cả khi màn dựng lại); mức module, mất khi tải lại |
| Thuỷ thủ đoàn | vị trí cuộn danh sách và dải thẻ; bộ lọc | `savedListScroll`, `savedStripScroll` (mức module); bộ lọc ở sessionStorage `tch.rosterFilter` |
| Chiêu mộ | tab đang mở; mục đang chọn mỗi tab | sessionStorage `bsb.contracts.tab`, `bsb.contracts.sel.contracts` / `.challenges` |
| Bến cảng (chỉ cảnh) | hàng chức năng cá nhân đang gập/mở | sessionStorage `bsb.hub.personal` |
| Bến cảng (cả hai cách vẽ) | nhân vật sảnh đã chọn | localStorage `bsb.lobby.character.<userId>` (theo tài khoản, trên thiết bị) |
| Chiêu mộ ← sảnh | mở sẵn tab Thử thách | `preselectContractsTab` ghi sessionStorage `bsb.contracts.tab` |

Mọi state khác (tab bảng nhiệm vụ ở sảnh, khu đang xem ở Hải đồ, băng đang chọn ở Đấu trường — được chọn lại theo quy tắc, ô đang chọn ở Bố trí, kỹ năng đang chọn ở Trận, popover đang mở) bị đặt lại.

**`SceneFrame`** (`src/ui/stage/SceneFrame.tsx`, `scene-frame.css`) — khung chung của mọi cảnh trừ sảnh, Trận, Đăng nhập và Màn chờ (bốn cảnh này tự dựng HUD nhưng dùng lại các nút của `SceneHud`: sảnh `SceneHudMute` + `SceneHudSettings` ở góc dưới trái; Trận `SceneHudMute` trong cột công cụ; Đăng nhập và Màn chờ `SceneHudMute`). Cửa sổ không tương thích và màn lỗi (3.14) cũng không dùng `SceneFrame`:

- Gốc `div.sf.sf--<name>` (`data-testid="screen-<name>"`), các lớp: nền (z0) · thân `.sf__body` (`inset: 0`, z1) · dải đầu `header.sf__head` (cao **110** px thiết kế, `SCENE_HEADER_H`, z2, `pointer-events: none` trừ hai cụm). Nội dung cảnh không đặt vào dải 0–110 phía trên.
- **Thứ tự DOM: dải đầu trước, thân sau** — Tab và trình đọc màn hình đi qua tiêu đề và cụm điều khiển trước nội dung.
- Trái (left 0, top 14): `<h1>` duy nhất của màn (`StageTitle`, biểu ngữ đồng nghiêng) + `subtitle` tuỳ chọn (chip/chữ viền, 18 px).
- Cụm phải là `SceneHud` (`src/ui/stage/SceneHud.tsx`; right 16, top 14, cao 72, khe 12, căn giữa dọc), theo thứ tự: `res-materials`, `res-tokens` (`StagePill`, số từ `useResourceChips()` trong `src/app/useResourceChips.ts`, dùng chung với thanh trên `Shell`) · `tools` · `mute-toggle` (`SceneHudMute`, 56) · `nav-settings` (`SceneHudSettings`, 56, `aria-current="page"` ở Cài đặt) · `nav-hub` (`SceneHudHome`, 56) · `scene-back` (`SceneHudBack`, 72, nền đồng, nhãn "Về <đích>" = `aria-label`). Các nút này không có chú thích (2.13).

| Prop | Mặc định | Ý nghĩa |
|---|---|---|
| `name`, `title`, `subtitle` | — | testid, `<h1>`, dòng phụ |
| `back` | `{ to: hub, label: "Về bến cảng" }` | nút `scene-back`; `null` = ẩn |
| `home` | `true` | nút `nav-hub`; tự ẩn khi `back` đã về hub; `false` = không dựng |
| `resources` | `true` | hai pill tài nguyên |
| `tools` | — | nút tròn phụ đặt trước nút âm thanh (vd. `intro-skip`) |
| `backdrop`, `tone` | `sea`, `day` | nền (2.12) hoặc một node tuỳ ý |

**Điều hướng trong chế độ sân khấu.** Không có thanh trên/thanh dưới và không có tab `nav-*` của `Shell` (trừ `nav-settings`, `nav-hub` trong `SceneFrame`). Mô hình: **sảnh** (toà nhà trong phố cảng, ô chức năng cá nhân, HUD — 4.3) → **cảnh** → quay lại bằng `scene-back` (thường về sảnh; Hồ sơ thuỷ thủ về danh sách) hoặc `nav-hub`. Luồng trận đi theo nút chính: Hải đồ → Bố trí → Trận → Kết quả. Kết quả và Tân thủ không có nút quay lại (`back={null}`, `home={false}`): lối ra là nút trong cảnh.

**Quy tắc cho người viết cảnh:**

1. Mọi số đo là **px thiết kế** (trong `.stage`, `--u` = 1px thiết kế); không quy đổi theo viewport thật.
2. Cụm HUD neo `position: absolute` theo mép sân khấu; cụm dưới neo bằng `bottom` để tự bám đáy khi cao đổi 900 → 1000. Vùng nội dung theo phối cảnh (sân đứng ở bố trí, bàn trận) đặt tâm ở cao 900 rồi dịch xuống nửa phần dôi: `(var(--stage-h) − 900px) / 2` (`--fs-shift`, `--field-dy`).
3. **Không** `position: fixed` hay `sticky` trong cảnh: tổ tiên có `transform` trở thành containing block của `fixed`, và cảnh không có vùng cuộn trang. Nội dung dài cuộn trong vùng cuộn nội bộ (`.st-scroll`) có kích thước cố định; vùng cuộn chỉ nhận Tab (`tabIndex=0`, `role="region"`) khi thật sự tràn (`useScrollable` ở `result/useScrollable.ts`, dùng ở Kết quả và Hồi kết).
4. **Không** đơn vị `vw`/`vh`/`dvh`, **không** `@media (min-width/max-width)`, **không** `useMediaQuery` theo bề rộng: cảnh phải giống hệt nhau ở mọi viewport thật (vd. 1024 × 768 và 1440 × 900). CSS màn cũ được dùng lại bên trong cảnh phải bị đè bằng bộ chọn bám dưới gốc cảnh (`.hub-scene`, `.fs-scene`, `.bs`) để luật `@media` theo viewport thật không lọt vào (plugin PostCSS chỉ ép desktop trong `.stage-page`, không trong cảnh). Chỉ được dùng `@media (prefers-reduced-motion)` và `[data-motion='reduced']`.
5. `Dialog` render qua portal vào `body`; `ToastHost` nằm ngoài sân khấu (anh em của cây ứng dụng trong `App`). Cả hai **không** bị co giãn — chủ ý, để hộp thoại và toast luôn đọc được ở cỡ thật; toast neo theo hộp sân khấu (3.7).
6. Đo hình học trong sân khấu (VFX trận) phải bù hệ số co giãn: `visualScale(rộng đo được, offsetWidth)` và `relBox(rect, origin, scale)` trong `src/ui/vfx/measure.ts` đổi rect viewport về px cục bộ chưa co giãn; ngoài sân khấu hệ số là 1 nên màn cũ không đổi.
7. Logic nằm trong controller dùng chung (bảng trên); cảnh chỉ dàn bố cục. `useBattleController('legacy' | 'stage')` là ví dụ controller nhận tham số bố cục.

**Bộ HUD** (`kit.tsx`, `stage.css`; mọi kích thước tính bằng `--u`):

| Thành phần / lớp | Dùng cho | Ghi chú |
|---|---|---|
| `StageTile` (`.st-tile`, `--sm`/`--lg`, `--round`) | ô biểu tượng có nhãn (lối vào, tính năng) | ô nghệ thuật 84 (sm 64, lg 132), viền 3 `--amber`; tuỳ chọn `dot` (chấm đỏ), `badge`, `bubble` (bong nhãn trên ô), `lockText`, `locked` (`data-locked`, xám), `pressed`; `to` → `<a>`, không có → `<button>` |
| `StagePill` (`.st-pill`, `--link`) | thanh tài nguyên / chỉ số | cao 46, biểu tượng tròn 54 tràn trái, nhãn 16 + số 24 `tabular-nums` |
| `StageTitle` (`.st-title`) | biểu ngữ tiêu đề | khối `--amber` nghiêng sát mép trái, chữ 40/900 `--text-on-accent` |
| `StageRoundButton` (`.st-roundbtn`, `--sm`/`--lg`, `.st-roundwrap__caption`) | nút công cụ tròn | 72 (sm 56, lg 96); `label` thành `aria-label`, `caption` là chú thích nhìn thấy dưới nút (`aria-hidden`); `pressed`, `disabled` |
| `StageCta` (`.st-cta`) | nút hành động chính của cảnh | cao ≥ 84, chữ 34/900, nền gradient đồng, cạnh vát; `disabled`/`busy` dùng `aria-disabled`/`aria-busy` (vẫn focus được, không gọi `onClick`); `type="submit"` cho nút gửi form (khi tắt/bận không gửi). Thường kèm lớp `btn--primary` để đếm "một nút chính" |
| `StageSwitch` (`.st-switch`) | công tắc bật/tắt | `<button role="switch" aria-checked>`, nhãn qua `label` hoặc `aria-labelledby`, chữ trạng thái `onLabel`/`offLabel` nhìn thấy cạnh công tắc |
| `SceneFrame`, `StageBackdrop` | khung và nền của cảnh | xem trên và 2.12 |
| `.st-panel` | bảng nền tối bán trong suốt | viền 2, bo 14 |
| `.st-outline` | chữ đặt trực tiếp trên nền tranh | viền chữ 2 px `#061418` |
| `.st-strip` | dải thông báo một dòng | cao 40, cắt "…" |
| `.st-tabs` / `.st-tab` | tab trong bảng | cao 44, đang chọn `--amber` + vạch dưới 3 |
| `.st-scroll` | vùng cuộn nội bộ | `overscroll-behavior: contain` |

Mọi điều khiển của bộ HUD phát âm `tap` khi bấm (trừ `silent`), có vòng focus 3 `--focus`, và tắt `transform` khi giảm chuyển động.

### 3.14 Cổng tương thích và ranh giới lỗi

**Cổng tương thích** (`src/state/compat.ts`, `src/app/IncompatibleNotice.tsx`, nối ở `App.tsx` trước đăng nhập/màn chờ — khi cổng chặn, không dựng gì của game bên dưới; `ToastHost` vẫn có). `checkCompat` so phiên bản hồ sơ máy chủ gửi về với `PROFILE_VERSION` (= 4, `src/contracts/profile.ts`) và kiểm các khối bắt buộc: catalog `guild`, `balance.supply`; view (khi đã đăng nhập) `derived.supply`, `serverNow`, `profile.supply`. Kết quả: `serverOlder` (máy chủ cũ hơn), `serverNewer` (máy chủ mới hơn), `incomplete` (thiếu khối), `ok`.

| Người chơi thấy | Chi tiết |
|---|---|
| Cửa sổ `app-incompatible` (`role="alert"`, `data-status`) | Sân khấu: nền `sea` hoàng hôn + `st-window` có bảng tên `<h1>`; ngoài sân khấu: thẻ trong `main#main-content`. Tiêu đề: "Máy chủ đang chạy bản cũ hơn trò chơi" / "Máy chủ mới hơn trò chơi" / "Máy chủ gửi dữ liệu chưa đủ"; lời giải thích; việc cần làm ("Hãy khởi động lại máy chủ để cập nhật, rồi bấm Thử lại." hoặc, khi máy chủ mới hơn, "Hãy tải lại trang để lấy bản trò chơi mới nhất."); "Còn thiếu" + từng đường dẫn khối dạng chip; "Phiên bản hồ sơ: máy chủ {n}, trò chơi {m}." |
| Nút chính `app-incompatible-action` | "Thử lại" (nạp lại nội dung, và đồng bộ nếu đã đăng nhập) hoặc "Tải lại trang" (khi máy chủ mới hơn) |
| `app-incompatible-logout` | "Đăng xuất", chỉ khi đã đăng nhập |

**Ranh giới lỗi** (`src/app/ErrorBoundary.tsx`): ranh giới gốc quanh toàn ứng dụng (`main.tsx`) và ranh giới màn quanh nội dung cảnh/màn trong `ReadyApp` (cả nhánh sân khấu và nhánh `Shell`), tự xoá lỗi khi đổi route. Cổng tương thích, đăng nhập và màn chờ không nằm trong ranh giới màn. Khi một màn ném lỗi lúc vẽ:

| Phần | Nội dung |
|---|---|
| Khung `app-error` (`role="alert"`, `data-scope` = `app` / `scene`) | sân khấu: `st-window` + bảng tên `<h1>`; ngoài sân khấu: thẻ. Tiêu đề "Có lỗi hiển thị màn này"; thân "Màn “{route}” gặp sự cố khi vẽ. Tiến độ của bạn không bị mất; hãy về bến cảng hoặc tải lại." (`{route}` là tên route nội bộ); chip "Màn: {route}"; khi chạy dev: "Chi tiết lỗi (chế độ phát triển)" + `app-error-detail` |
| Nút | `app-error-home` "Về bến cảng" (nút chính; về sảnh và xoá lỗi) · `app-error-reload` "Tải lại" |

---

## 4. Đặc tả từng route

Khuôn chung cho mỗi màn: Mục tiêu · Hành động chính · Bố cục desktop 1440 × 900 · Bố cục mobile 360 · Kích thước & màu · Thứ tự focus · Trạng thái · Đối chiếu atlas · Khác với mã hiện tại.

**Chế độ cửa sổ game.** Khi viewport khớp `STAGE_QUERY` (3.11), **mọi** màn dưới đây là một cảnh dựng riêng ở px thiết kế (bảng cảnh ở 3.13), mô tả trong khối "Chế độ cửa sổ game" cuối mỗi mục: bản đồ vùng (cụm, neo, `data-testid`), nút chính, việc phải bấm trước và khác biệt với màn đáp ứng. Các mục "Bố cục desktop / trung gian / mobile" mô tả màn đáp ứng, chỉ áp khi viewport **không** khớp. Mục tiêu, hành động chính, trạng thái và `data-testid` áp cho cả hai cách vẽ (cùng controller). Số đo trong khối cảnh là px thiết kế trên sân khấu 1600 × 900–1000; cảnh dùng `SceneFrame` có dải đầu 110 px (3.13) — bảng vùng không nhắc lại cụm phải của dải đầu trừ khi khác mặc định.

---

### 4.1 Đăng nhập — `#/login` (và mọi route khi chưa đăng nhập)

**Mục tiêu:** vào game bằng tài khoản có sẵn hoặc tạo tài khoản mới; hiểu ngay lỗi và cách sửa.

**Hành động chính:** "Đăng nhập" (chế độ đăng nhập) hoặc "Tạo tài khoản" (chế độ đăng ký) — `login-submit`. Nút phụ: "Chưa có tài khoản? Tạo mới" / "Đã có tài khoản? Đăng nhập" (ghost, `login-toggle-mode`).

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `LoginScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900** (không khung, toàn màn, không cuộn):

| Cụm | Cột | Nội dung | Kích thước |
|---|---|---|---|
| Thương hiệu | 2–6 (559) | `GameMark` 120, tên game 40/48 800, khẩu hiệu 18 `--text-dim`, đoạn giới thiệu 16 (tối đa 3 dòng) | căn giữa dọc |
| Thẻ biểu mẫu | 8–11 (443) | tiêu đề 22/28 → (thông báo hết phiên) → Tên đăng nhập → Mật khẩu (+ nút hiện mật khẩu 44) → khe lỗi (cao giữ chỗ 48) → nút chính lg khối → nút chuyển chế độ | nền `--bg-1`, bo 12, đệm 32, khe trường 16 |

Nền: `--bg-0` + đường đồng mức hải đồ (2.9); bỏ các đường/nút trang trí `.mt-login__deco` hiện tại.

**Bố cục mobile 360:** một cột, lề 16: `GameMark` 72 + tên 28/36 + khẩu hiệu 14 (căn trái) → thẻ biểu mẫu đầy chiều rộng, đệm 16. Cuộn được khi bàn phím mở; nút chính không ghim.

**Kích thước & màu:** input cao 44, chữ 16, viền `--line-strong`, focus viền 2 px `--signal` + vòng `--focus`; `aria-invalid` viền 2 px `--danger` + biểu tượng `warning` 16 trong ô + lỗi ở khe lỗi. Gợi ý trường (đăng ký) 14 `--text-dim`.

**Thứ tự focus:** 1 Tên đăng nhập (tự focus khi mở) · 2 Mật khẩu · 3 Hiện mật khẩu · 4 Nút "Thử lại" trong lỗi (nếu có) · 5 Đăng nhập/Tạo tài khoản · 6 Chuyển chế độ. Enter trong trường = gửi.

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | biểu mẫu trống, nút chính bật (kiểm tra cục bộ khi gửi) |
| Đang gửi | nút chính `busy` ("Đang đăng nhập…" đọc qua `role=status` ẩn); trường `readOnly`; nút chuyển chế độ vô hiệu |
| Lỗi trường (`usernameInvalid`, `passwordTooShort`, `invalidCredentials`, `usernameTaken`) | `InlineError` ở khe lỗi, focus về trường sai, trường đỏ |
| Lỗi mạng / máy chủ (`network`, `internal`, `saveFailed`) | `InlineError` + "Thử lại" (gửi lại cùng dữ liệu) |
| Giới hạn (`rateLimited`) | đếm ngược "Thử lại sau N giây" 14 `--text-dim`; nút chính vô hiệu tới 0 |
| Hết phiên | `Notice` tone amber trên biểu mẫu |
| Thành công | chuyển sang `Splash` rồi màn theo hồ sơ (logic `App.tsx`) |
| Khoá / trống | không áp dụng |

**Đối chiếu atlas:** 01-tai-khoan (`216.jpg` đăng nhập/đăng ký; `209.jpg` biểu mẫu báo lỗi tại trường) — chỉ chức năng chọn chế độ và báo lỗi tại chỗ.

**Khác với mã hiện tại:**
- `LoginScreen.tsx`: thêm khối thương hiệu bên trái (≥ 1200), `GameMark` từ `ui/art/Backdrop`; xoá `.mt-login__deco`.
- `LoginScreen.css`: bố cục 2 cụm theo lưới 12 cột ≥ 1200; `max-width: 420px` → cột 8–11 (443 px); màu theo token mới.
- Giữ nguyên toàn bộ `data-testid`, logic `logic.ts`.

**Chế độ cửa sổ game (`login/LoginScene.tsx`, `LoginScene.css`)** — không dùng `SceneFrame`; nền `sea` ban ngày + đường chân trời có tàu và hải đăng (SVG). Gốc `screen-login`.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trên phải (right 16, top 14) | nút tắt tiếng tròn | `mute-toggle` |
| Trái giữa (left 96, top = cao/2 − 390, rộng 880) | huy hiệu `GameMark` 140 + `<h1>` "Băng Sóng Bạc" 96 px viền mực + khẩu hiệu 30 px | — |
| Trái dưới (left 100, rộng 700, dưới đường chân trời) | đoạn giới thiệu | — |
| Phải (right 100, top = cao/2 − 340, rộng 520) | thẻ giấy `.st-frame--paper`: bảng tên `h2` "Đăng nhập"/"Tạo tài khoản" · thông báo hết phiên (nếu có) · form | `login-form`, `login-username`, `login-password` (nút mắt hiện/ẩn, không testid), `login-error-slot` (`login-error`, `login-cooldown`), `login-submit` (nút chính, rộng hết thẻ, chữ 32), `login-toggle-mode` |

- Nút chính `login-submit` (`<button type="submit">` lớp `st-cta btn--primary`): nhãn "Lên tàu" hoặc "Tạo tài khoản"; **`disabled` thật** khi đang gửi hoặc đang chờ hết thời gian khoá. Không cần bấm gì trước: trường trống bị kiểm phía client khi gửi ("Hãy nhập đủ tên tài khoản và mật khẩu.").
- Bản nháp form (`loginDraft`) giữ chế độ, tên, mật khẩu và thời gian chờ khi đổi giữa cảnh và màn đáp ứng (3.13).

---

### 4.2 Tân thủ và chọn phe — `#/intro`

**Mục tiêu:** Lão Đăng giới thiệu thao tác chung → người chơi xem trước và **lưu** một phe → người hướng dẫn của phe tiếp quản và dẫn vào trận đầu (hoặc về Bến cảng với hồ sơ cũ).

**Quy tắc người nói (giữ logic `introView`, `mentorIdFor`):** người nói luôn suy từ phe **đã lưu**. Bước `common` và `faction` (kể cả khi đang xem trước, huỷ, lưu lỗi): `mentor_common`. Chỉ sau khi lưu thành công và hồ sơ về `onboarding = 'mentor'`: `mentor_marine` hoặc `mentor_pirate`. Xem trước một phe **không** đổi người nói; thẻ phe chỉ hiện người dẫn tương lai ở cỡ 48.

**Hành động chính theo bước:**

| Bước | Nút chính (đúng một) | Nút phụ |
|---|---|---|
| `common`, chưa trang cuối | "Tiếp" (`intro-next`) | "Trước" secondary (từ trang 2), "Bỏ qua hướng dẫn" ghost |
| `common`, trang cuối | "Chọn phe" (`intro-next`) | như trên |
| `faction`, chưa xem trước | "Xác nhận" **vô hiệu** + lý do "Chọn Hải quân hoặc Hải tặc để xác nhận" (`faction-confirm`, `aria-disabled`) | — |
| `faction`, đang xem trước | "Xác nhận Hải quân"/"Xác nhận Hải tặc" (`faction-confirm`) | "Chọn lại" secondary (`faction-cancel`) |
| `faction`, đang gửi | nút chính `busy` | "Chọn lại" vô hiệu |
| `faction`, lưu lỗi | "Thử lại" (`faction-retry`) | "Chọn lại" |
| `mentor`, hồ sơ mới | trang cuối: "Ra khơi trận đầu" (`mentor-continue`) | "Trước", "Bỏ qua hướng dẫn" |
| `mentor`, hồ sơ cũ (`returning`) | "Về bến cảng" (`mentor-continue`) | — |

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `IntroScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900** (khung `focus`, không cuộn ở mọi bước):

| Thứ tự | Cụm | Cột | Kích thước |
|---|---|---|---|
| 1 | Đầu màn: `h1` theo bước ("Hải Đăng Tắt Lửa" / "Chọn phe" / "Người dẫn đường") | 2–11 | cao 56 |
| 2 | Bước tiến trình: 3 mốc "Giới thiệu · Chọn phe · Người dẫn phe", mốc hiện tại chữ `--text` 700 + vạch dưới 3 px `--signal` + `aria-current="step"`, mốc đã qua có `check` | 2–11 | cao 32, khe dưới 24 |
| 3 | Khung hội thoại: lưới 2 cột `208px 1fr`, khe 32 | 2–11 (1143) | |
| 3a | Cột người nói (trái): chân dung `xl` 160 → tên 18/700 → chức danh 14 `--text-dim` | trong 208 px | |
| 3b | Cột hội thoại (phải): bong thoại (nền `--bg-1`, bo 12, đệm 24, viền trái 3 px `--amber`, chữ 18/28, cao tối thiểu 160, `aria-live="polite"`) → hàng điều khiển: "Trang 2/4" 14 trái, nút phải ("Trước" secondary, "Tiếp" primary lg) → "Bỏ qua hướng dẫn" ghost, căn trái, dưới cùng | ~903 px | khe 16 |
| 3b' (bước faction) | bong thoại → **hai thẻ phe cạnh nhau** (lưới 2 cột, khe 24, mỗi thẻ ≥ 440 × 176) → **cụm xác nhận** ngay dưới thẻ (rộng cả hai thẻ): mô tả phe 16, dòng người dẫn (chân dung `sm` 48 + "Người dẫn: Hạm trưởng Thạch Vi — …" 14), ghi chú "Phe chỉ đổi người dẫn và lời thoại, không đổi luật hay thưởng" 14 `--text-dim`, dòng trạng thái, hàng nút căn phải ["Chọn lại" secondary] ["Xác nhận …" primary lg] | ~903 px | khe 24 giữa thẻ và cụm xác nhận |

Ước lượng chiều cao bước faction: 56 + 24 + 32 + 24 + 160 + 24 + 176 + 24 + 160 = 680 ≤ 780.

**Thẻ phe:** `<button aria-pressed>` nền `--bg-1`, viền 1 px `--line-strong`, bo 8, đệm 16; hàng trên: biểu tượng 32 (`shield` Hải quân / `skull` Hải tặc) + tên phe 22/28 700; dòng gợi ý 14 `--text-dim` (tối đa 2 dòng); hàng dưới: chân dung người dẫn 48 + tên người dẫn 14. Đang xem trước: viền 2 px `--signal`, nền `--signal-soft`, biểu tượng `check` 20 + tag "Đang xem" (vì ngọc và đồng cùng độ chói — xem 2.2). Hover: nền `--bg-3`.

**Bố cục mobile 360** (một cột, cuộn dọc, không ghim):
1. Đầu màn `h1` 22/28.
2. Bước tiến trình dạng chữ: "Bước 2/3 · Chọn phe" 14 + thanh 3 đoạn cao 4.
3. **Người nói phía trên hội thoại:** hàng gồm chân dung `lg` 120 + (tên 18/700, chức danh 14) bên phải, khe 12.
4. Bong thoại đầy chiều rộng, chữ 16/26, đệm 16, cao tối thiểu 120.
5. Bước faction: **hai thẻ xếp dọc**, mỗi thẻ đầy chiều rộng, cao ≥ 120, khe 12.
6. Cụm xác nhận ở cuối: mô tả, dòng người dẫn, ghi chú, rồi nút chính **khối** (lg, 52) và "Chọn lại" secondary khối bên dưới, khe 8. Khi chọn một thẻ: cuộn cụm xác nhận vào tầm nhìn (`block: 'nearest'`, `auto` khi giảm chuyển động); focus giữ trên thẻ.
7. Hàng điều khiển trang (bước common/mentor): "Trang 2/4" + nút đầy chiều rộng xếp dọc (Tiếp trên, Trước dưới).

**Chuyển người nói sau khi lưu:** cột/hàng người nói đổi chân dung và tên **cùng lúc** với lời thoại (khoá `key={mentorId}`), mờ dần 200 ms (`--dur`, hiện ngay khi giảm chuyển động); thêm một dòng `role="status"` ẩn: "{Tên} tiếp quản phần hướng dẫn."; mốc tiến trình chuyển sang "Người dẫn phe".

**Thứ tự focus:**
- Bước common/mentor: 1 khung hội thoại (nhận focus khi đổi bước, `tabIndex=-1`) · 2 "Trước" · 3 "Tiếp"/nút cuối · 4 "Bỏ qua hướng dẫn". Phím: `→` trang sau, `←` trang trước (khi focus trong khung).
- Bước faction: 1 khung · 2 thẻ Hải quân · 3 thẻ Hải tặc · 4 "Chọn lại" · 5 "Xác nhận …". Phím: Enter/Space trên thẻ = xem trước; `Esc` = huỷ xem trước, focus về thẻ vừa chọn; lỗi lưu → focus "Thử lại" (đã có).
- Hộp thoại bỏ qua: focus nút xác nhận; `Esc` đóng.

**Trạng thái:**

| Trạng thái | Hiển thị / vị trí |
|---|---|
| Mặc định | như bố cục theo bước |
| Đang tải | hồ sơ chưa có → `Splash` (do `App`); gửi `common-seen`/`mentor-seen`: nút cuối `busy` |
| Đang chờ hồ sơ sau lưu phe | nút "Xác nhận" `busy`, dòng trạng thái "Đang lưu lựa chọn…" (`intro.faction.sending`) trong cụm xác nhận |
| Trống | không áp dụng (luôn có lời thoại; thiếu khoá → bỏ trang đó) |
| Khoá | "Xác nhận" vô hiệu khi chưa xem trước, lý do hiện ngay dưới nút (`aria-describedby`) |
| Lỗi lưu phe | trong bong thoại: hộp `role="alert"` (biểu tượng `warning` `--danger`, chữ `--text`): "Chưa lưu được lựa chọn. {lý do}"; người chơi **ở lại** bước chọn với lựa chọn đang xem; nút chính thành "Thử lại" |
| `factionAlreadyChosen` (409) | như lỗi + gọi `sync()` (đã có); khi hồ sơ về, màn tự sang bước mentor của phe đã lưu |
| Lỗi `common-seen`/`mentor-seen` không thử lại được | `InlineError` dưới hàng nút |
| Thành công | đổi người nói (xem trên); bước mentor kết thúc → điều hướng theo `leaveRoute` (bố trí trận đầu / trận dở / Bến cảng) |
| Tải lại giữa chừng | hiển thị đúng bước đã lưu trên server (`onboarding`), người nói theo phe đã lưu |

**Đối chiếu atlas:** 03-chien-dich (`383.jpg` hội thoại có khung chân dung + tên người nói); 04-doi-hinh (`419.png` lời nhắc gắn với hành động kế tiếp) — chỉ chức năng "ai đang nói, nói gì, bấm gì tiếp".

**Khác với mã hiện tại:**
- `IntroScreen.tsx` › `Scene`: tách thành lưới 2 cột ≥ 768 (người nói trái, hội thoại phải); chân dung `size="xl"` (160) ≥ 768, `size="lg"` (120) < 768 (hiện luôn `lg` và luôn nằm trên).
- Thêm thành phần bước tiến trình (3 mốc) dùng `step` hiện có; không cần dữ liệu mới.
- `FactionStep`: luôn hiện cụm xác nhận dưới hai thẻ; khi `preview === null` hiện nút "Xác nhận" `aria-disabled` + lý do (hiện cụm chỉ xuất hiện sau khi chọn). Khoá chuỗi mới: `intro.faction.confirmDisabled`, `intro.faction.reason`.
- Thẻ phe: thêm hàng người dẫn (chân dung `sm` + tên, dùng `mentorIdFor({ faction: id })`), biểu tượng 32, tag "Đang xem" khi `aria-pressed`. Bỏ chân dung người dẫn khỏi `FactionPreview` (đã nằm trên thẻ) — giữ câu `intro.faction.guide` dạng chữ.
- Thêm dòng `role="status"` báo người dẫn tiếp quản (khoá mới `intro.mentor.takeover`).
- `IntroScreen.css`: `max-width: 720px` → cột 2–11 (1143) ≥ 1200; thẻ phe 2 cột từ 768 (hiện 900); bong thoại viền trái `--amber`; chữ thoại 18/28 desktop.
- Hồ sơ cũ thiếu phe (`onboarding = 'faction'`) vẫn được nhắc ở Bến cảng (4.3), không chặn chơi.

**Chế độ cửa sổ game (`intro/IntroScene.tsx`, `IntroScene.css`, `FactionEmblem.tsx`)** — `SceneFrame` `name="intro"`, nền `harbor`, `back={null}`, `home={false}`, `resources={false}`; tiêu đề theo bước: "Hải đăng tắt lửa" / "Chọn phe" / "Người dẫn đường"; `data-step` trên gốc.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Dải đầu, cụm phải | "Bỏ qua hướng dẫn" (chỉ khi được bỏ qua) → hộp xác nhận | `intro-skip` |
| Trên giữa (top 24, căn giữa) | ba mốc tiến trình | — |
| Dưới trái (left 76, bottom 164, 300 × 300) | người nói, chân dung `xl` | `intro-speaker` (`data-mentor`) |
| Đáy (left 64, right 64, bottom 36, cao ≥ 184) | hộp thoại: tab tên, vai trò, lời thoại, chỉ số trang, nút | `intro-page`, `intro-prev`, `intro-next` / `mentor-continue` (nút chính `StageCta` 74 px) |
| Giữa phải (left 404, right 64, top 124, bottom 296) — chỉ bước chọn phe | hai thẻ phe cạnh nhau (lưới 1fr 1fr, khe 44): vải cờ 148, huy hiệu SVG 120, tên 34/900; thẻ đang xem nhô lên 12 | `faction-card-marine`, `faction-card-pirate`, `faction-preview` |
| Trong hộp thoại — bước chọn phe | "Chọn lại", "Xác nhận" / "Xác nhận {phe}", "Thử lại", lỗi | `faction-cancel`, `faction-confirm`, `faction-retry`, `faction-error` (`role=alert`) |

- **Bấm trước:** ở bước chọn phe, `faction-confirm` vô hiệu (`aria-disabled`, lý do qua `aria-describedby`) cho tới khi chọn một thẻ; `Esc` huỷ xem trước.
- Nút chính: `intro-next` (trang chung), `mentor-continue` (trang cuối của người dẫn), `faction-confirm` (bước phe).
- Khác màn đáp ứng: người nói ở góc dưới trái và hộp thoại dính đáy kiểu truyện; hai thẻ phe luôn cạnh nhau.

---

### 4.3 Bến cảng — `#/` (hub)

**Mục tiêu:** biết ngay việc nên làm tiếp và đi tới Hải đồ, Thuỷ thủ đoàn, Chiêu mộ, Đấu trường bằng một cụm điều hướng rõ ràng.

**Hành động chính:** đúng một nút primary, nằm trong cụm **Nhiệm vụ kế tiếp**, chọn theo thứ tự ưu tiên (mục đầu tiên đúng thắng):

| Ưu tiên | Điều kiện | Nội dung cụm | Nút chính (`data-testid`) |
|---|---|---|---|
| 1 | `activeBattleId != null` | "Trận đang dở" | "Vào lại trận" (`hub-continue-battle`) |
| 2 | `factionPrompt(view)` = choose / greet | Lão Đăng (chân dung 72) + lời nhắc | "Chọn phe" / "Gặp người dẫn" (trong `hub-choose-faction`) |
| 3 | `tutorialCard(view)` ≠ null | người dẫn theo phe đã lưu (72) + nội dung bước `reward`/`recruit`/`levelUp`/`nextBattle` | hành động của bước (`hub-tutorial-action`) |
| 4 | `hubMainAction.kind === 'stage'` | mã + tên màn, khu, cấp đề xuất, thưởng lần đầu | "Ra khơi: {mã} {tên}" (`hub-next-stage`) → `#/campaign/<stageId>` |
| 5 | `kind === 'ending'`, chưa xem | "Hải trình hoàn tất" | "Xem hồi kết" (`hub-ending`) |
| 6 | `kind === 'ending'`, đã xem | gợi ý thử thách hoặc Đấu trường (`afterCampaignSuggestion`) | "Tới thử thách" (`hub-next-challenges`) / "Tới Đấu trường" (`hub-next-arena`) |

Các mục ưu tiên thấp hơn cũng đúng điều kiện được liệt kê thành dòng "Việc khác" ngay dưới (mỗi dòng: biểu tượng + một câu + nút secondary sm, giữ `data-testid` của chúng). Không cụm nào khác trên màn có nút primary.

> **Phạm vi bố cục:** bố cục desktop, trung gian và mobile dưới đây là màn đáp ứng `HubScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11): mọi viewport < 768 rộng, viewport dọc/gần vuông (tỉ lệ < 4:3) và viewport thấp hơn 540. Viewport ngang ≥ 768 × 540 tỉ lệ ≥ 4:3 — gồm mốc 1440 × 900 — dùng cảnh `HubScene`, xem **Chế độ cửa sổ game** cuối mục này. Bảng ưu tiên nhiệm vụ ở trên áp cho cả hai.

**Bố cục desktop 1440 × 900** (không cuộn ở trạng thái thường; cuộn trang khi có thẻ hướng dẫn `reward` dài):

| Thứ tự | Cụm | Cột | Kích thước tối thiểu |
|---|---|---|---|
| 1 | Đầu màn: "Bến cảng" + phụ đề chào "{tên thuyền trưởng}" | 1–12 | cao 56 |
| 2a | **Nhiệm vụ kế tiếp** (`hub-next-objective` / thẻ ưu tiên 1–3): panel tone amber (viền trái 3 px `--amber`), tiêu đề 22/28, nội dung, nút primary lg ở cuối cụm, rồi "Việc khác" | 1–8 (909) | cao 240 |
| 2b | **Đội hình chiến dịch**: `MiniGrid` 2×3 phe ta (chân dung `sm` 48), "4/6 thuỷ thủ", Lệnh Thuyền Trưởng đang dùng, nút secondary "Bố trí đội" | 9–12 (443) | cao 240 (bằng 2a) |
| 3 | **Lối vào** (`nav` `aria-label="Lối vào"`): 4 ô cạnh nhau, mỗi ô 3 cột | 1–12, mỗi ô 326 × 112 | |
| 4a | **Tiến độ hải trình** (`hub-progress`): thanh tiến độ "5/12 màn", 3 dòng khu (tên, x/4, trạng thái + lý do khoá), khối hồi kết | 1–8 | |
| 4b | **Tài nguyên và sức mạnh**: Đồng Vàng, Hải Lệnh (số 18/700), sức mạnh đội chiến dịch / Đấu trường | 9–12 | |

Khe giữa hàng 24. Ước lượng: 56 + 24 + 240 + 24 + 112 + 24 + 260 = 740 ≤ 780.

**Ô lối vào** (thẻ `<a>`, `hub-shortcut-<id>`): nền `--bg-1`, viền 1 px `--line-strong`, bo 8, đệm 16; biểu tượng 32 `--amber` → nhãn 18/700 ("Hải đồ", "Thuỷ thủ đoàn", "Chiêu mộ", "Đấu trường") → một dòng trạng thái 14 `--text-dim` → huy hiệu (tag cao 24) góc phải trên:

| Ô | Dòng trạng thái | Huy hiệu |
|---|---|---|
| Hải đồ (`hub-shortcut-campaign`) | "{cleared}/{total} màn · màn kế: {mã}" | — |
| Thuỷ thủ đoàn (`hub-shortcut-roster`) | "{owned}/{total} thuỷ thủ" | "+{n} nâng được" (`plus`, tone signal) khi `levelUpReadyCount > 0` |
| Chiêu mộ (`hub-shortcut-contracts`) | "{n} giấy · {m} thử thách mở" | `tokens` "{n} giấy chờ ký" (tone amber); `flag` "{m} thử thách" (tone signal) |
| Đấu trường (`hub-shortcut-arena`) | mở: "Điểm {rating}"; khoá: lý do (`arenaLockText`, `hub-shortcut-arena-reason`) | khoá: `lock` "Chưa mở" |

Ô Cài đặt (`hub-shortcut-settings`) bị **bỏ** khỏi cụm lối vào (đã có trên thanh trên). Nếu cần giữ `data-testid` cho test cũ, chuyển test sang `nav-settings`.

**Bố cục mobile 360** (cuộn dọc, khe cụm 16):
1. Đầu màn (h1 22/28, phụ đề 14).
2. Nhiệm vụ kế tiếp (đầy chiều rộng, nút primary khối lg 52; "Việc khác" dưới).
3. Lối vào: lưới **2 × 2**, mỗi ô 156 × 104 (khe 16), biểu tượng 28, nhãn 16/700, trạng thái 1 dòng cắt "…", huy hiệu dưới nhãn.
4. Tài nguyên: một hàng 2 chip lớn (cao 48) Đồng Vàng · Hải Lệnh.
5. Đội hình chiến dịch (MiniGrid ô 48).
6. Tiến độ hải trình.
7. Sức mạnh đội (2 `Stat`).
Không có gì ghim ngoài thanh dưới.

**Kích thước & màu:** `MiniGrid` dùng ô 56 (desktop) / 48 (mobile); dòng khu bị khoá nền `--bg-1`, biểu tượng `lock` + lý do 14 `--text-dim`; dòng khu đã xong `check` `--ok` + "Đã giành lại"; khu đang mở là liên kết tới `#/campaign/<targetStageId>` có `forward` 16.

**Thứ tự focus:** 1 nút chính của Nhiệm vụ kế tiếp · 2 các nút trong "Việc khác" · 3–6 bốn ô lối vào (Hải đồ → Thuỷ thủ đoàn → Chiêu mộ → Đấu trường) · 7 "Bố trí đội" · 8 các dòng khu là liên kết · 9 "Xem hồi kết"/"Đọc lại hồi kết". (Desktop: 2b đứng sau 2a trong DOM nên "Bố trí đội" sau "Việc khác" là chấp nhận được; nếu muốn khớp thứ tự đọc, đặt cụm 3 trước 2b trong DOM và dùng `grid-area` — **không** dùng `order` CSS.)

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | như trên |
| Đang tải | không có (dữ liệu đã có trước khi vào khung) |
| Trống (đội chưa ai) | 2b: MiniGrid trống + "Chưa có ai trong đội" 14 + "Bố trí đội" vẫn bật |
| Khoá | ô Đấu trường: tag "Chưa mở" + lý do; khu khoá: lý do khoá; không ô nào bị ẩn |
| Lỗi (xác nhận đã xem thưởng — `tutorialRewardSeen`) | `InlineError` trong thẻ hướng dẫn, ngay trên nút; lỗi thử lại được → toast của nền tảng |
| Thành công | hồ sơ cập nhật → cụm Nhiệm vụ kế tiếp tự chuyển sang mục ưu tiên mới; thông báo `role=status` ẩn "Đã cập nhật nhiệm vụ kế tiếp" |
| Hồ sơ cũ chưa có phe | ưu tiên 2 hiện Lão Đăng nhắc chọn phe (không chặn các lối vào) |
| Hồ sơ mới chưa xong mở đầu | điều hướng `#/intro` (giữ `needsIntro`) |

**Đối chiếu atlas:** 02-thanh-pho (`430.png`, `179.jpg` — nhiệm vụ nổi bật + lối vào các khu, trạng thái mở khoá); 11-home-va-lab (`342.jpg` thanh mốc tích luỹ → thanh tiến độ hải trình).

**Khác với mã hiện tại:**
- `HubScreen.tsx`: gộp `Panel` trận dở, `FactionPromptCard`, `TutorialCard`, `NextObjective` vào **một** cụm "Nhiệm vụ kế tiếp" chọn theo bảng ưu tiên; các mục khác thành "Việc khác" với `variant="secondary"`. Hiện có thể có 2–3 nút primary cùng lúc (trận dở + thẻ phe + thẻ hướng dẫn + hồi kết).
- `SHORTCUTS`: bỏ `settings`; mỗi ô thêm dòng trạng thái số liệu (đã có hàm: `zoneSummaries`, `levelUpReadyCount`, `openChallengeIds`, `derived.availableContractIds`, `derived.ladder`).
- Panel đội hình: nút "Bố trí đội" đổi đích từ `#/roster` sang `#/formation/stage/<derived.nextStageId>` (khi `nextStageId` null: giữ `#/roster`). Nhãn khoá i18n `hub.formation.edit` → "Bố trí đội".
- Bỏ `.mt-pulse` dưới chế độ giảm chuyển động (2.10).
- `HubScreen.css`: lưới 12 cột (2a 1–8, 2b 9–12, ô lối vào 3 cột, 4a 1–8, 4b 9–12) thay `minmax(0,1.3fr) minmax(0,1fr)`; mobile ô lối vào 2×2 thay danh sách 1 cột.

**Chế độ cửa sổ game (`hub/HubScene.tsx`, `HubScene.css`, `HubWorld.tsx`, `HubWorld.css`, `HarborPromenade.tsx` biến thể `stage`, `CharacterPicker.tsx`)** — khi khớp `STAGE_QUERY` (3.11). Sảnh là **phố cảng nguyên bản** rộng 4800 px thiết kế (SVG + CSS: trời, biển, đảo, hải đăng, tàu, hải âu, đèn đường, kè đá); mỗi chức năng là một **toà nhà**. Nhân vật người chơi chọn (mặc định Coby, sprite) đi dọc phố, camera bám theo. Không dùng `SceneFrame`; `<h1>` là bảng tên đồng thau "Làng cối xay gió Foosha" (left 452, top 16) kèm chip vùng "East Blue"; thông báo ẩn `role=status` khi nhiệm vụ kế tiếp đổi. Số đo là px thiết kế.

**Toà nhà** (trái → phải, cũng là thứ tự Tab; `left = x − w/2`, đáy phố 290):

| Toà nhà (nhãn) | Đích | `data-testid` | Trạng thái |
|---|---|---|---|
| Quán Chiêu Mộ | `#/contracts` | `hub-shortcut-contracts` | huy hiệu số giấy chờ ký |
| Bảng Thử Thách | `#/contracts`, mở sẵn tab Thử thách (`preselectContractsTab`) | — (huy hiệu `hub-shortcut-challenges-badge`) | |
| Đấu trường | `#/arena` | `hub-shortcut-arena` | chưa mở: `data-locked`, ảnh xám, biển lý do (`hub-shortcut-arena-reason`); vẫn là liên kết (cảnh Đấu trường hiện cửa sổ "chưa mở"); đã mở: "Điểm {rating}" |
| Bảng Xếp Hạng | `#/arena` | — | khoá cùng điều kiện, biển "Chưa mở" |
| Bến Tàu | `#/campaign` | `hub-pier` | |
| Trạm Tiếp Tế | `#/supply` (4.17) | `hub-shortcut-supply` | chưa mở (`!supply.unlocked`): biển lý do `hub-shortcut-supply-reason`; đã mở: "{x}/{cap} Đồng Vàng trong kho"; huy hiệu "!" `hub-shortcut-supply-badge` khi rương hôm nay chưa mở hoặc kho đầy |
| Bang Hội | `#/guild` (4.18) | `hub-shortcut-guild` | chưa mở: biển lý do `hub-shortcut-guild-reason`; đã mở: "{tên bang} · cấp {n}" hoặc "Chưa vào bang nào"; huy hiệu số việc chờ `hub-guild-badge`; cờ hiệu trên mái mang huy hiệu bang khi đã vào bang |
| Thao trường Hải quân | `#/drill` | `hub-drill-link` | chỉ dựng khi phe là Hải quân |

Mọi toà nhà là `<a href>`; toà nhà khoá vẫn là liên kết (`data-locked`, ảnh xám, biển lý do). Focus bằng bàn phím (`:focus-visible`) làm nhân vật đi tới toà nhà đó và camera đưa nó vào khung; vòng focus 5 px. Bấm vào chỗ trống trên phố cũng làm nhân vật đi tới.

**HUD** (`.hub-scene__hud`, z1, đứng trước thế giới trong DOM):

| Nhóm (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Thông tin người chơi — trên trái (left 14, top 12) | **nút chân dung** 96 (nhân vật đang chọn; bấm → hộp chọn nhân vật) + huy hiệu số màn đã giành lại · tên tài khoản · sức mạnh chiến dịch (dải đồng nghiêng 260 × 40) · dòng phe | `hub-avatar` |
| Huy chương Hải trình — dưới thông tin (left 12, top 122, rộng 96) | mở tab Hải trình của bảng nhiệm vụ | `hub-voyage` |
| Bảng tên vùng — trên (left 452, top 16) | `<h1>` "Làng cối xay gió Foosha" + chip "East Blue" | — |
| Tài nguyên — trên phải (right 16, top 14) | 3 `StagePill`: Đồng Vàng, Hải Lệnh, Sức mạnh đấu băng | `res-materials`, `res-tokens`, `hub-power-arena` |
| Hoạt động — dưới tài nguyên (right 16, top 124) | ô "Thử thách" · "Đọc lại hồi kết" (khi đã xem hồi kết) · ô hướng dẫn (khi có bước hướng dẫn) | `hub-activity-challenges`, `hub-ending-review`, `hub-activity-tutorial` |
| **Bảng nhiệm vụ** — trái (left 22, top 244, rộng 372 / gập 230, cao tối đa 440) | `StageTabs` (2.13) "Nhiệm vụ" / "Hải trình" + nút thu gọn; tab Nhiệm vụ = bảng ưu tiên ở trên (nút chính + "Việc khác"), tab Hải trình = tiến độ hải trình | `hub-next-objective`, `hub-progress` (`StageTabPanel`) |
| **Hàng cá nhân** — dưới phải (right 70, bottom 14) | "Nhiệm vụ" · Bố trí đội (huy hiệu "{n}/{max}") · Thuỷ thủ đoàn (huy hiệu "+{n}") · Hải đồ (ô lớn, bong nhãn mã màn kế) | `hub-personal-quest`, `hub-shortcut-formation`, `hub-shortcut-roster` (`hub-shortcut-roster-badge`), `hub-shortcut-campaign` |
| Mũi tên gập — góc dưới phải (right 12, bottom 14, 44 × 64) | gập/mở cả hàng cá nhân; nhớ trong sessionStorage | `hub-personal-fold` (`aria-expanded`) |
| Tiện ích — dưới trái (left 12, bottom 88) | `SceneHudMute`, `SceneHudSettings` (tròn 56, cùng kiểu cụm phải của `SceneFrame`) | `mute-toggle`, `nav-settings` |
| Dải người dẫn — dưới trái (left 12, bottom 12, 430 × 64) | tên người dẫn + một dòng tóm tắt nhiệm vụ chính; bấm → mở tab Nhiệm vụ | — |
| Điều khiển — đáy giữa (bottom 14) | nhóm "Di chuyển": "Chạy sang trái" / "Chạy sang phải" (tròn 56) · nhóm "Tập đòn": "Đánh thường" / "Dùng kỹ năng" (`aria-disabled` khi đang ra đòn); mỗi nút có **chú thích nhìn thấy** 16 px | không testid; nhân vật `harbor-coby` trong `harbor-promenade` |

**Hộp chọn nhân vật** (`CharacterPicker.tsx`; mở bằng `hub-avatar`): `Dialog` kiểu game `hub-character-picker` (rộng 1200), tiêu đề "Chọn nhân vật". Danh sách thẻ `role="radiogroup"`, mỗi thẻ `role="radio"` `hub-character-<id>` (10 nhân vật trong `lobbyCharacters.ts`; thẻ đang dùng có nhãn "Đang dùng" và nhận focus đầu); mũi tên/Home/End chuyển và vòng lại. Khung xem thử `hub-character-preview` (`hub-character-preview-actor`) với nút tư thế `hub-character-play-idle` / `-run` / `-attack` / `-skill` / `-formation` và `hub-character-flip`; ghi chú khi giảm chuyển động. Chân: `hub-character-cancel`, `hub-character-confirm` (vô hiệu khi chưa đổi). Lựa chọn lưu **theo tài khoản, trên thiết bị**: localStorage `bsb.lobby.character.<userId>` (`lobbyCharacterStore.ts`; bị chặn → giữ trong bộ nhớ; giá trị lạ → `coby`). Sảnh dạng web đáp ứng có cùng lối vào: nút "Đổi nhân vật" (`hub-avatar`, `LobbyCharacterButton`).

- Nút chính duy nhất: `LinkButton` primary trong tab Nhiệm vụ (`hub-continue-battle`, `hub-choose-faction`, `hub-next-stage`, `hub-ending`, `hub-next-challenges`, `hub-next-arena`, `hub-tutorial-action` theo bảng ưu tiên). Gập bảng hoặc chuyển sang tab Hải trình thì nút này bị ẩn.
- Thứ tự Tab (theo DOM của `HubScene.tsx`): `hub-avatar` → tab bảng → nút thu gọn → nội dung tab đang mở → `hub-voyage` → ô hoạt động → 8 toà nhà (trái → phải) → hàng cá nhân → mũi tên gập → tắt tiếng → Cài đặt → dải người dẫn → điều khiển (e2e `layout-1440` kiểm vùng và việc toà nhà vào khung khi nhận focus).
- Khác màn đáp ứng: không có đầu màn và lưới cụm; lối vào là toà nhà trong phố (màn đáp ứng: ô lối vào + phố Foosha dùng ảnh); tiến độ hải trình chỉ ở tab "Hải trình"; không có panel Đội hình chiến dịch (thay bằng ô `hub-shortcut-formation`); tài nguyên là pill.

---

### 4.4 Hải đồ chiến dịch — `#/campaign` và chi tiết màn `#/campaign/<stageId>`

**Mục tiêu:** thấy tiến độ ba vùng biển, chọn một màn, kiểm tra điều kiện (đội, cấp đề xuất, khoá) và phần thưởng rồi ra khơi.

**Hành động chính:**

| Trạng thái | Nút chính |
|---|---|
| Chưa chọn màn | "Mở màn kế tiếp: {mã}" (trong khối gợi ý `stage-detail-empty`) |
| Đã chọn màn mở / đã qua | "Ra khơi" (`stage-deploy`) → `#/formation/stage/<id>` |
| Đã chọn màn khoá | "Ra khơi" vô hiệu (`aria-disabled`, biểu tượng `lock`) + lý do; nút secondary "Tới {mã}" (`stage-lock-goto`) |
| `stageId` không tồn tại | không có primary; Notice + "Về hải đồ" secondary |

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `CampaignScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900:**

| Thứ tự | Cụm | Cột | Kích thước / hành vi |
|---|---|---|---|
| 1 | Đầu màn: "Hải đồ chiến dịch", phụ đề "{cleared}/{total} màn" | 1–12 | cao 56 |
| 2 | **Hải đồ** (`nav.mt-camp__map`) | **1–8** (909) | cuộn cùng trang |
| 2a | Tab khu (`zone-tab-<id>`): 3 nút liền nhau dạng phân đoạn, cao 44, mỗi nút "{tên} {x}/4" + biểu tượng trạng thái (`lock`/`signal`/`check`); khu chứa màn đang chọn có `aria-current`. Bấm = cuộn tới khu + focus tiêu đề khu (giữ) | 1–8 | dính `top: 64+24` khi cuộn (`position: sticky`, nền `--bg-0`) |
| 2b | Ba khối khu (`zone-<id>`), khe 24. Mỗi khối: nền giấy hải đồ (2.9), bo 12, đệm 24; đầu khối (số khu trong vòng 32, tên 22/28, tiến độ, tag trạng thái); lời dẫn khu 16 (tối đa 3 dòng, "Đọc thêm" mở rộng); **tuyến 4 nút màn** nằm ngang | 1–8 | khối cao tối thiểu 280 |
| 2c | Nút màn (`stage-node-<id>`): `<a>` 128 × 96, bo 8, nền `--bg-1`, viền 1 px `--line-strong`; nội dung: biểu tượng 20, mã 16/700, trạng thái 12 ("Đã qua"/"Đang mở"/"Khoá"); boss: 152 × 112, viền 2 px `--amber`, tag "Boss"; màn kế tiếp: tag "Kế tiếp" (`flag`) + viền `--amber` (nhấp nháy chỉ khi chuyển động đầy đủ); đang chọn (`aria-current`): viền 2 px `--signal` + nền `--signal-soft` + `check`. Đường nối giữa nút: đã mở = nét liền 2 px `--amber`; chưa = nét đứt 2 px `--line-strong` | | khe giữa nút ≥ 48 |
| 2d | Khu khoá: phủ sọc mờ trên tuyến, nút màn vô hiệu (vẫn focus được để đọc lý do), dòng lý do `zone-lock-reason-<id>` (biểu tượng `lock` + câu) + "Tới {mã}" secondary sm | | |
| 2e | Cơ chế khu (danh sách `info` + tên + mô tả 14) và boss khu (chân dung `sm` 48 + tên) — gập trong `<details>` "Cơ chế & boss" mặc định mở với khu đang mở, đóng với khu đã qua | | |
| 3 | **Chi tiết màn** (`stage-detail`) | **9–12** (443) | `position: sticky; top: 88`; `max-height: calc(100dvh − 88 − 32)` (= 780 ở 900 px); bên trong: đầu cố định, thân cuộn, chân cố định |
| 3a | Đầu chi tiết (cao 64): mã + tên 22/28 (focus khi đổi màn), tag trạng thái + tag Boss, nút "Đóng" ghost sm 44 | | |
| 3b | Thân cuộn: lời giới thiệu 16 · thông tin (kiểu đội, cấp đề xuất, Lệnh của địch) · các đợt địch (mỗi đợt: nhãn + `MiniGrid` địch ô 48 + danh sách tên/cấp/vị trí/vai trò 14) · gọi viện · boss (chân dung `lg` 120, mô tả, "Cách ra đòn" tone amber, "Cách khắc chế" tone ok) · thưởng lặp lại · thống kê (số lần qua, ít vòng nhất) | | khe 16 |
| 3c | **Chân "Cụm ra khơi"** (ghim đáy panel, nền `--bg-1`, viền trên `--line`, đệm 16): **điều kiện** (`stage-team-check`: "Đội: cấp cao nhất 4 · TB 3,2 · đề xuất 5" + tag "Dưới cấp đề xuất" `warning` + liên kết "Nâng cấp" / "Bố trí đội" khi trống) → **phần thưởng lần đầu** (`RewardList` một hàng, tag "Đã nhận" `check` `--ok` nếu đã nhận) → **nút "Ra khơi" primary lg khối** (hoặc vô hiệu + lý do `stage-lock-reason` + "Tới {mã}") | | cao ≈ 180 |

Khi chưa chọn màn, cột 9–12 hiện khối gợi ý (`stage-detail-empty`): biểu tượng `info`, "Chọn một màn trên hải đồ để xem chi tiết.", nút primary "Mở màn kế tiếp: {mã}".

**Bố cục mobile 360:**
1. Đầu màn.
2. Tab khu: cuộn ngang được (mỗi nút ≥ 44 cao, rộng theo chữ), dính dưới thanh trên.
3. Khối khu xếp dọc; tuyến nút màn thành **lưới 2 × 2** (mỗi nút 156 × 88, khe 16) theo thứ tự đọc trái→phải, trên→dưới; đường nối ẩn, thay bằng số thứ tự trên nút.
4. Chọn màn → route `#/campaign/<id>` → **bottom sheet** chi tiết (`BottomSheet`, `max-height: 85dvh`): đầu 56 (mã + tên 18/700, nút đóng 44), thân cuộn (3b), **chân ghim** = "Cụm ra khơi" (3c) phía trên safe-area. Thanh dưới bị nền phủ che khi sheet mở.
5. Đóng (nút đóng, `Esc`, chạm nền phủ, nút Back trình duyệt) → `navigate({ name: 'campaign' }, { replace: true })`, focus trả về nút màn vừa mở.

**Thứ tự focus:** 1–3 tab khu · 4 (khu 1) "Tới {mã}" nếu khoá · 5–8 bốn nút màn · 9 "Cơ chế & boss" · … lặp cho khu 2, 3 · chi tiết: tiêu đề (nhận focus khi đổi màn) → "Đóng" → liên kết trong thân ("Bố trí đội", "Nâng cấp") → "Ra khơi"/"Tới {mã}". Phím: `Esc` khi focus trong chi tiết (desktop) hoặc sheet (mobile) = đóng chi tiết. Trong tuyến nút màn: `←/→` sang nút trước/sau trong cùng khu (roving tabindex — một điểm dừng Tab mỗi khu).

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | hải đồ + khối gợi ý (chưa chọn) hoặc chi tiết |
| Đang tải | không có (nội dung có sẵn) |
| Trống | không áp dụng (luôn có 12 màn) |
| Khoá (khu) | sọc mờ + `lock` + lý do + "Tới {mã}" |
| Khoá (màn) | nút màn: biểu tượng `lock`, chữ "Khoá"; chi tiết: nút Ra khơi vô hiệu + lý do ngay dưới + "Tới {mã}" |
| Đội trống | điều kiện: "Chưa có ai trong đội" + "Bố trí đội" secondary sm; "Ra khơi" vẫn bật (màn bố trí sẽ chặn với lý do) |
| Dưới cấp đề xuất | tag `warning` "Dưới cấp đề xuất" tone amber (chữ `--text`) + "Nâng cấp" → `#/roster`; không chặn |
| Lỗi (`stageId` sai) | Notice tone amber `role=alert` (`stage-missing`) "Không tìm thấy màn này." + "Về hải đồ" |
| Thành công (vừa qua màn, quay lại hải đồ) | nút màn chuyển "Đã qua" `check` `--ok`; đường nối sáng; màn kế có tag "Kế tiếp" |

**Đối chiếu atlas:** 03-chien-dich (`385.jpg`, `415.png` tuyến địa điểm và vùng chưa mở bị che; `351.jpg` chọn boss, xem vật phẩm và vào đánh trong cùng một khung) — chức năng: tiến độ, khoá, điều kiện + thưởng + nút vào cùng chỗ.

**Khác với mã hiện tại:**
- `CampaignScreen.css`: lưới `minmax(0,1fr) minmax(320px,400px)` (≥ 900) → cột 1–8 / 9–12 (≥ 1200); 768–1199 → 1–5 / 6–8; < 768 chi tiết thành bottom sheet (hiện chi tiết nằm dưới hải đồ và cuộn tới bằng `scrollIntoView`).
- `ZoneBlock`: nút màn từ danh sách dọc sang **tuyến ngang 4 nút** (desktop) / lưới 2×2 (mobile); thêm roving tabindex trong tuyến; cơ chế & boss gập vào `<details>`.
- `StageDetail.tsx`: tách thành đầu / thân cuộn / **chân ghim**; chuyển `stage-team-check`, thưởng lần đầu và `stage-deploy` (cùng lý do khoá) vào chân ghim — hiện nút Ra khơi nằm cuối panel sau thống kê, cách điều kiện và thưởng nhiều khối. Thưởng lặp lại và thống kê ở lại thân.
- Thêm `Esc` đóng chi tiết; mobile dùng `BottomSheet` (mới) bọc `StageDetail`; bỏ đoạn `scrollIntoView` cho mobile trong `useEffect` (sheet tự hiện).
- `useEffect` trong `StageDetail` đổi `matchMedia('(min-width: 900px)')` → `768`.
- Chân dung boss khu `sm` (sẽ thành 48 qua token), boss chi tiết `lg` (giữ).

**Chế độ cửa sổ game (`campaign/CampaignScene.tsx`, `CampaignScene.css`, `CampaignArt.tsx`, `chartLayout.ts`)** — `SceneFrame` `name="campaign"`, `<h1>` "Hải đồ chiến dịch", nền `chart`, dòng phụ chip "Đã giành lại {x}/{y} màn"; quay lại về sảnh.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trái (left 24, top 130, bottom 24, rộng 310) | `nav` hải đồ: tab vùng biển dọc (cao ≥ 76, tab đang xem dịch phải 14; `↑/↓` chuyển) · "Nhật ký vùng biển": lý do khoá, lời dẫn (gập 5 dòng khi > 140 ký tự, "Đọc thêm"), cơ chế, boss | `zone-tab-<zoneId>` (`aria-current`), `zone-lock-reason-<zoneId>` |
| Giữa (left 360, top 130, bottom 24, rộng 750) | hải đồ vùng đang xem: đầu 46 (bảng tên, tiến độ, trạng thái) + bàn rộng 700: tranh vùng (SVG co giãn), đường nối, các nút màn hình con dấu (r 40, boss 52; `←/→` chuyển) | `zone-<zoneId>`, `zone-progress-<zoneId>`, `stage-node-<id>` (liên kết `#/campaign/<id>`) |
| Phải (left 1122, top 130, bottom 38, rộng 441) | chi tiết màn: đầu (mã + tên, "Đóng"), thân cuộn (khoá + "Tới {mã}", mô tả, đợt địch, boss, kiểm đội, thưởng, thống kê), chân ghim | `stage-detail`, `stage-lock-reason`, `stage-lock-goto`, `stage-boss`, `stage-boss-pattern`, `stage-boss-counter`, `stage-team-check`, **`stage-deploy`** (nút chính "Ra khơi") · chưa chọn: `stage-detail-empty` (la bàn, gợi ý, nút "Mở màn kế tiếp: {mã}") · màn không tồn tại: `stage-missing` |

- **Bấm trước:** chi tiết chỉ hiện sau khi chọn một nút màn (hoặc mở `#/campaign/<id>`); khi chưa chọn, nút chính của cảnh là "Mở màn kế tiếp" trong `stage-detail-empty`. `Esc` hoặc "Đóng" đóng chi tiết (về `#/campaign`, focus trả về nút màn); mở chi tiết thì focus vào tiêu đề.
- `stage-deploy` khi màn khoá: `aria-disabled` + lý do (`aria-describedby`), vẫn focus được; khi mở: liên kết tới `#/formation/stage/<id>`.
- Tranh vùng (`CampaignArt`, SVG nguyên bản, 3 kiểu lặp theo thứ tự vùng): vịnh (hải đăng, cầu tàu, xác tàu, mỏ neo gãy, hoa gió), rạn (đảo nhỏ, san hô, sứa, bọt), bão (xoáy, mây, sét, đảo cột thu lôi). Vị trí nút màn lấy từ `chartLayout.routePoints` trên bàn 750 × 746 (đặt theo %).
- Khác màn đáp ứng: không cuộn trang; mỗi lúc hiện **một** vùng (chọn bằng tab trái) thay vì ba khối khu xếp dọc; chi tiết luôn ở cột phải.

---

### 4.5 Thuỷ thủ đoàn — `#/roster`

**Mục tiêu:** tìm, lọc và chọn một thuỷ thủ để xem vai trò, chỉ số, chi phí nâng cấp; biết ai chưa có và lấy ở đâu.

**Hành động chính:** khi chưa chọn ai: **không có** nút primary (chỉ danh sách); khi đang hướng dẫn `recruit`: "Đưa {tên} vào đội" (trong Notice, → bố trí màn kế). Khi chọn một thuỷ thủ → chuyển route `#/roster/<heroId>` (4.6).

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `RosterScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900** (màn **chính–phụ** dùng chung với 4.6):

| Thứ tự | Cụm | Cột | Kích thước / hành vi |
|---|---|---|---|
| 1 | Đầu màn: "Thuỷ thủ đoàn", phụ đề "{owned}/{total} thuỷ thủ", `actions`: chip Đồng Vàng | 1–12 | cao 56 |
| 2 | Notice hướng dẫn (`levelUp` / `recruit`) nếu có | 1–12 | |
| 3 | **Cột danh sách** | **1–4** (443) | `position: sticky; top: 88`; `max-height: calc(100dvh − 120)`; cuộn trong cột |
| 3a | Bộ lọc: ô tìm (44, `roster-search`) → chip vai trò (cuộn ngang nếu thiếu chỗ) → chip tuyến trước/sau → chip "Nâng được" → "Xoá lọc" ghost → "{n} kết quả" 14 `role=status` | | khe 8 |
| 3b | Nhóm "Đã có ({n})" rồi "Chưa có ({n})"; mỗi mục (`hero-card-<id>`, `<a>`) cao ≥ 72: chân dung `sm` **48** · tên 16/700 · chức danh 14 `--text-dim` · hàng tag (vai trò, "Cấp 3", "Mới", "Trong đội", "Đấu trường", "Nâng được" `plus` `--ok`) · chi phí nâng cấp 14 `--amber`; chưa có: chân dung mờ + tag `lock` "Chưa có" + nguồn mở 14 | | khe 8 |
| 4 | **Bảng chi tiết** | **5–12** (909) | khi chưa chọn: khối giữ chỗ (biểu tượng `roster` 48, "Chọn một thuỷ thủ để xem chi tiết", thống kê nhanh: "{n} người nâng được", "{m} người chưa có") |

**Bố cục mobile 360:** danh sách đầy chiều rộng (bộ lọc ở trên, chip cuộn ngang); mỗi mục 64 cao tối thiểu; bấm mục → trang `#/roster/<heroId>` toàn màn (không bottom sheet vì nội dung dài, có nút quay lại).

**Kích thước & màu:** chip lọc: cao 44 (vùng chạm), hình viên thuốc bo 22, viền `--line-strong`; bật (`aria-pressed`): viền 2 px `--signal`, nền `--signal-soft`, biểu tượng `check` 14. Mục danh sách hover nền `--bg-3`; mục đang mở (ở 4.6) viền trái 3 px `--signal` + `aria-current="page"`.

**Thứ tự focus:** 1 ô tìm · 2 chip "Tất cả" · 3–n chip vai trò · chip tuyến trước · chip tuyến sau · "Nâng được" · "Xoá lọc" · các mục "Đã có" · các mục "Chưa có" · (Notice: nút hành động hướng dẫn đứng trước ô tìm).

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | danh sách + giữ chỗ chi tiết |
| Đang tải | không có |
| Trống do lọc | `EmptyState` (`roster-empty`) trong cột danh sách: "Không có thuỷ thủ khớp bộ lọc" + "Xoá lọc" primary (đây là nút chính duy nhất ở trạng thái này) |
| Khoá | mục "Chưa có": chân dung mờ + `lock` + nguồn mở ("Qua màn z1s3" / "Giấy chiêu mộ") |
| Lỗi | không có lệnh ở màn này |
| Thành công | sau khi nâng cấp ở 4.6, mục cập nhật cấp và tag |

**Đối chiếu atlas:** 07-nhan-vat (`405.png` hồ sơ + danh sách nhân vật sở hữu cạnh nhau; `132.jpg` thẻ nổi bật trên danh sách) — chức năng chọn trong danh sách và xem chi tiết bên cạnh.

**Khác với mã hiện tại:**
- `RosterScreen.tsx` / `HeroScreen.tsx`: tách bộ lọc + danh sách thành thành phần `RosterList` dùng chung; từ 1200 trở lên `RosterScreen` và `HeroScreen` cùng dựng bố cục chính–phụ (danh sách cột 1–4, chi tiết cột 5–12). Hiện `roster` là lưới thẻ `auto-fill minmax(300px,1fr)` toàn trang và `hero` là trang riêng không có danh sách.
- Chân dung trong danh sách `md` (72) → `sm` (48).
- `roster.css`: lưới chính–phụ; danh sách dính và cuộn trong cột.
- Giữ `sessionStorage` bộ lọc (`FILTER_KEY`) — dùng chung khi chuyển giữa roster và hero.

**Chế độ cửa sổ game (`roster/RosterScene.tsx`, `RosterScene.css`)** — một cảnh cho cả `#/roster` và `#/roster/<id>` (4.6). `SceneFrame` `name="roster"` (hồ sơ: `name="hero"`), `<h1>` "Thuỷ thủ đoàn", nền `cabin`, dòng phụ "{owned}/{total} thuỷ thủ". `#/roster` hiện thuỷ thủ đầu tiên đã có (không đổi URL); quay lại về sảnh. `#/roster/<id>`: quay lại về danh sách ("Thuỷ thủ đoàn") và có thêm `nav-hub`.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trái (left 24, top 124, rộng 420) | cột thông tin: băng rôn cấp ("Cấp x / y" hoặc "Chưa có") · vai trò · tuyến · danh hiệu · **kỹ năng** (huy hiệu tròn 68, bấm → popover mô tả, chi phí, hồi chiêu, tầm) · chỉ số (biểu tượng 52 + số) | `hero-level`, `hero-skill-<skillId>` |
| Giữa (left 550, top 130, bottom 178, rộng 400) | **hình nhân vật** (`StageFigure` rộng 300, khung `frame`, `tall`: ảnh `full` đứng 2:3, ảnh `bust`/SVG vuông đặt sát đáy — 2.13; mờ khi chưa có) + bóng; bong bóng thoại (câu đầu của tiểu sử) chéo trái trên; chip "Chưa có" khi chưa sở hữu; **dải tên** rộng 360: khối vai trò màu, `h2` tên (nhận focus khi đổi thuỷ thủ), vạch cấp | — |
| Phải (right 24, top 130, rộng 250) | tab dọc cao 96 (`↑↓←→`, Home/End): "Nâng cấp", "Hồ sơ" | `hero-tab-upgrade`, `hero-tab-profile` |
| Giữa phải (right 290, top 130, bottom 186, rộng 380) | bảng của tab — Nâng cấp: cấp + thanh tiến độ, bảng chỉ số, lý do, kiếm thêm Đồng Vàng, nút chính; chưa có: nguồn mở khoá + nút tới màn/chiêu mộ. Hồ sơ: tiểu sử, vị trí trong đội, nguồn | `hero-stats`, `hero-levelup-reason`, `hero-earn-materials`, **`hero-levelup`** (nút chính), `hero-source-status` |
| Dưới phải (right 24, bottom 178) | nút tròn lớn có chú thích: "So sánh" → popover; "Đội hình" (chỉ khi đã có và có màn kế) | `hero-compare-toggle` (popover `hero-compare`: `hero-compare-select`, `hero-compare-table`), `hero-lineup` |
| Đáy (left 16, right 16, bottom 12, cao 150) | **dải thuỷ thủ**: nút "Lọc" (84 × 108, huy hiệu số kết quả khi có lọc) → popover · `hero-prev`/`hero-next` (vòng) · thẻ 118 × 122 cuộn ngang (đã có trước, chưa có sau; vai trò, cấp hoặc khoá, tối đa 3 nhãn, dải tên; `←/→` chuyển) | `roster-filter-toggle`, `hero-card-<id>` (`data-owned`, `aria-current`), `hero-prev`, `hero-next` |
| Dưới trái (left 24, bottom 178, rộng 420) — chỉ `#/roster` | nhắc hướng dẫn `levelUp` / `recruit` | — |

- Popover lọc (mở lên trên, rộng 430): `roster-search` (tự focus, đếm kết quả `role=status`), `roster-filter-role-all` / `roster-filter-role-<role>`, `roster-filter-row-front` / `-back`, `roster-filter-upgradable`, `roster-filter-clear`, trống: `roster-empty`.
- Popover là `StagePopover` (2.13): kỹ năng (mở xuống, rộng 380), so sánh (mở lên, 560), lọc (mở lên, 430); mỗi lúc một cái; đóng khi bấm ra ngoài, khi focus rời, khi đổi thuỷ thủ, hoặc `Esc` (focus về nút mở). Lựa chọn so sánh giữ qua các lần đổi thuỷ thủ.
- **Bấm trước:** chi tiết kỹ năng cần bấm huy hiệu; so sánh cần chọn thuỷ thủ trong select. `hero-levelup` `aria-disabled` + lý do khi không đủ điều kiện, `aria-busy` khi đang gửi.
- Khác màn đáp ứng: không có danh sách cột trái/bộ lọc nổi; danh sách là dải thẻ ở đáy, bộ lọc nằm trong popover; nâng cấp/hồ sơ là hai tab.

---

### 4.6 Hồ sơ thuỷ thủ — `#/roster/<heroId>`

**Mục tiêu:** đọc vai trò, tuyến đề xuất, chỉ số theo cấp, kỹ năng; nâng cấp với chi phí rõ ràng; biết cách mở khoá nếu chưa có.

**Hành động chính:**

| Trạng thái | Nút chính |
|---|---|
| Đã có, đủ Đồng Vàng | "Nâng lên cấp {n+1} · {cost} Đồng Vàng" (`hero-levelup`) |
| Đã có, thiếu Đồng Vàng | "Nâng lên cấp …" vô hiệu + lý do "Thiếu {x} Đồng Vàng" (`hero-levelup-reason`); nút secondary "Kiếm Đồng Vàng ở {mã}" / "Đấu trường" |
| Đã có, cấp tối đa | "Đã đạt cấp tối đa" vô hiệu (không lý do đỏ, tag `check`) |
| Chưa có, mở bằng màn | "Tới màn {mã}" (→ `#/campaign/<id>`) |
| Chưa có, mở bằng giấy chiêu mộ | "Tới Chiêu mộ" |
| Id không tồn tại | "Về Thuỷ thủ đoàn" |

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `HeroScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900:** cột 1–4 = danh sách (4.5, mục đang xem `aria-current`); cột 5–12 = chi tiết, cuộn cùng trang:

| Thứ tự | Cụm (trong cột 5–12, 909 px) | Kích thước |
|---|---|---|
| 1 | Đầu chi tiết: nút quay lại "Thuỷ thủ đoàn" ghost sm (chỉ < 1200), phân trang "‹ Trước · Sau ›" (`hero-prev`/`hero-next`) bên phải | cao 44 |
| 2 | **Hồ sơ**: lưới `160px 1fr` khe 24 — chân dung `xl` **160** · tên 28/36, chức danh 16 `--text-dim`, hàng tag (vai trò, "Tuyến trước/sau" `shield`/`target`, "Đã có" `check` / "Chưa có" `lock`), lời giới thiệu 16 (tối đa 4 dòng) | cao ≥ 176 |
| 3 | **Cụm nâng cấp** (panel tone amber nếu nâng được, ngược lại default): "Cấp 3/10" 22/700 (`hero-level`) → nút chính lg (rộng 360) + chi phí trong nút → lý do / nguồn kiếm Đồng Vàng (`hero-earn-materials`) → "Đang có {x} Đồng Vàng" 14 → dòng `role=status` "Đã lên cấp {n}" | ngay dưới hồ sơ, khe 24 |
| 4 | **Chỉ số** (`hero-stats`): bảng 3 cột (Chỉ số · Hiện tại · Cấp sau +Δ), số `.num` 16, Δ dương `--ok` kèm dấu "+" | |
| 5 | **Kỹ năng**: mỗi kỹ năng một thẻ (`hero-skill-<id>`): tên 18/700, loại, chi phí Sĩ Khí, hồi chiêu, phạm vi (biểu tượng hình dạng + chữ), mô tả 16 | |
| 6 | **So sánh** (`hero-compare`): select 44 chọn thuỷ thủ khác + bảng | |

Chưa có: cụm 3 thay bằng "Nguồn mở khoá" (chữ nguồn, trạng thái `hero-source-status` với biểu tượng, nút chính tới nguồn).

**Bố cục mobile 360:** trang toàn màn: nút quay lại → hồ sơ dạng cột (chân dung `lg` 120 căn trái + tên bên phải; tag và lời giới thiệu bên dưới) → cụm nâng cấp (nút khối lg 52) → chỉ số → kỹ năng → so sánh. Không ghim nút (cụm nâng cấp nằm ngay màn đầu: 56 + 16 + 136 + 16 + 160 ≈ 384 < 620).

**Kích thước & màu:** chi phí trong nút: biểu tượng `materials` 16 + số 16/700 trên nền đồng (chữ tối 8.54:1); lý do thiếu: biểu tượng `warning` `--danger` + chữ `--text` 14.

**Thứ tự focus:** (desktop) danh sách trước như 4.5 → 1 "‹ Trước" · 2 "Sau ›" · 3 nút nâng cấp / nút tới nguồn · 4 liên kết kiếm Đồng Vàng · 5 select so sánh · 6 các phần tử trong kỹ năng (không có). Khi đổi `heroId` (bấm mục danh sách hoặc phân trang), focus chuyển tới tên thuỷ thủ (`h2`, `tabIndex=-1`) thay vì `main` để người dùng bàn phím không phải Tab lại qua danh sách.

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | như trên |
| Đang gửi nâng cấp | nút `busy`, giữ nhãn |
| Thành công | âm `levelUp`, dòng `role=status` "Đã lên cấp {n}", bảng chỉ số cập nhật, Δ mới |
| Lỗi thử lại được | toast của nền tảng (có "Thử lại") |
| Lỗi khác (`notEnoughMaterials`, `maxLevel`, `notOwned`) | `InlineError` trong cụm nâng cấp |
| Khoá (thiếu tài nguyên / tối đa / chưa có) | xem bảng hành động chính |
| Trống / id sai | `HeroMissing`: EmptyState + "Về Thuỷ thủ đoàn" primary |

**Đối chiếu atlas:** 07-nhan-vat (`405.png` hồ sơ + chỉ số; `164.jpg` nâng cấp: vật liệu hiện có và mốc tăng trưởng; `156.jpg` bảng chỉ số bung) — chức năng: chi phí, hiệu quả nâng cấp đặt cạnh nút.

**Khác với mã hiện tại:**
- `HeroScreen.tsx`: chân dung `xl` (đang 220 px qua CSS) → 160 px desktop, `lg` 120 mobile; dựng trong bố cục chính–phụ (4.5) ≥ 1200.
- Đưa cụm nâng cấp lên **trước** bảng chỉ số và tách khỏi panel "Cấp" (hiện nút nằm dưới bảng chỉ số trong cùng panel).
- Focus khi đổi `heroId` → tên thuỷ thủ.
- `roster.css` `.mt-hero__portrait { max-width: 220px }` → bỏ.

**Chế độ cửa sổ game:** cùng cảnh `RosterScene` với `#/roster` — xem bản đồ vùng ở 4.5. Khác: gốc `screen-hero`; `scene-back` về `#/roster`, có `nav-hub`; không có nhắc hướng dẫn; thuỷ thủ không tồn tại → `hero-missing` + nút về danh sách. Đổi giữa `#/roster` và `#/roster/<id>` không dựng lại cảnh (cùng khoá `roster`).

---

### 4.7 Bố trí đội — `#/formation/<mode>/<id>` (stage · challenge · arena)

**Mục tiêu:** đặt thuỷ thủ vào lưới 2 × 3 (hàng trước/hàng sau, 3 làn), thấy đội địch và mối đe doạ, chọn Lệnh Thuyền Trưởng, rồi ra khơi.

**Khác nhau giữa ba chế độ** (giữ `resolveContext`):

| | `stage` | `challenge` | `arena` |
|---|---|---|---|
| Giới hạn người | `balance.campaign.maxAllyUnits` | `challenge.maxAllyUnits` | `balance.arena.maxAllyUnits` |
| Ô bị chiếm sẵn | không | có thể có Đèn Hiệu (`device.slot`) | không |
| Lưu đội lên hồ sơ | có (`formations.campaign`, hiện "Đang lưu…/Đã lưu") | **không** (`kind = null`) — hiện ghi chú "Đội thử thách không lưu vào hồ sơ" | có (`formations.arena`) |
| Đội địch xem trước | đợt 1 + "còn {n−1} đợt" | đợt 1 + "còn {n−1} đợt" | đội băng đối thủ (1 đợt) |
| Quay lại | `#/campaign/<id>` | `#/contracts` | `#/arena` |
| Phụ đề | "{mã} {tên màn}" | tên thử thách | "Gặp {tên băng}" |

**Hành động chính:** "Ra khơi" (`formation-start`). Vô hiệu khi đội trống ("Cần ít nhất 1 thuỷ thủ") hoặc nội dung khoá ("Chưa mở: {lý do}") — lý do hiện ngay trên nút (`aria-describedby`). Khi đang chờ trận: `busy`. Khi `battleInProgress`: hộp thoại với primary "Vào lại trận", danger "Bỏ trận cũ", ghost "Huỷ".

> **Phạm vi bố cục:** bố cục desktop, trung gian và mobile dưới đây là màn đáp ứng `FormationScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11): mọi viewport < 768 rộng, viewport dọc/gần vuông (tỉ lệ < 4:3) và viewport thấp hơn 540. Viewport ngang ≥ 768 × 540 tỉ lệ ≥ 4:3 — gồm mốc 1440 × 900 — dùng cảnh `FormationScene`, xem **Chế độ cửa sổ game** cuối mục này. Ba chế độ, hành động chính, ô khoá và trạng thái áp cho cả hai.

**Bố cục desktop 1440 × 900** (mục tiêu: không cuộn trang ở 900 px; cột phụ cuộn trong):

| Thứ tự | Cụm | Cột | Kích thước / hành vi |
|---|---|---|---|
| 1 | Đầu màn: "Bố trí đội", phụ đề theo chế độ, quay lại ghost sm | 1–12 | cao 56 |
| 2 | Dải thông báo (khoá — tone danger + "Tới …"; trận dở — tone amber + "Vào lại trận" secondary; thuỷ thủ mới — tone amber; đã bỏ trận — tone ok) | 1–12 | mỗi dòng ≥ 48 |
| 3 | Dải thông tin: tag "Cấp đề xuất 5", "{n} đợt", "Lệnh địch: …", và (challenge) "Không lưu vào hồ sơ" | 1–8 | cao 32 |
| 4 | **Vùng chính: lưới 2 × 3** | **1–8** (909) | |
| 4a | Lưới phe ta (`formation-grid`) — tiêu đề "Đội của bạn" + "4/6" (`formation-count`) + trạng thái lưu | 1–5 (559) | hướng ngang như trận: cột trái = **hàng sau**, cột phải = **hàng trước** (quay về phía địch), 3 làn từ trên xuống; nhãn "Hàng sau" / "Hàng trước" trên mỗi cột; ô ≈ 268 × 120 |
| 4b | Lưới địch xem trước (`formation-enemy-grid`, không bấm được) — tiêu đề "Đội địch · đợt 1/{n}" | 6–8 (326) | cột trái = hàng trước địch, cột phải = hàng sau (giữ như hiện tại); ô ≈ 157 × 88, chân dung `sm` 48 + cấp |
| 4c | Dòng trạng thái thao tác (`formation-status`, `aria-live=polite`) 14 · nút "Gỡ khỏi đội" secondary (khi chọn ô có người) · công cụ: "Tự xếp" (`formation-auto`), "Gỡ hết" (`formation-clear`) secondary sm · chú giải 3 biểu tượng (che chắn, nguy hiểm, khoá) · gợi ý bàn phím 14 `--text-dim` | 1–8 | |
| 5 | **Vùng phụ: danh sách thuỷ thủ** | **9–12** (443) | `position: sticky; top: 88`; cuộn trong; chân ghim chứa nút Ra khơi |
| 5a | Danh sách dự bị (`bench-<id>`): mỗi mục ≥ 72 cao: chân dung `sm` 48 · tên 16/700 · "Cấp 3" · vai trò · "Ưa tuyến trước" · trạng thái "Đang ở Hàng trước – làn 2" hoặc "Dự bị"; đang chọn (`aria-pressed`) viền 2 px `--signal` + `check`; đã đặt: tag "Trong đội" | | |
| 5b | "Mối đe doạ" (`<details>`, mặc định mở khi có): mỗi loại (cột/hàng/xuyên/toàn đội) tên + ai gây ra + nút bật/tắt "Hiện ô bị trúng" (`formation-threat-<kind>`) | | |
| 5c | "Lệnh Thuyền Trưởng" (`<details>`, mặc định đóng, tóm tắt hiện lệnh đang chọn): `radiogroup` 2 lựa chọn (Dưỡng Sức / Cố Thủ) | | |
| 5d | Lỗi đội hình từ server (`formation-errors`, `role=alert`) | | |
| 5e | **Chân ghim**: lý do vô hiệu (nếu có) 14 + "Ra khơi" primary lg khối | | cao ≈ 96 |

**Ô lưới phe ta (72 px):** chân dung `md` **72** · tên 14/700 (1 dòng, cắt "…") · "Cấp 3" 12 · tag "Được che" (`cover`, viền dưới `--shield`) nếu được che chắn. Ô trống: viền nét đứt, `plus` 20 + "Trống". **Ô khoá — luôn hiện lý do bằng chữ trong ô:**

| Lý do khoá | Hiển thị trong ô | Nhãn ARIA thêm |
|---|---|---|
| Đèn Hiệu chiếm ô (challenge `protect`) | chân dung Đèn Hiệu 72 + "Vật cần giữ" + `lock` 16 + chữ 12 "Đèn Hiệu chiếm ô" | "bị vật cần giữ chiếm" (`a11y.cellBlocked`) |
| Đội đã đủ người (count = limit) | ô **trống** hiện `lock` 16 + chữ 12 "Đủ {limit}/{limit}"; bấm vẫn được (thông báo `formation.msg.limit`) và vẫn đổi chỗ với ô có người | "đội đã đủ {limit} người" (khoá mới `formation.cellFull`) |
| Nội dung chưa mở (`ctx.locked`) | mọi ô vô hiệu (`aria-disabled`), nền sọc; lý do ở dải thông báo 2 | "chưa mở" |

Ô bị đe doạ khi bật "Hiện ô bị trúng": sọc `--danger-soft` + `warning` 16 `--danger` + nhãn ARIA "bị đe doạ".

**Bố cục mobile 360** (khung `full`, cuộn dọc; thanh dưới vẫn hiện):
1. Đầu màn + dải thông báo + dải thông tin (tag xuống dòng).
2. **Lưới phe ta ở trên:** hướng dọc — hàng trước ở trên (quay về phía địch), hàng sau ở dưới; 3 cột × 2 hàng, khe 12 → ô ≈ 101 × 136; chân dung `md` 72 · tên 12/700 1 dòng · cấp 12. Nhãn "Hàng trước" / "Hàng sau" trên mỗi hàng.
3. Dòng trạng thái + "Gỡ khỏi đội" + công cụ (Tự xếp, Gỡ hết) trên một hàng.
4. "Đội địch · đợt 1/{n}" — `<details>` mặc định **đóng**, tóm tắt "4 tên · Lệnh địch: …"; mở ra lưới địch hướng dọc (hàng sau trên, hàng trước dưới), ô 48.
5. **Danh sách thuỷ thủ ở dưới** (mục ≥ 64, chân dung 48).
6. Mối đe doạ, Lệnh Thuyền Trưởng (`<details>`).
7. **Ghim:** thanh "Ra khơi" (`.mt-formation__bar`) `position: sticky; bottom: 64 + safe-area` (trên thanh dưới), nền `--bg-deep`, viền trên `--line-strong`, đệm 12; lý do 14 + nút primary khối lg 52. Phần cuối nội dung chừa `padding-bottom` = chiều cao thanh + 16.

**Thứ tự focus:** 1 quay lại · 2 liên kết trong dải thông báo · 3 **lưới phe ta** (một điểm dừng Tab, mũi tên di chuyển; `GridGroup` cho phép mũi tên sang lưới địch) · 4 lưới địch (một điểm dừng) · 5 "Gỡ khỏi đội" · 6 "Tự xếp" · 7 "Gỡ hết" · 8 các mục dự bị · 9 tóm tắt "Mối đe doạ" và các nút bật/tắt · 10 tóm tắt "Lệnh Thuyền Trưởng" · 11 radiogroup (một điểm dừng, mũi tên đổi) · 12 "Ra khơi". Mobile: lưới địch ở mục 4 chỉ khi `<details>` mở. Phím: `Esc` bỏ chọn; `Delete`/`Backspace` trên ô hoặc mục dự bị đã đặt = gỡ; `Enter`/`Space` = chọn/đặt.

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | đội từ hồ sơ (đã `sanitize`) |
| Đang lưu (stage/arena) | "Đang lưu…" 14 cạnh "4/6"; xong: "Đã lưu" + `check` |
| Đang chờ trận sau Ra khơi | nút `busy`; sau 12 s: `InlineError` "Chưa vào được trận — thử lại" ở cột phụ trên chân ghim |
| Trống (không có thuỷ thủ nào) | danh sách: "Chưa có thuỷ thủ nào"; nút Ra khơi vô hiệu "Cần ít nhất 1 thuỷ thủ" |
| Khoá | dải thông báo tone danger: lý do (`formation-lock-reason`) + "Tới {mã}" secondary sm (đây không phải primary: primary vẫn là Ra khơi vô hiệu) |
| Lỗi `formationInvalid` | khối `formation-errors` (`role=alert`, nhận focus nếu do Ra khơi) liệt kê từng mã lỗi bằng chữ |
| Lỗi `locked` | `InlineError` + "Quay lại" |
| Trận dở (`battleInProgress`) | hộp thoại (xem hành động chính) |
| Context không hợp lệ | `EmptyState` + "Về bến cảng" primary |
| Thành công | điều hướng `#/battle` (hoặc `#/result` nếu trận kết thúc ngay) |

**Đối chiếu atlas:** 04-doi-hinh (`386.jpg` ô triển khai + dãy dự bị; `186.jpg` bố trí đối kháng + nút bắt đầu; `411.png` điều kiện đặt cạnh đội hình; `366.jpg` đội theo thử thách) — chức năng: ô hợp lệ, ai đang đứng đâu, lý do không đặt được, nút bắt đầu.

**Khác với mã hiện tại:**
- `FormationScreen.tsx`: đổi thứ tự DOM trong `GridGroup`: **lưới ta trước, lưới địch sau** (hiện địch trước). Desktop: ta cột 1–5, địch cột 6–8; mobile: ta trên, địch trong `<details>` đóng.
- Chân dung ô lưới ta `sm` → `md` (72); ô địch giữ `sm` (thành 48).
- `allyCell`/`renderAlly`: thêm hiển thị lý do **bằng chữ** trong ô khoá (Đèn Hiệu, đội đủ người); thêm trạng thái "đủ người" cho ô trống khi `count === limit` (hiện chỉ có thông báo sau khi bấm).
- Challenge: thêm tag "Không lưu vào hồ sơ" (khoá mới `formation.info.notSaved`).
- Cột phụ: "Mối đe doạ" và "Lệnh Thuyền Trưởng" thành `<details>`; thêm chân ghim chứa `formation-start` ở desktop (hiện `.mt-formation__bar` là hàng riêng cuối bố cục).
- `FormationScreen.css`: bố cục `minmax(0,1fr) minmax(0,1fr)` (≥ 900) → 8/4 cột ≥ 1200; 768–1199 → 5/3 cột; `.sg` trong màn này ô ta tối thiểu 120 (desktop) / 136 (mobile).
- Thứ tự focus: radiogroup Lệnh Thuyền Trưởng ra sau mối đe doạ (giữ nguyên hành vi mũi tên).

**Chế độ cửa sổ game (`FormationScene.tsx`, `FormationScene.css`)** — khi khớp `STAGE_QUERY` (3.11). Dựng trên `SceneFrame` (3.13): `name="formation"` (`screen-formation`), `<h1>` "Bố trí đội", không pill tài nguyên, `back` = đích quay lại theo chế độ (nhãn "Về …"; khi đích không phải sảnh có thêm `nav-hub`), nền là phòng hải đồ vẽ bằng CSS (tường có ô cửa sổ, sàn phối cảnh) truyền vào `backdrop`. Lưới phe ta là sáu bệ đứng theo phối cảnh. Số đo là px thiết kế; cụm dưới neo `bottom`.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Dải đầu (3.13) | trái: `h1` + dòng phụ chip bối cảnh (phụ đề theo chế độ · cấp đề xuất · số đợt · Lệnh địch · (challenge) "Không lưu vào hồ sơ"); phải: `mute-toggle`, `nav-settings`, (`nav-hub`), `scene-back` | `formation-not-saved` |
| Trên giữa (top 124, rộng 640) | thông báo xếp dọc: khoá (+ liên kết "Tới …"), trận dở (+ "Vào lại trận"), thuỷ thủ mới, đã bỏ trận, lỗi server | `formation-lock-reason`, `formation-recruit-hint`, `formation-errors` |
| Cột trái (left 20, top 190, rộng 132) | nút Lệnh Thuyền Trưởng (lg, chú thích = lệnh đang chọn) → popover · đếm "x/3" hàng trước (`shield`) và hàng sau (`target`) · nút Mối đe doạ (huy hiệu số loại) → popover · nút trợ giúp `info` (sm) → popover | `formation-policy-toggle` (popover: radiogroup `policy-reserve`, `policy-fortify`), `formation-threat-toggle` (popover: `formation-threat-<kind>`), `formation-help-toggle` (popover: chú giải che chắn/nguy hiểm/khoá, luật che chắn, `formation-keyboard-hint`) |
| Trái dưới (left 20, bottom 176) | `StagePill` sức mạnh đội (chiến dịch, hoặc đấu băng ở chế độ arena) | `formation-power` |
| Giữa — sân đứng (1600 × 900, dịch xuống `(cao − 900)/2`) | lưới phe ta 2 × 3: hàng sau (slot 3–5) bên trái tại x 430 / 590 / 720, hàng trước (slot 0–2) bên phải tại x 920 / 1060 / 1180 (quay về phía địch); làn 1 → 3 ở y 620 / 500 / 340 (làn 1 gần nhất, phóng 1,08; làn 3 xa nhất, 0,9). Mỗi bệ: nhân vật đứng (chân dung `lg`), nhãn tên + vai trò + cấp phía trên; ô trống: `plus` + tên hàng; đủ người: `lock` + "Đủ {limit}/{limit}"; Đèn Hiệu: hình Đèn Hiệu + `lock` + "Vật cần giữ" / "Đèn Hiệu chiếm ô" | `formation-grid`, `formation-slot-<0–5>` |
| Phải (right 24, top 150, rộng 290) | bảng **đội địch xem trước**: đầu bảng là nút gập/mở (tiêu đề "Đội địch · đợt 1/{n}" + tóm tắt), mặc định **mở**; thân là lưới địch 2 cột × 3 làn có nhãn hàng, chân dung `sm` + cấp (+ "Thủ lĩnh") | `formation-enemy-toggle`, `formation-enemy-grid` |
| Giữa dưới (bottom 172, rộng 880, cao 42) | dải trạng thái: "Ra trận: n/limit" · dòng thao tác (`aria-live=polite`) · trạng thái lưu | `formation-count`, `formation-status`, `formation-save-status` |
| Dưới (left 16, right 330, bottom 14, cao 160) | dải dự bị cuộn ngang: thẻ 112 × 148 với `StageFigure` (rộng 64, khung đứng) + `StageRoleBadge` + cấp + `StageBadge` "Mới", tên, "Trong đội"/"Dự bị"; chọn = `aria-pressed` | `bench-<heroId>` |
| Dưới phải (right 20, bottom 16, rộng 300) | công cụ tròn: Gỡ khỏi đội (chỉ khi chọn ô có người) · Tự xếp · Gỡ hết (vô hiệu khi đội trống) → lý do vô hiệu (nếu có) → `StageCta` "Ra khơi" | `formation-remove`, `formation-auto`, `formation-clear`, `formation-start` |

Khác với màn đáp ứng:
- Lệnh Thuyền Trưởng (rộng 400), Mối đe doạ (rộng 460) và chú giải/gợi ý bàn phím (rộng 400) là `StagePopover` (2.13) neo cạnh nút ở cột trái (không phải `<details>` trong cột phụ). Mỗi lúc mở tối đa một popover; nút bật có `aria-expanded`/`aria-controls`. Đóng khi: bấm lại nút, bấm ra ngoài, focus rời cả nút lẫn hộp, hoặc `Esc` (nếu focus đang trong hộp thì trả về nút bật).
- Đội địch xem trước luôn ở bảng phải, mặc định mở (mobile đáp ứng: `<details>` mặc định đóng); gập lại thì bỏ lưới địch khỏi DOM.
- Không có cột phụ dính và chân ghim: danh sách thuỷ thủ là dải ngang dưới đáy, "Ra khơi" ở góc dưới phải. `formation-start` dùng `aria-disabled` (vẫn focus được) thay vì `disabled`.
- Thêm `formation-power` và bộ đếm hàng trước/hàng sau (chỉ có ở cảnh).
- Không có thanh trên/điều hướng chính; tắt tiếng, Cài đặt và quay lại nằm ở cụm phải của dải đầu. Hình nhân vật trên bệ là `StageFigure` (rộng 116, khung đứng); địch xem trước dùng `StageFigure` 44 (+ `StageRoleBadge` cho boss). Hộp thoại trận dở (`InProgressDialog`) giữ nguyên, render qua portal nên không bị co giãn.
- Phím (`Esc` bỏ chọn, `Delete`/`Backspace` gỡ, mũi tên trong lưới và radiogroup) và mọi thông báo dùng chung `useFormationController`.

---

### 4.8 Giao tranh — `#/battle`

**Mục tiêu:** đọc lượt, vòng, đợt, Sĩ Khí, ý định địch; chọn kỹ năng → thấy **mục tiêu hợp lệ** và xem trước tác động → xác nhận.

**Vị trí tướng (giữ nguyên, người dùng đã chốt):** desktop — ta bên trái (cột ngoài trái = hàng sau, cột trong = hàng trước), địch bên phải (cột trong = hàng trước, cột ngoài phải = hàng sau), 3 làn thẳng hàng, máng giữa 92 px ghi "Làn 1/2/3". Mobile — địch ở trên (hàng sau trên cùng, hàng trước sát vạch "Tiền tuyến"), ta ở dưới (hàng trước sát vạch, hàng sau dưới cùng).

**Hành động chính theo pha** (`command-panel[data-phase]`):

| Pha | Nút chính |
|---|---|
| Chờ chọn (`idle`, lượt ta) | không có primary; 4 nút kỹ năng là điều khiển chính (secondary dạng thẻ) |
| Đang nhắm (`targeting`) | không có primary; ô hợp lệ là điều khiển; "Đổi kỹ năng" secondary |
| Chờ xác nhận (`pending`) | "Xác nhận" (`confirm-action`, `aria-keyshortcuts="Enter"`) + "Huỷ" ghost |
| Lượt địch / đang phát | không có primary; "Bỏ qua hoạt cảnh" secondary sm (`skip-playback`) |
| Kết thúc | "Xem kết quả" (`battle-end-continue`) trong lớp phủ |

> **Phạm vi bố cục:** bố cục desktop (có cột phải), trung gian và mobile dưới đây là màn đáp ứng `BattleScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11): mọi viewport < 768 rộng, viewport dọc/gần vuông (tỉ lệ < 4:3) và viewport thấp hơn 540. Như vậy bố cục desktop có cột phải chỉ còn gặp ở viewport ≥ 1200 rộng mà tỉ lệ < 4:3 hoặc cao < 540. Viewport ngang ≥ 768 × 540 tỉ lệ ≥ 4:3 — gồm mốc 1440 × 900 — dùng cảnh `BattleScene`, xem **Chế độ cửa sổ game** cuối mục này. Vị trí tướng, hành động theo pha, phím tắt và trạng thái áp cho cả hai.

**Bố cục desktop 1440 × 900** (khung `focus`, **không cuộn trang**; tổng ≤ 780):

| Thứ tự | Cụm | Cột | Chiều cao |
|---|---|---|---|
| 1 | **Thông tin lượt** (`Hud`): chip "Vòng 3" (`battle-round`), chip "Đợt 1/2" (`battle-wave`), tên trận (`battle-name`), mục tiêu (`battle-objective`), Lệnh Thuyền Trưởng hai bên (trạng thái "Chưa dùng/Đã dùng" bằng chữ) | 1–12 | 40 |
| 2 | Dải thứ tự lượt (`UpcomingStrip`): chân dung `xs` 28, người hiện tại có ◆ `--energy` + viền | 1–12 | 40 |
| 3 | Ý định địch (`IntentPanel`): mỗi dòng biểu tượng hình dạng + "Thuyền Trưởng Hàm Sắt → Quật Xích, cả hàng trước" 14; bấm để nhấn mạnh ô bị trúng | 1–9 | 48 (cuộn ngang nếu > 2 dòng) |
| 4 | **Chiến trường** (`Board`): ta (trái) · máng 92 · địch (phải); ô cao 108; nhãn cột 16 | 1–9 (1026) | 16 + 3×108 + 2×8 ≈ 356 |
| 5 | **Vùng điều khiển** (`CommandPanel`, dính đáy vùng trận `position: sticky; bottom: 0`): hàng 1 — người đang hành động (28 + tên) · trạng thái/gợi ý 14 · **Sĩ Khí** (`energy-ally`: chấm 16 × 16 `--energy`, kèm số "3/5" 16/700 và nhãn "Sĩ Khí"); hàng 2 — 4 nút kỹ năng cạnh nhau (mỗi nút ≥ 150 × 64: phím số 1–4, tên 16/700, loại, chi phí Sĩ Khí, hình dạng, hồi chiêu; khoá: `lock` + lý do 12 `--text-dim`); hàng 3 — xem trước tác động (`PreviewPanel`) + Xác nhận/Huỷ; hàng 4 — công cụ: Tự động, Tốc độ, Nhật ký, Bỏ cuộc (danger), Về cảng (ghost) | 1–9 | ≈ 196 |
| 6 | **Cột phải** (`bt__rail`): thẻ hướng dẫn (người dẫn theo phe, chân dung 72) · nhật ký (thu gọn được) · xem đơn vị (`UnitInspector`, chân dung 120) | **10–12** (326) | dính, cao = vùng trận, mỗi hộp cuộn trong |

Ước lượng: 40 + 8 + 40 + 8 + 48 + 8 + 356 + 8 + 196 = 712 ≤ 780.

**Ô trận desktop:** chân dung `md` 72 trái + cột phải: tên 14/700 (2 dòng), "Cấp 4", thanh máu 8 px (`--hp`/`--hp-low` + số "120/180" 12), khiên (`--shield` + số), hàng trạng thái (chip cao 20, chữ 12). **Mục tiêu hợp lệ** khi đang nhắm: viền 2 px nét đứt `--signal` + `target` + nhãn ARIA "có thể chọn"; ô ngoài phạm vi mờ 60 %. **Vùng ảnh hưởng** khi hover/focus một mục tiêu: sọc ngọc trên mọi ô sẽ trúng; số thay đổi dự kiến hiện trên ô (`deltas`: "−42" `--danger`, "+30" `--ok`, chữ 12/700). **Mục tiêu đã chọn (pending):** viền 2 px liền `--signal` + nền `--signal-soft` + `check` — xem trước được ghim trong vùng điều khiển cho tới khi Xác nhận/Huỷ. Ô **bị đe doạ** (ý định địch): sọc `--danger-soft` + `warning` (cả khi không nhắm).

**Bố cục mobile 360** (khung `focus`, 360 × 740):

| Thứ tự | Cụm | Chiều cao |
|---|---|---|
| 1 | Thanh trên rút gọn | 56 |
| 2 | HUD 2 hàng gọn (vòng · đợt · mục tiêu; Lệnh hai bên) | 52 |
| 3 | Dải thứ tự lượt (28) | 36 |
| 4 | Ý định địch: một dòng tóm tắt "2 đòn sắp tới" + nút "Xem" (mở danh sách) | 44 |
| 5 | Chiến trường: địch trên (2 hàng) · vạch "Tiền tuyến" 16 · ta dưới (2 hàng); ô ≈ 101 × **88** (chân dung `sm` 48, tên 12/700 1 dòng, thanh máu 6 px + số 12) | 4×88 + 3×4 + 16 ≈ 380 |
| 6 | **Điều khiển ghim đáy** (`position: fixed; bottom: 0`, rộng 100 %): dòng trạng thái 1 dòng 12 · Sĩ Khí (chấm 14 + "3/5") · 4 nút kỹ năng 2 × 2 (mỗi ô 156 × 56: phím, tên 14/700 2 dòng, chi phí) hoặc khi chọn: "Đã chọn: {kỹ năng}" + "Đổi" · Xác nhận (2/3 rộng) + Huỷ (1/3) · công cụ 5 nút biểu tượng 44 (nhãn ẩn < 420) | ≈ 200 + safe-area |

Nhật ký trên mobile: **đóng mặc định**; nút "Nhật ký" (`log-toggle`) mở ngăn kéo từ dưới (trên bảng điều khiển, `max-height: 42vh`); xem đơn vị: chạm ô khi không nhắm → `Dialog` (`inspector-dialog`). Khi bắt đầu nhắm, cuộn lưới bên mục tiêu vào tầm nhìn (đã có). Lưới cuối cùng không bị bảng ghim che (giữ `--bt-panel-h` đo bằng ResizeObserver).

**Trung gian 768–1199:** chiến trường hướng ngang như desktop (đổi từ 900 → 768), **không** có cột phải; nhật ký và xem đơn vị mở bằng `Dialog`; điều khiển dính đáy.

**Thứ tự focus:** 1 thương hiệu · 2 tắt tiếng · 3 các dòng ý định địch · 4 lưới ta (một điểm dừng, mũi tên; `GridGroup` sang lưới địch) · 5 lưới địch · 6 nút kỹ năng 1–4 · 7 "Đổi kỹ năng" · 8 Xác nhận · 9 Huỷ · 10 Bỏ qua hoạt cảnh · 11 Tự động · 12 Tốc độ · 13 Nhật ký · 14 Bỏ cuộc · 15 Về cảng · 16 (desktop) thẻ hướng dẫn: Tiếp/Bỏ qua · 17 nút thu gọn nhật ký. Phím tắt (giữ): `1`–`4` chọn kỹ năng (focus nhảy tới ô hợp lệ đầu tiên); `Enter` xác nhận khi pending; `Esc` huỷ/đổi kỹ năng (focus về nút kỹ năng). Ghi phím trên nút (ô vuông 20 × 20 góc trái, chữ 12) và `aria-keyshortcuts`.

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Đang tải trận (`!hasBattle`) | khối giữa màn: `Spinner` 28 + "Đang đồng bộ trận…"; sau 8 s: "Đồng bộ chậm" + "Thử lại" primary + "Về bến cảng" ghost |
| Không có trận | về `#/` (giữ) |
| Lượt ta, chờ chọn | trạng thái "Chọn một kỹ năng (phím 1–4)"; nút dùng được có `data-usable` |
| Kỹ năng khoá | nút vô hiệu + `lock` + lý do trên nút ("Thiếu 2 Sĩ Khí", "Hồi chiêu 1 vòng") |
| Đang nhắm | gợi ý "Chọn mục tiêu sáng viền" ; ô hợp lệ nét đứt ngọc |
| Chờ xác nhận | xem trước ghim; Xác nhận primary |
| Đang gửi / đang phát | điều khiển mờ (`data-dim`), trạng thái "Đang thực hiện…"; "Bỏ qua hoạt cảnh" |
| Lệnh bị từ chối (`actionRejected`) | dòng `role=alert` `battle-rejection` trong vùng điều khiển: biểu tượng `warning` + lý do; lựa chọn trả về idle |
| Mất kết nối | dải 3.8 + trạng thái "Mất kết nối — chờ nối lại"; mọi nút kỹ năng vô hiệu; tự động bị tắt tạm |
| Tự động | trạng thái "Đang tự đánh"; nút Tự động bật (`aria-pressed`, `check`) |
| Bỏ cuộc | `ConfirmDialog` tone danger: "Bỏ trận?" — xác nhận danger, huỷ secondary |
| Kết thúc | lớp phủ trong vùng chiến trường (nền `--scrim`): "Thắng" `--ok` / "Thua" `--danger` / "Hoà"/"Đã bỏ cuộc" `--amber`, cỡ 28/36 (desktop) 22/28 (mobile), kèm biểu tượng (`check`/`close`/`minus`); nút "Xem kết quả" primary lg; tự chuyển sau 1,5 s (0,8 s khi tốc độ nhanh) |

**Đối chiếu atlas:** 05-tran-va-ket-qua (`382.jpg` hai đội + thứ tự chân dung; `160/161/162.jpg` phạm vi đơn/hàng/cột; `393.png` người đang hành động + tổng sát thương; `072.jpg` tạm dừng/bỏ trận); 15-vien-di-truyen (`7447546.png` cụm kỹ năng theo năng lượng) — chức năng: thông tin lượt, phạm vi đòn trước khi xác nhận, chi phí năng lượng trên nút.

**Khác với mã hiện tại:**
- Chữ nhỏ hơn 12 px phải nâng lên 12: `Board.css` (`.bt-empty` 11, `.bt-divider` 10), `UnitCard.css` (11, 10, 9 px ở dòng 14, 16, 18, 34, 48, 92), `Command.css` (`.bt-skill__reason` 11). Mobile: tăng `--bt-cell-h` từ 80 → 88 để chứa chữ 12.
- `useMediaQuery('(min-width: 900px)')` → hai mốc: `768` (chiến trường ngang) và `1200` (có cột phải). `BattleScreen.tsx` cần biến `wide = ≥ 1200` cho cột phải, `desktop = ≥ 768` cho hướng lưới.
- `.bt__main` desktop: `minmax(0,1fr) 320px` → cột 1–9 / 10–12 (326 px) ≥ 1200.
- Trạng thái ô mục tiêu hợp lệ: nét **đứt** (hiện viền liền 2 px giống ô đã chọn); ô đã chọn thêm biểu tượng `check` (xem 3.5 `SlotGrid`).
- Sĩ Khí: thêm số "3/5" luôn hiện cạnh chấm (`EnergyPips`) và nhãn chữ "Sĩ Khí".
- Lớp phủ kết thúc: nền `--scrim`, thêm biểu tượng theo kết quả; bỏ `transform: scale` khi giảm chuyển động (đã `animation:none`).
- Ô trận mobile: chân dung `sm` (thành 48 qua token); desktop `md` 72 (giữ).
- Không đổi `selection.ts`, `coach.ts`, logic phím.

**Chế độ cửa sổ game (`BattleScene.tsx`, `BattleScene.css`, `SceneCommand.tsx`)** — khi khớp `STAGE_QUERY` (3.11). `useBattleController('stage')` cố định `desktop = true` (chiến trường ngang) và `wide = false` (không cột phải) bất kể viewport. Nền là boong tàu ngoài khơi vẽ bằng CSS. Lớp: nền (0) · bàn trận + VFX (2) · thanh lệnh đáy (3) · HUD, công cụ, ý định địch (4) · lượt kế tiếp (6). Số đo là px thiết kế.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trên trái (left 14, top 12) | thanh phe ta: khung `StageFigure` 88 (người đang hành động, hoặc đơn vị sống đầu tiên), nhãn "Ta", thanh tổng máu phe (số "hp/max", thấp khi ≤ 30 %), Lệnh Thuyền Trưởng | `policy-ally` |
| Trên phải (right 14, top 12) | thanh phe địch, đối xứng: chân dung boss (hoặc đơn vị sống đầu tiên), "Địch", tổng máu, Lệnh, Sĩ Khí địch | `policy-enemy`, `energy-enemy` |
| Trên giữa (top 10, rộng 620) | "Vòng n/max" lớn; hàng chip: đợt · mục tiêu · tên trận | `battle-round`, `battle-wave`, `battle-objective`, `battle-name` |
| Giữa trên (top 122, rộng 330) | thẻ huấn luyện (người dẫn) khi có bước hướng dẫn | Tiếp / Bỏ qua |
| Trái (left 16, top 118, khe nhóm 20, khe trong nhóm 6) | cột công cụ tròn sm 56 có chú thích 16 px, trên → dưới: Bỏ cuộc (biểu tượng `surrender`, viền san hô) · nhóm 1: Tự động · Tốc độ · Bỏ qua hoạt cảnh (chỉ khi đang phát) · Nhật ký · nhóm 2: Tắt tiếng (`SceneHudMute`, chú thích "Âm thanh") · Về bến cảng; cả cột `inert` sau khi trận kết thúc | `forfeit`, `auto-toggle`, `speed-toggle`, `skip-playback`, `log-toggle`, `mute-toggle`, `back-to-hub` |
| Phải (right 16, top 106, rộng 240) | ý định địch dạng gọn: "{n} đòn sắp tới" + nút "Xem" mở hộp thoại danh sách | `boss-intent`, `intent-view`, `intent-dialog` |
| Giữa — bàn trận (dịch xuống `(cao − 900)/2`) | ta trái: hàng sau x 210–290, hàng trước x 485–545; địch phải: hàng trước x 1055–1115, hàng sau x 1310–1390; làn 1 → 3 ở y 330 / 495 / 660 (làn dưới gần hơn, phóng 1,04). Lớp phủ kết thúc nằm trong bàn | ô theo `data-cell="<side>-<slot>"`; `battle-end` + `StageCta` `battle-end-continue` |
| Đáy, toàn rộng (cao 250) | **thanh lệnh** `SceneCommand`: huy hiệu người ra đòn 132 (left 14) · Sĩ Khí phe ta (rộng 380) + dòng trạng thái/lỗi (left 165, bottom 106) · lời nhắc: xem trước tác động / "chọn mục tiêu" / nội tại (left 165, bottom 144, rộng 560) · **hàng 4 kỹ năng** 168 × 86, phím 1–4 (left 165, bottom 12) · Xác nhận (`StageCta`) + Huỷ, chỉ khi pha ≠ `idle` (left 872, rộng 186) | `command-panel` (`data-phase`), `energy-ally`, `battle-status`, `battle-rejection`, `skill-<id>` (`skill-lock-reason`), `confirm-action`, `cancel-action` |
| Dưới phải (right 14, bottom 12, rộng 516) | dải lượt kế tiếp, chân dung tròn 64, người hiện tại viền đồng; chỉ hiện các mục vừa một hàng | `UpcomingStrip` |

Khác với màn đáp ứng:
- **Không có cột phải.** Nhật ký luôn mở trong hộp thoại (`log-dialog`, nút `log-toggle`); xem đơn vị luôn là hộp thoại (`inspector-dialog`) — mở bằng cách chạm/Enter vào ô khi đang ở pha `idle`, không theo hover. Thẻ huấn luyện nổi ở giữa trên thay vì trong cột phải.
- **Hàng kỹ năng luôn hiện ở mọi pha** (kể cả khi đang nhắm/chờ xác nhận); đổi kỹ năng bằng cách chọn nút kỹ năng khác hoặc `Esc`/Huỷ — không có dòng "Đã chọn: … · Đổi" như mobile. Kỹ năng khoá dùng `aria-disabled` + `lock` + lý do trên nút.
- Ý định địch luôn ở dạng gọn + hộp thoại (màn đáp ứng từ 768 trở lên liệt kê từng dòng phía trên chiến trường; chỉ < 768 mới dùng dạng gọn).
- Không có thanh trên `focus`: không có thương hiệu và phụ đề; tắt tiếng (`mute-toggle`) nằm trong cột công cụ trái, lối ra là `back-to-hub`.
- Máu từng đơn vị vẫn ở ô; HUD thêm thanh **tổng máu mỗi phe** (chỉ có ở cảnh).
- VFX (`VfxLayer`) đo vị trí ô qua `getBoundingClientRect` rồi chia cho hệ số co giãn (`visualScale`, `relBox` — 3.13 quy tắc 6), nên hiệu ứng khớp ô ở mọi scale.
- Phím tắt `1`–`4`, `Enter`, `Esc`, quản lý focus, hộp bỏ cuộc và chuyển sang kết quả dùng chung `useBattleController`.

---

### 4.9 Kết quả — `#/result`

**Mục tiêu:** biết ngay thắng/thua và nhận được gì; một hành động chính theo kết quả; luôn có lối về cảng.

**Hành động chính** (giữ `primaryAction`, chỉ hiện các nút liệt kê):

| Kết quả | Nút chính (đúng một) | Nút phụ (secondary) | Liên kết ghost |
|---|---|---|---|
| Vừa xong chiến dịch (`campaignJustCompleted`) | "Xem hồi kết" (`result-ending`) | "Về bến cảng" (`result-home`) | — |
| Thắng, có màn kế, không giữa hướng dẫn | "Sang màn tiếp" (`result-next`) | "Về bến cảng" | "Đánh lại" (`result-replay`) · "Về danh sách" (`result-back-list`, challenge/arena) |
| Thắng, giữa hướng dẫn (`reward`/`recruit`/`levelUp`) hoặc không có màn kế | "Về bến cảng" (`result-home`) | — | "Đánh lại" · "Về danh sách" |
| Thua / hoà / bỏ cuộc | "Thử lại" (`result-replay`) | "Về bến cảng" | "Về danh sách" (challenge/arena) |

Tối đa **3** nút hiển thị dạng nút (1 primary + tối đa 1 secondary + liên kết ghost); hiện có thể tới 5 nút lg cùng cỡ.

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `ResultScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900** (khung `focus`; cột căn giữa **3–10**, 909 px; cuộn trang khi nội dung dài):

| Thứ tự | Cụm | Kích thước |
|---|---|---|
| 1 | **Đầu kết quả** (`result-outcome`): biểu tượng 48 (`check`/`close`/`minus`) + "Thắng"/"Thua"/"Hoà" 40/48 800 màu `--ok`/`--danger`/`--amber` + tên trận 18 + lý do 16 + dòng tóm tắt "6 vòng · Ta 100 % · Địch 0 %" 14 `.num`; tag "Đã bỏ cuộc" nếu có | cao ≥ 120 |
| 2 | **Phần thưởng** (`result-rewards`) ngay dưới, cùng khối thẻ với đầu kết quả (nền `--bg-1`, ngăn bằng `--line`): mỗi dòng: loại ("Lần đầu"/"Lặp lại"/"Thắng lần đầu Đấu trường") + biểu tượng + số 28/36 700 (Đồng Vàng `--amber`, Hải Lệnh `--signal`); không có thưởng: lý do (`noRewardReasonKey`) 16 | |
| 3 | **Hàng hành động**: nút chính lg (rộng tối thiểu 240) · nút phụ lg · liên kết ghost; căn trái, khe 12 | cao 52 |
| 4 | Thuỷ thủ mới mở (`result-unlocked`, tone amber): chân dung `lg` 120 + tên + chức danh + vai trò + lời giới thiệu | |
| 5 | Mốc mới (`result-milestones`): mỗi mốc biểu tượng + câu + liên kết | |
| 6 | Điểm Đấu trường (`result-rating`, chỉ arena): "+12" với `chevronUp` `--ok` / `chevronDown` `--danger` / `minus`; hạng | |
| 7 | Giải thích (`result-explanation`) và Gợi ý (`result-hints`) cạnh nhau (mỗi bên 4 cột trong 8) | |
| 8 | Thống kê (`result-stats`): bảng, cuộn ngang khi hẹp | |

Ở 900 px: 56 + 24 + 120 + 140 + 24 + 52 = 416 → đầu kết quả, thưởng và hàng hành động luôn nằm trong màn đầu.

**Bố cục mobile 360:** một cột: đầu kết quả (biểu tượng 40, chữ 28/36) → phần thưởng → (nhân vật mới, mốc, điểm, giải thích, gợi ý, thống kê) → **ghim đáy** thanh hành động (`position: sticky; bottom: 0`, nền `--bg-deep`, đệm 12 + safe-area): nút chính khối lg 52 trên, hàng dưới: "Về bến cảng" secondary (1/2) + liên kết ghost (1/2) nếu có. Nội dung chừa đáy = chiều cao thanh + 16. Thanh trên (`focus`) vẫn có "Về bến cảng" ghost sm.

**Thứ tự focus:** 1 thương hiệu · 2 "Về bến cảng" ở thanh trên · 3 tắt tiếng · 4 tiêu đề kết quả (nhận focus khi vào màn, `tabIndex=-1`) · 5 nút chính · 6 nút phụ · 7 liên kết ghost · 8 liên kết trong mốc mới · 9 bảng thống kê (cuộn được bằng bàn phím, `tabIndex=0` khi tràn).

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | như trên |
| Đang tải | không có (báo cáo có sẵn); tải lại trang không còn báo cáo → về `#/` (giữ) |
| Trống (không thưởng) | khối thưởng hiện lý do bằng chữ, không ẩn khối |
| Khoá | "Sang màn tiếp" không hiện nếu chưa có màn kế (không hiện nút vô hiệu) |
| Lỗi | không có lệnh ở màn này |
| Thành công | âm kết quả phát đúng một lần (giữ) |

**Đối chiếu atlas:** 05-tran-va-ket-qua (`190.jpg` lớp phủ kết quả + thưởng; `367.jpg` danh sách vật phẩm nhận được; `428.png` đối chiếu hai bên ở Arena); 06-tuyen-mo (`397.png` giới thiệu nhân vật vừa mở) — chức năng: kết quả và thưởng trước, đường đi tiếp sau.

**Khác với mã hiện tại:**
- `ResultScreen.tsx`: chuyển `result-rewards` lên ngay sau `result-outcome` (hiện nằm sau giải thích và gợi ý) và chuyển `.mt-result__actions` lên ngay sau thưởng (hiện ở cuối trang).
- Hành động: chỉ dựng các nút theo bảng trên; nút không phải chính/phụ dùng `variant="ghost"` size md (hiện mọi nút `size="lg"`, tối đa 5 nút).
- Chữ "Thắng/Thua" 40/48 desktop (hiện theo `.mt-result__headline`).
- `ResultScreen.css`: `max-width: 720px` → cột 3–10 (909); mobile thanh hành động dính đáy.
- Focus vào tiêu đề kết quả khi vào màn (hiện focus `main`).

**Chế độ cửa sổ game (`result/ResultScene.tsx`, `ResultScene.css`)** — `SceneFrame` `name="result"`, `<h1>` "Kết quả trận", nền `deck`, `tone` theo kết quả (thắng `day`, hoà `dusk`, thua `night`), `back={null}`, `home={false}` (có tài nguyên, tắt tiếng, Cài đặt). Thắng: tia sáng xoay sau băng rôn (tắt khi giảm chuyển động).

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trên giữa (top 108, rộng 760) | băng rôn kết quả `h2` "Thắng"/"Thua"/"Hoà" (nhận focus khi vào), tên trận, lý do, tóm tắt vòng/% máu; Đấu trường: thay đổi điểm + hạng (lệch phải) | `result-outcome` (`data-outcome`), `result-rating`, `result-rank` |
| Trái (left 40, top 278, bottom 130, rộng 450) | ghi chú giấy cuộn: "Vì sao ra kết quả này", "Gợi ý chiến thuật"; bảng số liệu hai phe | `result-explanation`, `result-hints`, `result-stats` |
| Giữa (left 520, top 278, bottom 130, rộng 560) | khay **Thưởng**; nhân vật mới (hình đứng 132 × 198, "Xem hồ sơ") | `result-rewards`, `result-unlocked` |
| Phải (right 40, top 278, bottom 130, rộng 450) | "Mốc mới", mỗi mốc có liên kết "Tới …"; không có mốc: lời nhắc hồi kết / câu yên lặng | `result-milestones`, `result-milestone-<kind>-<id>` |
| Đáy giữa (bottom 24) | hàng nút | `result-actions`: nút chính một trong `result-ending` ("Xem hồi kết"), `result-next` ("Sang màn tiếp"), `result-replay` ("Thử lại"), `result-home`; phụ: `result-home`, `result-replay` ("Đánh lại"), `result-back-list` ("Về danh sách", Đấu trường/thử thách) |

- Không cần bấm trước. Vùng ghi chú trái chỉ nhận Tab khi tràn (`useScrollable`).
- Mốc mới so với bản chụp trước trận (`_shared/preBattle.ts`); âm kết quả chỉ phát một lần mỗi trận (3.13).
- Khác màn đáp ứng: ba cột cố định, không cuộn trang; hàng nút luôn ở đáy.

---

### 4.10 Chiêu mộ và thử thách — `#/contracts`

**Mục tiêu:** ký giấy chiêu mộ bằng Hải Lệnh để có thuỷ thủ mới; chọn thử thách (sống sót / giữ Đèn Hiệu) và vào bố trí.

**Hành động chính** theo mục đang chọn trong danh sách:

| Mục đang chọn | Trạng thái | Nút chính |
|---|---|---|
| Giấy chiêu mộ | sẵn sàng, đủ Hải Lệnh | "Ký giấy · {cost} Hải Lệnh" (`contract-sign-<id>`) → `ConfirmDialog` |
| Giấy chiêu mộ | thiếu Hải Lệnh | "Ký giấy" vô hiệu + "Thiếu {n} Hải Lệnh" (`contract-short-<id>`) + secondary "Kiếm Hải Lệnh" (`contract-earn-<id>`) |
| Giấy chiêu mộ | chưa đủ điều kiện (`requiresStageId`) | "Ký giấy" vô hiệu + lý do khoá + secondary "Tới {mã}" |
| Giấy chiêu mộ | đã ký | "Xem {tên thuỷ thủ}" (→ `#/roster/<heroId>`) ; tag "Đã ký" `check` |
| Thử thách | mở | "Bố trí & vào thử thách" (`challenge-start-<id>`) → `#/formation/challenge/<id>` |
| Thử thách | khoá | nút vô hiệu + lý do + secondary "Tới {mã}" |

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `ContractsScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900:**

| Thứ tự | Cụm | Cột | Kích thước / hành vi |
|---|---|---|---|
| 1 | Đầu màn "Chiêu mộ & thử thách", `actions`: chip Hải Lệnh | 1–12 | 56 |
| 2 | Tab (`role=tablist`): "Giấy chiêu mộ ({đã ký}/{tổng})" · "Thử thách ({đã qua}/{tổng})"; mỗi tab cao 44, đang mở vạch dưới 3 px `--signal` + `aria-selected` | 1–12 | 44 |
| 3 | **Danh sách** của tab (`contracts-progress` / `challenges-progress` ở đầu danh sách): mỗi mục ≥ 72: chân dung `sm` 48 (thuỷ thủ của giấy / Đèn Hiệu hoặc boss đợt 1 của thử thách) · tên 16/700 · tag trạng thái ("Sẵn sàng", "Thiếu Hải Lệnh", "Khoá", "Đã ký"/"Đã qua ×3") · dòng phụ (giá / luật) 14; đang chọn: viền trái 3 px + viền 2 px `--signal` + `check` | **1–5** (559) | dính, cuộn trong |
| 4 | **Bảng chi tiết** | **6–12** (793) | |
| 4a | Giấy chiêu mộ (`contract-<id>`): chân dung `lg` 120 + tên thuỷ thủ + vai trò + tuyến; mô tả; **cụm hành động**: giá (biểu tượng `tokens` + số 28/700), "Đang có {x} Hải Lệnh", nút chính lg, lý do/kiếm thêm, kết quả ký (`role=status`) | | |
| 4b | Thử thách (`challenge-<id>`): luật (`ruleKey`) · tag (sống sót {n} vòng / tối đa {n} người / cấp đề xuất / {n} đợt) · Đèn Hiệu (chân dung 48 + vị trí) · đợt 1 (`MiniGrid` địch ô 48) + "Xem {n} đợt sau" `<details>` · thưởng lần đầu (+ "Đã nhận") và lặp lại · số lần qua, ít vòng nhất · **cụm hành động** ở cuối: nút chính lg + lý do khoá | | |

Lựa chọn ban đầu (không đổi route, giữ trong state, lưu `sessionStorage` theo tab): tab Giấy chiêu mộ nếu có giấy sẵn sàng, ngược lại tab Thử thách; mục đầu tiên có thể hành động (giấy sẵn sàng → thử thách mở chưa qua → mục đầu).

**Bố cục mobile 360:** tab → danh sách đầy chiều rộng → chạm mục **mở rộng tại chỗ** (accordion, `aria-expanded`) để hiện chi tiết và cụm hành động ngay dưới mục (không bottom sheet vì hộp thoại xác nhận ký sẽ chồng sheet). Chỉ một mục mở một lúc; mục được chọn ban đầu mở sẵn.

**Thứ tự focus:** (chip Hải Lệnh không nhận focus) 1 tab Giấy chiêu mộ · 2 tab Thử thách (mũi tên trái/phải đổi tab) · 3 các mục danh sách (một điểm dừng Tab, mũi tên lên/xuống, Enter chọn) · 4 nút trong chi tiết (thứ tự: liên kết phụ trong nội dung → nút chính → secondary).

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | như trên |
| Đang ký | nút chính `busy`; các nút ký khác vô hiệu; `ConfirmDialog` `busy` |
| Thành công ký | âm `unlockHero`; dòng `role=status` tone ok "Đã chiêu mộ {tên}" trong cụm hành động; mục đổi tag "Đã ký"; nút chính thành "Xem {tên}" |
| Lỗi ký không thử lại được (`notEnoughTokens`, `alreadySigned`, `locked`) | `InlineError` trong cụm hành động |
| Trống | `EmptyState` trong danh sách tab ("Chưa có giấy chiêu mộ nào" / "Chưa có thử thách nào") |
| Khoá | tag `lock` trên mục + lý do trong chi tiết + "Tới {mã}" |

**Đối chiếu atlas:** 06-tuyen-mo (`418.png` ứng viên + thao tác tuyển; `015.jpg` tiến độ mốc và nút nhận theo hàng); 09-nhiem-vu-va-pve (`227.jpg` chọn thử thách; `195/196.jpg` thưởng và độ khó bị khoá; `364.jpg` thẻ mục tiêu + tiến độ) — chức năng: điều kiện, tiến độ, đã nhận, thưởng.

**Khác với mã hiện tại:**
- `ContractsScreen.tsx`: hai `Panel` lưới thẻ (mỗi thẻ có nút primary riêng → nhiều primary cùng lúc) → **tab + danh sách + chi tiết** với một primary theo mục đang chọn. Giữ `ContractCard`/`ChallengeCard` làm nội dung bảng chi tiết, tách phần đầu thẻ thành mục danh sách.
- Giữ mọi `data-testid`; `contract-sign-<id>` và `challenge-start-<id>` chỉ có trong DOM khi mục đó được chọn → test e2e cần chọn mục trước (hoặc dựa vào lựa chọn ban đầu ở trên).
- `ContractsScreen.css`: bố cục 5/7 cột ≥ 1200, 3/5 ở trung gian, accordion < 768.

**Chế độ cửa sổ game (`contracts/ContractsScene.tsx`, `ContractsScene.css`)** — `SceneFrame` `name="contracts"`, `<h1>` "Chiêu mộ & thử thách", nền `cabin`, dòng phụ chip "{n} giấy đang chờ ký" / "{m} thử thách đang mở"; quay lại về sảnh.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trên trái (left 24, top 124) | hai tab `StageTabs` kiểu bìa hồ sơ (`←/→`, Home/End), nội dung trong `StageTabPanel` | `contracts-tab-contracts`, `contracts-tab-challenges` |
| Trên (left 560, top 124, rộng 364) | tiến độ tab | `contracts-progress` / `challenges-progress` |
| Trái (left 24, top 178, bottom 24, rộng 900) | **bảng ghim** gỗ (4 đinh, mô tả tab, mặt giấy): lưới 2 cột các tờ giấy (`↑/↓` chuyển), trang trí bản đồ/cuộn dây/móc | `contract-<id>` (`data-state`), `challenge-<id>` (`data-state`, `data-kind`) |
| Phải (right 24, top 130, bottom 24, rộng 620) | chi tiết `.st-frame--paper` (giấy, theo quy tắc cột chi tiết 2.13): thân cuộn + dải chân chứa hành động | `contract-detail-<id>` / `challenge-detail-<id>`; giấy: **`contract-sign-<id>`** (nút chính "Chiêu mộ"), `contract-short-<id>`, `contract-earn-<id>`, `contract-view-<id>`, `contract-team-<id>`; thử thách: **`challenge-start-<id>`** ("Bố trí & vào thử thách"), `challenge-claimed-<id>` |

- **Không cần bấm trước:** mục được chọn sẵn (giấy sẵn sàng đầu tiên; thử thách mở chưa qua đầu tiên) và nhớ theo tab trong sessionStorage (3.13); tab ban đầu là "Giấy chiêu mộ" nếu có giấy ký được.
- Ký: `contract-sign-<id>` → hộp xác nhận "Ký giấy chiêu mộ?" (`dialog`, `dialog-cancel` có focus sẵn, `dialog-confirm`; `Esc`/chạm nền đóng). Thiếu Hải Lệnh hoặc giấy khoá: nút `aria-disabled`, lý do hiện ngay.
- Khác màn đáp ứng: danh sách là bảng ghim lưới 2 cột (không còn cột danh sách dính); chi tiết luôn hiện.

---

### 4.11 Đấu trường — `#/arena`

**Mục tiêu:** xem điểm, bảng hạng; chọn một băng đối thủ (bot), xem đội hình và thưởng của họ rồi vào bố trí.

**Hành động chính:**

| Trạng thái | Nút chính |
|---|---|
| Chưa mở | "Tới màn {mã}" (`arena-locked-next`) |
| Mở, đội Đấu trường trống | "Bố trí đội Đấu trường" (`arena-edit-team`, primary) — nút thách đấu vô hiệu + lý do "Cần đội Đấu trường" |
| Mở, đã có đội, đang chọn một băng | "Thách đấu {tên băng}" (`arena-fight-<id>`) → `#/formation/arena/<botId>` |

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `ArenaScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900:**

| Thứ tự | Cụm | Cột | Kích thước |
|---|---|---|---|
| 1 | Đầu màn "Đấu trường", phụ đề luật điểm (`arena-rating-rules`) | 1–12 | 56 |
| 2 | **Danh sách băng đối thủ** (4 băng): mỗi mục (`arena-bot-<id>`) ≥ 88: chân dung `sm` 48 (thuỷ thủ đứng đầu đội băng) · tên 16/700 · "Điểm {rating}" 14 · thành tích với băng "T 2 · B 1" · tag "Đã thắng" `check` / "Chưa thắng" · thưởng thắng lần đầu (biểu tượng + số) | **1–4** (443) | dính, cuộn trong |
| 3 | **Chi tiết băng đang chọn**: tên 22/28, lối đánh (`styleKey`) 16, Lệnh của băng, `MiniGrid` địch 2×3 ô 56, thưởng thắng lần đầu (+ "Đã nhận") và thắng lặp lại, gợi ý; **cụm hành động** cuối: so sánh "Sức mạnh đội bạn {x} · Điểm băng {y}" + nút chính lg | **5–9** (559) | |
| 4 | **Hồ sơ của bạn** (`arena-record`): điểm 28/700, T/B/H; **đội Đấu trường** (`arena-my-team`, MiniGrid ta ô 48, "Sửa đội" secondary — `arena-edit-team`); **bảng hạng** (`arena-ladder`: hạng, tên, điểm, T/B; dòng của bạn `aria-current` + viền trái `--signal` + chữ "Bạn") | **10–12** (326) | |

Lựa chọn băng ban đầu: băng chưa thắng có điểm gần điểm của bạn nhất; không có thì băng đầu.

**Bố cục mobile 360:** hồ sơ của bạn (điểm + T/B/H, một hàng) → đội Đấu trường + "Sửa đội" → danh sách băng → chạm băng mở **bottom sheet** chi tiết (đầu 56, thân cuộn, chân ghim chứa nút "Thách đấu" khối lg) → bảng hạng (cuộn ngang nếu cần).

**Thứ tự focus:** 1 các mục băng (một điểm dừng, mũi tên lên/xuống) · 2 nút chính "Thách đấu" · 3 "Sửa đội" · 4 bảng hạng (không tương tác). Mobile: mục băng → (sheet) tiêu đề, đóng, "Thách đấu".

**Trạng thái:**

| Trạng thái | Hiển thị |
|---|---|
| Mặc định | như trên |
| Khoá | toàn vùng nội dung: khối giữa (`arena-locked`): `lock` 48, "Đấu trường chưa mở", lý do, tiến độ "{x}/{y} màn" (`arena-locked-progress`), nút chính "Tới màn {mã}" |
| Trống (đội trống) | `arena-team-empty`: "Chưa có ai trong đội Đấu trường" + primary "Bố trí đội Đấu trường" |
| Đã thắng băng | tag "Đã thắng" + thưởng lần đầu "Đã nhận"; thách đấu lại vẫn được (thưởng lặp lại) |
| Lỗi | không có lệnh trực tiếp ở màn này (lỗi ra khơi xử lý ở 4.7) |
| Thành công | sau trận, điểm và hạng cập nhật (hiển thị ở kết quả 4.9) |

**Đối chiếu atlas:** 10-arena (`180.jpg` hàng đối thủ + bố trí; `181.jpg` mốc thưởng và trạng thái nhận; `427.png` bảng xếp hạng; `185.jpg` thẻ đội đối thủ + sức mạnh) — chức năng: đối thủ, đội đang dùng, kết quả ngay trong luồng.

**Khác với mã hiện tại:**
- `ArenaScreen.tsx`: lưới thẻ băng (`BotCard`, mỗi thẻ một nút primary) → danh sách + chi tiết một băng; nút primary duy nhất. `arena-edit-team` chỉ primary khi đội trống (giữ logic hiện có), ngược lại secondary.
- Bố cục 3 vùng 4/5/3 cột ≥ 1200; mobile bottom sheet cho chi tiết băng.
- `arena-fight-<id>` chỉ có trong DOM cho băng đang chọn.
- `ArenaScreen.css`: bỏ lưới `auto-fill minmax(140px)`.

**Chế độ cửa sổ game (`arena/ArenaScene.tsx`, `ArenaScene.css`)** — `SceneFrame` `name="arena"`, `<h1>` "Đấu trường", nền `deck` hoàng hôn; dòng phụ (khi mở) chip luật điểm "Thắng {n}"/"Thua {n}"/"Hoà {n}" (`arena-rating-rules`); quay lại về sảnh.

Chưa mở: lớp tối phủ + cửa sổ `.st-window` (rộng 640) `arena-locked`: bảng tên "Đấu trường chưa mở", chip tiến độ `arena-locked-progress`, nút chính `arena-locked-next` ("Tới màn {mã}" / "Về chiến dịch").

| Vùng (neo) — đã mở | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trái (left 24, top 130, bottom 24, rộng 400) | "Các băng đối thủ": thẻ băng (chân dung 82, hạng, trạng thái thắng), cuộn tới băng đang chọn | `arena-bot-<id>` (`data-beaten`, `aria-current`), `arena-bot-rank-<id>` |
| Giữa (left 448, top 130, bottom 24, rộng 704) | **sân đấu**: hai đội đứng đối mặt trên thảm (ta trái, địch phải; hàng trước ở giữa), huy hiệu "VS"; thông tin đội, thưởng, gợi ý; chân: so sánh sức mạnh + nút chính | `arena-bot-detail-<id>`, **`arena-fight-<id>`** ("Thách đấu {tên}") |
| Phải (right 24, top 130, bottom 24, rộng 400) | xếp dọc: hồ sơ (điểm, T/B/H, hạng) · đội Đấu trường (lưới mini 3 × 2, sức mạnh, sửa đội) · bảng xếp hạng (cuộn tới dòng của bạn) | `arena-record`, `arena-my-team` (`arena-team-empty`, `arena-edit-team`), `arena-ladder` (`ladder-row-<id>`) |

- **Không cần bấm trước:** băng được chọn sẵn (băng chưa thắng có điểm gần nhất, `initialBotId`); bấm thẻ để đổi. Lựa chọn không được nhớ khi màn dựng lại.
- Chưa có đội Đấu trường: `arena-fight-<id>` `aria-disabled` + lý do "Cần đội Đấu trường".
- Khác màn đáp ứng: chi tiết băng là sân đấu có hai đội đứng đối mặt; ba cột luôn hiện, không cuộn trang.

---

### 4.12 Cài đặt — `#/settings`

**Mục tiêu:** chỉnh âm thanh, chuyển động, ngôn ngữ, trận đấu; bỏ qua hướng dẫn; đăng xuất; đặt lại hồ sơ.

**Hành động chính:** không có (mọi thay đổi tự lưu qua `game.prefs.set`). Nút nguy hiểm duy nhất: "Đặt lại hồ sơ" (danger, `setting-reset`) → `ConfirmDialog` 2 bước (đã có).

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `SettingsScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop 1440 × 900:** cột **3–10** (909), panel xếp dọc khe 24, cuộn trang: Âm thanh (tắt tiếng `setting-mute` công tắc 44; âm lượng `setting-volume` thanh trượt cao 44, hiển thị "%") → Chuyển động (`setting-motion`: select Theo hệ thống / Bật giảm / Tắt giảm) → Ngôn ngữ (`setting-language`) → Trận đấu (tốc độ `setting-speed`, tự động `setting-auto`, nhật ký thu gọn `setting-log`) → Hướng dẫn (`setting-skip-tutorial` secondary hoặc "Đã xong" tag) → Tài khoản (tên, "Đăng xuất" secondary `setting-logout`) → Vùng nguy hiểm (panel tone danger, viền trái 3 px). Mỗi hàng cài đặt: nhãn 16 trái + điều khiển phải, mô tả 14 `--text-dim` dưới nhãn; cao hàng ≥ 56.

**Bố cục mobile 360:** cùng thứ tự, một cột; điều khiển xuống dưới nhãn khi nhãn > 1 dòng.

**Kích thước & màu:** công tắc (`role="switch"`) 52 × 32 trong vùng chạm 44; bật: nền `--signal`, núm `--text-on-accent`, chữ "Bật" cạnh; tắt: nền `--bg-deep`, viền `--line-strong`, chữ "Tắt". Không chỉ dùng màu.

**Thứ tự focus:** theo thứ tự panel ở trên; trong hộp thoại xác nhận: nút huỷ nhận focus đầu (thao tác nguy hiểm).

**Trạng thái:** Mặc định · Đang gửi (bỏ qua hướng dẫn / đặt lại: nút `busy`) · Lỗi (`InlineError` dưới nút liên quan) · Thành công (đặt lại: về `#/intro` theo hồ sơ mới; bỏ qua: tag "Đã xong") · Khoá (bỏ qua hướng dẫn khi `tutorial === 'done'`: thay bằng tag) · Trống (không áp dụng).

**Đối chiếu atlas:** 01-tai-khoan (`137.jpg` điều khiển cấu hình cạnh thông tin người chơi; `208.jpg` trung tâm tài khoản) — chỉ nhóm cài đặt và tách thao tác tài khoản.

**Khác với mã hiện tại:**
- `SettingsScreen.css`: `max-width: 720px` → cột 3–10; hàng cài đặt cao ≥ 56; công tắc thêm chữ Bật/Tắt.
- Không còn mục Cài đặt trên thanh điều hướng; vào từ nút bánh lái trên thanh trên (`nav-settings`).

**Chế độ cửa sổ game (`settings/SettingsScene.tsx`, `SettingsScene.css`)** — `SceneFrame` `name="settings"`, `<h1>` "Cài đặt", nền `harbor` hoàng hôn, không pill tài nguyên; quay lại về sảnh; `nav-settings` mang `aria-current="page"`.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Giữa (left 310, top 138, rộng 980, cao = cao sân khấu − 200) | cửa sổ `.st-window` với bảng tên "Buồng lái tàu", hai cột (khe 26) — trái: Âm thanh, Chuyển động, Ngôn ngữ; phải: Trận đấu, Hướng dẫn, Tài khoản, Vùng nguy hiểm | `setting-mute` (`StageSwitch`), `setting-volume` (0–100, bước 5), `setting-motion`, `setting-language` (vô hiệu khi chỉ có một ngôn ngữ), `setting-speed`, `setting-auto`, `setting-log`, `setting-skip-tutorial` (khi chưa xong hướng dẫn), `setting-logout`, `setting-reset` (nguy hiểm) |

- Không có nút chính, không cần bấm trước. Đặt lại hồ sơ hai bước: `reset-confirm-1` → `reset-confirm-2`.
- Khác màn đáp ứng: hai cột trong một cửa sổ, không cuộn trang; công tắc đồng thau thay ô chọn.

---

### 4.13 Hồi kết — `#/ending`

**Mục tiêu:** đọc phần kết "Đèn Đã Sáng" và thống kê hành trình sau khi qua boss cuối.

**Hành động chính:** "Về bến cảng" (`ending-continue`). Khi chưa hoàn thành: Notice + "Về bến cảng" primary.

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `EndingScreen`, áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop:** khung `focus`, cột **3–10**: tiêu đề 28/36 → đoạn truyện 18/28 (khe đoạn 16, tối đa 72 ký tự/dòng → `max-width: 72ch`) → panel thống kê (`ending-stats`): lưới 4 ô `Stat` (trận, thắng, tổng vòng, màn) + thuỷ thủ ra trận nhiều nhất (chân dung `lg` 120) → nút chính lg căn trái. Cuộn trang.

**Bố cục mobile:** cùng thứ tự, thống kê lưới 2 × 2, nút chính khối.

**Thứ tự focus:** 1 thương hiệu · 2 "Về bến cảng" (thanh trên) · 3 tắt tiếng · 4 nút chính cuối trang.

**Trạng thái:** Chưa hoàn thành (Notice tone amber) · Đang gửi `endingSeen` (không hiện gì) · Lỗi gửi không thử lại được (`InlineError` trên nút) · Thành công (Bến cảng chuyển sang "Đọc lại hồi kết").

**Đối chiếu atlas:** không có ảnh màn kết toàn chiến dịch (atlas README ghi khoảng trống); tham khảo 05 (`367.jpg`) chỉ cho cách liệt kê số liệu.

**Khác với mã hiện tại:** `EndingScreen.css` `max-width: 720px` → cột 3–10 + `max-width: 72ch` cho đoạn truyện; chữ truyện 18/28.

**Chế độ cửa sổ game (`ending/EndingScene.tsx`, `EndingScene.css`)** — `SceneFrame` `name="ending"`, nền `sea` hoàng hôn, `back={null}`, không pill tài nguyên (có `nav-hub`). Đường chân trời (SVG): tàu bên trái nhấp nhô, hải đăng sáng bên phải (tắt chuyển động khi giảm chuyển động).

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Giữa (top 150, bottom 140, rộng 760, căn giữa) | cuộn giấy `.st-paper--scroll`: `h2` tiêu đề truyện, các đoạn (chữ 20, chữ đầu lớn), thống kê lưới 4 cột, nhân vật được dùng nhiều nhất | `ending-stats`; vùng cuộn nhận Tab khi tràn |
| Đáy (bottom 24) | "Chơi lại chiến dịch", "Đấu băng" (chip khoá khi chưa mở), "Thử thách", nút chính "Về bến cảng" | **`ending-continue`** |

- Chưa hoàn thành: dòng thông báo + nút chính về bến cảng (không testid). Lỗi gửi: dòng lỗi phía trên hàng nút.

---

### 4.14 Bố trí đội — tóm tắt theo ba điểm vào

Để tránh mâu thuẫn, các điểm vào màn bố trí dùng đúng route sau:

| Từ | Nút | Route |
|---|---|---|
| Hải đồ (chi tiết màn) | Ra khơi (`stage-deploy`) | `#/formation/stage/<stageId>` |
| Bến cảng (Đội hình chiến dịch) | Bố trí đội | `#/formation/stage/<nextStageId>` |
| Thuỷ thủ đoàn (hướng dẫn recruit) | Đưa {tên} vào đội | `#/formation/stage/<nextStageId>` |
| Chiêu mộ (thử thách) | Bố trí & vào thử thách | `#/formation/challenge/<id>` |
| Đấu trường | Thách đấu / Bố trí đội Đấu trường | `#/formation/arena/<botId>` (đội trống: băng đang chọn) |
| Kết quả | Thử lại / Đánh lại | `#/formation/<mode>/<contentId>` của báo cáo |

---

### 4.15 Không tìm thấy — `notFound` (và `#/login` khi đã đăng nhập)

**Mục tiêu:** báo đường dẫn không tồn tại và đưa về chỗ an toàn.

**Hành động chính:** "Về bến cảng" (`LinkButton` primary, `icon="hub"`). `#/login` khi đã đăng nhập: chuyển thẳng `#/` (giữ `App.tsx`), không hiện màn này.

> **Phạm vi bố cục:** các mục bố cục dưới đây là màn đáp ứng `NotFound` (`App.tsx`), áp khi viewport **không** khớp `STAGE_QUERY` (3.11). Khi khớp, màn là cảnh — xem **Chế độ cửa sổ game** cuối mục này.

**Bố cục desktop:** khung `full`, panel (`screen-notfound`) ở cột **4–9** (676), cách đầu 48: biểu tượng `campaign` 48 `--text-dim` → tiêu đề 22/28 "Vùng biển chưa có trên hải đồ" (giá trị `app.notFound` mới) → mô tả 16 (đường dẫn đã gõ, dạng `code` 14) → nút chính. **Mobile:** panel đầy chiều rộng.

**Thứ tự focus:** khung (3.10) → nút chính.

**Trạng thái:** chỉ mặc định.

**Đối chiếu atlas:** không có.

**Khác với mã hiện tại:** `App.tsx` › `renderScreen`: thêm biểu tượng và hiện `route.path`; căn cột 4–9 (`App.css` `.app__nf-actions`).

**Chế độ cửa sổ game (`src/app/NotFoundScene.tsx`, `NotFoundScene.css`)** — `SceneFrame` `name="notfound"` (gốc `screen-notfound`), `<h1>` "Vùng biển chưa có trên hải đồ", nền `chart`, `back={null}`, không pill tài nguyên (có `nav-hub`).

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Giữa (top = cao/2 − 220, rộng 720) | ghi chú giấy ghim: con dấu la bàn nghiêng, `h2` "Hải trình đã rơi khỏi hải đồ", lời giải thích, chip "Đường dẫn" + `<code>` đường dẫn (khi có) | — |
| Trong ghi chú | nút chính "Về bến cảng" | **`notfound-home`** |

---

### 4.16 Thao trường Hải quân — `#/drill`

Màn thử hoạt ảnh (hồ sơ nào đã đăng nhập cũng vào được; lối vào ở sảnh chỉ hiện với phe Hải quân). Màn đáp ứng: `drill/DrillScreen.tsx`.

**Chế độ cửa sổ game (`drill/DrillScene.tsx`, `DrillScene.css`, `DrillActor.tsx`)** — `SceneFrame` `name="drill"`, `<h1>` "Thao trường Hải quân", nền là một node trời riêng (đổi sang nền tương phản khi bật), `back` = "Về tổng quan" (về sảnh).

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Toàn thân (từ top 110) | sân tập (CSS + SVG): trời, mặt trời, mây, biển, đảo, cánh buồm, tháp canh, tường, cầu cảng, cọc neo, sàn; thế giới rộng 170 %, bấm để di chuyển | `drill-world` |
| Trên sàn | nhân vật (sprite raster) + bóng + tên | `drill-akainu`, `drill-idle`, `drill-run`, `drill-fx` |
| Trên trái (left 24, top 124, rộng 330) | công tắc "Lớp dung nham" (mặc định bật), "Nền tương phản" (mặc định tắt); trạng thái | `drill-toggle-fx`, `drill-toggle-contrast` (`StageSwitch`), `drill-status` (`aria-live`) |
| Đáy trái / đáy phải | ghi chú phụ đề / gợi ý | — |
| Đáy giữa (bottom 14) | "Chạy sang trái", "Chạy sang phải", "Đánh thường", "Kỹ năng dung nham" | `drill-attack`, `drill-skill` (`aria-disabled` khi đang ra đòn); hai nút chạy không có testid |

- `←/→` ở bất kỳ đâu di chuyển nhân vật. Không có nút chính, không có hộp thoại.

---

### 4.17 Trạm Tiếp Tế — `#/supply`

Luật (tích luỹ theo giờ, trần kho, rương hằng ngày, mở khoá, đồng hồ máy chủ, API, lỗi) ở **`docs/DAC-TA-TRAM-TIEP-TE.md`**; mục này chỉ tóm tắt giao diện. Controller `supply/useSupplyController.ts` (logic thuần `supply/logic.ts`) dùng chung cho cảnh `SupplyScene.tsx` và màn đáp ứng `SupplyScreen.tsx` (một cột, rộng tối đa 720, cùng testid). Lối vào: toà nhà "Trạm Tiếp Tế" ở sảnh (4.3).

**Chế độ cửa sổ game (`supply/SupplyScene.tsx`, `SupplyScene.css`, `SupplyArt.tsx`)** — `SceneFrame` `name="supply"`, `<h1>` "Trạm Tiếp Tế", dòng phụ "Kho hàng của bến — Đồng Vàng tự về mỗi giờ", nền `sea` ban ngày; quay lại về sảnh.

| Vùng (neo) | Cụm | `data-testid` / ghi chú |
|---|---|---|
| Trái (left 40, top 130, rộng 820, bottom 40) | **kho hàng** (SVG): nhà kho, tối đa 5 tầng thùng theo mức đầy, thùng phuy, cần cẩu, cờ trên mái kéo lên khi kho đầy; khoá: cửa gỗ xích ổ khoá; số "+N" bay lên khi nhận | `supply-depot` (`role=img`, `data-fill-level`, `data-full`, `data-locked`), `supply-collect-float` |
| Phải trên (left 900, top 130, rộng 660, cao 470) | khung "Kho Đồng Vàng": số đang có / sức chứa, thanh đo, chip đầy / "Đầy sau hh:mm" / quà mở cửa, tốc độ mỗi giờ + gợi ý, trạng thái; **nút chính** neo đáy khung | `supply-stored`, `supply-meter` (`role="meter"`), `supply-full-chip`, `supply-full-at`, `supply-first-fill`, `supply-rate`, `supply-collect-status` (`role=status`), **`supply-collect`** ("Nhận {n} Đồng Vàng") |
| Phải dưới (left 900, top 630, rộng 660, bottom 40) | "Rương tiếp tế hằng ngày": nội dung rương, nút mở khi còn rương; đã nhận: chip + giờ rương mới; ghi chú giờ làm mới | `supply-daily` (`data-state`), `supply-daily-contents`, `supply-daily-claim` ("Mở rương"), `supply-daily-claimed`, `supply-daily-next`, `supply-daily-status` |
| Chưa mở — cửa sổ (left 1230, rộng 640, giữa dọc) | "Trạm Tiếp Tế chưa mở", lý do, mô tả trước, nút tới màn mở khoá; kho vẫn vẽ ở trạng thái khoá | `supply-locked`, `supply-locked-reason`, `supply-locked-go` |

- `supply-collect` `aria-disabled` khi chưa mở, kho dưới 1 hoặc đang gửi ("Chưa có gì để nhận" / "Đang chuyển hàng…"); `supply-daily-claim` chỉ hiện khi còn rương hôm nay. Đếm ngược chạy theo đồng hồ máy chủ (`useServerNow`), mỗi giây.
- Phản hồi là dòng `role=status` trong khung (không hộp thoại, không toast riêng); âm `reward` khi nhận.

---

### 4.18 Bang Hội — `#/guild`, `#/guild/<tab>`

Luật (lập/gia nhập/rời bang, vai trò, góp quỹ, nhiệm vụ, boss chung, cửa hàng, nhật ký, giới hạn tần suất, API, lỗi, kiểm thử) ở **`docs/DAC-TA-BANG-HOI.md`**; mục này chỉ tóm tắt giao diện. `<tab>` ∈ `hall` (mặc định) · `members` · `quests` · `boss` · `shop` · `log`; khi chưa vào bang, `#/guild/<tab>` chuyển về `#/guild`. Controller khung `guild/useGuildController.ts` chọn chế độ `locked` → `loading`/`error` → `directory` (chưa vào bang) / `hall` (đã vào bang); mỗi tab có controller riêng (`useHallTabController`, `useMembersController`, `useQuestsController`, `useBossController`, `useShopController`, `useLogController`; thư mục: `useGuildDirectoryController`), dùng chung cho cảnh `GuildScene.tsx` và màn đáp ứng `GuildScreen.tsx` (bảng tab `panels.ts`). Lối vào: toà nhà "Bang Hội" ở sảnh (4.3).

**Chế độ cửa sổ game (`guild/GuildScene.tsx`, `GuildScene.css` và thư mục con)** — **một** cảnh cho cả thư mục và sảnh bang: `SceneFrame` `name="guild"`, `<h1>` "Bang Hội", dòng phụ chip "Điểm Cống Hiến: {n}" (`guild-wallet-chip`), nền `cabin` ban ngày khi đã vào bang, `sea` hoàng hôn khi chưa; quay lại về sảnh.

| Chế độ | Bố cục | `data-testid` chính |
|---|---|---|
| Chưa mở | lớp tối + cửa sổ 640: "Bang Hội chưa mở", tiến độ, nút tới màn mở khoá | `guild-locked`, `guild-locked-progress`, `guild-locked-next` |
| Đang tải / lỗi | dòng chờ; lỗi + "Thử lại" | `guild-loading`, `guild-error`, `guild-retry` |
| **Thư mục** (chưa vào bang) | trái: ô tìm (left 24, top 130, rộng 760) + danh sách hàng 96 (top 214 → bottom 24); phải (left 808 → right 24): quà chờ nhận (nếu có) + chi tiết bang chọn với "Gia nhập {tên}" và lý do khoá; nút "Lập bang mới" | `guild-directory`, `guild-search-input`, `guild-search-submit`, `guild-only-open` (`StageSwitch`), `guild-dir-list`, `guild-dir-row-<id>`, `guild-dir-detail`, `guild-join`, `guild-join-reason`, `guild-create-open`, `guild-claimables` |
| Cửa sổ lập bang | `Dialog` `guild-create-dialog` "Lập bang mới": tên (3–16 ký tự, kiểm cục bộ sau 400 ms hoặc khi rời ô, xem trước tên chuẩn hoá), 12 huy hiệu (`radiogroup`), khẩu hiệu (≤ 60), phí + số đang có, "Lập bang" | `guild-create-name`, `guild-create-name-error`, `guild-create-name-preview`, `guild-create-emblem-<id>`, `guild-create-motto`, `guild-create-cost`, `guild-create-submit`, `dialog-cancel` |
| **Sảnh bang** (đã vào bang) | `StageTabs` "Khu vực của bang" (Sảnh bang · Thành viên · Nhiệm vụ · Boss bang · Cửa hàng · Nhật ký; tab cần chú ý có huy hiệu "!"); nội dung tab từ top 190 | `guild-hall`, `guild-tabs`, `guild-tab-<id>`, `guild-panel-<id>` |

Tab của sảnh bang (từ top 190, lề 24):

| Tab | Cụm | Nút chính / testid |
|---|---|---|
| Sảnh bang | băng rôn bang (tên, cấp, mở/đóng, số thành viên, kinh nghiệm, khẩu hiệu; "Thiết lập bang" cho Thuyền trưởng/Phó bang) · bảng tin ghim (CSS: bảng gỗ, đinh, tờ giấy) · góp quỹ 3 mức · quà chờ nhận · "Hôm nay" (điểm, lượt boss, nhiệm vụ, giờ làm mới, lối tới Nhiệm vụ/Boss) | **`guild-donate-submit`** "Quyên góp" (khi đã góp mà còn lượt boss: nút tới boss là nút chính); `guild-banner`, `guild-notice-board`, `guild-donate-small` / `-medium` / `-large`, `guild-today`, `guild-settings-open`, `guild-notice-edit`; hộp thoại `guild-notice-dialog`, `guild-settings-dialog` |
| Thành viên | danh sách (rộng 1000) + chi tiết thành viên với hành động theo quyền; mở/đóng bang, rời, giải tán | không có nút chính; `guild-members`, `guild-member-<userId>`, `guild-member-detail`, `guild-member-promote` / `-demote` / `-kick` / `-transfer`, `guild-leave`, `guild-disband`, xác nhận `guild-confirm` |
| Nhiệm vụ | đầu (tổng đã nhận, giờ làm mới) + lưới thẻ nhiệm vụ (tiến độ, lối đi làm) | **`guild-quest-claim-<id>`** "Nhận" từng thẻ; `guild-quests`, `guild-quest-<id>`, `guild-quest-progress-<id>`, `guild-quest-go-<id>` |
| Boss bang | hang boss (SVG, rộng 760): tên, bậc, thanh máu chung, đội ra trận; cột phải: lượt còn, kết quả trận vừa rồi, xếp hạng cống hiến | **`guild-boss-raid`** "Ra khơi đánh boss" (lý do khi hết lượt / thiếu đội: `guild-boss-raid-reason`); `guild-boss`, `guild-boss-hp`, `guild-boss-ranking`, `guild-raid-result` |
| Cửa hàng | lưới vật phẩm (rộng 1000) + chi tiết | **`guild-shop-buy`** "Đổi" → xác nhận `guild-confirm`; `guild-shop`, `guild-offer-<id>`, `guild-shop-detail`, `guild-shop-reason` |
| Nhật ký | hải đồ nhật ký nhóm theo ngày, "Xem cũ hơn" | không có nút chính; `guild-log`, `guild-log-day-<key>`, `guild-log-entry-<id>`, `guild-log-more` |

- Tên, khẩu hiệu, bảng tin luôn hiện dạng chữ thường (không HTML). Lỗi lệnh hiện ở `guild-action-error`; kết quả thành công dùng toast (vd. "Đã lập bang {tên}!").
- Danh sách testid đầy đủ theo từng tab: `docs/DAC-TA-BANG-HOI.md` mục 6.

---

## 5. Bảng nhóm atlas ↔ route

| # | Nhóm atlas | Route tương ứng | Dùng cho chức năng | Phần CHƯA CÓ ROUTE và lý do |
|---|---|---|---|---|
| 01 | Tài khoản, hồ sơ, thiết lập | `#/login`, `#/settings` | chọn chế độ đăng nhập/đăng ký, lỗi tại trường, tách cài đặt và thao tác tài khoản | huy hiệu hồ sơ, liên kết email, đổi mã, đổi mật khẩu — server không có endpoint |
| 02 | Thành phố và giao tiếp | `#/` (Bến cảng) | mục tiêu kế tiếp + lối vào các khu + trạng thái mở khoá | di chuyển ngoài phố, chat, bong bóng chat, thư — **CHƯA CÓ ROUTE**: game không có hệ xã hội/nhắn tin |
| 03 | Cốt truyện, bản đồ, chuẩn bị màn | `#/intro`, `#/campaign`, `#/campaign/<id>` | hội thoại có chân dung người nói; tuyến màn, vùng khoá; chi tiết boss + thưởng + nút vào cùng chỗ | quét nhanh (sweep) và xác nhận chi phí quét — không có lệnh quét |
| 04 | Đội hình, hướng dẫn, Core | `#/formation/<mode>/<id>` | ô hợp lệ, dãy dự bị, đội theo chế độ, điều kiện cạnh đội hình (Lệnh Thuyền Trưởng thay Core) | hệ Core/chip — không có dữ liệu |
| 05 | Trận đấu và kết quả | `#/battle`, `#/result` | thứ tự lượt, phạm vi đơn/hàng/cột, người đang hành động, bỏ trận, kết quả + thưởng | cắt cảnh kỹ năng toàn màn, cài hiệu ứng kỹ năng trong menu tạm dừng — ngoài phạm vi (chỉ đổi giao diện) |
| 06 | Tuyển mộ, Album, mở khoá | `#/contracts` (tab Giấy chiêu mộ), `#/result` (thuỷ thủ mới) | ứng viên + điều kiện + chi phí; giới thiệu nhân vật vừa mở | quay ngẫu nhiên, xem trước nhóm tuyển, Album, ghép mảnh, tuyển có thời hạn — game chỉ có chiêu mộ cố định bằng Hải Lệnh |
| 07 | Nhân vật, chỉ số, tiến hoá | `#/roster`, `#/roster/<heroId>` | danh sách + hồ sơ, chỉ số theo cấp, chi phí nâng cấp, so sánh | tiến hoá, giới hạn sao, liên kết sưu tập, cây tài năng, bảng xếp hạng nhân vật — không có hệ thống |
| 08 | Túi đồ, trang bị, cửa hàng | **CHƯA CÓ ROUTE** | — | game không có vật phẩm, trang bị hay cửa hàng; chỉ có hai tài nguyên (Đồng Vàng, Hải Lệnh) hiển thị ở thanh trên/Bến cảng. "Kho" trong yêu cầu bố cục không có màn riêng |
| 09 | Nhiệm vụ và thử thách PvE | `#/contracts` (tab Thử thách), `#/formation/challenge/<id>` | điều kiện bắt đầu, giới hạn người, độ khó bị khoá, thưởng lần đầu/lặp lại | nhiệm vụ hằng ngày, nơi lấy vật liệu, tổ đội PvE, boss thế giới — không có hệ thống |
| 10 | Đấu trường, giải đấu, bảng hạng | `#/arena`, `#/formation/arena/<id>`, `#/result` (điểm) | hàng đối thủ, đội đối thủ, bảng hạng, thưởng thắng lần đầu | giải đấu nhánh, trận thăng hạng, thưởng theo bậc hạng, làm mới đối thủ — chỉ có 4 băng bot cố định |
| 11 | Home, đào tạo, phòng lab | **CHƯA CÓ ROUTE** | (chỉ mượn ý "thanh mốc tích luỹ" cho thanh tiến độ hải trình ở Bến cảng) | nhà, ghé thăm, tủ mô hình, thành tựu, huấn luyện, phòng nghiên cứu — không có hệ thống |
| 12 | Bang hội và co-op | `#/guild` (4.18; luật ở `docs/DAC-TA-BANG-HOI.md`) | lập/gia nhập bang, thành viên và vai trò, góp quỹ, nhiệm vụ bang, boss bang chung, cửa hàng Điểm Cống Hiến, nhật ký | chat trong bang |
| 13 | Sự kiện, đăng nhập, minigame | **CHƯA CÓ ROUTE** | — | không có sự kiện có thời hạn, lịch đăng nhập, minigame, cửa hàng sự kiện |
| 14 | Tiến trình phụ của bản tham chiếu | **CHƯA CÓ ROUTE** | — | không có hub tiến trình phụ (quest/memory/investigate) |
| 15 | Viện Di truyền | **CHƯA CÓ ROUTE** | (chỉ mượn ý "cụm kỹ năng theo năng lượng" cho vùng điều khiển trận) | không có chế độ chọn độ khó/hiệu ứng ngẫu nhiên, kho/cửa hàng nghiên cứu |

---

## 6. Danh sách kiểm tra nghiệm thu

Chạy ở hai khung: **1440 × 900** (dự án Playwright `desktop`) và **360 × 740** (`mobile-360`); kiểm tay thêm 768 × 1024 và 1280 × 800. Lưu ý: 1440 × 900 và 1280 × 800 khớp `STAGE_QUERY`, nên ở đó **mọi** màn là cảnh của cửa sổ game (3.11–3.13, khối "Chế độ cửa sổ game" của từng mục chương 4); các mục kiểm theo cột/bố cục desktop của chương 4 áp ở viewport không khớp (vd. 768 × 1024 cho trung gian, 360 × 740 cho mobile). Số đo ở khung 1440 × 900 phải đổi về px thiết kế (chia cho `stageScale(page)` = rộng đo được ÷ `offsetWidth` của `stage`, 0,9 ở khung này).

### 6.1 Token và tương phản
- [ ] `tokens.css` có đúng các giá trị ở 2.1; không còn mã màu cứng liệt kê cuối 2.1 (`grep -rn "#6bccff\|#2a1a1f\|#2b2210\|rgba(7, 20, 28" src/` trả về rỗng).
- [ ] Không có chữ < 12 px (`grep -rn "font-size: \(9\|10\|11\)px" src/` rỗng).
- [ ] Không có `.mt-faint`/`--text-faint` trên `--bg-2`/`--bg-3`; chữ trong Notice/lỗi/dải mất kết nối là `--text`.
- [ ] Nút chính: nền `--amber`, chữ `--text-on-accent` (8.54:1). Trạng thái chọn luôn có viền 2 px + `check` hoặc chữ (kiểm bằng chế độ xem xám của DevTools: phân biệt được nút chính và mục đang chọn).
- [ ] Mọi điều khiển ≥ 44 × 44 (test `expectTargetsBigEnough` mở rộng cho `nav-*`, `nav-settings`, `faction-card-*`, `stage-node-*`, `bench-*`, `skill-*`, `formation-start`, `result-*`).

### 6.2 Nhánh tân thủ (hai hồ sơ mới)
- [ ] Hồ sơ A: Lão Đăng nói ở mọi trang `common` → "Chọn phe" → chọn Hải quân: thẻ có `check` + "Đang xem", người nói **vẫn** là Lão Đăng → "Chọn lại" → không còn xem trước, focus về thẻ → chọn lại Hải quân → "Xác nhận Hải quân" → sau khi hồ sơ về: chân dung + tên đổi sang Hạm trưởng Thạch Vi cùng lúc với lời thoại; mốc tiến trình "Người dẫn phe" → "Ra khơi trận đầu" → `#/formation/stage/z1s1`.
- [ ] Hồ sơ B: tương tự với Hải tặc → Thuyền trưởng Gió Nồm.
- [ ] Trước khi chọn thẻ, "Xác nhận" hiện ở cuối cụm, vô hiệu, có lý do đọc được bởi trình đọc màn hình.
- [ ] Lỗi lưu (giả lập 500): ở lại bước chọn, hộp lỗi trong bong thoại, nút "Thử lại" nhận focus; người nói vẫn Lão Đăng.
- [ ] Tải lại sau khi lưu phe: mở đúng bước mentor với người dẫn của phe đã lưu. Tải lại ở bước faction: lựa chọn xem trước không được giữ, người nói Lão Đăng.
- [ ] Desktop 1440: chân dung 160 **bên cạnh** hội thoại, hai thẻ phe cạnh nhau, không cuộn. Mobile 360: chân dung 120 **phía trên** hội thoại, hai thẻ xếp dọc, nút xác nhận khối ở cuối cụm.
- [ ] Hồ sơ cũ thiếu phe: Bến cảng hiện Lão Đăng nhắc chọn phe ở cụm Nhiệm vụ kế tiếp, các lối vào vẫn dùng được.

### 6.3 Hành trình chọn màn → bố trí → giao tranh → nhận thưởng → tải lại
- [ ] Bến cảng: đúng **một** nút primary ở mọi trạng thái (đếm `.btn--primary` trong `screen-hub` = 1).
- [ ] Bến cảng → "Ra khơi: z1s2" → Hải đồ mở chi tiết z1s2: điều kiện đội, thưởng lần đầu và "Ra khơi" nằm trong **cùng** chân ghim (desktop) / chân sheet (mobile).
- [ ] Mobile: chi tiết là bottom sheet; `Esc`/nút đóng/chạm nền phủ/Back đều đóng và focus trả về nút màn.
- [ ] Màn khoá: "Ra khơi" vô hiệu, lý do hiện ngay dưới, "Tới {mã}" dẫn đúng màn.
- [ ] Bố trí: lưới 2 × 3 ở vùng chính (desktop cột 1–8, ô có chân dung 72), danh sách thuỷ thủ ở cột 9–12; mobile lưới ở trên, danh sách ở dưới, "Ra khơi" ghim trên thanh dưới.
- [ ] Ô khoá hiện **chữ lý do** trong ô: thử thách giữ Đèn Hiệu ("Đèn Hiệu chiếm ô"), Đấu trường khi đủ 3/3 ("Đủ 3/3").
- [ ] Giao tranh: thông tin lượt ở trên, chiến trường giữa, Sĩ Khí (có số) + kỹ năng ở dưới. Chọn kỹ năng → ô hợp lệ viền nét đứt + `target` **trước** khi xác nhận; hover/focus ô → vùng ảnh hưởng + số dự kiến; chọn ô → pending với `check`; Xác nhận.
- [ ] Vị trí tướng không đổi so với bản hiện tại (desktop ta trái/địch phải; mobile địch trên/ta dưới; hàng trước quay vào nhau).
- [ ] Desktop 1440 × 900: màn trận không có thanh cuộn trang. Mobile: bảng điều khiển `position: fixed`, sát đáy, rộng bằng viewport, không che ô lưới cuối (test hiện có vẫn xanh); nhật ký đóng mặc định, mở được.
- [ ] Kết quả: thắng/thua + phần thưởng nằm trong màn đầu; đúng một primary ("Sang màn tiếp" khi thắng có màn kế, "Thử lại" khi thua) + "Về bến cảng".
- [ ] Tải lại ở từng màn (hub, campaign/<id>, formation, battle, result): không mất trạng thái server; result không còn báo cáo → về `#/`.

### 6.4 Bố cục hai khung
- [ ] 360: không cuộn ngang ở mọi route (test `layout-360` hiện có), lề 16, khe cụm 16; thanh dưới 5 mục.
- [ ] Viewport không khớp `STAGE_QUERY` ≥ 1200 (vd. 1280 × 1024): các cụm đúng cột theo bảng desktop của từng màn (443/909, 559/793, 443/559/326, bố trí 909/443, trận 1026/326); tab ngang trong thanh trên; Cài đặt là nút trên thanh trên.
- [ ] Toast không che thanh dưới (mobile) và không che bảng lệnh (màn trận); ở cửa sổ game toast nằm giữa mép dưới hộp sân khấu, phía trên HUD đáy (3.7).

**Chế độ cửa sổ game (3.11–3.13)** — kiểm ở 1440 × 900 (dự án `desktop`) và tay ở 1024 × 768, 1920 × 1080, một viewport siêu rộng (vd. 2560 × 1080):
- [ ] Mọi route hiện `stage-root` + `stage` với `data-scene` = tên route (đăng nhập: `login`, màn chờ: `splash`) và **không** có `.topbar`, `stage-page` hay tab `nav-*` của `Shell`; gốc màn có `screen-<name>` (hồ sơ thuỷ thủ: `screen-hero`, không tìm thấy: `screen-notfound`, màn chờ: `splash`).
- [ ] Hộp `stage` đúng tỉ lệ 1600 × `data-stage-h` (900–1000), căn giữa; 1440 × 900 phủ kín (scale 0,9); 1024 × 768 có dải trên/dưới; 2560 × 1080 có dải hai bên; window không cuộn, không cuộn ngang (`expectNoHorizontalScroll`).
- [ ] **Bản đồ vùng** của từng cảnh (chương 4): mỗi `data-testid` liệt kê nằm trong đúng vùng neo (đo bằng `boundingBox` rồi đổi về px thiết kế, sai số 8); không cụm nào nằm trong dải đầu 0–110 trừ tiêu đề và cụm phải của `SceneFrame`.
- [ ] Mỗi cảnh có **đúng một `<h1>`** (tiêu đề `SceneFrame`; ẩn thị giác ở sảnh và trận; `.lg-title` ở đăng nhập, `.spl-title` ở màn chờ) và **tối đa một** `.btn--primary` đang hiển thị: sảnh — nút trong tab Nhiệm vụ; Cài đặt, Thao trường — không có; Trận — không có `.btn--primary`, nút lớn duy nhất là `confirm-action`; Hải đồ — `stage-deploy` khi có chi tiết, nút "Mở màn kế tiếp" khi chưa chọn.
- [ ] Thứ tự Tab: với `SceneFrame`, tiêu đề và cụm phải (tài nguyên → công cụ → tắt tiếng → Cài đặt → `nav-hub` → `scene-back`) **trước** thân cảnh; sảnh theo thứ tự ghi ở 4.3.
- [ ] Sảnh: Tab tới được cả 8 toà nhà (7 khi không phải phe Hải quân) theo thứ tự trái → phải; toà nhà nhận focus được camera đưa vào khung; Enter trên toà nhà mở đúng cảnh (gồm `hub-shortcut-supply` → `#/supply`, `hub-shortcut-guild` → `#/guild`); toà nhà khoá (Đấu trường, Bảng Xếp Hạng, Trạm Tiếp Tế, Bang Hội) vẫn vào được và cảnh hiện cửa sổ "chưa mở" (`arena-locked`, `supply-locked`, `guild-locked`); huy hiệu `hub-shortcut-supply-badge` / `hub-guild-badge` đúng trạng thái; mũi tên gập `hub-personal-fold` ẩn/hiện hàng cá nhân và được nhớ khi tải lại trong phiên.
- [ ] Popover (Bố trí: Lệnh/Mối đe doạ/trợ giúp; Thuỷ thủ đoàn: kỹ năng/so sánh/lọc): mỗi lúc một cái; `Esc` đóng và trả focus về nút mở; bấm ra ngoài hoặc Tab ra ngoài đóng.
- [ ] Việc phải bấm trước: Tân thủ — `faction-confirm` vô hiệu tới khi chọn thẻ; Hải đồ — chi tiết sau khi chọn nút màn; Chiêu mộ và Đấu trường — có mục được chọn sẵn, chi tiết hiện ngay.
- [ ] Đổi chế độ khi đang mở (tay: kéo cửa sổ qua ranh giới `STAGE_QUERY`, vd. 1024 × 768 ↔ 768 × 1024, hoặc thu cao xuống < 540): màn dựng lại sang màn đáp ứng (và ngược lại), state server và URL không đổi, focus về `#main-content` nếu đã rơi về `body`. Giữ được đúng các thứ ở bảng 3.13: bản nháp đăng nhập (tên, mật khẩu, chế độ, thời gian chờ), mốc mới và âm kết quả (không phát lại), cuộn + bộ lọc Thuỷ thủ đoàn, tab + mục chọn Chiêu mộ; mọi state khác đặt lại. 360 × 740 và 844 × 390 không bao giờ vào sân khấu.
- [ ] Đi qua mọi route (test "đi qua mọi route" trong `layout-1440.desktop.spec.ts`): hub → hải đồ → hub → thuỷ thủ đoàn → hồ sơ → chiêu mộ → đấu trường → cài đặt → không tìm thấy → bố trí → trận → kết quả → hub; mỗi bước có `data-scene` đúng, nằm trong hộp sân khấu, và `stage-root`/`stage` vẫn là **cùng node DOM**, luôn đúng một `stage`.
- [ ] Cảnh trông giống hệt nhau (chỉ khác tỉ lệ) ở 1024 × 768 và 1440 × 900: không cụm nào đổi chỗ, xuống dòng hay bị cắt theo viewport thật — dấu hiệu có `vw`/`vh`/`@media` rộng hoặc `fixed`/`sticky` lọt vào CSS cảnh (`*Scene.css`, `HubWorld.css`, `scene-frame.css`).
- [ ] Cụm neo đáy (hàng cá nhân sảnh, dải thuỷ thủ, dải dự bị + "Ra khơi", thanh lệnh trận, hàng nút kết quả) bám đáy ở cả cao 900 và 1000.
- [ ] Hộp thoại (xác nhận ký giấy, bỏ qua hướng dẫn, đặt lại hồ sơ, nhật ký/thông tin/ý định trận, bỏ cuộc, trận dở) và toast hiện ở cỡ thật, căn theo viewport, không bị co theo sân khấu; `ConnectionBanner` hiện ở mép trên viewport.
- [ ] VFX trận khớp đúng ô ở scale 0,64, 0,9 và 1,2.
- [ ] Vùng chạm: e2e đòi ≥ 44 px **thiết kế** (44 × hệ số co) cho điều khiển trong cảnh, riêng nút chữ phụ `cancel-action` có sàn 32 px đo được; `expectTapTarget` (`e2e/support/app.ts`) dùng cùng quy đổi. Kiểm tay ở scale 0,64 (1024 × 768) và ghi nhận phần tử dưới 44 px thật.
- [ ] Cỡ chữ trong cảnh: không chữ nào dưới 16 px thiết kế ở nội dung đọc (2.12); liệt kê các nhãn còn nhỏ hơn (`grep -rn "font-size: 1[0-5]px" src/ui/stage src/ui/screens/meta/*/*Scene.css src/ui/screens/meta/hub/HubWorld.css src/ui/screens/battle/BattleScene.css src/app/*Scene.css`).
- [ ] Lớp trang dự phòng (3.12): `npm test` chạy `tests/postcss-stage-desktop.test.ts`; `npm run build` không có cảnh báo `postcss-stage-desktop` mới.

- [ ] Quy tắc nhà (2.13): mỗi cảnh dùng `StageTabs`/`StagePopover`/`StageFigure`/`StageSwitch`/`StageBadge`/`StageLockPlate` thay cho bản tự vẽ; khoá luôn đọc "Chưa mở"; nút chính phải cùng trong vùng; không còn `.btn` web trong thân cảnh; nhãn nút quay lại "Về <đích>".
- [ ] Hộp thoại và toast ở chế độ sân khấu mang kiểu game (2.13); mọi toast của cảnh hiện ở một chỗ: giữa, ngay dưới dải đầu.
- [ ] Hình nhân vật: ảnh `full` đứng 2:3, ảnh `bust` và SVG vuông (không có ảnh bán thân trong khung đứng bị kéo dãn).
- [ ] Sảnh: `hub-avatar` mở `hub-character-picker`; chọn nhân vật khác rồi `hub-character-confirm` → nhân vật trên phố và chân dung đổi; tải lại vẫn giữ (cùng tài khoản, cùng trình duyệt); tài khoản khác thấy lựa chọn của riêng mình.
- [ ] Cổng tương thích (3.14): chạy client với máy chủ cũ (hồ sơ < v4 hoặc thiếu khối) → `app-incompatible`, `app-incompatible-action` "Thử lại" sau khi khởi động lại máy chủ thì vào game; ném lỗi khi vẽ một màn → `app-error`, `app-error-home` về sảnh.

### 6.5 Bàn phím
- [ ] Mỗi màn: Tab đi đúng thứ tự focus ghi trong mục của màn; vòng focus `--focus` 2 px cách 2 px luôn thấy được trên mọi nền.
- [ ] Lưới (`SlotGrid`): một điểm dừng Tab mỗi lưới, mũi tên di chuyển, sang được lưới bên kia trong `GridGroup`.
- [ ] Trận chỉ bằng bàn phím: `1`–`4` → focus ô hợp lệ đầu → mũi tên → Enter chọn → Enter xác nhận; `Esc` trả focus về nút kỹ năng (test `keyboard.desktop` A, A2).
- [ ] Bố trí chỉ bằng bàn phím: chọn dự bị → Enter ô → `Delete` gỡ → mũi tên trong radiogroup Lệnh (test B).
- [ ] Hải đồ: `←/→` trong tuyến màn; `Esc` đóng chi tiết.
- [ ] Tân thủ: `←/→` đổi trang; `Esc` huỷ xem trước phe.
- [ ] Hộp thoại/bottom sheet: bẫy focus, `Esc` đóng, focus trả về phần tử mở.

### 6.6 Giảm chuyển động
- [ ] Đặt `Cài đặt › Chuyển động = Bật giảm` (và kiểm `prefers-reduced-motion: reduce` với "Theo hệ thống"): không có `transform` động ở toast, hộp thoại, bottom sheet, đổi route, lớp phủ kết thúc trận; `.mt-pulse` thay bằng viền tĩnh + tag "Gợi ý"; `scrollIntoView` không mượt; đổi người nói ở tân thủ hiện ngay.
- [ ] Hiệu ứng trận vẫn cho biết sát thương/hồi máu bằng số, không bay.

### 6.7 Nguyên bản và dữ liệu
- [ ] `PORTRAIT_IMAGES` rỗng; `grep -rn "research/" src/` rỗng; không ảnh raster mới trong `src/` hay `public/`.
- [ ] Không có lời gọi API mới ngoài các lệnh đã có trong `game.commands`.
- [ ] Mọi `data-testid` liệt kê trong mục 4 còn tồn tại (các id chỉ hiện khi mục được chọn: `contract-sign-*`, `challenge-start-*`, `arena-fight-*` — cập nhật test để chọn mục trước).

### 6.8 Trạm Tiếp Tế, Bang Hội và chạy E2E

(Phần này mô tả tệp `e2e/` và `playwright.config.ts` tại thời điểm viết; các tệp này đang được sửa — cần đối chiếu lại.)

- [ ] Trạm Tiếp Tế (4.17; luật ở `docs/DAC-TA-TRAM-TIEP-TE.md`): `e2e/supply.spec.ts` chạy theo đồng hồ máy chủ — khoá → quà mở cửa → tua thời gian → rương hằng ngày → kho đầy → tải lại; số trên `supply-stored`, `supply-meter`, huy hiệu `hub-shortcut-supply-badge` khớp hồ sơ.
- [ ] Bang Hội (4.18; luật ở `docs/DAC-TA-BANG-HOI.md`): hành trình **hai tài khoản** `e2e/guild.desktop.spec.ts` (lập → gia nhập → thấy nhau trực tiếp → góp quỹ → nhiệm vụ → boss → cửa hàng → phong/trao quyền …), bản 360 `e2e/guild.mobile.spec.ts` (các tab không cuộn ngang), và `e2e/guild-reset.desktop.spec.ts` (hết lượt boss + đã góp → tua đồng hồ cả hai tài khoản qua mốc làm mới hằng ngày bằng `advanceAllClocks` → lượt và mức góp được làm mới).
- [ ] Đồng hồ thử: test tua giờ gọi `POST /api/test/clock/advance` (`ApiSession.advanceClock`). Endpoint chỉ có khi API chạy với `TestClock__Enabled=true` **và** môi trường Development/Testing; mặc định tắt cả ở Development. Lệnh `webServer` trong `playwright.config.ts` khởi động API kèm `TestClock__Enabled=true`; API tự chạy tay (được dùng lại do `reuseExistingServer`) cũng phải bật biến này.
- [ ] API riêng cho E2E: đặt `TCH_API_URL` (vd. `http://localhost:5090`) để E2E, trợ giúp API (`e2e/support/api.ts`) và proxy của `vite preview` trỏ tới một API khác thay cho mặc định `http://localhost:5080`. Lệnh `webServer` chỉ khởi động API ở cổng mặc định, nên với cổng khác phải tự chạy API ở cổng đó (kèm `TestClock__Enabled=true`) trước khi chạy E2E; `vite preview` (proxy `/api`, `/hubs`) cũng phải được khởi động với cùng `TCH_API_URL`.

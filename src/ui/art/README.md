# Mỹ thuật — nguồn gốc

Toàn bộ hình trong thư mục này là **SVG nguyên bản**, do dự án tự vẽ bằng mã (tọa độ, đa giác, đường cong).
Không dùng tài nguyên bên thứ ba: không ảnh raster, không font nhúng, không bộ icon/clip-art có sẵn.
Chủ đề hải tặc của game ("Băng Sóng Bạc") là **nguyên bản**: chân dung chỉ dùng hình ảnh hàng hải thông thường
(ván tàu, dây thừng, mỏ neo, đèn bão, ống nhòm, thùng gỗ, san hô…) và không sao chép hay gợi lại nhân vật, trang phục,
biểu tượng, lá cờ hoặc phối màu nhận diện của bất kỳ truyện tranh, anime, phim hay trò chơi nào khác.

## Tệp
- `types.ts` — kiểu chung (`PortraitArt`, `PortraitSize`, `MentorId`/`MENTOR_IDS`…).
- `kit.tsx` — bộ dùng chung của chân dung: mực viền `INK`, nét `S`/`S2`, bảng màu (`MAT` vật liệu, `SKIN`, `CREW` phe ta,
  `HOOK`/`REEF`/`STORM` ba khu địch) và phụ kiện (`Shadow`, `Tube`, `Bolt`, `Glow`, `Rivet`, `Eyes`).
- `heroes.tsx` — chân dung 8 thuỷ thủ băng Sóng Bạc.
- `enemies.tsx` — gộp chân dung địch theo ID từ ba tệp khu:
  `enemiesHarbor.tsx` (khu 1, băng Móc Sắt), `enemiesReef.tsx` (khu 2, sinh vật rạn),
  `enemiesStorm.tsx` (khu 3, hạm đội Sấm, kèm vật cần giữ Đèn Hiệu `may_phat` của phe ta).
- `mentors.tsx` — `MENTOR_PORTRAITS`: ba người hướng dẫn của luồng tân thủ (xem dưới).
- `portraitImages.ts` — `PORTRAIT_IMAGES`: bảng ảnh thay thế theo id (mặc định rỗng, xem dưới).
- `portraits.test.ts` — kiểm đủ ID, kết xuất được ở hai mức chi tiết, không tài nguyên ngoài, id SVG không trùng.
- `Portrait.test.ts` — kiểm `Portrait` chọn đúng nguồn hình (ảnh / SVG / dự phòng).
- `Portrait.tsx`, `Portrait.css` — khung, nền, kích thước, trạng thái mờ/hạ gục, ARIA, chọn nguồn hình.
- `Backdrop.tsx`, `Backdrop.css` — nền, băng rôn 3 khu vực, biểu tượng game (`GameMark`, hải đăng trên sóng).
- `Icon.tsx` — bộ biểu tượng giao diện (dùng `currentColor`).
- `../../../public/favicon.svg` — favicon: ngọn hải đăng trên sóng, cùng bảng màu giao diện.

## Quy ước chân dung
- Mỗi chân dung là một hàm `({ detail }) => <g>…</g>` vẽ trong viewBox `0 0 120 120`, **không** vẽ nền/khung
  (`Portrait` lo khung và cắt hình theo khung). ID nội bộ (`de_chan`, `kep_neo`…) là khoá, không đổi theo chủ đề.
- Silhouette đi trước màu: mỗi hình có một dáng/đạo cụ lớn riêng để nhận ra ở 28px.
  `detail: 'low'` (28px, 44px) chỉ giữ khối lớn; `'high'` thêm vân, đinh, highlight — silhouette hai mức trùng nhau.
- Phe ta thiên lam/ngọc/bạc; địch thiên đỏ gạch/hổ phách (khu 1), tím san hô/cam lửa (khu 2), mận/đồng/chớp vàng (khu 3)
  để phân biệt phe cả khi không nhìn khung.
- Gradient/clipPath lấy id qua `useId`; không id cố định, không `<text>`, không `<image>`.

## Người hướng dẫn tân thủ
`<Portrait defId="mentor_…" />` nhận ba id sau như mọi `defId` khác (khung phe ta, đủ các cỡ):

| id | Nhân vật | Dáng nhận diện | Tông |
|---|---|---|---|
| `mentor_common` | Lão Đăng — người gác hải đăng | đèn dầu giơ cao, áo khoác dài, râu ngắn bạc | trung tính ấm (nâu, be) |
| `mentor_marine` | Hạm trưởng Thạch Vi — phe Hải quân | mũ lưỡi trai, vai áo thẳng, ống nhòm | lam thép, bạc |
| `mentor_pirate` | Thuyền trưởng Gió Nồm — phe Hải tặc | khăn buộc đầu, áo phanh ngực, la bàn đeo cổ | đồng, san hô |

Ba nhân vật là nguyên bản của dự án; "Hải quân" ở đây là hải quân quần đảo trong thế giới game, không phỏng theo tổ chức
hay đồng phục của tác phẩm nào.

## Ảnh chân dung thay thế
`Portrait` tra `PORTRAIT_IMAGES` (trong `portraitImages.ts`) theo `defId` trước khi vẽ SVG:

- Bảng **mặc định rỗng** → mọi nơi dùng chân dung SVG như cũ.
- Thêm một dòng `id: url` là mọi màn dùng `Portrait` (tân thủ, danh sách đội, hồ sơ, bố trí, giao tranh, kết quả) đổi đồng loạt
  sang ảnh đó. Ảnh được cắt theo đúng khung của phe (`object-fit: cover`), `alt` lấy từ prop `label`, tải lười
  (`loading="lazy"`, `decoding="async"`); khung, viền boss và trạng thái mờ giữ nguyên.
- Id không có trong bảng, hoặc ảnh **tải lỗi** (`onError`) → tự quay về chân dung SVG; id không có cả SVG → hình dự phòng.
  URL đã lỗi được nhớ tới khi tải lại trang nên không bị tải đi tải lại.
- Thẻ gốc mang `data-portrait-source="image" | "art" | "fallback"` để kiểm thử nhận biết nguồn đang dùng.

Cách thêm (ảnh đặt trong `src/`, để Vite băm tên tệp; nên là ảnh vuông ≥ 240px, chủ thể ở giữa-trên):

```ts
export const PORTRAIT_IMAGES: Partial<Record<string, string>> = {
  de_chan: new URL('./img/de_chan.webp', import.meta.url).href,
  mentor_common: 'https://cdn.example.com/lao-dang.webp', // hoặc URL tuyệt đối
};
```

Chỉ dùng ảnh dự án có quyền sử dụng; không trỏ tới thư mục `research/` và không dùng hình của tác phẩm khác.

# Tân thủ, chọn phe và chân dung tạm

## Luồng tân thủ

| Mốc | Người hướng dẫn | Hành vi |
|---|---|---|
| Mở đầu, trước khi chọn phe | [Coby thời nhỏ](../../public/art/portraits/coby-young.png) | Đảm nhiệm vai trò hướng dẫn tân thủ tương ứng với Mumen Rider trong game tham khảo. Chào người chơi và giới thiệu thao tác chung. |
| Xác nhận Hải quân | [Akainu (Sakazuki)](anh/akainu.jpg) | Tiếp quản lời thoại và các bước hướng dẫn sau khi lưu lựa chọn Hải quân thành công. |
| Xác nhận Hải tặc | [Shirohige (Edward Newgate)](anh/shirohige.jpg) | Tiếp quản lời thoại và các bước hướng dẫn sau khi lưu lựa chọn Hải tặc thành công. |

Hiện hai lựa chọn Hải quân và Hải tặc sau phần chung. Khi người chơi chỉ đang xem trước hoặc hủy xác nhận, Coby tiếp tục hướng dẫn. Sau xác nhận, lưu phe cùng hồ sơ và suy ra người hướng dẫn từ phe đã lưu. Dùng ID nội bộ `marine` và `pirate` nếu dự án chưa quy định. Hồ sơ cũ thiếu phe được xem là chưa chọn. Nếu tải lại sau xác nhận, tiếp tục đúng nhánh và mốc đã lưu. Lỗi lưu cần giữ người chơi tại bước chọn để thử lại.

## Chân dung tạm cho đội hiện tại

Dùng ảnh One Piece trong [thư mục nghiên cứu](NGUON-ANH.md) làm chuẩn cho bản thử hình ảnh. Đây là bảng gán tạm theo vai trò để Claude khỏi phải chọn lại mỗi màn. Giữ một bảng gán theo ID và dùng chung ở tân thủ, danh sách đội, hồ sơ, bố trí, giao tranh và kết quả. Các nhân vật chưa có ảnh phù hợp dùng ảnh dự phòng; thêm mục ánh xạ khi có quyết định. Chỉ thay chân dung ở đợt này. Hoãn làm đẹp, animation, cắt ghép nhiều tư thế và thiết kế lại thẻ nhân vật.

| ID hiện tại | Vai trò | Ảnh tạm |
|---|---|---|
| `de_chan` | Đỡ đòn | [Jinbe](anh/jinbe.jpg) |
| `tia_noi` | Sát thương đơn | [Luffy](anh/luffy.jpg) |
| `va_mach` | Hồi phục | [Chopper](anh/chopper.jpg) |
| `canh_vit` | Đánh theo cột | [Sanji](anh/sanji.jpg) |
| `diem_neo` | Khiên, che chắn | [Franky](anh/franky.jpg) |
| `do_song` | Đánh dấu | [Usopp](anh/usopp.jpg) |
| `mu_suong` | Giảm tốc | [Nami](anh/nami.jpg) |
| `khoan_tang` | Xuyên tuyến | [Zoro](anh/zoro.jpg) |

Kiểm tra luồng Coby → Hải quân → Akainu và Coby → Hải tặc → Shirohige bằng hai hồ sơ mới. Kiểm tra tải lại sau khi chọn, lỗi lưu, hồ sơ cũ và chân dung nhất quán giữa hội thoại với các màn có thẻ nhân vật.

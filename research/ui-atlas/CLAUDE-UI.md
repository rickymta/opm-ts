# Bàn giao cho Claude Code — Trạm Cộng Hưởng

Đọc [catalog ảnh](README.md) và [đặc tả game](../../PROMPT-CLAUDE.md). Đây là repo đã có frontend và server. Kiểm tra `package.json`, `src/app/route.ts`, `src/contracts/`, `src/state/` và `server/` trước khi lên phương án. Làm việc trên cấu trúc, nội dung và dữ liệu hiện có; hình ảnh tham khảo chỉ dùng để nghiên cứu thứ tự thông tin, điểm vào màn, tương tác và phản hồi. Thiết kế hình ảnh, icon, bố cục và chuyển động với nhận diện riêng của Trạm Cộng Hưởng. Giữ ảnh gốc trong `research/`, ngoài `public/` và luồng build.

| Màn dự án | Nhóm ảnh đối chiếu | Hành vi cần triển khai hoặc kiểm tra |
|---|---|---|
| Đăng nhập và mở đầu | Tài khoản, chiến dịch, trận đấu | Xử lý đang tải, lỗi có thể thử lại, xác thực, điều hướng sau đăng nhập và tutorial lần đầu. |
| Tổng quan trạm | Thành phố, Home, hoạt động | Đưa nhiệm vụ kế tiếp và lối vào các khu lên trước; hiển thị trạng thái mở khóa và lý do. |
| Chiến dịch / chi tiết màn | Bản đồ, boss, thử thách | Chọn khu, thấy tiến độ và phần thưởng; kiểm tra đội địch và điều kiện trước khi vào trận. |
| Danh sách & chi tiết nhân vật | Nhân vật, nâng cấp, trang bị | Tìm/lọc theo vai trò, so sánh chỉ số, đọc kỹ năng. Nâng cấp có xem chi phí, đồng bộ hồ sơ và phản hồi lỗi. |
| Bố trí | Đội hình, Core | Chọn ô/nhân vật bằng chạm hoặc bàn phím, hiển thị tuyến trước/sau, giải thích Chính sách Trạm và kiểm tra giới hạn đội theo chế độ. |
| Trận đấu | HUD chiến đấu, hiệu ứng | Đọc lượt, điện, đích hợp lệ và ý định boss. Trạng thái lựa chọn/đang xử lý rõ. Tốc độ và auto nhất quán với luật. |
| Kết quả & kết thúc | Kết quả, mở khóa và thưởng | Hiển thị thắng/thua, phần thưởng, mốc mới; điều hướng chơi lại, màn kế hoặc về trạm. |
| Hợp đồng | Tuyển mộ, nhiệm vụ, thử thách | Hiển thị điều kiện, tiến độ, đã nhận, đang nhận, lỗi và phần thưởng. Dùng hợp đồng theo luật của dự án. |
| Đấu trường | Arena, giải đấu | Chọn đội bot, xem đội hình đối thủ, hạng và phần thưởng theo dữ liệu hiện có. |
| Cài đặt | Tài khoản và thiết lập | Cấu hình âm thanh, chuyển động, ngôn ngữ theo năng lực hiện có; xác nhận thao tác đặt lại nếu được hỗ trợ. |

Mỗi luồng ưu tiên hoàn chỉnh trạng thái mặc định, trống, đang tải, thiếu tài nguyên, chưa mở khóa, thành công và lỗi phù hợp. Kiểm tra 360 px và desktop, bàn phím, focus, giảm chuyển động, tiếng Việt và tải lại giữa các màn. Bảo toàn tích hợp API và điều hướng đang chạy. Tách các nhóm bang hội, cửa hàng, xã hội và sự kiện thành tham khảo mở rộng khi dự án có đặc tả tương ứng. Chạy các lệnh kiểm tra được định nghĩa trong package và thử một hành trình đăng nhập → chiến dịch → bố trí → trận → kết quả → tải lại.

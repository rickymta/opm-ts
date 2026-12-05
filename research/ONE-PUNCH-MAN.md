# One Punch Man: The Strongest — nghiên cứu game tham chiếu

Tra cứu ngày 30/11/2026. Phạm vi chính là bản SEA trên Google Play. Thông cáo Moonton dùng để đối chiếu bản US/EU năm 2022. Hình Bang Hội, đội hình hoặc các chế độ ở từng khu vực có thể thuộc các bản cập nhật khác nhau.

## Cơ chế được công bố

| Khía cạnh | Quan sát từ nguồn |
|---|---|
| Thể loại | RPG chiến thuật theo lượt trên di động, chuyển thể anime có cấp phép. |
| Xây đội | Thu thập nhân vật thuộc hai phe; bản SEA liệt kê bốn lớp. Đội hình và phối hợp kỹ năng là phần trọng tâm. |
| Quy mô | Google Play SEA mô tả Arena 3v3 và đối đầu hai phe 6v6. |
| Trận đấu | Kỹ năng tối thượng riêng được trình bày bằng hoạt ảnh và hiệu ứng nổi bật. Bản Hàn Quốc công bố cơ chế Core hỗ trợ xây đội. |
| Phân nhánh | Khám phá, thử thách, boss, đấu trường và co-op. Thông cáo US/EU cũng nêu chiến dịch PvE và các thử thách chuyên biệt. |
| Tiến trình | Trang SEA mô tả phần thưởng từ nhiều chế độ. Một bản cập nhật Đài Loan giới thiệu thêm nâng cấp đội hình. |

Nguồn: [Google Play SEA](https://play.google.com/store/apps/details?hl=en-US&id=com.onepunchman.ggplay.sea&listing=guiguai), [Google Play Hàn Quốc](https://play.google.com/store/apps/details?gl=KR&hl=en_AU&id=com.onepunchman.google.kr), [Thông cáo Moonton US/EU](https://en.prnasia.com/releases/global/one-punch-man-the-strongest-pre-registration-is-available-now-in-us-eu-regions-370961.shtml), [Trang chính thức FingerFun](https://onepunchman.fingerfun.com/), [Thông tin bản cập nhật Đài Loan](https://gnn.gamer.com.tw/detail.php?sn=284593).

## Đọc hình tham khảo

- [Trận đấu](screenshots/combat.png). Hai đội hiện diện đồng thời trên sân, thanh HP nằm gần nhân vật, cụm điều khiển tập trung ở mép dưới. Có thể rút ra yêu cầu phân biệt đồng minh, địch, mục tiêu và lượt hiện tại ngay trong trường nhìn.
- [Đội hình](screenshots/formation.jpg). Sáu vị trí có chỉ dấu riêng; giao diện cho xem hiệu quả nâng cấp. Với game mới, nên cho người chơi nhìn trước vùng chịu đòn và điều kiện kích hoạt hiệu ứng đội.
- [Bộ ảnh và nguồn gốc](screenshots/README.md). Năm ảnh cửa hàng là hình quảng bá; dùng ảnh trận để đọc HUD thực tế rõ hơn.

## Đề xuất chuyển hóa thành game nguyên bản

| Mục tiêu thiết kế | Triển khai đề xuất cho Trạm Cộng Hưởng |
|---|---|
| Tạo quyết định trước khi đánh | Hai hàng × ba cột. Tuyến trước che mục tiêu cùng cột. Kỹ năng xuyên hàng hoặc theo cột mở hướng khắc chế. |
| Tạo quyết định mỗi lượt | Tích Điện Lưới bằng đòn thường và giữ điện cho kỹ năng mạnh. Hai Chính sách Trạm cho hai cách chuyển điện thành lợi thế. |
| Giữ cảm giác tăng trưởng | Màn mới thưởng vật liệu và mở nhân vật; đổi đội hình, nâng cấp và thử lại boss. Đấu trường dùng đội bot lưu cục bộ để thử chiến thuật. |
| Làm trận đấu dễ đọc | Bản đồ nổi, chân dung hình học, tông xanh đen–hổ phách, hiển thị ý định boss và dòng sự kiện. |
| Tạo cao trào | Boss Bão Vành Đai báo trước cột sẽ bị quét để người chơi có thể tạo khiên hoặc hạ thiết bị phát xung trước khi đòn đánh xảy ra. |

Các quy tắc, con số và nội dung của game mới được định nghĩa trong [prompt triển khai](../PROMPT-CLAUDE.md). Nguồn tham khảo chưa xác nhận công thức sát thương, ưu tiên lượt hay bảng thưởng nội bộ của game gốc.

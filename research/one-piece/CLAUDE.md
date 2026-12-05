# Claude Code — nghiên cứu giao diện theo anime và manga One Piece

Đọc [mục lục](README.md) và [nguồn ảnh](NGUON-ANH.md). Đây là yêu cầu cập nhật hướng mỹ thuật cho bản nghiên cứu trên mã nguồn hiện có. Dùng atlas One Punch Man để đọc chức năng từng trạng thái. Dùng bộ ảnh anime và manga One Piece để nghiên cứu cách thể hiện thế giới hàng hải, cá tính đội và nhịp thị giác. Mỗi nhóm có bảng nối trạng thái với ảnh tham khảo. Một số hình minh họa chung cho cả nhóm.

**Ưu tiên bản thử này:** [Tân thủ, chọn phe và chân dung tạm](TAN-THU-VA-CHAN-DUNG.md). Áp dụng luồng Coby → chọn phe → Akainu hoặc Shirohige. Dùng bảng chân dung One Piece tạm để duyệt nội dung trước đợt làm đẹp.

## Triển khai

1. Kiểm tra route, màn, i18n, trạng thái và API đang có. Lập danh sách màn đã chạy trước khi chỉnh. Duy trì khả năng đăng nhập, chọn màn, bố trí, đấu, nhận kết quả và tải lại.
2. Thiết kế hệ nhận diện hàng hải riêng. Lấy giấy hải đồ, nét mực và khung truyện nhiều lớp cho hồ sơ và chiến dịch. Dùng xanh biển sâu, vải buồm sáng, đồng và màu nhấn san hô. Màu và biểu tượng cùng truyền đạt trạng thái.
3. Ưu tiên năm phác thảo có thể thao tác gồm màn tiêu đề, cảng hoặc boong tàu, hải đồ, bố trí đội và giao tranh. Sau đó triển khai hồ sơ, kho, chiêu mộ, thử thách, Arena và các màn đang có. Với hệ thống mở rộng chỉ có trong atlas, ghi kịch bản nghiên cứu và đánh dấu phạm vi.
4. Giữ ảnh nguồn ở `research/one-piece/anh`. Dùng tài nguyên và thành phần mới cho ứng dụng. Dùng hình manga để nghiên cứu màu, bố cục và biểu cảm. Dùng khung anime để nghiên cứu cảnh quan, nhịp hành động và kể chuyện.
5. Xây giao diện bằng thành phần có ngữ nghĩa, chữ thật, tương tác bàn phím, mô tả ảnh khi cần, bố cục desktop và mobile 360 px. Chạy kiểm tra dự án và báo màn nào đã được áp dụng.

Các bảng là tư liệu hình ảnh cho nghiên cứu và đặc tả. Chúng bổ sung bối cảnh mỹ thuật cho [bàn giao chức năng](../ui-atlas/CLAUDE-UI.md).

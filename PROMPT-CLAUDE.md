# Prompt triển khai cho Claude Code

Hãy triển khai hoàn chỉnh **Trạm Cộng Hưởng**, một game web RPG đội hình chiến thuật theo lượt, chơi được từ đầu đến hết chiến dịch. Thế giới là một thành phố nổi mất ổn định do lưới năng lượng gặp sự cố. Người chơi điều khiển đội kỹ thuật cứu hộ, thu hồi các trạm và khôi phục mạng lưới.

Đọc `research/ONE-PUNCH-MAN.md` để hiểu thể loại, và xem `research/screenshots/README.md` để biết xuất xứ ảnh. Tạo nhận diện, nhân vật, cốt truyện, âm thanh và giao diện nguyên bản. Giữ hình tham khảo tại `research/`, bên ngoài tài nguyên build.

## Tham chiếu giao diện

**Hướng mỹ thuật của bản nghiên cứu hiện tại:** [ảnh anime và manga One Piece](research/one-piece/README.md) và [hướng dẫn giao việc cho Claude](research/one-piece/CLAUDE.md). Dùng hướng hàng hải này cho bản nghiên cứu giao diện.

Đọc [atlas màn hình](research/ui-atlas/README.md) và [bàn giao UI](research/ui-atlas/CLAUDE-UI.md) để đối chiếu từng luồng với các route hiện có. Dùng catalog để tham khảo chức năng và trạng thái, với nhận diện và bố cục riêng của Trạm Cộng Hưởng.

**Ưu tiên bản thử này:** [Tân thủ, chọn phe và chân dung tạm](research/one-piece/TAN-THU-VA-CHAN-DUNG.md). Áp dụng luồng Coby → chọn phe → Akainu hoặc Shirohige. Dùng bảng chân dung One Piece tạm để duyệt nội dung trước đợt làm đẹp.

## Mục tiêu bàn giao

- Kiểm tra cấu trúc dự án và AGENTS.md trước khi chỉnh sửa. Nếu chưa có mã ứng dụng, dùng Vite + React + TypeScript strict, Vitest cho engine và Playwright cho luồng chính. Cài phụ thuộc và lưu lockfile. Dự án chạy bằng `npm install`, `npm run dev`; lệnh `npm run build` tạo bản tĩnh.
- Hoàn thành bản offline một người chơi gồm hướng dẫn tương tác, chiến dịch 3 khu × 4 màn, tuyển đội, quản lý đội hình và nâng cấp, thử thách tài nguyên, boss, đấu trường 3v3 với bot, cài đặt và lưu tiến độ. Dùng tiếng Việt có dấu. Tập trung bản địa hóa vào một nơi để dễ bổ sung ngôn ngữ.
- Luồng đầu tiên: bắt đầu → hướng dẫn đánh một trận → nhận thưởng → mở và đưa nhân vật mới vào đội → nâng một cấp → đấu tiếp → đánh boss cuối → xem tổng kết. Sau khi hoàn tất, vẫn chơi thử thách, đấu bot và chơi lại chiến dịch được.
- Bàn giao mã chạy được, README hướng dẫn chạy và kiểm thử, dữ liệu cân bằng có thể chỉnh, ảnh/âm thanh nguyên bản và danh mục nguồn của tài nguyên thực tế dùng trong game.

## Nội dung và mỹ thuật

- Ba khu lần lượt là Bến Dây Neo, Vườn Nổi, Vành Đai Phát Điện. Mỗi khu có cốt truyện ngắn, hai hoặc ba kiểu đội địch, ít nhất một cơ chế mới và một boss kết khu. Các màn thường có một hoặc hai đợt địch.
- Bắt đầu với Đê Chắn (đỡ đòn), Tia Nối (sát thương đơn), Vá Mạch (hồi phục). Mở thêm năm nhân vật bằng thưởng chiến dịch và hợp đồng cứu hộ: Cánh Vít (đánh cột), Điểm Neo (khiên và che chắn), Dò Sóng (đánh dấu), Mù Sương (giảm tốc), Khoan Tầng (xuyên tuyến). Mỗi nhân vật có chân dung nguyên bản, bộ chỉ số và ít nhất ba hành vi gồm đòn thường, kỹ năng tốn điện và nội tại. Mỗi boss có mẫu đòn và cách khắc chế riêng.
- Art direction theo bản đồ trạm năng lượng. Nền xanh đen, đường tín hiệu lam, cảnh báo hổ phách, chân dung kỹ sư/robot với silhouette riêng. Chuyển cảnh ngắn, VFX thể hiện rõ vùng ảnh hưởng, hỗ trợ giảm chuyển động. Trạng thái dùng cả biểu tượng lẫn chữ. Sáng tác hoặc tổng hợp hiệu ứng âm thanh ngắn và có nút tắt tiếng.
- Màn hình gồm tổng quan trạm, bản đồ chiến dịch, danh sách đội và chi tiết, bố trí đội, trận đấu, kết quả, hợp đồng và thử thách, đấu bot, cài đặt. Trên điện thoại dọc, dùng hai cụm đội xếp dọc, ghim điều khiển dưới và thu gọn log. Hỗ trợ bàn phím, focus rõ, nút chạm tối thiểu 44px và thử ở chiều rộng 360px.

## Luật chiến đấu

- Mỗi bên có lưới hai hàng × ba cột; chiến dịch dùng tối đa sáu người, Arena tối đa ba. Kiểm tra vị trí, sở hữu nhân vật và không cho trùng ID. Nhân vật tuyến sau được che khi còn đồng đội cùng cột đứng trước. Kỹ năng khai báo rõ phạm vi đòn, gồm đơn, cột, hàng hoặc toàn đội, và khai báo nếu được xuyên che chắn.
- Đầu vòng, sắp đơn vị sống theo SPD giảm dần, hòa dùng slot và thứ tự hai phe cố định. Mỗi đơn vị sống đi tối đa một lần mỗi vòng. SPD thay đổi sau khi lập lịch chỉ áp dụng ở vòng sau. Đơn vị bị loại trước lượt sẽ được bỏ qua. Mỗi trận tối đa 15 vòng, hết vòng tính tổng tỷ lệ HP còn lại trên số slot đã triển khai ban đầu, hòa xác định rõ trong kết quả.
- Mỗi đội bắt đầu với 2 Điện Lưới, trần 8. Đòn thường tạo 1, kỹ năng tiêu 2–4 và có thể có hồi chiêu. Ràng buộc tài nguyên và đích hợp lệ trong engine, UI chỉ dự đoán theo engine. Chính sách Trạm chọn trước trận. Chế độ Dự Trữ cấp thêm 1 điện khi bắt đầu vòng chẵn; chế độ Gia Cố tạo khiên theo HP tối đa của tuyến trước khi đội lần đầu chạm 5 điện trong trận.
- Công thức ban đầu: sát thương trước khiên = max(1, floor(ATK × hệ số kỹ năng × 100 / (100 + DEF))). Khiên trừ trước HP. Hồi máu giới hạn theo HP tối đa. Định nghĩa thứ tự áp hiệu ứng, phát tín hiệu, giảm thời lượng, xử lý knock-out và chuyển đợt địch tại một nơi, có kiểm thử. Cho xem lượt sắp tới, ý định boss, số điện, vùng đánh và lý do kỹ năng bị khóa.
- Dùng engine TypeScript thuần, dữ liệu kỹ năng/màn tách riêng, RNG có seed, mỗi hành động trả trạng thái mới và danh sách sự kiện để renderer phát hoạt ảnh. Tốc độ thường/nhanh chỉ đổi hoạt ảnh. Auto và bot gọi cùng bộ kiểm tra luật, chọn hành động hợp lệ theo vai trò, HP, mục tiêu và điện hiện có. Giữ input nhất quán khi người dùng bấm nhanh, rời màn hoặc bật tắt auto.

## Tiến trình và độ bền

- Hai tài nguyên là Vật Liệu để tăng cấp và Thẻ Điều Phối để mở hợp đồng. Tuyển theo các mốc hoặc hợp đồng xác định trước, không yêu cầu thanh toán. Màn đã qua phát thưởng chơi lại riêng. Boss khu mở khu sau. Điều chỉnh phần thưởng sao cho đội xuất phát có thể qua khu đầu khi học đúng cơ chế và nhận nâng cấp ngay trong luồng hướng dẫn.
- Thử thách gồm ít nhất một lượt sống sót và một lượt bảo vệ thiết bị. Arena có tối thiểu ba đội bot với lối chơi khác nhau và hiển thị thứ hạng cục bộ. Cung cấp giải thích thắng thua và gợi ý chiến thuật theo cơ chế vừa gặp.
- Lưu hồ sơ có schema version bằng localStorage, kiểm tra dữ liệu khi đọc và hỗ trợ giá trị mặc định hoặc migration. Lưu tiến độ, đội hình, thưởng đã nhận, và cài đặt. Cấp phần thưởng bằng ID giao dịch theo lượt chơi hoặc mốc, cập nhật tài nguyên và quyền nhận trong một lần lưu. Khi lỗi lưu, thông báo để thử lại. Cài đặt cho phép bắt đầu lại có xác nhận.

## Thực thi và tiêu chí nghiệm thu

1. Tạo vòng chơi dọc với hướng dẫn, trận đầu, kết quả, đội hình và lưu. Chạy trên trình duyệt, sau đó hoàn thiện đủ nội dung và màn theo yêu cầu.
2. Bao phủ bằng unit test cho thứ tự lượt, chọn mục tiêu, điện, khiên, trạng thái, knock-out, chuyển đợt, giới hạn vòng, seed tái lập, mở khóa và nhận thưởng đúng một lần. Thêm kiểm tra dữ liệu về ID trùng, tham chiếu hỏng và màn không có địch.
3. Chạy E2E ở desktop và 360px cho hướng dẫn → trận thắng → thưởng → đổi đội → tải lại → chơi tiếp, kiểm tra cả thua và chơi lại. Kiểm tra chiến dịch có thể hoàn thành qua một hành trình đầy đủ. Xem thực tế lỗi bố cục, điều khiển bàn phím và tốc độ cao.
4. Chạy typecheck, unit test, E2E và production build. Sửa lỗi trong phạm vi trước khi chốt. Cuối cùng báo tóm tắt phần đã triển khai, lệnh chạy, kết quả kiểm thử và giới hạn thực tế đã xác minh. Hãy viết mã và bàn giao bản chơi được trong phiên làm việc này.

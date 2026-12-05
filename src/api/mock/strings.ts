/** Chuỗi tiếng Việt DỰ PHÒNG cho nội dung/báo cáo của mock (không ghi đè tệp locale thật). */
import { registerFallbackStrings } from '../../i18n';

type Row = string[];
const out: Record<string, string> = {};
const put = (prefix: string, rows: Row[], fields: string[]): void => {
  for (const r of rows) fields.forEach((f, i) => { const v = r[i + 1]; if (v !== undefined) out[`${prefix}.${r[0]}.${f}`] = v; });
};

out['game.title'] = 'Băng Sóng Bạc';
out['game.tagline'] = 'Giữ đội hình, giương buồm, giành lại từng vùng biển.';
out['story.prologue.title'] = 'Hải Đăng Tắt Lửa';
out['story.prologue.body'] = 'Quần đảo Triều Gãy sống nhờ chuỗi hải đăng cổ. Một đêm, các ngọn đèn tắt đồng loạt; biển rơi vào tay cướp cảng, sinh vật rạn và một hạm đội bão. Bạn là thuyền trưởng tàu Sóng Bạc: gom thuỷ thủ, vượt ba vùng biển và thắp lại từng ngọn đèn.';
out['story.ending.title'] = 'Đèn Đã Sáng';
out['story.ending.body'] = 'Đô Đốc Bão tan theo cơn gió, ngọn đèn cuối cùng bừng lên và ánh sáng chạy dọc ba vùng biển. Quần đảo Triều Gãy lại thấy đường về. Băng Sóng Bạc nhổ neo, và chân trời vẫn còn nhiều việc đang chờ.';

put('hero', [
  ['de_chan', 'Trụ Buồm', 'Đỡ đòn', 'Thuỷ thủ trưởng vác khiên làm từ ván tàu cũ, quen đứng ở nơi sóng đánh mạnh nhất.'],
  ['tia_noi', 'Lưỡi Triều', 'Sát thương đơn', 'Kiếm thủ ra đòn dứt điểm. Một nhát chuẩn xác đủ hạ một mục tiêu.'],
  ['va_mach', 'Lang Rong', 'Hồi phục', 'Thầy thuốc của tàu, băng bó và gỡ độc cho cả đội ngay giữa trận.'],
  ['canh_vit', 'Nòng Đôi', 'Đánh cột', 'Pháo thủ bắn dọc cột, một loạt xuyên cả hai tuyến địch.'],
  ['diem_neo', 'Mỏ Neo', 'Khiên và che chắn', 'Người giữ neo của tàu, dựng khiên cho cả đội và kéo mọi đòn về mình.'],
  ['do_song', 'Mắt Hải Âu', 'Đánh dấu', 'Hoa tiêu trên đài quan sát, chỉ điểm mục tiêu để cả đội cùng nhắm.'],
  ['mu_suong', 'Mù Sương', 'Giảm tốc', 'Người gọi sương, làm chậm mọi thứ chạm vào làn hơi lạnh của hắn.'],
  ['khoan_tang', 'Lao Móc', 'Xuyên tuyến', 'Thợ phóng lao, xuyên qua mọi lớp che để chạm vào mục tiêu phía sau.'],
], ['name', 'title', 'lore']);

put('skill', [
  ['de_chan_basic', 'Nện Ván', 'Đánh một mục tiêu, tạo 1 Sĩ Khí.'],
  ['de_chan_skill', 'Đứng Mũi Chịu Sào', 'Đánh một mục tiêu, nhận khiên và thu hút đòn đơn của địch.'],
  ['de_chan_passive', 'Da Muối', 'Đứng tuyến trước: chịu ít sát thương hơn.'],
  ['tia_noi_basic', 'Chém Sóng', 'Chém một mục tiêu, tạo 1 Sĩ Khí.'],
  ['tia_noi_skill', 'Xé Triều', 'Sát thương lớn lên một mục tiêu, mạnh hơn nếu đích đang bị đánh dấu.'],
  ['tia_noi_passive', 'Thừa Thắng', 'Hạ gục một địch: nhận thêm 1 Sĩ Khí.'],
  ['va_mach_basic', 'Ném Lọ', 'Ném lọ thuốc vào một mục tiêu, tạo 1 Sĩ Khí.'],
  ['va_mach_skill', 'Băng Bó Khẩn', 'Hồi máu cho một đồng đội và gỡ trạng thái xấu.'],
  ['va_mach_passive', 'Thuốc Ngấm', 'Cuối vòng: hồi máu cho đồng đội yếu nhất.'],
  ['canh_vit_basic', 'Bắn Tỉa', 'Bắn một mục tiêu, tạo 1 Sĩ Khí.'],
  ['canh_vit_skill', 'Pháo Dọc', 'Đánh mọi địch trong một cột, cả hai tuyến.'],
  ['canh_vit_passive', 'Phát Đầu', 'Đánh thêm sát thương lên địch còn nhiều máu.'],
  ['diem_neo_basic', 'Quăng Neo', 'Đánh một mục tiêu, tạo 1 Sĩ Khí.'],
  ['diem_neo_skill', 'Neo Chắn', 'Cho cả đội khiên và tự thu hút đòn đơn của địch.'],
  ['diem_neo_passive', 'Điểm Tựa', 'Đầu vòng: cấp khiên cho đồng đội yếu nhất.'],
  ['do_song_basic', 'Ném Dao', 'Đánh một mục tiêu, tạo 1 Sĩ Khí.'],
  ['do_song_skill', 'Chỉ Điểm', 'Đánh xuyên che chắn và đánh dấu mục tiêu.'],
  ['do_song_passive', 'Ống Nhòm', 'Khi một đợt địch xuất hiện: đánh dấu địch có ATK cao nhất.'],
  ['mu_suong_basic', 'Phun Sương', 'Đánh một mục tiêu, tạo 1 Sĩ Khí.'],
  ['mu_suong_skill', 'Màn Sương', 'Gây sát thương nhẹ và làm chậm toàn bộ địch.'],
  ['mu_suong_passive', 'Lạnh Buốt', 'Đánh thêm sát thương lên địch đang bị chậm.'],
  ['khoan_tang_basic', 'Phóng Lao', 'Đánh một mục tiêu, tạo 1 Sĩ Khí.'],
  ['khoan_tang_skill', 'Lao Xuyên Giáp', 'Đánh xuyên che chắn và làm giảm DEF mục tiêu.'],
  ['khoan_tang_passive', 'Xuyên Tuyến', 'Đánh thêm sát thương lên địch ở tuyến sau.'],
  ['kep_neo_basic', 'Chém', 'Chém một mục tiêu.'],
  ['kep_neo_skill', 'Chém Bồi', 'Đòn mạnh lên một mục tiêu.'],
  ['tru_chan_basic', 'Húc Khiên', 'Húc một mục tiêu.'],
  ['tru_chan_skill', 'Dựng Khiên', 'Tự nhận khiên và thu hút đòn đơn.'],
  ['tru_chan_passive', 'Thùng Gỗ Sồi', 'Đứng tuyến trước: chịu ít sát thương hơn.'],
  ['bo_sac_sac', 'Rót Rượu Mạnh', 'Hồi máu cho đồng đội yếu nhất.'],
  ['sung_dinh_basic', 'Bắn Tỉa', 'Bắn xuyên che chắn.'],
  ['sung_dinh_skill', 'Đạn Xuyên Giáp', 'Bắn xuyên che chắn, làm giảm DEF.'],
  ['cau_kep', 'Vuốt Sắt', 'Đòn đơn của boss.'],
  ['cau_quat_xich', 'Quật Xích', 'Quét cả một hàng.'],
  ['cau_truc_basic', 'Đấm Sắt', 'Đòn thường của boss.'],
  ['cau_truc_passive', 'Say Máu', 'Giảm sát thương nhận khi Gã Rót Rượu còn sống.'],
  ['day_leo_basic', 'Quất Xúc Tu', 'Có thể gây Trúng Độc.'],
  ['day_leo_skill', 'Quấn Độc', 'Gây sát thương và Trúng Độc.'],
  ['bau_bao_tu_basic', 'Phun Cát', 'Đòn nhẹ.'],
  ['bau_bao_tu_skill', 'Nhả Nhựa Lành', 'Hồi dần cho cả đội địch.'],
  ['ong_tho_basic', 'Đâm', 'Có thể đánh dấu mục tiêu.'],
  ['ong_tho_skill', 'Đâm Điểm Mặt', 'Xuyên che chắn và đánh dấu.'],
  ['tuong_re_basic', 'Thúc Gai', 'Đòn nhẹ.'],
  ['tuong_re_passive', 'Dựng Tường', 'Đầu vòng đứng tuyến trước: thu hút đòn đơn.'],
  ['mam_non_basic', 'Kẹp', 'Đòn nhẹ.'],
  ['mam_non_passive', 'Đánh Hơi Độc', 'Đánh mạnh hơn lên mục tiêu đang Trúng Độc.'],
  ['tim_gai', 'Gai Độc', 'Xuyên che chắn, gây Trúng Độc.'],
  ['tim_nay_mam', 'Gọi Bầy Cua', 'Triệu hồi Cua Con.'],
  ['tim_hut_nhua', 'Hút Triều', 'Đánh cả đội và tự hồi máu.'],
  ['tim_re_basic', 'Quất Nhánh', 'Đòn thường của boss.'],
  ['tim_re_passive', 'Rạn Nuôi', 'Cuối vòng hồi máu nếu Tường San Hô còn sống.'],
  ['tu_phong_basic', 'Bắn Pháo', 'Đòn nhẹ.'],
  ['tu_phong_skill', 'Loạt Ngang Mạn', 'Đánh cả một hàng.'],
  ['may_ham_basic', 'Quăng Lưới', 'Có thể làm chậm.'],
  ['may_ham_skill', 'Lưới Nhụt Chí', 'Xuyên che chắn, làm chậm và rút 1 Sĩ Khí của ta.'],
  ['linh_vanh_dai_basic', 'Đâm Giáo', 'Đòn thường.'],
  ['linh_vanh_dai_skill', 'Xung Kích', 'Đòn mạnh và tăng ATK bản thân.'],
  ['linh_vanh_dai_passive', 'Săn Kẻ Yếu', 'Đánh mạnh hơn lên mục tiêu yếu máu.'],
  ['coc_xung', 'Tia Sét Nhỏ', 'Phóng tia sét nhẹ.'],
  ['bao_ho_quang', 'Roi Sét', 'Xuyên che chắn, làm chậm.'],
  ['bao_quet', 'Sét Dọc Boong', 'Dẫn qua một Cột Thu Lôi để giáng cả cột. Hạ cột thì đòn hụt.'],
  ['bao_tai_lap', 'Dựng Cột Thu Lôi', 'Dựng thêm một Cột Thu Lôi.'],
  ['bao_vanh_dai_basic', 'Chưởng Gió', 'Đòn thường của boss.'],
  ['bao_vanh_dai_passive', 'Mắt Bão', 'Giảm sát thương nhận khi còn Cột Thu Lôi.'],
], ['name', 'desc']);

put('enemy', [
  ['kep_neo', 'Lâu La Móc Sắt', 'Lính cận chiến của băng cướp cảng, vung móc chém thẳng vào mục tiêu.'],
  ['tru_chan', 'Gã Khiên Thùng', 'Gã vác khiên thùng, dựng khiên và hút đòn.'],
  ['bo_sac', 'Gã Rót Rượu', 'Đứng sau, rót rượu mạnh hồi máu cho đồng bọn yếu nhất.'],
  ['sung_dinh', 'Xạ Thủ Súng Kíp', 'Bắn xuyên tuyến, tìm mục tiêu mỏng giáp.'],
  ['cau_truc', 'Thuyền Trưởng Hàm Sắt', 'Boss vùng 1. Vuốt sắt hai lần rồi quật xích quét cả một hàng.', 'Vuốt, vuốt, rồi quật xích quét một hàng. Ý định hiện trước một lượt.', 'Hạ Gã Rót Rượu trước để bỏ lớp giảm sát thương, rồi dồn đòn vào Thuyền Trưởng Hàm Sắt. Pháo Dọc của Nòng Đôi trúng cả hai.'],
  ['day_leo', 'Sứa Lửa', 'Sinh vật rạn nhiều xúc tu, gây Trúng Độc.'],
  ['bau_bao_tu', 'Hải Quỳ Mẹ', 'Hồi dần cho đồng bọn.'],
  ['ong_tho', 'Cá Chuồn Gai', 'Nhanh, chuyên đánh dấu.'],
  ['tuong_re', 'Tường San Hô', 'Tường chắn thu hút đòn.'],
  ['mam_non', 'Cua Con', 'Đơn vị nhỏ được gọi tới.'],
  ['tim_re', 'Mẫu Hậu San Hô', 'Boss vùng 2. Gây Trúng Độc, gọi bầy cua, hút triều.', 'Gai độc, gọi bầy cua, rồi hút triều cả đội.', 'Hạ Tường San Hô để Mẫu Hậu ngừng tự hồi; dọn cua con trước khi chúng đông lên. Mắt Hải Âu Đánh Dấu rồi dồn sát thương; Lang Rong gỡ Trúng Độc.'],
  ['tu_phong', 'Pháo Thủ Loạt', 'Nã pháo theo hàng.'],
  ['may_ham', 'Kẻ Thả Lưới', 'Làm chậm và rút Sĩ Khí.'],
  ['linh_vanh_dai', 'Vệ Binh Sấm', 'Tinh nhuệ, đánh mạnh vào mục tiêu yếu.'],
  ['coc_phat_xung', 'Cột Thu Lôi', 'Cột dẫn sét cho boss.'],
  ['bao_vanh_dai', 'Đô Đốc Bão', 'Boss vùng 3. Giáng sét dọc boong qua Cột Thu Lôi.', 'Roi sét, sét dọc boong qua cột, rồi dựng thêm cột. Vùng cảnh báo hiện trước.', 'Hạ đúng cột đang dẫn trước lượt của hắn: đòn hụt và Đô Đốc bị giảm DEF. Mù Sương làm hắn chậm lại, hoặc dựng khiên cho cột bị nhắm.'],
  ['may_phat', 'Đèn Hiệu', 'Vật cần giữ, không tự hành động.'],
], ['name', 'desc', 'pattern', 'counter']);

put('zone', [
  ['ben_day_neo', 'Vịnh Neo Gãy', 'Băng cướp cảng Móc Sắt chiếm vịnh, xích neo giăng kín lối vào.', 'Thuyền Trưởng Hàm Sắt đã gục. Ngọn đèn Vịnh Neo Gãy bừng sáng.'],
  ['vuon_noi', 'Rừng San Hô Nổi', 'Rạn san hô trồi lên mặt nước, đầy sinh vật độc.', 'Mẫu Hậu San Hô lặng đi. Rừng San Hô Nổi sáng lên từng ngọn đèn.'],
  ['vanh_dai', 'Vành Đai Bão', 'Hạm đội Sấm vây kín vùng biển, sét giáng không ngừng.', 'Đô Đốc Bão tan theo gió. Vành Đai Bão trời quang trở lại.'],
], ['name', 'intro', 'outro']);

put('mechanic', [
  ['cover', 'Che Chắn Tuyến Trước', 'Đơn vị tuyến sau được che khi còn đồng đội cùng cột đứng trước.'],
  ['shield_taunt', 'Khiên và Che Chắn', 'Khiên đỡ sát thương trước HP; Che Chắn buộc đòn đơn nhắm vào chủ nhân.'],
  ['corrode', 'Trúng Độc', 'Cuối mỗi vòng mục tiêu mất máu, đi xuyên qua khiên như thường.'],
  ['summon', 'Gọi Viện', 'Một số địch gọi thêm đơn vị vào ô trống.'],
  ['mark', 'Đánh Dấu', 'Đơn vị bị đánh dấu chịu thêm sát thương và mất che chắn.'],
  ['slow', 'Giảm Tốc', 'SPD giảm, có tác dụng từ vòng sau.'],
  ['telegraph', 'Báo Trước', 'Boss công bố đòn sắp tới cùng vùng ảnh hưởng.'],
  ['row_attack', 'Đòn Cả Hàng', 'Một số đòn quét cả hàng trước hoặc sau.'],
], ['name', 'desc']);

put('stage', [
  ['z1s1', 'Cầu Cảng Đầu Tiên', 'Ba Lâu La Móc Sắt chắn lối. Một đơn vị đứng sau được che: hạ đồng bọn trước nó rồi mới nhắm tới.'],
  ['z1s2', 'Hàng Rào Thùng Gỗ', 'Hai đợt địch, đợt sau có Gã Khiên Thùng hút đòn.'],
  ['z1s3', 'Quán Rượu Ven Cầu', 'Gã Rót Rượu hồi máu phía sau. Ưu tiên hạ chúng.'],
  ['z1s4', 'Sào Huyệt Hàm Sắt', 'Boss vuốt hai lần rồi quật cả hàng. Hạ Gã Rót Rượu trước.'],
  ['z2s1', 'Bãi Sứa', 'Sứa Lửa gây Trúng Độc. Mang theo người hồi máu.'],
  ['z2s2', 'Rạn Dày', 'Tường San Hô hút đòn. Dùng đòn xuyên che chắn.'],
  ['z2s3', 'Hang Cá Chuồn', 'Cua Con đông đúc; đòn cột rất hiệu quả.'],
  ['z2s4', 'Ngai San Hô', 'Boss gọi bầy cua và hút triều. Hạ Tường San Hô để chặn hồi máu.'],
  ['z3s1', 'Dàn Pháo Mạn', 'Pháo Thủ Loạt nã theo hàng. Dàn đội hình hợp lý.'],
  ['z3s2', 'Hàng Cột Thu Lôi', 'Cột Thu Lôi dẫn sét. Hạ cột sớm.'],
  ['z3s3', 'Vòng Vây Lưới', 'Địch làm chậm và rút Sĩ Khí. Giữ nhịp Sĩ Khí của bạn.'],
  ['z3s4', 'Mắt Bão', 'Boss giáng sét dọc boong qua cột. Hạ cột đang dẫn để làm hụt đòn.'],
], ['name', 'briefing']);

for (const [k, v] of [['swarm', 'Bầy Đàn'], ['bulwark', 'Tường Khiên'], ['sustain', 'Tiếp Rượu'], ['corrosion', 'Nọc Độc'], ['thicket', 'Rạn Dày'],
  ['hive', 'Đàn Cá'], ['battery', 'Dàn Pháo'], ['relay', 'Cột Sét'], ['lockdown', 'Giăng Lưới']]) out[`archetype.${k}`] = v;

put('contract', [
  ['hd_diem_neo', 'Giấy Chiêu Mộ Mỏ Neo', 'Chiêu mộ người giữ neo vào băng Sóng Bạc.'],
  ['hd_mu_suong', 'Giấy Chiêu Mộ Mù Sương', 'Chiêu mộ người gọi sương, làm chậm cả băng đối thủ.'],
], ['name', 'desc']);

put('challenge', [
  ['tt_song_sot_1', 'Sống Sót Ở Vịnh', 'Cầm cự trước bầy lâu la của vịnh.', 'Sống sót 5 vòng.'],
  ['tt_song_sot_2', 'Sống Sót Giữa Rạn', 'Cầm cự giữa xúc tu và san hô.', 'Sống sót 6 vòng.'],
  ['tt_bao_ve_1', 'Giữ Đèn Hiệu Ở Vịnh', 'Bảo vệ Đèn Hiệu khỏi lâu la của vịnh.', 'Đèn Hiệu bị phá là thua. Ô của Đèn Hiệu không đặt được nhân vật.'],
  ['tt_bao_ve_2', 'Giữ Đèn Hiệu Giữa Bão', 'Bảo vệ Đèn Hiệu trước vệ binh Sấm.', 'Đèn Hiệu bị phá là thua. Ô của Đèn Hiệu không đặt được nhân vật.'],
], ['name', 'desc', 'rule']);

put('bot', [
  ['bot_bua_ta', 'Băng Búa Tạ', 'Dồn sát thương cột và xuyên tuyến.'],
  ['bot_tuong_thanh', 'Băng Tường Thành', 'Khiên dày, chờ địch kiệt sức.'],
  ['bot_suong_mu', 'Băng Sương Mù', 'Đánh dấu rồi làm chậm, chơi theo khống chế.'],
  ['bot_xuyen_tang', 'Băng Lao Xuyên', 'Xuyên che chắn, nhắm thẳng vào tuyến sau.'],
], ['name', 'style']);

const stageHints: Record<string, [string, string]> = {
  z1s1: ['Đơn vị tuyến sau được che khi còn đồng đội cùng cột ở tuyến trước.', 'Hạ lính tuyến trước cùng cột để lộ đơn vị phía sau.'],
  z1s2: ['Gã Khiên Thùng hút mọi đòn đơn không xuyên che chắn.', 'Dùng đòn cột hoặc đợi Gã Khiên Thùng hết Che Chắn.'],
  z1s3: ['Gã Rót Rượu hồi máu cho đồng bọn yếu nhất mỗi lượt.', 'Hạ Gã Rót Rượu trước khi dồn vào lâu la.'],
  z1s4: ['Boss công bố ý định trước một lượt: xem vùng cảnh báo.', 'Gã Rót Rượu làm Thuyền Trưởng Hàm Sắt chịu ít sát thương; hạ hắn trước.'],
  z2s1: ['Trúng Độc trừ máu cuối vòng, xuyên khiên.', 'Mang người hồi máu và gỡ Trúng Độc.'],
  z2s2: ['Tường San Hô chặn đòn đơn; đòn xuyên và đòn cột đi qua được.', 'Dùng Lao Móc hoặc Mắt Hải Âu để đánh xuyên.'],
  z2s3: ['Cua Con đánh mạnh lên mục tiêu đang Trúng Độc.', 'Dùng đòn cột và dọn cua con sớm.'],
  z2s4: ['Mẫu Hậu San Hô gọi bầy cua và hút triều cả đội.', 'Hạ Tường San Hô để Mẫu Hậu ngừng tự hồi máu.'],
  z3s1: ['Pháo Thủ Loạt quét cả hàng: tránh dồn hết vào một hàng.', 'Giữ khiên cho tuyến trước.'],
  z3s2: ['Cột Thu Lôi dẫn sét: hạ cột làm đòn dẫn hụt.', 'Hạ cột trước khi đòn dẫn tới.'],
  z3s3: ['Kẻ Thả Lưới làm chậm và rút Sĩ Khí của bạn.', 'Dùng kỹ năng sớm, đừng để Sĩ Khí chạm trần.'],
  z3s4: ['Đô Đốc Bão giáng một cột qua Cột Thu Lôi: xem vùng cảnh báo và hạ cột đang dẫn.', 'Cột còn sống thì Đô Đốc chịu ít sát thương và đòn trúng; hạ cột trước.'],
  tt_song_sot_1: ['Chỉ cần sống sót đủ số vòng.', 'Giữ khiên và hồi máu, đừng đuổi theo địch.'],
  tt_song_sot_2: ['Sống sót qua Trúng Độc bằng hồi máu đều.', 'Gỡ Trúng Độc và giữ tuyến trước.'],
  tt_bao_ve_1: ['Địch ưu tiên Đèn Hiệu: che bằng Che Chắn.', 'Hạ kẻ bắn xuyên trước.'],
  tt_bao_ve_2: ['Vệ binh Sấm nhắm Đèn Hiệu đầu tiên.', 'Dùng làm chậm và khiên để giữ Đèn Hiệu.'],
  bot_bua_ta: ['Băng này dồn sát thương cột.', 'Dàn đội hình thưa theo cột.'],
  bot_tuong_thanh: ['Băng này chờ khiên đầy.', 'Dùng đòn xuyên và đánh dấu.'],
  bot_suong_mu: ['Băng này làm chậm cả đội.', 'Gỡ trạng thái xấu và đánh trước.'],
  bot_xuyen_tang: ['Băng này nhắm thẳng tuyến sau.', 'Giữ máu tuyến sau bằng khiên.'],
};
for (const [id, [a, b]] of Object.entries(stageHints)) { out[`hint.${id}.mechanic`] = a; out[`hint.${id}.defeat`] = b; }

// báo cáo trận
const rep: Record<string, string> = {
  'explain.victory.enemiesDefeated': 'Thắng sau {rounds} vòng: toàn bộ địch đã bị hạ.',
  'explain.victory.survived': 'Thắng: đội còn trụ vững sau {rounds} vòng.',
  'explain.victory.timeoutScore': 'Thắng theo điểm hết giờ: HP đội bạn {allyPct}% so với {enemyPct}%.',
  'explain.defeat.alliesDefeated': 'Thua sau {rounds} vòng: cả đội đã bị hạ.',
  'explain.defeat.deviceDestroyed': 'Thua: Đèn Hiệu cần bảo vệ đã bị phá.',
  'explain.defeat.timeoutScore': 'Thua theo điểm hết giờ: HP đội bạn {allyPct}% so với {enemyPct}%.',
  'explain.draw.timeoutScore': 'Hoà theo điểm hết giờ: hai bên cùng {allyPct}% HP.',
  'explain.defeat.forfeit': 'Bạn đã bỏ cuộc, không nhận thưởng.',
  'explain.unitsLost': 'Đội bạn mất {count} đơn vị trong trận.',
  'explain.energyWasted': 'Bạn đã lãng phí {wasted} Sĩ Khí do chạm trần.',
  'explain.fizzle': 'Bạn đã làm hụt {count} đòn dẫn của địch.',
  'hint.generic.energy': 'Dùng kỹ năng trước khi Sĩ Khí chạm trần 8.',
  'hint.generic.cover': 'Hạ đơn vị tuyến trước để lộ tuyến sau.',
};
Object.assign(out, rep);

// Bang Hội: dự phòng cho `content.json` (khoá `guildBoss.*`, `guildQuest.*`, `guildShop.*`, `guildEmblem.*` — Phụ lục A.1).
Object.assign(out, {
  'guildBoss.gb_ham_sat.name': 'Pháo Đài Hàm Sắt',
  'guildBoss.gb_ham_sat.desc': 'Chiến thuyền bọc thép của bọn cướp cảng, quăng móc xích quét cả một hàng.',
  'guildBoss.gb_san_ho.name': 'Rạn San Hô Mẹ',
  'guildBoss.gb_san_ho.desc': 'Rạn san hô sống đẻ ra cua con và hút nhựa sống của cả đội.',
  'guildBoss.gb_mat_bao.name': 'Mắt Bão Vành Đai',
  'guildBoss.gb_mat_bao.desc': 'Lõi bão phóng điện theo cột và dựng cột thu lôi giữa trận.',
  'guildQuest.q_campaign.name': 'Ra khơi chiến dịch',
  'guildQuest.q_campaign.desc': 'Thắng {target} trận chiến dịch trong ngày.',
  'guildQuest.q_arena.name': 'Giao hữu đấu trường',
  'guildQuest.q_arena.desc': 'Thắng {target} trận đấu trường trong ngày.',
  'guildQuest.q_challenge.name': 'Vượt thử thách',
  'guildQuest.q_challenge.desc': 'Vượt {target} thử thách trong ngày.',
  'guildQuest.q_donate.name': 'Góp quỹ bang',
  'guildQuest.q_donate.desc': 'Quyên góp cho bang {target} lần trong ngày.',
  'guildQuest.q_raid.name': 'Đánh boss bang',
  'guildQuest.q_raid.desc': 'Đánh boss bang {target} lần trong ngày.',
  'guildShop.shop_dv_s.name': 'Túi Đồng Vàng nhỏ',
  'guildShop.shop_dv_m.name': 'Rương Đồng Vàng',
  'guildShop.shop_hl_1.name': 'Một tờ Hải Lệnh',
  'guildShop.shop_dv_l.name': 'Két Đồng Vàng lớn',
  'guildShop.shop_hl_2.name': 'Hai tờ Hải Lệnh',
  'guildEmblem.neo.name': 'Mỏ neo',
  'guildEmblem.la_ban.name': 'La bàn',
  'guildEmblem.buom.name': 'Cánh buồm',
  'guildEmblem.hai_au.name': 'Hải âu',
  'guildEmblem.song.name': 'Ngọn sóng',
  'guildEmblem.sao_bien.name': 'Sao biển',
  'guildEmblem.ca_voi.name': 'Cá voi',
  'guildEmblem.hai_dang.name': 'Hải đăng',
  'guildEmblem.banh_lai.name': 'Bánh lái',
  'guildEmblem.bach_tuoc.name': 'Bạch tuộc',
  'guildEmblem.vo_oc.name': 'Vỏ ốc',
  'guildEmblem.mai_cheo.name': 'Mái chèo bắt chéo',
});

export const MOCK_STRINGS: Record<string, string> = out;
export function registerMockStrings(): void { registerFallbackStrings(out); }

> Lưu ý: Báo cáo này thuộc phiên bản cũ (3 vùng mô phỏng trên nền SVG, ngưỡng mặc định 28,5 mm, 86.400 hàng), ghi nhận trước đợt chuyển sang bản đồ Hà Nội ngày 27/12/2026.

# NgậpMap | Báo cáo nâng cấp và kiểm định trước bảo vệ

**Phạm vi 1B – 2C – 3B** · Demo ngoại tuyến trên localhost · Dữ liệu và tọa độ mô phỏng

## Kết luận cho hội đồng

Bản trình diễn tái hiện được sáu cảnh của kịch bản 1, seed 30. Phút 9 cảnh báo, phút 16 đổi tuyến và phút 24 ghi nhận ngập. Khoảng báo trước 15 phút thuộc về trận minh họa đã chọn. Chưa có cơ sở suy rộng ra mọi trận hoặc sử dụng để hướng dẫn giao thông thực tế.

Ở kịch bản cơ bản, M1 đạt F1 theo từng phút cao nhất trong ba mô hình, 45,83%. Khi so trên những lượt mà cả ba chiến lược đều chọn được đường, **chưa thấy NgậpMap giảm tỷ lệ gặp ngập so với tuyến nhanh nhất trên toàn bộ mẫu**. Đây là kết quả cần nêu khi trả lời RQ3.

## Các đợt thực hiện

| Đợt | Thay đổi | Bằng chứng |
|---|---|---|
| 1. Bảo vệ demo | Khóa chính xác 6 mốc trong kiểm thử. Ghi rõ chấm theo vùng–trận, sửa cảnh 5 thành “Mưa tạm tạnh, nước còn”. Khóa Phát khi nạp dữ liệu hoặc gửi phản ánh. | 22 ca Python ở bản nền. 7 ca replay qua sau thêm kiểm tra mốc. Playwright tái hiện lỗi nút Phát trước khi sửa, qua sau sửa. |
| 2. Màn hình thấp | Bỏ chiều cao tối thiểu gây che nút. Điện thoại ngang có điều hướng trên đầu và bảng bên phải. Header nhỏ vẫn ghi dữ liệu mô phỏng. Bảng hẹp sử dụng bàn phím được. | Tái hiện trên 320×568, 667×375 và 844×390. Sửa tiếp ô chọn 18 px và vùng cuộn thiếu focus do vòng đầu phát hiện. |
| 3. Trực quan | Tách chú giải khỏi vị trí mốc, hiển thị tuyến đề xuất trước, tuyến bị loại nét đứt đỏ. Vạch ngập theo cấu hình, thêm cm, mô tả văn bản và nhãn tỷ lệ khi đủ chỗ. | Đối chiếu ảnh, thao tác zoom, bảng kéo, tuyến và bàn phím. Không đổi thứ tự tuyến của API. |
| 4. Độ tin cậy | Seed đã nhập hợp lệ được dùng khi đổi kịch bản. SQLite OperationalError trả 503. Đóng kết nối kể cả khi khởi tạo bảng lỗi. Chặn ngưỡng không hữu hạn hoặc không dương trước phép chia. | 5 ca biên mới từng thất bại, sau sửa đạt 27/27 trong test_demo.py, gồm lỗi đọc/ghi và thử lại. |
| 5. Thực nghiệm | Thêm study.py và test_study.py. Bảng kiểm định tải từ static/study.json khi mở. Bổ sung thử lại, đồng bộ theo kịch bản. | 31/31 ca sản phẩm. Thêm 5 ca của bộ audit, tổng 36/36. Có một cảnh báo deprecation của Starlette/AnyIO. |

Ca test_risk_zero_theta_edge_case thuộc bộ audit cũ từng yêu cầu tái tạo inf/NaN. Đã đổi sang kiểm tra ValueError trước phép chia, giữ nguyên đầu vào. Bản cũ lưu tại work/v2baseline/test_audit_independent.py.orig trong thư mục phát triển. Báo cáo và bằng chứng audit cũ được giữ riêng. Không có thay đổi thuật toán học ngưỡng BUG-07, công thức dự báo, trạng thái, trọng số, chọn tuyến hoặc tham số mô phỏng. Năm tệp results/ và reports.sqlite có SHA-256 trùng trước và sau kiểm tra.

## Thực nghiệm B2

Mỗi kịch bản có 10 seed từ 0 đến 9. Từng seed dùng 20 trận học rồi 80 trận kiểm tra. M0 dùng hồ sơ chung, M1 dùng hồ sơ từng vùng cố định, M2 cập nhật sau khi chấm từng trận. Dùng mưa đo, không cấp mưa thật tương lai vào dự báo. Sáu kịch bản có tổng cộng 4.800 trường hợp trận kiểm tra. Nhiều kịch bản dùng chung chuỗi mưa, không coi các mẫu này độc lập.

Với thời điểm bắt đầu ngập đầu tiên T, phút t là dương tính khi t < T ≤ t+15. Chỉ chấm trước T, hoặc toàn chuỗi nếu không có ngập. Ngưỡng sự thật là 10 cm. Cảnh báo được xác định từ chỉ số dự báo lớn nhất trong 15 phút. B2 đo mô hình mưa trước bước kiểm tra chất lượng dữ liệu nước của giao diện. Mưa thiếu ngay tại t được tính là không phát cảnh báo mới. Không lấy kết quả của một cảnh báo đầu tiên để đại diện cho toàn bộ chuỗi.

| Kịch bản | M0 F1 | M1 F1 | M2 F1 | M1 precision | M1 recall |
|---|---:|---:|---:|---:|---:|
| 1. Cơ bản | 42,84% | 45,83% | 42,15% | 31,54% | 84,82% |
| 2. Cùng đặc tính | 43,82% | 42,65% | 39,86% | 28,77% | 86,92% |
| 3. Nước dâng trễ | 28,05% | 30,42% | 29,67% | 19,13% | 84,73% |
| 4. Mưa thay đổi | 37,65% | 43,04% | 41,03% | 30,59% | 73,56% |
| 5. Thoát nước kém dần | 57,23% | 58,14% | 55,45% | 49,93% | 70,10% |
| 6. Nhiễu, mất tín hiệu | 34,78% | 38,18% | 35,15% | 24,93% | 84,33% |

Precision = TP / (TP + FP), recall = TP / (TP + FN), F1 = 2TP / (2TP + FP + FN). Tính trên từng seed rồi lấy trung bình. 54 giá trị đối chiếu với audit độc lập trùng đến bốn chữ số thập phân trên thang 0–1. Bỏ các phút cuối thiếu cả cửa sổ quan sát 15 phút cho kết quả giống nhau trên mẫu này. Xem 360 hàng trong **docs/study/b2.csv** với full_window bằng 0 và 1.

Ở kịch bản 1, bảng theo trận ghi nhận recall M1 xấp xỉ 99,9%. Trong 812 ca đúng của M1 theo trận, 695 ca báo trước hơn 15 phút. Một cảnh báo sớm vẫn có thể tiếp tục trong cửa sổ đúng. Không trừ trực tiếp 695 ca để suy ra kết quả từng phút.

## RQ3 | Chọn tuyến tại thời điểm đi ngay

Mỗi trận lấy các phút 0, 5, 10… đến khi vẫn quan sát được đầy đủ thời điểm xe tới cả ba vùng, lần lượt sau 6, 9 và 11 phút. Các phút giữa hai lần chọn vẫn cập nhật trạng thái ngập. Không dùng phản ánh cộng đồng và không tối ưu thời gian chờ. Tất cả kỹ thuật cùng xuất phát ngay, W = 0. Chỉ sau khi chốt tuyến mới tra độ sâu thật tại phút xe đi qua. Thiếu mưa hoặc nước có thể làm NgậpMap từ chối một tuyến. Phương án B chỉ xét trạng thái đang ngập, kể cả khi một số đo bị thiếu.

| Cách chọn | Đề xuất trên 248.053 lượt | Gặp ngập / có đề xuất | Không đề xuất | Thời gian đi | Phút đi vòng | Gặp ngập trên 224.662 lượt chung |
|---|---:|---:|---:|---:|---:|---:|
| A. Nhanh nhất | 248.053 | 17.837 · 7,191% | 0% | 13,000 | 0 | 2.851 · 1,269% |
| B. Tránh vùng đang ngập | 225.136 | 2.889 · 1,283% | 9,239% | 13,019 | 0,019 | 2.855 · 1,271% |
| C. NgậpMap, hồ sơ M1 | 224.662 | 2.912 · 1,296% | 9,430% | 13,150 | 0,150 | 2.912 · 1,296% |

Bảng trên gộp theo số lượt của cả sáu kịch bản. Web hiển thị trung bình 10 seed trong từng kịch bản. Các trận dài có nhiều lần xuất phát hơn và nhiều phút khô sau mưa. Lượt không có đề xuất được tách riêng, không tính là tránh ngập thành công.

| Tỷ lệ gặp ngập cùng lượt, trung bình 10 seed | A | B | C |
|---|---:|---:|---:|
| KB1 | 1,218% | 1,218% | 1,259% |
| KB2 | 1,481% | 1,484% | 1,408% |
| KB3 | 0,565% | 0,565% | 0,608% |
| KB4 | 1,295% | 1,295% | 1,309% |
| KB5 | 2,373% | 2,373% | 2,408% |
| KB6 | 0,804% | 0,813% | 0,905% |

NgậpMap gặp thêm 61 lần ngập so với A trên cùng mẫu, chênh khoảng 0,027 điểm phần trăm. Chỉ ở KB2 tỷ lệ trung bình của C thấp hơn cả A và B. Các lượt trong cùng trận có tương quan. Chưa kiểm định ý nghĩa thống kê và chưa thử trên đường thực. Xem 180 hàng theo seed trong **docs/study/rq3.csv**.

## Kiểm tra trình duyệt

Máy Windows, Python 3.10.11, NumPy 2.2.6, Chrome 159.0.8154.113, Playwright Core 1.66.1, axe-core 4.14.1. Máy chủ thử riêng ở 127.0.0.1:8031 với work/review-test.sqlite. Các phép đo phản ánh lần chạy cục bộ.

| Kích thước | Bản đồ sẵn sàng | Số trạng thái quét axe chính | Điều khiển khác nhau được kiểm tra |
|---|---:|---:|---:|
| 320×568 | 432 ms | 6 | 37 |
| 375×812 | 536 ms | 6 | 37 |
| 667×375 | 256 ms | 6 | 37 |
| 768×1024 | 307 ms | 6 | 37 |
| 844×390 | 281 ms | 6 | 37 |
| 1366×768 | 227 ms | 4 | 36 |
| 1440×900 | 296 ms | 4 | 36 |

- Ghi nhận thời điểm nền SVG, 3 điểm và 3 vùng sẵn sàng qua requestAnimationFrame. 38 trạng thái chính và 4 lượt mở bảng nghiên cứu không phát hiện vi phạm axe. Không tràn ngang trang hoặc phát hiện vùng điều khiển dưới 44×44 px trong phạm vi kiểm tra. Đã kiểm tra nút bằng tọa độ sau khi cuộn tới. Tương phản thấp nhất trong 622 mẫu chữ DOM là 5,726:1. Chưa kiểm tra thủ công bằng NVDA hoặc điện thoại thật.
- Playwright đã thử tua, phát, chuyển màn hình, thao tác nhanh, gửi trùng, gửi lại, cách ly phiên, chọn tuyến, tạm dừng, tiếp tục bằng bước sau, thoát, tải lại, lỗi 503, thiếu kết quả, mất mạng và chặn nền. Thử chuyển kịch bản bảng B2/RQ3 và tải lại khi lỗi. Bộ kiểm thử bàn phím kiểm tra focus ở 375, 768 và 1440 px.
- Phát 60× qua ba tab ở ba kích thước chuẩn. Mỗi lượt tải có ba yêu cầu API cho cấu hình, kết quả và replay. Không có yêu cầu theo từng phút hoặc long task từ 50 ms trong các cửa sổ đo ngắn. Tệp docs/60x.json ghi lại số liệu.
- Phát bản đồ 60× trong 301 giây ở 1440×900, đến phút 300. Không có lỗi console hoặc lỗi trang. Một long task 81 ms. Heap JS sau thu gom rác dao động từ 2,996 đến 3,353 MiB và kết thúc ở 3,294 MiB. Số phần tử ổn định ở 234 từ giây 120. Chưa thấy tăng liên tục trong cửa sổ này. Bài chạy dài bắt đầu trước khi bổ sung bảng nghiên cứu tải riêng trong tab Mô phỏng. Xem docs/stability.json.
- Demo tự chạy lần đầu trong 90,423 giây. Sáu phút 5, 9, 16, 24, 27 và 138 khớp với kiểm thử. Lần xác nhận cuối chạy 90,188 giây, lưu ở docs/demo.log. Ảnh cuối trong docs/screenshots/ và số liệu chi tiết trong docs/screenshots/audit.json.

## Cách trình bày và tái tạo

1. Chạy web bằng lệnh trong README.md, mở Xem demo. Nêu rõ đây là trận mô phỏng được chọn để minh họa.
2. Vào Mô phỏng, kéo xuống dưới bảng theo trận, mở Kiểm định 15 phút và hiệu quả chọn tuyến. Giải thích mẫu số, tỷ lệ bỏ qua và kết quả cùng lượt.
3. Để thử lại, chạy pytest trong môi trường dự án rồi dùng các lệnh Playwright ở README.md. Chạy study.py khi muốn tái tạo riêng B2 và RQ3. Không cần chạy experiment.py để mở web.

**Phạm vi giữ nguyên.** Mưa bằng 0 ở đầu mô phỏng, ngưỡng chỉ xét các đỉnh quan sát được, W = 0, không dọn DB tự động. Có thể còn viền trung tính quanh bản đồ do giữ đủ hai đầu tuyến. Đồ án chưa được kiểm định cho máy chủ công cộng hay dẫn đường ngoài đời.

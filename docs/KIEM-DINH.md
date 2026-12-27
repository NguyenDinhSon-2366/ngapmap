> Lưu ý: Biên bản kiểm định này thuộc phiên bản cũ (3 vùng mô phỏng trên nền SVG, hệ tọa độ CRS.Simple), ghi nhận trước đợt chuyển sang bản đồ Hà Nội ngày 27/12/2026.

# NgậpMap • Biên bản kiểm định bản trình diễn

Thử với Python 3.10.11, Playwright Core 1.66.1, Chrome 159.0.8154.113 chạy không cửa sổ trên Windows và axe-core 4.14.1. Máy chủ cục bộ ở 127.0.0.1:8000. Mọi tình huống ngập là mô phỏng.

## Trước khi sửa

Đã chụp ba màn hình trên hai kích thước. Ảnh đối chiếu ở before/. Bản cũ gọi API và dựng lại lớp điểm mỗi phút, thiếu gợi ý tuyến ngay trên bản đồ, thiếu mốc nước 10 cm và có nút nhỏ hơn 44 px. Thanh thời gian trên màn hình hẹp đè lên biểu đồ hoặc phần phản ánh.

## Tính đúng đắn

- 22 kiểm thử pytest thành công. Có một cảnh báo ngừng hỗ trợ từ Starlette TestClient về bí danh của AnyIO. Không có kiểm thử bị bỏ qua.
- Đối chiếu 2.653 khung của bản tải cả trận với cách tính từng phút ở bản trước, gồm seed 0 của 6 kịch bản và kịch bản 1 seed 30. Các trường vùng và kết quả chọn tuyến trùng nhau. Không có phản ánh trong phép đối chiếu này.
- Đã sửa nhãn xu hướng dùng nhầm mực nước cuối trận. Kiểm thử theo từng kịch bản so sánh trạng thái và tuyến của khung t với tính toán chỉ từ số đo tới t. Kiểm thử công thức riêng thay đổi mưa tương lai rồi kiểm tra kết quả quá khứ.
- Playwright thử phát, tua, làm lại, mốc sự kiện, đổi kịch bản nhanh, tải lại sau đổi seed, mở bảng bằng thao tác kéo và phím, chọn tuyến, gửi trùng và thử lại khi lỗi. Hai tab độc lập trên cùng hồ sơ Chrome không nhận phản ánh của nhau.
- Giả lập HTTP 503, mất kết nối, chặn SVG bản đồ và bảng thí nghiệm rỗng. Kiểm tra thông báo và khôi phục qua nút thử lại. Khi mất nền, ba điểm và ba đường có viền vẫn hiển thị. Những lỗi tải tài nguyên được cố ý tạo trong bài thử này được tách khỏi phép đo console khi phát bình thường.

## Trình diễn

Bản chạy tự động mất 90,186 giây kể từ khi thấy cảnh 1 đến trạng thái phát lại. Tệp demo.log ghi sáu mốc. Thử tạm dừng, bước sau và thoát riêng trên cả ba kích thước. Hệ thống dùng thời gian tạm tạnh ở phút 27. Đây là khoảng khô giữa hai đợt mưa. Thời gian báo trước 15 phút chỉ thuộc trận đã chọn.

## Giao diện và tốc độ

| Kích thước CSS | Bản đồ sẵn sàng | Trạng thái quét axe | Số mục điều khiển phân biệt đã kiểm tra |
|---|---:|---:|---:|
| 375 × 812 | 500 ms | 6 | 36 |
| 768 × 1024 | 205 ms | 6 | 36 |
| 1440 × 900 | 232 ms | 4 | 35 |

Đo một lần mỗi kích thước trong ngữ cảnh trình duyệt mới, từ đầu điều hướng đến khung kế sau khi nền SVG tải và ba điểm, ba vùng đã có trong DOM. Đây là số đo của lần chạy, không phải phân vị thời gian phản hồi của nhiều máy.

Đã xem lại ảnh theo từng kích thước qua hai vòng sửa và chụp bản cuối. Sửa nhãn đọc tên điểm ngập, giảm khoảng trống khi chọn tuyến, đưa chú giải nước vào vùng nhìn của điện thoại, thêm chữ mô tả nguy cơ trên điểm và ẩn các điều khiển bản đồ phía dưới khi bảng mở. Thư mục screenshots/ có 19 ảnh và audit.json. Có thể cuộn trong bảng thông tin và màn hình mô phỏng để xem phần còn lại.

Không ghi nhận tràn ngang hoặc lỗi axe trong 16 trạng thái. Kiểm tra kích thước tối thiểu 44 × 44 px và phần tử nhận tương tác ở tâm mỗi điều khiển sau khi cuộn tới nó. Đã thử Tab điều hướng bằng phím, Enter, Space, phím mũi tên, Home và Escape. Tỷ lệ tương phản nhỏ nhất trong 613 mẫu chữ HTML với nền đặc là 5,726:1. Phép đo mẫu không tính nút vô hiệu, chữ trong ảnh và canvas. Chưa thử với trình đọc màn hình hoặc điện thoại vật lý.

## Phát liên tục

Tệp 60x.json ghi bài thử 60x đi qua cả ba màn hình ở ba kích thước. Chỉ có ba yêu cầu API ban đầu cho cấu hình, kết quả và trận mô phỏng. Không có yêu cầu mới theo từng phút. Không ghi nhận lỗi trang, lỗi console hoặc tác vụ từ 50 ms trong phép thử này.


Bản đồ 1440 × 900 chạy liên tục 300 giây ở 60x, đi từ phút 0 tới 300. Không có lỗi console hoặc ngoại lệ trang. Không ghi nhận longtask từ 50 ms, do đó không ghi nhận tác vụ vượt 100 ms. Sau ba yêu cầu khởi tạo, trình duyệt không gọi thêm API.

| Giây | Heap JavaScript sau thu gom rác (MiB) | Số phần tử HTML/SVG |
|---|---:|---:|
| 0 | 3,012 | 224 |
| 30 | 3,325 | 226 |
| 120 | 3,324 | 232 |
| 240 | 3,346 | 232 |
| 270 | 3,287 | 232 |
| 300 | 3,286 | 232 |

Số phần tử tăng khi mở các mốc thời gian và ổn định sau 120 giây. Heap đạt đỉnh 3,346 MiB trong các mẫu 30 giây rồi giảm. Không thấy xu hướng tăng liên tục trong khoảng quan sát. Dữ liệu gốc ở stability.json. Đo này không bao gồm bộ nhớ riêng của GPU hoặc toàn tiến trình Chrome.

Một lần thử trước đó bị dừng ở phút 0 do thời gian khung đầu sớm hơn thời điểm bấm phát. Đã chặn bước âm và kiểm tra bằng work/clock.cjs trước lần chạy trên. Chưa kiểm định sử dụng trong thời gian dài hơn 5 phút hoặc với dữ liệu thật.

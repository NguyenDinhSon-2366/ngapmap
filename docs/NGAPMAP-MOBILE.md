# NgậpMap trên điện thoại khi trời mưa ở Hà Nội

## Cập nhật sau nâng cấp Mobile-First

### U1–U8, manifest tối giản và sửa lỗi Nhóm A · 31/12/2026

- **Mở bản đồ.** Ứng dụng đặt tâm bản đồ trước khi gọi `/api/settings`, kể cả khi `live=false` hoặc mở `/?demo=1`. Khung Hiện tại không phải chờ cấu hình.
- **Chọn phố.** Ô `#street` gợi ý khi gõ và ghi `gần <quận/huyện>` cho đường trùng tên. Nhấn `Escape`, chạm hoặc kéo bản đồ sẽ đóng danh sách. Kết quả tìm kiếm trả muộn không mở lại gợi ý. Phản hồi GPS hoặc dữ liệu của phố cũ không ghi đè phố vừa chọn.
- **Đọc mưa.** Khi quay lại tab ở Bản đồ → Hiện tại, mưa tự làm mới nếu lần cập nhật trước đã quá 15 phút. Dự báo và biểu đồ bỏ các giờ đã qua và ghi đúng số giờ còn lại. `browserWeather()` và `weather.py` cho phép giờ nguồn đi trước tối đa **5 phút** (`SOURCE_SKEW` trên máy chủ).
- **Tìm tuyến.** Khi đủ hai tọa độ, ứng dụng không chờ `duong.json`. Nhãn A chỉ điểm đi, B chỉ điểm đến. Chú thích tuyến dùng chữ **14 px**. Dùng **⇄ Đảo A–B** để đổi chiều hoặc **Mở Google Maps (xe máy)** để chuyển hai điểm sang Google Maps.
- **Ghim lịch sử trên tuyến toàn Hà Nội.** Ứng dụng đối chiếu tên đường không phân biệt dấu và hoa thường. Chỉ đường có ghi nhận và có đúng một vị trí trong `static/duong.json` mới có ghim tím gần đúng. Nếu danh mục tải muộn, ứng dụng vẽ lại ghim trên tuyến đang chọn mà không đổi khung nhìn. Với đường nhiều nhánh, thẻ tuyến chỉ hiện cảnh báo bằng chữ và nút xem nguồn để tránh ghim sai nhánh.
- **Tương thích.** Trang khai báo `static/manifest.json` tối giản và dùng `?v=20261231` cho CSS/JS chính. Trình duyệt cũ có `100vh`, lớp CSS dự phòng cho `:has()` và cách mở hộp thoại khi thiếu `showModal()`.

### Điều hướng trên màn hình 360–430 px

- Phiên mới mở **Hiện tại** với mưa Open-Meteo và lịch sử báo chí. Không hiện độ sâu (cm), thanh phút hay lời khuyên mô phỏng. Thanh dưới có **Bản đồ | Tìm tuyến | Học thuật**. Từ **Học thuật**, chọn một trong hai tab còn lại sẽ khôi phục **Hiện tại**.
- Thanh trên gồm **NgậpMap | ⓘ | Demo 90s**. Nút **ⓘ** (44×44 px) mở **Dữ liệu và nguồn**. URL `/?demo=1` ưu tiên demo 90 giây bất kể phiên cũ. [exitStory()](../static/app.js#L512) xử lý được cả trường hợp chưa tải `replay` trước khi vào demo.
- **Tìm tuyến** mở thẳng **Toàn Hà Nội**. Nút **Tìm tuyến ô tô** ghim cuối bảng, không cần cuộn. Chiều cao tối thiểu là **52 px** trên [desktop](../static/style.css#L224) và [màn hình ≤ 920 px](../static/style.css#L327) (`.cityRouting #findRoute`). [Dưới 380 px](../static/style.css#L337), `.zoom` xếp lưới 2×2 và **Xem mưa vùng này** căn trái để tránh che nút.

### Tra cứu mưa và lịch sử

- Kéo bản đồ không gọi Open-Meteo. Khi tâm bản đồ cách vị trí đang xem mưa **từ 500 m**, nút **Xem mưa vùng này** xuất hiện. Mưa 15 phút và 1 giờ vừa qua hiển thị riêng. Nhãn cường độ tham khảo dùng tổng mưa 1 giờ của Open-Meteo, không nhân lượng mưa 15 phút với 4. Dự báo tối đa 48 giờ ghi riêng theo giờ và ngày.
- Bản đồ và tìm tuyến dùng chung `static/duong.json`. Tra cứu lịch sử ghép được **Xốm** với **Phố Xốm**. Khi trùng tên, người dùng chọn đúng nơi trong gợi ý. Trên màn hình `360×640`, nút **Đến đây** nằm trong phần nhìn thấy của thẻ phố thu gọn, không cần cuộn. Thẻ vẫn có **Xem nguồn**.
- Mưa và lịch sử phố tải song song. Khi `/api/history` lỗi, thẻ phố luôn ưu tiên báo lỗi và hiện **Thử lại lịch sử**, kể cả với **Nguyễn Trãi**. Chỉ khi có dữ liệu để phân biệt các nhánh, thẻ mới cho biết ghi nhận thuộc nhánh khác.
- Bật **Lịch sử** giữ nguyên khung nhìn. Nút **Xem toàn Hà Nội** mở rộng bản đồ theo yêu cầu. Hai kho Hai Bà Trưng và Hà Nội 2025–2026 được thống kê riêng. **Cảnh báo trước** không tính vào số ngày ngập. Không suy ra đường đang ngập, độ sâu hay đường khô từ mưa mô hình hoặc việc thiếu ghi nhận.

### Hiệu năng, chịu lỗi và quyền riêng tư

- Bản đồ mặc định không chờ `/api/replay` hay `/api/results`. Chỉ tải dữ liệu cần thiết khi vào **Học thuật** hoặc **Demo 90s**. Khi khung nhìn giao vùng Bách Khoa, chỉ tải `static/hanoi.geojson` nếu ô OSM lỗi (`tileerror`) hoặc mất mạng. Khi OSM tải thành công có 0 yêu cầu GeoJSON.
- Tuyến OSRM hiện ngay khi có kết quả. Lịch sử tải bất đồng bộ. **Thử lại lịch sử** không gọi lại OSRM. Giao diện bỏ qua phản hồi cũ nếu người dùng đã đổi tuyến hoặc gửi yêu cầu mới.
- Khi tìm tuyến, OSRM nhận tọa độ A/B và Open-Meteo nhận tọa độ điểm đến. Nếu người dùng chọn lưu, tối đa 2 tuyến quen gồm cả tọa độ A/B được lưu cục bộ trong `localStorage` của trình duyệt này. Cả việc lấy đối tượng `localStorage` và `sessionStorage` lẫn đọc, ghi đều nằm trong `try/catch` để xử lý khi trình duyệt chặn lưu trữ.
- Để hỗ trợ iOS Safari < 17.4 và WebView cũ, các hàm tương thích thay thế lời gọi trực tiếp `AbortSignal.any`, `AbortSignal.timeout`, `findLastIndex`, `.at()`, `Object.hasOwn`, `crypto.randomUUID` và `replaceAll`.

Ở bản 31/12/2026, quản trị giữ ở **Nấc 0** (Git/CSV và `/api/health`), mặc định tắt phản ánh; cập nhật 02/01/2027 bổ sung `/admin` nội bộ khóa HTTP `404` trên Render (xem mục 7). Khi dữ liệu lõi hợp lệ, lỗi ở một trong 4 CSV phụ chỉ khiến `/api/health` trả `200 degraded`. Xem [quy tắc kiểm tra dữ liệu và xử lý cache thời tiết](BAN-GIAO.md#cập-nhật-sau-nâng-cấp-mobile-first).

**Kiểm chứng Nhóm A.** `pytest -q` đạt **83 passed, 1 warning** (cảnh báo deprecation từ Starlette/AnyIO). **13/13 bộ Playwright đạt**. `mobile_upgrade.cjs` gồm **13 nhóm**. `layout.cjs` ghi nhận 0 lỗi trên 8 viewport từ `320×568` đến `1440×900`. `contrast.cjs` thực hiện **1.291 kiểm tra**, tỷ lệ tương phản thấp nhất `4.869:1`. Chưa đo trên mạng 4G hoặc điện thoại thật. Chưa khảo sát người dùng ngoài đường.

**Trạng thái ngày 31/12/2026.** Bản này sẵn sàng đẩy lên GitHub và triển khai lên Render. Chưa xác minh bản mới trên Render.

---

**Báo cáo gốc.** Các mục 1–6 dưới đây mô tả phiên bản trước nâng cấp. Các nhận định, kế hoạch và kết quả thử nghiệm cũ được giữ để đối chiếu.

**Báo cáo khảo sát và kế hoạch hoàn thiện · Mã nguồn `f3b1d28` · Phạm vi 360–430 px**

## 1. Tóm tắt khảo sát dự án

**Việc cần sửa đầu tiên là màn hình mở web.** Trong phiên mới, NgậpMap hiện “3 vùng đang ngập” và “Tránh Bạch Mai” ở phút 75 của trận 29/05/2022. Dòng giải thích mô phỏng nằm ở phía trên, cách xa lời khuyên ở đáy màn hình. Người chỉ đọc phần dưới có thể hiểu đây là tin vừa xảy ra. [Ảnh mở lần đầu, 360 × 640](screenshots/f3b1d28-360map.png) · [Mã khởi động và dựng thẻ](../static/app.js#L475) · [Phút mặc định](../config.py).

**Khuyến nghị** — Cho người dân mở thẳng bản đồ tra cứu mưa khu vực, lịch sử và tuyến ô tô tham khảo. Để hội đồng vào một mục **Học thuật** có đủ phát lại, tuyến mẫu, mô phỏng và demo. Chưa phát cảnh báo ngập theo phố hoặc khuyến nghị đường đi cho xe máy. Chưa xây hệ quản trị toàn cục.

**Mức sẵn sàng** — Cao cho trình diễn cục bộ, trung bình cho tra cứu trước chuyến đi, thấp cho cảnh báo ngập theo tuyến xe máy. Ưu tiên P0.1, P0.2 và P0.3 ở mục 6 trước khi bổ sung chức năng.

**Giả định để lập kế hoạch** — Ưu tiên bảo vệ đồ án trước, sau đó mới thử nghiệm tra cứu với người dân. Giữ chi phí thấp theo [cấu hình Render](../render.yaml). Kế hoạch nhóm 5 người trong một tuần tại `Tài liệu/Kế hoạch/Ke-hoach-1-tuan.md` là tham chiếu phân công, chưa coi là nhân lực hay hạn nộp đã chốt. Chưa giả định có quyền dùng nguồn đo bên ngoài hoặc có người trực kiểm duyệt.

### Luồng đang chạy

```text
Mở / trong phiên mới
  └─ settings → results và replay → bản đồ Phát lại (trận 11, seed 30, phút 75)
     ├─ Tìm phố / GPS / điểm trên bản đồ → vị trí, lịch sử hoặc hộp nguồn
     ├─ Chi tiết → 6 thẻ → Báo ngập / Đã rút → nạp lại trận trong phiên
     ├─ Hiện tại → mưa khu vực → tìm phố, GPS hoặc kéo bản đồ để đổi nơi
     │    └─ Chọn tuyến → thoát Hiện tại → Tuyến mẫu theo trận đang giữ
     ├─ Chọn tuyến → Tuyến mẫu → đổi phạm vi sang Toàn Hà Nội
     │    └─ A và B → OSRM → chọn tuyến, lịch sử theo tên đường, mưa tại B
     ├─ Mô phỏng → biểu đồ, kết quả → chọn chế độ Mô phỏng để đổi kịch bản
     ├─ Dữ liệu và nguồn → mở kho Hà Nội → lọc theo tên, năm, xem nguồn
     └─ Xem demo → 6 cảnh → Thoát / Esc → trở lại trạng thái đã lưu
```

Trong cùng thẻ, `sessionStorage` nhớ màn hình, chế độ hiện tại, kịch bản và seed. Sau khi đã lưu seed, tải lại bắt đầu từ phút 0. Phạm vi tuyến thành phố do `#routeMode` giữ trong trang. Tại 375 px, thử **Hiện tại → Chọn tuyến → Toàn Hà Nội → Bản đồ** cho kết quả quay lại phát lại. Tải lại sau đó đổi “Tránh Bạch Mai” thành “Đề xuất: Qua Bạch Mai · khoảng 4 phút” dù ngoài đường chưa hề có phép đo mới. Xem [ảnh sau khi bấm Chọn tuyến](screenshots/f3b1d28-375routes.png) và `static/app.js` tại `start`, `view`, `syncMode`, `load`.

### Kiến trúc và ranh giới dữ liệu

[FastAPI](../app.py) phục vụ HTML, CSS, JavaScript thuần và API. [Leaflet và canvas](../static/hanoi.js) hiển thị bản đồ. [Mô hình NumPy](../model.py) và [cấu hình](../config.py) nằm phía máy chủ. [Thí nghiệm](../experiment.py) và [kiểm định bổ sung](../study.py) chạy riêng. Web đọc kết quả đã xuất. Không cần thay nền tảng để làm P0.

| Chức năng | Nguồn và đường đi của dữ liệu | Giới hạn cần giữ ngay trên giao diện |
|---|---|---|
| Hiện tại | [weather.py](../weather.py) lấy Open-Meteo cho Bách Khoa qua `/api/weather`, lưu 10 phút, đặt thời hạn chờ 5 giây, đánh dấu cũ khi quá 2 giờ. `browserWeather` dự phòng khi API lỗi và gọi trực tiếp cho nơi khác. | [Open-Meteo mô tả dữ liệu hiện tại là đầu ra mô hình](https://open-meteo.com/en/docs). Có mưa khu vực và dự báo 48 giờ. Không có cảm biến ngập ở 6 điểm, không quy đổi mưa sang cm nước mặt đường. |
| Phát lại | [5 trận](../data/tran_mua_phat_lai.csv) có tổng mưa, trạm, khoảng giờ và bản tin. `model.historical` phân bổ mưa theo seed, `basins` tính độ sâu tại [6 vị trí gần đúng](../data/diem_ban_do.csv). | Diễn biến từng phút và độ sâu là mô phỏng. Giữ nhãn nguồn yếu ở Đại Cồ Việt – Giải Phóng và lưu ý tổng mưa bất nhất ngày 30/09/2025. |
| Mô phỏng và demo | 6 kịch bản giả định. `/api/replay` trả cả trận, `/api/state` và `/api/routes` trả lát cắt. `milestones` tìm 6 cảnh demo, mỗi cảnh 15 giây. `/api/results` và [study.json](../static/study.json) phục vụ đối chiếu. | Chỉ số 15 phút, ngưỡng 10 cm và hệ số phạt 20 là tham số nghiên cứu. Demo minh họa một ca đã chọn. |
| Tuyến mẫu | [routes.json](../data/routes.json) lưu hai cặp tuyến ô tô từ Bách Khoa tới Thanh Nhàn hoặc Vĩnh Tuy. [sources.routes](../sources.py) ghép điểm cách đỉnh tuyến tối đa 50 m. `model.choose` xét lúc tới điểm. | Mỗi cặp chỉ có một tuyến qua điểm mô phỏng. Tuyến không đi qua điểm theo dõi nhận `score=None`, không được đề xuất. Giữ nguyên nguyên tắc này. |
| Toàn Hà Nội | [route.js](../static/route.js) gửi A và B tới OSRM `driving`, B tới Open-Meteo. Giữ thứ tự OSRM, khớp tên đường trong các bước đi với `/api/history?summary=true`. | Ước tính cho ô tô, chưa tính ùn tắc. Không có tính năng tránh ngập thật, so giờ khởi hành hoặc kiểm tra tính hợp lệ cho xe máy. |
| Phản ánh | `POST /api/reports` ghi SQLite `session_reports` theo phiên, trận, seed, phút, vùng và thiết bị. `frames_for` áp dụng phiếu mới nhất của từng thiết bị trong 15 phút mô phỏng. | Đây là phiếu thử trong phiên. Hai điện thoại mở độc lập không tự tạo thành một nhóm xác nhận. Hết hiệu lực tính toán chưa xóa hàng trong SQLite. |

### Kiểm kê và đối chiếu phiên bản

- **Kho Hai Bà Trưng.** [/api/sources đọc dữ liệu gốc](../sources.py) gồm [44 dòng sự kiện](../data/diem_ngap.csv) với 22 ghi nhận ngập, 21 cảnh báo trước, 1 dềnh nước. [9 dấu lịch sử riêng](../data/diem_lich_su.csv) gồm 3 ghi nhận và 6 cảnh báo. Tệp `Mưa Ngập Hai Bà Trưng.docx` nêu 60 bản ghi mưa, [CSV ứng dụng](../data/mua_do_duoc.csv) có 56. Ghi nhận chênh lệch để đối soát, chưa kết luận nguyên nhân.
- **Kho toàn thành phố.** Năm CSV trong [hanoi_2025_2026](../data/hanoi_2025_2026/) trùng từng byte với năm tệp tương ứng trong `Tài liệu/Dữ liệu 2025-2026/`. `bi_loai.csv` nằm ngoài danh sách đọc. Có 277 dòng điểm (266 ngập, 11 cảnh báo), 21 dòng trận mưa, 181 số đo, 13 ngưỡng, 12 dự án. Trong 266 dòng ngập, 16 thiếu tên đường. Tóm tắt đếm ngày khác nhau theo 99 tên đường, đặt được 86 dấu gần đúng, 13 tên chỉ tra danh sách. [Kiểm thử API](../test_history.py) · [Kiểm thử lớp bản đồ](../work/history.cjs). Không cộng dồn hai kho thành số sự cố duy nhất.
- **Mục tiêu và thực hiện.** `Tài liệu/Đề cương/De-cuong-du-bao-ngap-v4.docx` §2, §4, §5.6 dự kiến 3 điểm, thiết bị tại 2 điểm và so sánh giờ đi. Bản hiện hành có 6 điểm mô phỏng. F1–F2 mới có một phần, F3 thiếu so giờ, F4–F5 mới thử phiếu nhị phân, F6–F7 chưa có quản trị và nhật ký dự báo đã phát. F8–F9 đã hoãn trong đề cương. `Tài liệu/Phản biện/Danh-gia-de-cuong-du-bao-ngap-V4.docx` §2–4 yêu cầu kiểm tra cửa sổ dự báo và đánh giá đúng lượt đi.
- **Báo cáo cũ.** `audit/00-TONG-QUAN.md`, `01`, `04`, `06`, `08–10`, [KIEM-DINH](KIEM-DINH.md) và [NANG-CAP](NANG-CAP.md) phản ánh các mốc trước. Không dùng điểm số hay thời gian tải SVG cũ cho bản này. Đã có bản đồ WGS84, B2/RQ3, `PORT` từ môi trường, lỗi SQLite trả 503 và nhãn 1/2 thiết bị. Đối chiếu [BAN-GIAO](BAN-GIAO.md), [test_demo.py](../test_demo.py) và mã hiện hành.

## 2. Bảng đánh giá ưu điểm – nhược điểm – tính khả thi

| Trục | Ưu điểm cần giữ | Nhược điểm và dẫn chứng | Tác động và rủi ro chính | Khả thi và cách giảm rủi ro |
|---|---|---|---|---|
| UX và tiếp cận | Điều hướng dưới, bảng kéo hoặc bấm, nút chuẩn 44 px, hình riêng cho mức nguy cơ, hỗ trợ bàn phím và giảm chuyển động. [CSS](../static/style.css), [kiểm thử bàn phím](../work/keyboard.cjs). | Ở 360 × 640, bộ chọn chế độ chữ 12 px, tiêu đề 13 px, dòng phụ bị ẩn. [Thẻ Hiện tại](screenshots/f3b1d28-360weather.png) cao 105 px, dòng mưa bắt đầu ở y=574, đáy thẻ y=578. | **Rất cao**. Người dùng dễ đọc nhầm thời điểm hoặc bỏ lỡ mưa khi chỉ liếc màn hình. | **Cao** để sửa bằng đổi thứ tự, giảm điều khiển, đưa mưa và nguồn lên trước. Cần thử máy thật. |
| Giá trị đi đường | Tìm không dấu, chọn điểm trên bản đồ, GPS, đổi tuyến và thử lại thời tiết riêng. [route.js](../static/route.js), [work/route.cjs](../work/route.cjs). | Bấm Chọn tuyến đưa về mẫu. OSRM ô tô. Lịch sử khớp tên, không xác định đoạn đang ngập. [Ở 360 × 640](screenshots/f3b1d28-360city.png), nút tìm bắt đầu y=603, vùng cuộn kết thúc y=578. | **Rất cao**. Có thể nhầm tuyến được chọn với tuyến đã kiểm tra ngập. Phải cuộn mới thấy nút tìm. | **Trung bình** cho tra cứu trước chuyến đi. **Thấp** cho điều hướng xe máy tránh ngập. Mở đúng phạm vi, ghim hành động và ghi loại xe ngay từ đầu. |
| Dữ liệu và tính trung thực | Bộ đọc kiểm tra cột, ngày, URL, phân loại nguồn. Hiện tại ẩn cm. Thiếu điểm thì bỏ xếp hạng. [sources.py](../sources.py), [model.py](../model.py). | Thiếu số đo nước trực tiếp. [Bảng đối chiếu](../data/mua-da-doi-chieu.csv) ghi bản tin trên 195 mm, mô hình 17,8 mm cho khung 07–13 giờ ngày 30/09/2025. Một số dòng khác chưa rõ giờ bắt đầu. | **Rất cao**. Không thể lấy mưa nhỏ trên mô hình để kết luận đường khô. Một đối chiếu cũng không đủ suy ra hệ số hiệu chỉnh. | **Cao** cho tra cứu có ngày, nguồn. **Thấp** cho cảnh báo đường phố. Ưu tiên nguồn có quyền sử dụng, vị trí và giờ đo trước khi mở rộng. |
| Kỹ thuật, hiệu năng và vận hành | Tính sẵn cả trận, Leaflet và phông cục bộ, GeoJSON dự phòng, hủy yêu cầu cũ. [app.js](../static/app.js), [hanoi.js](../static/hanoi.js). | Lần đầu phải qua replay mới khởi tạo nền cục bộ. [render.yaml](../render.yaml) dùng Free, kiểm tra sức khỏe chỉ gọi settings. SQLite và cache là tệp cục bộ. | **Cao**. Máy chủ có thể trả settings trong khi replay lỗi. Máy chủ ngủ khiến mục tiêu 3 giây không khả thi ở lần gọi lạnh. | **Cao** cho demo cục bộ, **trung bình** cho tra cứu công khai. Tách tải, kiểm tra từng nguồn, chỉ dùng lưu trữ bền khi cần giữ dữ liệu thật. |

### Điều gì thực sự cản trở triển khai ở Hà Nội?

1. **Dữ liệu hiện trường là nút thắt lớn nhất.** Kho 3.140 tên đường trong [duong.json](../static/duong.json) giúp tìm vị trí. Kho 99 tên có lịch sử chỉ cho biết từng có tin. Cả hai đều không đo độ phủ quan trắc. [Danh mục nguồn](../data/nguon_api.csv) chưa chứng minh nhóm có quyền dùng API trạm. Khi chưa có nguồn, hiện “Chưa có số đo ngập tại đây”.
2. **Kết quả thí nghiệm chưa chứng minh tránh ngập.** [Bảng kết quả](BAN-GIAO.md) và [RQ3](study/rq3.csv) cho thấy ở kịch bản 1, tỷ lệ gặp ngập trên lượt có đề xuất là 7,74% với tuyến nhanh nhất và 0,31% với NgậpMap. NgậpMap bỏ qua 9,71% yêu cầu. Trên cùng tập lượt cả ba cách đều đề xuất, cả ba cùng 0,31%. [study.py](../study.py) lấy mẫu mỗi 5 phút để chấm đi ngay, không so các giờ chờ trong cùng yêu cầu. [B2](study/b2.csv) chấm từng phút, khác cách chấm vùng–trận của `experiment.py`. Không quảng bá các tỷ lệ này như hiệu quả thực địa.
3. **Độ trễ có hai phần.** TestClient cục bộ trả 671.570 byte cho replay đầu và 4.293.148 byte cho GeoJSON, chưa nén. Đây là kích thước nội dung, chưa đo lưu lượng Render. [Render Free](https://render.com/docs/free) có thể ngủ sau 15 phút vắng truy cập, khởi động lại khoảng một phút và mất thay đổi trên đĩa cục bộ khi ngủ hoặc triển khai lại. Tối ưu JavaScript không giải quyết được thời gian chờ HTML. Nếu 3 giây tính từ lúc chạm liên kết là điều kiện phát hành, cần thử phục vụ phần tĩnh riêng hoặc máy chủ luôn chạy và đo lại.
4. **Thói quen là giả thuyết cần thử.** [Bàn giao §4](BAN-GIAO.md) chưa ghi nhận khảo sát ngoài đường bằng điện thoại. Không có căn cứ rằng người dùng sẽ tự đọc chú thích nhỏ hoặc chịu nhập hai địa chỉ. Thử một tay khi đã dừng ở nơi an toàn, hỏi người dùng đang xem dữ liệu ngày nào trước khi hướng dẫn.

### Phạm vi kiểm chứng mới

Chạy cục bộ với SQLite tạm. 57 kiểm thử trong năm tệp `test_*.py` ở gốc đạt, có một cảnh báo tương thích Starlette/AnyIO. [history](../work/history.cjs), [offline](../work/offline.cjs), [route](../work/route.cjs), [session](../work/session.cjs) và [tiles](../work/tiles.cjs) đạt. Hai bài cuối xác nhận phiếu tách giữa hai thẻ, xử lý định vị và nền bản đồ dự phòng.

Đo thêm bằng Chrome 159 giả lập cảm ứng ở 360 × 640, 375 × 812, 390 × 844, 430 × 932. Không thấy tràn ngang trang ở bốn trạng thái đã xem. axe-core 4.14.1 không báo vi phạm ở 8 lượt quét (hai kích thước đầu × mở mới, Hiện tại, tuyến mẫu, toàn thành phố). Ảnh minh chứng dùng nền cục bộ, chặn ô bản đồ mạng, thời tiết là dữ liệu thử. Chưa đo trên điện thoại thật, mạng di động hoặc máy chủ Render. Chưa thẩm định độc lập từng bản tin trong CSV.

## 3. Bảng đối chiếu ứng dụng và bản đồ tương tự

Đối chiếu tài liệu công bố và hướng dẫn sử dụng. Các mô tả có ngày phản ánh phiên bản được giới thiệu. Chưa thử trực tiếp các ứng dụng này tại Hà Nội và chưa xác nhận quyền tích hợp dữ liệu của bất kỳ bên nào.

| Ứng dụng | Điểm làm tốt trong tình huống mưa ngập | Bài học áp dụng cho NgậpMap | Mức độ phù hợp |
|---|---|---|---|
| [Google Maps · Hướng dẫn điều hướng Android](https://support.google.com/maps/answer/3273406?hl=en) | Chọn nơi trên bản đồ, chọn loại phương tiện, phân biệt đường thay thế màu xám và cho phép chạm để đổi tuyến. | Sau tìm phố, hiện “Đến đây”. Giữ nét liền và đứt của `selectRoute`. Đặt “Ô tô” trước nút tìm. Ưu tiên thẻ lớn thay vì bắt chạm trúng đường mảnh. | **Cao** cho chọn đích và đổi tuyến. Chưa làm dẫn đường từng chặng. |
| [Waze · Báo thời tiết xấu](https://support.google.com/waze/answer/13809605?hl=en-CA) | Có loại Flood, phản hồi sự cố không còn, thời hạn hiển thị theo phản hồi và giới hạn tần suất báo. | Tại đúng điểm đã chọn, cho báo nhanh và sửa ý. Tách lúc tiếp nhận khỏi lúc xác minh. Không công bố tự động chỉ vì có hai mã thiết bị. | **Cao** sau khi có kiểm duyệt. Mục tiêu 1–2 chạm là đề xuất riêng. |
| [iHanoi · Công bố ngày 03/09/2026](https://thanglong.chinhphu.vn/chinh-thuc-ra-mat-mini-app-ban-do-mua-ngap-tren-ihanoi-103260903160946604.htm) | Bài giới thiệu mô tả dữ liệu từ trạm HSDC và bộ lọc độc lập cho trạm mưa, điểm ngập. | Tách “Mưa khu vực” và “Từng ngập”. Chỉ có lớp “Đang ngập” khi có quy trình xác minh. Một tích hợp giữa hai cơ quan không cấp quyền API cho NgậpMap. | **Cao** về tổ chức lớp. Phụ thuộc thỏa thuận nếu cần số đo. |
| [HSDC Maps · Giới thiệu ngày 03/08/2018](https://baochinhphu.vn/ung-dung-dien-thoai-canh-bao-diem-ngap-lut-tai-ha-noi-102242649.htm) | Bài viết mô tả chạm vào điểm để xem hình ảnh, tình trạng nước và tham khảo tuyến vòng. | Chạm điểm mở một thẻ ngắn có ngày, vị trí, nguồn. NgậpMap chỉ đối chiếu tên đường. Chưa có cơ sở tự vẽ đường vòng tránh nước. | **Cao** cho thẻ điểm, **thấp** cho tự động tránh ngập. |
| [Windy · Kho radar và vệ tinh](https://community.windy.com/topic/32468/go-365-days-back-with-the-weather-radar-and-satellite-archive) | Từ lớp radar, người xem chủ động mở kho rồi chọn ngày để xem quá khứ. | Đặt chọn trận và thanh thời gian trong Phát lại. Hiện ngày và nhãn mô phỏng ngay trên kết quả, có nút về Hiện tại. | **Cao**. Tận dụng điều khiển sẵn có, chưa cần radar. |
| [Harris County Flood Warning System · Bản đồ web](https://www.harriscountyfws.org/) | Phân biệt tổng mưa, tình trạng kênh và vùng ngập. Có thông điệp riêng khi thiếu số liệu mới nhất. | Phân biệt “Chưa tải được”, “Không có ghi nhận trong kho” và “Chưa có quan trắc”. Không tô vùng ngập từ các dấu lịch sử rời rạc. | **Cao** cho trạng thái thiếu dữ liệu, **thấp** cho mô hình ngập diện rộng. |

**Chọn cho P0** — Một bản đồ chính, một hành động theo ngữ cảnh và một dòng nói rõ dữ liệu nào đang có. Không sao chép thang màu hay lời hứa về độ phủ của hệ thống có trạm đo.

## 4. Ma trận chức năng và đề xuất UI/UX Mobile-First

**Giữ** là bảo toàn hành vi. **Sửa** là nâng cấp. **Gộp** là rút ngắn luồng. **Ẩn** là chuyển sang lớp phụ, vẫn truy cập được từ Học thuật hoặc Chi tiết. Các tên tệp giao diện dưới đây thuộc `static/`.

| Chức năng | Vấn đề hiện tại trên mobile | Hành động | Thiết kế đề xuất “nhìn là hiểu” |
|---|---|---|---|
| Mở web, chuyển tab | `index.html` tại `#mode`, `app.js:view` đặt chế độ, tab và phạm vi tuyến ở ba nơi. Đổi tab có thể đổi luôn ý nghĩa dữ liệu. | **Sửa** | Mặc định “Dùng đi đường” với dòng “Chỉ tra cứu”. Bản đồ và Tìm tuyến giữ cùng ngữ cảnh. Vào Học thuật bằng lựa chọn rõ ràng. |
| Tìm phố | `hanoi.js:search.onsubmit` tự chọn một nơi rồi mới nhắc trùng tên. Thử “quang trung” thấy 3 nơi, 4 ngày tính chung. `message` tự đóng sau 3,5 giây nếu không có nút thử lại. | **Gộp** | Dùng chung gợi ý A/B của `route.js`. Khi trùng, chọn nơi và xem ghim trước. Giữ thẻ tên, lần gần nhất, “Đến đây” và “Xem nguồn” đến khi đổi lựa chọn. |
| GPS, tâm và về vùng | `locate` có xử lý từ chối, hết giờ, ngoài khung. `#useGPS` dùng thông báo chung. Kéo bản đồ tự đổi nơi xem mưa. | **Sửa** | Ghi rõ “Vị trí của bạn”, “Tâm bản đồ” hoặc “Bách Khoa”. Chỉ xin GPS khi bấm. Luôn có “Chọn trên bản đồ”. Báo trước việc chia sẻ tọa độ. |
| Mưa hiện tại | `hanoi.js:weather` xếp nhiệt độ, thời gian, độ ẩm và gió trước mưa. Tín hiệu ≥50 mm xét cả giờ vừa qua và các giờ trong 48 giờ tới. | **Sửa** | Đưa địa điểm, mưa 15 phút, giờ dữ liệu và nguồn lên trước. Tách “Vừa qua” khỏi “Dự báo lúc … ngày …”. Tránh để mưa ngày mai trông như mưa ngay bây giờ. |
| Dự báo, nguồn cũ | `.hourly` cuộn ngang 48 giờ. Thẻ chính dùng `updated`. `destinationWeather` chưa hiện `old` hay giờ nguồn. | **Gộp** | Tóm tắt giờ mưa gần nhất. Mở Chi tiết mới xem biểu đồ, tổng 1/3/24 giờ, gió, ẩm. Dùng `time` cho giờ dữ liệu, `updated` cho giờ tải. Hiện “Bản lưu” hoặc “Dữ liệu cũ” ở cả hai nơi. |
| 6 điểm mô phỏng | `drawMap` đổi nội dung thành “Lịch sử” ở Hiện tại nhưng `.compact .pin` ẩn tên, còn số xám. Chạm mở nguồn dài. | **Ẩn** | Để 6 điểm đánh số trong Học thuật. Ở bản đồ thường chỉ hiện lớp lịch sử khi bật, cho mở thẻ theo địa danh. |
| 9 dấu lịch sử và lớp 2025–2026 | `.legend .record` bị ẩn trên mobile. Nút `#pastLayer` chỉ có sóng, bật lên tự thu về toàn vùng. | **Gộp** | Một nút “Lịch sử” có trạng thái bật. Giữ vùng đang xem, thêm “Xem toàn bộ”. Phân biệt ghi nhận và cảnh báo trước bằng chữ, hình đặc/rỗng, ghi tên kho và ngày. Không ghép số liệu hai kho. |
| A/B và tìm tuyến | `#routeMode` mặc định mẫu. `.cityRouting #geo` dành 42% chiều cao cho bản đồ. Nút gửi bị đẩy khỏi phần nhìn thấy ở 360 × 640. | **Sửa** | Mở thẳng Toàn Hà Nội, giữ B từ “Đến đây”. A dùng GPS theo yêu cầu hoặc ghim. Sau khi chọn ghim, đừng tự mở lại bàn phím. Nút “Tìm tuyến ô tô” cố định cuối bảng. |
| Chọn kết quả | `show` giữ thứ tự OSRM, `selectRoute` đổi nét và `aria-pressed`. Chưa tách lỗi tải lịch sử ra khỏi tìm tuyến. | **Giữ** cách chọn, **sửa** lỗi | Thẻ có “Đang chọn”, km, phút, “Ô tô · Chưa tính kẹt xe”. Dòng riêng “Lịch sử theo tên đường, có thể khác đoạn”. Không xếp hạng theo số bài báo. |
| Mưa điểm đến | `route.js:destinationWeather` có nút thử lại riêng, dễ bị hiểu thành dự báo cả hành trình. | **Giữ** | Ghi “Mưa mô hình tại B · [giờ]”. Lỗi mưa vẫn xem và đổi được tuyến. |
| Tuyến mẫu và giờ đi | `panel` có “Tránh”, “Đề xuất”, `choose` chỉ xét đi ngay. Kéo thanh phút cho người xem thấy diễn biến tương lai. | **Ẩn** | “Tuyến mẫu · Mô phỏng · phút …” ngay trên thẻ. Giữ lý do từ chối. Nếu thử chờ 5 phút, chỉ dùng dự báo sẵn có tại thời điểm hỏi. |
| Báo ngập, Đã rút | `send` ghi phiếu trong phiên, `renderZone` báo 1/2 thiết bị. Chữ “Đã ghi nhận” dễ tạo kỳ vọng đã báo cho cộng đồng. | **Sửa** | P0 ghi “Gửi thử trong phiên”, “Đã lưu phiếu thử”. P1 khi đủ điều kiện, tại điểm đã chọn bấm “Báo tình trạng” → “Còn ngập” hoặc “Đã rút”. Hiện “Chờ duyệt” và cho sửa. |
| Dữ liệu và nguồn | `sources` và `historySection` đặt kho mới, bảng đối chiếu và nhiều liên kết trong một hộp. Bộ lọc đường chỉ lọc danh sách điểm. | **Gộp** | Thẻ đầu cho biết loại tin, thời gian, nguồn, độ tin cậy, mức chính xác vị trí. “Xem kho” mở đúng đường. Ghi rõ năm lọc bảng mưa. Giữ “Nguồn không nêu” khi thiếu. |
| Phát lại | `syncMode`, `#event`, `footer` chia nhãn ngày, giới hạn và thanh phút ra ba vùng. | **Ẩn** | Trong Học thuật, đặt ngày, phút và “Độ sâu mô phỏng” cạnh nhau. Tách bản tin gốc khỏi đường diễn biến. Giữ cảnh báo trận cực lớn. |
| Kịch bản, seed, đồ thị, B2/RQ3 | Tab Mô phỏng có thể mở khi vẫn ở Phát lại. `syncMode` ẩn kịch bản ở trạng thái đó. | **Ẩn** | Trong Học thuật chọn rõ “Phát lại” hoặc “6 kịch bản”. Để seed và kiểm định trong Chi tiết. Giữ tóm tắt chữ của biểu đồ và bảng tương ứng. |
| Demo hội đồng | `#demo` là nút nổi bật nhất đầu trang. `exitStory` đã có cơ chế phục hồi. | **Ẩn** | Học thuật → “Demo 90 giây”. Giữ tạm dừng, bước sau, thoát, Esc và trả về đúng tuyến trước đó. |
| Mất mạng, thiếu nền | `window.onoffline` trong Hiện tại vẫn nhắc xem trận đã tải. `background` có nền dự phòng chỉ quanh Bách Khoa – Hai Bà Trưng. | **Sửa** | Nêu phần nào còn dùng được. Ngoài vùng có nền, cho đọc kết quả dạng danh sách. Mất bản đồ không được biến thành “Không có ngập”. |

### Ba giây đầu và vùng chạm

Mục tiêu đọc hiểu trong 3 giây tính từ khi giao diện hiện ra. Đo riêng thời gian từ khi chạm liên kết đến khi giao diện dùng được. Dưới đây là mẫu chữ và vị trí đề xuất, dấu ngoặc vuông là dữ liệu phải lấy được mới hiển thị.

```text
┌───────────────────────────────────┐
│ [ Tìm tên đường… ]    [Lịch sử]   │
│                                   │
│        Bản đồ khu vực             │
│        [ghim đang chọn]           │
│                      [Vị trí tôi] │
├─────────── Chi tiết ──────────────┤
│ Bách Khoa · [giờ dữ liệu]         │
│ Mưa 15 phút · [x] mm · Open-Meteo │
│ Chưa có số đo ngập tại đây        │
│ [        Tìm tuyến ô tô         ] │
├───────────────────────────────────┤
│ Bản đồ     Nguồn      Học thuật   │
└───────────────────────────────────┘
```

- **Giây đầu** — Hiện khu vực mặc định Bách Khoa, ô tìm và trạng thái đang tải. Không gắn nhãn “gần bạn” trước khi định vị. **Giây 1–3** — Hiện mưa mô hình có giờ hoặc lỗi rõ nghĩa, giới hạn quan trắc và một hành động. Khi chọn phố, nút chính đổi thành “Đến đây”. Không dùng số 0 thay cho dữ liệu chưa tải.
- **Ngón cái** — Tận dụng `#panel` và `#handle`. Bảng thu gọn vừa nội dung, mở nửa màn hình cho A/B, chỉ phủ toàn màn hình khi người dùng mở danh sách dài. Chạm hoặc kéo đều được. Ghim nút chính trên thanh dưới, chừa vùng an toàn hệ điều hành, tránh bàn phím. Bảo toàn phương án điều khiển bằng phím và trả tiêu điểm sau khi đóng.
- **Kích thước đề xuất** — Mục tiêu chạm tối thiểu 44 × 44 CSS px, nút chính cao 52 px, khoảng hở 8 px, chữ nhập và nội dung chính 16 px, trạng thái quan trọng 18–20 px, chú thích 14 px. 360 px cho xuống dòng, 390–430 px dành thêm chỗ cho bản đồ. Không thu nhỏ cảnh báo khi xoay ngang. 44 px là lựa chọn cho tay ướt theo mức tăng cường, không gán là mức tối thiểu AA. [WCAG 2.2 §2.5.5](https://www.w3.org/TR/WCAG22/#target-size-enhanced).
- **Ngoài trời** — Dùng nền đặc, chữ thường tương phản ít nhất 4,5∶1, thành phần đồ họa cần thiết và chữ lớn ít nhất 3∶1. Giữ xanh đậm cho thao tác, tím cho lịch sử kèm ngày, xám kèm dấu hỏi cho chưa biết, hổ phách kèm đồng hồ cho bản cũ. Trong mô phỏng giữ tam giác, thoi, sóng và chữ theo `Tài liệu/Đề xuất giao diện/3-logo-mau-ki-hieu.png`. Không mã hóa ý nghĩa chỉ bằng màu. [WCAG §1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [§1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast).
- **Lỗi và trợ năng** — Từ chối GPS hiện “Chưa được phép định vị · Chọn điểm trên bản đồ”. Mạng yếu hiện “Chưa tải được mưa tại [nơi] · Thử lại”. Dữ liệu cũ luôn kèm giờ. Lỗi lịch sử hiện “Chưa kiểm tra được lịch sử tuyến”. Giữ thông tin quan trọng trong bảng, đọc qua `role=status`, không chỉ dùng thông báo tự biến mất. Đổi `aria-controls` của tay nắm theo bảng đang điều khiển, hiện nó luôn trỏ `#details` kể cả khi mở `#weather`.

## 5. Phân tích vai trò quản trị viên và khuyến nghị phân hệ Admin

**Có nên xây phân hệ Admin riêng để quản lý toàn cục ngay bây giờ? Không.** Trước khi nhận phản ánh thật, cần một trang quản trị riêng gọn nhẹ. Trang đó dùng chung FastAPI, có đăng nhập và kiểm tra quyền ở máy chủ. Chỉ tách thành phân hệ độc lập khi phải chia vai trò, địa bàn hoặc ca trực. Nếu hội đồng giữ F6–F7 là điều kiện bắt buộc, đưa bản quản trị gọn dùng dữ liệu thử lên trước buổi bảo vệ hoặc xin xác nhận thu hẹp phạm vi. Không đánh dấu hai yêu cầu này đã hoàn thành.

### Hiện có gì để quản trị?

[app.py](../app.py) có API ghi phiếu, chưa có endpoint đăng nhập, hàng đợi duyệt, quản lý trạm, xuất bản sự cố hay nhật ký dự báo bất biến. `session` do trình duyệt sinh trong `sessionStorage`, `device` trong `localStorage`. Nút gửi chặn lặp 650 ms ở giao diện. `Report` kiểm tra kiểu và phạm vi, SQL dùng tham số. Những kiểm tra này không xác minh danh tính ngoài đời. `QUORUM=2` phù hợp thử xung đột trong một phiên. [Kiểm thử phiếu](../test_demo.py#L122) · [Đánh giá cũ về API](../audit/08-API-VA-DU-LIEU.md).

| Phương án | Ưu | Nhược và điều kiện | Quyết định |
|---|---|---|---|
| File, Git và lệnh cục bộ | Khớp `sources.py`, `config.py`, CSV, pytest. Có lịch sử thay đổi, dễ quay lại, không thêm đường ghi công khai. | Dữ liệu đọc khi nạp mô-đun cần khởi động lại. Khó xử lý tin gấp, không có nhật ký phát cảnh báo. | **P0, bảo vệ đồ án** nếu chấp thuận phạm vi mô phỏng. Chỉ người giữ mã sửa dữ liệu qua rà soát. |
| Trang `/admin` gọn, phiên máy chủ hoặc token ngắn hạn | Dùng lại ứng dụng và bộ kiểm tra trường. Một nơi để phân loại phiếu, xem nguồn lỗi và truy vết xử lý. | Cần người trực, danh tính cá nhân, lưu bền và quy trình thu hồi. Token dùng chung không truy được người duyệt. | **P1, thí điểm giới hạn**. Đây là phương án ưu tiên khi có dữ liệu thật. Không cần dịch vụ riêng. |
| Phân hệ độc lập có phân quyền | Tách người tiếp nhận, xác minh, xuất bản và kiểm toán. Giới hạn theo khu vực, hỗ trợ bàn giao ca. | Thêm quản lý tài khoản, sao lưu, giám sát, đào tạo và chi phí vận hành. | **P2 có điều kiện** khi nhiều đơn vị cần quyền khác nhau. Chỉ tách triển khai nếu cần cô lập quyền hoặc vận hành độc lập. |

### Phạm vi công việc khi thí điểm

| Trách nhiệm | Quy trình tối thiểu | Giới hạn xuất bản |
|---|---|---|
| Phản ánh và spam | Kho riêng cho phiếu thật. Ghi mã điểm, giờ quan sát, giờ máy chủ nhận, trạng thái, người xử lý và lý do. Gộp trùng, giới hạn tần suất, cho từ chối và đánh dấu mâu thuẫn. | Chờ duyệt → đã xác minh hoặc từ chối → hết hạn/thu hồi. Hai phiếu cùng ý không tự xác nhận sự cố. Không tự phát lại phiếu cũ sau mất mạng. |
| Điểm, trạm, sự cố | Tách danh mục điểm khỏi sự cố có thời hạn. Lưu nguồn, đơn vị, thời gian hiệu lực, người xác nhận và căn cứ khi cập nhật “Đã rút”. | Nguồn trễ, hết hạn hoặc mâu thuẫn thì hiện “Chưa xác minh”. Chỉ công bố cm khi có phép đo đã hiệu chuẩn tại điểm. |
| Trận mưa, lịch sử, ngưỡng | Nhập thử bằng kiểm tra của `sources.py`, xem chênh lệch, duyệt phiên bản rồi phát hành. Nhật ký dự báo giữ thời điểm phát, dữ liệu đã biết, phiên bản mô hình, kết quả và thời hạn. | Không sửa đè dự báo gốc, không đưa báo chí vào huấn luyện tự động. Thay ngưỡng phải chạy lại kiểm định và cho phép phục hồi. |
| Thời tiết, cache và lỗi | Xem giờ nguồn, lần lấy thành công, tuổi cache, lỗi 503, lần đọc lịch sử và ghi phiếu. Với OSRM và Open-Meteo gọi từ trình duyệt, nếu cần chỉ tổng hợp loại lỗi và độ trễ. | `/api/settings` không kiểm tra được các dịch vụ phía trình duyệt. Không ghi URL chứa tọa độ, mã phiên hay hành trình. |
| Thông báo khẩn | Mặc định tắt. Khi có thẩm quyền và quy trình trực, tạo bản nháp có nguồn, địa bàn, thời điểm kết thúc, xem trước, người duyệt riêng và nút thu hồi. | Trước mắt chỉ dùng thông báo trạng thái dịch vụ. Không phát cảnh báo khẩn từ seed, số phiếu hay ngưỡng mưa mô hình. |

**Bảo mật tối thiểu trước khi mở quản trị**

- Dùng HTTPS, tài khoản riêng và xác thực đa yếu tố cho người quản trị. Phiên ngắn hạn có thể thu hồi, cookie `Secure`, `HttpOnly`, `SameSite`, bảo vệ CSRF cho thay đổi trạng thái. Không dùng mã phiên demo, khóa nhúng trong JS hay token trên URL làm quyền quản trị. [OWASP về MFA](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html), [phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) và [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Mặc định từ chối, kiểm tra quyền ở từng API và từng đối tượng. Giới hạn đăng nhập, ghi phiếu, dung lượng yêu cầu ở máy chủ. Giữ kiểm tra đầu vào, lọc dữ liệu trả công khai, không thêm ảnh trong đợt thử đầu. [OWASP về phân quyền](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- Nhật ký ghi ai sửa gì, lúc nào, trạng thái trước/sau và lý do. Giới hạn quyền đọc, không ghi bí mật hay GPS chính xác. Chốt hạn lưu và thử khôi phục bản sao trước khi nhận tin. [OWASP về nhật ký](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Nếu chưa có lưu trữ bền và người chịu trách nhiệm thì **giữ đóng cổng nhận tin thật**.

## 6. Kế hoạch triển khai theo lộ trình P0 / P1 / P2

Đây là thứ tự đề xuất, chưa phải cam kết ngày giao. Tên tệp JS, HTML và CSS trong bảng nằm ở `static/`. Các đường dẫn quản trị và kho dữ liệu thật là thành phần dự kiến. Mọi phép thử điện thoại thực hiện khi người thử đã dừng ở nơi an toàn.

### P0 · Mở đúng việc, đọc đúng dữ liệu

| Đầu việc và mục tiêu | Tệp hoặc thành phần tác động | Tiêu chí hoàn thành | Kiểm thử trên điện thoại |
|---|---|---|---|
| **P0.1 · Chia hai luồng**. Không để lộ lời khuyên mô phỏng khi tra cứu. | `index.html`, `app.js:start/view/syncMode/exitStory`, `route.js:sync`, `style.css`, `README.md`, `work/route.cjs`, `work/story.cjs` | Phiên mới ở Hiện tại. Tìm tuyến vào thẳng city. Quay về, tải lại và thoát demo không đưa tuyến mẫu sang tra cứu. Chỉ Học thuật có độ sâu mô phỏng, nút gửi thử và thanh phút. | Mở tab riêng tư, tìm phố, vào tuyến, quay lại, tải lại. Mở và thoát demo giữa chừng. Hỏi ngày dữ liệu, kiểm tra A/B còn đúng sau khi thoát. |
| **P0.2 · Bỏ phụ thuộc replay lúc mở**. Bản đồ và mưa hoạt động độc lập với học thuật. | `app.js:initMap/render/load/loadResults`, `hanoi.js:center/background`, `work/offline.cjs`, `work/hanoi.cjs` | Khởi tạo bản đồ từ cấu hình, tách marker và điều khiển cần `replay`. Chỉ tải replay, kết quả và kiểm định khi cần. Trận lỗi có nút thử lại riêng. | Mở bản thử trả 503 cho replay và results. Vẫn tìm phố, xem mưa, mở tuyến. Bản cũ khi replay lỗi không tạo `#roads`, đã tái hiện tại 360 px. |
| **P0.3 · Đưa mưa lên đầu**. Thể hiện đúng nơi và thời điểm. | `hanoi.js:weather/browserWeather`, `route.js:destinationWeather`, `weather.py`, `test_weather.py`, `work/hanoi.cjs` | Thẻ thu gọn hiện mưa 15 phút, nơi, giờ nguồn, nhãn mô hình, giới hạn ngập. Phân biệt bản lưu, cũ, lỗi với 0 mm. Không dùng cảnh báo chung cho mưa chỉ xuất hiện ngày mai. | Thử mưa 0, dữ liệu cũ hơn 2 giờ, mưa ngày mai và nguồn lỗi. Kéo nhanh qua hai nơi. So thẻ tại B với điểm đã chọn. |
| **P0.4 · Một tay trên màn hình ngắn**. Giữ nút chính và thông tin thiết yếu trong tầm mắt. | `style.css`, `index.html` tại `#panel`, `app.js:expand`, `route.js:choose`, `work/layout.cjs`, `work/keyboard.cjs`, `work/contrast.cjs` | Đạt kích thước và tương phản mục 4. Nút chính luôn thấy khi nhập hoặc có cách đóng bàn phím rõ ràng. Không che dòng mưa, nhãn dữ liệu, nút đóng hay nguồn OSM. | Thử 360 × 640 đến 430 × 932, dọc và ngang, phóng chữ 200%, bật bàn phím và TalkBack/VoiceOver. Bấm thay cho kéo. Kiểm tra dưới ánh sáng mạnh. |
| **P0.5 · Tìm đúng đường và giảm nhập**. Dùng lại địa điểm vừa chọn. | `hanoi.js:search/locate/selectWeather`, `route.js:matches/suggest/choose`, `#routePrivacy`, `work/history.cjs`, `work/tiles.cjs` | “Đến đây” truyền đúng B. Tên trùng buộc chọn nơi trước khi xác nhận. GPS từ chối, hết giờ hoặc ngoài vùng luôn có đường chọn tay. Nêu bên nhận tọa độ trước khi gửi. | Tìm “quang trung”, chọn một trong ba nơi, kiểm tra B. Từ chối GPS rồi đặt A bằng ghim. Đổi A khi đang định vị, bảo đảm phản hồi cũ không ghi đè. |
| **P0.6 · Giữ tuyến khi nguồn phụ lỗi**. Không biến thiếu lịch sử thành kết quả rỗng. | `route.js:search/show`, `hanoi.js:roadHistory`, `work/route.cjs` | OSRM hợp lệ hiển thị ngay dù lịch sử chậm hoặc lỗi. Thử lại từng nguồn không gọi lại OSRM, không làm mất tuyến đã chọn. Lỗi OSRM giữ A/B. | Trên bản thử, cho OSRM trả tuyến, API tóm tắt lịch sử trả 500, sau đó đảo lỗi. Kiểm tra thông báo và đổi tuyến. Bản hiện tại đã tái hiện mất kết quả ở 375 px với Tạ Quang Bửu → Bạch Mai. |
| **P0.7 · Nói rõ thiếu dữ liệu và mất mạng**. Không gán ý nghĩa cho khoảng trống. | `hanoi.js:background/sources`, `app.js:message/onoffline`, `work/offline.cjs`, `work/tiles.cjs`, `README.md` | Phân biệt ngoài vùng nền, không có tên trong kho và mất mạng. Chỉ hứa phát lại khi đã tải trận. Không đồng nhất chạy localhost không Internet với mở web từ xa khi ngoại tuyến. | Tắt mạng sau khi mở, thử trong và ngoài Bách Khoa. Bật lại và thử lại từng phần. Sau đó mở tab mới ngoại tuyến để xác định giới hạn thật. |
| **P0.8 · Bảo toàn đồ án và kiểm soát bản công khai**. Không biến phiếu thử thành tin thật. | `app.py:report/frames_for`, `config.py`, `test_demo.py`, `work/session.cjs`, `work/verify.cjs`, `work/clock.cjs`, `BAN-GIAO.md` | Bản công khai tắt ghi thử phía máy chủ nếu chưa giới hạn được lạm dụng. Bản demo cục bộ vẫn tách phiên. Chốt phạm vi F1–F7, đối soát 56/60, giữ B2/RQ3, cập nhật các bài thử đang mặc định vào replay. | Dùng hai máy mở hai phiên, kiểm tra phiếu thử không lan. Trên bản công khai kiểm tra không gửi được. Chạy đủ 6 cảnh ba lần trên máy bảo vệ và thử thoát bằng điện thoại. |

**Điều kiện qua P0** — Dùng nhóm 3–5 người ngoài nhóm theo kế hoạch nội bộ. Cho xem màn hình 3 giây rồi che lại, hỏi “Đang xem ở đâu?”, “Đây là mưa hay nước trên đường?”, “Có biết đường này đang ngập không?”. Sau đó yêu cầu tìm một phố không dấu và mở tuyến không hướng dẫn. Ghi câu trả lời, thời gian, số chạm, số lần nhập lại và thao tác nhầm. Nếu có người hiểu mô phỏng là tin hiện trường hoặc hiểu thiếu dữ liệu là đi được, sửa rồi thử lại. Đây là tiêu chí thử định tính, chưa phải kết quả khảo sát.

### P1 · Tra cứu ổn định và thí điểm có người chịu trách nhiệm

| Đầu việc và mục tiêu | Tệp hoặc thành phần tác động | Tiêu chí hoàn thành | Kiểm thử trên điện thoại |
|---|---|---|---|
| **P1.1 · Thẻ lịch sử theo địa điểm**. Rút ngắn đường tới bằng chứng. | `hanoi.js:historySection/sources/pastLayer`, `style.css`, `sources.py`, `test_history.py`, `work/history.cjs` | Chạm mở đúng tên, ngày, loại tin, độ tin cậy và nguồn. Giữ tâm bản đồ. Không cộng cảnh báo trước vào ngày ngập. Thay CSV phải kiểm lại ghép tên. | Tra Minh Khai, Nguyễn Công Trứ và Quang Trung. Đối chiếu lần lượt nhiều ngày, chỉ cảnh báo và trùng tên. Đóng thẻ vẫn ở cùng khu vực. |
| **P1.2 · Đo lần mở thật và lỗi nguồn**. Xác định có cần đổi hạ tầng. | `render.yaml`, `app.py`, `weather.py`, `hanoi.js`, `route.js`, `work/tiles.cjs` | Báo cáo riêng mở lạnh/ấm, thời gian thấy giao diện, mưa, tuyến, tỷ lệ lỗi từng nguồn. Có trạng thái cache và kiểm tra đọc/ghi phù hợp. Nếu mở lạnh không đạt mục tiêu, thử tách tĩnh trước khi trả phí máy chủ. | Trên Wi-Fi và 4G, thử mở sau lúc dịch vụ nghỉ, tải lại khi ấm và đổi mạng giữa truy vấn. Ghi video, so mốc 3 giây. |
| **P1.3 · Chuẩn bị dữ liệu và quyền quản trị**. Điều kiện trước khi nhận phiếu thật. | `app.py`, cấu hình triển khai, kho bền tách `session_reports`, trang `/admin`, kiểm thử API mới | Có người trực, đăng nhập cá nhân, MFA, quyền, giới hạn ghi, nhật ký, hạn lưu, sao lưu và khôi phục đã thử. Người chưa đăng nhập không đọc hay sửa hàng đợi. | Trình duyệt riêng tư và phiên quản trị xem cùng đường dẫn. Thử hết phiên, đăng xuất, khôi phục bản sao thử và kiểm tra lịch sử xử lý. |
| **P1.4 · Duyệt sự cố và nhật ký F6–F7**. Quản lý từng điểm có nguồn. | Trang quản trị, kho điểm và sự cố mới, `sources.py`, `config.py`, `app.py`, kiểm thử chuyển trạng thái | Có duyệt, từ chối, mâu thuẫn, hết hạn, thu hồi. Ghi phiên bản điểm, trạm, ngưỡng, trận và dự báo tại lúc phát. Không sửa đè dữ liệu gốc. | Người duyệt và người xem dùng hai máy. Thử tin trái chiều, nguồn cũ và thu hồi. Máy xem chỉ nhận nội dung cho phép, không tự đổi sang “Đã rút”. |
| **P1.5 · Báo nhanh tại điểm đã chọn**. Chỉ mở sau P1.3 và P1.4. | `index.html`, `app.js`, API phản ánh thật riêng, kiểm thử tách phiên và chống trùng | Tối đa hai chạm từ thẻ điểm đã xác định. Không bắt gõ, không cần ảnh. Có trạng thái chờ, sửa, lỗi, chống gửi lặp. Không đẩy thẳng sang mô hình hay bản đồ công khai. | Bấm đúp, mất mạng giữa lúc gửi, thử lại sau khi tin đã cũ. Xác nhận một phiếu hợp lệ và không lộ người báo trên máy khác. |
| **P1.6 · So giờ xuất phát trong Học thuật**. Thu hẹp khoảng cách F3. | `model.py:choose`, `app.py:replay`, `study.py`, `test_demo.py`, `test_study.py`, thẻ tuyến mẫu | So đi ngay và chờ 5 phút từ cùng thời điểm hỏi. Chỉ xét khi thời gian chờ cộng thời gian tới điểm ≤15 phút. Không đọc khung tương lai để tư vấn. Báo tỷ lệ bỏ qua và cùng lượt riêng. | Dừng tại phút 42 của trận mẫu, đổi giờ chờ khi đồng hồ đứng yên. Thử ca vượt chân trời dự báo, tuyến không có điểm, mất tín hiệu. |

Với P1.2, chỉ sử dụng nền GeoJSON do dự án chuẩn bị hoặc nhà cung cấp cho phép. Không tải hàng loạt ô bản đồ để dùng ngoại tuyến từ máy chủ chuẩn của OpenStreetMap. [Chính sách OSM](https://operations.osmfoundation.org/policies/tiles/#4-prohibited-bulk-downloading-scraping-and-offline-use).

### P2 · Chỉ mở rộng khi có bằng chứng thực địa và nguồn lực

| Đầu việc và mục tiêu | Tệp hoặc thành phần tác động | Tiêu chí hoàn thành | Kiểm thử trên điện thoại |
|---|---|---|---|
| **P2.1 · Thí điểm đo tại điểm**. Có căn cứ cho hiện trạng và kiểm định. | Nguồn được cấp quyền hoặc thiết bị hiệu chuẩn, lớp nhập mới, `sources.py`, `model.py`, `study.py` | Hồ sơ vị trí, cao độ mốc, đơn vị, giờ đo/nhận, sai số, mất tín hiệu, đối chứng độc lập. Chốt tiêu chí chấp nhận trước thử nghiệm. Theo mốc tuần 4 của V4, thiếu điều kiện thì giữ mô phỏng. | Đối chiếu thẻ với bản ghi người trực tại đúng điểm và giờ. Ngắt nguồn, gửi số đo trễ, kiểm tra không hiển thị cũ thành mới. |
| **P2.2 · Thử tuyến xe máy theo đoạn**. Chỉ khi có mạng đường đúng phương tiện và dữ liệu ngập đủ chi tiết. | Nguồn định tuyến có quyền sử dụng, `route.js`, `sources.py:routes`, `model.py`, `study.py` | Kiểm tra hạn chế phương tiện và chiều đường, liên kết đúng đoạn và thời gian đi qua. Có tuyến đối chứng, đo bỏ sót, báo nhầm, đi vòng, từ chối và cùng lượt. Chưa đạt thì giữ nhãn ô tô. | Đối chiếu các tuyến đã khảo sát, đường cùng tên khác quận, đoạn thiếu dữ liệu và đoạn cấm xe máy. Không yêu cầu người thử đi vào vùng ngập. |
| **P2.3 · Phân quyền và cảnh báo chính thức**. Chỉ khi có tổ chức vận hành. | Phân hệ quản trị, nhật ký kiểm toán, cấu hình thông báo và giao diện người nhận | Quyền theo địa bàn, tách soạn và duyệt, nguồn bắt buộc, giới hạn hiệu lực, thu hồi, diễn tập sự cố. Đo từ lúc xác nhận đến lúc nhận theo mục tiêu 60 giây của V4, không cam kết khi chưa kiểm chứng. | Dùng kênh thử và hai địa bàn giả lập. Thử gửi sai quyền, nhận trễ, hết hạn, thu hồi và mất mạng. Không phát tới công chúng. |

**Nếu phải cắt phạm vi** — Hoàn thành P0, giữ demo cục bộ và công bố giới hạn dữ liệu. Hoãn tiếp nhận tin thật, tự động gửi cảnh báo, lưu tuyến quen, AI đọc ảnh và phân hệ độc lập. Tiêu chí phát hành cho người dân là họ hiểu đúng điều NgậpMap biết về địa điểm vừa chọn và nhận ra ngay điều còn chưa biết.

## 7. Cập nhật đồng bộ sau Khối A & Khối B (02/01/2027)

- **Trung thực phương tiện (G3):** Nhãn `10 cm` ở `static/hanoi.js` ghi rõ là quy ước mô phỏng (không phải ngưỡng an toàn xe máy/ô tô); nút Google Maps ở `static/index.html` ghi rõ `"Mở Google Maps (xe máy, tuyến có thể khác)"`.
- **Phòng thử `QUORUM=2` trên mobile:** Khối `#roomPanel` và bộ chọn mức nước định tính `#voteLevelWrap` chỉ hiển thị khi `reportsEnabled === true` (ẩn hoàn toàn ở chế độ `Hiện tại` và bản công khai Render Free).
- **F3 dừng ở nghiên cứu ngoại tuyến:** Do **F3 Gate 0 FAIL** trên holdout (`docs/study-v2/manifest.json`), không thêm bảng chờ giờ xuất phát trên giao diện mobile.
- **`/admin` (F6–F7) tách riêng và khóa cứng:** Giao diện `static/admin.*` chỉ phục vụ cục bộ khi đặt `NGAPMAP_ADMIN_PASSWORD_HASH`; trên Render Free mọi route `/admin`, `/api/admin/*`, `POST /api/forecasts/issue` trả HTTP `404`.
- **Trạng thái kiểm thử:** `pytest -q` **119 passed, 1 warning**; **15/16 lượt Playwright đạt** (riêng **`work/check.cjs` thất bại** vì là script v1 cũ kỳ vọng mặc định chế độ mô phỏng; `tiles.cjs` và `keyboard.cjs` chưa chạy lại ở lượt này). Chưa kiểm thử trên điện thoại thật/4G.

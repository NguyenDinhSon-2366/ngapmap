# Báo cáo bàn giao NgậpMap (bản Hà Nội — 27/12/2026)

## Cập nhật sau nâng cấp Mobile-First

Phiên mới mở **Hiện tại** để tra cứu mưa và lịch sử. **Tìm tuyến** mở **Toàn Hà Nội**. Phát lại, mô phỏng và tuyến mẫu nằm trong **Học thuật**. Xem [luồng sử dụng, quyền riêng tư và khả năng chịu lỗi](NGAPMAP-MOBILE.md#cập-nhật-sau-nâng-cấp-mobile-first).

### U1–U8, manifest tối giản và sửa lỗi Nhóm A · 31/12/2026

Bản trên nền `3320910` sẵn sàng đẩy lên GitHub và triển khai lên Render. Chưa xác minh bản mới trên Render. Quản trị tiếp tục ở **Nấc 0** (Git/CSV và `/api/health`).

- **Bản đồ và thẻ phố.** Ứng dụng đặt tâm bản đồ trước khi gọi `/api/settings`, kể cả với `live=false` hoặc `/?demo=1`. Mưa và lịch sử tải song song, có thể thử lại riêng. Nếu `/api/history` lỗi, thẻ phố ưu tiên báo lỗi và hiện **Thử lại lịch sử**. Chưa có dữ liệu thì không kết luận ghi nhận thuộc nhánh khác.
- **Tuyến toàn Hà Nội.** Khi đủ tọa độ A/B, OSRM không chờ danh mục đường. Ghim tím chỉ xuất hiện khi đường có lịch sử và có đúng một vị trí trong `static/duong.json`. Nếu danh mục tải muộn, ứng dụng vẽ lại ghim trên tuyến đang chọn, giữ nguyên khung nhìn. Đường nhiều nhánh chỉ có cảnh báo bằng chữ và nút xem nguồn.
- **Thời tiết.** Dự báo chỉ hiện các giờ còn lại. `weather.py` (`SOURCE_SKEW`) và `browserWeather()` trong `static/hanoi.js` cho phép giờ nguồn đi trước tối đa **5 phút**. Giờ ghi cache vẫn không được nằm trong tương lai. Nếu một trong hai mốc quá 2 giờ, dữ liệu được đánh dấu cũ.
- **Cache máy chủ.** Khi `old=True`, máy chủ tải lại từ Open-Meteo kể cả với cache dưới 10 phút. Máy chủ nhả khóa khi gọi mạng và trả bản lưu sẵn có cho yêu cầu đồng thời. Nếu ghi hoặc đổi tên tệp cache gặp `OSError`, dữ liệu mới hợp lệ vẫn được trả với `fallback=false`.
- **API và giao diện.** Phản ánh quá hạn bị lọc ngay khi đọc. `GET /` yêu cầu kiểm tra lại HTML. Trang khai báo `static/manifest.json` và gắn `?v=20261231` cho CSS/JS chính. Xem [header bảo mật và hợp đồng API](../README.md#api-cục-bộ).
- **Nguồn dữ liệu.** `/api/sources` giữ riêng 44 dòng Hai Bà Trưng (22 ghi nhận ngập, 21 cảnh báo trước, 1 dềnh nước). `historyLatest` là ngày ghi nhận ngập mới nhất trong kho Hà Nội 2025–2026, hiện là `2026-09-17`.

**Kiểm thử cục bộ.** `.\.venv\Scripts\python.exe -m pytest -q` đạt **83 passed, 1 warning** (cảnh báo deprecation từ Starlette/AnyIO). **13/13 bộ Playwright đạt**. `mobile_upgrade.cjs` gồm **13 nhóm**. `layout.cjs` ghi nhận 0 lỗi trên 8 viewport từ `320×568` đến `1440×900`. `contrast.cjs` thực hiện **1.291 kiểm tra**, tỷ lệ tương phản thấp nhất `4.869:1`. Chưa đo trên mạng 4G hoặc điện thoại thật.

### API và vận hành

- FastAPI bật `GZipMiddleware(minimum_size=1000)`. `GET /api/settings` giữ các trường cũ và thêm `reportsEnabled: boolean`.
- Mặc định `NGAPMAP_ENABLE_REPORTS=0`. `POST /api/reports` trả HTTP 403, không ghi SQLite. `frames_for()` bỏ qua SQLite nên tệp hỏng không làm gián đoạn `/api/replay`, `/api/state` hoặc `/api/routes`.
- Chỉ bật cục bộ bằng `$env:NGAPMAP_ENABLE_REPORTS="1"` trước khi khởi động. Máy chủ tự thêm `created_at` vào bảng cũ, ghi thời điểm theo giây Unix (UTC). Mỗi lần ghi, máy chủ dọn dòng có `created_at > 0` quá 24 giờ (`REPORT_RETENTION_SECONDS=86400`) và giới hạn tổng số dòng (`MAX_REPORT_ROWS=5000`).
- `GET /api/health` chỉ đọc dữ liệu và trạng thái bộ nhớ đệm, không tạo bảng, gọi mạng hay ghi cache. [render.yaml](../render.yaml#L9) đặt `healthCheckPath: /api/health` và `NGAPMAP_ENABLE_REPORTS` bằng `"0"`.
- Trong `HANOI_FILES`, `diem_ngap.csv` thuộc dữ liệu lõi. Bốn CSV phụ là `tran_mua.csv`, `mua_do_duoc.csv`, `nguong_cong_bo.csv` và `du_an_thoat_nuoc.csv`. Nếu lõi tốt, thiếu hoặc sai dữ liệu ở bất kỳ tệp phụ nào trả `200 degraded`, `data=ok`. Lỗi lõi luôn ưu tiên `503 error`, kể cả khi nguồn phụ cũng lỗi.

Phản hồi `GET /api/health` có bốn trường cấp cao nhất.

| Trường | Kiểu và ý nghĩa |
|---|---|
| `status` | `ok` hoặc `degraded` trả HTTP 200. Chỉ `error` do lỗi dữ liệu lõi trả HTTP 503. |
| `data` | `ok` hoặc `error` cho dữ liệu lõi. |
| `weatherCache` | `present` và `stale` là boolean. `ageSeconds` là số giây hoặc `null`. Cache thiếu hoặc cũ làm trạng thái thành `degraded` khi dữ liệu lõi tốt. |
| `reports` | `enabled` là boolean. `dbReadable` là `true`, `false` hoặc `null` nếu chưa có tệp. SQLite không đọc được chỉ gây `degraded` khi bật phản ánh. |

Quản trị ở bản 31/12/2026 giữ ở **Nấc 0** (Git/CSV và `/api/health`); cập nhật **02/01/2027 (Khối B)** đã bổ sung `/admin` nội bộ và nhật ký dự báo F7 (xem [Mục 5.2](#52-khối-b--phòng-thử-quorum2-sqlite-4-bảng--admin-cục-bộ-gate-g2-pass)), vẫn khóa HTTP `404` trên bản công khai Render Free.

### Kết quả kiểm chứng Mobile-First trước U1–U8

`.\.venv\Scripts\python.exe -m pytest -q` đạt **69 passed, 1 warning**. Cảnh báo deprecation đến từ Starlette/AnyIO. **13/13 bộ kiểm thử trình duyệt** trong `work/` đạt.

| Bộ kiểm thử | Phạm vi và kết quả |
|---|---|
| `mobile_upgrade.cjs` | 6 nhóm |
| `hanoi.cjs`, `study.cjs` | Lần lượt 375/768/1440 px và 320/375/768/1440 px. Cả hai có 0 vi phạm axe. |
| `route.cjs` | 1440/360/667 px, 0 vi phạm axe |
| `history.cjs`, `keyboard.cjs` | Lần lượt 360/1440 px và 375/768/1440 px |
| `layout.cjs` | 8 viewport từ 320×568 đến 1440×900, 0 lỗi |
| `contrast.cjs` | 1.280 kiểm tra, thấp nhất 4,869:1 ≥ 4,5:1 |
| `tiles.cjs`, `offline.cjs`, `clock.cjs`, `story.cjs` | Đạt |
| `session.cjs` | Chạy với `NGAPMAP_ENABLE_REPORTS=1` |

**Chưa kiểm chứng** việc triển khai Render sau nâng cấp, mạng 4G, điện thoại thật chạy iOS Safari hoặc Android và trải nghiệm người dùng ngoài đường.

---

**Báo cáo gốc ngày 27/12/2026.** Các mục 1–4 dưới đây giữ nguyên mô tả trước nâng cấp và số liệu thí nghiệm để đối chiếu.

## 1. Các hạng mục đã hoàn thành

- **Bản đồ cả Hà Nội**: Lớp ô bản đồ OpenStreetMap (cần mạng) đặt trên nền lưu sẵn. Mất mạng thì tự quay về nền lưu sẵn. Bài thử: `work/tiles.cjs`.
- **Giao diện v6**: Bản đồ tràn màn hình, bảng thông tin nổi, logo mới (`static/logo.svg`). Màu chính là xanh nước, tách khỏi thang nguy cơ. Mỗi mức có hình riêng: tròn (thấp), tam giác (vừa), hình thoi (cao), ô vuông có sóng (đang ngập). Biểu đồ mưa và mực nước dùng chung trục thời gian. Cột nhạt là phần mưa phía sau của trận phát lại, không phải dữ liệu mà mô hình cảnh báo được dùng.
- **9 điểm lịch sử**: Hiện từ `data/diem_lich_su.csv`, bấm vào để xem ngày và nguồn. Không ảnh hưởng mô phỏng và kết quả RQ1–RQ3.
- **Bản đồ thật ngoại tuyến (WGS84)**: Chuyển từ nền SVG `CRS.Simple` sang GeoJSON rút gọn từ OpenStreetMap (`static/hanoi.geojson`, khung `20.990–21.022`, `105.835–105.882`), hỗ trợ tìm tên đường không dấu, định vị GPS cục bộ, ưu tiên hiển thị tên đường chính (chỉ hiện ngõ/ngách từ mức phóng 16) và tránh nhãn đường nằm dưới nhãn 6 điểm theo dõi. Đã xóa `static/map.svg` không còn sử dụng.
- **6 điểm theo dõi & 5 trận mưa lịch sử**: Dữ liệu kiểm định đầu vào trong `data/*.csv` (`diem_ban_do.csv`, `tran_mua_phat_lai.csv`, `diem_ngap.csv`, `mua_do_duoc.csv`, `nguong_cong_bo.csv`, `mua-da-doi-chieu.csv`). Di chuyển `osrm17.json` và `osrm0.json` vào `data/` để tái tạo được `data/routes.json` độc lập trên máy khác.
- **Tách bạch hai chế độ dữ liệu**: Chế độ **Hiện tại** gọi Open-Meteo có lưu đệm 10 phút (`weather.py`, không hiện độ sâu cm, không ghi "an toàn") và chế độ **Phát lại trận mưa** (5 trận, tổng mưa theo nguồn, phân bố từng phút và độ sâu là mô phỏng). Ghi chú cảnh báo trực tiếp tại trận 30/9/2025 (420 mm).
- **Sửa lỗi chọn tuyến thiếu điểm theo dõi**:
  - Tuyến không đi qua điểm theo dõi nào (`visits = []`) trả `score = None` và lý do `"Chưa có điểm theo dõi trên tuyến này"`, không bao giờ được chọn làm `Đề xuất` và không so chi phí với tuyến có dữ liệu.
  - Đặt tên tuyến theo đường chính từ OSM (`Qua Trần Khát Chân`), bỏ tên `"Qua tuyến ngoài điểm đo"`.
  - Khi tuyến có dữ liệu bị loại vì ngập, tiêu đề hiển thị `"Tránh Bạch Mai"` / `"Tránh Minh Khai"` kèm `"Tuyến thay thế, chưa có điểm theo dõi"`, không dùng từ `"an toàn"` hay `"nên đi"`. Khi mọi tuyến không đánh giá được, ghi `"Chưa đủ căn cứ để đề xuất"`.
  - Khi tuyến có chi phí thấp nhất đi qua điểm có nguy cơ cao trong 15 phút tới, web ghi `"Cân nhắc tránh Bạch Mai"` thay cho `"Đề xuất"`. Chi phí và kết quả RQ3 không đổi.
  - Làm tròn thời gian di chuyển theo định dạng tiếng Việt (`khoảng 4 phút`, `khoảng 6 phút`). Thẻ điểm đang ngập chỉ hiện `"Đang ngập"`, không hiện kèm `"Nguy cơ vừa"`.
  - Cập nhật cảnh 3 của chế độ Demo 90 giây (`scenario = 11`, `seed = 30`, 6 mốc `[0, 42, 45, 62, 120, 179]` tính từ dữ liệu): `"Nguy cơ trên tuyến tăng"`, hiện tuyến thay thế kèm lưu ý chưa có điểm theo dõi.
  - Sửa lỗi hỏng mã tiếng Việt trong `fetch_map.py`.
  - Chạy lại `study.py` sau khi sửa `choose()` và `study.picks()` để cập nhật `docs/study/b2.csv`, `docs/study/rq3.csv` và `static/study.json`.

### Thời tiết theo vị trí

Trong **Hiện tại**, Bách Khoa dùng `/api/weather` và có thể gọi Open-Meteo từ trình duyệt khi máy chủ lỗi. Khi chọn đường, định vị GPS hoặc kéo bản đồ, `static/hanoi.js` gọi trực tiếp `browserWeather()` cho khu vực đó. Tọa độ GPS và tâm bản đồ gửi tới Open-Meteo được làm tròn đến 3 chữ số thập phân. Đổi khu vực sẽ hủy yêu cầu trước. **Xem toàn vùng** đặt lại Bách Khoa. Các điểm theo dõi ngập vẫn giữ nguyên. Kiểm thử bằng `work/hanoi.cjs` và `work/tiles.cjs`.

### Tra cứu lịch sử toàn Hà Nội 2025-2026

- Năm tệp UTF-8 BOM trong `data/hanoi_2025_2026/` gồm `diem_ngap.csv` (277 dòng), `tran_mua.csv` (21), `mua_do_duoc.csv` (181), `nguong_cong_bo.csv` (13) và `du_an_thoat_nuoc.csv` (12). Danh sách tệp cố định trong `sources.HANOI_FILES` loại trừ `bi_loai.csv`. Tách biệt với dữ liệu cũ, 6 điểm theo dõi, 9 điểm lịch sử cũ và 5 trận phát lại.
- `GET /api/history` chỉ được gọi khi mở mục lịch sử. Máy chủ kiểm tra cột, ngày giờ, số, loại, độ tin cậy và URL HTTP(S). Dòng sai làm dừng đọc và trả lỗi kèm tên tệp, dòng, cột. Giữ nguyên dấu bất đẳng thức, khoảng và chú thích trong số liệu. Chế độ Hiện tại ẩn độ sâu tính bằng cm và mục ngưỡng có số đo độ sâu.
- `GET /api/history?summary=true` đọc riêng bảng điểm. Ô tìm đường và lớp bản đồ dùng chung bản tóm tắt trong phiên trang. Mỗi cặp `ten_duong` và `ngay` khác nhau với `loai=ngap` tính một lần. Bỏ qua tên đường trống và 11 cảnh báo trước. Không dùng kết quả cho mô hình hay tuyến.
- Nút hình sóng bật lớp **Điểm từng ngập**. Tọa độ lấy từ `static/duong.json` (tên và vị trí đường toàn Hà Nội, OpenStreetMap), khớp toàn bộ tên, không gọi geocoding lúc chạy. Đặt được 86 trong 99 đường. Tên có ở nhiều nơi chỉ được đặt khi tin nêu mốc nhận ra được (`placed` trong `static/hanoi.js`, có bài thử `test_places`). Các đường như Quang Trung, Phùng Hưng, Lê Trọng Tấn lẫn tin của nhiều nơi nên chỉ liệt kê. Dấu chỉ cho biết vị trí gần đúng theo tên đường.
- Kiểm tra bằng `python -m pytest -q test_history.py` và `node work/history.cjs` với `NGAP_URL` trỏ đến máy chủ thử. Kiểm tra lại số dòng và quy tắc ghép khi thay CSV hoặc GeoJSON.

### Tìm tuyến toàn Hà Nội

- **Chọn tuyến** mở ở **Tuyến mẫu có dự báo**. Chọn **Toàn Hà Nội** để dùng `static/route.js`. Khung bản đồ và bảng kết quả tách riêng, xếp dọc trên điện thoại. Khi chạy demo, web ẩn lớp tuyến thành phố. Khi thoát, web hiển thị lại tuyến đã chọn mà không gọi lại dịch vụ.
- Gợi ý lấy từ `cityRoads()`. Tọa độ đại diện cho tên đường, có thể khác địa chỉ thực tế. Với nhiều nơi trùng tên, người dùng phải chọn một nơi. Có thể bấm lên bản đồ để đặt A hoặc B, hoặc dùng GPS cho A. NgậpMap giữ lựa chọn trong bộ nhớ của trang, không ghi vị trí vào cơ sở dữ liệu hay bộ nhớ trình duyệt lâu dài.
- Khi bấm **Tìm tuyến**, trình duyệt gửi hai cặp kinh độ, vĩ độ đến `router.project-osrm.org/route/v1/driving/` và gửi vị trí B đến Open-Meteo. Kiểm tra mã phản hồi, hình học LineString, tọa độ, quãng đường và thời gian. Thời hạn chờ 10 giây. Đổi điểm sẽ hủy yêu cầu cũ. Lỗi thời tiết có thể thử lại riêng.
- Giữ nguyên thứ tự OSRM. Màu xanh biểu thị tuyến đang chọn, xám nét đứt là các tuyến khác. Mỗi tuyến dùng tên từ `legs[].steps[].name`, bỏ tên trống và tên lặp, bỏ tiền tố loại đường bằng `roadName()` rồi đối chiếu toàn bộ tên với `roadHistory()`. Nếu `placeOf()` không phân biệt được các nơi cùng tên, giao diện nêu giới hạn ngay dưới đường đó.
- Lịch sử là thông tin theo tên đường. Không suy ra tình trạng ngập của đoạn đang đi. Thời gian là ước tính ô tô chưa tính kẹt xe. Không đưa các tuyến tra cứu hay thời tiết điểm đến vào mô hình, chi phí tuyến mẫu, `/api/replay` hoặc thí nghiệm.
- Chạy `node work/route.cjs` với `NGAP_URL` trỏ tới máy chủ thử. Bài kiểm tra thay OSRM và Open-Meteo bằng phản hồi giả, gồm một hoặc nhiều tuyến, lỗi, hết giờ, yêu cầu chồng nhau, GPS, chọn trên bản đồ, tra cứu lịch sử, vào và thoát demo. Khi thử thật, chọn Tạ Quang Bửu ở Bách Khoa và Quang Trung ở Hà Đông (gần 20.96106, 105.76305). Kết quả phụ thuộc thời điểm và dữ liệu dịch vụ.

## 2. Kết quả thí nghiệm mới (6 vùng, 172.800 hàng)

### 2.1. Đánh giá theo cặp vùng–trận (`results/tong_hop.csv`, 10 seed × 80 trận kiểm tra × 6 vùng)

**A. Nguồn mưa dự kiến (áp dụng được trong thực tế)**

| Kịch bản | Mô hình | Precision (TB ± SD) | Recall (TB ± SD) | Bỏ sót (TB) | Báo nhầm (TB) | Phút trước (TB) |
|---|---|---:|---:|---:|---:|---:|
| 1. Khác đặc tính (cơ bản) | M0 | 32,27% ± 4,10% | 99,85% ± 0,45% | 0,2 | 242,2 | 30,09 |
| 1. Khác đặc tính (cơ bản) | M1 | 36,17% ± 4,06% | 99,74% ± 0,53% | 0,3 | 203,4 | 29,20 |
| 1. Khác đặc tính (cơ bản) | M2 | 36,12% ± 3,80% | 99,85% ± 0,45% | 0,2 | 203,7 | 30,02 |
| 2. Cùng đặc tính | M0 | 40,98% ± 6,30% | 100,00% ± 0,00% | 0,0 | 212,7 | 28,99 |
| 2. Cùng đặc tính | M1 | 41,51% ± 6,70% | 100,00% ± 0,00% | 0,0 | 208,4 | 28,50 |
| 2. Cùng đặc tính | M2 | 41,41% ± 6,05% | 100,00% ± 0,00% | 0,0 | 208,8 | 28,97 |
| 3. Nước dâng trễ | M0 | 22,50% ± 3,71% | 97,92% ± 3,00% | 1,5 | 221,3 | 34,98 |
| 3. Nước dâng trễ | M1 | 22,56% ± 3,64% | 99,60% ± 0,86% | 0,3 | 223,2 | 37,11 |
| 3. Nước dâng trễ | M2 | 22,72% ± 3,60% | 99,88% ± 0,37% | 0,1 | 222,0 | 38,07 |
| 4. Mưa thay đổi đột ngột | M0 | 29,24% ± 4,15% | 100,00% ± 0,00% | 0,0 | 299,0 | 29,54 |
| 4. Mưa thay đổi đột ngột | M1 | 30,92% ± 4,11% | 100,00% ± 0,00% | 0,0 | 276,0 | 29,13 |
| 4. Mưa thay đổi đột ngột | M2 | 31,32% ± 3,97% | 100,00% ± 0,00% | 0,0 | 270,4 | 29,11 |
| 5. Thoát nước kém dần | M0 | 54,71% ± 4,98% | 98,80% ± 0,98% | 2,6 | 160,8 | 25,32 |
| 5. Thoát nước kém dần | M1 | 59,44% ± 5,44% | 97,25% ± 2,41% | 5,8 | 130,9 | 23,64 |
| 5. Thoát nước kém dần | M2 | 55,76% ± 4,16% | 99,78% ± 0,35% | 0,5 | 155,4 | 26,61 |
| 6. Nhiễu và mất tín hiệu | M0 | 29,99% ± 4,01% | 100,00% ± 0,00% | 0,0 | 269,6 | 32,17 |
| 6. Nhiễu và mất tín hiệu | M1 | 33,22% ± 3,61% | 100,00% ± 0,00% | 0,0 | 231,6 | 31,51 |
| 6. Nhiễu và mất tín hiệu | M2 | 32,45% ± 3,23% | 100,00% ± 0,00% | 0,0 | 239,4 | 31,92 |

**B. Nguồn mưa tương lai thật (đối chiếu lý thuyết — không dùng được trong thực tế)**

| Kịch bản | M0 Prec / Rec | M1 Prec / Rec | M2 Prec / Rec |
|---|---:|---:|---:|
| 1. Khác đặc tính | 57,10% / 92,01% | 72,61% / 85,89% | 73,52% / 89,77% |
| 2. Cùng đặc tính | 74,77% / 94,54% | 76,39% / 92,50% | 74,62% / 93,83% |
| 3. Nước dâng trễ | 51,65% / 63,17% | 56,55% / 79,07% | 56,42% / 84,36% |
| 4. Mưa thay đổi đột ngột | 57,64% / 92,18% | 74,98% / 89,69% | 77,49% / 90,39% |
| 5. Thoát nước kém dần | 81,31% / 76,15% | 92,95% / 67,35% | 88,44% / 83,57% |
| 6. Nhiễu và mất tín hiệu | 47,26% / 97,88% | 62,42% / 95,77% | 59,26% / 96,69% |

**Nhận xét trung thực về M0 / M1 / M2:**
- Dưới **Mưa dự kiến**, **M1** giảm số ca báo nhầm và tăng Precision so với **M0** ở 5/6 kịch bản (rõ nhất ở kịch bản 1: +3,91%, kịch bản 5: +4,73%, kịch bản 6: +3,23%); riêng kịch bản 3 (nước dâng trễ), M1 báo nhầm trung bình nhiều hơn M0 (`223,2` so với `221,3`), chỉ nhỉnh hơn về Recall (`99,60%` so với `97,92%`).
- **M2 không vượt M1 một cách đồng đều**: dưới `Mưa dự kiến`, Precision của M2 thấp hơn M1 ở kịch bản 1 (`36,12%` vs `36,17%`), kịch bản 2 (`41,41%` vs `41,51%`), kịch bản 5 (`55,76%` vs `59,44%`) và kịch bản 6 (`32,45%` vs `33,22%`). Điểm M2 làm tốt hơn M1 rõ nhất là giảm bỏ sót khi môi trường biến đổi ở kịch bản 5 (từ `5,8` xuống `0,5` ca ở mưa dự kiến; từ `65,8` xuống `31,7` ca ở mưa tương lai thật), đổi lại bằng tăng số ca báo nhầm.
- Nhìn chung, độ sai số lớn nhất đến từ việc ngoại suy mưa tương lai cố định theo cường độ 5 phút gần nhất (so sánh Precision ~30–40% ở `Mưa dự kiến` với ~70–90% ở `Mưa tương lai thật`).

### 2.2. Kiểm định theo từng phút trong cửa sổ 15 phút (B2) và chọn tuyến (RQ3) (`static/study.json`, `docs/study/b2.csv`, `docs/study/rq3.csv`)

| Kịch bản | B2 F1 (M0 / M1 / M2) | RQ3 Gặp ngập — Nhanh nhất | RQ3 Gặp ngập — Tránh ngập / NgậpMap | RQ3 Cùng lượt (A / B / C) | RQ3 Bỏ qua (B / C) |
|---|---|---:|---:|---:|---:|
| 1 | 26,15% / 36,62% / 36,78% | 7,74% | 0,31% / 0,31% | 0,31% / 0,31% / 0,31% | 9,71% / 9,71% |
| 2 | 41,15% / 42,17% / 39,86% | 6,19% | 0,27% / 0,27% | 0,27% / 0,27% / 0,27% | 7,87% / 7,87% |
| 3 | 20,68% / 23,25% / 22,96% | 5,06% | 0,19% / 0,19% | 0,19% / 0,19% / 0,19% | 6,25% / 6,25% |
| 4 | 23,44% / 33,48% / 34,32% | 8,29% | 0,30% / 0,30% | 0,30% / 0,30% / 0,30% | 10,47% / 10,47% |
| 5 | 43,76% / 52,00% / 49,50% | 18,50% | 0,43% / 0,43% | 0,43% / 0,43% / 0,43% | 21,41% / 21,41% |
| 6 | 21,71% / 32,43% / 29,24% | 7,74% | 0,16% / 0,16% | 0,16% / 0,16% / 0,16% | 15,51% / 29,74% |

- **B2**: So với M0, khoảng tin cậy bootstrap 95% ghép cặp theo seed của `M1 − M0` F1 trên `docs/study-v2/confidence.csv` cho thấy ở kịch bản 1, 3, 4, 5, 6 cả dev và holdout đều dương hoàn toàn; riêng **kịch bản 2 (kiểm chứng âm, cùng bể)**, **dev** đạt `+0,0102` (CI `[0,0008; 0,0242]`, không chứa 0) còn **holdout** đạt `+0,0013` (CI `[−0,0054; 0,0058]`, chứa 0). M2 thấp hơn M1 ở kịch bản 2, 3, 5 và 6, chỉ nhỉnh nhẹ ở kịch bản 1 (+0,16%) và kịch bản 4 (+0,84%).
- **RQ3**: Với điểm đến mặc định **Thanh Nhàn**, chỉ có 1 tuyến đi qua điểm theo dõi (`Qua Bạch Mai`, 3,95 phút) và 1 tuyến không có điểm theo dõi (`Qua Trần Khát Chân`, 6,38 phút). Sau khi sửa lỗi không cho phép đề xuất tuyến thiếu dữ liệu ngập, cả "Tránh ngập hiện tại" và "NgậpMap" đều từ chối đề xuất (`Bỏ qua` 6,25%–29,74%) khi `Qua Bạch Mai` đang ngập hoặc thiếu dữ liệu, nên trên các lượt có đề xuất (`Cùng lượt`), cả ba chiến lược đều chọn `Qua Bạch Mai` và có tỷ lệ gặp ngập bằng nhau (`0,16%–0,43%`).

## 3. Phân loại nguồn dữ liệu và giả định

| Thành phần | Nguồn thật | Giả định / Mô phỏng |
|---|---|---|
| Nền bản đồ & tên đường | OpenStreetMap (ODbL, xuất 27/12/2026) | Rút gọn hình học ở 5 chữ số thập phân |
| 5 điểm theo dõi (`0–4`) | Tên đường, ngày ngập, liên kết báo chí trong `data/diem_ban_do.csv` và `diem_ngap.csv` | Tọa độ gần đúng trên OSM; tham số bể chứa `TANKS` là giả định |
| Điểm `5` (`Đại Cồ Việt - Giải Phóng`) | 1 bài báo (7/10/2025) — gắn nhãn **Nguồn chưa chắc chắn** | Không gọi là điểm hay ngập; tham số bể là giả định |
| 5 trận mưa phát lại | Tổng lượng mưa, khoảng giờ, trạm đo, thực tế ghi nhận từ báo chí | Phân bố mưa từng phút (theo seed) và độ sâu (cm) là mô phỏng |
| Điều kiện hiệu chỉnh 10/7/2026 | Bản tin ghi 47,6 mm / 75 phút, không nêu điểm ngập ở Hai Bà Trưng | **Giả định** ngã năm Bà Triệu không ngập (vì bài báo không nhắc tới) |
| Tuyến đường OSRM | Hình học và thời gian lái ô tô từ OSRM (`data/osrm0.json`, `osrm17.json`) | Chưa tính kẹt xe, không phải tốc độ xe máy; bán kính ghép điểm 50 m |
| Thời tiết "Hiện tại" | Open-Meteo Forecast API (cache 10 phút) | Mô hình cấp khu vực, thường thấp hơn trạm đo khi mưa rất lớn |
| Mốc ngập & điểm phạt | Mốc "ngập úng" 30 cm / >30 phút của Sở Xây dựng Hà Nội (7/2026) chỉ dùng để đối chiếu | Mốc 10 cm quy ước mô phỏng (không phải ngưỡng an toàn cho xe máy hay ô tô), điểm nguy cơ `0,1 / 0,4 / 0,8`, hệ số phạt `20` đều là giả định |

## 4. Phần chưa kiểm chứng

- Chưa có cảm biến đo mực nước và đo mưa thực địa tại 6 điểm; chưa thể khẳng định độ chính xác dự báo ngoài đời thực.
- Mô hình hai bể chưa được kiểm chứng với mưa cực lớn (như trận 30/9/2025 ghi 420 mm, mô phỏng ra tới ~129 cm và tổng mưa giữa các nguồn báo chí không thống nhất).
- Chưa có điểm theo dõi cho các tuyến ngoài 6 điểm theo dõi (`Qua Trần Khát Chân`).
- Chưa có thử nghiệm người dùng thực tế ngoài đường bằng điện thoại di động.

## 5. Cập nhật Khối A & Khối B (nền `972142a`, tag `v1-baseline-972142a`)

### 5.1. Khối A — Thực nghiệm `study-v2` (Gate G1: PASS · F3 Gate 0: FAIL)

Mọi kết quả mới ghi riêng vào `docs/study-v2/` theo [PROTOCOL.md](study-v2/PROTOCOL.md); giữ nguyên `results/`, `docs/study/`, `static/study.json`, `DESTINATIONS[0..1]` và các CSV gốc.

- **Đối soát `56/60` dòng mưa (`data/mua_do_duoc.csv`):** Từ `Mưa Ngập Hai Bà Trưng.docx`, giữ 56 dòng và loại 4 dòng: `2024-09-16` (`>100`, thiếu giá trị vô hướng), `2026-07-25` (`30-60`, khoảng giá trị), `2025-09-29..30` (`407`, nghi nhầm đơn vị `mm/giờ`), và `2025-08-26 06:30` (`315,4 mm`, mốc trung gian thay bằng `420 mm` lúc `10:00`).
- **Hành lang đối chứng Destination 2 (`Ngô Quyền`, `data/osrm_control.json`):** Sửa `sources.py::routes()` cộng nối `annotation['duration']` qua toàn bộ `legs`. Hai nhánh cùng `5,81 phút` (`348,9 s`): qua Vùng 3 Bà Triệu – Nguyễn Du (`eta=3`, `0,0 m`) và qua Vùng 4 Hàng Chuối (`eta=4`, `0,5 m`). **Lưu ý hạn chế ETA (Gate G1):** tổng `annotation['duration']` thấp hơn `leg.duration` (leg 1 qua Bà Triệu dài `214,4 s` → làm tròn 4 phút thay vì 3 phút theo annotation).
- **RQ3 trên Dest 2 (holdout `seed 100..109`, 254.951 lượt, 233.165 lượt ghép cặp, `λ=20`):**
  - **A (Nhanh nhất):** gặp ngập `2,35%`, bỏ qua `0%`, cùng lượt `0,0257%` (`60/233.165`).
  - **B (Tránh ngập hiện tại):** gặp ngập `0,14%`, bỏ qua `3,25%`, cùng lượt `0,0257%` (`60/233.165`).
  - **C (`choose()`):** gặp ngập `0,16%`, bỏ qua `3,88%`, cùng lượt `0,0365%` (`85/233.165`).
  - **D (Tôn trọng cờ `high`):** gặp ngập `0,0365%`, bỏ qua `8,55%`, cùng lượt `0,0365%` (`85/233.165`).
  - **Kết quả âm:** C và D có tỷ lệ gặp ngập **cao hơn** A/B trên cùng lượt ghép cặp (`85` so với `60` trên `233.165` lượt). **Lưu ý `λ` (Gate G1):** kết quả giống nhau ở `λ ∈ {5, 10, 20, 30, 60}` là đặc tính toán học vì hai nhánh đều `5,81 phút` (`5,81 + λ·P` giữ nguyên thứ tự với mọi `λ > 0`) — **không** gọi đây là "bền vững theo λ".
- **F3 Gate 0 (chọn giờ xuất phát) — ❌ FAIL:** Trên holdout chính thức (`H=15`, gộp Dest 0–2 và 6 kịch bản, `676.751` lượt hợp lệ ghép cặp): chọn chờ `W > 0` chỉ `346` lượt (`0,0511%` < ngưỡng `5%`), `expected_win=346`, `actual_sim_win=1`, `actual_sim_loss=32`, `recheck_while_flooded=45.465`. Tỷ lệ gặp ngập khi đi ngay `0,4189%` so với phương án chọn `0,4235%` (mức giảm `−0,00452` điểm %, CI 95% `[−0,00673; −0,00238]`). Dừng F3 ở nghiên cứu ngoại tuyến, **không dựng API/UI F3**.
- **Sai số ngoại suy `I5` (holdout, mm):** `h=5p` MAE `0,574` / Bias `+0,002` / RMSE `1,838`; `h=10p` `1,408` / `+0,086` / `4,146`; `h=15p` `2,313` / `+0,310` / `6,456`; `h=30p` (`experimental`) `4,798` / `+1,569` / `12,723`. **Lưu ý (Gate G1):** Kịch bản 1, 2, 3, 5 trùng số do dùng chung chuỗi mưa (không phải 4 bằng chứng độc lập).
- **Trung thực phương tiện (G3):** `static/hanoi.js` ghi rõ mốc `10 cm` là quy ước mô phỏng (không phải ngưỡng an toàn cho xe máy/ô tô); `static/index.html` ghi `"Mở Google Maps (xe máy, tuyến có thể khác)"`.

### 5.2. Khối B — Phòng thử `QUORUM=2`, SQLite 4 bảng & `/admin` cục bộ (Gate G2: PASS)

- **Phòng thử `QUORUM=2` (`/api/rooms*`, UI `#roomPanel`):** Chỉ bật khi `NGAPMAP_ENABLE_REPORTS=1` (tắt trả `403`, giao diện ẩn hoàn toàn ở `Hiện tại` và bản công khai). Mã mời 128-bit chỉ gửi qua POST body (tuyệt đối không qua URL), cookie `HttpOnly; SameSite=Lax`, tối đa 50 phòng / 10 thành viên, TTL 60 phút, trường định tính `water_level` (`duoi_mat_ca`, `den_mat_ca`, `tren_mat_ca`, `chua_ro` — không quy đổi cm). Server tự tính mã thiết bị từ token thành viên để ngăn giả mạo phiếu.
- **SQLite 4 bảng (`PRAGMA foreign_keys=ON`, `PRAGMA user_version=1`):** `session_reports` (UPSERT giữ `id`, cột `review_status`), `config_versions` (partial unique index 1 bản `active=1`), `forecast_logs` (F7 bất biến bằng 2 triggers `BEFORE UPDATE`/`BEFORE DELETE`, trần 10.000 dòng, chỉ ghi qua `POST /api/forecasts/issue`), `admin_audit_logs` (FK tới `session_reports` và `config_versions`). `/api/health` giữ tuyệt đối chỉ đọc (`?mode=ro`).
- **`/admin` & `/api/admin/*` (F6–F7 cục bộ):** Thiếu hoặc sai định dạng `NGAPMAP_ADMIN_PASSWORD_HASH` → HTTP `404` trên toàn bộ route quản trị và `POST /api/forecasts/issue`. Xác thực `hashlib.scrypt` + `hmac.compare_digest`, khóa tạm `429` sau 5 lần sai (15 phút), cookie `HttpOnly; SameSite=Strict`, CSRF header + kiểm tra `Origin`, che `deviceMasked`, chống CSV formula injection, CSP nghiêm ngặt (`default-src 'self'`, chỉ dùng `textContent`). Render Free giữ `NGAPMAP_ENABLE_REPORTS="0"` và không đặt hash admin.
- **Lưu ý bảo mật Gate G2 (không có lỗi chặn):**
  - **N1:** Khi phòng hết hạn hoặc server khởi động lại, `session` cũ được xử lý như phiên solo và chấp nhận `device` tùy ý do client gửi (nên chưa dùng làm cơ chế chống giả mạo trên bản công khai).
  - **N2:** Cập nhật phiếu qua UPSERT giữ nguyên `id` nhưng hiện giữ nguyên `review_status` cũ.
  - **N3:** `QUORUM=2` luôn diễn đạt là `"2 mã thiết bị trong phòng thử"`, không khẳng định `"2 người khác nhau"`.
  - Nút xuất CSV/JSON trên `/admin` giới hạn 100 bản ghi mới nhất; `/static/admin.html` công khai nhưng không chứa dữ liệu/API; khi triển khai `/admin` sau proxy HTTPS cần bật proxy headers để `Origin` và cookie `Secure` hoạt động đúng; hash mặc định `scrypt n=16384, r=8, p=1` (có thể nâng `p=5` khi vận hành thật).

### 5.3. Kết quả kiểm thử sau Khối A & Khối B

- **Backend:** `pytest -q` → **119 passed, 1 warning** (`6,87s`, gồm `test_departures.py`, `test_rooms.py`, `test_database.py`, `test_admin.py` và toàn bộ test nền).
- **Playwright (3 cấu hình server tạm):** **15/16 lượt đạt** (`mobile_upgrade.cjs` 13/13, `layout.cjs`, `contrast.cjs`, `route.cjs`, `hanoi.cjs`, `history.cjs`, `story.cjs`, `study.cjs`, `offline.cjs`, `rooms.cjs` 2 lượt enabled 2 context & disabled, `admin.cjs` 2 lượt enabled & disabled `404`, `session.cjs`, `clock.cjs`). Riêng **`work/check.cjs` thất bại** (script v1 cũ kỳ vọng trang `/` mở thẳng chế độ mô phỏng); `tiles.cjs` và `keyboard.cjs` chưa chạy lại ở lượt kiểm thử này.

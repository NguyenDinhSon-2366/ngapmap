# NgậpMap — tra cứu mưa, lịch sử ngập và tuyến ô tô ở Hà Nội

Phiên mới mở **Bản đồ** ở chế độ **Hiện tại**. Bạn có thể xem mưa Open-Meteo và tra cứu lịch sử báo chí. Màn hình này không hiện độ sâu (cm), thanh phút hay lời khuyên mô phỏng. NgậpMap chưa có cảm biến đo ngập. Mưa mô hình và việc thiếu ghi nhận lịch sử đều không cho biết đường đang ngập hay khô.

Trên điện thoại (360–430 px), thanh dưới có ba tab **Bản đồ | Tìm tuyến | Học thuật**. Chọn **Bản đồ** hoặc **Tìm tuyến** sau khi xem **Học thuật** sẽ trở về **Hiện tại**. Thanh trên gồm **NgậpMap | ⓘ | Demo 90s**. Nút **ⓘ** (44×44 px) mở **Dữ liệu và nguồn**.

**02/01/2027 (Khối A & Khối B).** Nền baseline `972142a` (tag `v1-baseline-972142a`). Đã hoàn tất thực nghiệm mở rộng `docs/study-v2/` (Gate G1: PASS, **F3 Gate 0: FAIL** nên dừng F3 ngoại tuyến), sửa nhãn trung thực phương tiện (mốc `10 cm` là quy ước mô phỏng, tuyến Google Maps xe máy có thể khác tuyến ô tô OSRM), thêm **Phòng thử `QUORUM=2`**, **SQLite 4 bảng** (F7 bất biến bằng trigger), và **`/admin` nội bộ (F6–F7)** khóa cứng `404` trên bản công khai [Render](https://ngapmap.onrender.com) (`NGAPMAP_ENABLE_REPORTS="0"`, không đặt hash admin). Xem [báo cáo bàn giao](docs/BAN-GIAO.md) và [ghi chú Mobile-First](docs/NGAPMAP-MOBILE.md).

Ứng dụng đặt tâm bản đồ trước khi gọi `/api/settings`, kể cả khi `live=false` hoặc mở `/?demo=1`. Khung **Hiện tại** không phải chờ cấu hình. Trang dùng `static/manifest.json` tối giản và gắn `?v=20261231` cho CSS và JavaScript chính. Trình duyệt cũ có phương án dự phòng với `100vh`, lớp CSS thay cho `:has()` và cách mở hộp thoại khi thiếu `showModal()`.

## Chạy trên Windows PowerShell

Yêu cầu Python 3.10 trở lên. Mở PowerShell trong thư mục `NgapMap` (chứa `app.py`). Cài gói một lần:

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
~~~

Chạy máy chủ web cục bộ:

~~~powershell
.\.venv\Scripts\python.exe app.py
~~~

Mở `http://127.0.0.1:8000/` trong trình duyệt (dừng bằng `Ctrl+C`). Nếu cổng 8000 đang bận, đặt biến môi trường `$env:PORT=8041` trước khi chạy. FastAPI phục vụ cả giao diện tĩnh và API. Leaflet 1.9.4, phông chữ Be Vietnam Pro và nền bản đồ `static/hanoi.geojson` (hệ tọa độ **WGS84**, khung vĩ độ `20.990–21.022`, kinh độ `105.835–105.882`) được lưu cục bộ nên bản đồ, phát lại và chế độ demo chạy được khi không có Internet.

## Bản đồ, điểm theo dõi và nguồn dữ liệu

- **Bản đồ cả Hà Nội** dùng ô OpenStreetMap. Khi khung nhìn giao vùng Bách Khoa, trình duyệt chỉ tải nền dự phòng `static/hanoi.geojson` nếu ô bản đồ lỗi (`tileerror`) hoặc mất mạng. Khi các ô tải thành công, số yêu cầu GeoJSON là 0.
- **Nền lưu sẵn**: Tạo một lần từ Overpass API bằng `fetch_map.py` (đọc `work/osm.json` nếu có) và lưu rút gọn vào `static/hanoi.geojson`. Web tự vẽ trên `<canvas>`, không gọi Overpass khi chạy. Có tìm tên đường không phân biệt dấu và định vị GPS. Luôn hiển thị `© OpenStreetMap contributors`.
- **6 điểm theo dõi** (`data/diem_ban_do.csv`, chỉ số `zone` từ `0` đến `5`, tọa độ gần đúng):
  1. `0` — Minh Khai (chân cầu Vĩnh Tuy)
  2. `1` — Mạc Thị Bưởi
  3. `2` — Bạch Mai - Thanh Nhàn
  4. `3` — Ngã năm Bà Triệu - Nguyễn Du
  5. `4` — Hàng Chuối
  6. `5` — Đại Cồ Việt - Giải Phóng (**Nguồn chưa chắc chắn**, không gọi là điểm hay ngập)
- **Tuyến mẫu trong Học thuật** đi từ cổng Bách Khoa đến **Thanh Nhàn** (qua Bạch Mai, điểm 2, hoặc qua Trần Khát Chân) và **Vĩnh Tuy** (qua Minh Khai, điểm 0, hoặc qua Trần Khát Chân), cùng hành lang đối chứng **Ngô Quyền** (`destination = 2`, từ Đại Cồ Việt qua Bà Triệu – Nguyễn Du hoặc Hàng Chuối, dùng trong `study-v2`). Các tuyến qua Trần Khát Chân chưa có điểm theo dõi. Thời gian ô tô từ OSRM chưa tính kẹt xe. Chạy `.\.venv\Scripts\python.exe sources.py` để tạo lại `data/routes.json` từ `data/osrm17.json`, `data/osrm0.json` và `data/osrm_control.json`.
- **9 điểm lịch sử** (`data/diem_lich_su.csv`): 3 nơi báo chí từng ghi nhận ngập (ô vuông đặc) và 6 nơi từng được cảnh báo (ô vuông rỗng). Vị trí gần đúng theo tên phố, chỉ có ngày và nguồn. Không có độ sâu mô phỏng, không tham gia tính nguy cơ, chi phí tuyến hay thí nghiệm. Hiện khi bản đồ đủ gần (mức phóng từ 14), được ẩn khi chạy demo.
- **Trong mô phỏng**, tuyến thiếu điểm theo dõi có `score = None`, không được so chi phí hay đề xuất. Khi tuyến có dữ liệu bị loại vì ngập, giao diện ghi `Tránh <tên điểm>` và nêu rõ tuyến thay thế chưa có điểm theo dõi. Nếu không đánh giá được tuyến nào, giao diện ghi **Chưa đủ căn cứ để đề xuất**.

## Tìm tuyến toàn Hà Nội

Tab **Tìm tuyến** mở thẳng **Toàn Hà Nội**. Để xem tuyến mẫu Bách Khoa, vào **Học thuật**.

1. Nhập tên đường tại **Điểm đi** và **Điểm đến**. Có thể gõ không dấu, dùng phím mũi tên xuống để tới gợi ý, Tab để di chuyển và Enter để chọn. Với đường trùng tên, xem nhãn `gần <quận/huyện>` và kiểm tra dấu A hoặc B trên bản đồ.
2. Có thể lấy vị trí hiện tại làm điểm đi. Để chọn chính xác hơn, bấm nút bản đồ bên cạnh từng ô rồi bấm vào bản đồ, hoặc dùng các phím mũi tên để di chuyển và Enter để chọn tâm. Esc hủy chọn.
3. Dùng **⇄ Đảo A–B** để đổi chiều. Khi đã có hai tọa độ, **Tìm tuyến ô tô** gọi OSRM mà không chờ `duong.json`. Liên kết phụ **Mở Google Maps (xe máy, tuyến có thể khác)** chuyển hai điểm sang Google Maps.
4. Các tuyến hiện theo thứ tự OSRM, chưa tính kẹt xe. Bấm tiêu đề để chọn tuyến (nét xanh liền). Các tuyến khác có nét đứt xám. Ghim tím chỉ đánh dấu vị trí gần đúng của đường có ghi nhận lịch sử và có đúng một vị trí trong `static/duong.json`. Bấm ghim để xem ngày và nguồn. Với đường nhiều nhánh, xem cảnh báo bằng chữ và bấm nút xem nguồn trên thẻ tuyến.

Ứng dụng so khớp tên đường không phân biệt dấu và chữ hoa, chữ thường. Khi lịch sử hoặc danh mục đường tải muộn, ứng dụng cập nhật ghim tại chỗ và giữ nguyên khung nhìn. **Thử lại lịch sử** và **Thử lại thời tiết** không gọi lại OSRM. Bản tin có thể nói về đoạn đường khác. NgậpMap không tính độ sâu, nguy cơ hay chi phí ngập cho tuyến toàn thành phố.

**Quyền riêng tư.** Khi tìm tuyến, trình duyệt gửi tọa độ A/B tới OSRM và tọa độ điểm đến tới Open-Meteo. Cả hai dịch vụ cần mạng. Nếu bạn chọn lưu, tối đa 2 tuyến quen, gồm cả tọa độ A/B, được lưu cục bộ trong `localStorage` của trình duyệt này.

## Tra cứu lịch sử ngập Hà Nội 2025-2026

Mở **ⓘ → Lịch sử ngập Hà Nội 2025-2026**. Nhập tên đường có dấu hoặc không dấu, chọn năm và mở **Trận mưa** để xem mưa lớn nhất, trạm và số điểm ngập theo nguồn. Tên đường lọc danh sách điểm, năm lọc cả bảng mưa. Các dự án thiếu ngày vận hành chỉ hiện khi chọn cả hai năm.

- Có 266 ghi nhận ngập và 11 **Cảnh báo trước**. Mỗi thẻ kèm ngày, giờ, độ tin cậy và liên kết nguồn. Ô trống ghi **Nguồn không nêu**. Xem độ sâu trong chế độ Phát lại hoặc Mô phỏng.
- Mỗi đường chỉ tính một lần cho mỗi ngày có ghi nhận ngập. Loại **Cảnh báo trước** khỏi số ngày và không cộng kho Hà Nội 2025–2026 với kho Hai Bà Trưng.
- Bản đồ và tìm tuyến dùng chung 3.140 tên đường trong `static/duong.json` (tạo lại bằng `python fetch_map.py duong`). Ô `#street` gợi ý ngay khi gõ và ghi `gần <quận/huyện>` để phân biệt đường trùng tên. Thẻ phố có **Đến đây** và **Xem nguồn**. Nếu `/api/history` lỗi, thẻ phố hiện **Thử lại lịch sử**, kể cả với đường nhiều nhánh như Nguyễn Trãi.
- Bật **Lịch sử** để xem các dấu tím mà vẫn giữ khung bản đồ. Bấm **Xem toàn Hà Nội** nếu muốn mở rộng. Có 86/99 đường được đánh dấu gần đúng theo tên. Những nơi chưa xác định được vẫn có trong danh sách.
- Không có dữ liệu không có nghĩa là đường không ngập. Cách thống kê có thể khác giữa hai năm. Không suy ra xu hướng từ số điểm trong bản tin. Dữ liệu chỉ phục vụ tra cứu, không dùng để huấn luyện, dự báo hoặc chọn tuyến.

## Hiện tại và Học thuật

Trong **Hiện tại**, tìm phố hoặc bấm **Vị trí của tôi** để xem mưa. Kéo bản đồ không tự gọi Open-Meteo. Khi tâm bản đồ cách vị trí đang xem mưa từ 500 m, bấm **Xem mưa vùng này** để tra cứu. **Cập nhật lại** tải lại khu vực đã chọn. **Về Bách Khoa** đưa bản đồ về vùng mặc định.

Chọn phố sẽ tải mưa ngay, song song với lịch sử. Nút `#retryStreetHist` chỉ thử lại lịch sử. Nếu bạn đổi phố, phản hồi cũ không ghi đè lựa chọn mới. Khi quay lại tab trình duyệt ở **Bản đồ → Hiện tại**, ứng dụng tự làm mới mưa nếu lần cập nhật trước đã quá 15 phút.

Trình duyệt gọi Open-Meteo trực tiếp cho phố, vị trí GPS hoặc tâm bản đồ được chọn. Tọa độ GPS và tâm bản đồ được làm tròn đến 3 chữ số thập phân. Với Bách Khoa (`21.005, 105.845`, `Asia/Bangkok`), máy chủ chỉ trả nhanh bản lưu `weather-cache.json` dưới 10 phút khi `old=false`.

Mưa **15 phút và 1 giờ vừa qua** hiển thị riêng. Nhãn cường độ tham khảo dùng tổng mưa 1 giờ của Open-Meteo, không nhân lượng mưa 15 phút với 4. Dự báo và biểu đồ bỏ các giờ đã qua, ghi số giờ còn lại (tối đa 48 giờ) kèm giờ, ngày cụ thể. Không suy diễn ngập cục bộ hay độ sâu từ mưa mô hình.

Trong **Học thuật**, chọn một trong hai chế độ sau.

1. **Phát lại trận mưa** dùng tổng mưa và khoảng giờ theo bản tin trong `data/tran_mua_phat_lai.csv`. Mưa từng phút và độ sâu là mô phỏng. Mục **Thực tế ghi nhận** dùng để đối chiếu.
   - `11` — 29/5/2022 (`104 mm`, 13:50–15:50, 120 phút, trạm 65 Vân Hồ III) — mặc định.
   - `12` — 13/6/2022 (`96,3 mm`, 19:55–21:51, 116 phút, trạm 65 Vân Hồ).
   - `13` — 25/7/2026 (`115,4 mm`, 04:30–06:30, 120 phút, phường Hai Bà Trưng).
   - `14` — 10/7/2026 (`47,6 mm`, 16:45–18:00, 75 phút, Hai Bà Trưng).
   - `15` — 30/9/2025 (`420 mm`, 11:30–17:30, 360 phút, phường Hai Bà Trưng) — có ghi chú cảnh báo trực tiếp: tổng mưa giữa các nguồn không thống nhất, mô hình chưa được kiểm chứng với mưa cực lớn, không dùng độ sâu mô phỏng (tới ~129 cm) làm độ sâu thực tế.
2. **Mô phỏng** gồm 6 kịch bản giả định (`1–6`), so sánh M0, M1, M2 và kiểm định B2/RQ3.

## Trình diễn trước hội đồng (90 giây)

Nhấn **Demo 90s** hoặc mở [/?demo=1](http://127.0.0.1:8000/?demo=1) để vào thẳng demo bất kể phiên cũ. Sáu cảnh mô phỏng tự phát, mỗi cảnh 15 giây. Có thể tạm dừng, sang bước sau hoặc thoát bằng **Thoát** hay `Escape`, kể cả khi trước đó chưa tải bản phát lại.

Trận minh họa dùng **trận 29/5/2022** (`scenario = 11`, `seed = 30`), theo dõi điểm **Bạch Mai - Thanh Nhàn** (`zone = 2`, điểm đến Thanh Nhàn). Các mốc được tính tự động từ dữ liệu dự báo và xếp hạng tuyến:

| Cảnh | Phút | Diễn biến |
|---|---|---|
| 1 | 0 | Mưa mô phỏng bắt đầu (`0,55 mm/phút`), chưa có vùng nào ngập. |
| 2 | 42 | Bạch Mai - Thanh Nhàn có cảnh báo sớm nguy cơ cao trong 15 phút tới (`1,9 cm`). |
| 3 | 45 | Nguy cơ trên tuyến qua Bạch Mai tăng (chi phí từ `5,95` lên `11,95`), hiện tuyến thay thế `Qua Trần Khát Chân` (chưa có điểm theo dõi). |
| 4 | 62 | Bạch Mai - Thanh Nhàn ngập (`10,1 cm`), loại tuyến qua Bạch Mai. |
| 5 | 120 | Mưa tạm tạnh (`0 mm/phút`), nước vẫn còn (`19,3 cm`), cảnh báo được giữ nguyên. |
| 6 | 179 | Nước đã rút (`5,4 cm`), hiển thị số phút đã báo trước (`20 phút`). |

## Mô hình, hiệu chỉnh và giới hạn

1. **Mô hình hai bể chứa (6 vùng, `TANKS` trong `config.py`)**: Mỗi phút bể 1 nhận mưa nhân hệ số dòng chảy rồi chuyển `1/delay` sang bể 2; bể 2 trừ năng lực thoát, chặn đáy ở 0 và nhân hệ số tập trung ra độ sâu (cm). Tham số 6 bể là giả định, được hiệu chỉnh theo 3 điều kiện (có test tự động):
   - 45 mm rải đều 2 giờ: không điểm nào ngập.
   - Trận 29/5/2022 (104 mm / 2 giờ): Minh Khai ngập.
   - Trận 10/7/2026 (47,6 mm / 75 phút): **giả định** ngã năm Bà Triệu không ngập (lưu ý: bài báo chỉ không nêu điểm ngập ở Hai Bà Trưng, không chứng minh chắc chắn không ngập).
2. **Ngưỡng ngập 10 cm vs định nghĩa Sở Xây dựng Hà Nội**: Dự án dùng **10 cm** làm quy ước ngập trong mô phỏng (không phải ngưỡng an toàn cho xe máy hay ô tô). Theo Sở Xây dựng Hà Nội (7/2026), **"ngập úng"** là từ **30 cm** trở lên và kéo dài quá **30 phút**; dưới mức đó gọi là **"dềnh nước"**.
3. **Học ngưỡng và dự báo 15 phút**: Với mỗi vùng, lấy đỉnh tổng mưa trượt 30 phút tới khi nước đạt 10 cm (hoặc cả trận nếu khô). Tách biệt thì lấy trung điểm; chồng lấn thì cực tiểu hóa `2 × FN + FP` (ưu tiên ngưỡng nhỏ hơn khi hòa). Nếu thiếu nhóm thì dùng ngưỡng chung; nếu vẫn thiếu dùng ngưỡng mặc định **`34,82 mm`**. Với `h = 1..15`, `R30_du_kien(t+h) = R_(30-h)(t) + h × I5(t)`. Chỉ số nguy cơ = `max(đỉnh đo còn hiệu lực, max R30 dự kiến) / theta` (`<0,8`: Thấp; `0,8–<1`: Vừa; `>=1`: Cao — đây là **chỉ số**, không phải xác suất).
4. **Chọn tuyến**: `Chi phí = phút đi + 20 × tổng điểm nguy cơ lớn nhất theo từng vùng` (`0,1 / 0,4 / 0,8` đều là giả định). Tuyến không có điểm theo dõi không được tính chi phí và không được đề xuất. Khi tuyến tốt nhất đi qua điểm có nguy cơ **Cao** trong 15 phút tới, web ghi `"Cân nhắc tránh …"` thay cho `"Đề xuất"`.
5. **Giới hạn**: Mô hình hai bể không thay thế thủy lực đô thị; Open-Meteo là mô hình cấp khu vực thường thấp hơn trạm đo khi mưa rất lớn (xem bảng đối chiếu trong nút **Dữ liệu và nguồn**); 5 trận lịch sử đã dùng khi hiệu chỉnh nên không dùng để tuyên bố độ chính xác thực tế.

## Kiểm thử và tái tạo kết quả thí nghiệm

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe experiment.py
.\.venv\Scripts\python.exe study.py
.\.venv\Scripts\python.exe study.py --v2
~~~

- `experiment.py` chạy 6 kịch bản × 10 seed × 80 trận kiểm tra (sau 20 trận học) × **6 vùng** × 3 mô hình (M0, M1, M2) × 2 nguồn mưa = **172.800 hàng** trong `results/tung_tran.csv`, đồng thời xuất `tong_hop.csv`, `chenh_lech.csv`, `du_bao.png` và `doi_chieu.png` (dùng mưa tương lai thật để đối chiếu, không dùng được trong thực tế).
- `study.py` chạy đánh giá theo từng phút trong cửa sổ 15 phút (B2) và đánh giá chọn tuyến (RQ3), xuất `docs/study/b2.csv`, `docs/study/rq3.csv` và `static/study.json`.
- `study.py --v2` chạy giao thức `docs/study-v2/PROTOCOL.md` (hành lang đối chứng `DESTINATIONS[2]` Ngô Quyền, dev/holdout tách biệt, Strategy D, độ nhạy `λ`, sai số `I5`, và F3 Gate 0) xuất riêng vào `docs/study-v2/`. Kết quả: **F3 Gate 0 FAIL** (`0,0511%` chọn chờ, CI `[−0,00673; −0,00238]` điểm %) nên không mở API/UI F3.
- Xem báo cáo bàn giao và bảng số liệu mới nhất tại [docs/BAN-GIAO.md](docs/BAN-GIAO.md). Các báo cáo cũ `docs/NANG-CAP.md` và `docs/KIEM-DINH.md` được giữ nguyên để đối chiếu lịch sử.

## API cục bộ

`app.py` thêm hai header bảo mật `X-Content-Type-Options: nosniff` và `Referrer-Policy: strict-origin-when-cross-origin`. Riêng `GET /` trả thêm `Cache-Control: no-cache` để trình duyệt kiểm tra lại phiên bản `index.html`.

- `GET /api/settings` giữ cấu hình giao diện, 6 kịch bản, 5 trận lịch sử, 6 điểm theo dõi, 3 điểm đến (`0–1` mẫu gốc và `2` hành lang đối chứng Ngô Quyền) và bổ sung `reportsEnabled: boolean`.
- `GET /api/health` chỉ đọc và giữ nguyên 4 trường JSON cấp cao nhất. Lỗi nguồn phụ, kể cả 4 CSV phụ của Hà Nội, trả `200 degraded`. Chỉ lỗi dữ liệu lõi trả `503 error`. Xem [danh sách CSV, cấu trúc phản hồi và cấu hình Render](docs/BAN-GIAO.md#api-và-vận-hành).
- `GET /api/replay?scenario=&seed=&destination=&session=`: trả cả trận theo phút (`scenario`: `1–6` hoặc `11–15`, `seed`: `0–99999`, `destination`: `0–2`, `session`: 32 ký tự hex thường).
- `GET /api/state` và `GET /api/routes`: cùng tham số và thêm `minute`.
- `POST /api/reports` mặc định tắt (`NGAPMAP_ENABLE_REPORTS=0`), trả HTTP 403 và không ghi SQLite. Khi đó `/api/replay`, `/api/state` và `/api/routes` cũng bỏ qua SQLite.
- Chỉ để thử cục bộ, đặt `$env:NGAPMAP_ENABLE_REPORTS="1"` trước khi khởi động máy chủ. Chế độ này mở thêm **Phòng thử `QUORUM=2`** (`POST /api/rooms`, `POST /api/rooms/join` qua POST body, `GET /api/rooms/current`, `POST /api/rooms/leave`, cookie `HttpOnly`) và trường định tính `water_level` (`duoi_mat_ca`, `den_mat_ca`, `tren_mat_ca`, `chua_ro` — không quy đổi cm). SQLite dùng **4 bảng** (`session_reports`, `config_versions`, `forecast_logs` bất biến bằng 2 triggers, `admin_audit_logs`) với `PRAGMA foreign_keys=ON` và `PRAGMA user_version=1`.
- **`/admin` cục bộ (F6–F7):** Mặc định trả HTTP **`404`** khi thiếu hoặc sai định dạng `NGAPMAP_ADMIN_PASSWORD_HASH`. Chỉ chạy cục bộ bằng lệnh:

~~~powershell
$env:NGAPMAP_ENABLE_REPORTS="1"
$env:NGAPMAP_ADMIN_PASSWORD_HASH=(.\.venv\Scripts\python.exe -c "import app, getpass; print(app.hash_admin_password(getpass.getpass()))")
.\.venv\Scripts\python.exe app.py
~~~

  Mở `http://127.0.0.1:8000/admin` (đăng nhập `admin` + mật khẩu vừa nhập). Các API ghi bắt buộc cookie `HttpOnly; SameSite=Strict`, `Origin` hợp lệ và header `X-CSRF-Token`. Bản công khai Render Free giữ `NGAPMAP_ENABLE_REPORTS="0"` và không đặt hash admin.
- Khi đọc SQLite, `app.py` bỏ qua ngay phiếu đã quá 24 giờ, kể cả trước lần ghi tiếp theo. Dòng cũ có `created_at = 0` vẫn được đọc.
- `GET /api/weather` trả thời tiết hiện tại và dự báo 48 giờ tại Bách Khoa. `weather.py` (`SOURCE_SKEW`) và `browserWeather()` cho phép giờ nguồn đi trước tối đa **5 phút**. Máy chủ đặt `old=true` nếu vượt dung sai này, giờ ghi cache nằm trong tương lai hoặc một trong hai mốc đã quá 2 giờ.
- Khi `old=true`, máy chủ tải lại từ Open-Meteo dù cache dưới 10 phút. Trong lúc gọi mạng, máy chủ nhả khóa. Yêu cầu đồng thời nhận bản lưu với `fallback=true` hoặc chờ tối đa 6 giây nếu chưa có bản lưu. Nếu ghi hoặc đổi tên tệp cache gặp `OSError`, máy chủ vẫn trả dữ liệu mới hợp lệ với `fallback=false`.
- `GET /api/sources` trả lịch sử Hai Bà Trưng gồm **44 dòng** (22 ghi nhận ngập, 21 cảnh báo trước, 1 dềnh nước), số đo mưa, ngưỡng công bố và bảng đối chiếu Open-Meteo. Trường riêng `historyLatest` là ngày ghi nhận ngập mới nhất của **kho Hà Nội 2025–2026** (`2026-09-17`), trả `null` nếu không đọc được dữ liệu hoặc không có ghi nhận ngập.
- `sources.py` dùng chung `HANOI_YEARS = (2025, 2026)` để kiểm tra năm và ngày trong kho Hà Nội.
- `GET /api/history` trả 5 bảng trong `data/hanoi_2025_2026/` khi mở lịch sử. `GET /api/history?summary=true` trả số ngày và ngày gần nhất theo đường khi tìm đường, tra cứu tuyến hoặc bật lớp.
- `GET /api/results`: đọc bảng `results/tong_hop.csv`.

## Kiểm định trình duyệt (cho người phát triển)

Sau khi hoàn tất Khối A & Khối B, `pytest -q` đạt **119 passed, 1 warning** (`6,87s`, cảnh báo deprecation từ Starlette/AnyIO). **15/16 lượt Playwright đạt** trên 3 cấu hình server tạm (`mobile_upgrade.cjs` 13/13, `layout.cjs`, `contrast.cjs`, `route.cjs`, `hanoi.cjs`, `history.cjs`, `story.cjs`, `study.cjs`, `offline.cjs`, `rooms.cjs` 2 lượt enabled 2 context & disabled, `admin.cjs` 2 lượt enabled & disabled `404`, `session.cjs`, `clock.cjs`). Riêng **`work/check.cjs` thất bại** (script v1 cũ kỳ vọng trang chủ mở thẳng chế độ mô phỏng); `tiles.cjs` và `keyboard.cjs` chưa chạy lại ở lượt kiểm thử này. Chưa đo trên mạng 4G hoặc điện thoại thật. Xem [phạm vi kiểm chứng](docs/BAN-GIAO.md#53-kết-quả-kiểm-thử-sau-khối-a--khối-b).

Dùng Node.js, npm và Google Chrome. Từ `NgapMap/`, trỏ `NGAP_URL` tới máy chủ đang chạy với phản ánh tắt. Chạy `clock.cjs` sau các bài khác để tránh ảnh hưởng phép đo thời gian. `route.cjs` giả lập OSRM và Open-Meteo.

~~~powershell
npm ci --prefix work
$env:NGAP_URL='http://127.0.0.1:8000'
node work/mobile_upgrade.cjs
node work/hanoi.cjs
node work/route.cjs
node work/history.cjs
node work/tiles.cjs
node work/offline.cjs
node work/study.cjs
node work/layout.cjs
node work/story.cjs
node work/contrast.cjs
node work/keyboard.cjs
node work/clock.cjs
~~~

Riêng `node work/session.cjs` cần máy chủ cục bộ khởi động với `NGAPMAP_ENABLE_REPORTS=1`. Sau khi thử, đặt lại cờ về `0` và khởi động lại máy chủ.

## Ghi nguồn

- Bản đồ nền: **© OpenStreetMap contributors** (ODbL), trích xuất qua Overpass API.
- Tuyến đường tham khảo: **OSRM** (`router.project-osrm.org`, chế độ lái xe ô tô).
- Dữ liệu thời tiết & dự báo mưa khu vực: **Open-Meteo** (`open-meteo.com`).
- Số liệu mưa và điểm ngập lịch sử: tổng hợp từ các bài báo Việt Nam có gắn liên kết nguồn trong `data/*.csv` và hộp thoại **Dữ liệu và nguồn** trên web.

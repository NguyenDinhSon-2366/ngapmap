# NgậpMap — dự báo nguy cơ ngập cục bộ và hỗ trợ chọn tuyến xe máy

Bản công khai trên Render (gói Free, tự nghỉ khi không truy cập nên lần mở đầu có thể trễ ~50 giây): https://ngapmap.onrender.com

Demo sinh viên cho khu vực **Bách Khoa – Hai Bà Trưng, Hà Nội** (6 điểm theo dõi, bản đồ OpenStreetMap cả Hà Nội, có nền lưu sẵn khi mất mạng, thời tiết Open-Meteo và phát lại 5 trận mưa lịch sử). Hệ thống **không có cảm biến đo ngập thật**; diễn biến mưa từng phút, độ sâu (cm) và tham số 6 bể chứa đều là **mô phỏng**. Không dùng để quyết định đi lại ngoài thực tế.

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

- **Bản đồ cả Hà Nội**: Khi có mạng, trình duyệt tải ô bản đồ từ `tile.openstreetmap.org` cho đúng phần đang xem. Ô nào không tải được thì nền lưu sẵn của khu Bách Khoa, Hai Bà Trưng hiện ra thay thế. Ngoài khu này chưa có điểm theo dõi. Có thể tra cứu lịch sử theo tên đường mà không định vị trên bản đồ.
- **Nền lưu sẵn**: Tạo một lần từ Overpass API bằng `fetch_map.py` (đọc `work/osm.json` nếu có) và lưu rút gọn vào `static/hanoi.geojson`. Web tự vẽ trên `<canvas>`, không gọi Overpass khi chạy. Có tìm tên đường không phân biệt dấu và định vị GPS. Luôn hiển thị `© OpenStreetMap contributors`.
- **6 điểm theo dõi** (`data/diem_ban_do.csv`, chỉ số `zone` từ `0` đến `5`, tọa độ gần đúng):
  1. `0` — Minh Khai (chân cầu Vĩnh Tuy)
  2. `1` — Mạc Thị Bưởi
  3. `2` — Bạch Mai - Thanh Nhàn
  4. `3` — Ngã năm Bà Triệu - Nguyễn Du
  5. `4` — Hàng Chuối
  6. `5` — Đại Cồ Việt - Giải Phóng (**Nguồn chưa chắc chắn**, không gọi là điểm hay ngập)
- **Tuyến đường OSRM**: Hai điểm đến từ cổng Bách Khoa là **Thanh Nhàn** (`Qua Bạch Mai` qua điểm 2; `Qua Trần Khát Chân` không đi qua điểm theo dõi) và **Vĩnh Tuy** (`Qua Trần Khát Chân` không đi qua điểm theo dõi; `Qua Minh Khai` qua điểm 0). Thời gian đi tính theo ô tô từ OSRM, chưa tính kẹt xe. File gốc `data/osrm17.json` và `data/osrm0.json` lưu trong `data/`; chạy `.\.venv\Scripts\python.exe sources.py` để tạo lại `data/routes.json`.
- **9 điểm lịch sử** (`data/diem_lich_su.csv`): 3 nơi báo chí từng ghi nhận ngập (ô vuông đặc) và 6 nơi từng được cảnh báo (ô vuông rỗng). Vị trí gần đúng theo tên phố, chỉ có ngày và nguồn. Không có độ sâu mô phỏng, không tham gia tính nguy cơ, chi phí tuyến hay thí nghiệm. Hiện khi bản đồ đủ gần (mức phóng từ 14), được ẩn khi chạy demo.
- **Nguyên tắc tuyến thiếu điểm theo dõi**: Tuyến không đi qua điểm theo dõi nào có `score = None` với lý do `"Chưa có điểm theo dõi trên tuyến này"`, **không bao giờ** là `Đề xuất` và không so chi phí với tuyến có dữ liệu. Khi tuyến có dữ liệu bị loại vì ngập, giao diện cảnh báo `"Tránh <tên điểm>"` và hiển thị tuyến còn lại như `"Tuyến thay thế, chưa có điểm theo dõi"`. Khi mọi tuyến đều không đánh giá được, hiển thị `"Chưa đủ căn cứ để đề xuất"`.

## Tìm tuyến toàn Hà Nội

Trong **Chọn tuyến**, mặc định là **Tuyến mẫu có dự báo**. Chuyển sang **Toàn Hà Nội** để tra cứu đường đi bằng ô tô.

1. Nhập tên đường tại **Điểm đi** và **Điểm đến**. Có thể gõ không dấu, dùng phím mũi tên xuống để tới gợi ý, Tab để di chuyển và Enter để chọn. Với đường trùng tên, chọn một nơi theo tọa độ và kiểm tra dấu A hoặc B trên bản đồ.
2. Có thể lấy vị trí hiện tại làm điểm đi. Để chọn chính xác hơn, bấm nút bản đồ bên cạnh từng ô rồi bấm vào bản đồ, hoặc dùng các phím mũi tên để di chuyển và Enter để chọn tâm. Esc hủy chọn.
3. Bấm **Tìm tuyến**. Các tuyến giữ thứ tự của OSRM. Bấm tiêu đề một tuyến để xem đường màu xanh, các tuyến khác có nét đứt xám. Thời gian tính cho ô tô, chưa tính kẹt xe. Bấm tên đường từng ngập để xem ngày và nguồn. Bản tin có thể nói về đoạn khác hoặc đường cùng tên ở nơi khác.

Gợi ý lấy từ danh mục OpenStreetMap trong `static/duong.json`. Khi tìm tuyến, trình duyệt gửi tọa độ hai điểm tới OSRM và tọa độ điểm đến tới Open-Meteo. NgậpMap không lưu vị trí. Hai dịch vụ cần mạng. Nếu thời tiết lỗi, có thể thử lại riêng mà vẫn giữ kết quả tuyến.

Mưa tại điểm đến là dự báo mô hình của Open-Meteo. Chế độ toàn thành phố không tính độ sâu, nguy cơ hay chi phí ngập. Không có dữ liệu không có nghĩa là đường không ngập.

## Tra cứu lịch sử ngập Hà Nội 2025-2026

Mở **Dữ liệu và nguồn → Lịch sử ngập Hà Nội 2025-2026**. Nhập tên đường có dấu hoặc không dấu, chọn năm và mở **Trận mưa** để xem mưa lớn nhất, trạm và số điểm ngập theo nguồn. Tên đường lọc danh sách điểm, năm lọc cả bảng mưa. Các dự án thiếu ngày vận hành chỉ hiện khi chọn cả hai năm.

- Có 266 ghi nhận ngập và 11 **Cảnh báo trước**. Mỗi thẻ kèm ngày, giờ, độ tin cậy và liên kết nguồn. Ô trống ghi **Nguồn không nêu**. Xem độ sâu trong chế độ Phát lại hoặc Mô phỏng.
- Ô tìm đường trên bản đồ cho biết số ngày có ghi nhận ngập và ngày gần nhất. Nhiều tin cùng ngày trên cùng đường tính một lần. Cảnh báo không được tính.
- Bấm nút hình sóng cạnh **Tìm** để bật hoặc tắt **Điểm từng ngập**. Lớp này mặc định tắt. Chọn dấu tròn tím để xem ghi nhận. Vị trí gần đúng theo tên đường, mỗi đường một dấu. Đặt được 86 trong 99 đường. Đường trùng tên ở nhiều nơi mà tin không nêu rõ, hoặc không có tên trên OpenStreetMap, chỉ có trong danh sách. Ô tìm đường dùng 3.140 tên đường toàn Hà Nội trong `static/duong.json` (tạo lại bằng `python fetch_map.py duong`).
- Không có dữ liệu không có nghĩa là đường không ngập. Cách thống kê có thể khác giữa hai năm. Không suy ra xu hướng từ số điểm trong bản tin. Dữ liệu chỉ phục vụ tra cứu, không dùng để huấn luyện, dự báo hoặc chọn tuyến.

## Ba chế độ hiển thị

Trong **Hiện tại**, tìm tên đường, bấm **Vị trí của tôi** hoặc kéo bản đồ rồi thả để xem thời tiết tại khu vực vừa chọn. Bấm **Cập nhật lại** để tải lại đúng khu vực, hoặc **Xem toàn vùng** để trở về Bách Khoa. Có thể xem thời tiết ngoài vùng có 6 điểm theo dõi ngập.

Trình duyệt gọi Open-Meteo trực tiếp cho đường đã tìm, vị trí GPS hoặc tâm bản đồ sau khi kéo. Tọa độ GPS và tâm bản đồ được làm tròn đến 3 chữ số thập phân. Khi có lỗi, web báo tên khu vực chưa tải được. Chỉ Bách Khoa có bản lưu trên máy chủ.

Hai chế độ dữ liệu thực tế và phát lại được tách bạch rõ bằng nhãn trên thanh chọn chế độ, **không trộn số liệu trên cùng một thẻ**:

1. **Hiện tại (dữ liệu thời tiết thật)**: Máy chủ gọi Open-Meteo Forecast API cho tọa độ `21.005, 105.845` (`Asia/Bangkok`), lưu đệm 10 phút tại `weather-cache.json`, timeout 5 giây. Khi lỗi mạng sẽ dùng bản đã lưu và ghi giờ cập nhật; quá 2 giờ gắn nhãn `Dữ liệu cũ`. Hiển thị thời tiết hiện tại, mưa 1/3/24 giờ qua, dự báo 48 giờ tới và mức tham khảo cấp khu vực. **Không hiển thị độ sâu cm**; khi không có mưa lớn ghi `"Chưa có tín hiệu mưa lớn"` (không ghi `"an toàn"`).
2. **Phát lại trận mưa (5 trận trong `data/tran_mua_phat_lai.csv`)**: Tổng mưa và khoảng giờ lấy theo bản tin; phân bố mưa từng phút và độ sâu là mô phỏng, hiển thị kèm `"Thực tế ghi nhận"` để đối chiếu:
   - `11` — 29/5/2022 (`104 mm`, 13:50–15:50, 120 phút, trạm 65 Vân Hồ III) — mặc định.
   - `12` — 13/6/2022 (`96,3 mm`, 19:55–21:51, 116 phút, trạm 65 Vân Hồ).
   - `13` — 25/7/2026 (`115,4 mm`, 04:30–06:30, 120 phút, phường Hai Bà Trưng).
   - `14` — 10/7/2026 (`47,6 mm`, 16:45–18:00, 75 phút, Hai Bà Trưng).
   - `15` — 30/9/2025 (`420 mm`, 11:30–17:30, 360 phút, phường Hai Bà Trưng) — có ghi chú cảnh báo trực tiếp: tổng mưa giữa các nguồn không thống nhất, mô hình chưa được kiểm chứng với mưa cực lớn, không dùng độ sâu mô phỏng (tới ~129 cm) làm độ sâu thực tế.
3. **Mô phỏng (6 kịch bản giả định `1–6`)**: So sánh mô hình M0, M1, M2 và kiểm định bổ sung B2/RQ3.

## Trình diễn trước hội đồng (90 giây)

Nhấn **Xem demo** trên thanh đầu trang. Chế độ tự phát 6 cảnh, mỗi cảnh 15 giây thực (tổng ~90 giây), hỗ trợ Tạm dừng, Bước sau, Thoát và phím `Escape` để khôi phục trạng thái trước đó.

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
2. **Ngưỡng ngập 10 cm vs định nghĩa Sở Xây dựng Hà Nội**: Dự án dùng **10 cm** làm mốc ngập gây cản trở xe máy trong mô phỏng. Theo Sở Xây dựng Hà Nội (7/2026), **"ngập úng"** là từ **30 cm** trở lên và kéo dài quá **30 phút**; dưới mức đó gọi là **"dềnh nước"**.
3. **Học ngưỡng và dự báo 15 phút**: Với mỗi vùng, lấy đỉnh tổng mưa trượt 30 phút tới khi nước đạt 10 cm (hoặc cả trận nếu khô). Tách biệt thì lấy trung điểm; chồng lấn thì cực tiểu hóa `2 × FN + FP` (ưu tiên ngưỡng nhỏ hơn khi hòa). Nếu thiếu nhóm thì dùng ngưỡng chung; nếu vẫn thiếu dùng ngưỡng mặc định **`34,82 mm`**. Với `h = 1..15`, `R30_du_kien(t+h) = R_(30-h)(t) + h × I5(t)`. Chỉ số nguy cơ = `max(đỉnh đo còn hiệu lực, max R30 dự kiến) / theta` (`<0,8`: Thấp; `0,8–<1`: Vừa; `>=1`: Cao — đây là **chỉ số**, không phải xác suất).
4. **Chọn tuyến**: `Chi phí = phút đi + 20 × tổng điểm nguy cơ lớn nhất theo từng vùng` (`0,1 / 0,4 / 0,8` đều là giả định). Tuyến không có điểm theo dõi không được tính chi phí và không được đề xuất. Khi tuyến tốt nhất đi qua điểm có nguy cơ **Cao** trong 15 phút tới, web ghi `"Cân nhắc tránh …"` thay cho `"Đề xuất"`.
5. **Giới hạn**: Mô hình hai bể không thay thế thủy lực đô thị; Open-Meteo là mô hình cấp khu vực thường thấp hơn trạm đo khi mưa rất lớn (xem bảng đối chiếu trong nút **Dữ liệu và nguồn**); 5 trận lịch sử đã dùng khi hiệu chỉnh nên không dùng để tuyên bố độ chính xác thực tế.

## Kiểm thử và tái tạo kết quả thí nghiệm

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe experiment.py
.\.venv\Scripts\python.exe study.py
~~~

- `experiment.py` chạy 6 kịch bản × 10 seed × 80 trận kiểm tra (sau 20 trận học) × **6 vùng** × 3 mô hình (M0, M1, M2) × 2 nguồn mưa = **172.800 hàng** trong `results/tung_tran.csv`, đồng thời xuất `tong_hop.csv`, `chenh_lech.csv`, `du_bao.png` và `doi_chieu.png` (dùng mưa tương lai thật để đối chiếu, không dùng được trong thực tế).
- `study.py` chạy đánh giá theo từng phút trong cửa sổ 15 phút (B2) và đánh giá chọn tuyến (RQ3), xuất `docs/study/b2.csv`, `docs/study/rq3.csv` và `static/study.json`.
- Xem báo cáo bàn giao và bảng số liệu mới nhất tại [docs/BAN-GIAO.md](docs/BAN-GIAO.md). Các báo cáo cũ `docs/NANG-CAP.md` và `docs/KIEM-DINH.md` được giữ nguyên để đối chiếu lịch sử.

## API cục bộ

- `GET /api/settings`: cấu hình giao diện, 6 kịch bản, 5 trận lịch sử, 6 điểm theo dõi, 2 điểm đến.
- `GET /api/replay?scenario=&seed=&destination=&session=`: trả cả trận theo phút (`scenario`: `1–6` hoặc `11–15`, `seed`: `0–99999`, `destination`: `0–1`, `session`: 32 ký tự hex thường).
- `GET /api/state` và `GET /api/routes`: cùng tham số và thêm `minute`.
- `POST /api/reports`: gửi phản ánh cộng đồng JSON gồm `scenario`, `seed`, `minute`, `zone` (`0–5`), `flooded` (`bool`), `session`, `device` (32 hex thường). Lưu trong SQLite bảng `session_reports`, tách biệt giữa các phiên, hết hạn sau 15 phút.
- `GET /api/weather`: trả thời tiết hiện tại và dự báo 48 giờ tại Bách Khoa từ Open-Meteo (có cache 10 phút).
- `GET /api/sources`: trả lịch sử 44 ghi nhận ngập, số đo mưa, ngưỡng công bố và bảng đối chiếu Open-Meteo.
- `GET /api/history` trả 5 bảng trong `data/hanoi_2025_2026/` khi mở lịch sử. `GET /api/history?summary=true` trả số ngày và ngày gần nhất theo đường khi tìm đường, tra cứu tuyến hoặc bật lớp.
- `GET /api/results`: đọc bảng `results/tong_hop.csv`.

## Kiểm định trình duyệt (cho người phát triển)

Cần Node.js, npm và Google Chrome. Chạy từ `NgapMap/` khi máy chủ đang chạy (đặt `$env:NGAP_URL='http://127.0.0.1:8041'` nếu chạy ở cổng 8041):

~~~powershell
npm ci --prefix work
node work/check.cjs
node work/compact.cjs
node work/study.cjs
node work/story.cjs
node work/audit.cjs docs/screenshots
node work/layout.cjs
node work/contrast.cjs
node work/session.cjs
node work/keyboard.cjs
node work/hanoi.cjs
node work/history.cjs
node work/tiles.cjs
node work/browser.cjs
node work/offline.cjs
node work/route.cjs
node work/endurance.cjs
node work/verify.cjs
node work/clock.cjs
~~~

`route.cjs` giả lập OSRM và Open-Meteo. Chạy riêng `verify.cjs` rồi `clock.cjs` khi các bài khác đã kết thúc để tránh ảnh hưởng phép đo thời gian.

## Ghi nguồn

- Bản đồ nền: **© OpenStreetMap contributors** (ODbL), trích xuất qua Overpass API.
- Tuyến đường tham khảo: **OSRM** (`router.project-osrm.org`, chế độ lái xe ô tô).
- Dữ liệu thời tiết & dự báo mưa khu vực: **Open-Meteo** (`open-meteo.com`).
- Số liệu mưa và điểm ngập lịch sử: tổng hợp từ các bài báo Việt Nam có gắn liên kết nguồn trong `data/*.csv` và hộp thoại **Dữ liệu và nguồn** trên web.

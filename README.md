# NgậpMap — dự báo nguy cơ ngập cục bộ

Demo sinh viên dùng **dữ liệu mô phỏng**. Ba điểm, vị trí đường và tuyến xe máy ở Hà Nội chỉ minh họa. Không dùng để quyết định đi lại ngoài đời.

## Chạy trên Windows PowerShell

Dùng Python 3.10 trở lên. Mở PowerShell trong thư mục chứa app.py. Cài một lần, không cần kích hoạt môi trường.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
~~~

Chạy web bằng một lệnh.

~~~powershell
.\.venv\Scripts\python.exe app.py
~~~

Mở http://127.0.0.1:8000/ trong trình duyệt. Dừng bằng Ctrl+C. Nếu máy đã có đủ gói, có thể dùng trực tiếp `python app.py`. Không chạy hai máy chủ cùng cổng. FastAPI phục vụ cả giao diện và API. Leaflet 1.9.4, phông Be Vietnam Pro và nền SVG có sẵn trong static/, không cần kết nối mạng sau khi cài. Đây là sơ đồ địa phương theo hệ tọa độ phẳng CRS.Simple. Điểm và đường là các lớp riêng với nền.

## Trình diễn trước hội đồng

Nhấn **Xem demo** trên thanh đầu trang. Không cần cài Node.js để sử dụng web. Chế độ này tự phát sáu cảnh, mỗi cảnh khoảng 15 giây thực. Đồng hồ nhảy tới từng mốc quan sát được để rút gọn cả trận. Bấm nút tạm dừng, Bước sau hoặc Thoát. Phím Escape trở về màn hình và thời điểm trước khi trình diễn.

Trận minh họa dùng kịch bản 1, seed 30. Đây là trận được chọn có chủ đích, không dùng làm bằng chứng về độ chính xác. Web tính các mốc từ số đo, cảnh báo và tuyến đã xếp hạng. Đổi tham số mô phỏng cần kiểm tra lại test_replay. Các mốc của bản bàn giao như sau.

| Phút | Diễn biến |
|---|---|
| 5 | Bắt đầu mưa, chưa có vùng ngập. |
| 9 | Nguyễn Trãi có cảnh báo sớm. |
| 16 | Chi phí qua Nguyễn Trãi tăng. Hệ thống chuyển sang Láng Hạ. |
| 24 | Ghi nhận nước ngập, loại tuyến qua Nguyễn Trãi. |
| 27 | Mưa tạm tạnh sau đợt đầu, nước vẫn chưa rút. |
| 138 | Xác nhận đã rút. Lần cảnh báo đầu cách lúc ngập 15 phút. |

Trên màn hình hẹp, chạm **Chi tiết** hoặc kéo tay nắm lên để xem các cột nước, phản ánh và tuyến. Kéo xuống, chạm Thu gọn hoặc dùng Escape để đóng. Thanh thời gian có nút làm lại, phát/dừng, thanh trượt và tốc độ. Chọn thanh trượt rồi dùng phím mũi tên để đi từng phút, Home và End để về đầu hoặc cuối. Các dấu chỉ xuất hiện khi đồng hồ đã đi qua lần đầu ghi nhận mưa, cảnh báo, ngập và rút ở một trong ba vùng. Khi tải lại trang, tab, kịch bản và seed được giữ trong phiên. Đồng hồ bắt đầu lại từ phút 0.

## Xem tự do

- **Bản đồ** mở ở kịch bản cơ bản, seed 0, phút 75 của trận thứ 21. Ba vùng có ba mức nguy cơ khác nhau. Bấm vào điểm để xem vùng tương ứng. Dùng thanh thời gian để tới đầu trận hoặc theo dõi nước rút.
- **Chọn tuyến** hiển thị ba đường từ A đến B. Bấm vào một dòng để tô đậm đường đó. Vùng đang ngập được loại khi còn mưa hoặc chưa tới lúc rút ước tính. Sau giờ rút dự kiến cần kiểm tra lại. Hệ thống bỏ qua tuyến thiếu căn cứ.
- **Mô phỏng** cho phép đổi kịch bản hoặc nhập seed rồi bấm Áp dụng. Đổi tham số sẽ đưa thời gian về 0. Ba màn hình dùng chung đồng hồ. 1x là thời gian thực, 10x tiến một phút sau 6 giây, 60x tiến một phút mỗi giây. Trình duyệt dùng requestAnimationFrame để phát dữ liệu đã tải. Nên giữ tab ở tiền cảnh khi trình bày. Biểu đồ đường hiển thị số đo đến phút hiện tại. Bảng kết quả dùng 10 seed cố định của thí nghiệm, không phụ thuộc seed đang xem.
- Mỗi phiên dùng mã session trong sessionStorage. Mã thiết bị lưu trong localStorage. Sau khi gửi phản ánh, ứng dụng tải lại trận của đúng phiên và giữ phút đang xem. Cơ sở dữ liệu SQLite dùng bảng session_reports riêng, giữ nguyên bảng cũ. Tại mỗi phút chỉ tính ý kiến mới nhất của từng thiết bị thuộc cùng phiên, kịch bản, seed và vùng trong 15 phút vừa qua. Hai phiên độc lập không cộng dồn phiếu. Vì một trình duyệt giữ một mã thiết bị, dùng kiểm thử API để minh họa xác nhận từ hai thiết bị trong cùng phiên. Mã ngẫu nhiên phục vụ mô phỏng, không xác minh danh tính.
- Khi có lỗi, bấm Thử lại. Nền SVG và lớp điểm, tuyến độc lập. Nếu chưa có kết quả, chạy experiment.py ở PowerShell riêng rồi bấm Thử lại trong Mô phỏng. Tải lại trang khi mất máy chủ hoàn toàn cần chờ khởi động lại máy chủ.

## Kiểm định bổ sung cho buổi bảo vệ

Mở **Mô phỏng → Kiểm định 15 phút và hiệu quả chọn tuyến** bên dưới bảng M0/M1/M2. Web đọc kết quả có sẵn từ `static/study.json`. Kịch bản chọn trên web quyết định bảng hiển thị. Seed nhập để xem một trận riêng, không thay mẫu 10 seed của bảng tổng hợp.

Đọc [báo cáo nâng cấp và giới hạn nghiên cứu](docs/NANG-CAP.md) trước khi thuyết trình. Bảng theo vùng–trận và bảng theo từng phút có đơn vị đánh giá khác nhau. Khi so sánh tuyến, dùng cột **Cùng lượt** và nêu cả tỷ lệ không đề xuất.

Chạy riêng `.\.venv\Scripts\python.exe study.py` nếu cần tái tạo B2/RQ3. Lệnh ghi lại `docs/study/b2.csv`, `docs/study/rq3.csv` và `static/study.json`, giữ nguyên kết quả ban đầu trong `results/`. Tải lại web sau khi lệnh hoàn tất.

## Kiểm thử và tái tạo kết quả

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe experiment.py
~~~

Lệnh thứ hai tính lại cả sáu kịch bản, ghi đè các tệp cùng tên trong results/. Chờ đủ sáu dòng hoàn thành và lệnh kết thúc rồi tải lại trang. Lần chạy bàn giao dùng Python 3.10.11, NumPy 2.2.6 và matplotlib 3.10.9. Tham số mô hình, mô phỏng, đường, điểm, ngưỡng, seed, máy chủ và đường dẫn ở config.py. Nếu đổi tham số, chạy lại thí nghiệm và khởi động lại web.

| Tệp | Nội dung |
|---|---|
| tung_tran.csv | Mỗi hàng cho một kịch bản, seed, trận kiểm tra, vùng, nguồn mưa và mô hình. Có ngưỡng, trễ, phút ngập, phút báo đầu và điểm. |
| tong_hop.csv | Trung bình TB và độ lệch chuẩn tổng thể SD qua 10 seed, bỏ giá trị không xác định khi tính từng chỉ số. |
| chenh_lech.csv | M1 trừ M0 và M2 trừ M1 theo từng seed. Số âm ở cột bỏ sót, báo nhầm là giảm lỗi. |
| du_bao.png | Tỷ lệ báo đúng và tỷ lệ phát hiện, sử dụng mưa dự kiến. |
| doi_chieu.png | Dùng mưa tương lai thật, **không dùng được trong thực tế**. |

Mỗi kịch bản dùng seed 0–9. Mỗi seed có 100 trận, 20 trận đầu học và 80 trận sau chấm theo thời gian. Mỗi trận kiểm tra có 3 vùng × 3 mô hình × 2 nguồn mưa, tổng cộng 86.400 hàng. Lần đối chiếu chỉ thay mưa của các phút tương lai bằng sự thật, giữ nguyên số đo quá khứ và các hồ sơ. Đối chiếu phản ánh tác động của thay đầu vào, không chứng minh được nguyên nhân duy nhất của lỗi.

## Mô hình

1. Mỗi phút, bể đầu nhận mưa nhân hệ số dòng chảy rồi chuyển một phần bằng nghịch đảo thời gian trễ sang bể sau. Mã tính cùng quá trình bằng phép tích chập với đáp ứng hình học. Bể sau trừ năng lực thoát, giới hạn dưới bằng 0 qua tổng tích lũy trừ đáy tích lũy. Nhân lượng nước với hệ số tập trung ra cm. Ngập từ 10 cm. Chạy thêm sau tạnh để nước rút. Trước khi so sánh, trên 1.000 trận cơ bản có 42,8% trận ngập ở ít nhất một vùng và 33,73% cặp vùng–trận bị ngập.
2. Sự thật dùng để chấm. Mô hình học từ mưa và nước đo có nhiễu. Khi thiếu mưa trong lịch sử, giữ số đo gần nhất, mặc định 0 nếu chưa có. Không phát dự báo mới khi thiếu mưa ở phút hiện tại. Mất số đo nước không đóng trạng thái ngập. Nước dưới 10 cm liên tục 15 phút hoặc xác nhận cộng đồng đủ số người mới đóng trạng thái. Mâu thuẫn được ghi riêng.
3. Mỗi vùng dùng đỉnh tổng mưa trượt 30 phút đến lần đầu số đo nước đạt 10 cm, hoặc cả trận nếu không phát hiện ngập. Với hai nhóm tách biệt, lấy trung điểm giữa đỉnh lớn nhất nhóm khô và đỉnh nhỏ nhất nhóm ngập. Khi chồng lấn, thử các đỉnh quan sát được, tối thiểu hóa 2 × số bỏ sót + số báo nhầm và chọn ngưỡng nhỏ hơn nếu hòa. Chỉ có một nhóm thì dùng ngưỡng chung với độ tin cậy thấp. Nếu dữ liệu chung cũng thiếu nhóm thì dùng 28,5 mm.
4. M0 học chung, M1 học riêng rồi cố định, M2 bắt đầu như M1. Lưu dự báo trước khi chấm, chỉ sau khi chấm tất cả mô hình mới bổ sung quan sát cho M2. Độ trễ là khoảng từ lần đầu đạt ngưỡng mưa tới khi ngập, dùng mức dài nhất đã ghi nhận hoặc 30 phút nếu thiếu. Thời gian rút dùng trung vị số phút từ lúc tạnh tới khi đo dưới 10 cm sau lần ngập cuối. Không có ước lượng thì yêu cầu kiểm tra lại.
5. Với h từ 1 đến 15, lấy tổng mưa trong 30 − h phút gần nhất cộng h lần cường độ trung bình 5 phút. Chỉ số cảnh báo bằng giá trị lớn nhất giữa đỉnh đã đo còn hiệu lực và toàn bộ các mốc dự kiến, chia ngưỡng. Dưới 0,8 là thấp, từ 0,8 đến dưới 1 là vừa, từ 1 là cao. Đây là **chỉ số**, không phải xác suất. Đỉnh đã vượt ngưỡng được giữ tới khi tổng trượt dưới ngưỡng và đã qua độ trễ tính từ lần vượt cuối. Đỉnh dưới ngưỡng cũng hết hiệu lực khi đã qua độ trễ tính từ đỉnh và mưa giảm.
6. Với mỗi tuyến, dùng dự kiến ở đúng phút xe tới và đỉnh đo còn hiệu lực. Thời gian chờ bằng 0. Chi phí bằng phút đi cộng 20 lần tổng điểm cao nhất của từng vùng. Điểm thấp 0,1, vừa 0,4, cao 0,8 đều là giả định. Cùng vùng chỉ tính một lần.

## Cách đọc chỉ số và giới hạn

Tính một kết quả cho mỗi vùng–trận. Có cảnh báo trước lúc ngập là đúng. Cảnh báo từ lúc ngập trở đi hoặc vắng cảnh báo trong trận ngập là bỏ sót. Có cảnh báo trong trận không ngập là báo nhầm. Precision = đúng / (đúng + báo nhầm), recall = đúng / (đúng + bỏ sót). Phút báo trước tính từ cảnh báo đầu tiên tới lần ngập đầu tiên, chỉ trên ca đúng. Mẫu số 0 để trống.

Theo cách chấm này, cảnh báo sớm hơn 15 phút vẫn được tính đúng nếu sau đó trận có ngập. Vì vậy thời gian báo trước trung bình có thể vượt 15 phút. Recall cao không chứng minh ngập xảy ra đúng trong 15 phút. Việc giữ cường độ mưa cố định có thể báo nhầm nhiều khi mưa giảm. Mô hình hai bể không mô tả thủy lực đô thị. Chưa có kiểm chứng thực địa.

## API cục bộ

- GET /api/replay với scenario, seed, session trả cả trận, các tuyến và khung từng phút. Mỗi khung gồm số đo mưa trạm đầu, độ sâu, bốn thuộc tính trạng thái từng vùng, đánh giá từng tuyến và lựa chọn. Trận minh họa có thêm các mốc kịch bản. Phần chọn cảnh chỉ chạy sau khi dự báo và xếp hạng xong.
- GET /api/state và GET /api/routes dùng cùng tham số và thêm minute. Ví dụ PowerShell:

~~~powershell
$sid = [guid]::NewGuid().ToString('N')
Invoke-RestMethod "http://127.0.0.1:8000/api/replay?scenario=1&seed=30&session=$sid"
~~~

- POST /api/reports nhận JSON gồm scenario (1–6), seed (0–99999), minute (0 tới end), zone (0–2), flooded (true hoặc false), session và device (mỗi mã là 32 ký tự hex thường). Số vùng trong CSV dùng 1–3. Phản ánh không tham gia thí nghiệm.
- GET /api/results chỉ đọc bảng tổng hợp. GET /api/settings cung cấp cấu hình cho giao diện. Tham số sai định dạng hoặc ngoài miền trả HTTP 422.

## Kiểm định trình duyệt cho người phát triển

Cần Node.js, npm và Google Chrome. Chạy từ thư mục NgapMap với máy chủ đang mở ở cổng 8000. Playwright và axe-core chỉ dùng khi phát triển. Lệnh audit tạo ảnh trong docs/screenshots/. Lệnh layout bổ sung ảnh khi cuộn tới bảng so sánh.

~~~powershell
npm ci --prefix work
node work/check.cjs
node work/compact.cjs
node work/study.cjs
node work/clock.cjs
node work/story.cjs
node work/audit.cjs docs/screenshots
node work/layout.cjs
node work/contrast.cjs
node work/session.cjs
node work/keyboard.cjs
node work/verify.cjs
node work/endurance.cjs
~~~

Để tách DB thử, có thể chạy máy chủ ở cửa sổ PowerShell riêng từ thư mục dự án.

~~~powershell
.\.venv\Scripts\python.exe -c "import config as c, uvicorn; c.DB=c.ROOT/'work'/'review-test.sqlite'; uvicorn.run('app:app',host='127.0.0.1',port=8031)"
~~~

Đặt `$env:NGAP_URL='http://127.0.0.1:8031'` ở cửa sổ chạy các lệnh kiểm thử Node bên trên. Các ca gửi phản ánh có ghi vào SQLite của máy chủ thử.

Lệnh story chờ khoảng 90 giây. Lệnh endurance phát bản đồ 5 phút thật rồi lưu work/stability.json. Đo bộ nhớ heap JavaScript sau khi thu gom rác mỗi 30 giây. PerformanceObserver ghi longtask từ 50 ms. Khi danh sách rỗng, chỉ kết luận không ghi nhận tác vụ từ 50 ms trong cửa sổ đo. Không suy ra tác vụ dài nhất bằng 0 ms. Xem lần kiểm định hiện tại trong docs/NANG-CAP.md. docs/KIEM-DINH.md mô tả bản trước nâng cấp.





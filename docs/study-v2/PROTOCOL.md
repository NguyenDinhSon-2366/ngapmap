# Khối A · Giao thức thực nghiệm study-v2

Khóa trước khi chạy `study.py --v2`. Đây là thiết kế đánh giá trên mô phỏng, chưa có kết quả v2.

## 1. Mốc đối chiếu

Cố định commit `972142a` (tag `v1-baseline-972142a`). Giữ nguyên `DESTINATIONS[0..1]` (`config.py:26–27`, `data/routes.json:1`), `results/`, `docs/study/`, `static/study.json` và mọi CSV gốc. Chỉ xuất kết quả mới vào `docs/study-v2/`.

## 2. Hành lang đối chứng · Destination 2

Từ Đại Cồ Việt (105.84365, 21.00732) đến Ngô Quyền (105.85411, 21.02172), theo thứ tự kinh độ, vĩ độ. Hai nhánh OSRM đi qua hai điểm riêng (`data/diem_ban_do.csv:5–6`).

- Vùng 3 qua Ngã năm Bà Triệu - Nguyễn Du (105.84934, 21.01875).
- Vùng 4 qua Hàng Chuối (105.85710, 21.01755).

Khớp điểm trong bán kính 50 m. `sources.py:73–78` hiện chỉ lấy thời lượng từ `legs[0]`. V2 phải cộng dồn thời lượng các đoạn trên **toàn bộ legs** theo thứ tự hình học, tính ETA từ đầu tuyến đến từng điểm khớp, không đặt lại đồng hồ ở điểm trung gian. Chỉ chạy khi **cả hai nhánh** đều khớp đúng vùng, có `visits != []` và mọi `eta <= 15` phút.

## 3. Tham số cố định

Giữ nguyên sáu bộ `TANKS` theo đúng thứ tự và giá trị tại `config.py:11` của baseline. Khóa các tham số theo `config.py:16–19`.

| Nhóm | Giá trị |
|---|---|
| Chấm tuyến | `CUTS=(0.8, 1)`, `POINTS=(0.1, 0.4, 0.8)`, `PENALTY=20` |
| Trạng thái | `FLOOD=10`, `CLEAR=15`, `TREND=0.25`, `QUORUM=2` |
| Mưa và dự báo | `WINDOW=30`, `MEAN=5`, `H=15` phút chính thức |

Luôn gắn nhãn **experimental** cho `H_exp=30` phút và báo cáo riêng. Mốc 10 cm chỉ định nghĩa ngập mô phỏng, không xác lập ngưỡng an toàn cho xe máy hay ô tô.

## 4. Chia seed và trận

Dùng dev `0..9` để kiểm tra triển khai. Sau khi khóa mã và giao thức, đánh giá holdout `100..109` **đúng một lần**. Báo cáo hai tập riêng, không chỉnh tham số hay chọn cấu hình theo holdout.

Với mỗi cặp kịch bản và seed, dùng `TRAIN=20` trận đầu (event 0..19) để học hồ sơ vùng, giữ cố định khi kiểm tra `TOTAL-TRAIN=80` trận (event 20..99). Xét lượt xuất phát mỗi 5 phút như `study.py:24–41,54–65` và `config.py:9`.

## 5. RQ3 · Chọn tuyến đi ngay

Chạy đủ Destination 0, 1, 2 × kịch bản 1..6 × dev và holdout. Kịch bản 2 dùng cùng đặc tính bể cho mọi vùng, làm kiểm chứng âm (`model.py:224`).

| Chiến lược | Quy tắc tại phút t |
|---|---|
| A · Nhanh nhất | Chọn tuyến có thời gian đi ngắn nhất. |
| B · Tránh ngập hiện tại | Chọn tuyến nhanh nhất có điểm theo dõi và không điểm nào ở trạng thái “Đang ngập”. |
| C · NgậpMap | Lấy tuyến tốt nhất do `choose()` trả về. |
| D · Tôn trọng cờ high | Dùng kết quả C, bỏ qua đề xuất nếu tuyến tốt nhất có `high=True`. Không chuyển sang tuyến thứ hai. |

B–D bỏ qua nếu không có tuyến đủ điều kiện (`study.py:44–51`, `model.py:192–218`). Tính gặp ngập nếu ít nhất một điểm có `depth[z, t+eta] >= FLOOD`. Báo riêng tỷ lệ bỏ qua, thời gian đi, tỷ lệ gặp ngập trên lượt chấm được và trên cùng lượt ghép cặp. Tuyến thiếu điểm theo dõi không có kết quả ngập xác định. Công bố cả kết quả âm.

Chỉ trên Destination 2, phân tích độ nhạy với λ ∈ {5, 10, 20, 30, 60} thay cho hệ số phạt trong chi phí tuyến (`model.py:150–154`). Giữ λ = 20 cho kết luận chính.

## 6. F3 · Gate 0 chọn giờ xuất phát

| Chân trời | Thời gian chờ W (phút) |
|---|---|
| Chính thức `H=15` | {0, 5, 10} |
| **experimental** `H_exp=30` | {0, 5, 10, 15} |

Tại phút t, chỉ dùng quan sát đến hết t và hồ sơ đã khóa. Không dùng mưa tương lai, trạng thái tại t+W hay dữ liệu thật của các phút sau t để chọn tuyến hoặc W. Với mỗi W, áp dụng C tại t, tra dự báo ở độ lệch `W+eta` cho từng điểm và loại phương án vượt chân trời. Tối thiểu hóa chi phí tuyến cộng W, ưu tiên W nhỏ hơn khi hòa.

Khóa cả phương án được chọn và đối chứng đi ngay (W=0) **trước khi** đọc `depth[z, t+W+eta]` để chấm. Ghép theo cùng seed, kịch bản, đích, trận và t. Lượt hợp lệ phải chấm được cả hai phương án và đủ thời gian theo dõi. Giữ cả lượt chọn W=0 trong mẫu số, báo riêng số lượt bỏ qua.

- `expected_win` ghi nhận chờ có tổng chi phí dự kiến thấp hơn đi ngay.
- `actual_sim_win` ghi nhận đi ngay gặp ngập mô phỏng còn phương án chờ tránh được. Khi tính mức giảm phải tính cả chiều ngược lại.
- `recheck_while_flooded` ghi nhận yêu cầu kiểm tra lại khi điểm đang ngập, không tính là đề xuất chờ thành công.

**Chỉ mở API/UI F3** nếu trên holdout chính thức, gộp ba đích và sáu kịch bản, đồng thời đạt cả hai điều kiện sau.

1. Chọn W > 0 trên ít nhất 5% tổng lượt hợp lệ.
2. Khoảng tin cậy bootstrap 95% của mức giảm tỷ lệ gặp ngập nằm hoàn toàn trên 0. Với mỗi seed, lấy tỷ lệ gặp ngập khi W=0 trừ tỷ lệ của phương án chọn trên cùng lượt. Lấy mẫu lại có hoàn lại 10 seed ghép cặp, 1.000 lượt, RNG seed cố định 42. Lấy phân vị 2,5% và 97,5% của các trung bình chênh lệch.

Nếu thiếu bằng chứng hoặc trượt một điều kiện, dừng F3 ở nghiên cứu ngoại tuyến và công bố kết quả. Không dùng nhánh **experimental** để vượt Gate 0.

## 7. Sai số ngoại suy I5

Ở từng kịch bản 1..6, đo sai số dự báo tổng mưa trượt 30 phút tại h ∈ {5, 10, 15, 30} phút. Dùng cường độ trung bình 5 phút gần nhất để ngoại suy (`model.py:45–54`). Sau khi khóa dự báo, tính e = tổng dự báo trừ tổng mưa thật mô phỏng tại t+h (`model.py:20–32`). Báo MAE, Bias (trung bình e) và RMSE theo mm cho từng h và từng tập seed. Tách h=30 vào **experimental**.

## 8. Đối soát nguồn mưa

Theo đối soát từ `Mưa Ngập Hai Bà Trưng.docx`, `data/mua_do_duoc.csv:2–57` giữ **56/60** dòng dữ liệu. Bốn dòng bị loại gồm các trường hợp sau.

| Mốc | Giá trị | Lý do loại |
|---|---|---|
| 2024-09-16 | >100 | Chỉ có cận dưới, thiếu giá trị vô hướng. |
| 2026-07-25 | 30–60 | Khoảng giá trị. |
| 2025-09-29..30 | 407 | Nghi nhầm đơn vị mm/giờ. |
| 2025-08-26 06:30 | 315.4 mm | Mốc trung gian, thay bằng 420 mm lúc 10:00 cùng ngày (`data/mua_do_duoc.csv:18`). |

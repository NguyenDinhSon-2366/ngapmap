# NgậpMap — Luật chung cho Antigravity, Codex & Claude

## 1. Tính trung thực dữ liệu (Bắt buộc tuyệt đối)
- Chế độ mặc định là `Hiện tại` (tra cứu thời tiết Open-Meteo & lịch sử báo chí). Không hiển thị độ sâu cm, thanh phút hay lời khuyên mô phỏng ngoài mục `Học thuật` hoặc `Demo 90s`.
- Không suy diễn đường khô hay đang ngập thực tế từ lượng mưa mô hình hoặc từ việc thiếu ghi nhận lịch sử.
- Không cộng dồn hai kho lịch sử (Hai Bà Trưng vs Hà Nội 2025–2026) và không tính "Cảnh báo trước" vào số ngày ngập.
- Tách bạch lượng mưa hiện tại (15 phút, 1 giờ vừa qua) khỏi dự báo 48 giờ tới (luôn kèm giờ/ngày cụ thể).
- Không đánh tráo mốc mô phỏng 10 cm thành ngưỡng an toàn cho xe máy hay ô tô; luôn ghi rõ tuyến Google Maps xe máy có thể khác tuyến ô tô OSRM.
- Với thực nghiệm Khối A (`docs/study-v2/`): tuyệt đối không rò rỉ dữ liệu tương lai trong F3, công bố trung thực cả kết quả âm/không vượt ngưỡng RQ3/F3, không ghi đè `results/`, `docs/study/`, `static/study.json`.

## 2. Quy ước Mobile-First (360–430 px) & Tương thích
- Bottom nav 3 tab: `Bản đồ | Tìm tuyến | Học thuật`; Header: `NgậpMap | ⓘ (44×44) | Demo 90s`; hỗ trợ `/?demo=1`.
- Vùng chạm ≥ 44×44 px, nút chính cao 52 px ghim rõ khi nhập trên 360×640, chữ nhập/nội dung ≥ 16 px, tương phản ≥ 4,5:1, không mã hóa cảnh báo chỉ bằng màu.
- Không gọi trực tiếp `AbortSignal.any`, `AbortSignal.timeout`, `findLastIndex`, `.at()`, `Object.hasOwn` hay `crypto.randomUUID` khi chưa có fallback tương thích iOS Safari < 17.4 / WebView cũ.
- Bọc `localStorage` trong `try/catch` để chịu được trình duyệt chặn storage.

## 3. Hợp đồng API & An toàn vận hành
- `GET /api/settings`: giữ nguyên cấu trúc cũ, bổ sung `reportsEnabled: boolean`.
- `POST /api/reports`: mặc định TẮT (`NGAPMAP_ENABLE_REPORTS=0` → HTTP `403`, không ghi SQLite); khi bật phải lưu `created_at` (epoch UTC), dọn dòng quá hạn (`REPORT_RETENTION_SECONDS`) và giới hạn trần tổng dòng (`MAX_REPORT_ROWS`).
- `GET /api/health`: chỉ đọc tuyệt đối (không gọi `database()` tạo bảng, không migration, không gọi `weather()` gọi mạng hay ghi cache); nguồn phụ lỗi/thiếu cache trả `200 degraded`, chỉ trả `503` khi lỗi dữ liệu lõi; không lộ đường dẫn tuyệt đối hay bí mật.
- `/admin`, `/api/admin/*`, `POST /api/forecasts/issue`: khi thiếu hoặc sai định dạng `NGAPMAP_ADMIN_PASSWORD_HASH` bắt buộc trả HTTP `404` (khóa cứng trên Render Free).
- Giữ tương thích ngược cho `/api/weather`, `/api/replay`, `/api/history`, `/static/duong.json`, `DESTINATIONS[0..1]`.

## 4. Sở hữu tệp 3 AI (Không sửa đè nhau)
- **Codex:** `app.py`, `model.py`, `study.py`, `experiment.py`, `weather.py`, `config.py`, `sources.py`, `render.yaml`, `test_*.py`, `data/osrm*.json`, `data/routes.json`, `docs/study-v2/`, `static/study.json` (và đồng bộ `README.md`, `docs/BAN-GIAO.md`, `docs/NGAPMAP-MOBILE.md` ở GĐ4).
- **Antigravity:** `AGENTS.md`, `CLAUDE.md`, `static/index.html`, `static/style.css`, `static/app.js`, `static/hanoi.js`, `static/route.js`, `static/admin.*`, `work/*.cjs`.
- **Claude:** chỉ đọc — kiểm định độc lập Cổng G1 (Khoa học), G2 (Bảo mật), G3 (Trung thực); không sửa mã nguồn sản phẩm.
- Tuyệt đối không chạy sửa tệp cục bộ trong lúc job ghi Codex đang chạy (`WRITE_BUSY` lock); không chia lẻ cùng một tệp cho hai Agent sửa cùng lúc.

## 5. Kiểm chứng bắt buộc trước khi báo xong
- Backend: `.\.venv\Scripts\python.exe -m pytest -q`
- Frontend: chạy các kịch bản `work/*.cjs` tương ứng và kiểm tra viewport 360×640 đến 430×932, mạng chậm/offline, lỗi API.
- Viết mã tối giản (Ponytail): không thêm framework/dependency mới; mọi lỗi nguồn phụ phải có trạng thái rõ và nút thử lại độc lập.

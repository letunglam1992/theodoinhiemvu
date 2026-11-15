# Điều hành nhiệm vụ — hướng dẫn cho phiên làm việc

Dashboard tĩnh (Vercel) đọc Google Sheet, kèm backend Google Apps Script `gas-backend/Code.gs`. Người dùng: Lê Tùng Lâm, Phòng Kế hoạch - Tài chính, Sở NN&MT Sơn La. **Trao đổi bằng tiếng Việt.** Mô tả chức năng và quy tắc nghiệp vụ: `README.md` (chỉ đọc đúng mục cần).

## Quy tắc chung
- Không tự đoán số liệu, ngày tháng, quyết định chưa được xác nhận. Gặp mâu thuẫn dữ liệu hoặc yêu cầu: nêu rõ và hỏi lại, không tự giải quyết.
- Không đổi cấu trúc cột Google Sheet (A–O giữ nguyên) và không đổi nghiệp vụ đã có khi chưa được yêu cầu.
- Không xóa dữ liệu hoặc tệp khi chưa hỏi.
- Không push `main` khi chưa được yêu cầu.

## Cấu trúc
- `index.html` (~2 MB, ~10.500 dòng): ứng dụng một tệp, **sửa trực tiếp** (không có bước build). Gồm CSS, SheetJS và phông nhúng, mã ứng dụng.
- `gas-backend/Code.gs` (~1.400 dòng): máy chủ Apps Script. Người dùng tự dán vào Apps Script và Triển khai phiên bản mới, nên mỗi lần sửa phải nhắc họ.
- Một **bản sao Code.gs nằm trong `index.html`** (thẻ `<script type="application/json" id="apps-script-v2-code">`). Hai bản phải trùng nhau (test `email-ui.test.js`).
  Sau MỖI lần sửa Code.gs chạy: `node tools/dong-bo-code-gs.js` — không sửa tay thẻ này.
- `kh281*.{js,json,html,css}`: chuyên đề KH 281 / Công văn 6429. `tests/`: kiểm thử.

## Tiết kiệm token
- Sửa bằng Edit đúng đoạn cần đổi. Không dùng Write ghi đè tệp đã có, không in lại cả tệp.
- `index.html` có những dòng cực dài (phông base64, SheetJS, bản sao Code.gs: mỗi dòng 15–200 KB). TUYỆT ĐỐI không Read vùng đó: các dòng đầu tệp, vài dòng ở các thẻ `<script>` chứa SheetJS và thẻ `apps-script-v2-code`. Tìm vị trí bằng `grep -n "<mẫu hẹp>" index.html | cut -c1-160`, rồi Read có offset/limit tối đa ~120 dòng quanh dòng đó.
- `gas-backend/Code.gs`: Grep `^function ` để tìm hàm, rồi Read có offset/limit.
- Không đọc cả `README.md` hoặc `docs/`: Grep đúng mục (ví dụ "Apps Script v7", "KH 281").
- Không refactor, không đổi tên, không sửa ngoài phạm vi yêu cầu.
- Kiểm thử: chạy đúng tệp liên quan khi đang sửa (`node --test tests/khtc.test.js`). Chạy đủ `node --test tests/*.test.js 2>&1 | tail -25` một lần ở cuối, trước khi báo xong.
- Báo cáo cuối lượt tối đa 8 dòng: tệp nào, hàm nào đã đổi, kết quả kiểm thử. Nếu sửa Code.gs, nhắc người dùng: dán Code.gs mới, giữ `MA_BI_MAT`, Triển khai → Phiên bản mới.

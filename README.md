# Điều hành nhiệm vụ

Dashboard tĩnh trên Vercel/Netlify, kết nối Google Sheet qua CSV và Apps Script. Lối tắt màn hình chính khởi chạy tại `/`.

## Phiên bản Apps Script

Dashboard đọc số phiên bản từ bản mã nhúng (`var SCRIPT_VERSION`) và cảnh báo khi Web App đang chạy bản cũ hơn. Mỗi lần nâng phiên bản: dán `gas-backend/Code.gs`, giữ `MA_BI_MAT`, **Triển khai → Quản lý các bản triển khai → Sửa → Phiên bản mới**.

| Phiên bản | Nội dung |
|---|---|
| 10 | Email nhắc hạn, báo văn bản mới, báo người được giao, tổng hợp tuần kèm link cột Q «Văn bản gốc»; khôi phục dòng đã xóa (action `restore`). Cột Q chỉ đọc. |
| 9 | Đọc dữ liệu qua Web App bằng mã bí mật (action `read`), không cần «Xuất bản lên web»; tab ẩn **«Nhat ky thay doi»** ghi giá trị cũ → mới mỗi lần sửa/thêm/xóa từ dashboard. |
| 8 | Thẻ **Sức khỏe hệ thống** (action `health`: lịch tự động, hạn mức email, lỗi gần nhất, nhật ký); email **tổng hợp tuần** sáng thứ Hai (`caiDatBaoCaoTuan`). |
| 7 | Cột P «Vai trò phòng», theo dõi nhiệm vụ Phòng KHTC theo thành viên. |
| 6 | Đọc biểu chuyên đề KH 281 / CV 6429 có xác thực. |
| 5 | Email báo văn bản mới có thời hạn. |
| 4 | Đồng bộ Google Calendar. |
| 3 | Xóa hẳn dòng trên Sheet. |
| 2 | Ghi ngược 2 chiều, phát hiện xung đột theo từng ô. |

## Sức khỏe hệ thống và tổng hợp tuần (Apps Script v8)

- **Đồng bộ Google Sheet → Sức khỏe hệ thống → Kiểm tra sức khỏe**: liệt kê 4 lịch tự động (nhắc hạn, báo văn bản mới, Calendar, tổng hợp tuần) với trạng thái đang chạy / chưa cài / trùng lịch và hàm cần chạy để sửa; hạn mức email còn lại; lần chạy và lỗi gần nhất; 8 dòng nhật ký mới nhất. Chỉ đọc, không gửi thư.
- **Tổng hợp tuần**: điền «Email lãnh đạo nhận bản tổng hợp» trong tab «Cấu hình nhắc hạn», chạy `caiDatBaoCaoTuan` một lần. Sáng thứ Hai, cùng giờ nhắc hạn, gửi một email gồm: số việc đang thực hiện, quá hạn, đến hạn 7 ngày tới, chưa phân công (cột M trống hoặc «Chưa phân công»), đã hoàn thành trong 7 ngày qua (kèm số ngày trễ). Mỗi mục tối đa 40 dòng. Thiếu email hoặc hết hạn mức: không gửi, ghi lỗi vào nhật ký và thẻ Sức khỏe. Gửi ngay: `guiBaoCaoTuan`; dừng: `huyBaoCaoTuan`.
- **Phòng KHTC → Đánh giá theo kỳ** (chỉ trên dashboard): chọn tháng/quý/năm này hoặc kỳ trước. Mỗi thành viên có: được giao (theo ngày ban hành), hoàn thành trong kỳ, đúng hạn, trễ hạn, tỷ lệ đúng hạn, số ngày trễ bình quân, quá hạn chưa xong tính đến cuối kỳ (hoặc hôm nay). Việc đã hoàn thành nhưng thiếu ngày hoàn thành không được tính.

## Đọc dữ liệu không qua link công khai và nhật ký thay đổi (Apps Script v9)

- Khi có URL Web App và mã bí mật, dashboard kéo dữ liệu bằng action `read` (giá trị hiển thị của cả trang tính, như bản CSV). Link CSV trở thành **không bắt buộc**; còn link thì chỉ dùng dự phòng khi Web App cũ hơn v9 hoặc mất kết nối Web App.
- Sau khi «Kiểm tra kết nối» báo v9 và «Đồng bộ thử» chạy được: xóa link CSV trong thẻ Kết nối, rồi trên Google Sheet **Tệp → Chia sẻ → Xuất bản lên web → Ngừng xuất bản**. Trang tính được chọn theo `gid` trong link CSV cũ (dashboard ghi nhớ sau lần đọc đầu), nếu không thì theo `TEN_SHEET_DU_LIEU`, cuối cùng là trang đầu tiên.
- Tab ẩn **«Nhat ky thay doi»** (tự tạo lần ghi đầu): Thời gian, Thao tác (Sửa / Thêm dòng / Xóa dòng), Sheet, Dòng, Số ký hiệu, Trường, Giá trị cũ, Giá trị mới, Người thao tác. Xóa dòng lưu toàn bộ nội dung dòng (JSON) để khôi phục tay. Ô xung đột không ghi Sheet thì không ghi nhật ký. Giá trị bắt đầu bằng `= + - @` được thêm dấu `'` để không thành công thức.
- **Khôi phục dòng đã xóa (v10)**: thẻ Sức khỏe hệ thống → bảng «Thay đổi dữ liệu gần nhất», dòng «Xóa dòng» có nút **Khôi phục**. Dòng được thêm lại ở cuối bảng (không ghi đè dòng nào, kể cả cột Q nếu lúc xóa có link), ghi nhật ký «Khôi phục dòng — từ nhật ký dòng N»; mỗi dòng nhật ký chỉ khôi phục một lần; Sheet đã có dòng giống hệt thì không thêm. Dòng xóa trước v10 không có cột Q trong nhật ký.
- «Người thao tác» là **«Tên của tôi» tự khai** trên dashboard (Phòng KHTC → Thiết lập), không phải xác thực tài khoản. Thẻ Sức khỏe hệ thống hiện 10 thay đổi mới nhất.

## Mở văn bản gốc (PDF)

- Nút **Văn bản gốc** cạnh ô Số ký hiệu trong chi tiết nhiệm vụ.
- Có link ở cột Q «Văn bản gốc» (link Google Drive do ứng dụng Đồng bộ Nhiệm vụ iOffice ghi): mở link, dùng được cả trên điện thoại. Dashboard chỉ đọc cột Q, không ghi ngược. Ánh xạ cột đã lưu từ trước tự bổ sung cột này theo tên «Văn bản gốc».
- Chưa có link: tìm tệp trong thư mục sao lưu của phần mềm quét trên máy (VD `H:\Van ban den\_sao-luu`, kể cả thư mục con theo loại văn bản), tên tệp dạng `<số ký hiệu, “/” thành “-”>_<ddmmyyyy ngày ban hành>.pdf`, không phân biệt hoa thường. Lần đầu trình duyệt hỏi chọn thư mục; lần sau chỉ hỏi cho phép xem. Chỉ Chrome/Edge trên máy tính; tệp không tải lên đâu.
- Nút nhỏ cùng chức năng ở cột Số ký hiệu / Văn bản của trang Nhiệm vụ và trang Phòng KHTC (viền liền: có link Drive; viền đứt: tìm trong thư mục trên máy).
- **Thêm → Rà soát văn bản gốc**: liệt kê việc chưa có số ký hiệu, chưa có link ở cột Q, và (sau khi bấm «Dò thư mục sao lưu trên máy») việc chưa có link mà không tìm thấy PDF trong thư mục. Mặc định chỉ tính việc chưa hoàn thành; bấm một dòng để mở chi tiết.
- Từ Apps Script v10, các email có link «Văn bản gốc» khi cột Q có link https.
- Khớp cả số ký hiệu và ngày ban hành thì mở ngay. Chỉ khớp số (khác năm, thiếu ngày) hoặc có nhiều tệp: hiện danh sách để chọn. Không có: báo tên tệp dự kiến, cho chọn thư mục khác.

## Phòng KHTC: giao việc và lý do chậm hàng loạt

- Thanh thao tác khi chọn nhiều việc ở trang Phòng KHTC có thêm **Giao cho…** (ghi cột M «Người tham mưu», gợi ý từ danh sách thành viên, bắt buộc nhập) và **Nhập lý do chậm** (ghi cùng một nội dung vào cột N; để trống để xóa). Thay đổi đi qua hàng đợi đồng bộ như sửa từng việc.

## Hoàn thành nhanh và gợi ý «Có thể đã xong» (Phòng KHTC)

- Bảng danh sách ở trang Phòng KHTC có ô chọn cho việc chưa hoàn thành; «Hoàn thành các việc đã chọn» mở hộp thoại hàng loạt. Hộp thoại hàng loạt (cả ở trang Danh sách nhiệm vụ) có **một dòng cho mỗi nhiệm vụ** với Số văn bản và Ngày hoàn thành riêng; ô «chung» chỉ điền cho dòng chưa sửa tay. Dòng có Số văn bản tự ghi minh chứng «Văn bản số … ngày …»; dòng không có Số văn bản dùng «Ghi chú minh chứng» chung (bắt buộc). K/L được gửi lên Sheet qua hàng đợi đồng bộ như khi sửa từng việc.
- Nút **Có thể đã xong** lọc các việc chưa hoàn thành mà cột Ghi chú (O) hoặc Lý do chậm (N) có cụm: đã ban hành, đã báo cáo, đã gửi, đã tham mưu, đã trình, đã hoàn thành, đã xong, đã ký, đã có văn bản, đã phát hành, đã trả lời, đã có ý kiến, đã tổng hợp, đã nộp (không phân biệt dấu, hoa thường; bỏ qua khi đứng sau «chưa», «không», «chẳng»). Nếu ghi chú có số văn bản khác số ký hiệu văn bản giao việc (kèm «ngày dd/mm/yyyy» nếu có, không lấy ngày sau hôm nay), số và ngày đó được điền sẵn vào hộp thoại. Chỉ là gợi ý: người dùng phải chọn và xác nhận; không tự đánh dấu hoàn thành. Cột «Văn bản gốc» (Q) chưa được dashboard đọc nên không dùng để dò.

## Email báo văn bản mới có thời hạn (Apps Script v5)

Gmail báo nhiệm vụ mới được đưa vào Google Sheet; Google Calendar theo dõi các mốc hạn. Chức năng báo mới chạy trên Apps Script, không cần mở dashboard và không phụ thuộc Vercel chạy tác vụ nền.

1. Mở Google Sheet → **Tiện ích mở rộng → Apps Script**. Thay toàn bộ `Code.gs` bằng [gas-backend/Code.gs](gas-backend/Code.gs), hoặc lấy mã từ thẻ **Mã Apps Script** trên dashboard.
2. Giữ `MA_BI_MAT` giống mã hiện đang dùng. Kiểm tra `TEN_SHEET_DU_LIEU` đúng tab dữ liệu nhiệm vụ. Lưu mã; đặt múi giờ dự án thành `Asia/Ho_Chi_Minh`.
3. Chọn hàm `caiDatBaoVanBanMoi` → **Chạy** → cấp quyền. Mặc định nhận thư tại tài khoản Google chạy bước cài đặt; bước này không gửi thư cho dữ liệu đã có.
4. Trong tab **Cấu hình nhắc hạn**, kiểm tra dòng **Email nhận văn bản mới**. Có thể sửa thành một email cá nhân khác; các lần quét sau dùng giá trị mới. Chỉ công bố tab dữ liệu nhiệm vụ, giữ các tab cấu hình/danh bạ/theo dõi nội bộ.
5. **Triển khai → Quản lý các bản triển khai → Sửa → Phiên bản mới → Triển khai**, giữ URL Web App cũ. Trên dashboard, vào **Đồng bộ Google Sheet → Thông báo email → Kiểm tra báo văn bản mới**. Kiểm tra kết nối phải trả phiên bản 5.
6. Thêm một dòng nhiệm vụ mới có nội dung và J là ngày hợp lệ, K/L trống. Chạy `chayBaoVanBanMoi` để kiểm tra ngay, hoặc chờ lịch quét mỗi 5 phút. Tắt bằng `huyBaoVanBanMoi`.

### Quy tắc xử lý

- Dữ liệu đã có lúc cài lần đầu làm mốc và không được báo là văn bản mới.
- Dòng mới có ngày thực ở J và chưa có K/L được gửi thư. Dòng có cột **Vai trò phòng** là «Phòng chủ trì» (kể cả dữ liệu cũ «Phòng tham mưu») hoặc «Cá nhân tham mưu» — việc ứng dụng quét iOffice ghi từ văn bản đến chuyển tới tài khoản người dùng, bút phê giao thẳng thành viên trong phòng, văn bản đi của Sở — được gửi thư **ngay cả khi chưa có hạn** (email ghi «Hạn hoàn thành: Chưa xác định»); «Phòng phối hợp» không gửi. Không phụ thuộc mốc báo trước 3 ngày của email nhắc hạn hằng ngày; báo mới chạy cả cuối tuần.
- Dòng mới chưa điền hạn hoặc ngày sai (ví dụ `31/02/2026`) chờ bổ sung/sửa ngày; không gửi thư lúc đó. Dòng cũ được sửa hạn không được coi là dòng mới.
- **Báo riêng người được giao:** người ở cột M (Người tham mưu) nhận email riêng «[NHIỆM VỤ ĐƯỢC GIAO]» nếu tab **Danh bạ** có tên (tên gọi như ở cột M, hoặc họ tên đầy đủ khai ở tab «Cau hinh quet KHTC»), email hợp lệ và «Nhận nhắc» = Có. Giao lại cho người khác thì người mới được báo; mỗi người một lần mỗi việc. Lần chạy đầu sau khi cập nhật mã chỉ ghi mốc các phân công đang có, không gửi việc cũ. Người nhận email tổng hợp (email nhận văn bản mới) không nhận thêm thư riêng. Việc đã có K/L hoặc «Phòng phối hợp» không báo. Lưu ý: Danh bạ cũng dùng cho email nhắc hạn hằng ngày (nếu đã bật `caiDatNhacHan`).
- Nhiều nhiệm vụ mới cùng lượt quét được gộp tối đa 30 nhiệm vụ/email. Email có số ký hiệu, cơ quan/ngày ban hành, nội dung, phòng chủ trì, người tham mưu và hạn hoàn thành.
- Cột **Mã thông báo văn bản mới** được thêm sau các cột đang có, không dịch A–O, và ẩn. Tab **Theo dõi báo văn bản mới** lưu các dòng đã gửi. Giữ mã này khi công cụ tự động cập nhật hoặc sắp xếp dòng; xóa nhiệm vụ bằng xóa hẳn dòng.
- LockService tránh hai lần quét gửi đồng thời. Quét lại, sửa nội dung, đổi hạn, dịch dòng hoặc cài lại thông thường không gửi lại nhiệm vụ đã báo. MailApp và Sheet không có giao dịch chung: nếu tiến trình dừng ngay sau khi Google nhận thư nhưng trước khi lưu dấu đã gửi, lần thử lại vẫn có khả năng báo lặp.
- Lỗi gửi hoặc hết hạn mức giữ các nhiệm vụ chưa gửi để thử ở lượt sau; có nhật ký và trạng thái lỗi trên dashboard. Thời điểm nhận phụ thuộc lúc dữ liệu lên Sheet và lịch chạy của Google, không bảo đảm chính xác từng phút.
- Giữ email nhắc hạn hiện có bằng `caiDatNhacHan`; lịch Google Calendar bằng `caiDatDongBoCalendar`. Hai lịch này độc lập với thông báo văn bản mới.

## Nhiệm vụ Phòng KHTC theo thành viên (Apps Script v7)

Theo dõi cả nhiệm vụ giao **Phòng Kế hoạch - Tài chính** (chủ trì, tham mưu, phối hợp) và người được phân công trong phòng (Thư, Kiên, Nhung, Tuấn, Hòa, Nga, Thực, Lâm), bên cạnh nhiệm vụ giao riêng người tham mưu.

1. Thay `Code.gs` bằng [gas-backend/Code.gs](gas-backend/Code.gs) (giữ `MA_BI_MAT`), Lưu, **Triển khai → Phiên bản mới**. Kiểm tra kết nối phải trả **phiên bản 7**.
2. Chọn hàm `caiDatTheoDoiKHTC` → **Chạy** một lần. Hàm:
   - thêm cột **P “Vai trò phòng”** ngay sau Ghi chú (O); cột “Văn bản gốc” của ứng dụng Đồng bộ Nhiệm vụ iOffice chuyển sang Q (ứng dụng từ 0.6.0 tìm cột này theo tên). Chạy lại hàm không chuyển cột, có danh sách chọn `Cá nhân tham mưu` / `Phòng chủ trì` / `Phòng tham mưu` / `Phòng phối hợp`. P trống được hiểu là `Cá nhân tham mưu`, nên dữ liệu cũ không phải sửa. Các cột ẩn của Calendar/báo mới dịch sang phải và vẫn được tìm theo tên;
   - tạo tab **Cau hinh quet KHTC**: từ khóa giao phòng (A–C) và thành viên (E–H) để tác vụ quét iOffice đọc mỗi lượt; ô J4 là mốc kích hoạt (không quét bù trước mốc). **Điền cột “Họ tên đầy đủ trên iOffice”** cho từng đồng chí để tránh nhận nhầm người cùng tên;
   - tạo tab chỉ xem **Theo doi phong KHTC** (tổng hợp theo thành viên + danh sách lọc theo người chọn ở K2) và tab ẩn **KHTC tinh toan** bằng công thức `LET/MAP/FILTER`. Không nhập tay vào hai tab này.
   Chạy lại hàm không ghi đè cấu hình đã sửa; chỉ cập nhật lại công thức theo vị trí cột hiện tại.
3. Trên dashboard, lần đồng bộ đầu sau khi thêm cột P sẽ mở bước xác nhận ánh xạ cột (cấu trúc Sheet đã đổi); kiểm tra cột “Vai trò phòng” rồi xác nhận.
4. Menu **Phòng KHTC**: thẻ theo từng đồng chí (quá hạn, sắp hạn ≤ 3 ngày, đang làm, tỷ lệ đúng hạn), cụm **Chưa phân công**, biểu đồ theo người × trạng thái, danh sách và xuất Excel. Công tắc **Của tôi / Cả phòng** trên thanh đầu trang áp dụng cho Tổng quan, Nhiệm vụ, Phân tích, Báo cáo. Danh sách thành viên trên dashboard sửa ở cuối trang Phòng KHTC (lưu trên trình duyệt); nên giữ giống tab cấu hình trên Sheet.

Cột M ghi tên gọi thành viên (vd `Kiên`), `Lê Tùng Lâm` hoặc `Chưa phân công`; tên ngoài danh sách được gộp vào nhóm “Khác”. Prompt tác vụ quét iOffice tương ứng nằm ở repo `phanmemquetvanban`.

## Trợ lý AI trong «Hỏi đáp dữ liệu»

Nút bong bóng ở góc phải dưới mở khung hỏi đáp. Khi bật **Trả lời bằng AI**:

1. Dashboard tự chọn tối đa 12 nhiệm vụ liên quan đến câu hỏi (từ khóa, tên người, quá hạn, sắp hạn, chưa phân công) và một khối số liệu tổng hợp, ngay trên trình duyệt.
2. Gửi câu hỏi và các đoạn đó tới Cloudflare Worker dùng chung (mặc định `https://rasoatvanban.letunglam1992.workers.dev`, giao thức `{messages}` → `{text, model}`, cùng Worker với app Tra cứu TTHC đất đai). Mô hình chỉ được trả lời từ các đoạn đó và ghi nguồn `[n]`; bấm `[n]` để mở nhiệm vụ.
3. Mất mạng hoặc Worker lỗi/hết hạn mức → tự trả lời bằng luật cố định như trước.

Đổi địa chỉ Worker ở **Cấu hình AI** trong khung hỏi đáp (lưu trên trình duyệt). Câu hỏi và các nhiệm vụ liên quan được gửi tới Cloudflare Workers AI — giao diện nhắc không nhập thông tin cá nhân. Khóa API nằm ở Worker, không có trong dashboard.

## Kiểm thử

Chạy toàn bộ: `node --test tests/*.test.js`. Các bài kiểm thử dùng Sheet/MailApp giả lập, không gửi email thật hoặc sửa Google Sheet thật. Mã Apps Script được nhúng trong dashboard (thẻ `apps-script-v2-code`); sau mỗi lần sửa `gas-backend/Code.gs` chạy `node tools/dong-bo-code-gs.js`.

`tests/giao-dien-e2e.test.js` mở dashboard thật trên Chromium (Playwright) qua máy chủ tĩnh cục bộ, giả lập Web App Apps Script bằng chặn yêu cầu mạng: kiểm tra nạp thư viện/phông, bảng đánh giá theo kỳ, cảnh báo Apps Script cũ, thẻ Sức khỏe hệ thống, bố cục 375px và mở lại khi mất mạng. Máy chưa có Playwright thì các bài này tự bỏ qua.

## Tệp tĩnh và chạy khi mất mạng

- `vendor/` (Chart.js 4.5.1, SheetJS 0.18.5) và `fonts/` (Be Vietnam Pro, OFL 1.1) tách khỏi `index.html` để trình duyệt lưu đệm; tên tệp có số phiên bản, `vercel.json` đặt lưu đệm dài hạn. Khi nâng thư viện: đổi tên tệp, sửa thẻ `<script src>` và danh sách trong `sw.js`.
- `sw.js`: trang và tệp cùng nguồn lấy mạng trước, mất mạng dùng bản đã lưu; `fonts/`, `vendor/` lấy bản đã lưu trước. Không lưu đệm Google Sheet/Apps Script; dữ liệu khi mất mạng là bản dashboard đã lưu trên trình duyệt. Đổi `PHIEN_BAN` trong `sw.js` khi đổi danh sách tệp.
- Mở `index.html` trực tiếp từ ổ đĩa (file://) vẫn chạy nếu giữ nguyên thư mục `vendor/` và `fonts/` cạnh tệp; service worker chỉ bật khi chạy qua http/https.

## Chuyên đề KH 281 / Công văn 6429

Menu **KH 281 / CV 6429** mở mục theo dõi riêng cho Phòng Kế hoạch - Tài chính. Có 21 phần việc được giao tại Mục II của Công văn 6429/SNNMT-KHTC ngày 21/10/2026 cho 8 phòng, chi cục; gồm cả các phần việc phối hợp, không phải 21 dự án/sản phẩm độc lập. Phần KHTC tại II.8.a được phân biệt với nhiệm vụ nghiên cứu của Chi cục Trồng trọt và BVTV tại II.3.c.

Biểu Google Sheet: https://docs.google.com/spreadsheets/d/1GJDRd2jYhODy239vfDGwQR3pKPpCRIaHFGpyje_Y3gs/edit

- `Cap nhat`: các đơn vị lọc đúng đơn vị và kỳ, nhập các cột E–V; KHTC ghi nhận xét ở X. Có 21 dòng/kỳ cho kế hoạch hành động, báo cáo năm 2026 và quý IV/2026. Kỳ tiếp theo KHTC sao chép nguyên dòng mẫu, đổi mã/kỳ và mở rộng bảng, không ghi đè lịch sử kỳ trước.
- `Tong hop`: KHTC chọn kỳ tại B3 để theo dõi từng đơn vị; số hoàn thành là đơn vị tự khai và phải đối chiếu minh chứng.
- `Nhiem vu`: danh mục và thời hạn nguyên văn, vai trò, sản phẩm theo công văn, căn cứ mục/trang. Phần công văn không nêu hạn hoặc sản phẩm riêng được ghi rõ; không tự đặt ngày hoàn thành cho nhiệm vụ thường xuyên/giai đoạn.
- `Ky bao cao`: hạn đơn vị và KHTC tách riêng. Các ngày cuối 29/10, 26/11, ngày 04 hoặc 09 suy ra từ từ “trước” trong công văn, không tự dời sang ngày làm việc/quý sau.
- `Huong dan`: hướng dẫn nhập, kiểm tra hồ sơ và chia sẻ. Chủ sở hữu cấp quyền Chỉnh sửa cho email các đơn vị; chưa tự gửi hoặc công bố tệp. Cột công thức và phần tổng hợp được bảo vệ. Các đơn vị vẫn có thể sửa các ô nhập liệu của nhau, vì đây là biểu dùng chung, không phải phân quyền theo đơn vị.

Để đọc kết quả thật trên dashboard, cập nhật toàn bộ `gas-backend/Code.gs` vào Apps Script hiện dùng, giữ `MA_BI_MAT` cũ, Lưu và Triển khai **Phiên bản mới**, giữ URL Web App. Kiểm tra kết nối phải trả **phiên bản 6**. `ID_SHEET_KH281` đã điền sẵn, đọc riêng `Nhiem vu`, `Cap nhat`, `Ky bao cao`, không sửa danh sách nhiệm vụ hiện có. Web App đọc biểu dưới quyền người triển khai nên tài khoản đó cần có quyền truy cập biểu. Không cần xuất bản Google Sheet ra CSV công khai.

Dashboard lấy dữ liệu khi mở mục hoặc bấm **Tải kết quả từ Sheet**, rồi tự tải lại mỗi 60 giây khi mục đang hiển thị. Dữ liệu chưa tải được đánh dấu rõ, không hiển thị kết quả khởi tạo như số liệu thực tế. Có lọc phần việc KHTC, lọc theo đơn vị/kỳ/trạng thái, kiểm tra minh chứng, hồ sơ khắc phục chậm tiến độ, nhận diện dòng trùng và xuất CSV tổng hợp theo kỳ/đơn vị. Biểu và API giới hạn 999 dòng cập nhật, cảnh báo nếu vượt.

Chạy thêm `node tests/kh281.test.js` để kiểm tra nghiệp vụ chuyên đề và luồng đọc có xác thực. Dữ liệu nguồn được tóm lược từ công văn người dùng cung cấp; chưa có toàn văn KH 281 và biểu kèm theo để xác minh ngoài các STT được trích dẫn.

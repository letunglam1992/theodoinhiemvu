// Kiểm thử giao diện thật trên Chromium (Playwright). Apps Script được giả lập bằng chặn yêu cầu mạng:
// không gọi Google Sheet/Apps Script thật, không gửi email. Máy không có Playwright thì bỏ qua.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let chromium = null;
try { ({chromium} = require('playwright')); } catch (e) { chromium = null; }
const skip = chromium ? false : 'chưa cài Playwright';

const ROOT = path.join(__dirname, '..');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.svg': 'image/svg+xml'};
const WEB_APP = 'https://script.google.com/macros/s/GIA-LAP/exec';
let server, base, browser;

before(async () => {
  if (skip) return;
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'});
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(r => server.close(r));
});

// Trang mới, ghi lại lỗi JS; tuỳ chọn cấu hình Web App giả lập trả lời theo action
async function moTrang({viewport, webApp, tasks} = {}) {
  const ctx = await browser.newContext({viewport: viewport || {width: 1280, height: 900}, serviceWorkers: 'block'});
  const page = await ctx.newPage();
  const loi = [];
  page.on('pageerror', e => loi.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) loi.push(m.text()); });
  if (tasks) await ctx.addInitScript(ds => { if (!localStorage.getItem('task_dashboard_review_v2_tasks_raw')) localStorage.setItem('task_dashboard_review_v2_tasks_raw', JSON.stringify(ds)); }, tasks);
  if (webApp) {
    await ctx.addInitScript(url => {
      localStorage.setItem('task_dashboard_review_v2_sheet_sync', JSON.stringify({enabled: true, webAppUrl: url, webAppSecret: 'bi-mat-thu', syncOnLoad: false}));
    }, WEB_APP);
    await ctx.route(WEB_APP, async route => {
      const req = JSON.parse(route.request().postData() || '{}');
      await route.fulfill({contentType: 'application/json', body: JSON.stringify(webApp(req))});
    });
  }
  await page.goto(base);
  await page.waitForFunction(() => typeof window.__abNavigate === 'function');
  return {ctx, page, loi};
}

test('tải trang: thư viện và phông tách tệp vẫn nạp đủ, không lỗi JS', {skip}, async () => {
  const {ctx, page, loi} = await moTrang();
  const kq = await page.evaluate(async () => {
    await document.fonts.ready;
    return {chart: typeof Chart, xlsx: typeof XLSX && typeof XLSX.utils, font: document.fonts.check('600 16px "Be Vietnam Pro"'),
      fontViet: document.fonts.check('400 16px "Be Vietnam Pro"', 'Ứng dụng điều hành')};
  });
  assert.deepEqual(kq, {chart: 'function', xlsx: 'object', font: true, fontViet: true});
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Phòng KHTC: bảng đánh giá theo kỳ đổi theo kỳ chọn và có dòng tổng cả phòng', {skip}, async () => {
  const {ctx, page, loi} = await moTrang();
  await page.evaluate(() => window.__abNavigate('khtc'));
  const bang = page.locator('#khtc-kpi-tbody tr');
  assert.ok(await bang.count() >= 1);
  await assert.doesNotReject(page.locator('#khtc-kpi-tfoot td', {hasText: 'Cả phòng'}).waitFor());
  await page.selectOption('#khtc-kpi-period', 'year');
  const nam = new Date().getFullYear();
  assert.match(await page.textContent('#khtc-kpi-title'), new RegExp(`Năm ${nam} \\(01/01/${nam}–31/12/${nam}\\)`));
  // Kỳ chọn được nhớ sau khi tải lại
  await page.reload();
  await page.waitForFunction(() => typeof window.__abNavigate === 'function');
  assert.equal(await page.inputValue('#khtc-kpi-period'), 'year');
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Apps Script cũ hơn bản đi kèm: dashboard cảnh báo cập nhật', {skip}, async () => {
  const {ctx, page} = await moTrang({webApp: () => ({ok: true, version: 7, sheetName: 'Danh sach nhiem vu', dataRows: 3, headersFound: [], missingHeaders: []})});
  await page.click('#btn-sheetsync');
  await page.click('#ss-tab-connect');
  await page.click('#ss-ping');
  await page.locator('#ss-ping-result', {hasText: 'phiên bản 7'}).waitFor();
  assert.match(await page.textContent('#ss-ping-result'), /dashboard đi kèm phiên bản 10/);
  await page.locator('#ss-outdated-banner:not([hidden])').waitFor();
  await ctx.close();
});

test('Sức khỏe hệ thống: hiện lịch chưa cài, lỗi gần nhất và nhật ký', {skip}, async () => {
  const health = {ok: true, version: 8, mailQuota: 97, serverTime: '07/12/2026 08:00:00',
    triggers: [{ham: 'guiNhacHan', ten: 'Email nhắc hạn hằng ngày', caiDat: 'caiDatNhacHan', soLich: 1},
      {ham: 'chayBaoVanBanMoi', ten: 'Báo văn bản mới (5 phút)', caiDat: 'caiDatBaoVanBanMoi', soLich: 1},
      {ham: 'chayDongBoCalendar', ten: 'Đồng bộ Google Calendar (15 phút)', caiDat: 'caiDatDongBoCalendar', soLich: 0},
      {ham: 'guiBaoCaoTuan', ten: 'Email tổng hợp tuần (thứ Hai)', caiDat: 'caiDatBaoCaoTuan', soLich: 2}],
    newDocument: {enabled: true, lastCheckedAt: '07/12/2026 07:55:00', lastSentAt: '', lastError: ''},
    calendar: {configured: false, lastRunAt: '', lastError: ''},
    weekly: {lastSentAt: '', lastError: 'Chưa có "Email lãnh đạo nhận bản tổng hợp" hợp lệ', recipients: 0},
    log: [{thoiGian: '07/12/2026 07:00:01', loai: 'Tự động', soEmail: '3', soNhiemVu: '5', ghiChu: '<script>x</script>'}]};
  const {ctx, page, loi} = await moTrang({webApp: req => req.action === 'health' ? health
    : {ok: true, version: 8, sheetName: 'Danh sach nhiem vu', dataRows: 3, headersFound: [], missingHeaders: []}});
  await page.click('#btn-sheetsync');
  await page.click('#ss-tab-health');
  await page.click('#ss-health-check');
  const kq = page.locator('#ss-health-result');
  await kq.locator('table').first().waitFor();
  const text = await kq.textContent();
  assert.match(text, /Có mục cần xử lý/);
  assert.match(text, /caiDatDongBoCalendar/);
  assert.match(text, /Trùng 2 lịch/);
  assert.match(text, /Lỗi Tổng hợp tuần/);
  assert.match(text, /97/);
  assert.equal(await kq.locator('script').count(), 0);           // nhật ký được thoát HTML
  assert.match(text, /<script>x<\/script>/);
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('điện thoại 375px: trang Phòng KHTC không tràn ngang', {skip}, async () => {
  const {ctx, page} = await moTrang({viewport: {width: 375, height: 800}});
  await page.evaluate(() => window.__abNavigate('khtc'));
  const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(tran <= 1, `tràn ngang ${tran}px`);
  await ctx.close();
});

test('service worker: mở lại được khi mất mạng', {skip}, async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();                                   // trang được service worker điều khiển
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof window.__abNavigate === 'function' && typeof Chart === 'function' && typeof XLSX === 'object');
  assert.ok(await page.locator('#khtc-card').count() === 1);
  await ctx.setOffline(false);
  await ctx.close();
});

test('Phòng KHTC: chọn nhiều việc chưa xong rồi hoàn thành nhanh một lần', {skip}, async () => {
  const viec = (ma, han, nguoi, xong) => ({ma, tt: ma, so_hieu_vb: ma + '/UBND-THKT', noi_dung_vb: 'Văn bản ' + ma, nhiem_vu: 'Nhiệm vụ ' + ma,
    cq_giao: 'UBND tỉnh', cq_chu_tri: 'Phòng Kế hoạch - Tài chính', ngay_ban_hanh: '01/11/2026', han_iso: han, nguoi_phu_trach: nguoi,
    vai_tro_phong: 'Phòng chủ trì', so_cv_hoan_thanh: xong ? '9/BC' : null, ngay_hoan_thanh_iso: xong ? '2026-11-05' : null});
  const {ctx, page, loi} = await moTrang({tasks: [viec('101', '2026-11-10', 'Kiên'), viec('102', '2026-11-12', 'Thư'),
    viec('103', '2026-11-15', 'Kiên'), viec('104', '2026-11-20', 'Chưa phân công'), viec('105', '2026-11-08', 'Nhung', true)]});
  await page.evaluate(() => window.__abNavigate('khtc'));
  const o = page.locator('#khtc-tbody .khtc-sel');
  assert.equal(await page.locator('#khtc-tbody tr').count(), 5);   // việc đã xong vẫn hiện nhưng không có ô chọn
  const truoc = await o.count();
  assert.equal(truoc, 4);
  assert.equal(await page.locator('#khtc-selbar').isHidden(), true);
  await o.nth(0).check();
  await page.locator('#khtc-tbody td.col-sel').nth(1).click();      // bấm vùng ô cũng chọn được
  assert.equal(await page.textContent('#khtc-sel-n'), '2');
  assert.equal(await page.locator('#p2-dialog-overlay .modal-box').isVisible().catch(() => false), false); // không mở chi tiết
  await page.click('#khtc-sel-complete');
  await page.fill('#cd-so', '123/BC-KHTC');
  await page.click('#p2d-ok');
  await page.locator('#khtc-selbar[hidden]').waitFor({state: 'attached'});
  assert.equal(await o.count(), truoc - 2);
  // Chọn tất cả chỉ chọn việc chưa hoàn thành; bỏ chọn ẩn thanh thao tác
  await page.check('#khtc-sel-all');
  assert.equal(await page.textContent('#khtc-sel-n'), String(truoc - 2));
  await page.click('#khtc-sel-clear');
  assert.equal(await page.locator('#khtc-selbar').isHidden(), true);
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Phòng KHTC: lọc «Có thể đã xong», điền sẵn số văn bản gợi ý, mỗi việc một số riêng', {skip}, async () => {
  const viec = (ma, han, ghiChu) => ({ma, tt: ma, so_hieu_vb: ma + '/UBND-THKT', noi_dung_vb: 'Văn bản ' + ma, nhiem_vu: 'Nhiệm vụ ' + ma,
    cq_giao: 'UBND tỉnh', cq_chu_tri: 'Phòng Kế hoạch - Tài chính', ngay_ban_hanh: '01/11/2026', han_iso: han, nguoi_phu_trach: 'Kiên',
    vai_tro_phong: 'Phòng chủ trì', ghi_chu: ghiChu});
  const {ctx, page, loi} = await moTrang({tasks: [
    viec('201', '2026-11-10', 'Đã báo cáo tại VB 77/BC-KHTC ngày 09/11/2026'),
    viec('202', '2026-11-12', 'Đã trình lãnh đạo Sở'),
    viec('203', '2026-11-15', 'Chưa báo cáo, chờ số liệu'),
    viec('204', '2026-11-20', '')]});
  await page.evaluate(() => window.__abNavigate('khtc'));
  assert.equal(await page.textContent('#khtc-goiy-n'), '2');
  await page.click('#khtc-goiy');
  assert.equal(await page.getAttribute('#khtc-goiy', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#khtc-tbody tr').count(), 2);
  assert.match(await page.textContent('#khtc-tbody'), /VB 77\/BC-KHTC ngày 09\/11\/2026/);
  await page.check('#khtc-sel-all');
  await page.click('#khtc-sel-complete');
  const row = ma => page.locator(`#cd-rows .cd-row[data-ma="${ma}"]`);
  assert.equal(await row('201').locator('.cd-r-so').inputValue(), '77/BC-KHTC');
  assert.equal(await row('201').locator('.cd-r-ngay').inputValue(), '2026-11-09');
  // Ô chung chỉ điền cho dòng chưa có giá trị gợi ý / chưa sửa tay
  await page.fill('#cd-so', '88/TTr-KHTC');
  await page.fill('#cd-ngay', '2026-11-11');
  assert.equal(await row('202').locator('.cd-r-so').inputValue(), '88/TTr-KHTC');
  assert.equal(await row('201').locator('.cd-r-so').inputValue(), '77/BC-KHTC');
  await page.click('#p2d-ok');
  await page.locator('#khtc-tbody .khtc-empty').waitFor();
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('task_dashboard_review_v2_tasks_raw')));
  const by = Object.fromEntries(raw.map(t => [t.ma, t]));
  assert.equal(by['201'].so_cv_hoan_thanh, '77/BC-KHTC'); assert.equal(by['201'].ngay_hoan_thanh_iso, '2026-11-09');
  assert.equal(by['202'].so_cv_hoan_thanh, '88/TTr-KHTC'); assert.equal(by['202'].ngay_hoan_thanh_iso, '2026-11-11');
  assert.equal(by['202'].completion_proof, 'Văn bản số 88/TTr-KHTC ngày 11/11/2026');
  assert.equal(by['203'].ngay_hoan_thanh_iso ?? null, null);
  assert.equal(await page.textContent('#khtc-goiy-n'), '0');
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('hoàn thành hàng loạt: dòng không có số văn bản bắt buộc có minh chứng chung', {skip}, async () => {
  const viec = (ma) => ({ma, tt: ma, so_hieu_vb: ma + '/UBND', nhiem_vu: 'Nhiệm vụ ' + ma, cq_chu_tri: 'Phòng KH-TC',
    han_iso: '2026-11-20', nguoi_phu_trach: 'Thư', vai_tro_phong: 'Phòng chủ trì'});
  const {ctx, page} = await moTrang({tasks: [viec('301'), viec('302')]});
  await page.evaluate(() => window.__abNavigate('khtc'));
  await page.check('#khtc-sel-all');
  await page.click('#khtc-sel-complete');
  await page.locator('#cd-rows .cd-row[data-ma="301"] .cd-r-so').fill('5/BC-KHTC');
  await page.click('#p2d-ok');
  await page.locator('#p2-dialog-overlay .p2-err').waitFor();
  assert.match(await page.textContent('#p2-dialog-overlay .p2-err'), /minh chứng/);
  await page.fill('#cd-proof', 'Đã báo cáo tại cuộc họp giao ban');
  await page.click('#p2d-ok');
  await page.locator('#khtc-selbar[hidden]').waitFor({state: 'attached'});
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('task_dashboard_review_v2_tasks_raw')));
  assert.equal(raw.find(t => t.ma === '302').completion_proof, 'Đã báo cáo tại cuộc họp giao ban');
  assert.equal(raw.find(t => t.ma === '302').so_cv_hoan_thanh, null);
  await ctx.close();
});

test('Phòng KHTC: giao người tham mưu và ghi lý do chậm cho nhiều việc một lần', {skip}, async () => {
  const viec = ma => ({ma, tt: ma, so_hieu_vb: ma + '/UBND', nhiem_vu: 'Nhiệm vụ ' + ma, cq_chu_tri: 'Phòng KH-TC',
    han_iso: '2026-11-20', nguoi_phu_trach: 'Chưa phân công', vai_tro_phong: 'Phòng chủ trì'});
  const {ctx, page, loi} = await moTrang({tasks: [viec('401'), viec('402'), viec('403')]});
  await page.evaluate(() => window.__abNavigate('khtc'));
  const o = page.locator('#khtc-tbody .khtc-sel');
  await o.nth(0).check(); await o.nth(1).check();
  await page.click('#khtc-sel-assign');
  assert.ok(await page.locator('#bf-list option[value="Kiên"]').count() >= 1);   // gợi ý từ danh sách thành viên phòng
  await page.fill('#bf-val', '');
  await page.click('#p2d-ok');
  await page.locator('#p2-dialog-overlay .p2-err').waitFor();                       // bắt buộc chọn người
  await page.fill('#bf-val', 'Kiên');
  await page.click('#p2d-ok');
  await page.waitForFunction(() => !document.querySelector('#p2-dialog-overlay.open'));
  await page.check('#khtc-sel-all');
  await page.click('#khtc-sel-delay');
  await page.fill('#bf-val', 'Chờ số liệu các phòng, đơn vị');
  await page.click('#p2d-ok');
  await page.waitForFunction(() => !document.querySelector('#p2-dialog-overlay.open'));
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('task_dashboard_review_v2_tasks_raw')));
  const by = Object.fromEntries(raw.map(t => [t.ma, t]));
  assert.equal(by['401'].nguoi_phu_trach, 'Kiên'); assert.equal(by['402'].nguoi_phu_trach, 'Kiên');
  assert.equal(by['403'].nguoi_phu_trach, 'Chưa phân công');
  for (const m of ['401', '402', '403']) assert.equal(by[m].delay_reason, 'Chờ số liệu các phòng, đơn vị');
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Apps Script v9: kéo dữ liệu qua Web App bằng mã bí mật, không cần link CSV công bố', {skip}, async () => {
  const H = ['STT', 'Số ký hiệu', 'Trích yếu', 'Loại văn bản', 'Cơ quan ban hành', 'Ngày tháng năm ban hành', 'Nội dung nhiệm vụ',
    'Phòng, đơn vị chủ trì', 'Phòng, đơn vị phối hợp', 'Hạn hoàn thành', 'Số văn bản hoàn thành', 'Ngày tháng năm hoàn thành',
    'Người tham mưu', 'Lý do chậm', 'Ghi chú', 'Vai trò phòng', 'Văn bản gốc'];
  const goi = [];
  const {ctx, page, loi} = await moTrang({webApp: req => {
    goi.push(req);
    if (req.action === 'read') return {ok: true, version: 9, sheetName: 'Danh sach', sheetId: 777, rows: [H,
      ['1', '8632/UBND-THKT', 'Báo cáo tình hình', 'Công văn', 'UBND tỉnh', '01/11/2026', 'Báo cáo kết quả', 'Phòng KH-TC', '', '10/12/2026', '', '', 'Kiên', '', '', 'Phòng chủ trì', 'https://drive.google.com/file/d/1abc/view?usp=drivesdk'],
      ['2', '2910/SKHCN', 'Góp ý dự thảo', 'Công văn', 'Sở KH&CN', '02/11/2026', 'Góp ý', 'Phòng KH-TC', '', '12/12/2026', '', '', 'Thư', '', '', '', '']]};
    return {ok: true, version: 9, sheetName: 'Danh sach', dataRows: 2};
  }});
  await page.click('#btn-sheetsync');
  await page.click('#ss-tab-connect');
  assert.equal(await page.inputValue('#sheetsync-url'), '');   // không có link CSV công bố
  await page.click('#sheetsync-test-now');          // thủ công: mở trình hướng dẫn ánh xạ để xem trước
  await page.locator('#wiz-modal-overlay.open').waitFor();
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('task_dashboard_review_v2_sheet_sync')));
  assert.equal(cfg.dataGid, '777');                 // ghi nhớ trang tính để lần sau đọc đúng sheet
  await page.click('#wiz-modal-confirm');           // cột Q «Văn bản gốc» tự ánh xạ, chỉ đọc
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('task_dashboard_review_v2_tasks_raw') || '[]')).some(t => t.so_hieu_vb === '8632/UBND-THKT'));
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('task_dashboard_review_v2_tasks_raw')));
  assert.equal(raw.find(t => t.so_hieu_vb === '8632/UBND-THKT').van_ban_goc, 'https://drive.google.com/file/d/1abc/view?usp=drivesdk');
  assert.equal(raw.find(t => t.so_hieu_vb === '2910/SKHCN').van_ban_goc, null);
  const read = goi.find(g => g.action === 'read');
  assert.equal(read.secret, 'bi-mat-thu');
  assert.equal(typeof read.nguoi, 'string');        // tên tự khai gửi kèm cho nhật ký thay đổi
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('điện thoại: nhắc sao lưu không che hộp thoại đang mở', {skip}, async () => {
  const viec = ma => ({ma, tt: ma, so_hieu_vb: ma + '/UBND', nhiem_vu: 'Nhiệm vụ ' + ma, cq_chu_tri: 'Phòng KH-TC',
    han_iso: '2026-11-20', nguoi_phu_trach: 'Thư', vai_tro_phong: 'Phòng chủ trì'});
  const {ctx, page} = await moTrang({viewport: {width: 375, height: 740}, tasks: [viec('501')]});
  assert.equal(await page.locator('#backup-toast').isVisible(), true);
  await page.evaluate(() => window.__abNavigate('khtc'));
  await page.check('#khtc-sel-all');
  await page.click('#khtc-sel-delay');
  await page.locator('#p2-dialog-overlay.open').waitFor();
  assert.equal(await page.locator('#backup-toast').isVisible(), false);
  await page.click('#p2d-ok');                       // nút xác nhận bấm được, không bị che
  await page.waitForFunction(() => !document.querySelector('#p2-dialog-overlay.open'));
  assert.equal(await page.locator('#backup-toast').isVisible(), true);
  await ctx.close();
});

test('chi tiết nhiệm vụ: «Văn bản gốc» mở link Drive ở cột Q; chưa có link thì tìm PDF trong thư mục sao lưu', {skip}, async () => {
  const viec = (ma, so, link) => ({ma, tt: ma, so_hieu_vb: so, ngay_ban_hanh: '03/11/2026', nhiem_vu: 'Nhiệm vụ ' + ma,
    cq_chu_tri: 'Phòng KH-TC', han_iso: '2026-11-20', nguoi_phu_trach: 'Thư', vai_tro_phong: 'Phòng chủ trì', van_ban_goc: link || null});
  const DRIVE = 'https://drive.google.com/file/d/1abcXYZ/view?usp=drivesdk';
  const {ctx, page, loi} = await moTrang({tasks: [viec('601', '2107/TB-SNNMT'), viec('602', '325/TTr-SCT', DRIVE)]});
  // Thư mục giả lập: _sao-luu\Thông báo\*.pdf; ghi lại các lần window.open
  await page.evaluate(() => {
    const tep = ten => ({kind: 'file', name: ten, getFile: async () => new File(['%PDF-1.4 ' + ten], ten, {type: 'application/pdf'})});
    const thuMuc = (name, con) => ({kind: 'directory', name, async *entries() { for (const c of con) yield [c.name, c]; },
      queryPermission: async () => 'granted', requestPermission: async () => 'granted'});
    const goc = thuMuc('_sao-luu', [thuMuc('Thông báo', [tep('2107-TB-SNNMT_03112026.pdf'), tep('2108-TB-SNNMT_03112026.pdf')])]);
    window.__chon = 0;
    window.showDirectoryPicker = async () => { window.__chon++; return goc; };
    window.__mo = [];
    window.open = (url) => { window.__mo.push(url); return {}; };
  });
  const moChiTiet = async ma => {
    await page.evaluate(() => window.__abNavigate('tasks'));
    await page.click(`#data-table tbody tr[data-ma="${ma}"]`);
    await page.locator('#modal-overlay.open').waitFor();
  };
  // Có link Drive: mở thẳng link
  await moChiTiet('602');
  await page.click('#m-vbgoc');
  assert.deepEqual(await page.evaluate(() => window.__mo), [DRIVE]);
  assert.equal(await page.evaluate(() => window.__chon), 0);
  await page.click('#modal-close');
  // Chưa có link: tìm theo số ký hiệu + ngày ban hành trong thư mục
  await moChiTiet('601');
  await page.click('#m-vbgoc');
  // Xem ngay trong dashboard, không mở cửa sổ bật lên
  await page.locator('#vbgoc-overlay.open').waitFor();
  assert.equal(await page.evaluate(() => window.__mo.length), 1);
  assert.equal(await page.textContent('#vbgoc-ten'), '2107-TB-SNNMT_03112026.pdf');
  assert.equal(await page.getAttribute('#vbgoc-tai', 'download'), '2107-TB-SNNMT_03112026.pdf');
  const noiDung = await page.evaluate(async () => (await fetch(document.getElementById('vbgoc-frame').src)).text());
  assert.equal(noiDung, '%PDF-1.4 2107-TB-SNNMT_03112026.pdf');
  assert.equal(await page.getAttribute('#vbgoc-tab', 'href'), await page.getAttribute('#vbgoc-frame', 'src'));
  await page.keyboard.press('Escape');               // Esc đóng khung xem, chi tiết nhiệm vụ vẫn mở
  await page.locator('#vbgoc-overlay.open').waitFor({state: 'detached'});
  assert.equal(await page.locator('#modal-overlay.open').count(), 1);
  // Không có tệp: báo tên tệp dự kiến; thư mục chỉ chọn một lần
  await page.fill('#m-sohieu', '9999/TB-SNNMT');
  await page.click('#m-vbgoc');
  await page.locator('#app-toast', {hasText: '9999-TB-SNNMT_03112026.pdf'}).waitFor();
  assert.equal(await page.evaluate(() => window.__chon), 1);
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('danh sách: nút văn bản gốc trên từng dòng mở link Drive, không mở chi tiết', {skip}, async () => {
  const DRIVE = 'https://drive.google.com/file/d/1xyz/view?usp=drivesdk';
  const viec = (ma, so, link) => ({ma, tt: ma, so_hieu_vb: so, ngay_ban_hanh: '03/11/2026', nhiem_vu: 'Nhiệm vụ ' + ma,
    cq_chu_tri: 'Phòng Kế hoạch - Tài chính', han_iso: '2026-11-20', nguoi_phu_trach: 'Thư', vai_tro_phong: 'Phòng chủ trì', van_ban_goc: link || null});
  const {ctx, page, loi} = await moTrang({tasks: [viec('701', '325/TTr-SCT', DRIVE), viec('702', ''), viec('703', '2107/TB-SNNMT')]});
  await page.evaluate(() => { window.__mo = []; window.open = url => { window.__mo.push(url); return {}; }; });
  await page.evaluate(() => window.__abNavigate('tasks'));
  assert.equal(await page.locator('#data-table tr[data-ma="701"] .vbgoc-ic.has-link').count(), 1);
  assert.equal(await page.locator('#data-table tr[data-ma="702"] .vbgoc-ic').count(), 0);    // không có số, không có link
  await page.click('#data-table tr[data-ma="701"] .vbgoc-ic');
  assert.deepEqual(await page.evaluate(() => window.__mo), [DRIVE]);
  assert.equal(await page.locator('#modal-overlay.open').count(), 0);
  await page.evaluate(() => window.__abNavigate('khtc'));
  await page.click('#khtc-tbody tr[data-ma="701"] .vbgoc-ic');
  assert.equal(await page.evaluate(() => window.__mo.length), 2);
  assert.equal(await page.locator('#modal-overlay.open').count(), 0);
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Rà soát văn bản gốc: liệt kê việc thiếu số / thiếu link / không thấy PDF trong thư mục', {skip}, async () => {
  const viec = (ma, so, link, xong) => ({ma, tt: ma, so_hieu_vb: so, ngay_ban_hanh: '03/11/2026', nhiem_vu: 'Nhiệm vụ ' + ma,
    cq_chu_tri: 'Phòng KH-TC', han_iso: '2026-11-20', nguoi_phu_trach: 'Thư', van_ban_goc: link || null,
    so_cv_hoan_thanh: xong ? '9/BC' : null, ngay_hoan_thanh_iso: xong ? '2026-11-05' : null});
  const {ctx, page, loi} = await moTrang({tasks: [viec('801', '1/TB', 'https://drive.google.com/file/d/a/view'), viec('802', ''),
    viec('803', '2107/TB-SNNMT'), viec('804', '9999/TB-SNNMT'), viec('805', '', null, true)]});
  await page.evaluate(() => {
    const tep = ten => ({kind: 'file', name: ten, getFile: async () => new File(['%PDF'], ten)});
    const goc = {kind: 'directory', name: '_sao-luu', async *entries() { yield ['2107-TB-SNNMT_03112026.pdf', tep('2107-TB-SNNMT_03112026.pdf')]; },
      queryPermission: async () => 'granted', requestPermission: async () => 'granted'};
    window.showDirectoryPicker = async () => goc;
  });
  await page.click('#btn-more');
  await page.click('#btn-vbgoc-check');
  const dlg = page.locator('#p2d-body .vbgoc-rs');
  await dlg.waitFor();
  assert.match(await dlg.textContent(), /Chưa có số ký hiệu — 1/);            // việc đã xong (805) không tính
  assert.match(await dlg.textContent(), /Chưa có link ở cột Q «Văn bản gốc» — 3/);
  await page.uncheck('#vbgoc-rs-chua');
  assert.match(await dlg.textContent(), /Chưa có số ký hiệu — 2/);
  await page.check('#vbgoc-rs-chua');
  await page.click('#vbgoc-rs-quet');
  await page.locator('#p2d-body h4', {hasText: 'không thấy PDF'}).waitFor();
  const h = page.locator('#p2d-body h4', {hasText: 'không thấy PDF'});
  assert.match(await h.textContent(), /— 1$/);                                 // 9999 không có tệp; 2107 có tệp
  await page.click('#p2d-body .vbgoc-item[data-ma="804"] >> nth=-1');
  await page.locator('#modal-overlay.open').waitFor();
  assert.equal(await page.inputValue('#m-sohieu'), '9999/TB-SNNMT');
  assert.deepEqual(loi, []);
  await ctx.close();
});

test('Sức khỏe hệ thống (v10): khôi phục dòng đã xóa từ nhật ký thay đổi', {skip}, async () => {
  const goi = [];
  const health = {ok: true, version: 10, mailQuota: 90, serverTime: '20/12/2026 08:00:00', triggers: [], log: [],
    newDocument: {}, calendar: {}, weekly: {recipients: 1},
    changes: [{thoiGian: '19/12/2026 15:00:00', thaoTac: 'Xóa dòng', dong: '12', soKyHieu: '8632/UBND-THKT', truong: '(cả dòng)',
      cu: JSON.stringify({'Số ký hiệu': '8632/UBND-THKT', 'Nội dung nhiệm vụ': 'Báo cáo kết quả'}), moi: '', nguoi: 'Lâm', dongNhatKy: 7},
      {thoiGian: '19/12/2026 14:00:00', thaoTac: 'Sửa', dong: '5', soKyHieu: '1/TB', truong: 'Ghi chú', cu: '', moi: 'x', nguoi: 'Lâm', dongNhatKy: 6}]};
  const {ctx, page, loi} = await moTrang({webApp: req => {
    goi.push(req);
    if (req.action === 'health') return health;
    if (req.action === 'restore') return {ok: true, version: 10, row: 40, status: 'ok'};
    if (req.action === 'read') return {ok: true, version: 10, sheetId: 1, rows: [['STT', 'Nội dung nhiệm vụ', 'Phòng, đơn vị chủ trì']]};
    return {ok: true, version: 10, sheetName: 'Danh sach', dataRows: 3, headersFound: [], missingHeaders: []};
  }});
  await page.click('#btn-sheetsync');
  await page.click('#ss-tab-health');
  await page.click('#ss-health-check');
  const kq = page.locator('#ss-health-result');
  await kq.locator('.ss-restore').waitFor();
  assert.equal(await kq.locator('.ss-restore').count(), 1);                    // chỉ dòng «Xóa dòng»
  assert.match(await kq.textContent(), /8632\/UBND-THKT — Báo cáo kết quả/);   // nội dung JSON hiện gọn
  await kq.locator('.ss-restore').click();
  await page.click('#p2d-ok');
  await kq.locator('.ss-chip', {hasText: 'Đã khôi phục'}).waitFor();
  const r = goi.find(g => g.action === 'restore');
  assert.equal(r.logRow, 7); assert.equal(r.secret, 'bi-mat-thu');
  await page.locator('#app-toast', {hasText: 'dòng 40'}).waitFor();
  assert.deepEqual(loi, []);
  await ctx.close();
});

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
  assert.match(await page.textContent('#ss-ping-result'), /dashboard đi kèm phiên bản 8/);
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

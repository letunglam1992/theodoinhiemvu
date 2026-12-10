// Apps Script v9: đọc dữ liệu qua Web App (action read) và nhật ký thay đổi phía máy chủ.
// Sheet/LockService giả lập — không đụng Google Sheet thật.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../gas-backend/Code.gs'), 'utf8');

class Sheet {
  constructor(name, id, data = []) { this.name = name; this.id = id; this.data = data.map(r => r.slice()); this.hidden = false; }
  getName() { return this.name; } getSheetId() { return this.id; }
  getLastRow() { let n = this.data.length; while (n && !this.data[n - 1].some(x => x !== '' && x != null)) n--; return n; }
  getLastColumn() { return Math.max(1, ...this.data.map(r => { let n = r.length; while (n && (r[n - 1] === '' || r[n - 1] == null)) n--; return n; })); }
  hideSheet() { this.hidden = true; } setFrozenRows() {}
  deleteRow(r) { this.data.splice(r - 1, 1); }
  getRange(row, col, h = 1, w = 1) {
    const sh = this;
    const cell = (i, j) => { sh.data[row + i - 1] ??= []; return sh.data[row + i - 1][col + j - 1]; };
    return {
      getDisplayValues: () => Array.from({length: h}, (_, i) => Array.from({length: w}, (_, j) => String(cell(i, j) ?? ''))),
      getDisplayValue: () => String(cell(0, 0) ?? ''),
      setValues(v) { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { cell(i, j); sh.data[row + i - 1][col + j - 1] = v[i][j]; } return this; },
      setValue(v) { cell(0, 0); sh.data[row - 1][col - 1] = v; return this; },
      setNumberFormat() { return this; }, getFormula: () => '', getFormulaR1C1: () => '', setFormulaR1C1() { return this; }
    };
  }
}
const HEADERS = ['STT', 'Số ký hiệu', 'Trích yếu', 'Loại văn bản', 'Cơ quan ban hành', 'Ngày tháng năm ban hành', 'Nội dung nhiệm vụ',
  'Phòng, đơn vị chủ trì', 'Phòng, đơn vị phối hợp', 'Hạn hoàn thành', 'Số văn bản hoàn thành', 'Ngày tháng năm hoàn thành',
  'Người tham mưu', 'Lý do chậm', 'Ghi chú'];
const dong = (stt, so, nv, han, nguoi) => [stt, so, 'Trích yếu ' + so, 'Công văn', 'UBND tỉnh', '01/11/2026', nv, 'Phòng KH-TC', '', han, '', '', nguoi, '', ''];

function backend() {
  const data = new Sheet('Danh sach nhiem vu', 123, [HEADERS, dong('1', '8632/UBND-THKT', 'Báo cáo A', '10/11/2026', 'Kiên'),
    dong('2', '2910/SKHCN-CĐS', 'Góp ý B', '12/11/2026', 'Thư')]);
  const sheets = [data];
  const ss = {getSheets: () => sheets, getSheetByName: n => sheets.find(s => s.name === n), insertSheet: n => { const s = new Sheet(n, 900 + sheets.length); sheets.push(s); return s; }};
  const ctx = {console, Date, Math, JSON, String, Number, Object, Array, Error,
    SpreadsheetApp: {getActiveSpreadsheet: () => ss, flush() {}},
    PropertiesService: {getScriptProperties: () => ({getProperty: () => null, setProperty() {}})},
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    Utilities: {formatDate: () => '09/12/2026 08:00:00'},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: s => ({data: JSON.parse(s), setMimeType() { return this; }})}};
  vm.createContext(ctx); vm.runInContext(source, ctx);
  ctx.CAU_HINH.MA_BI_MAT = 'bi-mat-thu';
  const post = body => ctx.doPost({postData: {contents: JSON.stringify(Object.assign({secret: 'bi-mat-thu'}, body))}}).data;
  return {ctx, data, sheets, post, log: () => ss.getSheetByName('Nhat ky thay doi')};
}

test('read trả nguyên bảng hiển thị như bản CSV, cần đúng mã bí mật', () => {
  const b = backend();
  const r = b.post({action: 'read'});
  assert.equal(r.ok, true); assert.equal(r.version, 9); assert.equal(r.sheetName, 'Danh sach nhiem vu'); assert.equal(r.sheetId, 123);
  assert.equal(r.rows.length, 3); assert.deepEqual(r.rows[0], HEADERS); assert.equal(r.rows[2][1], '2910/SKHCN-CĐS');
  const sai = b.ctx.doPost({postData: {contents: JSON.stringify({secret: 'sai', action: 'read'})}}).data;
  assert.equal(sai.ok, false); assert.equal(sai.error, 'unauthorized'); assert.equal(sai.rows, undefined);
  assert.equal(b.log(), undefined);   // chỉ đọc: không tạo nhật ký
});

test('sửa ô ghi nhật ký giá trị cũ → mới và người thao tác; xung đột không ghi', () => {
  const b = backend();
  const key = {so_hieu_vb: '8632/UBND-THKT', noi_dung_vb: 'Trích yếu 8632/UBND-THKT', nhiem_vu: 'Báo cáo A'};
  const r = b.post({action: 'update', nguoi: 'Lâm', items: [
    {sync_row: 2, id: 'a', key, fields: {so_cv_hoan_thanh: '77/BC-KHTC', ngay_hoan_thanh_iso: '09/11/2026', nguoi_phu_trach: 'Nhung'},
      base: {so_cv_hoan_thanh: '', ngay_hoan_thanh_iso: '', nguoi_phu_trach: 'Người khác'}}]});
  assert.deepEqual([...r.results[0].written].sort(), ['ngay_hoan_thanh_iso', 'so_cv_hoan_thanh']);
  assert.equal(r.results[0].conflicts.length, 1);
  const log = b.log();
  assert.ok(log && log.hidden);
  assert.equal(log.data.length, 3);   // tiêu đề + 2 ô đã ghi; ô xung đột không ghi
  const row = log.data.find(x => x[5] === 'Số văn bản hoàn thành');
  assert.deepEqual(row, ['09/12/2026 08:00:00', 'Sửa', 'Danh sach nhiem vu', 2, '8632/UBND-THKT', 'Số văn bản hoàn thành', '', '77/BC-KHTC', 'Lâm']);
});

test('thêm và xóa dòng ghi đủ nội dung dòng để khôi phục; giá trị dạng công thức được chặn', () => {
  const b = backend();
  b.post({action: 'append', items: [{id: 'n1', fields: {so_hieu_vb: '=HYPERLINK("x")', nhiem_vu: 'Việc mới', han_iso: '20/12/2026'}}]});
  const key = {so_hieu_vb: '2910/SKHCN-CĐS', noi_dung_vb: 'Trích yếu 2910/SKHCN-CĐS', nhiem_vu: 'Góp ý B'};
  const base = {};
  const goc = b.data.data[2];
  ['so_hieu_vb', 'noi_dung_vb', 'loai_van_ban', 'cq_giao', 'ngay_ban_hanh', 'nhiem_vu', 'cq_chu_tri', 'cq_phoi_hop', 'han_iso', 'so_cv_hoan_thanh',
    'ngay_hoan_thanh_iso', 'nguoi_phu_trach', 'delay_reason', 'ghi_chu'].forEach((f, i) => { base[f] = goc[i + 1]; });
  const d = b.post({action: 'delete', nguoi: 'Lâm', items: [{id: 'x', sync_row: 3, key, base}]});
  assert.equal(d.results[0].status, 'ok');
  const log = b.log().data;
  const them = log.find(x => x[1] === 'Thêm dòng'), xoa = log.find(x => x[1] === 'Xóa dòng');
  assert.equal(them[4], "'=HYPERLINK(\"x\")");
  assert.equal(JSON.parse(them[7])['Nội dung nhiệm vụ'], 'Việc mới');
  assert.equal(JSON.parse(xoa[6])['Người tham mưu'], 'Thư');
  assert.equal(xoa[3], 3);
});

test('health trả 10 thay đổi gần nhất, mới nhất trước', () => {
  const b = backend();
  b.ctx.MailApp = {getRemainingDailyQuota: () => 50};
  b.ctx.ScriptApp = {getProjectTriggers: () => []};
  const key = {so_hieu_vb: '8632/UBND-THKT', noi_dung_vb: 'Trích yếu 8632/UBND-THKT', nhiem_vu: 'Báo cáo A'};
  b.post({action: 'update', items: [{sync_row: 2, id: 'a', key, fields: {ghi_chu: 'Lần 1'}, base: {ghi_chu: ''}}]});
  b.post({action: 'update', items: [{sync_row: 2, id: 'a', key, fields: {ghi_chu: 'Lần 2'}, base: {ghi_chu: 'Lần 1'}}]});
  const r = b.ctx.actionHealth_();
  assert.equal(r.changes.length, 2);
  assert.equal(r.changes[0].moi, 'Lần 2'); assert.equal(r.changes[0].cu, 'Lần 1'); assert.equal(r.changes[0].truong, 'Ghi chú');
});

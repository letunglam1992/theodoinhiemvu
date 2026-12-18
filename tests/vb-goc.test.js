// So khớp nhiệm vụ với tệp PDF văn bản gốc trong thư mục sao lưu của phần mềm quét
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const V = vm.runInNewContext(html.match(/<script id="vbgoc-core">([\s\S]*?)<\/script>/)[1] + ';VBGOC', {});
const J = x => JSON.parse(JSON.stringify(x));   // đối tượng tạo trong vm khác realm

// Tên tệp thật trong H:\Van ban den\_sao-luu\Thông báo
const ds = ['1243-TB-VPUB_19112026.pdf', '2093-TB-SNNMT_30102026.pdf', '21-tb-bcđ_11122026.pdf', '2107-TB-SNNMT_03112026.pdf',
  '2108-TB-SNNMT_03112026.pdf', '2434-TB-SNNMT_03122026.pdf', '2093-TB-SNNMT_15012025.pdf', 'ghi-chu.txt']
  .map(ten => ({ten, duongDan: '_sao-luu\\Thông báo\\' + ten}));

test('tách tên tệp: số ký hiệu và ngày ban hành ddmmyyyy', () => {
  assert.deepEqual({...V.tachTenTep('2093-TB-SNNMT_30102026.pdf')}, {so: '2093-tb-snnmt', ngay: '30102026'});
  assert.deepEqual({...V.tachTenTep('21-tb-bcđ_11122026.PDF')}, {so: '21-tb-bcđ', ngay: '11122026'});
  assert.deepEqual({...V.tachTenTep('Bao-cao.pdf')}, {so: 'bao-cao', ngay: ''});
  assert.equal(V.tachTenTep('ghi-chu.txt'), null);
});

test('khớp theo số ký hiệu (“/” thành “-”, không phân biệt hoa thường) và ngày ban hành', () => {
  const k = V.tim(ds, '2107/TB-SNNMT', '03/11/2026');
  assert.deepEqual(J(k.dung.map(f => f.ten)), ['2107-TB-SNNMT_03112026.pdf']);
  assert.equal(V.tim(ds, '21/TB-BCĐ', '11/12/2026').dung[0].ten, '21-tb-bcđ_11122026.pdf');
  assert.equal(V.tim(ds, '1243/TB-VPUB', '2026-11-19').dung.length, 1);        // ngày dạng ISO
  // Chữ “đ” dạng tổ hợp (NFD) vẫn khớp
  assert.equal(V.tim(ds, '21/TB-BCĐ'.normalize('NFD'), '11/12/2026').dung.length, 1);
  // Không khớp số gần giống
  assert.equal(V.tim(ds, '210/TB-SNNMT', '03/11/2026').dung.length, 0);
});

test('cùng số ký hiệu khác năm: chỉ mở tệp đúng ngày; thiếu ngày thì đưa danh sách để chọn', () => {
  const k = V.tim(ds, '2093/TB-SNNMT', '30/10/2026');
  assert.deepEqual(J(k.dung.map(f => f.ten)), ['2093-TB-SNNMT_30102026.pdf']);
  assert.deepEqual(J(k.gan.map(f => f.ten)), ['2093-TB-SNNMT_15012025.pdf']);
  const t = V.tim(ds, '2093/TB-SNNMT', '');
  assert.equal(t.dung.length, 0); assert.equal(t.gan.length, 2);
  assert.deepEqual(J(V.tim(ds, '', '30/10/2026')), {dung: [], gan: []});
});

test('tên tệp dự kiến khi không tìm thấy', () => {
  assert.equal(V.tenDuKien('2302/TB-SNNMT', '27/11/2026'), '2302-TB-SNNMT_27112026.pdf');
  assert.equal(V.tenDuKien('2302/TB-SNNMT', ''), '2302-TB-SNNMT.pdf');
});

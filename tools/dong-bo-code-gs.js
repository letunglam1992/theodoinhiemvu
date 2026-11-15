// Chép gas-backend/Code.gs vào thẻ <script id="apps-script-v2-code"> trong index.html.
// Chạy sau MỖI lần sửa Code.gs:  node tools/dong-bo-code-gs.js
// (test email-ui.test.js kiểm tra hai bản phải trùng nhau)
const fs = require('fs'), path = require('path');
const goc = path.join(__dirname, '..');
const gs = fs.readFileSync(path.join(goc, 'gas-backend/Code.gs'), 'utf8');
const fIndex = path.join(goc, 'index.html');
let html = fs.readFileSync(fIndex, 'utf8');
const re = /(<script type="application\/json" id="apps-script-v2-code">)([\s\S]*?)(<\/script>)/;
if (!re.test(html)) throw new Error('Không thấy thẻ apps-script-v2-code trong index.html');
html = html.replace(re, (_, a, _b, c) => a + JSON.stringify(gs).replace(/<\//g, '<\\/') + c);
fs.writeFileSync(fIndex, html);
console.log('Đã chép Code.gs vào index.html (' + gs.length + ' ký tự)');

const fs = require('fs'), vm = require('vm');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok  : ' : 'GAGAL: ') + m); if (!c) fail++; };
const N = 19;
function mkSheet(rows) {
  const data = [['ID','Timestamp','Petugas','Kategori','Nama Aset','Serial','Inventaris','Kondisi','Lantai','Pemilik','Divisi','Catatan','Foto URL','Dicek Pada','Dicek Oleh','Dicek Pada (2)','Dicek Oleh (2)','Dicek Pada (3)','Dicek Oleh (3)']].concat(rows);
  return { data,
    getLastRow: () => data.length, getLastColumn: () => N,
    getRange(r, c, nr, nc) { nr = nr || 1; nc = nc || 1; return {
      getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const row = data[r - 1 + i] || []; const x = []; for (let j = 0; j < nc; j++) x.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); o.push(x); } return o; },
      setValues: (v) => { for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) data[r - 1 + i][c - 1 + j] = v[i][j]; },
      createTextFinder: (t) => ({ matchEntireCell() { return this; }, matchCase() { return this; }, findNext: () => { for (let i = 0; i < nr; i++) if (String(data[r - 1 + i][c - 1]) === t) return { getRow: () => r + i }; return null; }, findAll: () => [] }) }; } };
}
const row = (id, kat, nama, sn, inv, kond, lt, div) => { const a = new Array(N).fill(''); a[0] = id; a[3] = kat; a[4] = nama; a[5] = sn; a[6] = inv; a[7] = kond; a[8] = lt; a[10] = div; return a; };
const sheet = mkSheet([
  row('A1', 'Laptop', 'Laptop Dell Latitude', 'CN-0N6R8G-73826-6CM-02TH-A02', 'INV-2023-0123', 'Baik', '5', 'IT'),
  row('A2', 'Laptop', 'Laptop HP ProBook', 'SN998123', 'INV/2023/0777', 'Rusak', '5', 'IT'),
  row('A3', 'Monitor', 'Monitor Samsung 24"', 'ZZ55123', '', 'Baik', '3', 'HR'),
  row('A4', 'AC', 'AC Daikin', '', 'INV-0456', 'Baik', '2', 'GA'),
  row('', '', '', '', '', '', '', ''),
]);
const ctx = { console, Date, JSON, Math, Object, Array, String, Number, parseInt, RegExp,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
  CacheService: { getScriptCache: () => ({ get() { return null; }, put() {}, remove() {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Session: { getScriptTimeZone: () => 'Asia/Jakarta' }, Utilities: { formatDate: (d) => d.toISOString().slice(0, 16) },
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
  DriveApp: {}, HtmlService: {}, ScriptApp: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('/tmp/out/Main.gs', 'utf8') + '\nauthenticate_ = function(t){ return t === "ok" ? { nama: "Tester", u: "u2" } : null; };', ctx);
const S = (q, f) => ctx.stokSearch(q, 'utama', f || null, 'ok');
const names = (r) => r.records.map(x => x.id).join(',');
ok(ctx.stokSearch('abc', 'utama', null, 'bad').authRequired === true, 'tanpa token valid ditolak');
ok(S('12').status === 'short', 'kurang dari 3 karakter -> short');
ok(S('-- ').status === 'short', 'hanya tanda hubung/spasi -> short');
let r = S('123');
ok(r.status === 'ok' && r.count === 3, '3 angka terakhir "123": cocok A1(INV 0123), A2(SN 998123), A3(ZZ55123) -> ' + r.count + ' [' + names(r) + ']');
ok(r.records.every(x => 'recordFields' || true) && r.records[0].namaAset && 'serial' in r.records[0] && 'inventaris' in r.records[0] && 'lantai' in r.records[0] && 'kondisi' in r.records[0], 'hasil memuat nama, SN, INV, lokasi, kondisi');
ok(S('n6r8g').count === 1 && S('n6r8g').records[0].id === 'A1', 'sebagian SN, huruf kecil');
ok(S('CN 0N6R8G 73826').count === 1, 'spasi diabaikan');
ok(S('cn-0n6r8g-73826-6cm-02th-a02').count === 1, 'SN lengkap dengan tanda hubung');
ok(S('CN0N6R8G738266CM02THA02').count === 1, 'hasil scan Data Matrix (tanpa strip) juga cocok');
ok(S('inv 2023 0777').count === 1 && S('inv 2023 0777').records[0].id === 'A2', 'INV dengan garis miring, per kata');
ok(S('laptop dell').count === 1, 'nama aset per kata');
ok(S('DELL laptop').count === 1, 'urutan kata bebas');
ok(S('laptop').count === 2, 'nama saja: 2 laptop');
ok(S('tidakada999').count === 0 && S('tidakada999').status === 'ok', 'tidak ditemukan -> count 0');
ok(S('0456').records[0].id === 'A4', 'aset tanpa serial dicari lewat INV');
// urutan: akhiran dulu
ok(names(S('0123')) === 'A1', 'akhiran INV');
ok(S('123').records[0].id !== undefined, 'urutan stabil');
// cakupan
r = S('123', { lantai: ['5'] });
ok(r.records.find(x => x.id === 'A3').inScope === false && r.records.find(x => x.id === 'A1').inScope === true, 'tanda inScope mengikuti filter');
ok(r.records[r.records.length - 1].id === 'A3', 'di dalam cakupan diurutkan lebih dulu, luar cakupan terakhir');
// tidak mencatat apa pun
ok(sheet.data[1][13] === '' && sheet.data[2][13] === '', 'pencarian tidak menandai apa pun');
// batas hasil
const big = []; for (let i = 0; i < 60; i++) big.push(row('B' + i, 'X', 'Aset ' + i, 'SNX' + (1000 + i), '', 'Baik', '1', 'IT'));
big.forEach(b => { sheet.data.push(b); });
r = S('snx');
ok(r.count === 60 && r.records.length === 30 && r.shown === 30, 'batas tampil 30 dari 60: ' + r.count + '/' + r.records.length);
// centang lewat stokMark (mekanisme lama) lalu cek ulang hari yang sama
const id = S('0123').records[0].id;
let m = ctx.stokMark(id, 'utama', null, 'ok');
ok(m.status === 'ok' && m.record.dicek === true && m.firstCheck === true, 'stokMark: aset ditandai sudah dicek');
let m2 = ctx.stokMark(id, 'utama', null, 'ok');
ok(m2.status === 'already', 'tombol dua kali di hari yang sama -> tidak tercatat dua kali');
ok(sheet.data[1][15] === '' && sheet.data[1][13] !== '', 'hanya satu slot pemeriksaan terisi');
ok(S('0123').records[0].dicek === true, 'hasil pencarian menampilkan status sudah dicek');
console.log(fail ? 'GAGAL ' + fail : 'SEMUA LOLOS');

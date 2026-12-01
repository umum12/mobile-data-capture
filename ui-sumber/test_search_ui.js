const { chromium } = require('/opt/npm-tools/node_modules/playwright');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok  : ' : 'GAGAL: ') + m); if (!c) fail++; };
const R = (id, n, sn, inv, k, extra) => Object.assign({ id, namaAset: n, kategori: 'Laptop', serial: sn, inventaris: inv, lantai: '5', divisi: 'IT', pemilik: '', kondisi: k, catatan: '', dicek: false, cekWaktu: '', cekOleh: '', riwayat: [] }, extra || {});
const DB = [R('A1', 'Laptop Dell', 'GMGNSM2', 'INV-0123', 'Baik'), R('A2', 'Laptop HP', 'SN998123', 'INV-0777', 'Rusak'), R('A3', 'Monitor', 'ZZ55123', '', 'Baik', { dicek: true, cekWaktu: '30 Nov 10:00', cekOleh: 'Budi' })];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  await ctx.addInitScript(() => { window.__beeps = []; const AC = window.AudioContext || window.webkitAudioContext; if (AC) { const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__beeps.push(1); return o.call(this); }; } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('mac_auth_v1', JSON.stringify({ token: 'x', id: 'u2', nama: 'Petugas 2', expiresAt: Date.now() + 3600e3 })); localStorage.setItem('mac_sound_v1', '1'); } catch (e) {} });
  const calls = []; let failMark = false, markDelay = 0;
  await page.route(/script\.google\.com/, async r => {
    const req = JSON.parse(r.request().postData() || '{}'); calls.push(req);
    let data;
    if (req.fn === 'getStokData') data = { sheet: 'utama', total: 3, dicek: 1, belumTotal: 2, belum: DB.filter(x => !x.dicek), recent: DB.filter(x => x.dicek), overall: { total: 3, dicek: 1 }, options: { kategori: [], lantai: [], divisi: [], kondisi: [] } };
    else if (req.fn === 'stokIndex') data = { status: 'ok', count: DB.length, records: DB.map(h => Object.assign({}, h, { inScope: true })) };
    else if (req.fn === 'stokSearch') {
      const q = String(req.args[0]).toLowerCase().replace(/[^a-z0-9]/g, '');
      const hits = DB.filter(x => (x.namaAset + x.serial + x.inventaris).toLowerCase().replace(/[^a-z0-9]/g, '').includes(q));
      data = { status: 'ok', query: req.args[0], count: hits.length, shown: hits.length, records: hits.map(h => Object.assign({}, h, { inScope: true })) };
    } else if (req.fn === 'stokMark') {
      if (markDelay) await new Promise(s => setTimeout(s, markDelay));
      if (failMark) { return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { status: 'error', message: 'Server sibuk' } }) }); }
      const t = DB.find(x => x.id === req.args[0]); const first = !t.dicek; t.dicek = true; t.cekWaktu = '30 Nov 11:00'; t.cekOleh = 'Petugas 2';
      data = { status: 'ok', record: Object.assign({}, t), inScope: true, firstCheck: first };
    } else data = { status: 'error', message: 'x' };
    r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
  });
  await page.route(/fonts\.|jsdelivr/, r => r.abort());
  await page.goto('http://localhost:8765/index.html'); await page.waitForTimeout(800);
  await page.click('#tabCek'); await page.waitForSelector('#cekSearchInput'); await page.waitForTimeout(800);
  ok(await page.isVisible('#cekSearchInput'), 'kolom cari tampil di Cek Stok');
  const q = (s) => page.fill('#cekSearchInput', s);
  await q('12'); await page.waitForTimeout(500);
  ok((await page.textContent('#cekSearchMeta')).includes('minimal 3') && !calls.some(c => c.fn === 'stokSearch'), 'kurang dari 3 karakter: tidak memanggil server');
  await q('123'); await page.waitForTimeout(900);
  ok((await page.textContent('#cekSearchMeta')).includes('3') && (await page.locator('#cekSearchList .cek-item').count()) === 3, 'indikator jumlah + 3 hasil');
  ok(calls.some(c => c.fn === 'stokIndex'), 'indeks dimuat sekali');
  const n0 = calls.filter(c => c.fn === 'stokSearch').length; await q('SN998'); await page.waitForTimeout(60);
  ok((await page.locator('#cekSearchList .cek-item').count()) === 1 && calls.filter(c => c.fn === 'stokSearch').length === n0, 'pencarian lokal instan (<60 ms), tanpa panggilan server');
  await q('123'); await page.waitForTimeout(100);
  const t0 = await page.textContent('#cekSearchList .cek-item'); ok(/SN GMGNSM2/.test(t0) && /INV INV-0123/.test(t0) && /Lt 5/.test(t0) && /Baik/.test(t0), 'baris memuat nama, SN, INV, lokasi, kondisi');
  ok(!(await page.isVisible('.cek-tabs')), 'tab daftar disembunyikan saat mencari');
  ok(!calls.some(c => c.fn === 'stokMark'), 'hasil muncul TANPA menandai otomatis');
  ok((await page.locator('#cekSearchList .cek-item').nth(2).textContent()).includes('Sudah dicek'), 'aset sudah dicek ditandai');
  await q('zzzzz'); await page.waitForTimeout(900);
  ok((await page.textContent('#cekSearchMeta')).includes('Aset tidak ditemukan'), 'pesan "Aset tidak ditemukan"');
  await q('123'); await page.waitForTimeout(900);
  // popup
  await page.locator('#cekSearchList .cek-item').nth(0).locator('[data-sact]').click();
  ok(await page.isVisible('#cekMatchOverlay'), 'popup konfirmasi tampil');
  const card = await page.textContent('#cekMatchCard'); ok(/Laptop Dell/.test(card) && /GMGNSM2/.test(card) && /INV-0123/.test(card), 'popup menampilkan nama, SN, INV');
  ok((await page.textContent('#cekMatchOverlay')).includes('Apakah aset ini sudah cocok dan ditemukan secara fisik?'), 'pertanyaan konfirmasi');
  ok(!calls.some(c => c.fn === 'stokMark'), 'belum ada penyimpanan sebelum konfirmasi');
  await page.click('#cekMatchNo'); await page.waitForTimeout(200);
  ok(!(await page.isVisible('#cekMatchOverlay')) && !calls.some(c => c.fn === 'stokMark'), 'Batal menutup tanpa mengubah status');
  // Back menutup popup
  await page.locator('#cekSearchList .cek-item').nth(0).locator('[data-sact]').click(); await page.waitForTimeout(150);
  await page.goBack(); await page.waitForTimeout(300);
  ok(!(await page.isVisible('#cekMatchOverlay')), 'tombol Back menutup popup');
  // konfirmasi gagal
  failMark = true; await page.evaluate(() => { window.__beeps.length = 0; });
  await page.locator('#cekSearchList .cek-item').nth(0).locator('[data-sact]').click();
  await page.click('#cekMatchYes'); await page.waitForTimeout(600);
  ok(!(await page.isVisible('#cekMatchOverlay')) && !(await page.locator('#cekSearchList .cek-item').nth(0).textContent()).includes('Sudah dicek') && !(await page.locator('#cekSearchList .cek-item').nth(0).textContent()).includes('Berhasil'), 'gagal simpan: status tidak berubah');
  ok((await page.evaluate(() => window.__beeps.length)) > 0, 'gagal simpan: ada bunyi peringatan');
  // sukses dengan klik ganda
  failMark = false; markDelay = 500; await page.evaluate(() => { window.__beeps.length = 0; calls0 = 0; });
  const before = calls.filter(c => c.fn === 'stokMark').length;
  await page.locator('#cekSearchList .cek-item').nth(0).locator('[data-sact]').click();
  await page.click('#cekMatchYes'); await page.click('#cekMatchYes', { force: true, timeout: 500 }).catch(() => {}); await page.waitForTimeout(1200);
  ok(calls.filter(c => c.fn === 'stokMark').length - before === 1, 'klik ganda Ya hanya mengirim satu permintaan');
  const row0 = await page.locator('#cekSearchList .cek-item').nth(0).textContent();
  ok(/Berhasil dicek/.test(row0), 'indikator "Berhasil dicek"');
  ok((await page.evaluate(() => window.__beeps.length)) > 0, 'bunyi sukses setelah tersimpan');
  await q(''); await page.waitForTimeout(300);
  ok(await page.isVisible('.cek-tabs') && (await page.textContent('#cekSudahN')).includes('2'), 'hapus pencarian: tab kembali, jumlah Sudah dicek = 2');
  await page.click('.cek-tabs button[data-list="sudah"]'); await page.waitForTimeout(200);
  ok((await page.locator('#cekList .cek-item').count()) === 2 && (await page.textContent('#cekList')).includes('Laptop Dell'), 'aset masuk tab Sudah dicek');
  await page.screenshot({ path: '/tmp/t/search_done.png' });
  // tampilan
  await q('123'); await page.waitForTimeout(900); await page.locator('#cekSearchList .cek-item').nth(1).locator('[data-sact]').click(); await page.waitForTimeout(200);
  await page.screenshot({ path: '/tmp/t/search_popup.png' });
  ok(!errs.length, 'tanpa error JS ' + errs.join('|'));
  console.log(fail ? 'GAGAL ' + fail : 'SEMUA LOLOS'); await b.close();
})();

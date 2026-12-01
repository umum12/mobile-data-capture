const { chromium } = require('/opt/npm-tools/node_modules/playwright');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok  : ' : 'GAGAL: ') + m); if (!c) fail++; };
const row = (id, n, sn, inv, cek) => ({ id, waktu: '01 Des 2026 10:00', waktuMs: 1, petugas: 'A', kategori: 'Laptop', namaAset: n, kondisi: 'Baik', lantai: '5', divisi: 'IT', pemilik: '', serial: sn, inventaris: inv, fotoUrl: '', fotoThumb: '', catatan: '', cek: cek || '' });
const DB = [row('R1', 'Laptop Dell', 'SN111', 'INV-1'), row('R2', 'Monitor LG', 'SN222', 'INV-2', '30 Nov 2026 10:00 · Budi')];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  await ctx.addInitScript(() => { window.__vib = []; navigator.vibrate = (p) => { window.__vib.push(p); return true; }; window.__beeps = 0; const AC = window.AudioContext; if (AC) { const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__beeps++; return o.call(this); }; } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('mac_auth_v1', JSON.stringify({ token: 'x', id: 'u2', nama: 'Petugas 2', expiresAt: Date.now() + 3600e3 })); localStorage.setItem('mac_sound_v1', '1'); localStorage.setItem('mac_history_cols_v2', JSON.stringify(['no','namaAset','serial','inventaris','lantai','cek'])); } catch (e) {} });
  const calls = []; let mode = 'ok', delay = 0;
  await page.route(/script\.google\.com/, async r => {
    const req = JSON.parse(r.request().postData() || '{}'); calls.push(req); let data;
    if (req.fn === 'getHistoryData') data = { total: 2, rows: DB.map(x => Object.assign({}, x)), pageSize: 50, maxLimit: 500 };
    else if (req.fn === 'stokMark') {
      if (delay) await new Promise(s => setTimeout(s, delay));
      if (mode === 'fail') data = { status: 'error', message: 'Server sibuk' };
      else if (mode === 'already') data = { status: 'already', record: { riwayat: [{ waktu: '02 Des 2026 08:00', oleh: 'Petugas 2' }] } };
      else data = { status: 'ok', record: { riwayat: [{ waktu: '02 Des 2026 09:15', oleh: 'Petugas 2' }] }, inScope: true, firstCheck: true };
    } else data = {};
    r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
  });
  await page.route(/fonts\.|jsdelivr/, r => r.abort());
  await page.goto('http://localhost:8765/tabel.html'); await page.waitForSelector('#histBody tr[data-id]');
  const tr = (i) => page.locator('#histBody tr').nth(i);
  const tap = async (i, gap) => { const bb = await tr(i).locator('td').nth(2).boundingBox(); const x = bb.x + 10, y = bb.y + bb.height / 2; await page.touchscreen.tap(x, y); if (gap) await page.waitForTimeout(gap); };
  await tap(0, 700); await tap(0);  // dua ketukan lambat -> tidak memicu
  await page.waitForTimeout(600);
  ok(await page.locator('#cekOverlay').isHidden(), 'dua ketukan lambat (700 ms) tidak membuka popup');
  await tap(0, 80); await tap(1); await page.waitForTimeout(150);
  ok(await page.locator('#cekOverlay').isHidden(), 'ketukan di dua baris berbeda tidak membuka popup');
  await page.waitForTimeout(500);
  await tap(0, 90); await tap(0); await page.waitForTimeout(600);
  ok(await page.locator('#cekOverlay').isVisible(), 'double tap membuka popup');
  const info = await page.textContent('#cekInfo'); ok(/Laptop Dell/.test(info) && /SN111/.test(info) && /INV-1/.test(info) && /Lt 5/.test(info), 'popup menampilkan nama, SN, INV, lokasi');
  ok(((await page.evaluate(() => window.__vib)).length) >= 1 && (await page.evaluate(() => window.__beeps)) >= 1, 'popup disertai getar dan bunyi');
  ok(!calls.some(c => c.fn === 'stokMark'), 'belum menyimpan sebelum konfirmasi');
  await page.click('#btnCekNo'); await page.waitForTimeout(100);
  ok(await page.locator('#cekOverlay').isHidden() && !calls.some(c => c.fn === 'stokMark'), 'Batal menutup tanpa menyimpan');
  // gagal
  mode = 'fail'; await page.waitForTimeout(500); await tap(0, 90); await tap(0); await page.waitForTimeout(600);
  await page.click('#btnCekYes'); await page.waitForTimeout(400);
  ok((await page.textContent('#toast')).includes('Server sibuk') && (await tr(0).textContent()).indexOf('Petugas 2') < 0, 'gagal: notifikasi gagal, kolom Dicek tidak berubah');
  // sukses + klik ganda
  mode = 'ok'; delay = 400; await page.waitForTimeout(500); await tap(0, 90); await tap(0); await page.waitForTimeout(600);
  await page.dblclick('#btnCekYes'); await page.waitForTimeout(900);
  ok(calls.filter(c => c.fn === 'stokMark').length === 2, 'klik ganda Konfirmasi hanya satu permintaan (total 2 dgn yg gagal)');
  ok(await page.locator('#histBody tr.cek-flash').count() === 1, 'baris berkedip sebagai tanda berhasil');
  ok((await tr(0).textContent()).includes('02 Des 2026 09:15 · Petugas 2'), 'tabel langsung terisi petugas + waktu');
  ok((await page.textContent('#toast')).includes('Berhasil dicek'), 'notifikasi berhasil');
  ok(await page.locator('#cekOverlay').isHidden(), 'popup tertutup');
  // sudah dicek hari ini
  mode = 'already'; delay = 0; await page.waitForTimeout(500); await tap(1, 90); await tap(1); await page.waitForTimeout(600);
  ok((await page.textContent('#cekLast')).includes('Budi'), 'popup menampilkan pemeriksaan terakhir');
  await page.click('#btnCekYes'); await page.waitForTimeout(400);
  ok((await page.textContent('#toast')).includes('Sudah dicek hari ini'), 'sudah dicek hari ini: tidak dicatat dua kali');
  // tidak mengganggu: tombol Back menutup popup; centang tetap jalan; tekan tahan buka menu aksi
  await page.waitForTimeout(500); await tap(0, 90); await tap(0); await page.waitForTimeout(600);
  await page.goBack(); await page.waitForTimeout(250);
  ok(await page.locator('#cekOverlay').isHidden(), 'tombol Back menutup popup');
  await page.locator('#histBody tr').nth(0).locator('.row-chk').check(); await page.waitForTimeout(100);
  ok(await page.locator('#cekOverlay').isHidden(), 'mengetuk kotak centang tidak memicu Cek Stok');
  await page.locator('#histBody tr').nth(0).locator('.row-chk').uncheck();
  ok(errs.length === 0, 'tanpa error JS ' + errs.join('|'));
  await b.close(); console.log(fail ? 'ADA GAGAL' : 'SEMUA LOLOS'); process.exit(fail ? 1 : 0);
})();

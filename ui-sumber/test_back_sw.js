const { chromium } = require('/opt/npm-tools/node_modules/playwright');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok  : ' : 'GAGAL: ') + m); if (!c) fail++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, permissions: ['camera'] });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('mac_auth_v1', JSON.stringify({ token: 'x', id: 'u2', nama: 'Petugas 2', expiresAt: Date.now() + 3600e3 })); } catch (e) {} });
  await page.route(/script\.google\.com/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'x' }) }));
  await page.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr/, r => r.abort());
  const U = 'http://localhost:8765/index.html';
  await page.goto(U); await page.waitForTimeout(1200);
  const hid = id => page.evaluate(i => document.getElementById(i).hidden, id);
  const show = id => page.evaluate(i => { document.getElementById(i).hidden = false; }, id);
  // 1 dialog tunggal
  await show('confirmOverlay'); await page.waitForTimeout(100);
  await page.goBack(); await page.waitForTimeout(300);
  ok(await hid('confirmOverlay'), 'Back menutup dialog');
  ok(page.url() === U, 'tetap di halaman aplikasi: ' + page.url());
  // 2 bertumpuk
  await show('editOverlay'); await page.waitForTimeout(50); await show('duplicateConfirmOverlay'); await page.waitForTimeout(100);
  await page.goBack(); await page.waitForTimeout(300);
  ok((await hid('duplicateConfirmOverlay')) && !(await hid('editOverlay')), 'Back pertama hanya menutup dialog teratas');
  await page.goBack(); await page.waitForTimeout(300);
  ok(await hid('editOverlay') && page.url() === U, 'Back kedua menutup dialog di bawahnya');
  // 3 ditutup oleh aplikasi sendiri (tombol) -> tidak meninggalkan entri riwayat
  const len = await page.evaluate(() => history.length);
  await show('confirmOverlay'); await page.waitForTimeout(100);
  await page.evaluate(() => { document.getElementById('confirmOverlay').hidden = true; }); await page.waitForTimeout(300);
  const st = await page.evaluate(() => history.state);
  ok(!st || !st.macOv, 'ditutup oleh aplikasi: entri sementara dibuang');
  // 4 tombol Batal sungguhan dipanggil
  await page.evaluate(() => { window.__c = 0; document.getElementById('btnCancelReset').addEventListener('click', () => window.__c++); });
  await show('confirmOverlay'); await page.waitForTimeout(100); await page.goBack(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.__c) === 1, 'Back menekan tombol Batal milik dialog (logika tutup sendiri jalan)');
  // 5 kamera
  await page.evaluate(() => document.querySelector('.cam-btn[data-target="fSerial"]').click());
  await page.waitForSelector('.cam-overlay:not([hidden])'); await page.waitForTimeout(300);
  await page.goBack(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelector('.cam-overlay').hidden) && page.url() === U, 'Back menutup kamera');
  await page.evaluate(() => document.querySelector('.cam-btn[data-target="fSerial"]').click()); await page.waitForTimeout(300);
  await page.click('.cam-x'); await page.waitForTimeout(300);
  ok(!(await page.evaluate(() => history.state && history.state.macOv)), 'tutup kamera via X: bersih');
  // 6 stabil berulang
  for (let i = 0; i < 4; i++) { await show('confirmOverlay'); await page.waitForTimeout(80); await page.goBack(); await page.waitForTimeout(200); }
  ok(await hid('confirmOverlay') && page.url() === U, 'buka/Back berulang stabil');
  ok(!errs.length, 'tanpa error JS ' + errs.join('|'));

  // ---- service worker ----
  await page.goto(U); await page.waitForTimeout(500);
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok(sw, 'service worker aktif');
  await page.reload(); await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(e => console.log('reload err', e.message));
  await page.waitForTimeout(1500);
  const title = await page.title(); const hasBtn = await page.locator('#btnSave').count();
  ok(hasBtn === 1, 'offline: halaman input tetap terbuka dari cache (' + title + ')');
  const p2 = await ctx.newPage(); await p2.goto('http://localhost:8765/tabel.html', { timeout: 15000 }).catch(() => {});
  await p2.waitForTimeout(800);
  ok((await p2.content()).length > 50000, 'offline: tabel.html juga dari cache');
  await ctx.setOffline(false);
  console.log(fail ? 'GAGAL ' + fail : 'SEMUA LOLOS'); await b.close();
})();

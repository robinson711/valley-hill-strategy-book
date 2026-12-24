// Drives the real app in Chrome at iPhone 17 Pro size (402 x 874). Set BASE_URL to test the live site and SHOTS to save screenshots.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), tmp = mkdtempSync(join(tmpdir(), 'vhsb-')), shots = process.env.SHOTS;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let swap = null, server, chrome, ws, base = process.env.BASE_URL, n = 0, taps = 0; const calls = new Map(), errors = [], choosers = [];
const send = (method, params = {}, sessionId = send.sid) => new Promise((ok, no) => { const id = ++n; calls.set(id, { ok, no, method }); ws.send(JSON.stringify({ id, method, params, sessionId: sessionId ?? undefined })); });
const js = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const until = async (expr, what = expr) => { for (let i = 0; i < 100; i++) { try { if (await js(expr)) return; } catch { /* page is changing */ } await wait(50); } throw new Error('Timed out: ' + what + '\n' + await js('document.body.innerText.slice(0,600)')); };
const go = async hash => { await js(`location.hash = ${JSON.stringify(hash)}`); await wait(60); };
const click = async (text, scope = 'document') => { taps++; await js(`(() => { const e = [...(${scope}).querySelectorAll('button, a, summary')].filter(b => b.offsetParent !== null || b.closest('dialog, nav')).find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (!e) throw new Error('No button: ' + ${JSON.stringify(text)} + ' in ' + document.body.innerText.slice(0, 500)); e.click(); })()`); await wait(25); };
const chip = (group, text) => click(text, `document.querySelector('[role=group][aria-label="${group}"]')`);
const text = () => js('document.body.innerText');
const stored = () => js(`new Promise((ok, no) => { const q = indexedDB.open('valley-hill-strategy-book'); q.onsuccess = () => { const t = q.result.transaction(['kv', 'rounds']), a = t.objectStore('kv').get('book'), b = t.objectStore('rounds').getAll(); t.oncomplete = () => { q.result.close(); ok({ ...a.result, rounds: b.result }); }; }; q.onerror = no; })`);
const shot = async name => { if (!shots) return; mkdirSync(shots, { recursive: true }); writeFileSync(join(shots, name + '.png'), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); };
const upload = async (button, file) => { choosers.length = 0; await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('button')].find(b => b.textContent === '${button}').click()`, userGesture: true }); for (let i = 0; i < 60 && !choosers.length; i++) await wait(50); assert.ok(choosers.length, 'file picker opened'); await send('DOM.setFileInputFiles', { files: [file], backendNodeId: choosers[0].backendNodeId }); await until(`!!document.querySelector('dialog')`, 'import dialog'); };
const download = async (button, ext) => { const old = new Set(readdirSync(tmp)); await click(button); for (let i = 0; i < 100; i++) { const f = readdirSync(tmp).find(x => !old.has(x) && x.endsWith(ext)); if (f) { await wait(80); return join(tmp, f); } await wait(50); } throw new Error('No download'); };
const reload = async () => { await send('Page.reload'); await wait(200); await until(`document.body?.dataset.ready === 'yes'`, 'app ready'); };

before(async () => {
  assert.ok(existsSync(CHROME), 'Chrome is needed for these tests. Set CHROME to its path.');
  if (!base) {
    server = http.createServer((q, r) => { const p = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/app\//, '').replace(/^$/, 'index.html')); if (!existsSync(p)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'text/plain' }).end(swap && p.endsWith('/sw.js') ? readFileSync(p, 'utf8').replace(/VERSION = '.*'/, `VERSION = '${swap}'`) : readFileSync(p)); });
    await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/app/`;
  }
  const profile = join(tmp, 'profile'); chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort'); for (let i = 0; i < 200 && !existsSync(portFile); i++) await wait(50); await wait(100);
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n'); ws = new WebSocket(`ws://127.0.0.1:${port}${path}`); await new Promise(r => { ws.onopen = r; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const c = calls.get(d.id); calls.delete(d.id); d.error ? c.no(new Error(c.method + ': ' + d.error.message)) : c.ok(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text + ' ' + (d.params.entry.url ?? '')); else if (d.method === 'Page.fileChooserOpened') choosers.push(d.params); };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); send.sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  for (const d of ['Page', 'Runtime', 'Log', 'DOM', 'Network']) await send(d + '.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 402, height: 874, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.setInterceptFileChooserDialog', { enabled: true }); await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: tmp }, null);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'navigator.canShare = undefined;' }); await send('Page.navigate', { url: base }); await until(`document.body?.dataset.ready === 'yes'`, 'app ready');
});
after(async () => { try { await send('Browser.close', {}, null); } catch { /* already closed */ } chrome?.kill(); server?.close(); });

const pars = { hillside: [4, 4, 3, 5, 4, 4, 3, 5, 4], valleyside: [4, 3, 5, 4, 4, 4, 3, 5, 4], lakeside: [5, 4, 3, 4, 4, 4, 5, 3, 4] };
const setup = { app: 'valley-hill-strategy-book', schema: 1, kind: 'setup', data: { holes: Object.entries(pars).flatMap(([nine, ps]) => ps.map((par, i) => ({ nine, number: i + 1, par, plan: i === 0 ? { teeClub: 'Driver', target: 'Left edge of the far bunker', preferredMiss: 'Right rough', avoid: 'Water left', layup: '100 yards', greenNotes: 'Stay below the hole. Bunkers short left and right.', carries: [{ label: 'Front bunker', yards: 215 }] } : {} }))) } };
let entered, backupFile;
test('27 holes show, with missing data labeled', async () => { assert.equal(await js(`document.querySelectorAll('.holes li').length`), 27); assert.match(await text(), /needs entry/); assert.match(await text(), /27 of 27 holes still need/); });
test('pars and hole shapes are there without importing anything', async () => { const d = await stored(); assert.equal(d.holes.reduce((a, h) => a + h.par, 0), 107); assert.ok(d.holes.every(h => h.diagram.some(i => i.type === 'fairway' && i.pts))); });
test('setup file imports', async () => { const f = join(tmp, 'in-setup.json'); writeFileSync(f, JSON.stringify(setup)); await go('#/more'); await upload('Import file', f); await click('Import', `document.querySelector('dialog')`); await until(`document.getElementById('toast').textContent === 'Import complete.'`); assert.equal((await stored()).holes[0].plan.target, 'Left edge of the far bunker'); });
test('a full 18-hole round can be entered', async () => {
  await go('#/log'); await click('Enter a round'); await click('Start with hole 1'); taps = 0;
  const all = [...pars.hillside, ...pars.valleyside];
  for (let i = 0; i < 18; i++) {
    await until(`document.querySelector('h1').textContent.startsWith('Hole ${i + 1} ')`, `hole ${i + 1}`); const p3 = all[i] === 3;
    await chip('Score', String(all[i] + (i % 3))); if (i === 0) assert.equal(await js(`document.querySelector('[aria-label="Tee club"] [aria-pressed=true]').textContent`), 'Dr', 'planned club is filled in');
    if (p3) await chip('Club', '7i'); else { if (i) await chip('Tee club', 'Dr'); await chip('Fairway', i % 2 ? 'Left' : 'Hit'); await chip('Approach club', '8i'); }
    await chip(p3 ? 'Tee shot result' : 'Approach result', 'Short'); await chip('Putts', '2'); if (i === 4) { await chip('Penalties', '1'); await js(`(() => { const x = document.querySelector('.entry input'); x.value = 'Plugged, "bad" lie'; x.dispatchEvent(new Event('input')); })()`); await shot('entry'); }
    await click(i < 17 ? 'Next hole' : 'Check round');
  }
  console.log(`Taps for a full round: ${taps}`); await until(`document.querySelector('h1').textContent === 'Check round'`); await shot('finish'); await click('Save round'); await until(`document.querySelector('h1').textContent === 'Review'`); await shot('review');
  entered = await stored(); assert.equal(entered.rounds.length, 1); assert.equal(entered.draft, null); const r = entered.rounds[0]; assert.equal(r.holes.reduce((a, e) => a + e.score, 0), all.reduce((a, b) => a + b, 0) + 18); assert.equal(r.holes[4].penalties, 1); assert.equal(r.holes[4].note, 'Plugged, "bad" lie');
});
test('round exports, deletes and restores without loss', async () => {
  await go('#/more'); const csv = readFileSync(await download('Export CSV', '.csv'), 'utf8'); assert.equal(csv.trim().split('\r\n').length, 19);
  backupFile = await download('Back up now', '.json'); const inFile = JSON.parse(readFileSync(backupFile, 'utf8')).data; assert.deepEqual(inFile.rounds, entered.rounds);
  await go('#/log'); await js(`document.querySelector('.list a').click()`); await wait(80); await shot('saved'); await click('Delete'); await click('Delete round', `document.querySelector('dialog')`); await until(`document.body.innerText.includes('No rounds saved yet')`); assert.equal((await stored()).rounds.length, 0);
  await go('#/more'); await upload('Import file', backupFile); await click('Restore', `document.querySelector('dialog')`); await until(`document.getElementById('toast').textContent === 'Import complete.'`); const back = await stored(); assert.deepEqual(back.rounds, entered.rounds); assert.deepEqual(back.holes, entered.holes); assert.deepEqual(back.clubs, entered.clubs);
});
test('a bad file changes nothing', async () => { const f = join(tmp, 'bad.json'), b = await stored(); writeFileSync(f, readFileSync(backupFile, 'utf8').slice(0, 900)); await go('#/more'); await upload('Import file', f); assert.match(await js(`document.querySelector('dialog').innerText`), /Nothing was imported/); await click('OK', `document.querySelector('dialog')`); assert.deepEqual(await stored(), b); });
test('sketch items can be added, dragged and undone', async () => {
  await go('#/sketch/hillside-1'); await click('Clear'); await click('Clear', `document.querySelector('dialog')`); await wait(300); await go('#/hole/hillside-1'); await go('#/sketch/hillside-1'); await click('Start sketch'); await click('Bunker'); await click('Water'); await wait(50);
  const box = await js(`(() => { const r = document.querySelector('.editor svg').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`), at = (x, y) => ({ x: box[0] + x / 100 * box[2], y: box[1] + y / 160 * box[3] });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...at(50, 80) }); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, ...at(30, 60) }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...at(30, 60) }); await wait(300);
  const items = (await stored()).holes[0].diagram; assert.equal(items.length, 5); assert.ok(items.some(i => Math.abs(i.x - 30) < 3 && Math.abs(i.y - 60) < 3), 'moved'); await shot('sketch'); await click('Undo'); await wait(300); assert.ok(!(await stored()).holes[0].diagram.some(i => Math.abs(i.x - 30) < 3 && Math.abs(i.y - 60) < 3)); await go('#/hole/hillside-1'); await shot('hole');
});
test('tournament mode locks the app to the saved plan', async () => {
  await go('#/start'); await shot('start'); assert.equal(await js(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Start tournament mode').disabled`), true); await js(`document.getElementById('policy').click()`); await click('Start tournament mode'); await until(`!!document.querySelector('.round')`); await shot('tournament');
  for (const p of ['#/review', '#/clubs', '#/edit/hillside-1', '#/play/0', '#/log', '#/entry/0', '#/more']) { await go(p); assert.equal(await js(`!!document.querySelector('.round') && !document.querySelector('.normal') && document.getElementById('tabs').hidden`), true, p); }
  assert.doesNotMatch(await text(), /Score|Past rounds|club distances/);
  const swipe = async (a, b) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: 400 }] }); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b, y: 405 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(80); };
  await swipe(320, 90); assert.match(await js(`document.querySelector('h1').textContent`), /Hole 2/); await swipe(90, 320); assert.match(await js(`document.querySelector('h1').textContent`), /Hole 1/); await click('Next'); await wait(100); await reload(); assert.match(await js(`document.querySelector('h1').textContent`), /Hole 2/, 'survives closing the app');
  await click('End round'); await click('End round', `document.querySelector('dialog')`); await until(`!document.querySelector('.round')`);
});
test('green notes can be left out of tournament mode', async () => { await go('#/start'); await js(`document.getElementById('policy').click(); document.getElementById('greens').click()`); await click('Start tournament mode'); await until(`!!document.querySelector('.round')`); assert.doesNotMatch(await text(), /Stay below the hole/); await click('End round'); await click('End round', `document.querySelector('dialog')`); await until(`!document.querySelector('.round')`); });
test('normal mode adds clubs, history and scoring', async () => { await go('#/start'); await click('Start normal mode'); await until(`!!document.querySelector('.normal')`); const t = await text(); assert.match(t, /Past rounds here: 1/); assert.match(t, /My club distances/); await shot('normal'); await click('Score this hole'); await until(`!!document.querySelector('.entry')`); await chip('Score', '4'); await click('Hole plan'); await until(`document.body.innerText.includes('Score: 4')`); await click('Leave round'); await go('#/log'); await click('Discard'); await click('Discard', `document.querySelector('dialog')`); });
test('pages fit the iPhone screen with large enough buttons', async () => {
  for (const p of ['#/', '#/hole/hillside-1', '#/edit/hillside-1', '#/sketch/hillside-1', '#/card', '#/clubs', '#/log', '#/new', '#/review', '#/more', '#/start']) {
    await go(p); const r = await js(`({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('main button, main .button, main select, main input:not([type=checkbox]), #tabs a')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).map(e => e.textContent || e.className), font: [...document.querySelectorAll('input, select, textarea')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length })`);
    assert.deepEqual(r, { over: 0, small: [], font: 0 }, p); await shot('page' + p.replace(/\W+/g, '-'));
  }
});
test('pocket version makes a five-page PDF, and long plans are never cut silently', async () => {
  await go('#/print'); const file = await download('Create PDF', '.pdf'), pdf = readFileSync(file).toString('latin1'); if (shots) writeFileSync(join(shots, 'pocket.pdf'), readFileSync(file));
  assert.equal((pdf.match(/\/Type \/Page /g) ?? []).length, 5); assert.match(pdf, /\(Left edge of the far bunker\)/); assert.doesNotMatch(pdf, /NaN|undefined|More in the app/);
  const long = await js(`Promise.all([import(document.querySelector('script').src.replace('app.js', 'pdf.js')), import(document.querySelector('script').src.replace('app.js', 'model.js'))]).then(([p, m]) => { const d = m.blankData(); for (const k of ['target', 'avoid', 'greenNotes']) d.holes[0].plan[k] = 'long words here '.repeat(125); return new TextDecoder('latin1').decode(p.pocketPdf(d)).includes('More in the app'); })`); assert.equal(long, true);
});
test('a new version installs itself, but waits while a hole is being edited', { skip: !!process.env.BASE_URL }, async () => {
  await go('#/'); await until(`!!navigator.serviceWorker.controller`); await go('#/edit/hillside-3'); await js(`window.oldPage = true`); swap = 'next-one';
  await js(`navigator.serviceWorker.getRegistration().then(r => r.update())`); await until(`caches.keys().then(k => k.length === 1 && k[0] === 'vhsb-next-one')`, 'new version active'); await wait(300); assert.equal(await js(`window.oldPage`), true, 'no reload while editing');
  await go('#/'); await until(`!window.oldPage && document.body?.dataset.ready === 'yes'`, 'reloaded into the new version'); assert.equal((await stored()).rounds.length, 1);
});
test('app opens and saves with no network', async () => {
  await go('#/'); await until(`navigator.serviceWorker.ready.then(r => !!r.active && !!navigator.serviceWorker.controller)`, 'offline copy ready');
  if (server) { server.closeAllConnections(); await new Promise(r => server.close(r)); server = null; } else await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await reload(); assert.equal(await js(`document.querySelectorAll('.holes li').length`), 27); await go('#/edit/hillside-2'); await js(`(() => { const t = document.querySelector('textarea'); t.value = 'Offline edit'; t.dispatchEvent(new Event('input')); })()`); await wait(400); await reload(); assert.equal((await stored()).holes[1].plan.target, 'Offline edit'); assert.equal((await stored()).rounds.length, 1);
});
test('no script or security errors', () => assert.deepEqual(errors.filter(e => !/ERR_(CONNECTION_REFUSED|INTERNET_DISCONNECTED)/.test(e)), []));

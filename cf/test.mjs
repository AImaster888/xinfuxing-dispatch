// 正式版測試（在本機模擬 D1、R2）：node cf/test.mjs [照片資料夾] [截圖資料夾]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module';
const [, , PH, OUT] = process.argv, ROOT = path.join(import.meta.dirname, '..'), w = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, bad = 0; const T = (n, c, x = '') => { c ? ok++ : bad++; console.log((c ? '通過 ' : '失敗 ') + n + (c ? '' : '  ' + x)) };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await w(150) } return false };
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' };
async function server(port, vars) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dispatch-cf-')), U = `http://127.0.0.1:${port}`; let p;
  const up = async () => { p = spawn(path.join(ROOT, 'node_modules/.bin/wrangler'), ['dev', '--ip', '127.0.0.1', '--port', port, '--inspector-port', port + 1000, '--persist-to', dir, ...vars.flatMap(v => ['--var', v])], { cwd: ROOT, env, detached: true }); let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); for (let i = 0; i < 150 && !/ERROR/.test(log); i++) { if (await fetch(U + '/robots.txt').then(r => r.ok, () => false)) return; await w(200) } process.kill(-p.pid, 'SIGTERM'); throw Error('server ' + log.slice(0, 2500)) };
  const down = () => new Promise(r => { p.on('exit', r); process.kill(-p.pid, 'SIGTERM'); setTimeout(r, 4000) });
  await up(); return { U, up, down, end: async () => { await down(); fs.rmSync(dir, { recursive: true, force: true }) } };
}
const JPG = n => new Uint8Array(n).fill(7).map((v, i) => [255, 216, 255][i] ?? v);
async function security() {
  const s = await server(8131, ['POLL:1', 'PHOTO_LIMIT:3000']), { U } = s;
  try {
    const call = async (k, p, b, raw) => { const r = await fetch(U + p, b === undefined ? { headers: { Authorization: 'Bearer ' + k } } : { method: 'POST', headers: { Authorization: 'Bearer ' + k }, body: raw ? b : JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => null) } };
    const doc = (k, op, path, data) => call(k, '/api/doc', { op, path, data });
    const both = await Promise.all([1, 2, 3, 4].map(() => fetch(U + '/api/setup', { method: 'POST' })));
    T('老闆連結只能建立一次', both.filter(r => r.ok).length === 1 && both.filter(r => r.status === 403).length === 3, both.map(r => r.status).join());
    let A = (await both.find(r => r.ok).json()).url.split('/')[2];
    T('建立後首頁不會再給連結', !(await (await fetch(U)).text()).includes('api/setup'));
    T('沒有連結什麼都拿不到', (await call('', '/api/all')).s === 401 && (await call('x'.repeat(24), '/api/all')).s === 401 && (await doc('', 'set', 'sites/a', {})).s === 401 && (await call('', '/_blob', JPG(50), true)).s === 401);
    for (const [i, n] of [['a', '甲工地'], ['b', '乙工地']]) await doc(A, 'set', 'sites/' + i, { name: n, addr: i, intro: '內部資料', off: false });
    for (const [i, n] of [['w1', '甲領班'], ['w2', '乙領班']]) await doc(A, 'set', 'workers/' + i, { name: n, trade: '水電', phone: '0900', lead: true, off: false });
    const today = new Date().toISOString().slice(0, 10), ord = (l, x = {}) => ({ date: today, time: '08:00', siteId: l === 'w1' ? 'a' : 'b', trade: '水電', need: 2, leadId: l, note: '', status: 'sent', items: { i1: { o: 0, area: '浴室', text: '配管', photo: '' } }, ...x });
    await Promise.all([doc(A, 'set', 'orders/o1', ord('w1')), doc(A, 'set', 'orders/o2', ord('w2')), doc(A, 'set', 'orders/o3', ord('w1', { status: 'draft' }))]);
    let d = (await call(A, '/api/all')).j; const L1 = d.links.w1, L2 = d.links.w2;
    T('新增領班就自動有專屬連結', L1?.length === 24 && L2?.length === 24 && L1 !== L2); T('同時新增 3 張單都有存到', ['o1', 'o2', 'o3'].every(i => d.docs['orders/' + i]));
    const v = (await call(L1, '/api/all')).j;
    T('領班只看得到自己的單和工地', JSON.stringify(Object.keys(v.docs).sort()) === JSON.stringify(['orders/o1', 'sites/a', 'workers/w1']) && !v.links && v.used === undefined, JSON.stringify(v));
    T('領班看不到工地內部資料', !JSON.stringify(v).includes('內部資料'));
    const F = [['update', 'orders/o2', { got: 1 }], ['update', 'orders/o3', { got: 1 }], ['set', 'orders/o1', ord('w1')], ['delete', 'orders/o1'], ['update', 'sites/a', { name: 'x' }], ['update', 'workers/w1', { name: 'x' }]];
    T('領班不能改別人的單、草稿、工地，也不能刪單', (await Promise.all(F.map(f => doc(L1, ...f)))).every(r => r.s === 403));
    const X = [{ need: 1 }, { leadId: 'w2' }, { status: 'draft' }, { got: -1 }, { got: '2' }, { items: { zz: { state: 'done' } } }, { items: { i1: { text: '改掉' } } }, { items: { i1: { ask: '假問題' } } }, { items: { i1: { before: 'a'.repeat(32) } } }, { items: { i1: { before: '"><img src=x>' } } }, { items: { constructor: { state: 'done' } } }];
    const xr = await Promise.all(X.map(x => doc(L1, 'update', 'orders/o1', x))); T('領班不能改派工內容或塞假資料', xr.every(r => r.s === 400), xr.map(r => r.s).join());
    T('領班不能換連結', (await call(L1, '/api/link', { who: 'admin' })).s === 403);
    const ph = await call(L1, '/_blob', JPG(1000), true); T('領班可以上傳照片', ph.s === 200);
    T('照片內容正確', (await (await fetch(U + '/_blob/' + ph.j.id)).arrayBuffer()).byteLength === 1000);
    T('不是照片會擋下', (await call(L1, '/_blob', '<script>', true)).s === 415);
    const before = Date.now(); await doc(L1, 'update', 'orders/o1', { got: 2, names: '工人', attAt: 1, items: { i1: { before: ph.j.id, beforeAt: 1 } } });
    await doc(A, 'set', 'orders/o1', ord('w1', { note: '新注意事項' })); // 老闆用舊畫面存檔
    d = (await call(A, '/api/all')).j; let o = d.docs['orders/o1'];
    T('老闆同時修改，不會蓋掉領班的回報', o.got === 2 && o.items.i1.before === ph.j.id && o.note === '新注意事項', JSON.stringify(o)); T('回報時間用伺服器時間', o.attAt >= before - 2000 && o.items.i1.beforeAt >= before - 2000);
    await Promise.all([doc(A, 'update', 'orders/o1', { items: { i1: { ask: '有問題' } } }), doc(L1, 'update', 'orders/o1', { items: { i1: { state: 'stuck', reason: '缺料' } } }), doc(L1, 'update', 'orders/o1', { status: 'ack' })]);
    o = (await call(A, '/api/all')).j.docs['orders/o1']; T('三個人同時寫同一張單都不會漏', o.items.i1.ask === '有問題' && o.items.i1.reason === '缺料' && o.status === 'ack', JSON.stringify(o));
    const r0 = (await call(A, '/api/all')).j.rev; T('沒有新資料就不重傳', !(await call(A, '/api/all?since=' + r0)).j.docs);
    await doc(A, 'delete', 'orders/o2'); const dl = (await call(A, '/api/all?since=' + r0)).j.docs; T('只傳有變動的，刪除也會同步', JSON.stringify(dl) === '{"orders/o2":null}', JSON.stringify(dl));
    T('刪掉的單不能再改', (await doc(L2, 'update', 'orders/o2', { got: 1 })).s === 403);
    await doc(A, 'update', 'orders/o1', { leadId: 'w2' }); T('改派後原領班就看不到', !(await call(L1, '/api/all')).j.docs['orders/o1'] && !!(await call(L2, '/api/all')).j.docs['orders/o1']);
    await call(L1, '/_blob', JPG(1900), true); T('照片超過上限會停止上傳，不會產生費用', (await call(L1, '/_blob', JPG(1000), true)).s === 507);
    const N1 = (await call(A, '/api/link', { who: 'w1' })).j.token; T('換新連結後舊的馬上失效', (await call(L1, '/api/all')).s === 401 && (await call(N1, '/api/all')).s === 200 && (await (await fetch(U + '/l/' + L1)).text()).includes('不能用了'));
    await doc(A, 'update', 'workers/w1', { off: true }); T('停用領班後連結失效', (await call(N1, '/api/all')).s === 401);
    T('領班的密碼不能開老闆頁', (await (await fetch(U + '/b/' + L2)).text()).includes('不能用了'));
    const A2 = (await call(A, '/api/link', { who: 'admin' })).j.token; T('老闆連結也能換新', (await call(A, '/api/all')).s === 401 && (await call(A2, '/api/all')).s === 200);
  } catch (e) { bad++; console.log('中斷（權限）', e.stack) } finally { await s.end() }
}
async function flow() {
  const { chromium } = createRequire(import.meta.url)('playwright'); const s = await server(8132, ['POLL:1']), { U } = s, b = await chromium.launch(), errs = [];
  try {
    const mk = async o => { const c = await b.newContext({ timezoneId: 'Asia/Taipei', ...o }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); await c.route(/googleapis|gstatic/, r => r.abort()); return p };
    const txt = p => p.innerText('#v'), has = (p, t) => until(async () => (await txt(p)).includes(t));
    const boss = await mk({ viewport: { width: 1100, height: 900 } }); await boss.goto(U); await boss.click('#b'); await boss.waitForSelector('#nav a'); T('按一下就建立老闆連結', /\/b\/[\w-]{24}/.test(boss.url()) && await has(boss, '還沒有派工'));
    await boss.click('nav a[href="#setup"]'); await boss.fill('#s-name', 'A 工地'); await boss.fill('#s-addr', '測試路 1 號'); await boss.click('[data-a=saves]'); await has(boss, '測試路 1 號');
    await boss.fill('#w-name', '測試領班'); await boss.selectOption('#w-trade', '水電'); await boss.click('[data-a=savew]'); T('領班旁邊有專屬連結按鈕', await until(async () => await boss.locator('[data-a=cplink]').count() === 2)); T('看得到照片用量', (await txt(boss)).includes('照片已用 0.00 GB，上限 0.9 GB'));
    if (OUT) await boss.screenshot({ path: OUT + '/c1.png', fullPage: true });
    await boss.click('nav a[href="#new"]'); await boss.fill('#said', 'A 工地，派給測試領班，水電要兩個工人，浴室做給排水配管'); await boss.click('[data-a=ai]'); await until(async () => await boss.inputValue('#f-need') === '2');
    T('口述可整理成表單', await boss.locator('[data-k=area]').first().inputValue() === '浴室'); await boss.fill('#f-time', '00:00');
    await boss.setInputFiles('[data-photo="0"]', PH + '/mark.jpg'); await boss.waitForSelector('#dlg[open]'); await boss.click('#phOk'); await boss.waitForSelector('.ph img'); await boss.click('[data-a=post]'); await boss.waitForSelector('pre');
    const msg = await boss.innerText('pre'), link = msg.match(/http\S+\/l\/[\w-]{24}/)?.[0]; T('LINE 訊息帶有領班專屬連結', !!link, msg); const share = await boss.getAttribute('a[href^="https://line.me/R/share"]', 'href'); T('LINE 傳送按鈕內容正確', decodeURIComponent(share.split('text=')[1]).replace(/\s+/g, '') === msg.replace(/\s+/g, ''));
    const lead = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await lead.goto(link); T('領班點連結就看到自己的派工', await has(lead, '這個工作可以嗎') && await lead.locator('nav').isHidden()); T('領班看得到標註照片', await until(() => lead.locator('.wz .ph img').first().evaluate(i => i.naturalWidth > 0)));
    T('領班手機沒有左右超出', await lead.evaluate(() => document.documentElement.scrollWidth) === 390);
    await lead.click('[data-a=ack]'); T('老闆電腦自動看到已收到', await has(boss, '領班沒回報人數') || await has(boss, '領班已收到')); await lead.click('[data-a=num][data-n="2"]'); await lead.waitForSelector('[data-shot=before]', { state: 'attached' }); await lead.locator('[id^=big-before]').setInputFiles(PH + '/before.jpg');
    T('老闆電腦自動看到施工前照片', await until(() => boss.locator('.ph img').evaluateAll(a => a.filter(i => i.naturalWidth > 0).length === 2))); await lead.waitForSelector('[id^=big-after]', { state: 'attached' }); if (OUT) await lead.screenshot({ path: OUT + '/c2.png' }); await lead.locator('[id^=big-after]').setInputFiles(PH + '/after.jpg'); T('完工後照片回傳，老闆看到全部完成', await has(boss, '全部回報完成') && await has(lead, '今天都回報完了'));
    if (OUT) await boss.screenshot({ path: OUT + '/c3.png', fullPage: true });
    await boss.click('nav a[href="#lead"]'); await boss.click('nav a[href="#map"]'); T('儀表板變綠燈', await until(async () => await boss.locator('.card .lamp.g').count() === 1));
    await s.down(); await w(300); T('斷線時會提醒畫面不是最新', await until(async () => await boss.locator('#offbar').count() === 1)); await s.up(); T('恢復後提醒消失，資料都還在', await until(async () => await boss.locator('#offbar').count() === 0, 15000) && (await txt(boss)).includes('A 工地'));
    await lead.reload(); T('領班重新打開照片還在', await has(lead, '今天都回報完了'));
    await boss.click('nav a[href="#setup"]'); await boss.click('[data-a=renew]:not([data-id=admin])'); await boss.click('[data-a=renew]:not([data-id=admin])'); T('換新連結後，領班舊畫面會說明', await until(async () => (await lead.innerText('body')).includes('連結不能用了')));
    T('過程沒有程式錯誤', !errs.length, errs.join('|'));
  } catch (e) { bad++; console.log('中斷（流程）', e.message.slice(0, 600)) } finally { await b.close(); await s.end() }
}
for (const r of await Promise.allSettled([security(), ...(PH ? [flow()] : [])])) if (r.reason) { bad++; console.log('中斷', r.reason.message) }
console.log(`通過 ${ok}，失敗 ${bad}`); process.exit(bad ? 1 : 0);

// 工地派工系統伺服器。權限靠專屬連結：老闆 /b/<密碼>、領班 /l/<密碼>。
import APP from '../app/index.html';
import EXTRA from '../app/extra.js.txt';
import CLIENT from './client.js.txt';

const PATH = /^(sites|workers|orders)\/[\w-]{1,80}$/, PHOTO = /^[0-9a-f]{32}$/, TOKEN = /^[\w-]{24}$/;
const SCHEMA = [
  `create table if not exists docs(path text primary key, data text not null, rev integer not null, gone integer not null default 0,
    lead text generated always as (json_extract(data,'$.leadId')) virtual, day text generated always as (json_extract(data,'$.date')) virtual)`,
  'create index if not exists docs_rev on docs(rev)',
  'create index if not exists docs_lead on docs(lead, day)',
  'create table if not exists meta(k text primary key, n integer not null)',
  "insert or ignore into meta values('rev',1),('bytes',0)",
  'create table if not exists links(token text primary key, who text not null unique, at integer not null)', // who：'admin' 或領班編號
  'create table if not exists photos(id text primary key, bytes integer not null, who text not null, at integer not null)',
];
// 照片空間：有接 R2 就用 R2，沒有就用 KV；換成 R2 後，KV 裡的舊照片仍然讀得到
const photoPut = (env, id, b) => env.PHOTOS ? env.PHOTOS.put(id, b, { httpMetadata: { contentType: 'image/jpeg' } }) : env.PHOTOS_KV.put(id, b.buffer);
const photoGet = async (env, id) => (await env.PHOTOS?.get(id))?.body ?? await env.PHOTOS_KV?.get(id, 'stream');
let ready;
const init = db => ready ??= db.batch(SCHEMA.map(s => db.prepare(s))).catch(e => { ready = null; throw e });

class Bad extends Error { constructor(status, code) { super(code); this.status = status; this.code = code } }
const need = (ok, status = 400, code = 'invalid_argument') => { if (!ok) throw new Bad(status, code) };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' };
const json = (x, status = 200) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { status, headers: { ...SAFE, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const html = (x, status = 200) => new Response(x, { status, headers: { ...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replaceAll('+', '-').replaceAll('/', '_');
const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o };

const page = (title, body) => html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工地派工系統</title>
<style>:root{color-scheme:light dark}body{margin:0;background:light-dark(#e6e5df,#191b1a);color:light-dark(#1b2422,#eeeee8);font:18px/1.6 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}header{background:#0d5752;color:#fff;padding:18px 16px;font-size:26px;font-weight:900}main{max-width:560px;margin:auto;padding:22px 16px}h1{font-size:28px;line-height:1.3}button{font:inherit;font-weight:700;font-size:22px;width:100%;min-height:72px;border:0;border-radius:10px;background:light-dark(#0d5752,#8fd0c6);color:light-dark(#fff,#0b2a27)}</style></head>
<body><header>工地派工系統</header><main><h1>${title}</h1>${body}</main></body></html>`);

// 用專屬連結認人；停用的領班立刻失效
async function whoIs(db, token) {
  if (!TOKEN.test(token || '')) return null;
  const r = await db.prepare(`select l.who, d.data, d.gone from links l left join docs d on d.path='workers/'||l.who where l.token=?`).bind(token).first();
  if (!r) return null;
  if (r.who === 'admin') return { admin: true, who: 'admin' };
  return !r.data || r.gone || JSON.parse(r.data).off ? null : { admin: false, who: r.who };
}

// 寫入：讀出現況、算出新內容，只有期間沒人改過才存，否則重來
async function change(db, path, fn) {
  for (let i = 0; i < 6; i++) {
    const cur = await db.prepare('select data,rev,gone from docs where path=?').bind(path).first();
    const next = await fn(cur && !cur.gone ? JSON.parse(cur.data) : null);
    const data = JSON.stringify(next ?? {}), gone = next ? 0 : 1;
    need(data.length < 200000, 413);
    const bump = db.prepare("update meta set n=n+1 where k='rev'"), rev = "(select n from meta where k='rev')";
    const w = cur ? db.prepare(`update docs set data=?,gone=?,rev=${rev} where path=? and rev=?`).bind(data, gone, path, cur.rev)
      : db.prepare(`insert or ignore into docs(path,data,gone,rev) values(?,?,?,${rev})`).bind(path, data, gone);
    if ((await db.batch([bump, w]))[1].meta.changes) return;
  }
  throw new Bad(409, 'busy');
}

const REPORT = ['before', 'beforeAt', 'after', 'afterAt', 'state', 'reason', 'ask', 'reply'];
// 老闆修改派工單時，以資料庫裡領班最新的回報為準，不會被舊畫面蓋掉
const keepReport = (cur, d) => {
  if (!cur) return d;
  for (const [id, x] of Object.entries(d.items || {})) for (const k of REPORT) { const v = cur.items?.[id]?.[k]; if (v === undefined) delete x[k]; else x[k] = v }
  if (cur.date === d.date && cur.leadId === d.leadId && cur.got != null) for (const k of ['got', 'names', 'attAt']) d[k] = cur[k];
  return d;
};

// 領班只能回報自己的單，而且只能改這些欄位
async function leadPatch(db, cur, d, who) {
  need(cur && cur.leadId === who && cur.status !== 'draft', 403, 'forbidden');
  const count = x => Number.isInteger(x) && x >= 0 && x <= 999, text = (x, n) => typeof x === 'string' && x.length <= n, now = Date.now(), o = {};
  for (const [k, x] of Object.entries(d)) {
    if (k === 'status') { need(x === 'ack' || x === 'short'); o.status = x }
    else if (k === 'can') { need(x === null || count(x)); o.can = x }
    else if (k === 'got') { need(count(x)); o.got = x; o.attAt = now }
    else if (k === 'names') { need(text(x, 500)); o.names = x }
    else if (k === 'att' || k === 'attAt') continue; // 時間一律用伺服器的
    else if (k === 'items') {
      need(isObj(x)); o.items = {};
      for (const [id, it] of Object.entries(x)) {
        need(isObj(it) && Object.hasOwn(cur.items || {}, id)); const p = o.items[id] = {};
        for (const [f, y] of Object.entries(it)) {
          if (f === 'before' || f === 'after') { need(PHOTO.test(y) && await db.prepare('select 1 from photos where id=?').bind(y).first()); p[f] = y; p[f + 'At'] = now }
          else if (f === 'state') { need(y === 'done' || y === 'stuck'); p.state = y }
          else if (f === 'reason' || f === 'reply') { need(text(y, 500)); p[f] = y }
          else if (f === 'ask') { need(y === ''); p.ask = '' }
          else need(f === 'beforeAt' || f === 'afterAt');
        }
      }
    } else need(false);
  }
  return merge(cur, o);
}

const newLink = (db, who) => { const t = newToken(); return db.prepare('insert into links(token,who,at) values(?,?,?) on conflict(who) do update set token=excluded.token, at=excluded.at').bind(t, who, Date.now()).run().then(() => t) };

async function readAll(db, me, since) {
  const { n: rev } = await db.prepare("select n from meta where k='rev'").first();
  if (rev === since) return { rev };
  if (me.admin) {
    // 資料庫裡已經是 JSON 文字，直接接起來，不用拆開再組，單多時才不會超過免費版的運算時間
    const rows = (await db.prepare('select path,data,gone from docs where rev>?').bind(since).all()).results.filter(r => since || !r.gone);
    const links = Object.fromEntries((await db.prepare("select who,token from links where who<>'admin'").all()).results.map(r => [r.who, r.token]));
    const rest = JSON.stringify({ rev, links, used: (await db.prepare("select n from meta where k='bytes'").first()).n });
    return rest.slice(0, -1) + ',"docs":{' + rows.map(r => `"${r.path}":${r.gone ? 'null' : r.data}`).join() + '}}';
  }
  const docs = {}, put = r => docs[r.path] = JSON.parse(r.data);
  // 領班：每次給完整的一小份，只有自己、自己的單、這些單的工地名稱和地址
  const from = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  const mine = (await db.prepare('select path,data,gone from docs where lead=? and day>=? and gone=0').bind(me.who, from).all()).results.filter(r => JSON.parse(r.data).status !== 'draft');
  mine.forEach(put);
  const ids = [...new Set(mine.map(r => 'sites/' + JSON.parse(r.data).siteId))];
  for (let i = 0; i < ids.length; i += 50) { const part = ids.slice(i, i + 50);
    for (const r of (await db.prepare(`select path,data from docs where gone=0 and path in (${part.map(() => '?')})`).bind(...part).all()).results) { const { name, addr } = JSON.parse(r.data); docs[r.path] = { name, addr } } }
  const w = JSON.parse((await db.prepare('select data from docs where path=?').bind('workers/' + me.who).first()).data);
  docs['workers/' + me.who] = { name: w.name, trade: w.trade, lead: true };
  return { rev, docs, full: true };
}

async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, db = env.DB, get = req.method === 'GET', post = req.method === 'POST';
  if (p === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n');
  if (p === '/favicon.ico') return new Response(null, { status: 204 });
  await init(db);

  let m = p.match(/^\/_blob\/([0-9a-f]{32})$/);
  if (m && get) { // 照片網址是 128 位元亂數，猜不到；拿到網址的人才看得到
    const o = await photoGet(env, m[1]); need(o, 404, 'not_found');
    return new Response(o, { headers: { ...SAFE, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' } });
  }
  if (p === '/' && get) {
    if (await db.prepare("select 1 from links where who='admin'").first()) return page('請用你的專屬連結開啟', '<p>老闆請開自己存的連結。領班請點 LINE 裡收到的連結，找不到就請老闆再傳一次。</p>');
    return page('第一次使用', `<p>按下面按鈕，建立老闆的專屬連結。這個按鈕<b>只能用一次</b>，建立後請把連結存到主畫面或書籤。</p><button id="b">建立老闆連結</button><p id="m" role="status"></p>
<script>b.onclick=async()=>{b.disabled=true;const r=await fetch('/api/setup',{method:'POST'});if(r.ok)location.replace((await r.json()).url);else{m.textContent=r.status===403?'已經建立過了，請用原本的連結。':'沒有成功，請再按一次。';b.disabled=false}}</script>`);
  }
  if (p === '/api/setup' && post) {
    const t = newToken(), r = await db.prepare("insert or ignore into links(token,who,at) values(?,'admin',?)").bind(t, Date.now()).run();
    need(r.meta.changes, 403, 'forbidden'); return json({ url: '/b/' + t });
  }
  m = p.match(/^\/([bl])\/([\w-]{24})$/);
  if (m && get) {
    const me = await whoIs(db, m[2]);
    if (!me || me.admin !== (m[1] === 'b')) return page('這個連結不能用了', '<p>可能已經換成新的連結，請跟老闆要新的。</p>');
    const boot = { lead: me.admin ? '' : me.who, poll: Math.max(1, +env.POLL || 15), limit: +env.PHOTO_LIMIT };
    const js = `<script>window.BOOT=${JSON.stringify(boot).replaceAll('<', '\\u003c')}</script><script>${EXTRA}</script><script>${CLIENT}</script>`;
    return html(APP.replace('</head>', () => js + '</head>'));
  }

  const me = await whoIs(db, (req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
  need(p.startsWith('/api/') || p === '/_blob', 404, 'not_found'); need(me, 401, 'unauthorized');
  if (p === '/api/all' && get) return json(await readAll(db, me, Math.max(0, parseInt(url.searchParams.get('since')) || 0)));
  if (p === '/_blob' && post) {
    const size = +req.headers.get('Content-Length'); need(size > 0 && size <= 6e6, 413, 'too_large');
    const b = new Uint8Array(await req.arrayBuffer()); need(b.length <= 6e6, 413, 'too_large'); need(b[0] === 255 && b[1] === 216 && b[2] === 255, 415, 'not_photo');
    const r = await db.prepare("update meta set n=n+?1 where k='bytes' and n+?1<=?2").bind(b.length, +env.PHOTO_LIMIT).run(); need(r.meta.changes, 507, 'quota_exceeded');
    const id = crypto.randomUUID().replaceAll('-', '');
    try { await photoPut(env, id, b) } catch (e) { await db.prepare("update meta set n=n-? where k='bytes'").bind(b.length).run(); throw e }
    await db.prepare('insert into photos values(?,?,?,?)').bind(id, b.length, me.who, Date.now()).run();
    return json({ id });
  }
  need(post, 405);
  const q = await req.json().catch(() => null); need(isObj(q));
  if (p === '/api/doc') {
    const { op, path, data } = q; need(PATH.test(path) && ['set', 'update', 'delete'].includes(op) && (op === 'delete' || isObj(data)));
    const [kind, id] = path.split('/');
    if (!me.admin) { need(kind === 'orders' && op === 'update', 403, 'forbidden'); await change(db, path, cur => leadPatch(db, cur, data, me.who)); return json({}) }
    need(path !== 'workers/admin');
    await change(db, path, cur => op === 'delete' ? null : op === 'update' ? (need(cur, 404, 'not_found'), merge(cur, data)) : kind === 'orders' ? keepReport(cur, structuredClone(data)) : data);
    if (kind === 'workers' && op === 'set' && !await db.prepare('select 1 from links where who=?').bind(id).first()) { await newLink(db, id); await db.prepare("update meta set n=n+1 where k='rev'").run() }
    return json({});
  }
  if (p === '/api/link') { // 重發連結，舊的馬上失效
    need(me.admin, 403, 'forbidden'); need(typeof q.who === 'string');
    if (q.who !== 'admin') need(await db.prepare('select 1 from docs where path=? and gone=0').bind('workers/' + q.who).first(), 404, 'not_found');
    const t = await newLink(db, q.who); await db.prepare("update meta set n=n+1 where k='rev'").run(); return json({ token: t });
  }
  throw new Bad(404, 'not_found');
}

export default {
  async fetch(req, env) {
    try { return await route(req, env) } catch (e) {
      if (e instanceof Bad) return json({ code: e.code }, e.status);
      console.error(e?.message); return json({ code: 'internal' }, 500);
    }
  },
};

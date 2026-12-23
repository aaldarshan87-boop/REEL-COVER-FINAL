'use strict';
// Reel Covers: log in through Instagram, see your posted reels, and pick a cover frame for each one.
// It only reads from Instagram. Needs Node 20+ and no npm packages.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises'), { Readable } = require('node:stream');

try { process.loadEnvFile?.(path.join(__dirname, '.env')); } catch {}
const E = process.env;
const PORT = +E.PORT || 3000, DATA = path.resolve(E.DATA_DIR || path.join(__dirname, 'data'));
const CONF = path.join(DATA, 'settings.json');
const GRAPH = E.IG_GRAPH || 'https://graph.instagram.com', VER = E.IG_VERSION || 'v26.0';
const OAUTH = E.IG_OAUTH || 'https://api.instagram.com/oauth/access_token', AUTHORIZE = E.IG_AUTHORIZE || 'https://www.instagram.com/oauth/authorize';
const DAY = 864e5, CDN = E.IG_CDN_TEST; // CDN is only for local tests

fs.mkdirSync(DATA, { recursive: true });

/* ---------- storage: one JSON file, tokens encrypted ---------- */
const FILE = path.join(DATA, 'db.json');
let db = { accounts: {}, covers: {} };
if (fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8')); // a damaged file must stop the start, not be overwritten
db.covers ||= {};
const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db), { mode: 0o600 }); fs.renameSync(FILE + '.tmp', FILE); };
// Encryption key: from SECRET_KEY if given, otherwise made once and kept beside the data
const KEYF = path.join(DATA, 'secret.key');
if (!E.SECRET_KEY && !fs.existsSync(KEYF)) fs.writeFileSync(KEYF, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const MASTER = E.SECRET_KEY || fs.readFileSync(KEYF, 'utf8').trim();
if (MASTER.length < 32) { console.error('SECRET_KEY must be at least 32 characters.'); process.exit(1); }
const key = n => crypto.scryptSync(MASTER, 'reel-covers-' + n, 32), KENC = key('token'), KSIG = key('session');
const seal = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KENC, iv), b = Buffer.concat([c.update(t, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64'); };
const open = s => { const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', KENC, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return d.update(b.subarray(28), undefined, 'utf8') + d.final('utf8'); };

/* ---------- settings from the Setup page; anything set in the environment wins ---------- */
let conf = fs.existsSync(CONF) ? JSON.parse(fs.readFileSync(CONF, 'utf8')) : {};
const saveConf = () => { fs.writeFileSync(CONF + '.tmp', JSON.stringify(conf), { mode: 0o600 }); fs.renameSync(CONF + '.tmp', CONF); };
const LOCK = { publicUrl: 'PUBLIC_URL', appId: 'IG_APP_ID', appSecret: 'IG_APP_SECRET', password: 'SITE_PASSWORD' };
const cfg = {
  get url() { return (E.PUBLIC_URL || conf.publicUrl || '').replace(/\/+$/, ''); }, get redirect() { return this.url + '/callback'; },
  get id() { return E.IG_APP_ID || conf.appId || ''; }, get secret() { return E.IG_APP_SECRET || (conf.appSecret ? open(conf.appSecret) : ''); },
  get ready() { return !!(this.url && this.id && this.secret); }, get hasPass() { return !!(E.SITE_PASSWORD || conf.pass); },
  get user() { return E.SITE_USERNAME || conf.user || 'admin'; }
};
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
const passOk = p => { p = String(p || '').slice(0, 500); return E.SITE_PASSWORD ? same(p, E.SITE_PASSWORD) : !!conf.pass && same(hash(p, conf.pass.split(':')[0]), conf.pass); };
const userOk = u => same(String(u || '').trim().toLowerCase(), cfg.user.trim().toLowerCase()); // capitals do not matter
const newUser = u => { u = String(u || '').trim(); if (u.length < 3 || u.length > 40) throw bad('Use a username of 3 to 40 characters.'); return u; };
// Until a password exists, only someone who can read this server's log can claim the site.
const CODE = crypto.randomBytes(5).toString('hex').toUpperCase();
if (E.SITE_PASSWORD && E.SITE_PASSWORD.length < 10) { console.error('SITE_PASSWORD must be at least 10 characters.'); process.exit(1); }

/* ---------- Instagram API ---------- */
class IgError extends Error { constructor(m, code, net) { super(m); this.code = code; this.net = net; } }
async function ig(url, opt = {}) {
  let r, t;
  try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(60000) }); t = await r.text(); } catch { throw new IgError('Could not reach Instagram. Check the connection and retry.', 0, true); }
  let j; try { j = JSON.parse(t.replace(/([:[,]\s*)(\d{16,})(?=\s*[,}\]])/g, '$1"$2"')); } catch { throw new IgError(`Instagram sent an unreadable answer (${r.status}).`, 0, true); }
  if (!r.ok || j.error || j.error_type) { const e = j.error || {}; throw new IgError(e.error_user_msg || e.message || j.error_message || `Instagram error ${r.status}`, e.code, r.status >= 500); }
  return j;
}
const get = (p, tok) => ig(`${GRAPH}/${VER}/${p}`, { headers: { authorization: 'Bearer ' + tok } });

async function connect(code) {
  const s = await ig(OAUTH, { method: 'POST', body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.secret, grant_type: 'authorization_code', redirect_uri: cfg.redirect, code }) });
  const short = (s.data?.[0] || s).access_token;
  const l = await ig(`${GRAPH}/access_token?` + new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: cfg.secret, access_token: short }));
  const raw = await get('me?fields=user_id,username', l.access_token), me = raw.data?.[0] || raw, id = String(me.user_id);
  if (!/^\d+$/.test(id)) throw new IgError('Instagram did not return an account ID.');
  db.accounts[id] = { id, username: String(me.username), token: seal(l.access_token), got: Date.now(), expires: Date.now() + l.expires_in * 1000, bad: false };
  save(); return me.username;
}
async function refreshTokens() {
  for (const a of Object.values(db.accounts)) if (a.expires - Date.now() < 30 * DAY && a.expires > Date.now() && Date.now() - a.got > DAY) try {
    const l = await ig(`${GRAPH}/refresh_access_token?` + new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: open(a.token) }));
    Object.assign(a, { token: seal(l.access_token), got: Date.now(), expires: Date.now() + l.expires_in * 1000 }); save();
  } catch (e) { console.error('Token refresh failed for @' + a.username + ': ' + e.message); }
}

/* ---------- posted reels ---------- */
const urls = new Map(); // media id -> { video, thumb, at }
const FULL = 'id,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,caption', LEAN = 'id,media_type,permalink,thumbnail_url,media_url,timestamp';
const remember = m => { if (urls.size > 5000) urls.clear(); urls.set(String(m.id), { video: m.media_url || '', thumb: m.thumbnail_url || '', at: Date.now() }); };
async function asAccount(a, fn) {
  try { return await fn(open(a.token)); }
  catch (e) { if (e.code === 190) { a.bad = true; save(); throw bad('Instagram logged this account out. Add it again to continue.', 409); } if (e instanceof IgError) throw bad(e.message, 502); throw e; }
}
async function reels(a, after) {
  return asAccount(a, async tok => {
    const ask = f => get(`${a.id}/media?` + new URLSearchParams({ fields: f, limit: '30', ...(after ? { after } : {}) }), tok);
    const j = await ask(FULL).catch(e => { if (e.code === 100) return ask(LEAN); throw e; });
    const list = (j.data || []).filter(m => m.media_type === 'VIDEO' && (!m.media_product_type || m.media_product_type === 'REELS'));
    list.forEach(remember);
    return { next: j.paging?.next ? j.paging.cursors?.after || '' : '', reels: list.map(m => ({ id: String(m.id), link: m.permalink || '', caption: String(m.caption || '').slice(0, 140), date: m.timestamp || '', video: !!m.media_url, ...(db.covers[m.id] ? { t: db.covers[m.id].t, done: db.covers[m.id].done } : {}) })) };
  });
}
const allowed = u => { try { const x = new URL(u); return (x.protocol === 'https:' && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(x.hostname)) || (!!CDN && x.origin === CDN); } catch { return false; } };
// Streams a reel or its picture through this site, so the browser may copy frames from it.
async function proxy(q, r, a, id, kind) {
  let u = urls.get(id);
  if (!u || Date.now() - u.at > 30 * 60000) { remember(await asAccount(a, tok => get(`${id}?fields=id,media_url,thumbnail_url`, tok))); u = urls.get(id); }
  if (!allowed(u[kind])) throw bad('Instagram does not share this file.', 404);
  const stop = new AbortController(); r.on('close', () => stop.abort());
  let f; try { f = await fetch(u[kind], { headers: q.headers.range ? { range: q.headers.range } : {}, redirect: 'error', signal: stop.signal }); } catch { if (stop.signal.aborted) return; throw bad('Instagram did not send the file. Try again.', 502); }
  if (!f.ok) { urls.delete(id); f.body?.cancel(); throw bad('Instagram did not send the file. Try again.', 502); }
  const type = f.headers.get('content-type') || ''; if (!/^(video|image)\//.test(type)) { f.body?.cancel(); throw bad('Unexpected file from Instagram.', 502); }
  const h = { 'content-type': type, 'cache-control': 'private, max-age=1500', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' };
  for (const k of ['content-length', 'content-range']) if (f.headers.get(k)) h[k] = f.headers.get(k);
  r.writeHead(f.status, h); await pipeline(Readable.fromWeb(f.body), r).catch(() => {});
}

/* ---------- web server ---------- */
const mac = s => crypto.createHmac('sha256', KSIG).update(s + '|' + cfg.user + '|' + (E.SITE_PASSWORD || conf.pass || '')).digest('base64url');
const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const cookies = q => Object.fromEntries((q.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const authed = q => { const [t, s] = (cookies(q).rp || '').split('.'); return !!s && same(s, mac('s' + t)) && +t > Date.now(); };
const cookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${cfg.url.startsWith('https') ? '; Secure' : ''}`;
const json = (r, code, o, h = {}) => { r.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...h }); r.end(JSON.stringify(o)); };
const go = (r, to, h = {}) => { r.writeHead(302, { location: to, ...h }); r.end(); };
async function body(q) { let n = 0; const b = []; for await (const c of q) { if ((n += c.length) > 1e6) throw Object.assign(Error('Too large'), { http: 413 }); b.push(c); } try { return JSON.parse(Buffer.concat(b) || '{}'); } catch { throw Object.assign(Error('Bad request'), { http: 400 }); } }
const bad = (m, c = 400) => Object.assign(Error(m), { http: c });
const session = () => { const t = Date.now() + 30 * DAY; return { 'set-cookie': cookie('rp', t + '.' + mac('s' + t), 2592000) }; };
const newPass = p => { p = String(p || ''); if (p.length < 10 || p.length > 200) throw bad('Use a site password of at least 10 characters.'); return p; };
let fails = []; // wrong passwords in the last 15 minutes

async function route(q, r) {
  const u = new URL(q.url, 'http://x'), p = u.pathname, M = q.method; let m;
  if (p === '/health') return json(r, 200, { ok: true });
  if (M === 'GET' && p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" }); return fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(r); }
  if (M === 'GET' && (p === '/app.js' || p === '/snow.js')) { r.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }); return fs.createReadStream(path.join(__dirname, 'public', p.slice(1))).pipe(r); }
  if (M !== 'GET' && q.headers['x-app'] !== '1') throw bad('Blocked', 403); // other sites cannot send this header
  if (M === 'POST' && p === '/api/login') {
    fails = fails.filter(t => Date.now() - t < 9e5); if (fails.length >= 10) throw bad('Too many wrong tries. Wait 15 minutes.', 429);
    const b = await body(q); const nameOk = userOk(b.username), pwOk = passOk(b.password);
    if (!nameOk || !pwOk) { fails.push(Date.now()); throw bad('Wrong username or password.', 401); }
    return json(r, 200, { ok: true }, session());
  }
  if (M === 'GET' && p === '/api/first') return json(r, 200, { first: !cfg.hasPass });
  if (M === 'POST' && p === '/api/first') {
    if (cfg.hasPass) throw bad('This site already has a password.', 409);
    fails = fails.filter(t => Date.now() - t < 9e5); if (fails.length >= 10) throw bad('Too many wrong tries. Wait 15 minutes.', 429);
    const b = await body(q); if (!same(String(b.code || '').trim().toUpperCase(), CODE)) { fails.push(Date.now()); throw bad('Wrong setup code. Look for it in the server log.', 401); }
    if (cfg.hasPass) throw bad('This site already has a password.', 409);
    const name = newUser(b.username); conf.pass = hash(newPass(b.password)); conf.user = name; saveConf(); return json(r, 200, {}, session());
  }
  if (!authed(q)) { if (p === '/connect' || p === '/callback') return go(r, '/'); throw bad('Please log in.', 401); }
  if (M === 'POST' && p === '/api/logout') return json(r, 200, {}, { 'set-cookie': cookie('rp', '', 0) });
  if (M === 'GET' && p === '/api/state') return json(r, 200, { ready: cfg.ready,
    accounts: Object.values(db.accounts).map(a => ({ id: a.id, username: a.username, login: a.bad || a.expires < Date.now() })) });
  const own = id => { if (!Object.hasOwn(db.accounts, id)) throw bad('Account not found.', 404); return db.accounts[id]; };
  if (M === 'GET' && (m = /^\/api\/reels\/(\d+)$/.exec(p))) return json(r, 200, await reels(own(m[1]), (u.searchParams.get('after') || '').slice(0, 1000)));
  if (M === 'GET' && (m = /^\/api\/(video|thumb)\/(\d+)\/(\d+)$/.exec(p))) return proxy(q, r, own(m[2]), m[3], m[1]);
  if (M === 'POST' && p === '/api/cover') {
    const b = await body(q), id = String(b.media); own(String(b.account)); if (!/^\d{5,30}$/.test(id)) throw bad('Bad request');
    const c = db.covers[id] || { account: String(b.account), t: null, done: false };
    if (Number.isFinite(b.t) && b.t >= 0 && b.t < 36000) c.t = b.t; if (typeof b.done === 'boolean') c.done = b.done;
    db.covers[id] = c; save(); return json(r, 200, {});
  }
  if (M === 'GET' && p === '/api/settings') return json(r, 200, { publicUrl: cfg.url, appId: cfg.id, hasSecret: !!cfg.secret, ready: cfg.ready, locked: Object.keys(LOCK).filter(k => E[LOCK[k]]) });
  if (M === 'POST' && p === '/api/settings') {
    const b = await body(q), n = { ...conf };
    if (!E.PUBLIC_URL && b.publicUrl != null) {
      let w; try { w = new URL(String(b.publicUrl).trim()); } catch { throw bad('Enter the full site address, starting with https://'); }
      if (w.protocol !== 'https:' && !(w.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(w.hostname))) throw bad('The site address must start with https://. Instagram does not accept http.');
      n.publicUrl = w.origin;
    }
    if (!E.IG_APP_ID && b.appId != null) { n.appId = String(b.appId).trim(); if (!/^\d{5,25}$/.test(n.appId)) throw bad('The Instagram App ID is numbers only.'); }
    if (!E.IG_APP_SECRET && b.appSecret) { const v = String(b.appSecret).trim(); if (!/^[A-Za-z0-9]{20,100}$/.test(v)) throw bad('That App Secret does not look right. Press Show in Meta, then copy it again.'); n.appSecret = seal(v); }
    if (!E.SITE_PASSWORD && b.newPassword) { if (!passOk(b.password)) throw bad('The current site password is wrong.'); n.pass = hash(newPass(b.newPassword)); }
    conf = n; saveConf(); return json(r, 200, { ready: cfg.ready }, session());
  }
  if (M === 'GET' && p === '/connect') {
    if (!cfg.ready) return go(r, '/?msg=' + encodeURIComponent('Fill in Setup first.'));
    const st = crypto.randomBytes(20).toString('hex');
    return go(r, AUTHORIZE + '?' + new URLSearchParams({ client_id: cfg.id, redirect_uri: cfg.redirect, response_type: 'code', scope: 'instagram_business_basic', force_reauth: 'true', state: st }), { 'set-cookie': cookie('rps', st, 900) });
  }
  if (M === 'GET' && p === '/callback') {
    const clear = { 'set-cookie': cookie('rps', '', 0) }, st = cookies(q).rps;
    if (u.searchParams.get('error')) return go(r, '/?msg=' + encodeURIComponent('Instagram login was cancelled.'), clear);
    if (!st || !same(st, u.searchParams.get('state') || '')) return go(r, '/?msg=' + encodeURIComponent('That login expired. Please try again.'), clear);
    try { const n = await connect(u.searchParams.get('code') || ''); return go(r, '/?msg=' + encodeURIComponent('@' + n + ' is connected.'), clear); }
    catch (e) { return go(r, '/?msg=' + encodeURIComponent('Could not connect: ' + e.message), clear); }
  }
  if (M === 'DELETE' && (m = /^\/api\/accounts\/(\d+)$/.exec(p))) {
    for (const k in db.covers) if (db.covers[k].account === m[1]) delete db.covers[k];
    delete db.accounts[m[1]]; save(); return json(r, 200, {});
  }
  throw bad('Not found', 404);
}
const server = http.createServer((q, r) => route(q, r).catch(e => { if (!e.http) console.error(e); if (r.headersSent) return r.destroy(); json(r, e.http || 500, { error: e.http ? e.message : 'Something went wrong on the server.' }, q.complete ? {} : { connection: 'close' }); }));
server.listen(PORT, () => console.log(`Reel Covers is running on port ${PORT}.` + (cfg.hasPass ? '' : `\n\n  SETUP CODE: ${CODE}\n  Open your site and enter this code to set your password.\n`)));
setInterval(refreshTokens, 6 * 36e5); refreshTokens();

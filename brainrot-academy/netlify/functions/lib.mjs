// Account + progress API logic. Storage is injected (Netlify Blobs in production, a Map in tests).
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const sha = s => createHash('sha256').update(s).digest('hex');
const emailOk = e => typeof e === 'string' && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const hashPw = (pw, salt) => scryptSync(pw, salt, 64).toString('hex');
const MAX_BODY = 5_000_000;

async function readJSON(req) {
  const text = await req.text();
  if (text.length > MAX_BODY) throw Object.assign(new Error('Too big'), { status: 413 });
  try { return JSON.parse(text || '{}'); } catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

async function newSession(store, uid) {
  const token = randomBytes(32).toString('base64url');
  await store.setJSON(`session/${sha(token)}`, { uid, created: Date.now() });
  return token;
}
async function auth(req, store) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const s = await store.get(`session/${sha(token)}`, { type: 'json' });
  if (!s) return null;
  if (Date.now() - s.created > 1000 * 60 * 60 * 24 * 365) return null; // 1 year
  return { uid: s.uid, key: `session/${sha(token)}` };
}

/** Simple brute-force brake: 10 failed logins per email per 15 minutes. */
async function tooManyFails(store, email) {
  const r = await store.get(`fails/${sha(email)}`, { type: 'json' });
  return r && r.n >= 10 && Date.now() - r.t < 15 * 60000;
}
async function noteFail(store, email) {
  const k = `fails/${sha(email)}`, r = (await store.get(k, { type: 'json' })) || { n: 0, t: Date.now() };
  if (Date.now() - r.t > 15 * 60000) { r.n = 0; r.t = Date.now(); }
  r.n++; await store.setJSON(k, r);
}

export async function handle(req, store) {
  const path = new URL(req.url).pathname.replace(/^\/api/, '').replace(/\/$/, '') || '/';
  try {
    if (path === '/health') return json(200, { ok: true });

    if (path === '/signup' && req.method === 'POST') {
      const { email: raw, password } = await readJSON(req);
      const email = String(raw || '').trim().toLowerCase();
      if (!emailOk(email)) return json(400, { error: 'Please enter a valid email.' });
      if (typeof password !== 'string' || password.length < 6 || password.length > 200) return json(400, { error: 'Password needs at least 6 characters.' });
      const key = `user/${sha(email)}`;
      if (await store.get(key, { type: 'json' })) return json(409, { error: 'That email already has an account. Log in instead.' });
      const salt = randomBytes(16).toString('hex');
      const user = { id: randomBytes(12).toString('hex'), email, salt, hash: hashPw(password, salt), created: Date.now() };
      await store.setJSON(key, user);
      return json(200, { token: await newSession(store, user.id), user: { id: user.id, email } });
    }

    if (path === '/login' && req.method === 'POST') {
      const { email: raw, password } = await readJSON(req);
      const email = String(raw || '').trim().toLowerCase();
      if (await tooManyFails(store, email)) return json(429, { error: 'Too many tries. Wait 15 minutes.' });
      const user = await store.get(`user/${sha(email)}`, { type: 'json' });
      const ok = user && typeof password === 'string' && timingSafeEqual(Buffer.from(hashPw(password, user.salt), 'hex'), Buffer.from(user.hash, 'hex'));
      if (!ok) { await noteFail(store, email); return json(401, { error: 'Email or password is wrong.' }); }
      return json(200, { token: await newSession(store, user.id), user: { id: user.id, email } });
    }

    const a = await auth(req, store);
    if (!a) return json(401, { error: 'Not logged in.' });

    if (path === '/logout' && req.method === 'POST') { await store.delete(a.key); return json(200, { ok: true }); }
    if (path === '/me') {
      return json(200, { user: { id: a.uid } });
    }
    if (path === '/progress' && req.method === 'GET') {
      const p = await store.get(`progress/${a.uid}`, { type: 'json' });
      return json(200, p || { data: null, updatedAt: 0 });
    }
    if (path === '/progress' && req.method === 'PUT') {
      const { data, updatedAt } = await readJSON(req);
      if (!data || typeof data !== 'object' || data.v !== 1) return json(400, { error: 'Bad progress data.' });
      await store.setJSON(`progress/${a.uid}`, { data, updatedAt: Number(updatedAt) || Date.now() });
      return json(200, { ok: true });
    }
    return json(404, { error: 'Not found' });
  } catch (e) {
    return json(e.status || 500, { error: e.status ? e.message : 'Server error' });
  }
}

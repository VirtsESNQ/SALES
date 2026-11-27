// Accounts + cloud save via this site's own Netlify Function (/api), stored in Netlify Blobs.
// Local storage stays the source of truth while offline; changes are pushed (debounced) when logged in
// and pulled on start / when the app comes back into focus.
import { S, save, replaceState } from './core.js';

const AUTH_KEY = 'brainrot-academy-auth';
let available = false, auth = null, pushTimer = null, lastPull = 0, status = 'idle';
const listeners = new Set();
const emit = () => listeners.forEach(f => f());
export const onCloud = f => listeners.add(f);
export const cloudConfigured = () => available;
export const cloudUser = () => (auth ? { email: auth.email, id: auth.id } : null);
export const cloudStatus = () => status;
const setStatus = s => { status = s; emit(); };

try { auth = JSON.parse(localStorage.getItem(AUTH_KEY)); } catch { auth = null; }
const storeAuth = a => { auth = a; try { a ? localStorage.setItem(AUTH_KEY, JSON.stringify(a)) : localStorage.removeItem(AUTH_KEY); } catch {} emit(); };

async function api(path, { method = 'GET', body } = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch('/api' + path, {
      method, signal: ctrl.signal,
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + auth.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && auth && !path.startsWith('/log')) { storeAuth(null); }
    if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: r.status });
    return data;
  } finally { clearTimeout(t); }
}

export async function initCloud(askConflict) {
  try { await api('/health'); available = true; } catch { available = !!auth; } // offline but logged in earlier: keep showing the account
  emit();
  window.addEventListener('ba:saved', schedulePush);
  window.addEventListener('online', () => { if (auth && S.updatedAt > S.syncedAt) push(); });
  document.addEventListener('visibilitychange', () => {
    if (!auth) return;
    if (document.visibilityState === 'hidden' && S.updatedAt > S.syncedAt) push(true);
    if (document.visibilityState === 'visible' && Date.now() - lastPull > 60000) pull(askConflict);
  });
  if (auth) await pull(askConflict);
}

const localIsFresh = () => S.stats.totalReviews === 0 && !S.decks.some(d => !d.starter && !d.course);

/** Merge rule: whoever changed since the last sync wins; if both did, the user picks. */
export async function pull(askConflict) {
  if (!auth) return;
  lastPull = Date.now(); setStatus('syncing');
  try {
    const { data: remote, updatedAt } = await api('/progress');
    if (!remote) { await push(); return; }
    const remoteAt = remote.updatedAt || updatedAt || 0;
    if (remoteAt === S.updatedAt) { S.syncedAt = remoteAt; save(true); setStatus('synced'); return; }
    const localChanged = S.updatedAt > S.syncedAt, remoteChanged = remoteAt > S.syncedAt;
    let take;
    if (localIsFresh() || (remoteChanged && !localChanged)) take = 'cloud';
    else if (localChanged && !remoteChanged) take = 'device';
    else take = askConflict ? await askConflict(remote) : 'cloud';
    if (take === 'cloud') {
      remote.syncedAt = remoteAt; remote.updatedAt = remoteAt;
      replaceState(remote);
      window.dispatchEvent(new Event('ba:refresh'));
      setStatus('synced');
    } else await push();
  } catch (e) { setStatus(e.status === 401 ? 'idle' : 'offline'); }
}

function schedulePush() { if (!auth) return; clearTimeout(pushTimer); pushTimer = setTimeout(push, 2500); }
export async function push(leaving = false) {
  if (!auth) return;
  clearTimeout(pushTimer);
  const at = S.updatedAt || Date.now();
  if (leaving) { // page is being hidden: fire-and-forget so it survives tab close
    try { fetch('/api/progress', { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + auth.token }, body: JSON.stringify({ data: S, updatedAt: at }) }); } catch {}
    return;
  }
  setStatus('syncing');
  try {
    await api('/progress', { method: 'PUT', body: { data: S, updatedAt: at } });
    S.syncedAt = at; save(true); setStatus('synced');
  } catch (e) { setStatus(e.status === 401 ? 'idle' : 'offline'); }
}

export async function signUp(email, password) {
  const r = await api('/signup', { method: 'POST', body: { email, password } });
  storeAuth({ token: r.token, email: r.user.email, id: r.user.id });
  await push();
  return { needsConfirm: false };
}
export async function signIn(email, password, askConflict) {
  const r = await api('/login', { method: 'POST', body: { email, password } });
  storeAuth({ token: r.token, email: r.user.email, id: r.user.id });
  S.syncedAt = 0; save(true); // fresh link to this account: compare honestly
  await pull(askConflict);
}
export async function signOut() {
  if (auth && S.updatedAt > S.syncedAt) await push();
  try { await api('/logout', { method: 'POST' }); } catch {}
  storeAuth(null); setStatus('idle');
}

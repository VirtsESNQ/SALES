// Accounts + cloud save. Local storage stays the source of truth while offline;
// every change is pushed (debounced) when logged in, and pulled on start / when the app regains focus.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { S, save, replaceState } from './core.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
let sb = null, user = null, pushTimer = null, lastPull = 0, status = 'idle';
const listeners = new Set();
const emit = () => listeners.forEach(f => f());
export const onCloud = f => listeners.add(f);
export const cloudConfigured = () => !!(window.__BA_SUPABASE__ || (SUPABASE_URL && SUPABASE_ANON_KEY));
export const cloudUser = () => user;
export const cloudStatus = () => status;
const setStatus = s => { status = s; emit(); };

async function client() {
  if (sb) return sb;
  if (window.__BA_SUPABASE__) return (sb = window.__BA_SUPABASE__); // test hook
  const { createClient } = await import(SDK);
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'brainrot-academy-auth' } });
  return sb;
}

export async function initCloud(askConflict) {
  if (!cloudConfigured()) return;
  try {
    const c = await client();
    const { data } = await c.auth.getSession();
    user = data?.session?.user || null; emit();
    c.auth.onAuthStateChange((_e, session) => { user = session?.user || null; emit(); });
    if (user) await pull(askConflict);
    window.addEventListener('ba:saved', schedulePush);
    window.addEventListener('online', () => { if (user && S.updatedAt > S.syncedAt) push(); });
    document.addEventListener('visibilitychange', () => {
      if (!user) return;
      if (document.visibilityState === 'hidden' && S.updatedAt > S.syncedAt) push();
      if (document.visibilityState === 'visible' && Date.now() - lastPull > 60000) pull(askConflict);
    });
  } catch (e) { setStatus('offline'); }
}

const localIsFresh = () => S.stats.totalReviews === 0 && !S.decks.some(d => !d.starter && !d.course);

/** Merge rule: whoever changed since the last sync wins; if both did, the user picks. */
export async function pull(askConflict) {
  if (!user) return;
  lastPull = Date.now(); setStatus('syncing');
  try {
    const c = await client();
    const { data, error } = await c.from('progress').select('data, updated_at').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (!data) { await push(); return; }
    const remote = data.data, remoteAt = remote.updatedAt || Date.parse(data.updated_at) || 0;
    const localChanged = S.updatedAt > S.syncedAt;
    const remoteChanged = remoteAt > S.syncedAt;
    if (remoteAt === S.updatedAt) { S.syncedAt = remoteAt; save(true); setStatus('synced'); return; }
    let take = null;
    if (localIsFresh()) take = 'cloud';
    else if (remoteChanged && !localChanged) take = 'cloud';
    else if (localChanged && !remoteChanged) take = 'device';
    else take = askConflict ? await askConflict(remote) : 'cloud';
    if (take === 'cloud') {
      remote.syncedAt = remoteAt; remote.updatedAt = remoteAt;
      replaceState(remote);
      window.dispatchEvent(new Event('ba:refresh'));
      setStatus('synced');
    } else await push();
  } catch (e) { setStatus('offline'); }
}

function schedulePush() {
  if (!user) return;
  clearTimeout(pushTimer); pushTimer = setTimeout(push, 2500);
}
export async function push() {
  if (!user) return;
  clearTimeout(pushTimer); setStatus('syncing');
  try {
    const c = await client();
    const at = S.updatedAt || Date.now();
    const { error } = await c.from('progress').upsert({ user_id: user.id, data: S, updated_at: new Date(at).toISOString() });
    if (error) throw error;
    S.syncedAt = at; save(true); setStatus('synced');
  } catch (e) { setStatus('offline'); }
}

export async function signUp(email, password) {
  const c = await client();
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw error;
  user = data.session?.user || null; emit();
  if (user) await push();
  return { needsConfirm: !data.session };
}
export async function signIn(email, password, askConflict) {
  const c = await client();
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  user = data.user; emit();
  S.syncedAt = 0; save(true); // new link to this account: compare honestly
  await pull(askConflict);
}
export async function signOut() {
  if (user && S.updatedAt > S.syncedAt) await push();
  const c = await client(); await c.auth.signOut(); user = null; setStatus('idle');
}

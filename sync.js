// Firebase 登入（Google）+ Firestore 雲端備份 / 多裝置同步
import { firebaseConfig } from './firebase-config.js';
import { store, merge } from './store.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const listeners = new Set();
let api, auth, db, unsub, pushTimer;
let lastRemote = '';

export const cloud = {
  enabled: !!(firebaseConfig.apiKey && firebaseConfig.projectId),
  ready: false,
  user: null,
  status: 'local', // local | signedout | syncing | synced | error
  error: '',
  lastSync: null,
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  signIn,
  signOut,
  pushNow: () => schedulePush(0),
};

function setStatus(status, error = '') {
  cloud.status = status;
  cloud.error = error;
  if (status === 'synced') cloud.lastSync = new Date();
  listeners.forEach((f) => f(cloud));
}

export async function initCloud() {
  if (!cloud.enabled) return setStatus('local');
  try {
    const [a, au, fs] = await Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js'),
    ]);
    api = { ...a, ...au, ...fs };
    const app = api.initializeApp(firebaseConfig);
    auth = api.getAuth(app);
    db = api.getFirestore(app);
    cloud.ready = true;
    api.getRedirectResult(auth).catch((e) => setStatus('error', e.message));
    api.onAuthStateChanged(auth, (user) => {
      cloud.user = user;
      unsub?.();
      unsub = null;
      if (user) listen(user);
      else setStatus('signedout');
    });
    store.subscribe((src) => {
      if (src !== 'remote' && cloud.user) schedulePush();
    });
  } catch (e) {
    console.error(e);
    setStatus('error', '無法載入 Firebase：' + e.message);
  }
}

function listen(user) {
  setStatus('syncing');
  const ref = api.doc(db, 'users', user.uid);
  unsub = api.onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const remoteStr = snap.exists() ? snap.data().payload || '' : '';
      lastRemote = remoteStr;
      let remote = null;
      try { remote = remoteStr ? JSON.parse(remoteStr) : null; } catch { /* corrupt */ }
      const merged = remote ? merge(store.data, remote) : merge(store.data, null);
      const mergedStr = JSON.stringify(merged);
      if (mergedStr !== JSON.stringify(store.data)) store.replace(merged, 'remote');
      if (mergedStr !== remoteStr) schedulePush(0);
      else setStatus('synced');
    },
    (err) => setStatus('error', err.message)
  );
}

function schedulePush(delay = 1200) {
  if (!cloud.user) return;
  clearTimeout(pushTimer);
  setStatus('syncing');
  pushTimer = setTimeout(async () => {
    const payload = JSON.stringify(store.data);
    if (payload === lastRemote) return setStatus('synced');
    try {
      await api.setDoc(api.doc(db, 'users', cloud.user.uid), {
        payload,
        updatedAt: api.serverTimestamp(),
      });
      lastRemote = payload;
      setStatus('synced');
    } catch (e) {
      setStatus('error', e.message);
    }
  }, delay);
}

async function signIn() {
  if (!cloud.ready) return;
  const provider = new api.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await api.signInWithPopup(auth, provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      await api.signInWithRedirect(auth, provider);
    } else if (e.code !== 'auth/popup-closed-by-user') {
      setStatus('error', e.message);
      throw e;
    }
  }
}

async function signOut() {
  if (!cloud.ready) return;
  clearTimeout(pushTimer);
  await api.signOut(auth);
}

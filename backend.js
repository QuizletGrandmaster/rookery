// Rookery backend: Firebase Auth + Firestore.
//   • accounts (email/password, Google, guest) with unique usernames
//   • profile (name, ratings, Glicko deviation, stats) in  users/{uid}
//   • private data (settings, puzzle + opening progress) in users/{uid}/private/kv
//   • finished games in  users/{uid}/games/{id}
//   • live multiplayer: a Firestore-backed "room" with the same interface the app used before
//     (presence/{uid}, inbox/{uid}/msgs, games/{gid} + games/{gid}/msgs)
// When firebase-config.js still has placeholders, init() returns {mode:'local'} and the app runs in
// demo mode exactly as before (localStorage + BroadcastChannel).
import { firebaseConfig, USE_EMULATOR } from './firebase-config.js';

const MOCK = new URLSearchParams(location.search).get('sdk') === 'mock'; // developer-only: tests/mock-firebase
const SDK = MOCK ? './tests/mock-firebase/' : 'https://www.gstatic.com/firebasejs/10.14.1/';
export const configured = MOCK || !!(firebaseConfig && firebaseConfig.apiKey && !/^YOUR_/.test(firebaseConfig.apiKey) && !/^YOUR_/.test(firebaseConfig.projectId));
export const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;
const SYNC_PRIVATE = ['settings', 'pzStat', 'opProg', 'pzSeen', 'botTc', 'coachPause'];
const CATS = ['bullet', 'blitz', 'rapid', 'classical'];

let A, F, auth, db, user = null, profile = null;
export const state = { mode: 'local', uid: null, email: null, anonymous: false, error: null };

const raw = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore rejects undefined

/* ------------------------------------------------------------------ init */
export async function init() {
  if (!configured) return state;
  try {
    const { initializeApp } = await import(SDK + 'firebase-app.js');
    A = await import(SDK + 'firebase-auth.js'); F = await import(SDK + 'firebase-firestore.js');
    const app = initializeApp(firebaseConfig); auth = A.getAuth(app); db = F.getFirestore(app);
    if (USE_EMULATOR) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
    user = await new Promise((res) => { const un = A.onAuthStateChanged(auth, (u) => { un(); res(u); }); });
    if (!user) user = await authScreen();
    await hydrate();
    state.mode = 'cloud'; state.uid = user.uid; state.email = user.email; state.anonymous = user.isAnonymous;
    window.addEventListener('beforeunload', () => { flushNow(); try { F.deleteDoc(F.doc(db, 'presence', user.uid)); } catch {} });
  } catch (e) {
    console.error('Firebase init failed — falling back to demo mode', e); state.mode = 'local'; state.error = String(e && e.message || e);
  }
  return state;
}

const defaultProfile = (name) => ({ name, ratings: { bullet: 600, blitz: 600, rapid: 600, classical: 600 }, rd: { bullet: 350, blitz: 350, rapid: 350, classical: 350 }, last: {}, stats: { w: 0, l: 0, d: 0 }, ver: 2, created: Date.now(), updated: Date.now() });

async function hydrate() { // pull the account's data into localStorage so the rest of the app can stay synchronous
  const uref = F.doc(db, 'users', user.uid);
  let snap = await F.getDoc(uref);
  if (!snap.exists()) { // new account: create the profile and claim its username in one transaction
    for (let i = 0; i < 8 && !profile; i++) {
      const nm = pendingName || 'Guest' + (1000 + Math.floor(Math.random() * 90000));
      try { await F.runTransaction(db, async (tx) => { const nref = F.doc(db, 'usernames', nm.toLowerCase()); const n = await tx.get(nref); if (n.exists() && n.data().uid !== user.uid) throw new Error('taken'); tx.set(nref, { uid: user.uid }); tx.set(uref, defaultProfile(nm)); }); profile = defaultProfile(nm); }
      catch (e) { if (pendingName || i === 7) throw e; }
    }
  } else profile = snap.data();
  let games = [];
  try { const q = F.query(F.collection(db, 'users', user.uid, 'games'), F.orderBy('date', 'desc'), F.limit(300)); games = (await F.getDocs(q)).docs.map(d => d.data()); } catch (e) { console.warn('could not load games', e); }
  { const { rt, ...p } = profile; raw.set('me', JSON.stringify({ ...p, hist: games })); }
  try { const kv = await F.getDoc(F.doc(db, 'users', user.uid, 'private', 'kv')); const d = kv.exists() ? kv.data() : {}; for (const k of SYNC_PRIVATE) { if (typeof d[k] === 'string') raw.set(k, d[k]); else raw.del(k); } } catch (e) { console.warn('could not load settings', e); }
}

/* ------------------------------------------------------------------ write-through of local state */
let dirty = new Set(), timer = null, pendingName = null; const latest = {};
export function onLocalWrite(k, v) {
  if (state.mode !== 'cloud') return;
  if (k === 'me' || SYNC_PRIVATE.includes(k)) { latest[k] = v; dirty.add(k); clearTimeout(timer); timer = setTimeout(flushNow, 1500); }
}
export async function flushNow() {
  if (state.mode !== 'cloud' || !dirty.size) return; const keys = [...dirty]; dirty = new Set(); clearTimeout(timer);
  try {
    if (keys.includes('me')) {
      const me = JSON.parse(latest.me || raw.get('me') || '{}');
      await F.setDoc(F.doc(db, 'users', user.uid), { ...clean({ name: me.name, ratings: me.ratings, rd: me.rd, last: me.last || {}, stats: me.stats, ...(me.avatar ? { avatar: me.avatar } : {}), ...(me.frame ? { frame: me.frame } : {}), ver: 2, created: profile && profile.created || Date.now(), updated: Date.now() }), rt: F.serverTimestamp() });
    }
    const kv = {}; for (const k of keys) if (SYNC_PRIVATE.includes(k)) { const v = latest[k] ?? raw.get(k); if (v != null) kv[k] = v; }
    if (Object.keys(kv).length) await F.setDoc(F.doc(db, 'users', user.uid, 'private', 'kv'), kv, { merge: true });
  } catch (e) { console.warn('cloud save failed', e); keys.forEach(k => dirty.add(k)); timer = setTimeout(flushNow, 8000); }
}
export async function addGame(entry) { if (state.mode !== 'cloud') return; try { await F.setDoc(F.doc(db, 'users', user.uid, 'games', String(entry.id)), clean(entry)); } catch (e) { console.warn('could not save game', e); } }
const lbCache = {}; // per category, 2 minutes — a leaderboard view costs up to 200 reads
export async function topPlayers(cat, n = 100, force = false) { // global leaderboard for one time-control category
  if (state.mode !== 'cloud') return [];
  const c = lbCache[cat]; if (!force && c && Date.now() - c.t < 120000) return c.rows;
  const rows = await loadTop(cat, n); lbCache[cat] = { t: Date.now(), rows }; return rows;
}
export const cachedTop = (cat) => (lbCache[cat] || {}).rows || null;
export async function allTops() { const o = {}; for (const c of CATS) o[c] = await topPlayers(c, 100); return o; } // 4 lists, cached 2 min
async function loadTop(cat, n) {
  const q = F.query(F.collection(db, 'users'), F.orderBy('ratings.' + cat, 'desc'), F.limit(n * 2));
  const out = []; for (const d of (await F.getDocs(q)).docs) { const x = d.data(); if (!x.last || !x.last[cat] || !x.name) continue; out.push({ uid: d.id, name: x.name, rating: Math.round(x.ratings[cat]), avatar: x.avatar || '', frame: x.frame || '', prov: (x.rd && x.rd[cat] || 350) > 110, w: x.stats.w, d: x.stats.d, l: x.stats.l }); if (out.length >= n) break; }
  return out;
}
/* Brilliantfish's record for all players: one shared counter doc (w/l/d from the fish's side, b = brilliant moves).
   Costs one write per finished game against it and one read per profile visit (cached for a minute). */
let fishCache = null;
export async function addFishResult(outcome, brilliant) {
  if (state.mode !== 'cloud') return;
  const n = (k) => F.increment(outcome === k ? 1 : 0);
  try { await F.setDoc(F.doc(db, 'bots', 'brilliantfish'), { w: n('w'), l: n('l'), d: n('d'), b: F.increment(Math.min(20, brilliant)) }, { merge: true }); fishCache = null; } catch (e) { console.warn('could not update the Brilliantfish record', e); }
}
export async function fishRecord() { // null = not available (demo mode, offline, or rules not published)
  if (state.mode !== 'cloud') return null;
  if (fishCache && Date.now() - fishCache.t < 60000) return fishCache.rec;
  try { const s = await F.getDoc(F.doc(db, 'bots', 'brilliantfish')); const rec = { w: 0, l: 0, d: 0, b: 0, ...(s.exists() ? s.data() : {}) }; fishCache = { t: Date.now(), rec }; return rec; } catch (e) { console.warn('could not load the Brilliantfish record', e); return null; }
}
export async function deleteGames(ids) { if (state.mode !== 'cloud') return; for (const id of ids) { try { await F.deleteDoc(F.doc(db, 'users', user.uid, 'games', String(id))); } catch {} } }

/* ------------------------------------------------------------------ usernames */
export async function claimName(name) { // unique, case-insensitive; releases the previous name
  if (!NAME_RE.test(name)) throw new Error('Use 3–16 letters, numbers, _ or -');
  const key = name.toLowerCase(), uref = F.doc(db, 'users', user.uid), nref = F.doc(db, 'usernames', key);
  await F.runTransaction(db, async (tx) => {
    const n = await tx.get(nref); if (n.exists() && n.data().uid !== user.uid) throw new Error('That username is taken');
    const u = await tx.get(uref); const old = u.exists() ? String(u.data().name || '').toLowerCase() : '';
    if (old && old !== key) { const o = F.doc(db, 'usernames', old); const os = await tx.get(o); if (os.exists() && os.data().uid === user.uid) tx.delete(o); }
    tx.set(nref, { uid: user.uid });
    if (u.exists()) tx.update(uref, { name, updated: Date.now() }); else tx.set(uref, defaultProfile(name));
  });
  if (profile) profile.name = name;
}

/* ------------------------------------------------------------------ account actions */
export const currentUser = () => user;
export async function signOut() { await flushNow(); for (const k of ['me', ...SYNC_PRIVATE]) raw.del(k); await A.signOut(auth); location.reload(); }
export async function linkEmail(email, password, name) {
  if (!user.isAnonymous) throw new Error('Already signed in with an account');
  if (name) await claimName(name);
  await A.linkWithCredential(user, A.EmailAuthProvider.credential(email, password)); state.email = email; state.anonymous = false;
}
export async function linkGoogle() { const r = await A.linkWithPopup(user, new A.GoogleAuthProvider()); state.email = r.user.email; state.anonymous = false; }
export async function resetPassword(email) { await A.sendPasswordResetEmail(auth, email); }

/* ------------------------------------------------------------------ sign-in screen */
function authScreen() {
  return new Promise((resolve) => {
    const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [x, v] of Object.entries(a)) x === 'class' ? e.className = v : x.startsWith('on') ? e.addEventListener(x.slice(2), v) : e.setAttribute(x, v); e.append(...k); return e; };
    let mode = 'in'; const box = el('div', { class: 'authbox' }); const wrap = el('div', { class: 'authwrap' }, box); document.body.append(wrap);
    const done = (u) => { wrap.remove(); resolve(u); };
    const err = el('div', { class: 'autherr' });
    const fail = (e) => { const c = (e && e.code) || ''; err.textContent = ({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/invalid-email': 'That email address looks wrong.', 'auth/email-already-in-use': 'An account with that email already exists — sign in instead.', 'auth/weak-password': 'Password must be at least 6 characters.', 'auth/popup-closed-by-user': 'Google sign-in was cancelled.', 'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase console.', 'auth/network-request-failed': 'Network problem — check your connection.' })[c] || (e && e.message) || 'Something went wrong.'; };
    async function submit(e) {
      e.preventDefault(); err.textContent = ''; const f = e.target; const email = f.email.value.trim(), pw = f.password.value;
      try {
        if (mode === 'up') {
          const nm = f.username.value.trim(); if (!NAME_RE.test(nm)) return void (err.textContent = 'Username: 3–16 letters, numbers, _ or -');
          pendingName = nm; const c = await A.createUserWithEmailAndPassword(auth, email, pw); user = c.user;
          try { const nref = F.doc(db, 'usernames', nm.toLowerCase()); if ((await F.getDoc(nref)).exists()) throw new Error('That username is taken'); }
          catch (x) { await c.user.delete().catch(() => {}); pendingName = null; throw x; }
          done(c.user);
        } else { const c = await A.signInWithEmailAndPassword(auth, email, pw); done(c.user); }
      } catch (x) { fail(x); }
    }
    function draw() {
      const up = mode === 'up';
      const form = el('form', { onsubmit: submit }, up ? el('label', {}, 'Username', el('input', { name: 'username', autocomplete: 'username', maxlength: '16', placeholder: 'e.g. KnightRider', required: '' })) : '',
        el('label', {}, 'Email', el('input', { name: 'email', type: 'email', autocomplete: 'email', required: '' })), el('label', {}, 'Password', el('input', { name: 'password', type: 'password', autocomplete: up ? 'new-password' : 'current-password', minlength: '6', required: '' })),
        err, el('button', { class: 'primary', type: 'submit' }, up ? 'Create account' : 'Sign in'));
      box.replaceChildren(el('h1', {}, 'Rookery'), el('p', { class: 'dim' }, 'Sign in to keep your rating, games and settings on every device.'),
        el('div', { class: 'seg' }, el('button', { class: up ? '' : 'on', type: 'button', onclick: () => { mode = 'in'; draw(); } }, 'Sign in'), el('button', { class: up ? 'on' : '', type: 'button', onclick: () => { mode = 'up'; draw(); } }, 'Create account')), form,
        el('div', { class: 'author' }, 'or'),
        el('button', { type: 'button', onclick: async () => { err.textContent = ''; try { const c = await A.signInWithPopup(auth, new A.GoogleAuthProvider()); done(c.user); } catch (x) { fail(x); } } }, 'Continue with Google'),
        el('button', { type: 'button', class: 'ghost', onclick: async () => { err.textContent = ''; try { const c = await A.signInAnonymously(auth); done(c.user); } catch (x) { fail(x); } } }, 'Play as a guest'),
        up ? '' : el('button', { type: 'button', class: 'ghost small', onclick: async () => { const em = box.querySelector('[name=email]').value.trim(); if (!em) return void (err.textContent = 'Enter your email first.'); try { await resetPassword(em); err.textContent = 'Password reset email sent.'; } catch (x) { fail(x); } } }, 'Forgot password?'),
        el('p', { class: 'dim small', style: 'margin-top:12px' }, 'Guests can upgrade to a full account later without losing anything.'));
    }
    draw();
  });
}

/* ------------------------------------------------------------------ live multiplayer "room" on Firestore */
export function makeRoom() {
  const uid = user.uid, hs = { chess: [], peers: [] }, peers = new Map(), t0 = Date.now() - 5000;
  const players = new Map(), subs = new Map(), gotIds = new Set(), gameIds = new Set(); let lastPres = null, presTimer = null, lastPresWrite = 0, presWritten = false;
  // Presence is only published while searching for a game or playing one. Idle tabs write nothing and nobody reads them, so reads stay roughly linear in the number of players.
  const active = (s) => !!(s && (s.seek || s.game));
  const fire = () => { const cut = Date.now() - 100000; hs.peers.forEach(f => f([...peers.values()].filter(p => p.t > cut && p.state && p.state.cid !== uid).map(p => ({ state: p.state })))); };
  const deliver = (m) => hs.chess.forEach(f => { try { f(m); } catch (e) { console.error(e); } });
  const writePres = () => { presTimer = null; lastPresWrite = Date.now(); if (active(lastPres)) { presWritten = true; F.setDoc(F.doc(db, 'presence', uid), clean({ state: lastPres, t: Date.now() })).catch(() => {}); } };
  F.onSnapshot(F.query(F.collection(db, 'presence'), F.where('t', '>', Date.now() - 120000)), (snap) => { snap.docChanges().forEach(ch => { if (ch.type === 'removed') peers.delete(ch.doc.id); else peers.set(ch.doc.id, ch.doc.data()); }); fire(); }, (e) => console.warn('presence listener', e));
  setInterval(fire, 15000); setInterval(() => { if (active(lastPres)) writePres(); }, 40000);
  F.onSnapshot(F.query(F.collection(db, 'inbox', uid, 'msgs'), F.where('t', '>', t0)), (snap) => snap.docChanges().forEach(ch => { if (ch.type === 'added' && !gotIds.has(ch.doc.id)) { gotIds.add(ch.doc.id); const m = ch.doc.data().m; F.deleteDoc(ch.doc.ref).catch(() => {}); deliver(m); } }), (e) => console.warn('inbox listener', e));
  const exp = () => new Date(Date.now() + 36e5 * 24);
  return {
    hbMs: 15000,
    presence(s) { lastPres = s; if (!active(s)) { if (presTimer) { clearTimeout(presTimer); presTimer = null; } if (presWritten) { presWritten = false; F.deleteDoc(F.doc(db, 'presence', uid)).catch(() => {}); } return; } if (presTimer) return; const wait = Math.max(0, 1000 - (Date.now() - lastPresWrite)); presTimer = setTimeout(writePres, wait); },
    emit(topic, m) {
      m = clean(m);
      if (m.to) return F.addDoc(F.collection(db, 'inbox', m.to, 'msgs'), { m, from: uid, t: Date.now(), exp: exp() }).catch((e) => console.warn('send failed', e));
      if (!m.gid) return;
      if (m.type === 'state') return F.setDoc(F.doc(db, 'games', m.gid), { state: m, p: players.get(m.gid) || [], t: Date.now(), exp: exp() }).catch((e) => console.warn('state write failed', e));
      return F.addDoc(F.collection(db, 'games', m.gid, 'msgs'), { m, from: uid, t: Date.now(), exp: exp() }).catch((e) => console.warn('send failed', e));
    },
    on(topic, f) { hs.chess.push(f); }, onPeers(f) { hs.peers.push(f); },
    watch(gid, ps) { // follow a game's messages + its latest state (players and spectators)
      for (const [id, un] of subs) { if (id !== gid) { un.forEach(u => u()); subs.delete(id); } }
      if (ps) { players.set(gid, ps); // create the live-game doc up front so the rules can check who the players are
        F.setDoc(F.doc(db, 'games', gid), { state: { type: 'state', gid, sans: [] }, p: ps, t: Date.now(), exp: exp() }, { merge: true }).catch((e) => console.warn('game doc', e)); }
      if (subs.has(gid)) return;
      const a = F.onSnapshot(F.query(F.collection(db, 'games', gid, 'msgs'), F.where('t', '>', Date.now() - 15000)), (snap) => snap.docChanges().forEach(ch => { if (ch.type === 'added' && !gameIds.has(ch.doc.id)) { gameIds.add(ch.doc.id); deliver(ch.doc.data().m); } }), (e) => console.warn('game listener', e));
      const b = F.onSnapshot(F.doc(db, 'games', gid), (s) => { if (s.exists() && s.data().state) deliver(s.data().state); }, () => {});
      subs.set(gid, [a, b]);
    },
  };
}

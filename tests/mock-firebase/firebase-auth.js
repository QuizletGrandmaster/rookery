const U = () => JSON.parse(localStorage.getItem('mockusers') || '{}'), SU = (u) => localStorage.setItem('mockusers', JSON.stringify(u));
const rid = () => 'u' + Math.random().toString(36).slice(2, 12);
let cur = null, listeners = [];
const mk = (uid, email, anon) => ({ uid, email: email || null, isAnonymous: !!anon, async delete() { const u = U(); for (const k in u) if (u[k].uid === uid) delete u[k]; SU(u); cur = null; } });
const set = (u) => { cur = u; if (u) sessionStorage.setItem('mockuid', JSON.stringify({ uid: u.uid, email: u.email, anon: u.isAnonymous })); else sessionStorage.removeItem('mockuid'); listeners.forEach(f => f(cur)); return { user: u }; };
export const getAuth = () => ({ get currentUser() { return cur; } });
export const connectAuthEmulator = () => {};
export const onAuthStateChanged = (a, f) => { const s = sessionStorage.getItem('mockuid'); if (s && !cur) { const j = JSON.parse(s); cur = mk(j.uid, j.email, j.anon); } listeners.push(f); setTimeout(() => f(cur), 0); return () => { listeners = listeners.filter(x => x !== f); }; };
export const signInAnonymously = async () => set(mk(rid(), null, true));
export const createUserWithEmailAndPassword = async (a, email, pw) => { const u = U(); if (u[email]) { const e = new Error('exists'); e.code = 'auth/email-already-in-use'; throw e; } const uid = rid(); u[email] = { uid, pw }; SU(u); return set(mk(uid, email, false)); };
export const signInWithEmailAndPassword = async (a, email, pw) => { const u = U(); if (!u[email] || u[email].pw !== pw) { const e = new Error('bad'); e.code = 'auth/invalid-credential'; throw e; } return set(mk(u[email].uid, email, false)); };
export class GoogleAuthProvider {}
export const EmailAuthProvider = { credential: (email, password) => ({ email, password }) };
export const signInWithPopup = async () => set(mk(rid(), 'google@example.com', false));
export const linkWithCredential = async (user, c) => { const u = U(); u[c.email] = { uid: user.uid, pw: c.password }; SU(u); user.email = c.email; user.isAnonymous = false; return set(user); };
export const linkWithPopup = async (user) => { user.email = 'google@example.com'; user.isAnonymous = false; return set(user); };
export const sendPasswordResetEmail = async () => {};
export const signOut = async () => { set(null); };

// In-memory Firestore replacement persisted in localStorage ('mockdb') and synced across tabs via 'storage' events.
const load = () => JSON.parse(localStorage.getItem('mockdb') || '{}'), save = (d) => localStorage.setItem('mockdb', JSON.stringify(d));
const subs = new Set();
const snapDoc = (path, data) => { const id = path.split('/').pop(); return { id, ref: { path, id }, data: () => JSON.parse(JSON.stringify(data)), exists: () => true }; };
const inColl = (path, coll) => { const p = coll + '/'; return path.startsWith(p) && !path.slice(p.length).includes('/'); };
const matches = (data, filters) => filters.every(([f, op, v]) => { const x = f.split('.').reduce((o, k) => o && o[k], data); return op === '>' ? x > v : op === '<' ? x < v : op === '>=' ? x >= v : op === '<=' ? x <= v : op === '==' ? x === v : op === 'array-contains' ? Array.isArray(x) && x.includes(v) : op === 'in' ? v.includes(x) : true; });
function evalTarget(t, db) {
  if (t.kind === 'doc') return db[t.path] ? [snapDoc(t.path, db[t.path])] : [];
  let r = Object.keys(db).filter(p => inColl(p, t.path)).map(p => ({ p, d: db[p] })).filter(x => matches(x.d, t.filters || []));
  for (const [f, dir] of (t.orders || []).slice().reverse()) r.sort((a, b) => { const gv = (o) => f.split('.').reduce((q, k) => q && q[k], o), x = gv(a.d), y = gv(b.d); return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'desc' ? -1 : 1); });
  if (t.lim) r = r.slice(0, t.lim); return r.map(x => snapDoc(x.p, x.d));
}
function fireAll() { const db = load(); subs.forEach(s => s(db)); }
window.addEventListener('storage', (e) => { if (e.key === 'mockdb') fireAll(); });
const put = (path, fn) => { const db = load(); fn(db); save(db); fireAll(); };
export const getFirestore = () => ({}); export const connectFirestoreEmulator = () => {};
export const doc = (db, ...seg) => ({ kind: 'doc', path: seg.join('/'), id: seg[seg.length - 1] });
export const collection = (db, ...seg) => ({ kind: 'coll', path: seg.join('/') });
export const where = (f, op, v) => ({ w: [f, op, v] }); export const orderBy = (f, dir) => ({ o: [f, dir] }); export const limit = (n) => ({ l: n });
export const query = (c, ...cs) => ({ ...c, filters: cs.filter(x => x.w).map(x => x.w), orders: cs.filter(x => x.o).map(x => x.o), lim: (cs.find(x => x.l) || {}).l });
export const getDoc = async (r) => { const d = load()[r.path]; return d ? snapDoc(r.path, d) : { exists: () => false, data: () => undefined, id: r.id }; };
export const getDocs = async (q) => { const docs = evalTarget(q, load()); return { docs, empty: !docs.length }; };
export const increment = (n) => ({ __inc: n });
export const setDoc = async (r, data, opt) => put(r.path, (db) => { for (const k in data) if (data[k] && data[k].__inc !== undefined) data = { ...data, [k]: ((db[r.path] || {})[k] || 0) + data[k].__inc }; db[r.path] = opt && opt.merge && db[r.path] ? { ...db[r.path], ...JSON.parse(JSON.stringify(data)) } : JSON.parse(JSON.stringify(data)); });
export const addDoc = async (c, data) => { const id = Math.random().toString(36).slice(2, 12); put(c.path + '/' + id, (db) => { db[c.path + '/' + id] = JSON.parse(JSON.stringify(data)); }); return { id }; };
export const deleteDoc = async (r) => put(r.path, (db) => { delete db[r.path]; });
export const runTransaction = async (db, fn) => { const tx = { get: async (r) => getDoc(r), set: (r, d) => setDoc(r, d), update: (r, d) => put(r.path, (x) => { x[r.path] = { ...(x[r.path] || {}), ...JSON.parse(JSON.stringify(d)) }; }), delete: (r) => deleteDoc(r) }; return fn(tx); };
export const onSnapshot = (target, cb) => {
  let prev = new Map(), first = true;
  const run = (db) => {
    const docs = evalTarget(target, db), cur = new Map(docs.map(d => [d.id, JSON.stringify(d.data())]));
    if (target.kind === 'doc') { const d = docs[0]; if (first || (d ? cur.get(d.id) : null) !== (prev.size ? [...prev.values()][0] : null)) cb(d ? { exists: () => true, data: d.data, id: d.id } : { exists: () => false, data: () => undefined }); prev = cur; first = false; return; }
    const changes = []; for (const d of docs) { if (!prev.has(d.id)) changes.push({ type: 'added', doc: d }); else if (prev.get(d.id) !== cur.get(d.id)) changes.push({ type: 'modified', doc: d }); }
    for (const id of prev.keys()) if (!cur.has(id)) changes.push({ type: 'removed', doc: { id, ref: { path: target.path + '/' + id, id }, data: () => ({}) } });
    if (changes.length || first) cb({ docChanges: () => changes, docs, empty: !docs.length }); prev = cur; first = false;
  };
  subs.add(run); setTimeout(() => run(load()), 0); return () => subs.delete(run);
};

export const serverTimestamp = () => Date.now();

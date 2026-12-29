// Capa de datos: Firebase (real) o memoria (para pruebas con ?mock=1).
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch,
  increment, serverTimestamp, query, where, FieldPath, getDoc, getDocs
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

export const INC = n => ({ __inc: n });
export const NOW = { __now: 1 };

function conv(v) {
  if (v && typeof v === 'object' && '__inc' in v) return increment(v.__inc);
  if (v === NOW) return serverTimestamp();
  return v;
}
function convData(d) {
  const o = {};
  for (const k in d) o[k] = conv(d[k]);
  return o;
}
function toDate(v) {
  if (!v) return null;
  if (v.toDate) return v.toDate();
  if (v instanceof Date) return v;
  return new Date(v);
}

/* ---------- Firebase ---------- */
function firebaseStore() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const ref = (p, id) => (id ? doc(db, p, id) : doc(collection(db, p)));
  const pairs = (fields) => {
    // fields: [[ ['stock','27'], value ], ...]
    const out = [];
    for (const [path, val] of fields) {
      out.push(Array.isArray(path) ? new FieldPath(...path) : path, conv(val));
    }
    return out;
  };
  return {
    kind: 'firebase',
    onUser(cb) { return onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)); },
    login(email, pass) { return signInWithEmailAndPassword(auth, email, pass); },
    logout() { return signOut(auth); },
    newId(p) { return ref(p).id; },
    watch(p, cb, w) {
      const q = w ? query(collection(db, p), where(w[0], w[1], w[2])) : collection(db, p);
      return onSnapshot(q, { includeMetadataChanges: false }, snap => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        const changes = snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data({ serverTimestamps: 'estimate' }) }));
        cb(list, changes, snap.metadata.fromCache);
      }, err => console.error('watch', p, err));
    },
    async get(p, id) { const s = await getDoc(ref(p, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    async all(p) { const s = await getDocs(collection(db, p)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    set(p, id, data, merge) { return setDoc(ref(p, id), convData(data), merge ? { merge: true } : {}); },
    update(p, id, fields) { const a = pairs(fields); return updateDoc(ref(p, id), ...a); },
    del(p, id) { return deleteDoc(ref(p, id)); },
    async batch(ops) {
      const b = writeBatch(db);
      for (const o of ops) {
        if (o.op === 'set') b.set(ref(o.path, o.id), convData(o.data), o.merge ? { merge: true } : {});
        else if (o.op === 'update') { const a = pairs(o.fields); b.update(ref(o.path, o.id), ...a); }
        else if (o.op === 'delete') b.delete(ref(o.path, o.id));
      }
      return b.commit();
    },
    toDate
  };
}

/* ---------- Memoria (pruebas) ---------- */
function mockStore() {
  const data = {}; const subs = [];
  let user = null; const userCbs = [];
  let n = 0;
  const col = p => (data[p] ||= {});
  const apply = (obj, path, val) => {
    const keys = Array.isArray(path) ? path : path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) o = (o[keys[i]] ||= {});
    const k = keys[keys.length - 1];
    if (val && typeof val === 'object' && '__inc' in val) o[k] = (o[k] || 0) + val.__inc;
    else if (val === NOW) o[k] = new Date();
    else o[k] = val;
  };
  const mat = d => { const o = {}; for (const k in d) apply(o, [k], d[k]); return o; };
  const emit = (p) => {
    for (const s of subs) if (s.p === p) run(s);
  };
  const run = (s) => {
    let list = Object.entries(col(s.p)).map(([id, d]) => ({ id, ...JSON.parse(JSON.stringify(d)) }));
    if (s.w) list = list.filter(x => x[s.w[0]] === s.w[2]);
    const prev = s.prev || new Set();
    const changes = list.filter(x => !prev.has(x.id)).map(x => ({ type: 'added', id: x.id, data: x }));
    s.prev = new Set(list.map(x => x.id));
    setTimeout(() => s.cb(list, changes, false), 0);
  };
  const PW = { 'jero@thebrothers.app': 'x', 'kilan@thebrothers.app': 'x', 'daniel@thebrothers.app': 'x' };
  return {
    kind: 'mock', _data: data,
    onUser(cb) { userCbs.push(cb); setTimeout(() => cb(user), 0); return () => {}; },
    async login(email, pass) {
      if (!(email in PW)) { const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; }
      user = { uid: email.split('@')[0], email }; userCbs.forEach(c => c(user));
    },
    async logout() { user = null; userCbs.forEach(c => c(null)); },
    newId() { return 'm' + Date.now().toString(36) + (n++); },
    watch(p, cb, w) { const s = { p, cb, w }; subs.push(s); run(s); return () => subs.splice(subs.indexOf(s), 1); },
    async get(p, id) { const d = col(p)[id]; return d ? { id, ...d } : null; },
    async all(p) { return Object.entries(col(p)).map(([id, d]) => ({ id, ...d })); },
    async set(p, id, d, merge) { col(p)[id] = merge ? { ...(col(p)[id] || {}), ...mat(d) } : mat(d); emit(p); },
    async update(p, id, fields) { const o = col(p)[id]; if (!o) throw new Error('no existe'); for (const [k, v] of fields) apply(o, k, v); emit(p); },
    async del(p, id) { delete col(p)[id]; emit(p); },
    async batch(ops) {
      for (const o of ops) {
        if (o.op === 'set') col(o.path)[o.id] = o.merge ? { ...(col(o.path)[o.id] || {}), ...mat(o.data) } : mat(o.data);
        else if (o.op === 'update') { const d = col(o.path)[o.id]; for (const [k, v] of o.fields) apply(d, k, v); }
        else delete col(o.path)[o.id];
      }
      [...new Set(ops.map(o => o.path))].forEach(emit);
    },
    toDate
  };
}

export const store = new URLSearchParams(location.search).has('mock') ? mockStore() : firebaseStore();

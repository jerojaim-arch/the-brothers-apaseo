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
// Copia de firestore.rules para el modo de prueba: así las pruebas fallan igual que en Firebase.
function reglasMock(email, path, before, after) {
  const quien = (email || '').split('@')[0];
  const admin = quien === 'jero', vend = quien === 'kilan', jefe = quien === 'daniel', equipo = admin || vend || jefe;
  const cambia = campos => { const ks = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]); return [...ks].filter(k => JSON.stringify((before || {})[k]) !== JSON.stringify((after || {})[k])).every(k => campos.includes(k)); };
  const op = !after ? 'delete' : before ? 'update' : 'create';
  const R = {
    productos: { create: admin, delete: admin, update: admin || (equipo && cambia(['stock', 'tallas', 'actualizado', 'tachado', 'tachadoPor'])) },
    ventas: { create: (admin || vend) && after?.vendedor === quien, update: admin, delete: admin },
    pedidos: { create: (admin || vend) && after?.creadoPor === quien, update: admin || (equipo && cambia(['estado', 'cambio', 'cambioPor'])), delete: admin },
    surtir: { create: (admin || vend) && after?.creadoPor === quien, update: admin || (equipo && cambia(['estado', 'cambio', 'cambioPor'])), delete: admin },
    apartados: { create: (admin || vend) && after?.creadoPor === quien, update: admin || (vend && cambia(['pagos', 'pagado', 'estado', 'cambio', 'cambioPor'])), delete: admin },
    chat: { create: equipo && after?.de === quien && typeof after?.texto === 'string' && after.texto.length <= 1200, update: false, delete: admin || (equipo && before?.de === quien) },
    config: { create: admin, update: admin, delete: admin }
  };
  if (!(R[path] && R[path][op])) { const e = new Error(`Missing or insufficient permissions (${op} ${path} como ${quien})`); e.code = 'permission-denied'; throw e; }
}
// Lo que Firebase no acepta: valores undefined, la hora del servidor dentro de listas, documentos de más de 1 MB.
function validarDoc(d, ruta = '', enLista = false) {
  if (d === undefined) throw new Error(`Unsupported field value: undefined (${ruta})`);
  if (d === NOW && enLista) throw new Error(`serverTimestamp() no se permite dentro de listas (${ruta})`);
  if (Array.isArray(d)) d.forEach((x, i) => validarDoc(x, `${ruta}[${i}]`, true));
  else if (d && typeof d === 'object' && !('__inc' in d) && d !== NOW) for (const k in d) validarDoc(d[k], ruta ? `${ruta}.${k}` : k, enLista);
}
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
    async set(p, id, d, merge) { await this.batch([{ op: 'set', path: p, id, data: d, merge }]); },
    async update(p, id, fields) { await this.batch([{ op: 'update', path: p, id, fields }]); },
    async del(p, id) { await this.batch([{ op: 'delete', path: p, id }]); },
    async batch(ops) {
      if (ops.length > 500) throw new Error('Un lote no puede pasar de 500 operaciones');
      // Primero se revisa todo (como Firebase: o se guarda todo o nada)
      const nuevo = {};
      for (const o of ops) {
        const key = o.path + '/' + o.id;
        const before = key in nuevo ? nuevo[key] : (col(o.path)[o.id] ? JSON.parse(JSON.stringify(col(o.path)[o.id])) : null);
        let after;
        if (o.op === 'set') { validarDoc(o.data); after = o.merge ? { ...(before || {}), ...mat(o.data) } : mat(o.data); }
        else if (o.op === 'update') {
          if (!before) throw new Error(`No document to update: ${key}`);
          for (const [, v] of o.fields) validarDoc(v);
          after = JSON.parse(JSON.stringify(before)); for (const [k, v] of o.fields) apply(after, k, v);
        } else after = null;
        if (after && JSON.stringify(after).length > 1040000) throw new Error(`Documento de más de 1 MB: ${key}`);
        reglasMock(user && user.email, o.path, before, after && JSON.parse(JSON.stringify(after)));
        nuevo[key] = after;
      }
      for (const key in nuevo) { const [p, id] = key.split('/'); if (nuevo[key]) col(p)[id] = nuevo[key]; else delete col(p)[id]; }
      [...new Set(ops.map(o => o.path))].forEach(emit);
    },
    toDate
  };
}

export const store = new URLSearchParams(location.search).has('mock') ? mockStore() : firebaseStore();
if (store.kind === 'mock') window.__mock = store; // solo en modo de prueba, para revisar los datos en las pruebas

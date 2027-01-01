import { store, INC, NOW } from './store.js';

/* ============ utilidades ============ */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 0 });
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DOM = 'thebrothers.app';
const USERS = { jero: 'admin', kilan: 'vendedor', daniel: 'jefe' };
const NOMBRE = { jero: 'Jero', kilan: 'Kilan', daniel: 'Daniel' };
const ROLTXT = { admin: 'Admin', vendedor: 'Vendedor', jefe: 'Jefe' };
const TABS = { admin: ['hoy', 'stock', 'pedidos', 'surtir', 'mas'], vendedor: ['hoy', 'stock', 'pedidos', 'surtir', 'mas'], jefe: ['hoy', 'pedidos', 'surtir', 'stock'] };
const VISTAS = [['admin', 'Jero'], ['vendedor', 'Kilan'], ['jefe', 'Daniel']];
const CATS = ['Tenis', 'Chamarras', 'Sudaderas', 'Conjuntos', 'Playeras', 'Pantalones', 'Gorras', 'Calcetas', 'Otros'];
const PLURAL = { Tenis: ['par de tenis', 'pares de tenis'], Chamarras: ['chamarra', 'chamarras'], Sudaderas: ['sudadera', 'sudaderas'], Conjuntos: ['conjunto', 'conjuntos'], Gorras: ['gorra', 'gorras'], Playeras: ['playera', 'playeras'], Pantalones: ['pantalón', 'pantalones'], Calcetas: ['par de calcetas', 'pares de calcetas'], Otros: ['otro', 'otros'] };
const PRESETS = {
  Tenis: Array.from({ length: 19 }, (_, i) => String(20 + i / 2)), // 20, 20.5 … 29
  Ropa: ['S', 'M', 'L', 'XL'],
  Chamarras: ['CH', 'M', 'G', 'XG', '2XL'],
  Sudaderas: ['CH', 'M', 'G', 'XG', '2XL'],
  Conjuntos: ['CH', 'M', 'G', 'XG', '2XL'],
  Pantalones: Array.from({ length: 11 }, (_, i) => String(28 + i)), // 28 … 38
  Gorras: ['Ajustable']
};
const PAGOS = ['Efectivo', 'Transferencia', 'Tarjeta'];
const PRESET_DE_CAT = { Tenis: 'Tenis', Chamarras: 'Chamarras', Sudaderas: 'Sudaderas', Conjuntos: 'Conjuntos', Playeras: 'Ropa', Gorras: 'Gorras', Pantalones: 'Pantalones' };
const CORTES = ['Skinny', 'Slim', 'Fit', 'Recto', 'Baggy'];
const LETRAS = ['XS', 'CH', 'S', 'M', 'G', 'L', 'XG', 'XL', '2XL', 'XXL', '3XL', '4XL', 'Ajustable', 'Unitalla'];
// La misma talla escrita de distintas formas. Solo sirve para filtrar y buscar: cada producto conserva la suya.
const TALLAS_IGUALES = {
  XS: ['xs', 'xch', 'ech', 'extra chica', 'extra chico', 'extra small'],
  CH: ['ch', 's', 'chica', 'chico', 'small'],
  M: ['m', 'med', 'mediana', 'mediano', 'medium'],
  G: ['g', 'l', 'gde', 'grande', 'large'],
  XG: ['xg', 'xl', 'eg', 'extra grande', 'x grande', 'extra large'],
  '2XL': ['2xl', 'xxl', '2xg', 'xxg', '2eg', 'doble extra grande', 'doble xl', 'extra extra grande'],
  '3XL': ['3xl', 'xxxl', '3xg', 'xxxg', 'triple extra grande', 'triple xl'],
  '4XL': ['4xl', 'xxxxl', '4xg'],
  Unitalla: ['u', 'uni', 'unitalla', 'unica', 'talla unica', 'one size', 'os']
};
const TALLA_DE = new Map(Object.entries(TALLAS_IGUALES).flatMap(([k, l]) => l.map(x => [x, k])));
const TALLA_TXT = { CH: 'CH / S', G: 'G / L', XG: 'XG / XL', '2XL': '2XL / XXL' };
function tallaBase(t) {
  const n = norm(t).trim().replace(/[.\-_]+$/, '').replace(/\s+/g, ' '), num = n.match(/^(\d{1,2}(?:[.,]\d)?)\s*(?:cm)?$/);
  return num ? String(Number(num[1].replace(',', '.'))) : TALLA_DE.get(n) || TALLA_DE.get(n.replace(/[\s-]/g, '')) || String(t).trim();
}
// Separa lo buscado en palabras; "extra grande" cuenta como una sola talla.
const FRASES = [...TALLA_DE.keys()].filter(x => x.includes(' ')).sort((a, b) => b.length - a.length);
function palabras(q) {
  let n = ' ' + norm(q).trim().replace(/\s+/g, ' ') + ' ';
  for (const f of FRASES) n = n.split(` ${f} `).join(` ${f.replace(/ /g, '_')} `);
  return n.trim().split(' ').filter(Boolean).map(w => { const t = w.replace(/_/g, ' '); return { t, talla: TALLA_DE.get(t) || (/^\d{2}([.,]5)?$/.test(t) ? tallaBase(t) : '') }; });
}
// Números de menor a mayor, luego letras en su orden, luego lo demás.
function ordenTallas(ts) {
  const k = t => { const i = LETRAS.indexOf(t); if (i >= 0) return [1, i]; const n = parseFloat(t); return !isNaN(n) && /^\d/.test(t) ? [0, n] : [2, 0]; };
  return ts.sort((a, b) => { const x = k(a), y = k(b); return x[0] - y[0] || x[1] - y[1] || a.localeCompare(b); });
}
const MARCAS_TENIS = ['Nike', 'Jordan', 'Adidas', 'New Balance', 'On Cloud', 'Louis Vuitton', 'Christian Louboutin', 'Converse'];
// Marca de un tenis para el filtro: Jordan va aparte de Nike; reconoce también por el nombre del modelo.
function marcaTenis(p) {
  const n = norm(p.nombre || ''), m = norm(p.marca || '');
  if (n.includes('jordan') || m === 'jordan') return 'Jordan';
  if (m.includes('louis') || n.includes('louis vuitton') || /^lv\b/.test(n)) return 'Louis Vuitton';
  if (m.includes('louboutin') || n.includes('louboutin')) return 'Christian Louboutin';
  if (m === 'on' || m.includes('on cloud') || m === 'oncloud' || /\bon cloud\b/.test(n)) return 'On Cloud';
  if (m.includes('new balance') || n.includes('new balance') || /^nb\b/.test(n)) return 'New Balance';
  if (m.includes('converse') || n.includes('converse') || n.includes('chuck')) return 'Converse';
  if (m.includes('adidas') || /adidas|samba|superstar|campus|gazelle|sply|yeezy/.test(n)) return 'Adidas';
  if (m.includes('nike') || /nike|air force|air max|vapormax|shox|dunk|\bfree\b/.test(n)) return 'Nike';
  return p.marca || '';
}
/* ---------- marca y color: se escriben libre, aquí se agrupan para poder filtrar ---------- */
const MARCAS = [['Jordan', /\bjordan\b/], ['Louis Vuitton', /\blouis\b|vuitton|\blv\b/], ['Christian Louboutin', /louboutin/], ['On Cloud', /\bon ?cloud\b/], ['New Balance', /new balance|\bnb\b/], ['Converse', /converse/],
  ['Adidas', /adidas/], ['Nike', /\bnike\b/], ['Puma', /\bpuma\b/], ['Under Armour', /under ?armou?r/], ['Tommy Hilfiger', /\btommy\b|hilfiger/], ['Calvin Klein', /calvin|\bck\b/], ['Lacoste', /lacoste/], ["Levi's", /\blevi'?s?\b/],
  ['Gucci', /gucci/], ['Balenciaga', /balenciaga/], ['The North Face', /north face/], ['Hugo Boss', /hugo boss|^boss$|^hugo$/], ['Ralph Lauren', /ralph|lauren/], ['New Era', /new era/], ['Essentials', /\bessentials\b|fear of god/], ['Off-White', /^off.?white$/],
  ['Reebok', /reebok/], ['Vans', /\bvans\b/], ['Fila', /\bfila\b/], ['Champion', /\bchampion\b/], ['Lululemon', /lululemon/], ['Carhartt', /carhartt?/], ['Dior', /\bdior\b/], ['Prada', /\bprada\b/], ['Versace', /versace/], ['Burberry', /burberry/], ['Moncler', /moncler/], ['Amiri', /\bamiri\b/]];
const marcaEn = t => { const n = norm(t).trim(); const m = n === 'on' ? ['On Cloud'] : n && MARCAS.find(([, re]) => re.test(n)); return m ? m[0] : ''; };
// "nike", "NIKE" y "Nike " son la misma; una marca que no está en la lista se queda como la escribieron, con mayúscula inicial.
const marcaBien = t => marcaEn(t) || String(t || '').trim().split(/\s+/).filter(Boolean).map(w => (w.length > 3 && w === w.toUpperCase() ? w.toLowerCase() : w)).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
function marcaDe(p) {
  if (p.cat === 'Tenis') return marcaBien(marcaTenis(p));
  if (/\bjordan\b/.test(norm(p.nombre))) return 'Jordan';
  return marcaBien(p.marca) || marcaEn(p.nombre);
}
const COLORES = [['Negro', '#111', /\bnegr[oa]s?\b|\bblack\b/], ['Blanco', '#fff', /\bblanc[oa]s?\b|\bwhite\b/], ['Gris', '#8d9299', /\bgris(es)?\b|\bgr[ea]y\b|\bplomo\b|\boxford\b/], ['Azul', '#2f6fe4', /\bazul(es)?\b|\bblue\b|\bmarino\b|\bceleste\b|\bnavy\b/],
  ['Rojo', '#e02b2b', /\broj[oa]s?\b|\bred\b/], ['Vino', '#7a1230', /\bvino\b|\bguinda\b|\btinto\b|\bborgona\b/], ['Rosa', '#ff8fb8', /\brosas?\b|\bpink\b|\bfi?ucsia\b|\brosita\b/], ['Morado', '#7d45c9', /\bmorad[oa]s?\b|\blila\b|\bpurpura\b|\bvioleta\b/],
  ['Verde', '#2e9e55', /\bverdes?\b|\bgreen\b|\bolivo\b|\bmilitar\b/], ['Amarillo', '#ffd21f', /\bamarill[oa]s?\b|\byellow\b|\bmostaza\b/], ['Naranja', '#ff8a2b', /\bnaranjas?\b|\borange\b/], ['Café', '#7b4a2a', /\bcafes?\b|\bmarron\b|\bbrown\b|\bchocolate\b/],
  ['Beige', '#dcc9a3', /\bbeige\b|\bcremas?\b|\bhueso\b|\barena\b|\bcamel\b|\bkhaki\b|\bcaqui\b/], ['Dorado', '#c9a227', /\bdorad[oa]s?\b|\bgold\b/], ['Plateado', '#c3c8ce', /\bplatead[oa]s?\b|\bplata\b|\bsilver\b/],
  ['Multicolor', 'conic-gradient(#e02b2b,#ffd21f,#2e9e55,#2f6fe4,#7d45c9,#e02b2b)', /\bmulti ?color(es)?\b|\bcolores\b/]];
const coloresEn = t => { const n = norm(t); return COLORES.filter(([, , re]) => re.test(n)).map(c => c[0]); };
const partesColor = t => String(t || '').split(/\s*[\/,+&]\s*|\s+(?:y|con)\s+/i).map(x => x.trim()).filter(Boolean);
// Un producto "negro con blanco" sale en los dos. Si no tiene color escrito, se busca en el nombre.
function coloresDe(p) {
  const c = String(p.color || '').trim(); if (!c) return coloresEn(p.nombre);
  const l = coloresEn(c); return l.length ? l : [c[0].toUpperCase() + c.slice(1).toLowerCase()];
}
const punto = c => { const x = COLORES.find(k => k[0] === c); return x ? `<i class="dot" style="background:${x[1]}"></i>` : ''; };
// Lo que quedó en Otros pero por su nombre es otra cosa, se muestra en su categoría (se guarda así al editarlo).
function acomodar(p) {
  if (p.cat !== 'Otros') return p;
  const n = norm(p.nombre), c = /\bconjuntos?\b/.test(n) ? 'Conjuntos' : /\bchamarras?\b/.test(n) ? 'Chamarras' : /\bsudaderas?\b|\bhoodies?\b/.test(n) ? 'Sudaderas' : '';
  return c ? { ...p, cat: c, deOtros: true } : p;
}
/* ---------- tallas de tenis: EU ↔ cm (la talla mexicana es en cm) ---------- */
// Se guardan siempre en cm; la EU solo se muestra. Salen de la guía de tallas de cada marca (el cm que viene en la caja).
// On y los números chicos de adidas y New Balance se completan con sus guías de mujer y de niño.
const EU_CM = {
  Nike: { 20: '32', 20.5: '33', 21: '33.5', 21.5: '34', 22: '35', 22.5: '35.5', 23: '36', 23.5: '36.5 / 37.5', 24: '38 / 38.5', 24.5: '39', 25: '40', 25.5: '40.5', 26: '41', 26.5: '42', 27: '42.5', 27.5: '43', 28: '44', 28.5: '44.5', 29: '45', 29.5: '45.5', 30: '46' },
  Adidas: { 20: '33', 20.5: '33.5', 21: '34', 21.5: '35', 22: '36', 22.5: '36 ⅔', 23: '37 ⅓', 23.5: '38', 24: '38 ⅔', 24.5: '39 ⅓', 25: '40', 25.5: '40 ⅔', 26: '41 ⅓', 26.5: '42', 27: '42 ⅔', 27.5: '43 ⅓', 28: '44', 28.5: '44 ⅔', 29: '45 ⅓', 29.5: '46', 30: '46 ⅔' },
  'New Balance': { 20: '33', 20.5: '34', 21: '35', 21.5: '35.5', 22: '36', 22.5: '37', 23: '37.5', 23.5: '38', 24: '38.5', 24.5: '39.5', 25: '40', 25.5: '40.5', 26: '41.5', 26.5: '42', 27: '42.5', 27.5: '43', 28: '44', 28.5: '44.5', 29: '45', 29.5: '45.5', 30: '46.5' },
  Converse: { 22: '35', 22.5: '36', 23: '36.5', 23.5: '37', 24: '37.5', 24.5: '38 / 39', 25: '39.5', 25.5: '40', 26: '41', 26.5: '41.5', 27: '42', 27.5: '42.5', 28: '43', 28.5: '44', 29: '44.5', 29.5: '45', 30: '46' },
  'On Cloud': { 22: '36', 22.5: '36.5', 23: '37', 23.5: '37.5', 24: '38', 24.5: '38.5', 25: '40', 25.5: '40.5', 26: '41', 26.5: '42', 27: '42.5', 27.5: '43', 28: '44', 28.5: '44.5', 29: '45', 29.5: '46', 30: '47' }
};
// Marcas sin guía propia (Louis Vuitton, Louboutin, otras): se usa la de Nike y se marca como aproximada (≈).
const tablaEU = marca => { const m = marca === 'Jordan' ? 'Nike' : marca; return EU_CM[m] ? { t: EU_CM[m], aprox: false } : { t: EU_CM.Nike, aprox: true }; };
const euNum = x => { const m = String(x).trim().replace(',', '.').replace('⅓', ' 1/3').replace('⅔', ' 2/3').match(/^(?:eu\s*)?(\d{2}(?:\.\d+)?)(?:\s+([12])\/3)?$/i); return m ? Number(m[1]) + (m[2] ? m[2] / 3 : 0) : NaN; };
const esEU = t => euNum(t) >= 31.5; // arriba de 31.5 ya no es talla en cm
// De EU a cm con la tabla de la marca ('' si esa talla no existe en la marca).
function euACm(txt, marca) {
  const n = euNum(txt); let mejor = '', dif = .2;
  for (const cm of Object.keys(tablaEU(marca).t).sort((a, b) => a - b)) for (const e of tablaEU(marca).t[cm].split(' / ')) { const d = Math.abs(euNum(e) - n); if (d < dif) { dif = d; mejor = cm; } }
  return mejor;
}
// Lo que acompaña a la talla escrita: unidad y equivalencia.
function euInfo(t, marca) {
  const { t: tb, aprox } = tablaEU(marca), ap = aprox ? '≈ ' : '';
  if (esEU(t)) { const cm = euACm(t, marca); return { u: 'EU', eq: cm ? `${ap}${cm} cm` : '' }; }
  const n = Number(String(t).trim().replace(',', '.')); if (!n) return { u: '', eq: '' };
  return { u: 'cm', eq: tb[n] ? `${ap}EU ${tb[n]}` : '' };
}
const TABLAS_EU = [['Nike', 'Nike / Jordan'], ['Adidas', 'Adidas'], ['New Balance', 'New Balance'], ['Converse', 'Converse'], ['On Cloud', 'On Cloud'], ['', 'Otras']];
function tablaEUHTML(marca) {
  const { t, aprox } = tablaEU(marca);
  return `${aprox ? '<p class="mute">Aproximada: esta marca no tiene guía aquí. Revisa la etiqueta.</p>' : ''}
  <table class="teu"><thead><tr><th>Europea</th><th>Mexicana</th></tr></thead><tbody>${Object.keys(t).sort((a, b) => a - b).map(cm => `<tr><td>EU ${t[cm]}</td><td>${cm} cm</td></tr>`).join('')}</tbody></table>`;
}
function sheetTallasEU(marca = 'Nike') {
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Tallas EU a cm</h2>
    <div class="chips wrap" id="teum" role="group" aria-label="Marca">${TABLAS_EU.map(([m, n]) => `<button type="button" class="chip sm${m === marca ? ' on' : ''}" data-m="${m}">${n}</button>`).join('')}</div>
    <div id="teub">${tablaEUHTML(marca)}</div>`, body => {
    body.querySelector('#teum').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; body.querySelectorAll('#teum .chip').forEach(x => x.classList.toggle('on', x === b)); body.querySelector('#teub').innerHTML = tablaEUHTML(b.dataset.m); };
  });
}
// Tallas base + cualquier talla nueva que ya tenga un producto de esa categoría (así una talla agregada sale en todos lados).
function presetDe(key) {
  const base = PRESETS[key] || [];
  const extra = new Set();
  for (const p of S.productos.values()) if (PRESET_DE_CAT[p.cat] === key) for (const t of tallasDe(p)) if (t && !base.includes(t)) extra.add(t);
  const ex = [...extra];
  if (key === 'Tenis' || key === 'Pantalones') return [...base, ...ex].sort((a, b) => (parseFloat(a) || 999) - (parseFloat(b) || 999) || a.localeCompare(b));
  return [...base, ...ex];
}
const CAT1 = { Tenis: 'Tenis', Chamarras: 'Chamarra', Sudaderas: 'Sudadera', Conjuntos: 'Conjunto', Gorras: 'Gorra', Playeras: 'Playera', Pantalones: 'Pantalón', Calcetas: 'Calcetas', Otros: 'Otro' };
const PROMOS_INI = [
  { id: 'p1', nombre: 'Tenis + Chamarra', precio: 1200, partes: ['Tenis', 'Chamarras'], activa: true },
  { id: 'p2', nombre: 'Tenis + Calcetas', precio: 1099, partes: ['Tenis', 'Calcetas'], activa: true },
  { id: 'p3', nombre: 'Tenis + Pantalón', precio: 1300, partes: ['Tenis', 'Pantalones'], activa: true }
];
const promoNombre = partes => partes.map(c => CAT1[c] || c).join(' + ');
const hoyStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fechaTxt = v => { const d = store.toDate(v); if (!d) return ''; return d.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
const horaTxt = v => { const d = store.toDate(v); return d ? d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }) : ''; };
const diaTxt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); };
const plural = (cat, n) => `${n} ${(PLURAL[cat] || PLURAL.Otros)[n === 1 ? 0 : 1]}`;

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ============ estado ============ */
const S = {
  tabs: [], scrolls: {}, hojas: [], nav: { h: 0, yendo: false, t: 0 }, // ver “retroceder”
  user: null, who: '', rol: '',
  productos: new Map(), pedidos: [], surtir: [], chat: [], ventas: [], apartados: [], ntfy: null, promos: [], avisosUrl: '', draft: '', soloAbiertos: false,
  dia: hoyStr(), tab: 'hoy', cat: 'Todo', q: '', pedEst: 'pendiente', surEst: 'pendiente',
  ready: { productos: false, pedidos: false, surtir: false, chat: false },
  unsubs: [], ventasUnsub: null
};
const can = {
  editar: () => S.rol === 'admin',
  vender: () => S.rol === 'admin' || S.rol === 'vendedor',
  crear: () => S.rol === 'admin' || S.rol === 'vendedor',
  avanzar: () => true,
  borrar: () => S.rol === 'admin'
};

/* ============ notificaciones (ntfy) ============ */
async function avisar(para, titulo, mensaje, tags = 'shopping_cart', tab = '') {
  if (!S.ntfy || !S.avisosUrl) return;
  const topics = [...new Set(para)].filter(u => u && u !== S.who && S.ntfy[u]).map(u => S.ntfy[u]);
  if (topics.length) enviarAviso(topics, titulo, mensaje, tags, tab).catch(e => console.warn('avisos', e));
}
// ntfy.sh ya no acepta avisos mandados desde páginas web: pasan por nuestro servidor (Cloudflare Worker).
async function enviarAviso(topics, title, message, tags, tab) {
  const r = await fetch(S.avisosUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topics, title, message, tags, tab }) });
  if (!r.ok) throw new Error('servidor ' + r.status);
}
function randTopic(u) {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return 'tbapaseo-' + u + '-' + [...a].map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 18);
}

/* ============ login ============ */
store.onUser(async u => {
  S.unsubs.forEach(f => f()); S.unsubs = []; if (S.ventasUnsub) { S.ventasUnsub(); S.ventasUnsub = null; }
  // Al cambiar de usuario no debe quedar nada del anterior: ni ventanas abiertas ni datos.
  closeSheet();
  Object.assign(S, { productos: new Map(), pedidos: [], surtir: [], chat: [], ventas: [], apartados: [], promos: [], ntfy: null, avisosUrl: '', draft: '', soloAbiertos: false,
    q: '', soloAgot: false, cat: 'Todo', corte: '', marca: '', color: '', talla: '', ready: { productos: false, pedidos: false, surtir: false, chat: false } });
  if (!u) { S.user = null; S.vista = null; try { sessionStorage.removeItem('tb-vista'); } catch { /* nada */ } showLogin(); return; }
  const who = (u.email || '').split('@')[0];
  if (!USERS[who]) { await store.logout(); showLogin('Este usuario no tiene acceso a la app.'); return; }
  S.user = u; S.who = who; S.realRol = USERS[who];
  let v = null; try { v = S.realRol === 'admin' ? sessionStorage.getItem('tb-vista') : null; } catch { /* nada */ }
  $('login').hidden = true; $('app').hidden = false;
  aplicarVista(v);
  startData();
  go(location.hash.slice(1));
});

function showLogin(msg) {
  $('app').hidden = true; $('login').hidden = false;
  $('l-msg').textContent = msg || '';
  $('l-user').focus();
}
$('l-form').onsubmit = async e => {
  e.preventDefault();
  const u = norm($('l-user').value.trim()).replace(/\s+/g, '').replace(/@.*$/, ''); // si escriben el correo completo, se usa solo el usuario
  const p = $('l-pass').value.trim(); // al copiar y pegar a veces se cuela un espacio
  if (!USERS[u] || !p) { $('l-msg').textContent = 'Usuario o contraseña incorrectos.'; return; }
  $('l-btn').disabled = true; $('l-msg').textContent = 'Entrando…';
  try { await store.login(`${u}@${DOM}`, p); $('l-pass').value = ''; }
  catch (err) {
    const c = err.code || '';
    $('l-msg').textContent = c.includes('network') ? 'Sin internet. Conéctate para entrar la primera vez.'
      : c.includes('too-many') ? 'Demasiados intentos. Espera un momento.'
      : 'Usuario o contraseña incorrectos.';
  } finally { $('l-btn').disabled = false; }
};

/* ============ datos en vivo ============ */
function startData() {
  let first = { pedidos: true, surtir: true };
  S.unsubs.push(store.watch('productos', list => {
    S.productos = new Map(list.map(p => [p.id, acomodar(p)])); S.ready.productos = true; render();
    migrarTallasChamarras();
  }));
  S.unsubs.push(store.watch('pedidos', (list, changes) => {
    S.pedidos = list; S.ready.pedidos = true;
    if (!first.pedidos) changes.filter(c => c.type === 'added' && c.data.creadoPor !== S.who).forEach(c => toast('Pedido nuevo de ' + (NOMBRE[c.data.creadoPor] || '') ));
    first.pedidos = false; render();
  }));
  S.unsubs.push(store.watch('surtir', (list, changes) => {
    S.surtir = list; S.ready.surtir = true;
    if (!first.surtir) changes.filter(c => c.type === 'added' && c.data.creadoPor !== S.who).forEach(c => toast('Reabastecer: ' + (c.data.nombre || '')));
    first.surtir = false; render();
  }));
  let firstChat = true;
  S.unsubs.push(store.watch('chat', (list, changes) => {
    S.chat = list; S.ready.chat = true;
    if (!firstChat && S.tab !== 'surtir') changes.filter(c => c.type === 'added' && c.data.de !== S.who && c.data.tipo === 'msg')
      .forEach(c => toast(`💬 ${NOMBRE[c.data.de] || ''}: ${String(c.data.texto || '').slice(0, 60)}`));
    firstChat = false; render();
  }));
  S.unsubs.push(store.watch('apartados', list => { S.apartados = list; if (S.tab === 'pedidos' || S.tab === 'hoy') render(); }));
  S.unsubs.push(store.watch('config', list => {
    const n = list.find(x => x.id === 'ntfy');
    S.ntfy = n || null;
    const av = list.find(x => x.id === 'avisos');
    S.avisosUrl = av && /^https:\/\/[^\s]+$/.test(av.url || '') ? av.url : '';
    const pr = list.find(x => x.id === 'promos');
    S.promos = pr && Array.isArray(pr.lista) ? pr.lista : [];
    if (!pr && S.realRol === 'admin') store.set('config', 'promos', { lista: PROMOS_INI }).catch(console.error);
    if (!n && S.realRol === 'admin') {
      store.set('config', 'ntfy', { jero: randTopic('jero'), kilan: randTopic('kilan'), daniel: randTopic('daniel') }).catch(console.error);
    }
    if (S.tab === 'mas') render();
    if (typeof S.onPromos === 'function') S.onPromos();
  }));
  watchVentas();
}
function watchVentas() {
  if (S.ventasUnsub) S.ventasUnsub();
  S.ventas = [];
  S.ventasUnsub = store.watch('ventas', list => { S.ventas = list; if (S.tab === 'hoy') render(); }, ['dia', '==', S.dia]);
}

/* ============ navegación ============ */
/* ---------- vistas: cada rol ve sus pestañas; Jero puede ver como Kilan o Daniel ---------- */
function aplicarVista(v) {
  S.vista = S.realRol === 'admin' && (v === 'vendedor' || v === 'jefe') ? v : null;
  try { if (S.realRol === 'admin') { if (S.vista) sessionStorage.setItem('tb-vista', S.vista); else sessionStorage.removeItem('tb-vista'); } } catch { /* nada */ }
  S.rol = S.vista || S.realRol;
  S.tabs = []; S.scrolls = {}; S.pedEst = 'pendiente';
  document.body.dataset.rol = S.rol;
  document.body.classList.toggle('previa', !!S.vista);
  const tabs = TABS[S.rol];
  const nav = document.querySelector('nav.bottom');
  nav.style.setProperty('--ntabs', tabs.length);
  nav.querySelectorAll('button').forEach(b => { const i = tabs.indexOf(b.dataset.tab); b.hidden = i < 0; b.style.order = i; });
  const cu = $('cuenta'); cu.hidden = tabs.includes('mas');
  const vb = $('vistabar'); vb.hidden = !S.vista;
  if (S.vista) vb.innerHTML = `👁 ${S.vista === 'jefe' ? 'Daniel' : 'Kilan'} · <b>Volver</b>`;
}
function cambiarVista(v) { aplicarVista(v); closeSheet(); go(''); toast(S.vista ? `Viendo como ${S.vista === 'jefe' ? 'Daniel' : 'Kilan'}` : 'Tu vista'); }
function sheetCuenta() { openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button><div class="cuenta-body">${viewMas()}</div>`); }
// Las chamarras traían S-M-L-XL vacías; se pasan a CH, M, G, XG, 2XL (cada producto una sola vez).
function migrarTallasChamarras() {
  if (S.realRol !== 'admin') return;
  S.migrados ||= new Set();
  const ops = [...S.productos.values()].filter(p => !S.migrados.has(p.id) && p.cat === 'Chamarras' && !p.deOtros && [...tallasDe(p)].sort().join(',') === 'L,M,S,XL' && stockTotal(p) === 0)
    .map(p => { S.migrados.add(p.id); return { op: 'update', path: 'productos', id: p.id, fields: [['tallas', PRESETS.Chamarras], ['stock', {}], ['actualizado', NOW]] }; });
  if (ops.length) store.batch(ops).catch(console.error);
}
/* ---------- limpiar (solo Jero) ---------- */
async function borrarEn(path, ids) {
  for (let i = 0; i < ids.length; i += 400) await store.batch(ids.slice(i, i + 400).map(id => ({ op: 'delete', path, id })));
}
async function limpiar(q) {
  try {
    if (q === 'pedidos') {
      const n = S.pedidos.length + S.apartados.length;
      if (!n) return toast('No hay pedidos ni apartados');
      if (!confirm(`¿Borrar todos los pedidos y apartados (${n})? No se puede deshacer y no regresa piezas al stock.`)) return;
      await borrarEn('pedidos', S.pedidos.map(x => x.id)); await borrarEn('apartados', S.apartados.map(x => x.id)); toast('Pedidos y apartados borrados');
    } else if (q === 'chat') {
      const n = S.chat.length + S.surtir.length;
      if (!n) return toast('El chat ya está vacío');
      if (!confirm(`¿Borrar todo el chat? No se puede deshacer.`)) return;
      await borrarEn('chat', S.chat.map(x => x.id)); await borrarEn('surtir', S.surtir.map(x => x.id)); toast('Chat borrado');
    } else if (q === 'ventas') {
      const vs = await store.all('ventas');
      if (!vs.length) return toast('No hay ventas');
      if (!confirm(`¿Borrar ${vs.length === 1 ? 'la venta' : `las ${vs.length} ventas`}? No se puede deshacer y no regresa piezas al stock.`)) return;
      await borrarEn('ventas', vs.map(x => x.id)); toast('Ventas borradas');
    } else if (q === 'categoria') {
      const cats = CATS.map(c => [c, [...S.productos.values()].filter(p => p.cat === c)]).filter(([, l]) => l.length);
      if (!cats.length) return toast('No hay productos');
      openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button>
        <h2 class="t2">Borrar categoría</h2>
        <div class="list">${cats.map(([c, l]) => `<button class="btn ghost wide" data-bc="${c}">${esc(c)} (${l.length})</button>`).join('')}</div>`, body => {
        body.querySelector('.list').onclick = async e => {
          const b = e.target.closest('[data-bc]'); if (!b) return;
          const c = b.dataset.bc, ids = [...S.productos.values()].filter(p => p.cat === c).map(p => p.id);
          if (!confirm(`¿Borrar los ${ids.length} productos de ${c}? No se puede deshacer.`)) return;
          closeSheet();
          try { await borrarEn('productos', ids); toast(`${c}: ${ids.length} productos borrados`); } catch (err) { toast('No se pudo: ' + (err.message || err)); }
        };
      });
      return;
    } else if (q === 'stock') {
      const ps = [...S.productos.values()];
      if (!confirm(`¿Poner en 0 el stock de los ${ps.length} productos? Se quedan sus tallas.`)) return;
      const ops = ps.map(p => ({ op: 'update', path: 'productos', id: p.id, fields: [['stock', Object.fromEntries(tallasDe(p).map(t => [t, 0]))], ['tachado', false], ['tachadoPor', ''], ['actualizado', NOW]] }));
      for (let i = 0; i < ops.length; i += 400) await store.batch(ops.slice(i, i + 400));
      toast('Stock en cero');
    }
    render();
  } catch (err) { toast('No se pudo: ' + (err.message || err)); }
}
function go(tab, y = 0) {
  const base = TABS[S.rol][0];
  if (!TABS[S.rol].includes(tab)) tab = base;
  S.scrolls[S.tab] = window.scrollY;
  S.tabs = tab === base ? [base] : [base, ...S.tabs.filter(t => t !== tab && t !== base), tab];
  S.tab = tab;
  if (location.hash.slice(1) !== tab) history.replaceState({ n: S.nav.h }, '', '#' + tab);
  document.querySelectorAll('nav.bottom button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  window.scrollTo(0, 0);
  render();
  if (y) window.scrollTo(0, y);
  if (tab === 'surtir') requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
document.querySelectorAll('nav.bottom button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('cuenta').onclick = sheetCuenta;
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (S.user && t && t !== S.tab) go(t); });

/* ---------- retroceder: el gesto o botón de atrás del teléfono regresa un paso en vez de salirse ---------- */
// Lista de lo que hay abierto, de lo primero a lo último. Atrás deshace el último; con la lista vacía, sale de la app.
function pasosAtras() {
  if (!S.user) return [];
  const out = [];
  const filtros = {
    hoy: () => { if (S.dia !== hoyStr()) out.push(() => { S.dia = hoyStr(); watchVentas(); render(); }); },
    stock: () => {
      if (S.soloAgot) out.push(() => { S.soloAgot = false; render(); });
      if (S.cat !== 'Todo') out.push(() => { Object.assign(S, { cat: 'Todo', corte: '', marca: '', color: '', talla: '' }); render(); });
      for (const f of Object.keys(FILTROS)) if (S[f]) out.push(() => { S[f] = ''; render(); });
      if (S.q) out.push(() => { S.q = ''; render(); });
    },
    pedidos: () => { if (S.pedEst !== 'pendiente') out.push(() => { S.pedEst = 'pendiente'; render(); }); }
  };
  S.tabs.forEach((t, i) => {
    if (i) out.push(() => { const a = S.tabs[S.tabs.length - 2]; S.tabs.pop(); go(a, S.scrolls[a] || 0); });
    if (filtros[t]) filtros[t]();
  });
  if (document.querySelector('.msg.sel')) out.push(() => document.querySelectorAll('.msg.sel').forEach(x => x.classList.remove('sel')));
  S.hojas.forEach((h, i) => {
    out.push(cerrarHoja);
    if (i < S.hojas.length - 1) return;
    // Dentro de la ventana de encima: prenda elegida y pasos de una promoción.
    const b = $('sheet-body'), pf = b.querySelector('#pf');
    const elegidos = de => [...b.querySelectorAll('.picker[data-tocado]')].filter(x => !!x.closest('#pf') === de && !x.querySelector('.picked').hidden).forEach(x => out.push(() => x.querySelector('.chg').click()));
    elegidos(false);
    for (let k = pf && !pf.hidden ? Number(pf.dataset.paso) || 0 : 0; k > 0; k--) out.push(() => pf.atras());
    elegidos(true);
  });
  if (!$('zoom').hidden) out.push(cerrarZoom);
  return out;
}
// Cierra solo la ventana de encima; si se abrió desde otra, regresa a esa tal como estaba.
function cerrarHoja() {
  const h = S.hojas[S.hojas.length - 1]; if (!h) return;
  if ((h.sucia || $('sheet-body').querySelector('#cart .citem')) && !confirm('¿Salir sin guardar?')) return;
  if (S.hojas.length < 2) { closeSheet(); return; }
  S.hojas.pop();
  const prev = S.hojas[S.hojas.length - 1], b = $('sheet-body');
  b.replaceChildren(...prev.nodos); prev.nodos = null; b.scrollTop = prev.y;
}
// El historial del teléfono lleva un paso por cada cosa abierta, más uno de reserva por si se cancela “¿Salir sin guardar?”.
function sincronizarAtras() { clearTimeout(S.nav.t); S.nav.t = setTimeout(ajustarAtras, 0); }
function ajustarAtras() {
  const N = S.nav; if (N.yendo) return;
  const d = pasosAtras().length, meta = d ? d + 1 : 0;
  if (N.h > meta) {
    N.yendo = true; history.go(meta - N.h);
    setTimeout(() => { if (N.yendo) { N.yendo = false; sincronizarAtras(); } }, 700);
  } else if (N.h < meta && (!navigator.userActivation || navigator.userActivation.isActive)) {
    // Chrome ignora los pasos creados sin un toque; si no lo hay, se agregan en el siguiente.
    while (N.h < meta) history.pushState({ n: ++N.h }, '');
  }
}
window.addEventListener('popstate', e => {
  const N = S.nav, n = e.state && typeof e.state.n === 'number' ? e.state.n : null;
  if (n === null) { N.h++; history.replaceState({ n: N.h }, ''); return; } // enlace o aviso que cambió la dirección
  const atras = !N.yendo && n < N.h;
  N.h = n; N.yendo = false;
  if (atras) { const p = pasosAtras(); if (p.length) p[p.length - 1](); }
  if (S.user) history.replaceState({ n }, '', '#' + S.tab);
  sincronizarAtras();
});
S.nav.h = history.state && typeof history.state.n === 'number' ? history.state.n : 0;
history.replaceState({ n: S.nav.h }, '');
document.addEventListener('click', sincronizarAtras, true);
// Se marca lo que ya tiene datos escritos, para preguntar antes de perderlos.
const ensuciar = e => { const h = S.hojas[S.hojas.length - 1]; if (h && !e.target.classList.contains('search')) h.sucia = true; };
$('sheet-body').addEventListener('input', ensuciar);
$('sheet-body').addEventListener('click', e => { if (e.target.closest('.qty button, .stepper button')) ensuciar(e); });

/* ---------- teclado: que al abrirlo o quitarlo no se mueva la pantalla ---------- */
const escribible = el => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|date)$/.test(el.type)));
{
  const vv = window.visualViewport, raiz = document.documentElement;
  let ancho = 0, altoV = 0, altoL = 0, abierto = false, foco = 0, t = 0;
  document.addEventListener('focusin', () => { foco = Date.now(); });
  const cerrado = () => {
    if (abierto) return;
    const el = document.activeElement;
    // Con el teclado ya quitado el campo seguía activo, y el siguiente toque movía la pantalla.
    if (escribible(el) && Date.now() - foco > 500) el.blur();
    if (S.hojas.length && Math.abs(window.scrollY - S.hojas[0].fondo) > 1) window.scrollTo(0, S.hojas[0].fondo);
  };
  const medir = () => {
    const h = vv.height * vv.scale, l = raiz.clientHeight;
    if (window.innerWidth !== ancho) { ancho = window.innerWidth; altoV = altoL = 0; }
    altoV = Math.max(altoV, h); altoL = Math.max(altoL, l);
    const ya = altoV - h > 120 && (abierto || escribible(document.activeElement));
    document.body.classList.toggle('kb', ya && altoL - l > 120);
    if (ya === abierto) return;
    abierto = ya; clearTimeout(t);
    if (!ya) t = setTimeout(cerrado, 150);
    else if (S.tab === 'surtir' && document.activeElement === $('cmsg') && window.scrollY + l + 520 >= document.body.scrollHeight) window.scrollTo(0, document.body.scrollHeight);
  };
  if (vv) { vv.addEventListener('resize', medir); medir(); }
}

function render() {
  if (!S.user) return;
  const pendP = S.pedidos.filter(p => p.estado === 'pendiente').length;
  const pendS = S.surtir.filter(p => p.estado === 'pendiente').length;
  if (S.tab === 'surtir') marcarVisto();
  setBadge('b-pedidos', pendP); setBadge('b-surtir', pendS + sinLeer());
  const v = $('view');
  const ci = $('cmsg'), hadFocus = ci && document.activeElement === ci;
  // Al redibujar se conserva dónde estabas: posición, filas de filtros y el buscador si estás escribiendo.
  const misma = v.dataset.tab === S.tab, y = window.scrollY, qa = $('q'), qf = misma && qa && document.activeElement === qa ? [qa.selectionStart, qa.selectionEnd] : null;
  const fila = x => x.id || (x.getAttribute('aria-label') || '') + S.cat, filas = {};
  if (misma) v.querySelectorAll('.chips.scroll').forEach(x => { filas[x.id || (x.getAttribute('aria-label') || '') + v.dataset.cat] = x.scrollLeft; });
  v.dataset.tab = S.tab; v.dataset.cat = S.cat;
  const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 220;
  if (S.tab === 'hoy') v.innerHTML = viewHoy();
  else if (S.tab === 'stock') v.innerHTML = viewStock();
  else if (S.tab === 'pedidos') v.innerHTML = viewPedidos();
  else if (S.tab === 'surtir') v.innerHTML = viewSurtir();
  else v.innerHTML = viewMas();
  bindView();
  v.querySelectorAll('.chips.scroll').forEach(x => { if (filas[fila(x)]) x.scrollLeft = filas[fila(x)]; });
  if (qf && $('q')) { $('q').focus({ preventScroll: true }); $('q').setSelectionRange(...qf); }
  if (misma && S.tab !== 'surtir' && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  sincronizarAtras();
  if (S.tab === 'surtir') {
    const n = $('cmsg'); if (n && hadFocus) { n.focus({ preventScroll: true }); n.setSelectionRange(n.value.length, n.value.length); }
    if (nearBottom) window.scrollTo(0, document.body.scrollHeight);
  }
}
function setBadge(id, n) { const b = $(id); b.textContent = n; b.hidden = !n; }

/* ============ vista: HOY (ventas) ============ */
function viewHoy() {
  const vs = [...S.ventas].sort((a, b) => (store.toDate(b.fecha) || 0) - (store.toDate(a.fecha) || 0));
  let total = 0, deApartados = 0; const porCat = {}; const porVend = {}; let piezas = 0;
  for (const v of vs) {
    total += v.total || 0;
    porVend[v.vendedor] = (porVend[v.vendedor] || 0) + (v.total || 0);
    if (v.tipo === 'anticipo' || v.tipo === 'abono') { deApartados += v.total || 0; continue; }
    if (v.tipo === 'liquidacion') deApartados += v.total || 0;
    for (const it of v.items || []) { porCat[it.cat] = (porCat[it.cat] || 0) + it.cant; piezas += it.cant; }
  }
  const esHoy = S.dia === hoyStr();
  const resumen = CATS.filter(c => porCat[c]).map(c => `<span class="pill">${esc(plural(c, porCat[c]))}</span>`).join('') || '<span class="mute">Sin ventas todavía.</span>';
  const vend = Object.entries(porVend).map(([u, t]) => `<div class="row"><span>${esc(NOMBRE[u] || u)}</span><b>${money(t)}</b></div>`).join('');
  return `
  <div class="daynav">
    <button class="chip" data-act="dia" data-d="-1" aria-label="Día anterior">‹</button>
    <label class="dlabel"><span class="cap">${esc(esHoy ? 'Hoy' : diaTxt(S.dia))}</span><input type="date" id="dia" value="${S.dia}" max="${hoyStr()}" aria-label="Elegir día"></label>
    <button class="chip" data-act="dia" data-d="1" aria-label="Día siguiente" ${esHoy ? 'disabled' : ''}>›</button>
  </div>
  <div class="stats">
    <div class="stat glass"><small>Total vendido</small><strong>${money(total)}</strong>${deApartados ? `<small class="sub">${money(deApartados)} de apartados</small>` : ''}</div>
    <div class="stat glass"><small>Piezas</small><strong>${piezas}</strong></div>
  </div>
  ${can.vender() ? `<button class="btn big" data-act="venta">+ Venta</button>` : ''}
  ${vs.length ? `<section class="glass box"><h2>Lo que salió</h2><div class="pills">${resumen}</div></section>
  ${Object.keys(porVend).length > 1 ? `<section class="glass box"><h2>Por vendedor</h2>${vend}</section>` : ''}
  <div class="list">${vs.map(cardVenta).join('')}</div>` : '<p class="empty">Sin ventas.</p>'}`;
}
function cardVenta(v) {
  const row = (it, conPrecio) => `<div class="vitem">${thumb(S.productos.get(it.pid))}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b><small>${[it.talla ? 'Talla ' + esc(it.talla) : '', conPrecio ? `${it.cant} × ${money(it.precio)}` : ''].filter(Boolean).join(' · ')}</small></div></div>`;
  const seen = new Set();
  const items = (v.items || []).map(it => {
    if (!it.grp) return row(it, !v.tipo);
    if (seen.has(it.grp)) return '';
    seen.add(it.grp);
    const g = v.items.filter(x => x.grp === it.grp);
    return `<div class="vpromo"><div class="ptag"><b>🏷 ${esc(it.promo)}</b><b>${money(g.reduce((a, x) => a + x.precio * x.cant, 0))}</b></div>${g.map(x => row(x, false)).join('')}</div>`;
  }).join('');
  const ap = v.tipo && v.apartado ? ` data-act="verap" data-id="${esc(v.apartado)}"` : '';
  return `<article class="glass item${ap ? ' toca' : ''}"${ap}>
    <div class="ihead"><b class="amt">${money(v.total)}</b><span class="mute">${esc(horaTxt(v.fecha))} · ${esc(NOMBRE[v.vendedor] || v.vendedor)} · ${esc(v.pago || '')}</span></div>
    ${v.tipo ? `<${ap ? `button type="button"${ap}` : 'p'} class="aptag">${{ anticipo: '🔖 Anticipo de apartado', abono: '💵 Abono de apartado', liquidacion: '✅ Apartado liquidado' }[v.tipo] || ''}${v.cliente || v.tel ? ' · ' + esc(v.cliente || fmtTel(v.tel)) : ''}${ap ? ' <span aria-hidden="true">›</span></button>' : '</p>'}` : ''}
    ${items}
    ${v.nota ? `<p class="note">${esc(v.nota)}</p>` : ''}
    ${v.comprobante ? `<button class="btn ghost sm compbtn" data-act="vercomp" data-id="${esc(v.id)}">🧾 Ver comprobante</button>` : ''}
    ${can.borrar() ? `<div class="acts"><button class="btn danger sm" data-act="delventa" data-id="${esc(v.id)}">${v.tipo ? 'Borrar pago' : 'Cancelar venta'}</button></div>` : ''}
  </article>`;
}

/* ============ vista: STOCK ============ */
function stockTotal(p) { return Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0); }
function tallasDe(p) {
  const t = Array.isArray(p.tallas) ? p.tallas : [];
  const extra = Object.keys(p.stock || {}).filter(k => !t.includes(k));
  return [...t, ...extra];
}
const XMARK = '<svg class="xmark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M10 10L90 90M90 10L10 90"/></svg>';
function thumb(p, cls = 'th') {
  if (p && p.tachado) return `<span class="thx">${thumbRaw(p, cls)}${XMARK}</span>`;
  return thumbRaw(p, cls);
}
function thumbRaw(p, cls) {
  return p && p.img ? `<img class="${cls}" src="${esc(p.img)}" alt="" loading="lazy">` : `<span class="${cls} noimg" aria-hidden="true">👟</span>`;
}
/* código corto de cada producto: sale del id, así nunca cambia aunque se edite el producto */
const COD_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const _cods = new Map();
function codigo(p) {
  if (!p || !p.id) return '';
  if (_cods.has(p.id)) return _cods.get(p.id);
  let h = 2166136261; for (const c of String(p.id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h >>>= 0; let r = ''; for (let i = 0; i < 5; i++) { r += COD_CH[h % 32]; h = Math.floor(h / 32); }
  _cods.set(p.id, r); return r;
}
const codeTag = p => { const c = codigo(p); return c ? `<span class="pcode" role="button" tabindex="0" data-code="${c}" aria-label="Copiar código ${c}">${c}</span>` : ''; };
function matches(p, q) {
  if (!q) return true;
  const h = norm([p.nombre, marcaDe(p), p.marca, p.color, p.cat, p.corte, codigo(p)].join(' '));
  // Una talla en letras (S, CH, XL…) busca productos con piezas en esa talla; un número busca en el nombre o en la talla.
  const ts = tallasDe(p).filter(t => S.soloAgot || Number((p.stock || {})[t]) > 0).map(tallaBase), sueltas = h.split(' ');
  return palabras(q).every(({ t, talla }) => (talla && ts.includes(talla)) || (talla && !/^\d/.test(t) && !t.includes(' ') ? sueltas.includes(t) : h.includes(t)));
}
// Lo mismo que se ve en la tarjeta: sin piezas (Agotado) o tachado.
const esAgotado = p => !!p.tachado || stockTotal(p) === 0;
// Filtros de Stock. Cada uno dice qué valores tiene un producto; se combinan entre sí.
const SIN = '—';
const FILTROS = {
  marca: { t: 'Marca', todos: 'Todas', sin: 'Sin marca', de: p => [marcaDe(p) || SIN] },
  color: { t: 'Color', todos: 'Todos', sin: 'Sin color', de: p => { const c = coloresDe(p); return c.length ? c : [SIN]; } },
  talla: { t: 'Talla', todos: 'Todas', de: p => tallasDe(p).filter(t => Number((p.stock || {})[t]) > 0).map(tallaBase) },
  corte: { t: 'Corte', todos: 'Todos', sin: 'Sin corte', de: p => (p.cat === 'Pantalones' ? [p.corte || SIN] : []) }
};
const filtrosDe = () => Object.keys(FILTROS).filter(f => f !== 'corte' || S.cat === 'Pantalones');
const filtrados = (menos = '') => [...S.productos.values()].filter(p => (S.cat === 'Todo' || p.cat === S.cat) && (!S.soloAgot || esAgotado(p)) && Object.keys(FILTROS).every(f => f === menos || !S[f] || FILTROS[f].de(p).includes(S[f])) && matches(p, S.q));
// Valores de un filtro con cuántos productos hay de cada uno, según los demás filtros puestos.
function opcionesDe(f) {
  const m = new Map(); for (const p of filtrados(f)) for (const v of new Set(FILTROS[f].de(p))) m.set(v, (m.get(v) || 0) + 1);
  const fijo = { color: COLORES.map(c => c[0]), corte: CORTES }[f], k = v => (v === SIN ? 999 : fijo ? (fijo.indexOf(v) + 1 || 99) : 0);
  const vs = f === 'talla' ? ordenTallas([...m.keys()]) : [...m.keys()].sort((a, b) => k(a) - k(b) || (fijo ? 0 : m.get(b) - m.get(a)) || a.localeCompare(b));
  return vs.map(v => [v, m.get(v)]);
}
const textoFiltro = (f, v) => (v === SIN ? FILTROS[f].sin : f === 'talla' && S.cat === 'Tenis' && /^\d/.test(v) && !esEU(v) ? v + ' cm' : f === 'talla' ? TALLA_TXT[v] || v : v);
function sheetFiltro(f) {
  const F = FILTROS[f], ops = opcionesDe(f);
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button><h2 class="t2">${F.t}</h2>
    <div class="chips wrap fops" role="group" aria-label="${F.t}"><button type="button" class="chip${S[f] ? '' : ' on'}" data-v="">${F.todos}</button>${ops.map(([v, n]) => `<button type="button" class="chip${v === S[f] ? ' on' : ''}" data-v="${esc(v)}">${f === 'color' ? punto(v) : ''}${esc(textoFiltro(f, v))} <small>${n}</small></button>`).join('')}</div>`, body => {
    body.querySelector('.fops').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; S[f] = b.dataset.v; closeSheet(); render(); };
  });
}
function viewStock() {
  const all = [...S.productos.values()], fs = filtrosDe();
  for (const f of Object.keys(FILTROS)) if (S[f] && (!fs.includes(f) || !filtrados(f).some(p => FILTROS[f].de(p).includes(S[f])))) S[f] = '';
  const list = filtrados().sort((a, b) => (!!a.tachado - !!b.tachado) || CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || String(a.nombre).localeCompare(b.nombre));
  const piezas = all.reduce((a, p) => a + stockTotal(p), 0), agot = all.filter(esAgotado).length;
  const puesto = S.soloAgot || S.q || fs.some(f => S[f]);
  return `
  ${S.rol === 'jefe' ? '' : `<div class="ministats">
    <div class="glass"><b>${all.length}</b> ${all.length === 1 ? 'modelo' : 'modelos'}</div>
    <div class="glass"><b>${piezas}</b> ${piezas === 1 ? 'pieza' : 'piezas'}</div>
    <button type="button" class="stat glass${S.soloAgot ? ' on' : ''}" data-act="agotados" aria-pressed="${!!S.soloAgot}"><b>${agot}</b> ${agot === 1 ? 'agotado' : 'agotados'} ›</button>
  </div>`}
  <div class="tool"><input class="search" id="q" type="search" placeholder="Buscar…" value="${esc(S.q)}" aria-label="Buscar">${can.editar() ? '<button class="btn" data-act="nuevo">+ Producto</button>' : ''}</div>
  <div class="chips scroll" id="cats">${['Todo', ...CATS.filter(c => c === S.cat || all.some(p => p.cat === c && (!S.soloAgot || esAgotado(p))))].map(c => `<button class="chip sm${c === S.cat ? ' on' : ''}" data-act="cat" data-c="${c}">${c}</button>`).join('')}</div>
  ${all.length ? `<div class="filtros" role="group" aria-label="Filtros">${fs.map(f => `<button type="button" class="fil${S[f] ? ' on' : ''}" data-act="filtro" data-f="${f}" aria-label="${FILTROS[f].t}${S[f] ? ': ' + esc(textoFiltro(f, S[f])) : ''}">${f === 'color' && S[f] ? punto(S[f]) : ''}<span>${esc(S[f] ? textoFiltro(f, S[f]) : FILTROS[f].t)}</span><i class="fl" aria-hidden="true"></i></button>`).join('')}</div>` : ''}
  ${puesto && all.length ? `<div class="solo"><span><b>${list.length}</b> ${list.length === 1 ? 'producto' : 'productos'}${S.soloAgot ? ' · solo agotados' : ''}</span><button type="button" class="linkbtn" data-act="limpiarf">Quitar filtros</button></div>` : ''}
  ${!S.ready.productos ? '<p class="empty">Cargando…</p>' : ''}
  ${S.ready.productos && !all.length ? '<p class="empty">Sin productos.</p>' : ''}
  <div class="grid">${list.map(cardProd).join('')}</div>
  ${S.ready.productos && all.length && !list.length ? `<p class="empty">${S.soloAgot && !S.q ? 'No hay agotados.' : 'Nada con esa búsqueda.'}</p>` : ''}`;
}
function cardProd(p) {
  const tl = tallasDe(p); const tot = stockTotal(p);
  const busca = S.q ? palabras(S.q).map(x => x.talla).filter(Boolean) : [], marcada = t => { const b = tallaBase(t); return S.talla === b || busca.includes(b); };
  const pills = tl.map(t => [t, Number((p.stock || {})[t]) || 0]).filter(([, n]) => n > 0).map(([t, n]) => `<span class="tpill${marcada(t) ? ' on' : ''}">${esc(t)} – <b>${n}</b></span>`).join('');
  const agot = !p.tachado && !tot;
  return `<button class="card glass${p.tachado ? ' tach' : ''}${agot ? ' agot' : ''}" data-act="prod" data-id="${esc(p.id)}">
    <div class="ph">${p.img ? `<img class="bgblur" src="${esc(p.img)}" alt="" aria-hidden="true" loading="lazy"><img src="${esc(p.img)}" alt="${esc(p.nombre)}" loading="lazy">` : '<span class="none">Sin foto</span>'}
      ${p.corte ? `<span class="ctag">${esc(p.corte)}</span>` : ''}${p.tachado ? XMARK : ''}${agot ? '<span class="agotband">Agotado</span>' : `<span class="badge${p.tachado ? ' red' : ''}">${p.tachado ? 'Tachado' : tot + (tot === 1 ? ' pz' : ' pzs')}</span>`}</div>
    <div class="body"><span class="name">${esc(p.nombre)}</span>
      <span class="mute sm">${esc([S.cat === 'Todo' ? p.cat : '', marcaDe(p), p.color].filter(Boolean).join(' · '))}</span>
      <span class="price">${p.precio ? money(p.precio) : 'Sin precio'}${codeTag(p)}</span>
      ${pills ? `<div class="tpills">${pills}</div>` : ''}</div>
  </button>`;
}

/* ============ vista: PEDIDOS ============ */
const PED_EST = [['pendiente', 'Pendientes'], ['listo', 'Listos'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados']];
function viewPedidos() {
  const abiertos = S.apartados.filter(a => a.estado === 'abierto');
  const chips = `<div class="chips scroll">${PED_EST.map(([k, l]) => `<button class="chip${k === S.pedEst ? ' on' : ''}" data-act="pedest" data-e="${k}">${l} ${S.pedidos.filter(p => p.estado === k).length}</button>`).join('')}<button class="chip${S.pedEst === 'apartados' ? ' on' : ''}" data-act="pedest" data-e="apartados">Apartados ${abiertos.length}</button></div>`;
  if (S.pedEst === 'apartados') {
    const cerrados = S.apartados.filter(a => a.estado !== 'abierto').sort((a, b) => (store.toDate(b.cambio) || 0) - (store.toDate(a.cambio) || 0)).slice(0, 20);
    return `
  ${can.vender() ? '<button class="btn wide" data-act="apartadonew">+ Apartado</button>' : ''}
  ${chips}
  <div class="list">${abiertos.sort((a, b) => (store.toDate(a.fecha) || 0) - (store.toDate(b.fecha) || 0)).map(cardApartado).join('') || '<p class="empty">Sin apartados.</p>'}</div>
  ${cerrados.length ? `<h2 class="sec">Cerrados</h2><div class="list">${cerrados.map(cardApartado).join('')}</div>` : ''}`;
  }
  const list = S.pedidos.filter(p => p.estado === S.pedEst).sort((a, b) => (store.toDate(b.fecha) || 0) - (store.toDate(a.fecha) || 0));
  const cnt = e => S.pedidos.filter(p => p.estado === e).length;
  return `
  ${can.crear() ? '<button class="btn wide" data-act="pedido">+ Pedido de cliente</button>' : ''}
  ${chips}
  <div class="list">${list.map(cardPedido).join('') || '<p class="empty">Nada por aquí.</p>'}</div>`;
}
function cardPedido(o) {
  const tel = String(o.tel || '').replace(/\D/g, '');
  const acts = [];
  if (o.estado === 'pendiente') acts.push(`<button class="btn sm" data-act="ped" data-id="${esc(o.id)}" data-e="listo">Ya está listo</button>`);
  if (o.estado === 'listo') acts.push(`<button class="btn sm" data-act="ped" data-id="${esc(o.id)}" data-e="entregado">Entregado</button>`);
  if (o.estado === 'pendiente' || o.estado === 'listo') acts.push(`<button class="btn ghost sm" data-act="ped" data-id="${esc(o.id)}" data-e="cancelado">Cancelar</button>`);
  if (o.estado === 'cancelado' || o.estado === 'entregado') acts.push(`<button class="btn ghost sm" data-act="ped" data-id="${esc(o.id)}" data-e="pendiente">Regresar a pendiente</button>`);
  if (can.borrar()) acts.push(`<button class="btn danger sm" data-act="delped" data-id="${esc(o.id)}">Borrar</button>`);
  return `<article class="glass item">
    ${(o.items && o.items.length ? o.items : [o]).map(it => `<div class="vitem">${thumb(S.productos.get(it.pid), 'th lg')}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b>
      <small>${it.talla ? 'Talla ' + esc(it.talla) + ' · ' : ''}${it.cant || 1} pz${(it.cant || 1) > 1 ? 's' : ''}</small></div></div>`).join('')}
    <dl class="kv">
      ${o.cliente || tel ? `<dt>Cliente</dt><dd>${o.cliente ? esc(o.cliente) + (tel ? ' · ' : '') : ''}${tel ? `<a href="https://wa.me/52${tel.slice(-10)}" target="_blank" rel="noopener">${esc(fmtTel(o.tel))}</a>` : ''}</dd>` : ''}
      ${o.anticipo ? `<dt>Anticipo</dt><dd>${money(o.anticipo)}</dd>` : ''}
      <dt>Entrega</dt><dd>${esc(o.entrega || 'Tienda')}${o.direccion ? ' · ' + esc(o.direccion) : ''}</dd>
      <dt>Tomó</dt><dd>${esc(NOMBRE[o.creadoPor] || o.creadoPor || '')} · ${esc(fechaTxt(o.fecha))}</dd>
      ${o.cambio ? `<dt>Último cambio</dt><dd>${esc(NOMBRE[o.cambioPor] || '')} · ${esc(fechaTxt(o.cambio))}</dd>` : ''}
    </dl>
    ${o.nota ? `<p class="note">${esc(o.nota)}</p>` : ''}
    <div class="acts">${acts.join('')}</div>
  </article>`;
}

/* ============ vista: CHAT (los 3 + resurtido) ============ */
const SUR_TXT = { pendiente: 'Por pedir', pedido: 'Ya pedido', llego: 'Llegó', cancelado: 'Cancelado' };
const seenKey = () => 'tb-chat-visto-' + S.who;
function leerVisto() { try { return Number(localStorage.getItem(seenKey())) || 0; } catch { return 0; } }
function marcarVisto() { try { localStorage.setItem(seenKey(), String(Date.now())); } catch { /* sin almacenamiento */ } }
const msOf = v => { const d = store.toDate(v); return d ? d.getTime() : Date.now(); };
function sinLeer() {
  if (S.tab === 'surtir') return 0;
  const v = leerVisto();
  return S.chat.filter(m => m.tipo === 'msg' && m.de !== S.who && msOf(m.fecha) > v).length;
}
function diaSep(ms) {
  const d = new Date(ms), h = new Date(); const y = new Date(); y.setDate(h.getDate() - 1);
  if (hoyStr(d) === hoyStr(h)) return 'Hoy';
  if (hoyStr(d) === hoyStr(y)) return 'Ayer';
  return d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
}
function viewSurtir() {
  const abiertos = S.surtir.filter(o => o.estado === 'pendiente' || o.estado === 'pedido');
  let items = [
    ...S.chat.map(m => ({ k: m.tipo === 'evento' ? 'evt' : 'msg', ms: msOf(m.fecha), o: m })),
    ...S.surtir.map(o => ({ k: 'req', ms: msOf(o.fecha), o }))
  ];
  if (S.soloAbiertos) items = abiertos.map(o => ({ k: 'req', ms: msOf(o.fecha), o }));
  items.sort((a, b) => a.ms - b.ms);
  items = items.slice(-200);
  let last = '';
  const html = items.map(it => {
    const sep = diaSep(it.ms); const sh = sep !== last ? `<div class="daysep"><span>${esc(sep)}</span></div>` : ''; last = sep;
    return sh + (it.k === 'req' ? bubbleReq(it.o) : it.k === 'evt' ? bubbleEvt(it.o) : bubbleMsg(it.o));
  }).join('');
  return `
  <div class="chips scroll">
    <button class="chip${S.soloAbiertos ? '' : ' on'}" data-act="chatall">Todo</button>
    <button class="chip${S.soloAbiertos ? ' on' : ''}" data-act="chatopen">Por resurtir ${abiertos.length}</button>
  </div>
  <div class="chat">${html || `<p class="empty">${S.soloAbiertos ? 'Nada por resurtir.' : 'Sin mensajes.'}</p>`}</div>
  <form class="composer" id="cform" autocomplete="off">
    ${can.crear() ? '<button type="button" class="cbtn" data-act="surtir" aria-label="Pedir resurtido de un producto" title="Pedir resurtido">📦</button>' : ''}
    <textarea id="cmsg" rows="1" placeholder="Mensaje" aria-label="Mensaje">${esc(S.draft)}</textarea>
    <button type="submit" class="csend" aria-label="Enviar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg></button>
  </form>`;
}
function bubbleMsg(m) {
  const me = m.de === S.who;
  return `<div class="msg ${me ? 'me' : 'them'}${me || can.borrar() ? ' canDel' : ''}">
    ${me ? '' : `<span class="who">${esc(NOMBRE[m.de] || m.de)}</span>`}
    <div class="bub">${esc(m.texto)}<span class="hr">${esc(horaTxt(m.fecha) || 'enviando…')}</span></div>
    ${me || can.borrar() ? `<button class="delmsg" data-act="delmsg" data-id="${esc(m.id)}" aria-label="Borrar mensaje">Borrar</button>` : ''}
  </div>`;
}
function bubbleEvt(m) {
  return `<div class="evt">${esc(m.texto)} · ${esc(horaTxt(m.fecha))}</div>`;
}
function bubbleReq(o) {
  const p = S.productos.get(o.pid); const me = o.creadoPor === S.who;
  const acts = [];
  if (o.estado === 'pendiente') acts.push(`<button class="btn sm" data-act="sur" data-id="${esc(o.id)}" data-e="pedido">Ya lo pedí</button>`);
  if (o.estado === 'pendiente' || o.estado === 'pedido') {
    acts.push(`<button class="btn ${o.estado === 'pedido' ? '' : 'ghost '}sm" data-act="llego" data-id="${esc(o.id)}">Llegó</button>`);
    acts.push(`<button class="btn ghost sm" data-act="sur" data-id="${esc(o.id)}" data-e="cancelado">Cancelar</button>`);
  }
  if (can.borrar()) acts.push(`<button class="btn danger sm" data-act="delsur" data-id="${esc(o.id)}">Borrar</button>`);
  const cerrado = o.estado === 'llego' || o.estado === 'cancelado';
  return `<div class="msg ${me ? 'me' : 'them'} req${cerrado ? ' done' : ''}">
    <span class="who">${me ? 'Pediste resurtir' : esc(NOMBRE[o.creadoPor] || '') + ' pidió resurtir'}</span>
    <div class="bub">
      <div class="vitem">${thumb(p, 'th lg')}<div class="vt">${codeTag(p)}<b>${esc(o.nombre)}</b>
        <small>${[o.tallas ? 'Tallas: ' + esc(o.tallas) : '', o.cant ? o.cant + ' pzs' : ''].filter(Boolean).join(' · ')}</small></div></div>
      ${o.nota ? `<p class="note">${esc(o.nota)}</p>` : ''}
      <span class="spill s-${o.estado}">${SUR_TXT[o.estado] || o.estado}${o.cambio ? ` · ${esc(NOMBRE[o.cambioPor] || '')} ${esc(horaTxt(o.cambio))}` : ''}</span>
      ${acts.length && !cerrado ? `<div class="acts">${acts.join('')}</div>` : cerrado && can.borrar() ? `<div class="acts">${acts.join('')}</div>` : ''}
      <span class="hr">${esc(horaTxt(o.fecha))}</span>
    </div>
  </div>`;
}
function enviarMensaje() {
  const ci = $('cmsg'); const t = (ci ? ci.value : '').trim().slice(0, 1000);
  if (!t) return;
  S.draft = ''; ci.value = '';
  store.set('chat', store.newId('chat'), { de: S.who, texto: t, tipo: 'msg', fecha: NOW }).catch(err => toast('No se envió: ' + err.message));
  avisar(Object.keys(USERS), `💬 ${NOMBRE[S.who]}`, t, 'speech_balloon', 'surtir');
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}

/* ============ vista: MÁS ============ */
function viewMas() {
  const topic = S.ntfy && S.ntfy[S.who];
  return `
  <section class="glass box"><h2>${esc(NOMBRE[S.who])}</h2>
    <button class="btn ghost" data-act="logout">Cerrar sesión</button></section>
  ${S.realRol === 'admin' ? `<section class="glass box"><h2>Ver la app como</h2>
    <div class="seg">${VISTAS.map(([r, n]) => `<button class="${S.rol === r ? 'on' : ''}" data-act="vista" data-v="${r}">${n}</button>`).join('')}</div></section>` : ''}
  <section class="glass box"><h2>Avisos</h2>
    ${topic ? `<div class="code"><code id="topic">${esc(topic)}</code><button class="btn sm" data-act="copytopic">Copiar</button></div>
    <button class="btn ghost" data-act="probar">Probar aviso</button>` : '<p class="mute">Cargando…</p>'}
  </section>
  <section class="glass box"><h2>Tallas de tenis</h2>
    <button class="btn ghost" data-act="tallaseu">Tabla EU a cm</button></section>
  ${S.rol !== 'jefe' ? `
  <section class="glass box"><h2>Promociones</h2>
    <div class="plist2">${S.promos.map(x => `<div class="prow${x.activa === false ? ' off' : ''}">
      <div><b>${esc(x.nombre || promoNombre(x.partes || []))}</b><span>${money(x.precio)}</span></div>
      ${can.editar() ? `<button class="chip${x.activa === false ? '' : ' on'}" data-act="promoon" data-id="${esc(x.id)}">${x.activa === false ? 'Pausada' : 'Activa'}</button>
      <button class="x sm" data-act="promodel" data-id="${esc(x.id)}" aria-label="Borrar promoción">×</button>` : ''}
    </div>`).join('') || '<p class="mute">Sin promociones.</p>'}</div>
    ${can.editar() ? '<button class="btn ghost" data-act="promonew">+ Nueva promoción</button>' : ''}
  </section>` : ''}
  ${S.realRol === 'admin' && !S.vista ? `
  <section class="glass box"><h2>Servidor de avisos</h2>
    ${S.avisosUrl ? `<p class="okline">✓ Conectado</p>` : ''}
    <div class="tool"><input class="search" id="avurl" type="url" inputmode="url" placeholder="https://….workers.dev" value="${esc(S.avisosUrl)}" aria-label="Dirección del servidor de avisos"><button class="btn" data-act="avsave">Guardar</button></div>
  </section>` : ''}
  ${S.realRol === 'admin' && !S.vista ? `
  <section class="glass box"><h2>Limpiar</h2>
    <div class="limpiar">
      <button class="btn ghost" data-act="limpiar" data-q="pedidos">Borrar pedidos y apartados (${S.pedidos.length + S.apartados.length})</button>
      <button class="btn ghost" data-act="limpiar" data-q="chat">Borrar chat (${S.chat.length + S.surtir.length})</button>
      <button class="btn ghost" data-act="limpiar" data-q="ventas">Borrar ventas</button>
      <button class="btn ghost" data-act="limpiar" data-q="stock">Stock en cero</button>
      <button class="btn danger" data-act="limpiar" data-q="categoria">Borrar una categoría</button>
    </div>
  </section>` : ''}
  ${S.rol === 'admin' ? `
  <section class="glass box"><h2>Catálogo</h2>
    <label class="btn ghost file">Cargar catálogo<input type="file" id="imp" accept=".json,application/json" hidden></label>
    <button class="btn ghost" data-act="exp">Descargar respaldo</button>
    <p id="imp-msg" class="mute"></p>
  </section>` : ''}
`;
}

/* ============ eventos de las vistas ============ */
function bindView() {
  const q = $('q');
  if (q) q.oninput = () => { S.q = q.value; render(); };
  const dia = $('dia');
  if (dia) dia.onchange = () => { if (dia.value) { S.dia = dia.value; watchVentas(); render(); } };
  const imp = $('imp');
  if (imp) imp.onchange = importar;
  const cf = $('cform'), ci = $('cmsg');
  if (cf) {
    const grow = () => { ci.style.height = 'auto'; ci.style.height = Math.min(ci.scrollHeight, 140) + 'px'; };
    ci.oninput = () => { S.draft = ci.value; grow(); };
    ci.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); enviarMensaje(); } };
    cf.onsubmit = e => { e.preventDefault(); enviarMensaje(); ci.focus({ preventScroll: true }); };
    grow();
  }
}
document.addEventListener('click', async e => {
  const bub = e.target.closest('.msg.canDel .bub');
  if (bub) { const m = bub.parentElement, on = !m.classList.contains('sel'); document.querySelectorAll('.msg.sel').forEach(x => x.classList.remove('sel')); m.classList.toggle('sel', on); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'cat') { Object.assign(S, { cat: b.dataset.c, corte: '', marca: '', color: '', talla: '' }); render(); }
  else if (a === 'agotados') { S.soloAgot = !S.soloAgot; Object.assign(S, { cat: 'Todo', corte: '', marca: '', color: '', talla: '', q: '' }); render(); }
  else if (a === 'filtro') sheetFiltro(b.dataset.f);
  else if (a === 'limpiarf') { Object.assign(S, { soloAgot: false, corte: '', marca: '', color: '', talla: '', q: '' }); render(); }
  else if (a === 'dia') { const [y, m, d] = S.dia.split('-').map(Number); const nd = new Date(y, m - 1, d + Number(b.dataset.d)); if (hoyStr(nd) <= hoyStr()) { S.dia = hoyStr(nd); watchVentas(); render(); } }
  else if (a === 'prod') sheetProducto(id);
  else if (a === 'nuevo') sheetEditar(null);
  else if (a === 'venta') sheetVenta();
  else if (a === 'pedido') sheetPedido();
  else if (a === 'surtir') sheetSurtir();
  else if (a === 'pedest') { S.pedEst = b.dataset.e; render(); }
  else if (a === 'chatall') { S.soloAbiertos = false; render(); window.scrollTo(0, document.body.scrollHeight); }
  else if (a === 'chatopen') { S.soloAbiertos = true; render(); }
  else if (a === 'delmsg') { if (confirm('¿Borrar este mensaje?')) await store.del('chat', id); }
  else if (a === 'resurtir') sheetResurtir(id);
  else if (a === 'promonew') sheetPromo();
  else if (a === 'vista') cambiarVista(b.dataset.v);
  else if (a === 'apartadonew') sheetVenta(null, true);
  else if (a === 'vercomp') { const v = S.ventas.find(x => x.id === id); if (v && v.comprobante) sheetComprobante(v); }
  else if (a === 'tallaseu') sheetTallasEU();
  else if (a === 'verap') sheetApartado(id);
  else if (a === 'apcobrar') sheetCobrarApartado(id);
  else if (a === 'apcancel') cancelarApartado(id);
  else if (a === 'limpiar') limpiar(b.dataset.q);
  else if (a === 'avsave') {
    let u = ($('avurl').value || '').trim().replace(/\/+$/, '');
    if (u && !/^https?:\/\//.test(u)) u = 'https://' + u;
    if (u && !/^https:\/\/[^\s/]+\.workers\.dev$/.test(u) && !confirm('Esa dirección no parece de Cloudflare (…workers.dev). ¿Guardarla igual?')) return;
    store.set('config', 'avisos', { url: u }).then(() => toast(u ? 'Servidor guardado. Toca “Probar aviso”.' : 'Servidor quitado')).catch(err => toast('Error: ' + err.message));
  }
  else if (a === 'promoon') guardarPromos(S.promos.map(x => x.id === id ? { ...x, activa: x.activa === false } : x));
  else if (a === 'promodel') { const x = S.promos.find(p => p.id === id); if (x && confirm(`¿Borrar la promoción ${x.nombre}?`)) guardarPromos(S.promos.filter(p => p.id !== id)); }
  else if (a === 'ped') cambiarPedido(id, b.dataset.e);
  else if (a === 'sur') cambiarSurtir(id, b.dataset.e);
  else if (a === 'llego') sheetLlego(id);
  else if (a === 'delped') { if (confirm('¿Borrar este pedido para siempre?')) await store.del('pedidos', id); }
  else if (a === 'delsur') { if (confirm('¿Borrar para siempre?')) await store.del('surtir', id); }
  else if (a === 'delventa') cancelarVenta(id);
  else if (a === 'logout') { if (confirm('¿Cerrar sesión?')) store.logout(); }
  else if (a === 'copytopic') { try { await navigator.clipboard.writeText($('topic').textContent); toast('Copiado'); } catch { toast('Mantén presionado el código para copiarlo'); } }
  else if (a === 'probar') probar();
  else if (a === 'exp') exportar();
  else if (a === 'close') closeSheet();
});

/* ============ hoja (formularios) ============ */
function openSheet(html, onReady) {
  const s = $('sheet'), b = $('sheet-body'), abajo = S.hojas[S.hojas.length - 1];
  clearTimeout(S.cierre);
  if (abajo) { abajo.y = b.scrollTop; abajo.nodos = [...b.childNodes]; b.replaceChildren(); } // se guarda para poder regresar
  S.hojas.push({ sucia: false, y: 0, nodos: null, fondo: window.scrollY });
  b.innerHTML = html;
  s.hidden = false; document.body.classList.add('lock'); s.scrollTop = 0; $('sheet-body').scrollTop = 0;
  requestAnimationFrame(() => s.classList.add('open'));
  onReady && onReady($('sheet-body'));
  sincronizarAtras();
}
/* ---------- ver foto en grande: tocar cualquier foto de producto ---------- */
function abrirZoom(src, cap = '') {
  const z = $('zoom'); z.querySelector('img').src = src; z.querySelector('.zcap').textContent = cap; z.hidden = false; sincronizarAtras();
}
function cerrarZoom() { const z = $('zoom'); z.hidden = true; z.querySelector('img').src = ''; sincronizarAtras(); }
$('zoom').addEventListener('click', cerrarZoom);
// Se revisa antes que los demás toques: tocar la foto la amplía; tocar el resto de la fila sigue funcionando igual.
document.addEventListener('click', e => {
  let img = e.target.closest('img.th, .vitem img, .bigwrap img.big, .citem img, .picked img, .plist img, .compbig, .comp img');
  if (!img) { const w = e.target.closest('.thx, .bigwrap'); img = w && w.querySelector('img:not(.bgblur)'); }
  if (!img || img.closest('#zoom') || img.classList.contains('bgblur') || img.closest('.card .ph')) return;
  if (img.closest('.comp') && !img.closest('.comp').querySelector('img')) return;
  e.preventDefault(); e.stopPropagation();
  const row = img.closest('li, .vitem, .citem-row, .picked');
  const el = row && (row.querySelector('b') || (row.querySelector('.t') || {}).firstChild);
  const nombre = (el ? el.textContent : ($('sheet-body').querySelector('h2') || {}).textContent) || '';
  abrirZoom(img.src, nombre.trim().split('\n')[0]);
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('zoom').hidden) cerrarZoom(); });
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
}
const copiarCodigo = async el => { const c = el.dataset.code; toast(await copiarTexto(c) ? 'Código ' + c + ' copiado' : c); };
document.addEventListener('click', e => {
  const el = e.target.closest('.pcode'); if (!el) return;
  e.preventDefault(); e.stopPropagation(); copiarCodigo(el);
}, true);
document.addEventListener('keydown', e => { const el = e.target.closest && e.target.closest('.pcode'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); copiarCodigo(el); } }, true);
function closeSheet() {
  const s = $('sheet'); s.classList.remove('open'); document.body.classList.remove('lock');
  S.hojas = []; clearTimeout(S.cierre);
  S.cierre = setTimeout(() => { s.hidden = true; $('sheet-body').innerHTML = ''; }, 200);
  sincronizarAtras();
}
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* Selector de producto con buscador y fotos */
function pickerHTML(name, allowOther, cat = '') {
  return `<div class="picker" data-name="${name}" data-cat="${esc(cat)}">
    <input class="search" type="search" placeholder="Buscar…" aria-label="Buscar producto">
    ${cat ? '' : '<div class="chips scroll pcats"></div>'}
    <div class="chips scroll psub sub" hidden></div>
    <ul class="plist" role="listbox"></ul>
    ${allowOther ? '<button type="button" class="linkbtn other">Escribir a mano</button>' : ''}
    <div class="picked" hidden></div>
  </div>`;
}
function bindPicker(root, onPick, allowOther) {
  const inp = root.querySelector('input'), ul = root.querySelector('.plist'), picked = root.querySelector('.picked');
  const pcs = root.querySelector('.pcats'), psub = root.querySelector('.psub');
  // Segundo filtro: las marcas de esa categoría, y en pantalones también el corte.
  const subOpts = cat => {
    if (!cat) return [];
    const ps = [...S.productos.values()].filter(p => p.cat === cat), n = {};
    for (const p of ps) { const m = marcaDe(p); if (m) n[m] = (n[m] || 0) + 1; }
    const ms = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
    return [...(cat === 'Pantalones' ? CORTES.filter(c => ps.some(p => p.corte === c)) : []), ...(ms.length > 1 || (ms.length && ps.some(p => !marcaDe(p))) ? ms : [])];
  };
  const draw = () => {
    const q = inp.value.trim();
    const pc = root.querySelector('.pcats');
    const cat = root.dataset.cat || root.dataset.fcat || '';
    if (pc) {
      const cats = CATS.filter(c => [...S.productos.values()].some(p => p.cat === c));
      pc.innerHTML = ['', ...cats].map(c => `<button type="button" class="chip${(root.dataset.fcat || '') === c ? ' on' : ''}" data-fc="${c}">${c || 'Todo'}</button>`).join('');
    }
    const opts = subOpts(cat);
    if (!opts.includes(root.dataset.fsub)) root.dataset.fsub = '';
    const sub = root.dataset.fsub;
    if (psub) {
      psub.hidden = !opts.length || inp.hidden;
      psub.innerHTML = ['', ...opts].map(c => `<button type="button" class="chip${sub === c ? ' on' : ''}" data-fs="${esc(c)}">${esc(c || 'Todo')}</button>`).join('');
    }
    const list = [...S.productos.values()].filter(p => (!cat || p.cat === cat) && (!sub || p.corte === sub || marcaDe(p) === sub) && matches(p, q)).sort((a, b) => String(a.nombre).localeCompare(b.nombre)).slice(0, 60);
    ul.innerHTML = list.map(p => `<li role="option" data-id="${esc(p.id)}">${thumb(p)}<span class="t">${esc(p.nombre)}<small>${esc([p.cat, p.corte, p.color].filter(Boolean).join(' · '))} · ${stockTotal(p)} pzs${p.tachado ? ' · <em class="bad">tachado</em>' : ''}</small></span><span class="pr">${p.precio ? money(p.precio) : ''}${codeTag(p)}</span></li>`).join('') || (cat && !q ? `<li class="mute">No hay ${esc((PLURAL[cat] || PLURAL.Otros)[1])} en el catálogo.</li>` : '<li class="mute">No encontré ese modelo.</li>');
  };
  const choose = (p, otro) => {
    inp.hidden = true; ul.hidden = true; if (pcs) pcs.hidden = true; if (psub) psub.hidden = true; const ob = root.querySelector('.other'); if (ob) ob.hidden = true;
    picked.hidden = false;
    picked.innerHTML = otro
      ? `<input class="inp" name="otro" placeholder="Modelo" required><button type="button" class="linkbtn chg">Cambiar</button>`
      : `<div class="vitem">${thumb(p, 'th lg')}<div class="vt">${codeTag(p)}<b>${esc(p.nombre)}</b><small>${esc([p.cat, p.corte, p.color].filter(Boolean).join(' · '))}${p.precio ? ' · ' + money(p.precio) : ''}</small></div></div><button type="button" class="linkbtn chg">Cambiar</button>`;
    picked.querySelector('.chg').onclick = () => { inp.hidden = false; ul.hidden = false; if (pcs) pcs.hidden = false; picked.hidden = true; if (ob) ob.hidden = false; inp.value = ''; delete root.dataset.tocado; draw(); onPick(null); };
    if (otro) picked.querySelector('input').focus();
    onPick(otro ? 'otro' : p);
  };
  inp.oninput = draw;
  if (pcs) pcs.onclick = e => { const b = e.target.closest('[data-fc]'); if (b) { root.dataset.fcat = b.dataset.fc; root.dataset.fsub = ''; draw(); } };
  if (psub) psub.onclick = e => { const b = e.target.closest('[data-fs]'); if (b) { root.dataset.fsub = b.dataset.fs; draw(); } };
  ul.onclick = e => { const li = e.target.closest('li[data-id]'); if (li) { root.dataset.tocado = '1'; choose(S.productos.get(li.dataset.id)); } };
  const ob = root.querySelector('.other'); if (ob) ob.onclick = () => { root.dataset.tocado = '1'; choose(null, true); };
  draw();
  return { choose };
}
function tallaChips(p, sel, showStock = true, allowFree = true) {
  let tl = p ? tallasDe(p) : [];
  if (p && !tl.length && PRESET_DE_CAT[p.cat]) { tl = presetDe(PRESET_DE_CAT[p.cat]); showStock = false; }
  // Al vender: solo las tallas con piezas. Si el producto todavía no tiene stock cargado, salen todas sin números.
  if (showStock && p) { const hay = tl.filter(t => Number((p.stock || {})[t]) > 0); if (hay.length) tl = hay; else showStock = false; }
  return `<div class="chips wrap tsel">${tl.map(t => { const n = Number((p.stock || {})[t]) || 0; return `<button type="button" class="chip sm${t === sel ? ' on' : ''}" data-t="${esc(t)}">${esc(t)}${showStock ? ` <small>– ${n}</small>` : ''}</button>`; }).join('')}
  ${allowFree ? `<input class="inp tfree" placeholder="${tl.length ? 'Otra' : 'Talla (opcional)'}" value="${esc(sel && !tl.includes(sel) ? sel : '')}" aria-label="Escribir talla">` : ''}</div>`;
}
function bindTallas(box, onSel) {
  box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
    box.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b));
    const f = box.querySelector('.tfree'); if (f) f.value = '';
    onSel(b.dataset.t);
  });
  const f = box.querySelector('.tfree');
  if (f) f.oninput = () => { box.querySelectorAll('[data-t]').forEach(x => x.classList.remove('on')); onSel(f.value.trim()); };
}

/* ---------- ficha de producto ---------- */
function sheetProducto(id) {
  const p = S.productos.get(id); if (!p) return;
  const tl = tallasDe(p);
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    ${p.img ? `<div class="bigwrap${p.tachado ? ' tach' : !stockTotal(p) ? ' agot' : ''}"><img class="bgblur" src="${esc(p.img)}" alt="" aria-hidden="true"><img class="big" src="${esc(p.img)}" alt="${esc(p.nombre)}">${p.tachado ? XMARK : !stockTotal(p) ? '<span class="agotband">Agotado</span>' : ''}</div>` : ''}
    <h2 class="t2">${esc(p.nombre)}</h2>
    ${p.tachado ? `<p class="tachnote">✕ Tachado${p.tachadoPor ? ' · ' + esc(NOMBRE[p.tachadoPor] || p.tachadoPor) : ''}</p>` : ''}
    <p class="mute">${codeTag(p)}${esc([p.cat, p.corte ? 'Corte ' + p.corte : '', marcaDe(p), p.color].filter(Boolean).join(' · '))}</p>
    <p class="price lg">${p.precio ? money(p.precio) : 'Sin precio'}${p.minimo && S.rol !== 'jefe' ? ` <small class="mute">mínimo ${money(p.minimo)}</small>` : ''}</p>
    ${p.desc ? `<p>${esc(p.desc)}</p>` : ''}
    <h3>Stock · ${stockTotal(p)} pzs</h3>
    ${tl.some(t => Number((p.stock || {})[t]) > 0) ? `<div class="tgrid">${tl.filter(t => Number((p.stock || {})[t]) > 0).map(t => `<div class="tcell"><span>${esc(t)}</span><b>${Number(p.stock[t])} ${Number(p.stock[t]) === 1 ? 'pz' : 'pzs'}</b></div>`).join('')}</div>` : ''}
    <div class="acts col">
      ${can.crear() ? `<button class="btn ok" id="pr">+ Resurtir</button>` : ''}
      ${can.editar() ? `<button class="btn ghost" id="pe">Editar</button><button class="btn danger" id="pdel">Borrar producto</button>` : ''}
      ${can.crear() ? `<button class="btn ${p.tachado ? 'ghost' : 'danger'}" id="px">${p.tachado ? 'Quitar la X' : '✕ Tachar'}</button>` : ''}
    </div>`, body => {
    const on = (i, f) => { const el = body.querySelector('#' + i); if (el) el.onclick = f; };
    on('pe', () => sheetEditar(p.id));
    on('pdel', async () => { if (confirm(`¿Borrar ${p.nombre}? No se puede deshacer.`)) { await store.del('productos', p.id); closeSheet(); toast('Producto borrado'); } });
    on('px', () => tachar(p.id, !p.tachado));
    on('pr', () => sheetResurtir(p.id));
  });
}
function tachar(id, si) {
  const p = S.productos.get(id); if (!p) return;
  store.update('productos', id, [['tachado', si], ['tachadoPor', si ? S.who : ''], ['actualizado', NOW]])
    .catch(err => toast('Error: ' + err.message));
  closeSheet(); toast(si ? `Tachado: ${p.nombre}` : `Ya no está tachado: ${p.nombre}`);
}

/* ---------- promociones (admin) ---------- */
function guardarPromos(lista) {
  S.promos = lista; render();
  store.set('config', 'promos', { lista }).catch(err => toast('No se guardó: ' + err.message));
}
function sheetPromo() {
  const partes = [];
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Nueva promoción</h2>
    <div class="form">
      <div class="chips wrap" id="pcats">${CATS.map(c => `<button type="button" class="chip" data-c="${c}">+ ${esc(CAT1[c])}</button>`).join('')}</div>
      <div id="pparts" class="pparts"></div>
      <label>Precio<input class="inp" id="pprecio" inputmode="numeric" placeholder="$"></label>
      <label>Nombre (opcional)<input class="inp" id="pnom"></label>
      <p class="warn" id="pmsg" hidden></p>
      <button class="btn big" id="psave">Guardar</button>
    </div>`, body => {
    const nom = body.querySelector('#pnom');
    const draw = () => {
      body.querySelector('#pparts').innerHTML = partes.map((c, i) => `<span class="pill">${esc(CAT1[c])} <button type="button" class="x sm" data-rp="${i}" aria-label="Quitar">×</button></span>`).join('<b class="plus">+</b>');
      nom.placeholder = partes.length ? promoNombre(partes) : '';
    };
    body.querySelector('#pcats').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { partes.push(b.dataset.c); draw(); } };
    body.querySelector('#pparts').onclick = e => { const i = e.target.dataset.rp; if (i != null) { partes.splice(i, 1); draw(); } };
    body.querySelector('#psave').onclick = () => {
      const precio = Number(body.querySelector('#pprecio').value.replace(/\D/g, '')) || 0, m = body.querySelector('#pmsg');
      if (partes.length < 2) { m.textContent = 'Agrega al menos 2 cosas.'; m.hidden = false; return; }
      if (!precio) { m.textContent = 'Falta el precio.'; m.hidden = false; return; }
      guardarPromos([...S.promos, { id: 'p' + Date.now().toString(36), nombre: nom.value.trim() || promoNombre(partes), precio, partes: [...partes], activa: true }]);
      closeSheet(); toast('Promoción guardada');
    };
    draw();
  });
}

/* ---------- resurtir rápido: sumar piezas por talla ---------- */
function sheetResurtir(id) {
  const p = S.productos.get(id); if (!p) return;
  let tl = tallasDe(p);
  if (!tl.length) tl = PRESET_DE_CAT[p.cat] ? presetDe(PRESET_DE_CAT[p.cat]) : [];
  const add = Object.fromEntries(tl.map(t => [t, 0]));
  const orden = [...tl]; // el orden de las tallas (las llaves tipo "20" se ordenarían antes que "20.5")
  const abiertos = S.surtir.filter(o => o.pid === p.id && (o.estado === 'pendiente' || o.estado === 'pedido'));
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <div class="vitem" style="margin-top:34px">${thumb(p, 'th lg')}<div class="vt">${codeTag(p)}<b>${esc(p.nombre)}</b></div></div>
    <h2 class="t2">Resurtir</h2>
    <div id="rrows" class="steps-list"></div>
    <div class="chips wrap" id="rquick"></div>
    <div class="trow"><input class="inp" id="rnew" placeholder="Otra talla" aria-label="Agregar otra talla"><button type="button" class="btn ghost sm" id="raddt">Agregar</button></div>
    ${abiertos.length ? `<label class="check"><input type="checkbox" id="rcerrar" checked> Marcar como “Llegó” en el chat</label>` : ''}
    <button class="btn big" id="rok" disabled>Sumar al stock</button>`, body => {
    const rows = body.querySelector('#rrows'), ok = body.querySelector('#rok');
    const draw = () => {
      rows.innerHTML = orden.map(t => {
        const n = Number((p.stock || {})[t]) || 0, a = add[t];
        return `<div class="stepper${a ? ' on' : ''}"><span class="tl">${esc(t)}<small>hay ${n}</small></span>
          <button type="button" class="sb" data-t="${esc(t)}" data-d="-1" aria-label="Quitar una de ${esc(t)}"${a ? '' : ' disabled'}>−</button>
          <input class="inp num sv" value="${a}" inputmode="numeric" data-t="${esc(t)}" aria-label="Piezas de ${esc(t)}" title="Toca para escribir">
          <button type="button" class="sb plus" data-t="${esc(t)}" data-d="1" aria-label="Sumar una de ${esc(t)}">+</button></div>`;
      }).join('') || '';
      const pre = PRESET_DE_CAT[p.cat] && PRESET_DE_CAT[p.cat] !== 'Gorras' ? presetDe(PRESET_DE_CAT[p.cat]) : [];
      const libres = pre.filter(t => !(t in add));
      body.querySelector('#rquick').innerHTML = libres.length ? libres.map(t => `<button type="button" class="chip sm" data-q="${esc(t)}">+ ${esc(t)}</button>`).join('') : '';
      total();
    };
    const total = () => { const tot = Object.values(add).reduce((x, y) => x + y, 0); ok.disabled = !tot; ok.textContent = tot ? `Sumar ${tot} ${tot === 1 ? 'pieza' : 'piezas'} al stock` : 'Sumar al stock'; };
    rows.onclick = e => { const b = e.target.closest('.sb'); if (!b) return; const t = b.dataset.t; add[t] = Math.max(0, (add[t] || 0) + Number(b.dataset.d)); draw(); };
    rows.oninput = e => { const t = e.target.dataset.t; if (t == null) return; add[t] = Number(e.target.value.replace(/\D/g, '')) || 0; total(); e.target.closest('.stepper').classList.toggle('on', add[t] > 0); };
    rows.addEventListener('focusin', e => { if (e.target.classList.contains('sv')) e.target.select(); });
    body.querySelector('#rquick').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; if (!(b.dataset.q in add)) orden.push(b.dataset.q); add[b.dataset.q] = 1; draw(); };
    const nt = body.querySelector('#rnew');
    const addT = () => { const t = nt.value.trim(); if (!t) return; if (!(t in add)) { add[t] = 1; orden.push(t); } else add[t]++; nt.value = ''; draw(); };
    body.querySelector('#raddt').onclick = addT;
    nt.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addT(); } };
    ok.onclick = () => {
      const sum = Object.entries(add).filter(([, n]) => n > 0); if (!sum.length) return;
      const tot = sum.reduce((x, [, n]) => x + n, 0);
      const f = sum.map(([t, n]) => [['stock', t], INC(n)]);
      const nuevas = sum.map(r => r[0]).filter(t => !tallasDe(p).includes(t));
      if (nuevas.length) f.push(['tallas', [...tallasDe(p), ...nuevas]]);
      if (p.tachado) { f.push(['tachado', false]); f.push(['tachadoPor', '']); }
      f.push(['actualizado', NOW]);
      const ops = [{ op: 'update', path: 'productos', id: p.id, fields: f }];
      const cerrar = body.querySelector('#rcerrar');
      if (cerrar && cerrar.checked) abiertos.forEach(o => ops.push({ op: 'update', path: 'surtir', id: o.id, fields: [['estado', 'llego'], ['cambio', NOW], ['cambioPor', S.who]] }));
      const det = sum.map(([t, n]) => `${t} +${n}`).join(', ');
      ops.push({ op: 'set', path: 'chat', id: store.newId('chat'), data: { de: S.who, tipo: 'evento', texto: `📦 ${NOMBRE[S.who]} resurtió ${p.nombre}: ${det}`, pid: p.id, fecha: NOW } });
      store.batch(ops).catch(err => toast('No se guardó: ' + err.message));
      closeSheet(); toast(`+${tot} al stock · ${p.nombre}`);
    };
    draw();
  });
}

/* ---------- alta / edición de producto (admin) ---------- */
/* Fila de talla con − cantidad + (el número de en medio se puede escribir). */
// Ancho del campo según lo escrito, para que número y unidad queden centrados juntos.
const anchoT = t => String(t).length || 10;
// eu: solo en tenis, { u: 'cm', eq: 'EU 41' } para mostrar la unidad y su equivalencia.
function qtyRow(t, n, i, label = 'Piezas', quitar = false, eu = null) {
  const inp = `<input class="${eu ? '' : 'inp '}tl-in" value="${esc(t)}"${eu ? ` style="--n:${anchoT(t)}"` : ''} data-i="${i}" data-k="t" placeholder="${eu ? '26 o EU 41' : 'Talla'}" aria-label="Talla">`;
  return `<div class="trow">${eu ? `<label class="tleu"><span class="tlc">${inp}<span class="tlu" data-u="${i}">${eu.u}</span></span><small data-eq="${i}">${eu.eq}</small></label>` : inp}
    <div class="qty"><button type="button" class="qb" data-i="${i}" data-d="-1" aria-label="Quitar una">−</button><input class="inp num" value="${n}" inputmode="numeric" data-i="${i}" data-k="n" aria-label="${label}" title="Toca para escribir"><button type="button" class="qb plus" data-i="${i}" data-d="1" aria-label="Sumar una">+</button></div>
    ${quitar ? `<button type="button" class="x sm" data-rm="${i}" aria-label="Quitar talla">×</button>` : ''}</div>`;
}
// Conecta las filas: +/− cambian el número sin redibujar; escribir también funciona.
function bindQty(box, rows, onChange = () => {}) {
  box.addEventListener('click', e => {
    const b = e.target.closest('.qb'); if (!b) return;
    const i = b.dataset.i; rows[i][1] = Math.max(0, (Number(rows[i][1]) || 0) + Number(b.dataset.d));
    box.querySelector(`input[data-k="n"][data-i="${i}"]`).value = rows[i][1]; onChange();
  });
  box.addEventListener('focusin', e => { if (e.target.dataset.k === 'n') e.target.select(); });
}
function sheetEditar(id) {
  const p = id ? S.productos.get(id) : { cat: 'Tenis', tallas: [], stock: {} };
  let img = p.img || '', corte = p.corte || '';
  const rows = tallasDe(p).map(t => [t, Number((p.stock || {})[t]) || 0]);
  // Producto nuevo: ya trae las tallas de su categoría; si cambias el tipo y no has tocado nada, cambian solas.
  let auto = !id || !rows.length;
  const llenar = cat => { rows.length = 0; const k = PRESET_DE_CAT[cat]; if (k) for (const t of presetDe(k)) rows.push([t, 0]); };
  if (auto) llenar(p.cat);
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">${id ? 'Editar producto' : 'Nuevo producto'}</h2>
    <form id="fe" class="form">
      <label class="photo">${img ? `<img src="${esc(img)}" alt="">` : '<span>📷 Tomar o elegir foto</span>'}<input type="file" accept="image/*" hidden id="fe-img"></label>
      <label>Nombre<input class="inp" name="nombre" required value="${esc(p.nombre || '')}" ></label>
      <div class="two"><label>Tipo<select class="inp" name="cat">${CATS.map(c => `<option${c === p.cat ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Marca<input class="inp" name="marca" value="${esc(p.marca || '')}"></label></div>
      <div class="chips scroll opts" id="marcas" role="group" aria-label="Elegir marca"></div>
      <div id="cortew" ${p.cat === 'Pantalones' ? '' : 'hidden'}><label>Corte</label><div class="chips wrap" id="corte">${CORTES.map(c => `<button type="button" class="chip${c === corte ? ' on' : ''}" data-c="${c}">${c}</button>`).join('')}</div></div>
      <label>Color<input class="inp" name="color" value="${esc(p.color || '')}" placeholder="Elige abajo o escribe otro"></label>
      <div class="chips scroll opts" id="colores" role="group" aria-label="Elegir color"></div>
      <div class="two"><label>Precio<input class="inp" name="precio" inputmode="numeric" value="${esc(p.precio ?? '')}"></label>
      <label>Mínimo<input class="inp" name="minimo" inputmode="numeric" value="${esc(p.minimo ?? '')}"></label></div>
      <label>Descripción<textarea class="inp" name="desc" rows="2">${esc(p.desc || '')}</textarea></label>
      <fieldset><legend>Tallas y piezas</legend>
        <div class="chips scroll opts"><button type="button" class="chip sm" data-pre="Tenis">Tenis 20 a 29 cm</button><button type="button" class="chip sm" data-pre="Pantalones">28 a 38</button><button type="button" class="chip sm" data-pre="Chamarras">CH a 2XL</button><button type="button" class="chip sm" data-pre="Ropa">S M L XL</button><button type="button" class="chip sm" data-pre="Gorras">Ajustable</button></div>
        <details class="teud" id="teud"><summary>Ver tabla EU a cm</summary><div></div></details>
        <div id="trows"></div>
        <button type="button" class="linkbtn" id="tadd">+ Agregar talla</button>
      </fieldset>
      <button class="btn big" type="submit">Guardar</button>
      ${id ? '<button class="btn danger" type="button" id="fe-del">Eliminar producto</button>' : ''}
      <p class="mute" id="fe-msg"></p>
    </form>`, body => {
    const tr = body.querySelector('#trows');
    const val = n => body.querySelector(`[name=${n}]`).value;
    const esTenis = () => val('cat') === 'Tenis';
    const marcaF = () => marcaTenis({ nombre: val('nombre'), marca: val('marca').trim() });
    const tabla = () => { const d = body.querySelector('#teud'); d.hidden = !esTenis(); d.querySelector('div').innerHTML = esTenis() ? tablaEUHTML(marcaF()) : ''; };
    const draw = () => { const eu = esTenis(), m = eu ? marcaF() : ''; tr.innerHTML = rows.map(([t, n], i) => qtyRow(t, n, i, 'Piezas', false, eu ? euInfo(t, m) : null)).join(''); tabla(); };
    // Al escribir o cambiar de marca se actualizan las equivalencias sin redibujar (para no perder el teclado).
    const equiv = i => { if (!esTenis()) return; const m = marcaF(); (i == null ? rows.map((_, k) => k) : [i]).forEach(k => { const x = euInfo(rows[k][0], m), u = tr.querySelector(`[data-u="${k}"]`); if (u) { u.textContent = x.u; tr.querySelector(`[data-eq="${k}"]`).textContent = x.eq; } }); if (i == null) tabla(); };
    // Si escriben una talla europea, al salir del campo se pasa a cm.
    tr.addEventListener('change', e => {
      if (e.target.dataset.k !== 't' || !esTenis() || !esEU(e.target.value)) return;
      const i = Number(e.target.dataset.i), cm = euACm(e.target.value, marcaF()); if (!cm) { toast('Esa talla EU no está en la tabla de la marca'); return; }
      toast(`EU ${String(e.target.value).trim().replace(/^eu\s*/i, '')} = ${cm} cm${rows.some((x, k) => k !== i && String(x[0]).trim() === cm) ? ' · ya estaba, se suman las piezas' : ''}`);
      rows[i][0] = cm; e.target.value = cm; e.target.style.setProperty('--n', anchoT(cm)); equiv(i);
    });
    bindQty(tr, rows, () => { auto = false; });
    tr.oninput = e => { const i = e.target.dataset.i; if (i == null) return; auto = false; if (e.target.dataset.k === 't') { rows[i][0] = e.target.value; e.target.style.setProperty('--n', anchoT(e.target.value)); equiv(Number(i)); } else rows[i][1] = Number(e.target.value.replace(/\D/g, '')) || 0; };
    tr.onclick = e => { const r = e.target.dataset.rm; if (r != null) { auto = false; rows.splice(r, 1); draw(); } };
    body.querySelector('[name=cat]').onchange = e => {
      body.querySelector('#cortew').hidden = e.target.value !== 'Pantalones';
      dibMarcas();
      if (auto) llenar(e.target.value);
      draw();
    };
    const mi = body.querySelector('[name=marca]');
    // Marcas para elegir: primero las que ya usas en esa categoría, luego las de las demás.
    const dibMarcas = () => {
      const cat = val('cat'), n = {};
      for (const x of S.productos.values()) { const m = marcaDe(x); if (m) n[m] = (n[m] || 0) + (x.cat === cat ? 1000 : 1); }
      const base = cat === 'Tenis' ? MARCAS_TENIS : ['Nike', 'Jordan', 'Adidas'], usadas = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
      const ya = marcaBien(mi.value), l = [...new Set([...(ya && n[ya] ? [ya] : []), ...usadas.filter(m => n[m] >= 1000), ...base, ...(cat === 'Tenis' ? [] : usadas)])].slice(0, 16);
      body.querySelector('#marcas').innerHTML = l.map(m => `<button type="button" class="chip sm" data-m="${esc(m)}">${esc(m)}</button>`).join(''); marcaOn(); verElegido(body.querySelector('#marcas'));
    };
    const verElegido = fila => { const x = fila.querySelector('.on'); fila.scrollLeft = x ? x.offsetLeft - fila.offsetLeft - 8 : 0; };
    const marcaOn = () => { const v = marcaBien(mi.value); body.querySelectorAll('#marcas [data-m]').forEach(x => x.classList.toggle('on', x.dataset.m === v)); equiv(); };
    body.querySelector('#marcas').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { mi.value = marcaBien(mi.value) === b.dataset.m ? '' : b.dataset.m; marcaOn(); ensuciar(e); } };
    // Colores: se pueden juntar varios; los que escribas quedan después como opción.
    const ci = body.querySelector('[name=color]'), cs = body.querySelector('#colores');
    const otros = [...new Set([...S.productos.values()].filter(x => x.color).flatMap(coloresDe))].filter(c => !COLORES.some(k => k[0] === c)).sort();
    cs.innerHTML = [...COLORES.map(c => c[0]), ...otros].map(c => `<button type="button" class="chip sm" data-k="${esc(c)}">${punto(c)}${esc(c)}</button>`).join('');
    const colorDe = t => coloresDe({ color: t });
    const colorOn = () => { const v = ci.value.trim() ? partesColor(ci.value).flatMap(colorDe) : []; cs.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', v.includes(x.dataset.k))); };
    cs.onclick = e => {
      const b = e.target.closest('[data-k]'); if (!b) return; const c = b.dataset.k, l = partesColor(ci.value);
      ci.value = (b.classList.contains('on') ? l.filter(x => !colorDe(x).includes(c)) : [...l, c]).join(' / '); colorOn(); ensuciar(e);
    };
    ci.addEventListener('input', colorOn); colorOn(); dibMarcas();
    verElegido(cs); verElegido(body.querySelector('#marcas'));
    mi.addEventListener('input', marcaOn);
    body.querySelector('[name=nombre]').addEventListener('input', () => equiv());
    body.querySelector('#corte').onclick = e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      corte = corte === b.dataset.c ? '' : b.dataset.c;
      body.querySelectorAll('#corte [data-c]').forEach(x => x.classList.toggle('on', x.dataset.c === corte));
    };
    body.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { for (const t of presetDe(b.dataset.pre)) if (!rows.some(r => r[0] === t)) rows.push([t, 0]); draw(); });
    body.querySelector('#tadd').onclick = () => { rows.push(['', 0]); draw(); tr.querySelector(`[data-i="${rows.length - 1}"]`).focus(); };
    draw();
    const onFoto = async e => {
      const f = e.target.files[0]; if (!f) return;
      body.querySelector('#fe-msg').textContent = 'Procesando foto…';
      try { img = await resizeImage(f, 900, .72); body.querySelector('.photo').innerHTML = `<img src="${img}" alt=""><input type="file" accept="image/*" hidden id="fe-img">`; body.querySelector('#fe-img').onchange = onFoto; body.querySelector('#fe-msg').textContent = ''; }
      catch { body.querySelector('#fe-msg').textContent = 'No se pudo leer la foto.'; }
    };
    body.querySelector('#fe-img').onchange = onFoto;
    const del = body.querySelector('#fe-del');
    if (del) del.onclick = async () => { if (confirm('¿Eliminar este producto? No se puede deshacer.')) { await store.del('productos', id); closeSheet(); toast('Producto eliminado'); } };
    body.querySelector('#fe').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const clean = rows.map(([t, n]) => [String(t).trim(), Number(n) || 0]).filter(([t]) => t);
      const stock = {}; clean.forEach(([t, n]) => stock[t] = (stock[t] || 0) + n);
      const data = {
        nombre: fd.get('nombre').trim(), cat: fd.get('cat'), marca: marcaBien(fd.get('marca')), color: fd.get('color').trim(),
        precio: Number(String(fd.get('precio')).replace(/\D/g, '')) || 0, minimo: Number(String(fd.get('minimo')).replace(/\D/g, '')) || 0,
        desc: fd.get('desc').trim(), tallas: [...new Set(clean.map(r => r[0]))], stock, img, actualizado: NOW,
        corte: fd.get('cat') === 'Pantalones' ? corte : '', tachado: !!p.tachado, tachadoPor: p.tachadoPor || ''
      };
      if (!data.nombre) return;
      const pid = id || store.newId('productos');
      data.creado = (id && p.creado) || NOW;
      store.set('productos', pid, data).catch(err => toast('No se pudo guardar: ' + err.message));
      closeSheet(); toast(id ? 'Guardado' : 'Producto agregado');
    };
  });
}
function resizeImage(file, max, q) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const s = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let out = c.toDataURL('image/webp', q);
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
      res(out);
    };
    im.onerror = rej; im.src = url;
  });
}

/* ---------- apartados ---------- */
// El anticipo y los abonos entran a las ventas del día en que se pagan (dinero).
// Las piezas se apartan del stock al crear el apartado y cuentan como vendidas el día que se liquida.
const fmtTel = t => { const d = String(t || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : String(t || ''); };
const apTitulo = a => a.cliente || fmtTel(a.tel) || ((a.items || [])[0] || {}).nombre || 'Apartado';
const diasDesde = v => { const d = store.toDate(v); return d ? Math.floor((Date.now() - d.getTime()) / 864e5) : 0; };
function cardApartado(a) {
  const saldo = Math.max(0, (a.total || 0) - (a.pagado || 0)), dd = diasDesde(a.fecha);
  const tel = String(a.tel || '').replace(/\D/g, '');
  const items = (a.items || []).map(it => `<div class="vitem">${thumb(S.productos.get(it.pid))}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b><small>${[it.talla ? 'Talla ' + esc(it.talla) : '', it.cant > 1 ? it.cant + ' pzs' : ''].filter(Boolean).join(' · ')}</small></div></div>`).join('');
  return `<article class="glass item apartado ${a.estado}">
    <div class="ihead"><b>${esc(apTitulo(a))}</b><span class="mute">${a.estado === 'abierto' ? (dd === 0 ? 'Hoy' : dd === 1 ? 'Hace 1 día' : `Hace ${dd} días`) : a.estado === 'entregado' ? 'Entregado' : 'Cancelado'}</span></div>
    ${items}
    <div class="apnums"><div><small>Total</small><b>${money(a.total)}</b></div><div><small>Dejó</small><b>${money(a.pagado)}</b></div><div class="debe"><small>Debe</small><b>${money(saldo)}</b></div></div>
    ${(a.pagos || []).length > 1 ? `<p class="mute">${a.pagos.map(p => `${money(p.monto)} el ${esc(diaCorto(p.dia))}`).join(' · ')}</p>` : ''}
    ${a.nota ? `<p class="note">${esc(a.nota)}</p>` : ''}
    ${a.estado === 'abierto' ? `<div class="acts">
      ${can.vender() ? `<button class="btn sm" data-act="apcobrar" data-id="${esc(a.id)}">Cobrar</button>` : ''}
      ${tel ? `<a class="btn ghost sm" href="https://wa.me/52${tel.slice(-10)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${can.borrar() ? `<button class="btn danger sm" data-act="apcancel" data-id="${esc(a.id)}">Cancelar</button>` : ''}
    </div>` : ''}
  </article>`;
}
function diaCorto(d) { try { const [y, m, x] = String(d).split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }); } catch { return d; } }
// Desde Hoy: tocar un anticipo, abono o liquidación abre su apartado completo.
function sheetApartado(id) {
  const a = S.apartados.find(x => x.id === id); if (!a) return toast('Ese apartado ya no existe');
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button><h2 class="t2">Apartado</h2>${cardApartado(a)}`);
}
function sheetElegirApartado() {
  const ab = S.apartados.filter(a => a.estado === 'abierto');
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Cobrar apartado</h2>
    <div class="list">${ab.map(a => `<button class="glass item aprow" data-ap="${esc(a.id)}"><div><b>${esc(apTitulo(a))}</b><small>${esc((a.items || []).map(it => it.nombre).join(', '))}</small></div><b class="debe">${money((a.total || 0) - (a.pagado || 0))}</b></button>`).join('') || '<p class="empty">Sin apartados.</p>'}</div>`,
  body => { body.querySelector('.list').onclick = e => { const b = e.target.closest('[data-ap]'); if (b) sheetCobrarApartado(b.dataset.ap); }; });
}
function sheetCobrarApartado(id) {
  const a = S.apartados.find(x => x.id === id); if (!a || a.estado !== 'abierto') return;
  const saldo = Math.max(0, (a.total || 0) - (a.pagado || 0));
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">${esc(apTitulo(a))}</h2>
    ${(a.items || []).map(it => `<div class="vitem">${thumb(S.productos.get(it.pid))}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b><small>${it.talla ? 'Talla ' + esc(it.talla) : ''}</small></div></div>`).join('')}
    <div class="apnums"><div><small>Total</small><b>${money(a.total)}</b></div><div><small>Dejó</small><b>${money(a.pagado)}</b></div><div class="debe"><small>Debe</small><b>${money(saldo)}</b></div></div>
    <div class="form">
      <label>Paga hoy<input class="inp big" id="apm" inputmode="numeric" value="${saldo}"></label>
      <div class="chips wrap" id="appago" role="group" aria-label="Forma de pago">${PAGOS.map((p, i) => `<button type="button" class="chip${i ? '' : ' on'}" data-p="${p}">${p}</button>`).join('')}</div>
      ${compHTML()}
      <button class="btn big" id="apok">Liquidar y entregar</button>
      <p class="warn" id="apmsg" hidden></p>
    </div>`, body => {
    let pago = PAGOS[0];
    const m = body.querySelector('#apm'), ok = body.querySelector('#apok');
    const upd = () => { const n = Number(m.value.replace(/\D/g, '')) || 0; ok.textContent = n >= saldo ? 'Liquidar y entregar' : `Abonar ${money(n)}`; };
    m.oninput = upd;
    const comp = bindComp(body);
    body.querySelector('#appago').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; pago = b.dataset.p; body.querySelectorAll('#appago .chip').forEach(x => x.classList.toggle('on', x === b)); comp.mostrar(pago === 'Transferencia'); };
    ok.onclick = () => {
      const n = Math.min(saldo, Number(m.value.replace(/\D/g, '')) || 0), w = body.querySelector('#apmsg');
      if (!n) { w.textContent = '¿Cuánto paga?'; w.hidden = false; return; }
      const fin = n >= saldo;
      const pagos = [...(a.pagos || []), { monto: n, dia: hoyStr(), por: S.who, pago }];
      const ops = [
        { op: 'update', path: 'apartados', id: a.id, fields: [['pagos', pagos], ['pagado', (a.pagado || 0) + n], ['estado', fin ? 'entregado' : 'abierto'], ['cambio', NOW], ['cambioPor', S.who]] },
        { op: 'set', path: 'ventas', id: store.newId('ventas'), data: { fecha: NOW, dia: hoyStr(), vendedor: S.who, tipo: fin ? 'liquidacion' : 'abono', apartado: a.id, cliente: a.cliente || '', tel: a.tel || '', items: fin ? a.items : [], total: n, pago, promos: fin ? (a.promos || []) : [], comprobante: pago === 'Transferencia' ? comp.valor() : '' } }
      ];
      store.batch(ops).catch(err => toast('No se guardó: ' + err.message));
      closeSheet(); toast(fin ? `Apartado liquidado · ${money(n)}` : `Abono de ${money(n)} · debe ${money(saldo - n)}`);
      if (S.who !== 'jero') avisar(['jero'], fin ? `✅ ${NOMBRE[S.who]} liquidó un apartado` : `💵 Abono de apartado (${NOMBRE[S.who]})`, `${apTitulo(a)}: ${money(n)}${fin ? '' : ` · debe ${money(saldo - n)}`}`, 'moneybag', 'pedidos');
      if (S.dia !== hoyStr()) { S.dia = hoyStr(); watchVentas(); }
    };
  });
}
function cancelarApartado(id) {
  const a = S.apartados.find(x => x.id === id); if (!a) return;
  if (!confirm(`¿Cancelar el apartado de ${apTitulo(a)}? Las piezas regresan al stock. Lo que dejó (${money(a.pagado)}) sigue en ventas; si se lo regresaste, bórralo en Hoy.`)) return;
  const ops = [{ op: 'update', path: 'apartados', id, fields: [['estado', 'cancelado'], ['cambio', NOW], ['cambioPor', S.who]] }];
  const byP = {};
  for (const it of a.items || []) if (it.talla && S.productos.get(it.pid) && it.talla in (S.productos.get(it.pid).stock || {})) (byP[it.pid] ||= []).push([['stock', it.talla], INC(it.cant)]);
  for (const pid in byP) ops.push({ op: 'update', path: 'productos', id: pid, fields: [...byP[pid], ['actualizado', NOW]] });
  store.batch(ops).catch(err => toast('Error: ' + err.message));
  if (!$('sheet').hidden) closeSheet();
  toast('Apartado cancelado');
}

/* ---------- comprobante de transferencia (foto) ---------- */
const compHTML = () => `<label class="comp" hidden><span class="ct">📎 Subir comprobante</span><input type="file" accept="image/*" hidden></label>`;
// Muestra el botón solo con Transferencia; guarda la foto reducida. Regresa () => dataURL.
function bindComp(box) {
  let img = '';
  const lab = box.querySelector('.comp'), inp = lab.querySelector('input');
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    lab.querySelector('.ct').textContent = 'Procesando…';
    try { img = await resizeImage(f, 1100, .7); lab.innerHTML = `<img src="${img}" alt="Comprobante"><span class="ct">Cambiar comprobante</span>`; lab.append(inp); }
    catch { lab.querySelector('.ct').textContent = 'No se pudo leer la foto'; }
  };
  return { mostrar(si) { lab.hidden = !si; }, valor: () => img };
}
function sheetComprobante(v) {
  openSheet(`<button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Comprobante · ${money(v.total)}</h2>
    <img class="compbig" src="${esc(v.comprobante)}" alt="Comprobante de transferencia">`);
}

/* ---------- registrar venta ---------- */
function sheetVenta(pid, comoApartado = false) {
  const cart = [];
  const apAbiertos = S.apartados.filter(a => a.estado === 'abierto').length;
  let cur = { p: pid ? S.productos.get(pid) : null, talla: '', cant: 1, precio: 0 };
  if (cur.p) cur.precio = cur.p.precio || 0;
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2" id="vtitle">${comoApartado ? 'Apartado' : 'Venta'}</h2>
    <div class="seg two-seg vmodo" id="vmodo" role="group" aria-label="Tipo"><button type="button" class="${comoApartado ? '' : 'on'}" data-m="venta">Venta</button><button type="button" class="${comoApartado ? 'on' : ''}" data-m="apartado">Apartado</button></div>
    ${apAbiertos && !comoApartado ? `<button type="button" class="btn ghost wide" id="vcobrarap">Cobrar apartado (${apAbiertos})</button>` : ''}
    <div id="cart"></div>
    <div id="vpromos"></div>
    <div class="form promo-flow" id="pf" hidden></div>
    <div class="form" id="vf">
      <h3 id="vh" hidden>Agregar otro</h3>
      ${pickerHTML('vp')}
      <div id="vdet"></div>
    </div>
    <div class="form" id="vend" hidden>
      <div id="apf" class="form" ${comoApartado ? '' : 'hidden'}>
        <label>WhatsApp<input class="inp" id="aptel" inputmode="tel"></label>
        <label>Deja de anticipo<input class="inp big" id="apant" inputmode="numeric" value="300"></label>
      </div>
      <div class="chips wrap" id="pago" role="group" aria-label="Forma de pago">${PAGOS.map((p, i) => `<button type="button" class="chip${i ? '' : ' on'}" data-p="${p}">${p}</button>`).join('')}</div>
      ${compHTML()}
      <input class="inp" id="vnota" placeholder="Nota (opcional)" aria-label="Nota">
      <div class="total">Total <b id="vtot">$0</b></div>
      <button class="btn big" id="vsave">${comoApartado ? 'Guardar apartado' : 'Guardar venta'}</button>
      <p class="mute" id="vmsg"></p>
    </div>`, body => {
    let pago = PAGOS[0], modo = comoApartado ? 'apartado' : 'venta';
    const det = body.querySelector('#vdet');
    const cap = body.querySelector('#vcobrarap'); if (cap) cap.onclick = sheetElegirApartado;
    body.querySelector('#vmodo').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return; modo = b.dataset.m;
      body.querySelectorAll('#vmodo button').forEach(x => x.classList.toggle('on', x === b));
      body.querySelector('#apf').hidden = modo !== 'apartado';
      body.querySelector('#vtitle').textContent = modo === 'apartado' ? 'Apartado' : 'Venta';
      body.querySelector('#vsave').textContent = modo === 'apartado' ? 'Guardar apartado' : 'Guardar venta';
    };
    const drawCart = () => {
      const seen = new Set();
      body.querySelector('#cart').innerHTML = cart.map((it, i) => {
        const line = `<div class="citem-row">${thumb(S.productos.get(it.pid))}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b><small>${it.talla ? 'Talla ' + esc(it.talla) + ' · ' : ''}${it.grp ? '' : it.cant + ' × '}${money(it.precio)}</small></div>${it.grp ? '' : `<button class="x sm" data-rmc="${i}" aria-label="Quitar">×</button>`}</div>`;
        if (!it.grp) return `<div class="glass citem">${line}</div>`;
        if (seen.has(it.grp)) return '';
        seen.add(it.grp);
        const g = cart.filter(x => x.grp === it.grp), tot = g.reduce((a, x) => a + x.precio * x.cant, 0);
        return `<div class="glass citem promo"><div class="ptag"><b>🏷 ${esc(it.promo)}</b><b>${money(tot)}</b><button class="x sm" data-rmg="${esc(it.grp)}" aria-label="Quitar promoción">×</button></div>${g.map(x => `<div class="citem-row">${thumb(S.productos.get(x.pid))}<div><b>${esc(x.nombre)}</b><small>${x.talla ? 'Talla ' + esc(x.talla) : ''}</small></div></div>`).join('')}</div>`;
      }).join('');
      drawPromoChips();
      body.querySelector('#vend').hidden = !cart.length;
      body.querySelector('#vh').hidden = !cart.length;
      body.querySelector('#vtot').textContent = money(cart.reduce((a, it) => a + it.cant * it.precio, 0));
    };
    body.querySelector('#cart').onclick = e => {
      const i = e.target.dataset.rmc, g = e.target.dataset.rmg;
      if (i != null) { cart.splice(i, 1); drawCart(); }
      if (g) { for (let k = cart.length - 1; k >= 0; k--) if (cart[k].grp === g) cart.splice(k, 1); drawCart(); }
    };
    /* ---- promociones ---- */
    const vf = body.querySelector('#vf'), pf = body.querySelector('#pf'), vp = body.querySelector('#vpromos');
    let pm = null;
    const drawPromoChips = () => {
      const act = S.promos.filter(x => x.activa !== false);
      vp.hidden = !!pm || !act.length;
      vp.innerHTML = act.length ? `<div class="promos">${act.map(x => `<button type="button" class="promo-chip" data-pm="${esc(x.id)}"><span>${esc(x.nombre || promoNombre(x.partes || []))}</span><b>${money(x.precio)}</b></button>`).join('')}</div>` : '';
    };
    S.onPromos = () => { if (body.isConnected) drawPromoChips(); else S.onPromos = null; };
    vp.onclick = e => {
      const b = e.target.closest('[data-pm]'); if (!b) return;
      const def = S.promos.find(x => x.id === b.dataset.pm); if (!def || !(def.partes || []).length) return;
      pm = { def, i: 0, sel: [] }; vf.hidden = true; drawPromoChips(); drawPromo();
    };
    const salirPromo = () => { pm = null; pf.hidden = true; pf.innerHTML = ''; vf.hidden = false; drawCart(); };
    const drawPromo = () => {
      const { def, i } = pm, cat = def.partes[i], n = def.partes.length, ult = i === n - 1;
      let slot = { p: null, otro: false, talla: '' };
      pf.hidden = false; pf.dataset.paso = i + 1;
      pf.atras = () => { if (!pm) return; if (pm.i) { pm.i--; pm.sel.pop(); drawPromo(); } else salirPromo(); };
      pf.innerHTML = `
        <div class="ptag big"><b>🏷 ${esc(def.nombre || promoNombre(def.partes))}</b><b>${money(def.precio)}</b><button type="button" class="x sm" id="pmx" aria-label="Cancelar promoción">×</button></div>
        <div class="psteps">${def.partes.map((c, k) => `<span class="${k < i ? 'ok' : k === i ? 'cur' : ''}">${k < i ? '✓ ' + esc(pm.sel[k].nombre) : esc(CAT1[c] || c)}</span>`).join('')}</div>
        ${pickerHTML('pp' + i, true, cat === 'Otros' ? '' : cat)}
        <div id="pdet"></div>
        <p class="warn" id="pwarn" hidden></p>
        <button type="button" class="btn big" id="pnext" disabled>${ult ? 'Agregar promoción' : 'Siguiente'}</button>`;
      const pdet = pf.querySelector('#pdet'), next = pf.querySelector('#pnext'), pw = pf.querySelector('#pwarn');
      const ready = () => { next.disabled = !(slot.p || slot.otro); };
      bindPicker(pf.querySelector('.picker'), p => {
        slot = { p: p && p !== 'otro' ? p : null, otro: p === 'otro', talla: '' };
        pdet.innerHTML = slot.p || slot.otro ? tallaChips(slot.p, '', !!slot.p) : '';
        const tb = pdet.querySelector('.tsel'); if (tb) bindTallas(tb, t => { slot.talla = t; pw.hidden = true; });
        ready();
      }, true);
      pf.querySelector('#pmx').onclick = salirPromo;
      next.onclick = () => {
        if (slot.p && tallasDe(slot.p).length && !slot.talla) { pw.textContent = 'Elige la talla.'; pw.hidden = false; return; }
        let nombre = slot.p ? slot.p.nombre : '';
        if (slot.otro) { const o = pf.querySelector('input[name=otro]'); nombre = o && o.value.trim(); if (!nombre) { pw.textContent = '¿Qué producto es?'; pw.hidden = false; return; } }
        pm.sel.push({ pid: slot.p ? slot.p.id : '', nombre, cat: slot.p ? slot.p.cat || cat : cat, talla: slot.talla, base: slot.p ? Number(slot.p.precio) || 0 : 0 });
        if (!ult) { pm.i++; drawPromo(); return; }
        // reparte el precio de la promo entre las piezas (proporcional a su precio normal)
        const w = pm.sel.map(x => x.base || 300), sum = w.reduce((a, b) => a + b, 0);
        const precios = w.map(x => Math.round(def.precio * x / sum));
        precios[precios.length - 1] = def.precio - precios.slice(0, -1).reduce((a, b) => a + b, 0);
        const grp = 'g' + Date.now().toString(36);
        pm.sel.forEach((x, k) => cart.push({ pid: x.pid, nombre: x.nombre, cat: x.cat, talla: x.talla, cant: 1, precio: precios[k], promo: def.nombre || promoNombre(def.partes), grp }));
        salirPromo();
      };
    };
    const drawDet = () => {
      if (!cur.p) { det.innerHTML = ''; return; }
      const p = cur.p;
      det.innerHTML = `
        ${tallaChips(p, cur.talla)}
        <div class="two"><label>Cantidad<input class="inp" id="vc" inputmode="numeric" value="${cur.cant}"></label>
        <label>Precio c/u<input class="inp" id="vpz" inputmode="numeric" value="${cur.precio}"></label></div>
        ${p.minimo ? `<p class="mute sm">Precio normal ${money(p.precio)} · mínimo ${money(p.minimo)}</p>` : ''}
        <p class="warn" id="vwarn" hidden></p>
        <button class="btn ghost" id="vadd">Agregar a la venta</button>`;
      bindTallas(det.querySelector('.tsel'), t => { cur.talla = t; warn(); });
      det.querySelector('#vc').oninput = e => { cur.cant = Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1); warn(); };
      det.querySelector('#vpz').oninput = e => { cur.precio = Number(e.target.value.replace(/\D/g, '')) || 0; warn(); };
      det.querySelector('#vadd').onclick = () => {
        if (tallasDe(p).length && !cur.talla) { warn('Elige la talla.'); return; }
        cart.push({ pid: p.id, nombre: p.nombre, cat: p.cat || 'Otros', talla: cur.talla, cant: cur.cant, precio: cur.precio });
        cur = { p: null, talla: '', cant: 1, precio: 0 }; picker.reset(); drawCart(); drawDet();
      };
      warn();
    };
    const warn = (msg) => {
      const w = det.querySelector('#vwarn'); if (!w) return;
      const p = cur.p; let m = msg || '';
      if (!m && cur.talla && (Number((p.stock || {})[cur.talla]) || 0) < cur.cant) m = 'Ojo: según el stock no hay suficientes en esa talla. Se puede guardar igual.';
      if (!m && p.minimo && cur.precio && cur.precio < p.minimo) m = `Ojo: está abajo del mínimo (${money(p.minimo)}).`;
      w.textContent = m; w.hidden = !m;
    };
    const pk = body.querySelector('.picker');
    const pickerApi = bindPicker(pk, p => { cur = { p, talla: '', cant: 1, precio: p ? p.precio || 0 : 0 }; drawDet(); });
    const picker = { reset() { const c = pk.querySelector('.chg'); if (c) c.click(); } };
    if (cur.p) pickerApi.choose(cur.p);
    const comp = bindComp(body.querySelector('#vend'));
    body.querySelector('#pago').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; pago = b.dataset.p; body.querySelectorAll('#pago .chip').forEach(x => x.classList.toggle('on', x === b)); comp.mostrar(pago === 'Transferencia'); };
    body.querySelector('#vsave').onclick = async () => {
      if (!cart.length) return;
      const total = cart.reduce((a, it) => a + it.cant * it.precio, 0);
      const vid = store.newId('ventas');
      const promos = [...new Map(cart.filter(it => it.grp).map(it => [it.grp, it.promo])).values()];
      const nota = body.querySelector('#vnota').value.trim(), vmsg = body.querySelector('#vmsg');
      const comprobante = pago === 'Transferencia' ? comp.valor() : '';
      let ops, ap = null;
      if (modo === 'apartado') {
        const cliente = '', tel = body.querySelector('#aptel').value.trim();
        const ant = Number(body.querySelector('#apant').value.replace(/\D/g, '')) || 0;
        if (!ant) { vmsg.textContent = '¿Cuánto deja de anticipo?'; return; }
        if (ant >= total) { vmsg.textContent = 'Si paga todo, guárdalo como Venta.'; return; }
        const apid = store.newId('apartados');
        ap = { quien: fmtTel(tel) || 'Cliente', ant };
        ops = [
          { op: 'set', path: 'apartados', id: apid, data: { fecha: NOW, dia: hoyStr(), creadoPor: S.who, cliente, tel, items: cart, total, promos, nota, pagos: [{ monto: ant, dia: hoyStr(), por: S.who, pago }], pagado: ant, estado: 'abierto' } },
          { op: 'set', path: 'ventas', id: vid, data: { fecha: NOW, dia: hoyStr(), vendedor: S.who, tipo: 'anticipo', apartado: apid, cliente, tel, items: cart, total: ant, pago, promos, nota, comprobante } }
        ];
      } else ops = [{ op: 'set', path: 'ventas', id: vid, data: { fecha: NOW, dia: hoyStr(), vendedor: S.who, items: cart, total, pago, promos, nota, comprobante } }];
      const dec = {};
      for (const it of cart) if (it.talla && S.productos.get(it.pid) && it.talla in (S.productos.get(it.pid).stock || {})) { const k = it.pid + '\u0000' + it.talla; dec[k] = (dec[k] || 0) + it.cant; }
      const byP = {};
      for (const k in dec) { const [pid, t] = k.split('\u0000'); (byP[pid] ||= []).push([['stock', t], INC(-dec[k])]); }
      for (const pid in byP) ops.push({ op: 'update', path: 'productos', id: pid, fields: [...byP[pid], ['actualizado', NOW]] });
      body.querySelector('#vsave').disabled = true;
      try {
        store.batch(ops).catch(err => toast('No se guardó la venta: ' + err.message));
        closeSheet();
        if (ap) {
          toast(`Apartado guardado · dejó ${money(ap.ant)} · debe ${money(total - ap.ant)}`);
          avisar(['jero', 'daniel'], `🔖 Apartado (${NOMBRE[S.who]})`, `${ap.quien}: dejó ${money(ap.ant)} de ${money(total)}\n${cart.map(it => `${it.nombre}${it.talla ? ' (' + it.talla + ')' : ''}`).join('\n')}`, 'bookmark', 'pedidos');
          if (S.dia !== hoyStr()) { S.dia = hoyStr(); watchVentas(); }
          return;
        }
        toast('Venta guardada · ' + money(total));
        if (S.who !== 'jero') avisar(['jero'], `💵 Venta de ${NOMBRE[S.who]}: ${money(total)}`, [...promos.map(x => '🏷 ' + x), ...cart.map(it => `${it.cant} × ${it.nombre}${it.talla ? ' (' + it.talla + ')' : ''}`)].join('\n'), 'moneybag', 'hoy');
        if (S.dia !== hoyStr()) { S.dia = hoyStr(); watchVentas(); }
      } catch (err) { body.querySelector('#vmsg').textContent = 'Error: ' + err.message; body.querySelector('#vsave').disabled = false; }
    };
    drawCart(); drawDet();
  });
}
async function cancelarVenta(id) {
  const v = S.ventas.find(x => x.id === id); if (!v) return;
  if (v.tipo) {
    if (!confirm(`¿Borrar este pago de ${money(v.total)}? Solo se borra el registro del pago; el apartado no cambia.`)) return;
    store.del('ventas', id).catch(err => toast('Error: ' + err.message)); toast('Pago borrado'); return;
  }
  if (!confirm(`¿Cancelar esta venta de ${money(v.total)}? Las piezas regresan al stock.`)) return;
  const ops = [{ op: 'delete', path: 'ventas', id }];
  const byP = {};
  for (const it of v.items || []) if (it.talla && S.productos.get(it.pid) && it.talla in (S.productos.get(it.pid).stock || {})) (byP[it.pid] ||= []).push([['stock', it.talla], INC(it.cant)]);
  for (const pid in byP) ops.push({ op: 'update', path: 'productos', id: pid, fields: [...byP[pid], ['actualizado', NOW]] });
  store.batch(ops).catch(err => toast('Error: ' + err.message));
  toast('Venta cancelada');
}

/* ---------- pedido de cliente ---------- */
function sheetPedido(pid) {
  let p = pid ? S.productos.get(pid) : null, talla = '', otro = false;
  const items = [];
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Pedido de cliente</h2>
    <div id="pitems"></div>
    <div class="form" id="padd">
      <h3 id="pmas" hidden>Agregar otro</h3>
      ${pickerHTML('pp', true)}
      <div id="pt"></div>
      <div class="two"><label>Cantidad<input class="inp" id="pcant" inputmode="numeric" value="1"></label><button type="button" class="btn ghost" id="paddbtn" hidden>+ Agregar</button></div>
    </div>
    <form class="form" id="fp">
      <label>WhatsApp<input class="inp" name="tel" inputmode="tel"></label>
      <label>Anticipo<input class="inp" name="anticipo" inputmode="numeric" placeholder="$"></label>
      <label>Entrega<select class="inp" name="entrega"><option>Recoge en tienda</option><option>Envío</option></select></label>
      <label id="dirw" hidden>Dirección<input class="inp" name="direccion"></label>
      <textarea class="inp" name="nota" rows="2" placeholder="Nota (opcional)" aria-label="Nota"></textarea>
      <button class="btn big" type="submit">Guardar pedido</button>
      <p class="warn" id="pmsg" hidden></p>
    </form>`, body => {
    const pt = body.querySelector('#pt'), addb = body.querySelector('#paddbtn'), cantI = body.querySelector('#pcant'), msg = body.querySelector('#pmsg');
    const drawT = () => { pt.innerHTML = (p || otro) ? tallaChips(p, talla, false) : ''; const b = pt.querySelector('.tsel'); if (b) bindTallas(b, t => talla = t); addb.hidden = !(p || otro); };
    const drawItems = () => {
      body.querySelector('#pitems').innerHTML = items.map((it, i) => `<div class="glass citem"><div class="citem-row">${thumb(S.productos.get(it.pid))}<div class="vt">${codeTag(S.productos.get(it.pid))}<b>${esc(it.nombre)}</b><small>${[it.talla ? 'Talla ' + esc(it.talla) : '', it.cant + ' pz' + (it.cant > 1 ? 's' : '')].filter(Boolean).join(' · ')}</small></div><button type="button" class="x sm" data-rmi="${i}" aria-label="Quitar">×</button></div></div>`).join('');
      body.querySelector('#pmas').hidden = !items.length;
    };
    const api = bindPicker(body.querySelector('.picker'), x => { otro = x === 'otro'; p = otro ? null : x; talla = ''; drawT(); }, true);
    // toma lo que está elegido y lo pasa a la lista; regresa false si falta el modelo
    const tomar = () => {
      if (!p && !otro) return true;
      const nombre = p ? p.nombre : (body.querySelector('input[name=otro]') || {}).value?.trim();
      if (!nombre) { msg.textContent = 'Escribe el modelo.'; msg.hidden = false; return false; }
      items.push({ pid: p ? p.id : '', nombre, cat: p ? p.cat : '', talla, cant: Math.max(1, Number(cantI.value.replace(/\D/g, '')) || 1) });
      p = null; otro = false; talla = ''; cantI.value = '1'; msg.hidden = true;
      const chg = body.querySelector('.picker .chg'); if (chg) chg.click();
      drawT(); drawItems(); return true;
    };
    addb.onclick = tomar;
    body.querySelector('#pitems').onclick = e => { const i = e.target.dataset.rmi; if (i != null) { items.splice(i, 1); drawItems(); } };
    if (p) api.choose(p);
    const ent = body.querySelector('[name=entrega]'); ent.onchange = () => body.querySelector('#dirw').hidden = ent.value !== 'Envío';
    body.querySelector('#fp').onsubmit = async e => {
      e.preventDefault();
      if (!tomar()) return;
      if (!items.length) { msg.textContent = 'Elige el producto.'; msg.hidden = false; return; }
      const fd = new FormData(e.target), f0 = items[0];
      const data = {
        items, pid: f0.pid, nombre: items.length > 1 ? `${f0.nombre} + ${items.length - 1} más` : f0.nombre, cat: f0.cat, talla: items.length > 1 ? '' : f0.talla,
        cant: items.reduce((a, it) => a + it.cant, 0),
        cliente: '', tel: fd.get('tel').trim(), anticipo: Number(String(fd.get('anticipo')).replace(/\D/g, '')) || 0,
        entrega: fd.get('entrega'), direccion: (fd.get('direccion') || '').trim(), nota: fd.get('nota').trim(),
        estado: 'pendiente', creadoPor: S.who, fecha: NOW
      };
      store.set('pedidos', store.newId('pedidos'), data).catch(err => toast('No se guardó: ' + err.message));
      closeSheet(); toast('Pedido guardado'); S.pedEst = 'pendiente'; if (S.tab !== 'pedidos') go('pedidos');
      avisar(['daniel', 'jero'], `🛒 Pedido nuevo de ${NOMBRE[S.who]}`, `${items.map(it => `${it.cant} × ${it.nombre}${it.talla ? ' talla ' + it.talla : ''}`).join('\n')}${data.tel ? '\nWhatsApp: ' + fmtTel(data.tel) : ''}${data.entrega === 'Envío' ? '\nEnvío ' + data.direccion : ''}${data.anticipo ? '\nAnticipo ' + money(data.anticipo) : ''}`, 'shopping_cart', 'pedidos');
    };
  });
}
async function cambiarPedido(id, estado) {
  const o = S.pedidos.find(x => x.id === id); if (!o) return;
  store.update('pedidos', id, [['estado', estado], ['cambio', NOW], ['cambioPor', S.who]]).catch(err => toast('Error: ' + err.message));
  const txt = { listo: 'listo para entregar', entregado: 'entregado', cancelado: 'cancelado', pendiente: 'de vuelta en pendientes' }[estado];
  toast('Pedido ' + txt);
  if (estado === 'listo' || estado === 'cancelado') avisar([o.creadoPor], `📦 Pedido ${txt}`, `${o.nombre}${o.talla ? ' talla ' + o.talla : ''} ${o.tel ? ' · ' + fmtTel(o.tel) : ''}`, 'package', 'pedidos');
}

/* ---------- reabastecer ---------- */
function sheetSurtir(pid) {
  let p = pid ? S.productos.get(pid) : null, otro = false;
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Pedir resurtido</h2>
    <form class="form" id="fs">
      ${pickerHTML('sp', true)}
      <label>Tallas<input class="inp" name="tallas"></label>
      <label>Cantidad<input class="inp" name="cant" inputmode="numeric"></label>
      <textarea class="inp" name="nota" rows="2" placeholder="Nota (opcional)" aria-label="Nota"></textarea>
      <button class="btn big" type="submit">Mandar al chat</button>
      <p class="mute" id="smsg"></p>
    </form>`, body => {
    const api = bindPicker(body.querySelector('.picker'), x => { otro = x === 'otro'; p = otro ? null : x; }, true);
    if (p) api.choose(p);
    body.querySelector('#fs').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const nombre = p ? p.nombre : (fd.get('otro') || '').trim();
      if (!nombre) { body.querySelector('#smsg').textContent = 'Elige o escribe el modelo.'; return; }
      const data = { pid: p ? p.id : '', nombre, tallas: fd.get('tallas').trim(), cant: Number(String(fd.get('cant')).replace(/\D/g, '')) || 0, nota: fd.get('nota').trim(), estado: 'pendiente', creadoPor: S.who, fecha: NOW };
      store.set('surtir', store.newId('surtir'), data).catch(err => toast('No se guardó: ' + err.message));
      closeSheet(); toast('Enviado al chat'); if (S.tab !== 'surtir') go('surtir'); else requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
      avisar(Object.keys(USERS), `📦 Resurtir (${NOMBRE[S.who]})`, `${nombre}${data.tallas ? '\nTallas: ' + data.tallas : ''}${data.cant ? ' · ' + data.cant + ' pzs' : ''}${data.nota ? '\n' + data.nota : ''}`, 'clipboard', 'surtir');
    };
  });
}
async function cambiarSurtir(id, estado) {
  const o = S.surtir.find(x => x.id === id); if (!o) return;
  store.update('surtir', id, [['estado', estado], ['cambio', NOW], ['cambioPor', S.who]]).catch(err => toast('Error: ' + err.message));
  toast(estado === 'pedido' ? 'Marcado como pedido' : 'Cancelado');
  if (estado === 'pedido') avisar(Object.keys(USERS), '🚚 Ya se pidió', `${o.nombre}${o.tallas ? ' · ' + o.tallas : ''}`, 'truck', 'surtir');
}
function sheetLlego(id) {
  const o = S.surtir.find(x => x.id === id); if (!o) return;
  const p = S.productos.get(o.pid);
  const rows = p ? tallasDe(p).map(t => [t, 0]) : [];
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Llegó: ${esc(o.nombre)}</h2>
    ${p ? `      <div id="lrows" class="form"></div><button type="button" class="linkbtn" id="ladd">+ Otra talla</button>`
      : '<p class="mute">No está en el catálogo.</p>'}
    <button class="btn big" id="lok">Marcar como llegado</button>`, body => {
    const lr = body.querySelector('#lrows');
    const draw = () => { if (lr) lr.innerHTML = rows.map(([t, n], i) => qtyRow(t, n, i, 'Piezas que llegaron', false)).join(''); };
    if (lr) {
      bindQty(lr, rows);
      lr.oninput = e => { const i = e.target.dataset.i; if (i == null) return; if (e.target.dataset.k === 't') rows[i][0] = e.target.value.trim(); else rows[i][1] = Number(e.target.value.replace(/\D/g, '')) || 0; };
      body.querySelector('#ladd').onclick = () => { rows.push(['', 0]); draw(); };
      draw();
    }
    body.querySelector('#lok').onclick = () => {
      const ops = [{ op: 'update', path: 'surtir', id, fields: [['estado', 'llego'], ['cambio', NOW], ['cambioPor', S.who]] }];
      const add = rows.filter(([t, n]) => t && n > 0);
      let total = 0;
      if (p && add.length) {
        const nuevas = add.map(r => r[0]).filter(t => !tallasDe(p).includes(t));
        const f = add.map(([t, n]) => { total += n; return [['stock', t], INC(n)]; });
        if (nuevas.length) f.push(['tallas', [...tallasDe(p), ...nuevas]]);
        if (p.tachado) { f.push(['tachado', false]); f.push(['tachadoPor', '']); }
        f.push(['actualizado', NOW]);
        ops.push({ op: 'update', path: 'productos', id: p.id, fields: f });
      }
      store.batch(ops).catch(err => toast('Error: ' + err.message));
      closeSheet(); toast(total ? `Llegó · +${total} ${total === 1 ? "pieza" : "piezas"} al stock` : 'Marcado como llegado');
      avisar(Object.keys(USERS), '✅ Ya llegó', `${o.nombre}${total ? ' · +' + total + ' pzs' : ''}`, 'white_check_mark', 'stock');
    };
  });
}

/* ---------- avisos de prueba, importar, exportar ---------- */
async function probar() {
  if (!S.ntfy || !S.ntfy[S.who]) return;
  if (!S.avisosUrl) { toast(S.realRol === 'admin' ? 'Primero conecta el servidor de avisos (abajo).' : 'Los avisos todavía no están conectados.'); return; }
  try { await enviarAviso([S.ntfy[S.who]], 'The Brothers', '¡Las notificaciones ya funcionan! 🔥', 'tada', ''); toast('Aviso enviado. Revisa ntfy.'); }
  catch { toast('El servidor de avisos no respondió.'); }
}
async function importar(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const msg = { set textContent(t) { toast(t); } };
  try {
    const o = JSON.parse(await f.text());
    const prods = o.productos || [];
    if (o.app !== 'thebrothers-apaseo' || !prods.length) throw new Error('formato');
    const existe = prods.filter(p => S.productos.has(p.id)).length;
    // Catálogo "reemplazar": los productos que no vienen en el archivo se borran.
    const ids = new Set(prods.map(p => p.id));
    const borrar = o.reemplazar ? [...S.productos.keys()].filter(id => !ids.has(id)) : [];
    if (!confirm(`Se van a cargar ${prods.length} productos${existe ? ` (${existe} ya existen y se actualizan sus datos, sin tocar el stock)` : ''}.${borrar.length ? `\n\nSe BORRAN ${borrar.length} productos que no vienen en el archivo.` : ''} ¿Continuar?`)) return;
    for (let i = 0; i < borrar.length; i += 20) await store.batch(borrar.slice(i, i + 20).map(id => ({ op: 'delete', path: 'productos', id })));
    let n = 0;
    for (let i = 0; i < prods.length; i += 12) {
      const ops = prods.slice(i, i + 12).map(p => {
        const { id, stock, ...rest } = p;
        const data = { ...rest, actualizado: NOW };
        if (!S.productos.has(id)) { data.stock = stock || {}; data.creado = NOW; }
        return { op: 'set', path: 'productos', id, data, merge: true };
      });
      await store.batch(ops); n += ops.length;
      toast(`Cargando… ${n} de ${prods.length}`);
    }
    toast(`Listo: ${n} productos cargados${borrar.length ? ` · ${borrar.length} borrados` : ''}`);
  } catch (err) {
    msg.textContent = err.message === 'formato' ? 'Ese archivo no es un catálogo de esta app.' : 'No se pudo cargar: ' + (err.message || err);
  }
}
async function exportar() {
  const out = { app: 'thebrothers-apaseo-respaldo', fecha: new Date().toISOString(), productos: [...S.productos.values()], pedidos: S.pedidos, surtir: S.surtir };
  try { out.ventas = await store.all('ventas'); } catch { }
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `respaldo-apaseo-${hoyStr()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator && store.kind === 'firebase') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

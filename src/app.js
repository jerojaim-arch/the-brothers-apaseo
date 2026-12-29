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
const CATS = ['Tenis', 'Chamarras', 'Gorras', 'Playeras', 'Pantalones', 'Otros'];
const PLURAL = { Tenis: ['par de tenis', 'pares de tenis'], Chamarras: ['chamarra', 'chamarras'], Gorras: ['gorra', 'gorras'], Playeras: ['playera', 'playeras'], Pantalones: ['pantalón', 'pantalones'], Otros: ['otro', 'otros'] };
const PRESETS = {
  Tenis: ['22', '22.5', '23', '23.5', '24', '24.5', '25', '25.5', '26', '26.5', '27', '27.5', '28', '28.5', '29', '30'],
  Ropa: ['S', 'M', 'L', 'XL'],
  Gorras: ['Ajustable']
};
const PAGOS = ['Efectivo', 'Transferencia', 'Tarjeta'];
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
  user: null, who: '', rol: '',
  productos: new Map(), pedidos: [], surtir: [], chat: [], ventas: [], ntfy: null, draft: '', soloAbiertos: false,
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
  if (!S.ntfy) return;
  const destinos = [...new Set(para)].filter(u => u && u !== S.who && S.ntfy[u]);
  const click = location.origin + location.pathname + (tab ? '#' + tab : '');
  for (const u of destinos) {
    try {
      await fetch('https://ntfy.sh/', {
        method: 'POST',
        body: JSON.stringify({ topic: S.ntfy[u], title: titulo, message: mensaje, tags: [tags], click, priority: 4 })
      });
    } catch (e) { console.warn('ntfy', e); }
  }
}
function randTopic(u) {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return 'tbapaseo-' + u + '-' + [...a].map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 18);
}

/* ============ login ============ */
store.onUser(async u => {
  S.unsubs.forEach(f => f()); S.unsubs = []; if (S.ventasUnsub) { S.ventasUnsub(); S.ventasUnsub = null; }
  if (!u) { S.user = null; showLogin(); return; }
  const who = (u.email || '').split('@')[0];
  if (!USERS[who]) { await store.logout(); showLogin('Este usuario no tiene acceso a la app.'); return; }
  S.user = u; S.who = who; S.rol = USERS[who];
  $('login').hidden = true; $('app').hidden = false;
  $('me').textContent = NOMBRE[who];
  document.body.dataset.rol = S.rol;
  startData();
  go(location.hash.slice(1) || 'hoy');
});

function showLogin(msg) {
  $('app').hidden = true; $('login').hidden = false;
  $('l-msg').textContent = msg || '';
  $('l-user').focus();
}
$('l-form').onsubmit = async e => {
  e.preventDefault();
  const u = norm($('l-user').value.trim()).replace(/\s+/g, '');
  const p = $('l-pass').value;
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
    S.productos = new Map(list.map(p => [p.id, p])); S.ready.productos = true; render();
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
  S.unsubs.push(store.watch('config', list => {
    const n = list.find(x => x.id === 'ntfy');
    S.ntfy = n || null;
    if (!n && S.rol === 'admin') {
      store.set('config', 'ntfy', { jero: randTopic('jero'), kilan: randTopic('kilan'), daniel: randTopic('daniel') }).catch(console.error);
    }
    if (S.tab === 'mas') render();
  }));
  watchVentas();
}
function watchVentas() {
  if (S.ventasUnsub) S.ventasUnsub();
  S.ventas = [];
  S.ventasUnsub = store.watch('ventas', list => { S.ventas = list; if (S.tab === 'hoy') render(); }, ['dia', '==', S.dia]);
}

/* ============ navegación ============ */
function go(tab) {
  if (!['hoy', 'stock', 'pedidos', 'surtir', 'mas'].includes(tab)) tab = 'hoy';
  S.tab = tab;
  if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
  document.querySelectorAll('nav.bottom button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  window.scrollTo(0, 0);
  render();
  if (tab === 'surtir') requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
document.querySelectorAll('nav.bottom button').forEach(b => b.onclick = () => go(b.dataset.tab));
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t && t !== S.tab) go(t); });

function render() {
  if (!S.user) return;
  const pendP = S.pedidos.filter(p => p.estado === 'pendiente').length;
  const pendS = S.surtir.filter(p => p.estado === 'pendiente').length;
  if (S.tab === 'surtir') marcarVisto();
  setBadge('b-pedidos', pendP); setBadge('b-surtir', pendS + sinLeer());
  const v = $('view');
  const ci = $('cmsg'), hadFocus = ci && document.activeElement === ci;
  const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 220;
  if (S.tab === 'hoy') v.innerHTML = viewHoy();
  else if (S.tab === 'stock') v.innerHTML = viewStock();
  else if (S.tab === 'pedidos') v.innerHTML = viewPedidos();
  else if (S.tab === 'surtir') v.innerHTML = viewSurtir();
  else v.innerHTML = viewMas();
  bindView();
  if (S.tab === 'surtir') {
    const n = $('cmsg'); if (n && hadFocus) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    if (nearBottom) window.scrollTo(0, document.body.scrollHeight);
  }
}
function setBadge(id, n) { const b = $(id); b.textContent = n; b.hidden = !n; }

/* ============ vista: HOY (ventas) ============ */
function viewHoy() {
  const vs = [...S.ventas].sort((a, b) => (store.toDate(b.fecha) || 0) - (store.toDate(a.fecha) || 0));
  let total = 0; const porCat = {}; const porVend = {}; let piezas = 0;
  for (const v of vs) {
    total += v.total || 0;
    porVend[v.vendedor] = (porVend[v.vendedor] || 0) + (v.total || 0);
    for (const it of v.items || []) { porCat[it.cat] = (porCat[it.cat] || 0) + it.cant; piezas += it.cant; }
  }
  const esHoy = S.dia === hoyStr();
  const resumen = CATS.filter(c => porCat[c]).map(c => `<span class="pill">${esc(plural(c, porCat[c]))}</span>`).join('') || '<span class="mute">Sin ventas todavía.</span>';
  const vend = Object.entries(porVend).map(([u, t]) => `<div class="row"><span>${esc(NOMBRE[u] || u)}</span><b>${money(t)}</b></div>`).join('');
  return `
  <div class="head">
    <h1>${esHoy ? 'Ventas de hoy' : 'Ventas'}</h1>
    <div class="daynav">
      <button class="chip sm" data-act="dia" data-d="-1" aria-label="Día anterior">‹</button>
      <input type="date" id="dia" value="${S.dia}" max="${hoyStr()}" aria-label="Día">
      <button class="chip sm" data-act="dia" data-d="1" aria-label="Día siguiente" ${esHoy ? 'disabled' : ''}>›</button>
    </div>
  </div>
  <p class="mute cap">${esc(diaTxt(S.dia))}</p>
  <div class="stats">
    <div class="stat glass"><small>Total vendido</small><strong>${money(total)}</strong></div>
    <div class="stat glass"><small>Piezas</small><strong>${piezas}</strong></div>
  </div>
  <section class="glass box"><h2>Lo que salió</h2><div class="pills">${resumen}</div></section>
  ${vend ? `<section class="glass box"><h2>Por vendedor</h2>${vend}</section>` : ''}
  ${can.vender() ? `<button class="btn big" data-act="venta">+ Registrar venta</button>` : ''}
  <h2 class="sec">Ventas (${vs.length})</h2>
  <div class="list">${vs.map(cardVenta).join('') || '<p class="empty">No hay ventas este día.</p>'}</div>`;
}
function cardVenta(v) {
  const items = (v.items || []).map(it => {
    const p = S.productos.get(it.pid);
    return `<div class="vitem">${thumb(p)}<div><b>${esc(it.nombre)}</b><small>${it.talla ? 'Talla ' + esc(it.talla) + ' · ' : ''}${it.cant} × ${money(it.precio)}</small></div></div>`;
  }).join('');
  return `<article class="glass item">
    <div class="ihead"><b class="amt">${money(v.total)}</b><span class="mute">${esc(horaTxt(v.fecha))} · ${esc(NOMBRE[v.vendedor] || v.vendedor)} · ${esc(v.pago || '')}</span></div>
    ${items}
    ${v.nota ? `<p class="note">${esc(v.nota)}</p>` : ''}
    ${can.borrar() ? `<div class="acts"><button class="btn danger sm" data-act="delventa" data-id="${esc(v.id)}">Cancelar venta</button></div>` : ''}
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
function matches(p, q) {
  if (!q) return true;
  const h = norm([p.nombre, p.marca, p.color, p.cat].join(' '));
  return norm(q).split(/\s+/).every(w => h.includes(w));
}
function viewStock() {
  const all = [...S.productos.values()];
  const list = all.filter(p => (S.cat === 'Todo' || p.cat === S.cat) && matches(p, S.q))
    .sort((a, b) => (!!a.tachado - !!b.tachado) || CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || String(a.nombre).localeCompare(b.nombre));
  const piezas = all.reduce((a, p) => a + stockTotal(p), 0);
  const agot = all.filter(p => p.tachado || (tallasDe(p).length && stockTotal(p) === 0)).length;
  return `
  <div class="head"><h1>Stock</h1>${can.editar() ? '<button class="btn" data-act="nuevo">+ Producto</button>' : ''}</div>
  <div class="stats">
    <div class="stat glass"><small>Modelos</small><strong>${all.length}</strong></div>
    <div class="stat glass"><small>Piezas</small><strong>${piezas}</strong></div>
    <div class="stat glass"><small>Agotados</small><strong>${agot}</strong></div>
  </div>
  <input class="search" id="q" type="search" placeholder="Buscar modelo, color, marca…" value="${esc(S.q)}" aria-label="Buscar">
  <div class="chips scroll" id="cats">${['Todo', ...CATS].map(c => `<button class="chip sm${c === S.cat ? ' on' : ''}" data-act="cat" data-c="${c}">${c}</button>`).join('')}</div>
  ${!S.ready.productos ? '<p class="empty">Cargando…</p>' : ''}
  ${S.ready.productos && !all.length ? `<p class="empty">Todavía no hay productos.${can.editar() ? ' Agrega uno con “+ Producto” o carga el catálogo desde la pestaña Más.' : ''}</p>` : ''}
  <div class="grid">${list.map(cardProd).join('')}</div>
  ${S.ready.productos && all.length && !list.length ? '<p class="empty">No hay productos con ese filtro.</p>' : ''}`;
}
function cardProd(p) {
  const tl = tallasDe(p); const tot = stockTotal(p);
  const pills = tl.map(t => { const n = Number((p.stock || {})[t]) || 0; return `<span class="tpill${n ? '' : ' out'}">${esc(t)}<b>${n}</b></span>`; }).join('');
  return `<button class="card glass${p.tachado ? ' tach' : ''}" data-act="prod" data-id="${esc(p.id)}">
    <div class="ph">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.nombre)}" loading="lazy">` : '<span class="none">Sin foto</span>'}
      ${p.tachado ? XMARK : ''}<span class="badge${tot && !p.tachado ? '' : ' red'}">${p.tachado ? 'Tachado' : tot ? tot + ' pzs' : 'Agotado'}</span></div>
    <div class="body"><span class="name">${esc(p.nombre)}</span>
      <span class="mute sm">${esc([p.cat, p.marca, p.color].filter(Boolean).join(' · '))}</span>
      <span class="price">${p.precio ? money(p.precio) : 'Sin precio'}</span>
      ${pills ? `<div class="tpills">${pills}</div>` : ''}</div>
  </button>`;
}

/* ============ vista: PEDIDOS ============ */
const PED_EST = [['pendiente', 'Pendientes'], ['listo', 'Listos'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados']];
function viewPedidos() {
  const list = S.pedidos.filter(p => p.estado === S.pedEst).sort((a, b) => (store.toDate(b.fecha) || 0) - (store.toDate(a.fecha) || 0));
  const cnt = e => S.pedidos.filter(p => p.estado === e).length;
  return `
  <div class="head"><h1>Pedidos</h1>${can.crear() ? '<button class="btn" data-act="pedido">+ Pedido</button>' : ''}</div>
  <p class="mute">Lo que piden los clientes.</p>
  <div class="chips scroll">${PED_EST.map(([k, l]) => `<button class="chip sm${k === S.pedEst ? ' on' : ''}" data-act="pedest" data-e="${k}">${l} (${cnt(k)})</button>`).join('')}</div>
  <div class="list">${list.map(cardPedido).join('') || '<p class="empty">Nada por aquí.</p>'}</div>`;
}
function cardPedido(o) {
  const p = S.productos.get(o.pid);
  const tel = String(o.tel || '').replace(/\D/g, '');
  const acts = [];
  if (o.estado === 'pendiente') acts.push(`<button class="btn sm" data-act="ped" data-id="${o.id}" data-e="listo">Ya está listo</button>`);
  if (o.estado === 'listo') acts.push(`<button class="btn sm" data-act="ped" data-id="${o.id}" data-e="entregado">Entregado</button>`);
  if (o.estado === 'pendiente' || o.estado === 'listo') acts.push(`<button class="btn ghost sm" data-act="ped" data-id="${o.id}" data-e="cancelado">Cancelar</button>`);
  if (o.estado === 'cancelado' || o.estado === 'entregado') acts.push(`<button class="btn ghost sm" data-act="ped" data-id="${o.id}" data-e="pendiente">Regresar a pendiente</button>`);
  if (can.borrar()) acts.push(`<button class="btn danger sm" data-act="delped" data-id="${o.id}">Borrar</button>`);
  return `<article class="glass item">
    <div class="vitem">${thumb(p, 'th lg')}<div><b>${esc(o.nombre)}</b>
      <small>${o.talla ? 'Talla ' + esc(o.talla) + ' · ' : ''}${o.cant || 1} pz${(o.cant || 1) > 1 ? 's' : ''}</small></div></div>
    <dl class="kv">
      <dt>Cliente</dt><dd>${esc(o.cliente || '—')}${tel ? ` · <a href="https://wa.me/52${tel.slice(-10)}" target="_blank" rel="noopener">WhatsApp ${esc(o.tel)}</a>` : ''}</dd>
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
  <div class="head"><h1>Chat</h1></div>
  <p class="mute">Jero, Kilan y Daniel. Lo que hay que resurtir también se pide aquí.</p>
  <div class="chips scroll">
    <button class="chip sm${S.soloAbiertos ? '' : ' on'}" data-act="chatall">Todo</button>
    <button class="chip sm${S.soloAbiertos ? ' on' : ''}" data-act="chatopen">Resurtidos abiertos (${abiertos.length})</button>
  </div>
  <div class="chat">${html || `<p class="empty">${S.soloAbiertos ? 'No hay nada pendiente de resurtir.' : 'Todavía no hay mensajes. Escribe el primero.'}</p>`}</div>
  <form class="composer" id="cform" autocomplete="off">
    ${can.crear() ? '<button type="button" class="cbtn" data-act="surtir" aria-label="Pedir resurtido de un producto" title="Pedir resurtido">📦</button>' : ''}
    <textarea id="cmsg" rows="1" placeholder="Escribe un mensaje…" aria-label="Mensaje">${esc(S.draft)}</textarea>
    <button type="submit" class="csend" aria-label="Enviar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg></button>
  </form>`;
}
function bubbleMsg(m) {
  const me = m.de === S.who;
  return `<div class="msg ${me ? 'me' : 'them'}">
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
  if (o.estado === 'pendiente') acts.push(`<button class="btn sm" data-act="sur" data-id="${o.id}" data-e="pedido">Ya lo pedí</button>`);
  if (o.estado === 'pendiente' || o.estado === 'pedido') {
    acts.push(`<button class="btn ${o.estado === 'pedido' ? '' : 'ghost '}sm" data-act="llego" data-id="${o.id}">Llegó</button>`);
    acts.push(`<button class="btn ghost sm" data-act="sur" data-id="${o.id}" data-e="cancelado">Cancelar</button>`);
  }
  if (can.borrar()) acts.push(`<button class="btn danger sm" data-act="delsur" data-id="${o.id}">Borrar</button>`);
  const cerrado = o.estado === 'llego' || o.estado === 'cancelado';
  return `<div class="msg ${me ? 'me' : 'them'} req${cerrado ? ' done' : ''}">
    <span class="who">${me ? 'Pediste resurtir' : esc(NOMBRE[o.creadoPor] || '') + ' pidió resurtir'}</span>
    <div class="bub">
      <div class="vitem">${thumb(p, 'th lg')}<div><b>${esc(o.nombre)}</b>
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
  <h1>Más</h1>
  <section class="glass box"><h2>${esc(NOMBRE[S.who])}</h2><p class="mute">${ROLTXT[S.rol]} · usuario <b>${esc(S.who)}</b></p>
    <button class="btn ghost" data-act="logout">Cerrar sesión</button></section>
  <section class="glass box"><h2>Notificaciones</h2>
    <p>Para que te lleguen avisos aunque la app esté cerrada:</p>
    <ol class="steps">
      <li>Instala la app <b>ntfy</b> (App Store o Play Store). Es gratis.</li>
      <li>Ábrela, toca <b>+</b> y en <b>Topic</b> pega este código:</li>
    </ol>
    ${topic ? `<div class="code"><code id="topic">${esc(topic)}</code><button class="btn sm" data-act="copytopic">Copiar</button></div>
    <ol class="steps" start="3"><li>Dale <b>Subscribe</b>. Listo.</li></ol>
    <button class="btn ghost" data-act="probar">Mandarme un aviso de prueba</button>
    <p class="mute sm">No compartas este código: quien lo tenga puede ver tus avisos.</p>`
      : '<p class="mute">Preparando… abre esta pestaña de nuevo en un momento.</p>'}
  </section>
  ${S.rol === 'admin' ? `
  <section class="glass box"><h2>Catálogo</h2>
    <p class="mute">Carga el archivo de catálogo que te pasé (fotos, nombres y precios).</p>
    <label class="btn ghost file">Cargar catálogo<input type="file" id="imp" accept=".json,application/json" hidden></label>
    <button class="btn ghost" data-act="exp">Descargar respaldo</button>
    <p id="imp-msg" class="mute"></p>
  </section>` : ''}
  <p class="mute sm center">The Brothers · Apaseo el Grande</p>`;
}

/* ============ eventos de las vistas ============ */
function bindView() {
  const q = $('q');
  if (q) q.oninput = () => { S.q = q.value; const pos = q.selectionStart; render(); const n = $('q'); n.focus(); n.setSelectionRange(pos, pos); };
  const dia = $('dia');
  if (dia) dia.onchange = () => { if (dia.value) { S.dia = dia.value; watchVentas(); render(); } };
  const imp = $('imp');
  if (imp) imp.onchange = importar;
  const cf = $('cform'), ci = $('cmsg');
  if (cf) {
    const grow = () => { ci.style.height = 'auto'; ci.style.height = Math.min(ci.scrollHeight, 140) + 'px'; };
    ci.oninput = () => { S.draft = ci.value; grow(); };
    ci.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); enviarMensaje(); } };
    cf.onsubmit = e => { e.preventDefault(); enviarMensaje(); ci.focus(); };
    grow();
  }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'cat') { S.cat = b.dataset.c; render(); }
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
  const s = $('sheet'); $('sheet-body').innerHTML = html;
  s.hidden = false; document.body.classList.add('lock');
  requestAnimationFrame(() => s.classList.add('open'));
  onReady && onReady($('sheet-body'));
}
function closeSheet() {
  const s = $('sheet'); s.classList.remove('open'); document.body.classList.remove('lock');
  setTimeout(() => { s.hidden = true; $('sheet-body').innerHTML = ''; }, 200);
}
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* Selector de producto con buscador y fotos */
function pickerHTML(name, allowOther) {
  return `<div class="picker" data-name="${name}">
    <input class="search" type="search" placeholder="Busca el modelo…" aria-label="Buscar producto">
    <ul class="plist" role="listbox"></ul>
    ${allowOther ? '<button type="button" class="linkbtn other">No está en la lista: escribir a mano</button>' : ''}
    <div class="picked" hidden></div>
  </div>`;
}
function bindPicker(root, onPick, allowOther) {
  const inp = root.querySelector('input'), ul = root.querySelector('.plist'), picked = root.querySelector('.picked');
  const draw = () => {
    const q = inp.value.trim();
    const list = [...S.productos.values()].filter(p => matches(p, q)).sort((a, b) => String(a.nombre).localeCompare(b.nombre)).slice(0, q ? 30 : 12);
    ul.innerHTML = list.map(p => `<li role="option" data-id="${esc(p.id)}">${thumb(p)}<span class="t">${esc(p.nombre)}<small>${esc([p.cat, p.color].filter(Boolean).join(' · '))} · ${stockTotal(p)} pzs${p.tachado ? ' · <em class="bad">tachado</em>' : ''}</small></span><span class="pr">${p.precio ? money(p.precio) : ''}</span></li>`).join('') || '<li class="mute">No encontré ese modelo.</li>';
  };
  const choose = (p, otro) => {
    inp.hidden = true; ul.hidden = true; const ob = root.querySelector('.other'); if (ob) ob.hidden = true;
    picked.hidden = false;
    picked.innerHTML = otro
      ? `<input class="inp" name="otro" placeholder="¿Qué modelo? (ej. Jordan 4 azul)" required><button type="button" class="linkbtn chg">Cambiar</button>`
      : `<div class="vitem">${thumb(p, 'th lg')}<div><b>${esc(p.nombre)}</b><small>${esc([p.cat, p.color].filter(Boolean).join(' · '))}${p.precio ? ' · ' + money(p.precio) : ''}</small></div></div><button type="button" class="linkbtn chg">Cambiar</button>`;
    picked.querySelector('.chg').onclick = () => { inp.hidden = false; ul.hidden = false; picked.hidden = true; if (ob) ob.hidden = false; inp.value = ''; draw(); inp.focus(); onPick(null); };
    if (otro) picked.querySelector('input').focus();
    onPick(otro ? 'otro' : p);
  };
  inp.oninput = draw;
  ul.onclick = e => { const li = e.target.closest('li[data-id]'); if (li) choose(S.productos.get(li.dataset.id)); };
  const ob = root.querySelector('.other'); if (ob) ob.onclick = () => choose(null, true);
  draw();
  return { choose };
}
function tallaChips(p, sel, showStock = true, allowFree = true) {
  const tl = p ? tallasDe(p) : [];
  return `<div class="chips wrap tsel">${tl.map(t => { const n = Number((p.stock || {})[t]) || 0; return `<button type="button" class="chip sm${t === sel ? ' on' : ''}${showStock && !n ? ' dim' : ''}" data-t="${esc(t)}">${esc(t)}${showStock ? ` <small>(${n})</small>` : ''}</button>`; }).join('')}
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
    ${p.img ? `<div class="bigwrap${p.tachado ? ' tach' : ''}"><img class="big" src="${esc(p.img)}" alt="${esc(p.nombre)}">${p.tachado ? XMARK : ''}</div>` : ''}
    <h2 class="t2">${esc(p.nombre)}</h2>
    ${p.tachado ? `<p class="tachnote">✕ Tachado del stock${p.tachadoPor ? ' por ' + esc(p.tachadoPor) : ''}</p>` : ''}
    <p class="mute">${esc([p.cat, p.marca, p.color].filter(Boolean).join(' · '))}</p>
    <p class="price lg">${p.precio ? money(p.precio) : 'Sin precio'}${p.minimo && S.rol !== 'jefe' ? ` <small class="mute">mínimo ${money(p.minimo)}</small>` : ''}</p>
    ${p.desc ? `<p>${esc(p.desc)}</p>` : ''}
    <h3>Stock por talla</h3>
    ${tl.length ? `<div class="tgrid">${tl.map(t => { const n = Number((p.stock || {})[t]) || 0; return `<div class="tcell${n ? '' : ' out'}"><span>${esc(t)}</span><b>${n}</b></div>`; }).join('')}</div>` : '<p class="mute">Sin tallas registradas.</p>'}
    <p class="mute">Total: <b>${stockTotal(p)}</b> piezas</p>
    <div class="acts col">
      ${can.crear() ? `<button class="btn ok" id="pr">+ Resurtir (sumar piezas)</button>` : ''}
      ${can.vender() ? `<button class="btn" id="pv">Vender</button>` : ''}
      ${can.crear() ? `<button class="btn ghost" id="pp">Hacer pedido de cliente</button><button class="btn ghost" id="ps">Pedir reabastecer</button>` : ''}
      ${can.editar() ? `<button class="btn ghost" id="pe">Editar producto y stock</button>` : ''}
      <button class="btn ${p.tachado ? 'ghost' : 'danger'}" id="px">${p.tachado ? 'Quitar la X (ya hay otra vez)' : '✕ Tachar del stock'}</button>
    </div>`, body => {
    const on = (i, f) => { const el = body.querySelector('#' + i); if (el) el.onclick = f; };
    on('pv', () => sheetVenta(p.id)); on('pp', () => sheetPedido(p.id)); on('ps', () => sheetSurtir(p.id)); on('pe', () => sheetEditar(p.id));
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

/* ---------- resurtir rápido: sumar piezas por talla ---------- */
function sheetResurtir(id) {
  const p = S.productos.get(id); if (!p) return;
  let tl = tallasDe(p);
  if (!tl.length) tl = p.cat === 'Gorras' ? ['Ajustable'] : [];
  const add = Object.fromEntries(tl.map(t => [t, 0]));
  const abiertos = S.surtir.filter(o => o.pid === p.id && (o.estado === 'pendiente' || o.estado === 'pedido'));
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <div class="vitem" style="margin-top:34px">${thumb(p, 'th lg')}<div><b>${esc(p.nombre)}</b><small>Tienes ${stockTotal(p)} pzs</small></div></div>
    <h2 class="t2">Resurtir</h2>
    <p class="mute">Toca + por cada pieza que llegó. Se suma a lo que ya hay.</p>
    <div id="rrows" class="steps-list"></div>
    <div class="chips wrap" id="rquick"></div>
    <div class="trow"><input class="inp" id="rnew" placeholder="Otra talla (ej. 27.5)" aria-label="Agregar otra talla"><button type="button" class="btn ghost sm" id="raddt">Agregar</button></div>
    ${abiertos.length ? `<label class="check"><input type="checkbox" id="rcerrar" checked> Marcar como llegado lo que estaba pedido en el chat (${abiertos.length})</label>` : ''}
    <button class="btn big" id="rok" disabled>Sumar al stock</button>`, body => {
    const rows = body.querySelector('#rrows'), ok = body.querySelector('#rok');
    const draw = () => {
      rows.innerHTML = Object.keys(add).map(t => {
        const n = Number((p.stock || {})[t]) || 0, a = add[t];
        return `<div class="stepper${a ? ' on' : ''}"><span class="tl">${esc(t)}<small>hay ${n}</small></span>
          <button type="button" class="sb" data-t="${esc(t)}" data-d="-1" aria-label="Quitar una de ${esc(t)}"${a ? '' : ' disabled'}>−</button>
          <b class="sv" aria-live="polite">${a ? '+' + a : '0'}</b>
          <button type="button" class="sb plus" data-t="${esc(t)}" data-d="1" aria-label="Sumar una de ${esc(t)}">+</button></div>`;
      }).join('') || '<p class="mute">Este producto no tiene tallas. Agrega una abajo.</p>';
      const tot = Object.values(add).reduce((x, y) => x + y, 0);
      const pre = p.cat === 'Tenis' ? PRESETS.Tenis : (p.cat === 'Chamarras' || p.cat === 'Playeras') ? PRESETS.Ropa : [];
      const libres = pre.filter(t => !(t in add));
      body.querySelector('#rquick').innerHTML = libres.length ? `<span class="mute sm" style="width:100%">Toca una talla para agregarla:</span>` + libres.map(t => `<button type="button" class="chip sm" data-q="${esc(t)}">+ ${esc(t)}</button>`).join('') : '';
      ok.disabled = !tot; ok.textContent = tot ? `Sumar ${tot} ${tot === 1 ? 'pieza' : 'piezas'} al stock` : 'Sumar al stock';
    };
    rows.onclick = e => { const b = e.target.closest('.sb'); if (!b) return; const t = b.dataset.t; add[t] = Math.max(0, (add[t] || 0) + Number(b.dataset.d)); draw(); };
    body.querySelector('#rquick').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; add[b.dataset.q] = 1; draw(); };
    const nt = body.querySelector('#rnew');
    const addT = () => { const t = nt.value.trim(); if (!t) return; if (!(t in add)) add[t] = 1; else add[t]++; nt.value = ''; draw(); };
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
function sheetEditar(id) {
  const p = id ? S.productos.get(id) : { cat: 'Tenis', tallas: [], stock: {} };
  let img = p.img || '';
  const rows = tallasDe(p).map(t => [t, Number((p.stock || {})[t]) || 0]);
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">${id ? 'Editar producto' : 'Nuevo producto'}</h2>
    <form id="fe" class="form">
      <label class="photo">${img ? `<img src="${esc(img)}" alt="">` : '<span>📷 Tomar o elegir foto</span>'}<input type="file" accept="image/*" hidden id="fe-img"></label>
      <label>Nombre<input class="inp" name="nombre" required value="${esc(p.nombre || '')}" placeholder="Ej. Air Force 1 Blanco"></label>
      <div class="two"><label>Tipo<select class="inp" name="cat">${CATS.map(c => `<option${c === p.cat ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Marca<input class="inp" name="marca" value="${esc(p.marca || '')}" placeholder="Nike"></label></div>
      <label>Color<input class="inp" name="color" value="${esc(p.color || '')}" placeholder="Blanco"></label>
      <div class="two"><label>Precio<input class="inp" name="precio" inputmode="numeric" value="${esc(p.precio ?? '')}" placeholder="1000"></label>
      <label>Mínimo (regateo)<input class="inp" name="minimo" inputmode="numeric" value="${esc(p.minimo ?? '')}" placeholder="950"></label></div>
      <label>Descripción<textarea class="inp" name="desc" rows="2">${esc(p.desc || '')}</textarea></label>
      <fieldset><legend>Tallas y piezas</legend>
        <div class="chips wrap"><button type="button" class="chip sm" data-pre="Tenis">Tallas de tenis</button><button type="button" class="chip sm" data-pre="Ropa">S M L XL</button><button type="button" class="chip sm" data-pre="Gorras">Ajustable</button></div>
        <div id="trows"></div>
        <button type="button" class="linkbtn" id="tadd">+ Agregar talla</button>
      </fieldset>
      <button class="btn big" type="submit">Guardar</button>
      ${id ? '<button class="btn danger" type="button" id="fe-del">Eliminar producto</button>' : ''}
      <p class="mute" id="fe-msg"></p>
    </form>`, body => {
    const tr = body.querySelector('#trows');
    const draw = () => { tr.innerHTML = rows.map(([t, n], i) => `<div class="trow"><input class="inp" value="${esc(t)}" data-i="${i}" data-k="t" placeholder="Talla" aria-label="Talla"><input class="inp num" value="${n}" inputmode="numeric" data-i="${i}" data-k="n" aria-label="Piezas"><button type="button" class="x sm" data-rm="${i}" aria-label="Quitar">×</button></div>`).join('') || '<p class="mute sm">Sin tallas. Usa los botones de arriba o “Agregar talla”.</p>'; };
    tr.oninput = e => { const i = e.target.dataset.i; if (i == null) return; if (e.target.dataset.k === 't') rows[i][0] = e.target.value; else rows[i][1] = Number(e.target.value.replace(/\D/g, '')) || 0; };
    tr.onclick = e => { const r = e.target.dataset.rm; if (r != null) { rows.splice(r, 1); draw(); } };
    body.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { for (const t of PRESETS[b.dataset.pre]) if (!rows.some(r => r[0] === t)) rows.push([t, 0]); draw(); });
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
        nombre: fd.get('nombre').trim(), cat: fd.get('cat'), marca: fd.get('marca').trim(), color: fd.get('color').trim(),
        precio: Number(String(fd.get('precio')).replace(/\D/g, '')) || 0, minimo: Number(String(fd.get('minimo')).replace(/\D/g, '')) || 0,
        desc: fd.get('desc').trim(), tallas: [...new Set(clean.map(r => r[0]))], stock, img, actualizado: NOW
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

/* ---------- registrar venta ---------- */
function sheetVenta(pid) {
  const cart = [];
  let cur = { p: pid ? S.productos.get(pid) : null, talla: '', cant: 1, precio: 0 };
  if (cur.p) cur.precio = cur.p.precio || 0;
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Registrar venta</h2>
    <div id="cart"></div>
    <div class="form" id="vf">
      <h3 id="vh">Producto</h3>
      ${pickerHTML('vp')}
      <div id="vdet"></div>
    </div>
    <div class="form" id="vend" hidden>
      <label>Forma de pago<div class="chips wrap" id="pago">${PAGOS.map((p, i) => `<button type="button" class="chip sm${i ? '' : ' on'}" data-p="${p}">${p}</button>`).join('')}</div></label>
      <label>Nota (opcional)<input class="inp" id="vnota" placeholder="Ej. promo chamarra + AF1"></label>
      <div class="total">Total <b id="vtot">$0</b></div>
      <button class="btn big" id="vsave">Guardar venta</button>
      <p class="mute" id="vmsg"></p>
    </div>`, body => {
    let pago = PAGOS[0];
    const det = body.querySelector('#vdet');
    const drawCart = () => {
      body.querySelector('#cart').innerHTML = cart.map((it, i) => `<div class="glass citem">${thumb(S.productos.get(it.pid))}<div><b>${esc(it.nombre)}</b><small>${it.talla ? 'Talla ' + esc(it.talla) + ' · ' : ''}${it.cant} × ${money(it.precio)}</small></div><button class="x sm" data-rmc="${i}" aria-label="Quitar">×</button></div>`).join('');
      body.querySelector('#vend').hidden = !cart.length;
      body.querySelector('#vh').textContent = cart.length ? 'Agregar otro producto (opcional)' : 'Producto';
      body.querySelector('#vtot').textContent = money(cart.reduce((a, it) => a + it.cant * it.precio, 0));
    };
    body.querySelector('#cart').onclick = e => { const i = e.target.dataset.rmc; if (i != null) { cart.splice(i, 1); drawCart(); } };
    const drawDet = () => {
      if (!cur.p) { det.innerHTML = ''; return; }
      const p = cur.p;
      det.innerHTML = `
        <label>Talla</label>${tallaChips(p, cur.talla)}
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
    body.querySelector('#pago').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; pago = b.dataset.p; body.querySelectorAll('#pago .chip').forEach(x => x.classList.toggle('on', x === b)); };
    body.querySelector('#vsave').onclick = async () => {
      if (cur.p && !cart.length) return;
      const total = cart.reduce((a, it) => a + it.cant * it.precio, 0);
      const vid = store.newId('ventas');
      const ops = [{ op: 'set', path: 'ventas', id: vid, data: { fecha: NOW, dia: hoyStr(), vendedor: S.who, items: cart, total, pago, nota: body.querySelector('#vnota').value.trim() } }];
      const dec = {};
      for (const it of cart) if (it.talla && S.productos.get(it.pid) && it.talla in (S.productos.get(it.pid).stock || {})) { const k = it.pid + '\u0000' + it.talla; dec[k] = (dec[k] || 0) + it.cant; }
      const byP = {};
      for (const k in dec) { const [pid, t] = k.split('\u0000'); (byP[pid] ||= []).push([['stock', t], INC(-dec[k])]); }
      for (const pid in byP) ops.push({ op: 'update', path: 'productos', id: pid, fields: [...byP[pid], ['actualizado', NOW]] });
      body.querySelector('#vsave').disabled = true;
      try {
        store.batch(ops).catch(err => toast('No se guardó la venta: ' + err.message));
        closeSheet(); toast('Venta guardada · ' + money(total));
        if (S.who !== 'jero') avisar(['jero'], `💵 Venta de ${NOMBRE[S.who]}: ${money(total)}`, cart.map(it => `${it.cant} × ${it.nombre}${it.talla ? ' (' + it.talla + ')' : ''}`).join('\n'), 'moneybag', 'hoy');
        if (S.dia !== hoyStr()) { S.dia = hoyStr(); watchVentas(); }
      } catch (err) { body.querySelector('#vmsg').textContent = 'Error: ' + err.message; body.querySelector('#vsave').disabled = false; }
    };
    drawCart(); drawDet();
  });
}
async function cancelarVenta(id) {
  const v = S.ventas.find(x => x.id === id); if (!v) return;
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
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Pedido de cliente</h2>
    <form class="form" id="fp">
      <h3>¿Qué pide?</h3>${pickerHTML('pp', true)}
      <div id="pt"></div>
      <label>Cantidad<input class="inp" name="cant" inputmode="numeric" value="1"></label>
      <h3>Cliente</h3>
      <label>Nombre<input class="inp" name="cliente" required placeholder="Ej. Juan Pérez"></label>
      <label>Teléfono / WhatsApp<input class="inp" name="tel" inputmode="tel" placeholder="10 dígitos"></label>
      <label>Anticipo<input class="inp" name="anticipo" inputmode="numeric" placeholder="300"></label>
      <label>Entrega<select class="inp" name="entrega"><option>Recoge en tienda</option><option>Envío</option></select></label>
      <label id="dirw" hidden>Dirección / ciudad<input class="inp" name="direccion" placeholder="Ej. Celaya, col. Centro"></label>
      <label>Nota<textarea class="inp" name="nota" rows="2" placeholder="Opcional"></textarea></label>
      <button class="btn big" type="submit">Guardar pedido</button>
      <p class="mute" id="pmsg"></p>
    </form>`, body => {
    const pt = body.querySelector('#pt');
    const drawT = () => { pt.innerHTML = (p || otro) ? `<label>Talla ${p && p.cat === 'Gorras' ? '(opcional)' : ''}</label>${tallaChips(p, talla, false)}` : ''; const b = pt.querySelector('.tsel'); if (b) bindTallas(b, t => talla = t); };
    const api = bindPicker(body.querySelector('.picker'), x => { otro = x === 'otro'; p = otro ? null : x; talla = ''; drawT(); }, true);
    if (p) api.choose(p);
    const ent = body.querySelector('[name=entrega]'); ent.onchange = () => body.querySelector('#dirw').hidden = ent.value !== 'Envío';
    body.querySelector('#fp').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const nombre = p ? p.nombre : (fd.get('otro') || '').trim();
      if (!nombre) { body.querySelector('#pmsg').textContent = 'Elige o escribe el modelo.'; return; }
      const data = {
        pid: p ? p.id : '', nombre, cat: p ? p.cat : '', talla, cant: Math.max(1, Number(String(fd.get('cant')).replace(/\D/g, '')) || 1),
        cliente: fd.get('cliente').trim(), tel: fd.get('tel').trim(), anticipo: Number(String(fd.get('anticipo')).replace(/\D/g, '')) || 0,
        entrega: fd.get('entrega'), direccion: (fd.get('direccion') || '').trim(), nota: fd.get('nota').trim(),
        estado: 'pendiente', creadoPor: S.who, fecha: NOW
      };
      store.set('pedidos', store.newId('pedidos'), data).catch(err => toast('No se guardó: ' + err.message));
      closeSheet(); toast('Pedido guardado'); S.pedEst = 'pendiente'; if (S.tab !== 'pedidos') go('pedidos');
      avisar(['daniel', 'jero'], `🛒 Pedido nuevo de ${NOMBRE[S.who]}`, `${data.cant} × ${nombre}${talla ? ' talla ' + talla : ''}\nCliente: ${data.cliente}${data.entrega === 'Envío' ? ' · Envío ' + data.direccion : ''}${data.anticipo ? '\nAnticipo ' + money(data.anticipo) : ''}`, 'shopping_cart', 'pedidos');
    };
  });
}
async function cambiarPedido(id, estado) {
  const o = S.pedidos.find(x => x.id === id); if (!o) return;
  store.update('pedidos', id, [['estado', estado], ['cambio', NOW], ['cambioPor', S.who]]).catch(err => toast('Error: ' + err.message));
  const txt = { listo: 'listo para entregar', entregado: 'entregado', cancelado: 'cancelado', pendiente: 'de vuelta en pendientes' }[estado];
  toast('Pedido ' + txt);
  if (estado === 'listo' || estado === 'cancelado') avisar([o.creadoPor], `📦 Pedido ${txt}`, `${o.nombre}${o.talla ? ' talla ' + o.talla : ''} · ${o.cliente}`, 'package', 'pedidos');
}

/* ---------- reabastecer ---------- */
function sheetSurtir(pid) {
  let p = pid ? S.productos.get(pid) : null, otro = false;
  openSheet(`
    <button class="x" data-act="close" aria-label="Cerrar">×</button>
    <h2 class="t2">Pedir resurtido</h2>
    <p class="mute">Sale en el chat para los tres.</p>
    <form class="form" id="fs">
      <h3>¿Qué falta?</h3>${pickerHTML('sp', true)}
      <label>Tallas que faltan<input class="inp" name="tallas" placeholder="Ej. 26, 27 y 28"></label>
      <label>Cantidad aproximada<input class="inp" name="cant" inputmode="numeric" placeholder="Ej. 6"></label>
      <label>Nota<textarea class="inp" name="nota" rows="2" placeholder="Ej. se acabaron, los piden mucho"></textarea></label>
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
    ${p ? `<p class="mute">¿Cuántas piezas llegaron de cada talla? Se suman al stock.</p>
      <div id="lrows" class="form"></div><button type="button" class="linkbtn" id="ladd">+ Otra talla</button>`
      : '<p class="mute">Este modelo no está en el catálogo. Si quieres llevar su stock, agrégalo como producto nuevo.</p>'}
    <button class="btn big" id="lok">Marcar como llegado</button>`, body => {
    const lr = body.querySelector('#lrows');
    const draw = () => { if (lr) lr.innerHTML = rows.map(([t, n], i) => `<div class="trow"><input class="inp" value="${esc(t)}" data-i="${i}" data-k="t" aria-label="Talla"><input class="inp num" value="${n || ''}" placeholder="0" inputmode="numeric" data-i="${i}" data-k="n" aria-label="Piezas que llegaron"></div>`).join(''); };
    if (lr) {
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
      closeSheet(); toast(total ? `Llegó · +${total} piezas al stock` : 'Marcado como llegado');
      avisar(Object.keys(USERS), '✅ Ya llegó', `${o.nombre}${total ? ' · +' + total + ' pzs' : ''}`, 'white_check_mark', 'stock');
    };
  });
}

/* ---------- avisos de prueba, importar, exportar ---------- */
async function probar() {
  if (!S.ntfy || !S.ntfy[S.who]) return;
  try {
    await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: S.ntfy[S.who], title: 'The Brothers', message: '¡Las notificaciones ya funcionan! 🔥', tags: ['tada'], click: location.origin + location.pathname }) });
    toast('Aviso enviado. Revisa ntfy.');
  } catch { toast('No se pudo enviar. ¿Tienes internet?'); }
}
async function importar(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const msg = { set textContent(t) { toast(t); } };
  try {
    const o = JSON.parse(await f.text());
    const prods = o.productos || [];
    if (o.app !== 'thebrothers-apaseo' || !prods.length) throw new Error('formato');
    const existe = prods.filter(p => S.productos.has(p.id)).length;
    if (!confirm(`Se van a cargar ${prods.length} productos${existe ? ` (${existe} ya existen y se actualizan sus datos, sin tocar el stock)` : ''}. ¿Continuar?`)) return;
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
    toast(`Listo: ${n} productos cargados`);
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

// Servidor de avisos de The Brothers (Cloudflare Worker).
// La app le manda el aviso y este lo pasa a ntfy.sh, porque ntfy.sh ya no acepta avisos desde páginas web.
const ORIGEN = 'https://jerojaim-arch.github.io';
const APP = ORIGEN + '/the-brothers-apaseo/';

export default {
  async fetch(req) {
    const cors = {
      'Access-Control-Allow-Origin': ORIGEN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST' || req.headers.get('Origin') !== ORIGEN) return new Response('No', { status: 403, headers: cors });
    let d;
    try { d = await req.json(); } catch { return new Response('Mal', { status: 400, headers: cors }); }
    const topics = (Array.isArray(d.topics) ? d.topics : [])
      .filter(t => /^tbapaseo-[a-z]+-[a-z0-9]{6,40}$/.test(t)).slice(0, 3);
    const tab = /^[a-z]{2,10}$/.test(d.tab || '') ? '#' + d.tab : '';
    const res = await Promise.all(topics.map(topic => fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic,
        title: String(d.title || 'The Brothers').slice(0, 120),
        message: String(d.message || '').slice(0, 1000),
        tags: [String(d.tags || 'bell').slice(0, 30)],
        click: APP + tab,
        priority: 4
      })
    })));
    const ok = res.every(r => r.ok);
    return new Response(ok ? 'ok' : 'ntfy fallo', { status: ok ? 200 : 502, headers: cors });
  }
};

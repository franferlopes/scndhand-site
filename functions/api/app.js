// Anonymous usage from the ScndHand app, only when the person said yes in the app.
// Body: {id, v, os, lang, events: [{e, d, n}]}. Only known event names and short details
// are kept; no IP, no names, no emails, no call content.
const EVENTS = new Set(['app_open', 'rec_start', 'rec_done', 'transcribed', 'summary', 'card_shown', 'card_record',
  'card_dismiss', 'card_never', 'connect', 'disconnect', 'feature', 'error', 'updated', 'usage_on']);
const clean = (s, n) => (typeof s === 'string' ? s.replace(/[^\w .:+\-/()]/g, '').slice(0, n) : null) || null;

export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204 });
  if (!env.DB) return done;
  let b;
  try { b = JSON.parse((await request.text()).slice(0, 8192)); } catch { return done; }
  const id = clean(b && b.id, 40);
  if (!id || !/^[a-f0-9-]{16,40}$/.test(id)) return done;
  const evs = Array.isArray(b.events) ? b.events.slice(0, 30) : [];
  const country = request.cf && request.cf.country ? String(request.cf.country).slice(0, 2) : null;
  const stmt = env.DB.prepare(`INSERT INTO app_events (install, version, os, lang, event, detail, value, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const rows = evs.filter((x) => x && EVENTS.has(x.e)).map((x) => stmt.bind(id, clean(b.v, 20), clean(b.os, 40), clean(b.lang, 5),
    x.e, clean(x.d, 60), Number.isFinite(x.n) ? Math.max(-1e7, Math.min(1e7, x.n)) : null, country));
  if (rows.length) waitUntil(env.DB.batch(rows).catch(() => {}));
  return done;
}

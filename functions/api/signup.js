// The name and email someone typed on the ScndHand app's welcome screen.
// Body: {name, email, os, v, lang, news}. One row per email; a repeat updates it.
const clean = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : '') || null;

export async function onRequestPost({ request, env }) {
  const done = (status = 204) => new Response(null, { status });
  if (!env.DB) return done();
  let b;
  try { b = JSON.parse((await request.text()).slice(0, 4096)); } catch { return done(400); }
  const email = (clean(b && b.email, 200) || '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return done(400);
  const country = request.cf && request.cf.country ? String(request.cf.country).slice(0, 2) : null;
  const now = new Date().toISOString().slice(0, 19) + 'Z';
  await env.DB.prepare(`INSERT INTO signups (email, name, os, version, lang, country, news, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, os = excluded.os, version = excluded.version, lang = excluded.lang,
      country = COALESCE(excluded.country, signups.country), news = MAX(signups.news, excluded.news), last_seen = excluded.last_seen`)
    .bind(email, clean(b.name, 120), clean(b.os, 40), clean(b.v, 20), clean(b.lang, 5), country, b.news ? 1 : 0, now)
    .run().catch(() => {});
  return done();
}

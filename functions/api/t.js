// Browser beacon from assets/t.js: page views and clicks. No cookies; the visitor code is a
// hash of IP + browser + a daily salt, so it changes every day and the IP is never stored.
import { classify, clip, where, visitorId, deviceOf, referrerHost } from '../../lib/analytics.js';
import { isDatacenter } from '../../lib/datacenters.js';

export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204 });
  const ua = request.headers.get('user-agent') || '';
  const host = new URL(request.url).hostname;
  if (!env.DB || !ua || classify(ua, '/') || /^(localhost|127\.0\.0\.1)$/.test(host)) return done;

  let e;
  try { e = JSON.parse((await request.text()).slice(0, 2048)); } catch { return done; }
  const type = e && (e.t === 'view' || e.t === 'click') ? e.t : null;
  const p = clip(e && e.p, 300);
  if (!type || !p || !p.startsWith('/') || p.startsWith('/admin')) return done;

  const loc = where(request);
  // Automated browsers from cloud networks run this beacon too (Jan 2027: more than half of all "people").
  // Log their page views with the bots, not as visitors.
  if (isDatacenter(loc.network)) {
    if (type === 'view') waitUntil(env.DB.prepare(
      `INSERT INTO bot_hits (bot, category, path, blocked, user_agent, ip, country, network) VALUES (?, 'other', ?, 0, ?, ?, ?, ?)`
    ).bind('Automated browser (cloud network)', p, ua.slice(0, 400), request.headers.get('cf-connecting-ip') || null, loc.country, loc.network).run().catch(() => {}));
    return done;
  }
  const salt = env.ANALYTICS_SALT || env.STATS_PASSWORD || 'scndhand';
  const vid = await visitorId(salt, request.headers.get('cf-connecting-ip') || '', ua);
  const campaign = clip((clip(e.c, 60) || '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, ''), 60);
  waitUntil(env.DB.prepare(
    `INSERT INTO site_events (type, path, label, href, referrer_host, visitor, device, country, city, network, visit_n, campaign)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    type, p,
    type === 'click' ? clip(e.l, 120) : null,
    type === 'click' ? clip(e.h, 300) : null,
    type === 'view' ? referrerHost(e.r, host) : null,
    vid, deviceOf(ua), loc.country, loc.city, loc.network,
    type === 'view' && Number.isInteger(e.v) && e.v > 0 ? Math.min(e.v, 9999) : null,
    campaign
  ).run().catch(() => {}));
  return done;
}

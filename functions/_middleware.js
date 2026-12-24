// Every request passes here: bots are logged (server side, they rarely run JavaScript)
// and scanners, SEO tools and anonymous scripts are refused. People pass straight through.
import { classify, isBlocked, ASSET, where } from '../lib/analytics.js';

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  // One address: scndhand.com and the pages.dev production host go to www (same banner, same stats).
  if (url.hostname === 'scndhand.com' || url.hostname === 'scndhand-site.pages.dev') {
    url.hostname = 'www.scndhand.com';
    return Response.redirect(url.toString(), 301);
  }
  if (path.startsWith('/api/') || path.startsWith('/admin')) return next();

  const ua = request.headers.get('user-agent') || '';
  const hit = classify(ua, path);
  if (!hit) return next();
  const blocked = isBlocked(hit) && path !== '/robots.txt';

  if (env.DB && (hit.category === 'scanner' || !ASSET.test(path))) {
    const loc = where(request);
    context.waitUntil(
      env.DB.prepare(
        `INSERT INTO bot_hits (bot, category, path, blocked, user_agent, ip, country, network) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(hit.bot, hit.category, path.slice(0, 300), blocked ? 1 : 0, ua.slice(0, 400) || null,
        request.headers.get('cf-connecting-ip'), loc.country, loc.network).run().catch(() => {})
    );
  }
  if (blocked) return new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain' } });
  return next();
}

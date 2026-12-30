// /admin/stats: ScndHand site dashboard. Protected by STATS_PASSWORD (any username).
// Same idea as the NODE dashboard, plus a download funnel, real downloads and an AI visibility section.

import { TRACKED_LINKS } from '../../lib/tracked-links.js';

const AI_HOSTS = /(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|you\.com|phind\.com|meta\.ai|chat\.mistral\.ai|deepseek\.com|grok\.com|duck\.ai)$/;
const AI_TAGS = /^(chatgpt|openai|perplexity|claude|gemini|copilot)/;

// Automated browsers run from data centres (cloud servers, proxy companies). They run the page's
// JavaScript like a person would, so they reach site_events; their network gives them away.
// Not listed on purpose: Cloudflare, Akamai Technologies and Fastly (iCloud Private Relay users).
const DC_NETWORKS = ['amazon', 'google llc', 'google cloud', 'digitalocean', 'ovh', 'hetzner', 'connected cloud', 'linode', 'vultr', 'choopa', 'constant company',
  'contabo', 'scaleway', 'online s.a.s', 'oracle', 'alibaba', 'tencent', 'huawei cloud', 'leaseweb', 'm247', 'datacamp', 'palo alto networks', 'code200', 'hostroyale',
  '3xk tech', 'logicweb', 'eveo', 'truview', 'hostinger', 'hosting', 'server', 'data center', 'datacenter', 'data services', 'colocation', 'vps'];
const DC_SQL = '(' + DC_NETWORKS.map((w) => `network LIKE '%${w}%'`).join(' OR ') + ')';
const HUMAN = `(network IS NULL OR NOT ${DC_SQL})`;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-GB');
const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) + ' ' : '');
const countryName = (cc) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc); } catch { return cc || 'Unknown'; } };

function unauthorized() {
  return new Response('Login needed', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="ScndHand stats", charset="UTF-8"' } });
}

function authorised(request, env) {
  const secret = String(env.STATS_PASSWORD || "").replace(/[\r\n]+$/, "");
  if (!secret) return false;
  const h = request.headers.get('authorization') || '';
  if (!h.startsWith('Basic ')) return false;
  try {
    const pass = atob(h.slice(6)).split(':').slice(1).join(':');
    // constant-time-ish compare
    const a = new TextEncoder().encode(pass), b = new TextEncoder().encode(secret);
    if (a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  } catch { return false; }
}

function table(head, rows, empty = 'Nothing yet in this period.', left = 1) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  return `<table><thead><tr>${head.map((h, i) => `<th${i >= left ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c, i) => `<td${i >= left ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function sessions(events) {
  // One visit = one person's events with no gap over 30 minutes.
  const byVisitor = new Map();
  for (const e of events) { if (!byVisitor.has(e.visitor)) byVisitor.set(e.visitor, []); byVisitor.get(e.visitor).push(e); }
  const out = [];
  for (const list of byVisitor.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    let cur = null, last = 0;
    for (const e of list) {
      const t = Date.parse(e.created_at);
      if (!cur || t - last > 30 * 60e3) { cur = { steps: [], first: e }; out.push(cur); }
      cur.steps.push(e); last = t;
    }
  }
  return out;
}

const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 2) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`;
};

// ---- One dashboard, several sites. Add a site here: its own dashboard is fetched with its
// password (a Cloudflare secret) and shown under its tab, so each site keeps all its sections.
const SITES = [
  { id: 'scndhand', name: 'ScndHand' },
  { id: 'node', name: 'NODE', url: 'https://www.nodeengineering.club/admin/stats', secret: 'NODE_STATS_PASSWORD', origin: 'https://www.nodeengineering.club/', frame: true },
];
const HUB = 'https://www.scndhand.com/admin/stats';

function siteBar(current, days) {
  return `<nav class="hubbar" style="position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:6px;padding:10px 16px;background:#111;font:500 13px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<span style="color:#888;margin-right:8px">Site stats</span>${SITES.map((s) => `<a href="${HUB}?site=${s.id}&days=${days}" style="padding:7px 14px;border-radius:99px;text-decoration:none;${s.id === current ? 'background:#fff;color:#111' : 'color:#ddd;border:1px solid #333'}">${s.name}</a>`).join('')}</nav>`;
}

// NODE's dashboard is loaded by the owner's own browser in a frame (Cloudflare turns server-to-server
// requests away), with a key signed by the shared password that expires in 10 minutes.
async function signedFrame(site, days, env, shell, msg) {
  const pw = String(env[site.secret] || '').replace(/[\r\n]+$/, '');
  if (!pw) return msg(`${site.name}'s stats password isn't saved here yet.`);
  const exp = Math.floor(Date.now() / 1000) + 600;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`node-stats-hub:${exp}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const src = `${site.url}?days=${days}&hub=${exp}.${sig}`;
  return shell(`<iframe title="${site.name} stats" src="${esc(src)}" referrerpolicy="no-referrer" style="display:block;border:0;width:100%;height:calc(100vh - 47px)"></iframe>`);
}

async function otherSite(site, days, env) {
  const pw = String(env[site.secret] || '').replace(/[\r\n]+$/, '');
  const shell = (body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${site.name} · Site stats</title><style>html,body{margin:0;height:100%;background:#fafaf8}</style></head><body>${siteBar(site.id, days)}${body}</body></html>`;
  const msg = (t) => shell(`<p style="font:15px/1.5 -apple-system,sans-serif;max-width:640px;margin:48px auto;padding:0 24px">${t}</p>`);
  if (site.frame) return signedFrame(site, days, env, shell, msg);
  if (!pw) return msg(`${site.name}'s stats password isn't saved here yet.`);
  // A site on a free host (NODE on Render) sleeps when nobody visits; waking takes up to a minute
  // and answers 502/503/504 meanwhile. Keep asking for a while, then show a page that retries itself.
  const get = () => fetch(`${site.url}?days=${days}`, { headers: { authorization: 'Basic ' + btoa('hub:' + pw), 'user-agent': 'Mozilla/5.0 (compatible; ScndHand stats hub)' }, redirect: 'manual' });
  const waking = (st) => st === 502 || st === 503 || st === 504;
  let r = null;
  const until = Date.now() + 45000;
  while (true) {
    try { r = await get(); } catch { r = null; }
    if (r && !waking(r.status)) break;
    if (Date.now() > until) break;
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  if (!r || waking(r.status)) return shell(`<meta http-equiv="refresh" content="10"><p style="font:15px/1.5 -apple-system,sans-serif;max-width:640px;margin:48px auto;padding:0 24px">${site.name}'s site is waking up (its server sleeps when nobody visits). This page tries again by itself every 10 seconds.</p>`);
  if (r.status === 401) return msg(`${site.name} refused the saved password. It may have changed: save it again.`);
  if (r.headers.get('cf-mitigated')) return msg(`Cloudflare's bot check in front of ${site.name}'s site turned this dashboard away. Open <a href="${site.url}?days=${days}" target="_top">${site.name}'s own dashboard</a> for now.`);
  if (!r.ok) return msg(`${site.name}'s dashboard answered with an error (${r.status}).`);
  let page = await r.text();
  // Its own links keep working (base = its site); its period buttons stay inside this dashboard.
  page = page.replace(/<head([^>]*)>/i, `<head$1><base href="${site.origin}" target="_top">`)
    .replace(/<\/head>/i, `<style>html,body{background:#fafaf8}.admin.stats{max-width:1100px;margin:0 auto;padding:40px 24px 80px;background:transparent}</style></head>`)
    .replace(/href="\?days=/g, `href="${HUB}?site=${site.id}&amp;days=`);
  return shell(`<iframe title="${site.name} stats" srcdoc="${esc(page)}" sandbox="allow-scripts allow-popups allow-top-navigation-by-user-activation" allow="clipboard-write" style="display:block;border:0;width:100%;height:calc(100vh - 47px)"></iframe>`);
}

// The public download page's releases (cached 10 minutes; [] if GitHub can't be read)
async function releases() {
  const url = 'https://api.github.com/repos/franferlopes/scndhand-releases/releases?per_page=20';
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'scndhand-stats', Accept: 'application/vnd.github+json' }, cf: { cacheTtl: 600, cacheEverything: true } });
    return r.ok ? await r.json() : [];
  } catch (e) { return []; }
}

export async function onRequestGet({ request, env }) {
  if (!authorised(request, env)) return unauthorized();

  const url = new URL(request.url);
  const days = [7, 30, 90, 365].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 30;
  const site = SITES.find((s) => s.id === url.searchParams.get('site')) || SITES[0];
  if (site.url) {
    return new Response(await otherSite(site, days, env), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
  if (!env.DB) return new Response('Database not connected (DB binding missing).', { status: 500 });
  const since = new Date(Date.now() - days * 86400e3).toISOString().slice(0, 19) + 'Z';
  const q = (sql, ...args) => env.DB.prepare(sql).bind(...args).all().then((r) => r.results || []);
  // People who set up the app (welcome screen): add them as Google sign-in users, or get in touch.
  const signups = await q(`SELECT email, name, os, version, country, news, created_at, last_seen FROM signups ORDER BY created_at DESC LIMIT 500`).catch(() => []);
  const peopleHtml = `<h2>People using the app</h2><p class="lead">The name and email each person typed when they set up ScndHand (${fmt(signups.length)}). To let someone use Sign in with Google, add their email under Google Cloud → Google Auth Platform → Audience → Test users.${signups.length ? ` <button onclick="navigator.clipboard.writeText(${esc(JSON.stringify(signups.map((r) => r.email).join(', ')))});this.textContent='Copied'" style="margin-left:6px">Copy all emails</button>` : ''}</p>`
    + table(['Name', 'Email', 'Computer', 'Version', 'News', 'Joined'], signups.map((r) => [esc(r.name || ''), `<code>${esc(r.email)}</code>`, esc(r.os || ''), esc(r.version || ''), r.news ? 'yes' : '', esc((r.created_at || '').slice(0, 10)) + (r.country ? ' ' + flag(r.country) : '')]), 'Nobody has set up the app yet.');
  // Every site_events query counts people only, not automated browsers from data centres.
  const qh = (sql, ...args) => q(sql.replace(/FROM site_events WHERE /g, `FROM site_events WHERE ${HUMAN} AND `), ...args);
  const NOT_SEEN = `COALESCE(label,'') NOT LIKE 'Seen: %'`;
  const relP = releases();

  const [totals, botTotals, dailyPeople, dailyBots, pages, sources, tags, countries, cities, networks, devices,
    visitsN, clicks, steps, botsBy, botPages, aiPages, scanners, events, dcRows, rel, appEv] = await Promise.all([
    qh(`SELECT COUNT(DISTINCT visitor) people, SUM(type='view') views, SUM(type='click' AND ${NOT_SEEN}) clicks FROM site_events WHERE created_at > ?`, since),
    q(`SELECT SUM(category NOT IN ('scanner','monitor')) bots, SUM(category='monitor') monitor, SUM(blocked) blocked, SUM(category='ai') ai FROM bot_hits WHERE created_at > ?`, since),
    qh(`SELECT substr(created_at,1,10) d, COUNT(DISTINCT visitor) people, SUM(type='view') views FROM site_events WHERE created_at > ? GROUP BY d`, since),
    q(`SELECT substr(created_at,1,10) d, COUNT(*) req, COUNT(DISTINCT bot) names, SUM(category='ai') ai, SUM(blocked) blocked FROM bot_hits WHERE created_at > ? AND category NOT IN ('scanner','monitor') GROUP BY d`, since),
    qh(`SELECT path, COUNT(*) views, COUNT(DISTINCT visitor) people FROM site_events WHERE type='view' AND created_at > ? GROUP BY path ORDER BY views DESC LIMIT 25`, since),
    qh(`SELECT COALESCE(referrer_host,'Direct / unknown') src, COUNT(DISTINCT visitor) people FROM site_events WHERE type='view' AND created_at > ? GROUP BY src ORDER BY people DESC LIMIT 20`, since),
    qh(`SELECT campaign, COUNT(DISTINCT visitor) people, SUM(type='view') views, COUNT(DISTINCT CASE WHEN label LIKE 'Download: %' OR label LIKE 'Phone: link requested%' OR label LIKE 'Beta: joined%' THEN visitor END) joined FROM site_events WHERE campaign IS NOT NULL AND created_at > ? GROUP BY campaign ORDER BY people DESC LIMIT 30`, since),
    qh(`SELECT country, COUNT(DISTINCT visitor) people FROM site_events WHERE created_at > ? GROUP BY country ORDER BY people DESC LIMIT 25`, since),
    qh(`SELECT city, country, COUNT(DISTINCT visitor) people FROM site_events WHERE city IS NOT NULL AND created_at > ? GROUP BY city, country ORDER BY people DESC LIMIT 20`, since),
    qh(`SELECT network, COUNT(DISTINCT visitor) people FROM site_events WHERE network IS NOT NULL AND created_at > ? GROUP BY network ORDER BY people DESC LIMIT 15`, since),
    qh(`SELECT device, COUNT(DISTINCT visitor) people FROM site_events WHERE created_at > ? GROUP BY device ORDER BY people DESC`, since),
    qh(`SELECT visitor, MAX(visit_n) n FROM site_events WHERE type='view' AND created_at > ? GROUP BY visitor`, since),
    qh(`SELECT label, path, COUNT(*) n, COUNT(DISTINCT visitor) people FROM site_events WHERE type='click' AND ${NOT_SEEN} AND label NOT LIKE 'FAQ: %' AND created_at > ? GROUP BY label, path ORDER BY n DESC LIMIT 40`, since),
    qh(`SELECT label, COUNT(DISTINCT visitor || substr(created_at,1,10)) people FROM site_events WHERE type='click' AND created_at > ? AND (label LIKE 'Seen: %' OR label LIKE 'Beta: %' OR label LIKE 'Phone: %' OR label LIKE 'Download: %' OR label LIKE 'FAQ: %' OR label LIKE 'Language: %') GROUP BY label`, since),
    q(`SELECT bot, category, COUNT(*) req, MAX(created_at) last, MAX(network) network, MAX(country) country, SUM(blocked) blocked, COUNT(DISTINCT ip) ips FROM bot_hits WHERE category NOT IN ('scanner') AND created_at > ? GROUP BY bot, category ORDER BY req DESC LIMIT 60`, since),
    q(`SELECT path, COUNT(*) req, COUNT(DISTINCT bot) bots FROM bot_hits WHERE category NOT IN ('scanner','monitor') AND created_at > ? GROUP BY path ORDER BY req DESC LIMIT 20`, since),
    q(`SELECT bot, path, COUNT(*) req, MAX(created_at) last FROM bot_hits WHERE category='ai' AND created_at > ? GROUP BY bot, path ORDER BY req DESC LIMIT 400`, since),
    q(`SELECT path, COUNT(*) hits, MAX(country) country, MAX(network) network FROM bot_hits WHERE category='scanner' AND created_at > ? GROUP BY path ORDER BY hits DESC LIMIT 15`, since),
    qh(`SELECT created_at, type, path, label, visitor, device, country, referrer_host, campaign FROM site_events WHERE created_at > ? ORDER BY created_at DESC LIMIT 8000`, since),
    q(`SELECT network, COUNT(DISTINCT visitor) people, SUM(type='view') views FROM site_events WHERE network IS NOT NULL AND ${DC_SQL} AND created_at > ? GROUP BY network ORDER BY people DESC LIMIT 20`, since),
    relP,
    q(`SELECT event, detail, version, os, install, value, created_at FROM app_events WHERE created_at > ? ORDER BY created_at DESC LIMIT 5000`, since).catch(() => []),
  ]);
  const dcPeople = dcRows.reduce((a, r) => a + r.people, 0);

  const T = totals[0] || {}, B = botTotals[0] || {};

  // ---- per day (with weekday on hover)
  const pd = Object.fromEntries(dailyPeople.map((r) => [r.d, r])), bd = Object.fromEntries(dailyBots.map((r) => [r.d, r]));
  const dayList = [];
  for (let i = Math.min(days, 90) - 1; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400e3), key = dt.toISOString().slice(0, 10);
    dayList.push({ key, label: dt.toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short', timeZone: 'UTC' }),
      people: pd[key]?.people || 0, views: pd[key]?.views || 0, bots: bd[key]?.req || 0, names: bd[key]?.names || 0, ai: bd[key]?.ai || 0, blocked: bd[key]?.blocked || 0 });
  }
  const maxP = Math.max(1, ...dayList.map((d) => d.people)), maxB = Math.max(1, ...dayList.map((d) => d.bots));
  const chart = `<div class="chart">${dayList.map((d) => `<div class="col" tabindex="0" aria-label="${esc(d.label)}: ${d.people} people, ${d.bots} bot requests">
    <div class="b" style="height:${(d.bots / maxB) * 45}%"></div><div class="p" style="height:${(d.people / maxP) * 100}%"></div>
    <div class="tip"><strong>${esc(d.label)}</strong><span><b>${fmt(d.people)}</b> ${d.people === 1 ? 'person' : 'people'}</span><span class="sub">${fmt(d.views)} page views</span>
    <span><b>${fmt(d.names)}</b> bots</span><span class="sub">${fmt(d.bots)} requests${d.ai ? `, ${fmt(d.ai)} from AI` : ''}${d.blocked ? `, ${fmt(d.blocked)} blocked` : ''}</span></div></div>`).join('')}</div>
    <div class="axis"><span>${esc(dayList[0].label)}</span><span>${esc(dayList[dayList.length - 1].label)}</span></div>`;

  // ---- steps (funnel, sections, FAQ, languages, downloads)
  const st = Object.fromEntries(steps.map((r) => [r.label, r.people]));
  const sum = (re) => steps.filter((r) => re.test(r.label)).reduce((a, r) => a + r.people, 0);
  const peopleDays = new Set(events.filter((e) => e.type === 'view').map((e) => e.visitor + e.created_at.slice(0, 10))).size;
  const funnel = [
    ['Opened the page', peopleDays],
    ['Saw How it works', st['Seen: How it works'] || 0],
    ['Saw Privacy', st['Seen: Privacy'] || 0],
    ['Saw Questions', st['Seen: Questions'] || 0],
    ['Reached the end', st['Seen: End of page'] || 0],
    ['Clicked Download', sum(/^Download: (Mac|Windows)/)],
    ['On a phone: asked for the link', sum(/^Phone: link requested|^Beta: joined/)],
  ];
  const fmax = Math.max(1, funnel[0][1]);
  const funnelHtml = `<table class="funnel"><thead><tr><th>Step</th><th class="n">People</th><th></th></tr></thead><tbody>${funnel.map(([l, n]) =>
    `<tr><td>${l}</td><td class="n">${fmt(n)}</td><td class="bar"><i style="width:${Math.round((n / fmax) * 100)}%"></i></td></tr>`).join('')}</tbody></table>`;
  const joinedAlone = sum(/(Beta: joined|Phone: link requested) · Alone/), joinedTeam = sum(/(Beta: joined|Phone: link requested) · Team/);
  const faqRows = steps.filter((r) => r.label.startsWith('FAQ: ')).sort((a, b) => b.people - a.people).map((r) => [esc(r.label.slice(5)), fmt(r.people)]);
  const langRows = steps.filter((r) => r.label.startsWith('Seen: Language: ')).sort((a, b) => b.people - a.people).map((r) => [esc(r.label.slice(16)), fmt(r.people)]);
  const dlRows = steps.filter((r) => r.label.startsWith('Download: ') && r.label !== 'Download: top button').map((r) => [esc(r.label.slice(10)), fmt(r.people)]);
  // Real downloads, from the public download page (all time; GitHub counts every download)
  const relRows = [], REL_NAMES = { 'ScndHand-mac.dmg': 'Mac installer', 'ScndHand-Setup.exe': 'Windows installer', 'ScndHand-update-mac.zip': 'Mac update' };
  let dlTotal = { mac: 0, win: 0, upd: 0 };
  for (const r of rel) {
    const a = Object.fromEntries((r.assets || []).map((x) => [x.name, x.download_count]));
    const win = (a['ScndHand-Setup.exe'] || 0) + Object.entries(a).filter(([n]) => /^ScndHand-Setup-.*\.exe$/.test(n)).reduce((x, [, c]) => x + c, 0);
    const mac = a['ScndHand-mac.dmg'] || 0, upd = a['ScndHand-update-mac.zip'] || 0;
    dlTotal.mac += mac; dlTotal.win += win; dlTotal.upd += upd;
    relRows.push([esc(r.tag_name), fmt(mac), fmt(win), fmt(upd), esc((r.published_at || '').slice(0, 10))]);
  }

  // ---- the app (opt-in anonymous usage)
  const A = { installs: new Set(), mac: new Set(), win: new Set(), ver: new Map(), conn: new Map(), err: new Map(), cards: { shown: 0, record: 0, dismiss: 0, never: 0 }, cardApps: new Map(),
    recs: 0, recKinds: new Map(), tr: [], features: new Map() };
  for (const e of appEv) {
    A.installs.add(e.install);
    if ((e.os || '').startsWith('mac')) A.mac.add(e.install); else if ((e.os || '').startsWith('win')) A.win.add(e.install);
    if (!A.ver.has(e.version)) A.ver.set(e.version, new Set()); A.ver.get(e.version).add(e.install);
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    if (e.event === 'rec_start') { A.recs++; bump(A.recKinds, e.detail || '?'); }
    else if (e.event === 'transcribed' && e.value) A.tr.push(e.value);
    else if (e.event === 'connect') bump(A.conn, e.detail || '?');
    else if (e.event === 'error') bump(A.err, e.detail || '?');
    else if (e.event === 'feature') bump(A.features, e.detail || '?');
    else if (e.event.startsWith('card_')) { A.cards[e.event.slice(5)] = (A.cards[e.event.slice(5)] || 0) + 1; if (e.event === 'card_shown') bump(A.cardApps, e.detail || '?'); }
  }
  const trMed = A.tr.length ? A.tr.slice().sort((a, b) => a - b)[Math.floor(A.tr.length / 2)] : 0;
  const mapRows = (m, n = 12) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [esc(k), fmt(v)]);
  const appHtml = A.installs.size ? `<div class="kpis">
 <div class="kpi"><b>${fmt(A.installs.size)}</b><span>Apps in use (${fmt(A.mac.size)} Mac, ${fmt(A.win.size)} Windows)</span></div>
 <div class="kpi"><b>${fmt(A.recs)}</b><span>Recordings started</span></div>
 <div class="kpi"><b>${A.tr.length ? Math.round(trMed) + ' s' : '–'}</b><span>Typical transcription time</span></div>
 <div class="kpi"><b>${A.cards.shown ? Math.round((A.cards.record / A.cards.shown) * 100) + '%' : '–'}</b><span>Call card → Record (${fmt(A.cards.record)} of ${fmt(A.cards.shown)})</span></div>
</div>
<div class="grid2">
 <div>${table(['How recordings start', 'Times'], mapRows(A.recKinds), 'No recordings yet.')}${table(['Call card shown in', 'Times'], mapRows(A.cardApps), 'The call card has not shown yet.')}</div>
 <div>${table(['Connected', 'Times'], mapRows(A.conn), 'No connections yet.')}${table(['Errors', 'Times'], mapRows(A.err), 'No errors. 🎉')}</div>
</div>
<div class="grid2">
 <div>${table(['Version', 'Apps'], [...A.ver].sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(([k, v]) => [esc(k || '?'), fmt(v.size)]))}</div>
 <div>${table(['Settings changed', 'Times'], mapRows(A.features), 'No settings changed yet.')}</div>
</div>` : '<p class="empty">Nobody has turned on anonymous usage data yet, or nobody has used the app in this period.</p>';

  // ---- AI visibility
  const aiVisits = events.filter((e) => e.type === 'view' && ((e.referrer_host && AI_HOSTS.test(e.referrer_host)) || (e.campaign && AI_TAGS.test(e.campaign))));
  const AI_NAMES = [[/chatgpt|openai/i, 'ChatGPT'], [/claude/i, 'Claude'], [/perplexity/i, 'Perplexity'], [/gemini|bard\.google/i, 'Gemini'], [/copilot/i, 'Copilot'],
    [/meta\.ai/i, 'Meta AI'], [/mistral/i, 'Mistral Le Chat'], [/deepseek/i, 'DeepSeek'], [/grok/i, 'Grok'], [/you\.com/i, 'You.com'], [/phind/i, 'Phind'], [/duck\.ai/i, 'Duck.ai']];
  const aiName = (e) => { for (const [re, n] of AI_NAMES) if ((e.referrer_host && re.test(e.referrer_host)) || (e.campaign && re.test(e.campaign))) return n; return 'Other AI'; };
  const aiBy = new Map();
  for (const e of aiVisits) {
    const k = aiName(e);
    if (!aiBy.has(k)) aiBy.set(k, { people: new Set(), pages: {} });
    const g = aiBy.get(k); g.people.add(e.visitor); g.pages[e.path] = (g.pages[e.path] || 0) + 1;
  }
  const aiRefRows = [...aiBy].sort((a, b) => b[1].people.size - a[1].people.size).map(([k, g]) => [esc(k),
    Object.entries(g.pages).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([p]) => `<code>${esc(p)}</code>`).join(' '), fmt(g.people.size)]);
  const LIVE_AI = /user asked|OpenAI search|ChatGPT Agent/i, aiBots = new Map();
  for (const r of aiPages) {
    if (!aiBots.has(r.bot)) aiBots.set(r.bot, { bot: r.bot, live: LIVE_AI.test(r.bot), req: 0, last: r.last, pages: [] });
    const b = aiBots.get(r.bot); b.req += r.req; if (r.last > b.last) b.last = r.last; if (b.pages.length < 3) b.pages.push(r.path);
  }
  const botRow = (b) => [`${esc(b.bot)} <span class="muted small">${b.pages.map(esc).join(', ')}</span>`, fmt(b.req), ago(b.last)];
  const aiLiveRows = [...aiBots.values()].filter((b) => b.live).sort((a, b) => b.req - a.req).map(botRow);
  const aiCrawlRows = [...aiBots.values()].filter((b) => !b.live).sort((a, b) => b.req - a.req).map(botRow);

  // ---- routes
  const vis = sessions(events.slice().reverse());
  const routeCount = new Map(), next = new Map();
  for (const s of vis) {
    const views = s.steps.filter((e) => e.type === 'view').map((e) => e.path);
    if (!views.length) continue;
    const key = views.join(' → ');
    const r = routeCount.get(key) || { n: 0, clicks: 0 }; r.n++; r.clicks += s.steps.filter((e) => e.type === 'click' && !(e.label || '').startsWith('Seen: ')).length; routeCount.set(key, r);
    views.forEach((p, i) => { const to = views[i + 1] || 'Left the site'; if (!next.has(p)) next.set(p, new Map()); next.get(p).set(to, (next.get(p).get(to) || 0) + 1); });
  }
  const routeRows = [...routeCount].sort((a, b) => b[1].n - a[1].n).slice(0, 15).map(([k, r]) => [esc(k), fmt(r.n), (r.clicks / r.n).toFixed(1)]);
  const nextHtml = [...next].sort((a, b) => [...b[1].values()].reduce((x, y) => x + y, 0) - [...a[1].values()].reduce((x, y) => x + y, 0)).slice(0, 8).map(([from, m]) => {
    const total = [...m.values()].reduce((x, y) => x + y, 0);
    return `<div class="next"><b>${esc(from)}</b> <span class="muted">${fmt(total)} times</span><div>${[...m].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([to, n]) => `<span>${esc(to)} ${Math.round((n / total) * 100)}%</span>`).join('')}</div></div>`;
  }).join('') || '<p class="empty">Nothing yet in this period.</p>';
  const recent = vis.filter((s) => s.steps.length > 1).sort((a, b) => b.steps[b.steps.length - 1].created_at.localeCompare(a.steps[a.steps.length - 1].created_at)).slice(0, 25).map((s) => {
    const f = s.first, lastAt = s.steps[s.steps.length - 1].created_at;
    const meta = [ago(lastAt), f.country ? flag(f.country) + esc(countryName(f.country)) : null, esc(f.device), f.referrer_host ? 'from ' + esc(f.referrer_host) : null, f.campaign ? 'link: ' + esc(f.campaign) : null].filter(Boolean).join(' · ');
    const trail = s.steps.filter((e) => !(e.label || '').startsWith('Seen: ')).map((e) => e.type === 'view' ? `<code>${esc(e.path)}</code>` : `clicked “${esc(e.label)}”`).join(' <span class="muted">→</span> ');
    return `<div class="visit"><div class="muted small">${meta}</div><div>${trail}</div></div>`;
  }).join('') || '<p class="empty">No visits with more than one step yet.</p>';

  // ---- new vs returning
  let first = 0, two = 0, four = 0, unknown = 0;
  for (const r of visitsN) { if (!r.n) unknown++; else if (r.n === 1) first++; else if (r.n <= 3) two++; else four++; }
  const returning = two + four, known = first + returning;

  const monitorNote = B.monitor ? `<p class="muted small">Uptime checks are counted apart: ${fmt(B.monitor)} pings in this period.</p>` : '';
  const periodLinks = [7, 30, 90, 365].map((d) => `<a href="?site=scndhand&days=${d}"${d === days ? ' class="on"' : ''}>${d === 365 ? '1 year' : d + ' days'}</a>`).join('');
  const devTotal = devices.reduce((a, r) => a + r.people, 0) || 1;

  const byTag = Object.fromEntries(tags.map((r) => [r.campaign, r]));
  const knownTags = new Set(TRACKED_LINKS.map((l) => l.tag));
  const allLinks = [...TRACKED_LINKS.map((l) => ({ ...l, ...(byTag[l.tag] || {}) })),
    ...tags.filter((r) => !knownTags.has(r.campaign)).map((r) => ({ ...r, tag: r.campaign, where: 'Other', what: r.campaign, url: '' }))];
  const linksTable = table(['Where', 'Link', 'People', 'Page views', 'Downloaded', ''], allLinks.map((l, i) => [
    i && allLinks[i - 1].where === l.where ? '' : esc(l.where), esc(l.what) + (l.url ? ` <span class="muted small">?from=${esc(l.tag)}</span>` : ''),
    fmt(l.people), fmt(l.views), fmt(l.joined),
    l.url ? `<button type="button" class="copy" data-copy="${esc(l.url)}" title="${esc(l.url)}">Copy</button>` : '']), 'Nothing yet in this period.', 2);
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>ScndHand · Site stats</title>
<link rel="icon" href="/assets/favicon.png">
<style>
:root{--ink:#111;--muted:#777;--faint:#cfcfcb;--line:#e8e8e4}
*{box-sizing:border-box;margin:0}body{font-family:'Inter Tight',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:var(--ink);background:#fafaf8;font-size:14px}.wrap{padding:40px 24px 80px;max-width:1100px;margin:0 auto}
h1{font-size:34px;letter-spacing:-.04em;font-weight:600}h2{font-size:20px;letter-spacing:-.03em;font-weight:600;margin:48px 0 6px}
.lead{color:var(--muted);margin-bottom:14px;max-width:720px;line-height:1.5}.muted{color:var(--muted)}.small{font-size:12px}
.periods{margin:14px 0 24px;display:flex;gap:6px}.periods a{padding:6px 12px;border:1px solid var(--line);border-radius:99px;color:var(--ink);text-decoration:none}.periods a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.kpi{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px}.kpi b{display:block;font-size:30px;letter-spacing:-.03em;font-weight:600}.kpi span{color:var(--muted)}
.chart{display:flex;align-items:flex-end;gap:2px;height:180px;margin-top:16px;border-bottom:1px solid var(--line)}
.col{flex:1;height:100%;position:relative;display:flex;align-items:flex-end;justify-content:center;outline:none}.col .p{width:60%;background:var(--ink);border-radius:2px 2px 0 0;position:relative;z-index:1}.col .b{position:absolute;bottom:0;width:90%;background:var(--faint);border-radius:2px 2px 0 0}
.col:hover,.col:focus{background:rgba(0,0,0,.04)}.tip{display:none;position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);z-index:5;background:#111;color:#fff;padding:10px 12px;border-radius:8px;white-space:nowrap;font-size:12px}
.tip strong{display:block;font-weight:500;margin-bottom:4px}.tip span{display:block}.tip .sub{color:#b9b9b4;margin-bottom:2px}.col:hover .tip,.col:focus .tip{display:block}
.col:nth-child(-n+4) .tip{left:0;transform:none}.col:nth-last-child(-n+4) .tip{left:auto;right:0;transform:none}
.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:12px;margin-top:6px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:28px}@media(max-width:800px){.grid2{grid-template-columns:1fr}}
table{width:100%;border-collapse:collapse;margin-top:10px;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}th,td{text-align:left;padding:8px 12px;border-bottom:1px solid var(--line);vertical-align:top}th{font-weight:500;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.04em}.n{text-align:right;white-space:nowrap}
.funnel .bar{width:40%}.funnel .bar i{display:block;height:8px;background:var(--ink);border-radius:4px}
code{font-family:ui-monospace,Menlo,monospace;font-size:12px;background:#f0f0ec;padding:1px 5px;border-radius:4px}
.visit{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-top:8px;line-height:1.7}
.next{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-top:8px}.next div{margin-top:6px;display:flex;flex-wrap:wrap;gap:6px}.next div span{background:#f0f0ec;border-radius:99px;padding:2px 10px;font-size:12px}
.maker{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}.maker input{flex:1;min-width:220px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font:inherit}.maker button,button.copy{padding:6px 12px;border:1px solid var(--line);border-radius:8px;background:#fff;font:inherit;cursor:pointer}.maker small{flex-basis:100%;color:var(--muted)}
.empty{color:var(--muted);margin-top:10px}.foot{margin-top:56px;color:var(--muted);font-size:12px;line-height:1.6}
</style></head><body>
${siteBar('scndhand', days)}<div class="wrap">
<h1>Site stats</h1><p class="muted"><a href="/" style="color:inherit">← Back to site</a></p>
<div class="periods">${periodLinks}</div>
<div class="kpis">
 <div class="kpi"><b>${fmt(first + unknown)}</b><span>New people</span></div>
 <div class="kpi"><b>${fmt(returning)}</b><span>Came back</span></div>
 <div class="kpi"><b>${fmt(T.views)}</b><span>Page views</span></div>
 <div class="kpi"><b>${fmt(dlTotal.mac + dlTotal.win)}</b><span>Downloads (all time)</span></div>
 <div class="kpi"><b>${fmt(aiVisits.length ? new Set(aiVisits.map((e) => e.visitor)).size : 0)}</b><span>People sent by AI</span></div>
 <div class="kpi"><b>${fmt(B.ai)}</b><span>AI bot reads</span></div>
 <div class="kpi"><b>${fmt(B.bots)}</b><span>Bot requests</span></div>
</div>

${dcPeople ? `<p class="muted small" style="margin-top:10px">Not counted above: ${fmt(dcPeople)} automated browsers from data centres (cloud servers and proxy companies, listed under Bots).</p>` : ''}
<p class="muted small" style="margin-top:6px" id="me-note"></p>

${peopleHtml}
<h2>Traffic per day</h2><p class="lead">Black: people. Grey: bots. Hover a day (or tap it on a phone) for the numbers. Times are UTC.</p>${chart}${monitorNote}

<h2>Download funnel</h2><p class="lead">How far people get, counted once per person per day.${joinedAlone + joinedTeam ? ` Of those who asked for the link on a phone: ${fmt(joinedAlone)} working alone, ${fmt(joinedTeam)} with a team.` : ''}</p>${funnelHtml}
<h2>Downloads</h2><p class="lead">Real downloads from the public download page, all time (they include our own tests). Mac updates are the app updating itself.</p>
${table(['Version', 'Mac installer', 'Windows installer', 'Mac updates', 'Released'], relRows, rel.length ? 'No downloads yet.' : 'Could not read the download page just now.', 1)}
<div class="grid2">
 <div><h2>Questions opened</h2><p class="lead">Which FAQ answers people read: what they want to know before trying.</p>${table(['Question', 'People'], faqRows)}</div>
 <div><h2>Download clicks and language</h2><p class="lead">Which download people clicked on the site, and the language their computer is set to (the site follows it: Spanish, Portuguese or French, otherwise English).</p>${table(['Download', 'People'], dlRows, 'No download clicks yet.')}${table(['Computer language', 'People'], langRows, 'No visits yet.')}</div>
</div>

<h2>The app</h2><p class="lead">From people who said yes to anonymous usage data in the app: which features they use, how long transcription takes and what breaks. Never call content, names or emails.</p>${appHtml}

<h2>AI assistants</h2><p class="lead">Is ScndHand showing up in AI answers? Left: people who clicked through from an AI assistant (by the site that sent them, or ChatGPT's own link tag). Right: AI tools reading the site, live because someone just asked about it, or crawling to learn and index it.</p>
<div class="grid2"><div>${table(['Sent by', 'Landed on', 'People'], aiRefRows, 'Nobody has arrived from an AI assistant in this period yet.', 2)}</div><div>${table(['Live: someone asked an AI', 'Reads', 'Last'], aiLiveRows, 'No live AI reads yet.')}${table(['Crawlers: learning and indexing', 'Reads', 'Last'], aiCrawlRows, 'No AI crawler reads yet.')}</div></div>

<h2>Routes</h2><p class="lead">How people move through the site. One visit = one person's pages and clicks with no break over 30 minutes. "Clicks" = average clicks per visit on that route.</p>
${table(['Most common routes', 'Visits', 'Clicks'], routeRows)}
<h2>After each page</h2>${nextHtml}
<h2>Recent visits, step by step</h2><p class="lead">The last 25 visits with more than one step.</p>${recent}

<div class="grid2">
 <div><h2>Where people came from</h2>${table(['Source', 'People'], sources.map((r) => [esc(r.src), fmt(r.people)]))}</div>
 <div><h2>Devices</h2>${table(['Device', 'People'], devices.map((r) => [esc(r.device || 'unknown'), `${fmt(r.people)} · ${Math.round((r.people / devTotal) * 100)}%`]))}</div>
</div>

<h2>Links by place</h2><p class="lead">Use a different link in each place you share ScndHand, and see which place brings people and downloads. Copy a link below, or make a new one.</p>
<p class="maker"><input id="tag-name" placeholder="name, e.g. linkedin-launch-post"><button type="button" id="tag-copy">Copy link</button><small id="tag-out"></small></p>
${linksTable}
<h2>New vs returning</h2><p class="lead">Each browser keeps an anonymous count of the days it has visited (no ID). "New people" counts each person once, on their first day; someone who comes back is counted under "Came back", not as new again. Returning: ${fmt(returning)}${known ? ` (${Math.round((returning / known) * 100)}%)` : ''}.</p>
${table(['How often they have visited', 'People'], [['First visit', fmt(first)], ['2 to 3 visits', fmt(two)], ['4 or more', fmt(four)], ['Unknown', fmt(unknown)]])}

<div class="grid2">
 <div><h2>Clicks</h2>${table(['What was clicked', 'Page', 'Clicks', 'People'], clicks.map((r) => [esc(r.label), `<code>${esc(r.path)}</code>`, fmt(r.n), fmt(r.people)]))}</div>
 <div><h2>Top pages</h2>${table(['Page', 'Views', 'People'], pages.map((r) => [`<code>${esc(r.path)}</code>`, fmt(r.views), fmt(r.people)]))}</div>
</div>

<div class="grid2">
 <div><h2>Countries</h2>${table(['Where', 'People'], countries.map((r) => [flag(r.country) + esc(r.country ? countryName(r.country) : 'Unknown'), fmt(r.people)]))}</div>
 <div><h2>Cities</h2>${table(['City', 'People'], cities.map((r) => [flag(r.country) + esc(r.city), fmt(r.people)]))}
  <h2>Networks</h2><p class="lead">Who provides the visitor's internet: often names the organisation.</p>${table(['Network', 'People'], networks.map((r) => [esc(r.network), fmt(r.people)]))}</div>
</div>

<h2>Bots</h2><p class="lead">Automated visitors, by who they are. SEO tools, anonymous scripts, scanners and Bytespider are refused (${fmt(B.blocked)} requests blocked in this period).</p>
${table(['Bot', 'Kind', 'Network', 'Requests', 'Last seen'], botsBy.map((r) => [esc(r.bot) + (r.blocked ? ' <span class="muted small">blocked</span>' : ''), esc(r.category), esc([r.country ? flag(r.country) : '', r.network || ''].join('')) + (r.ips > 1 ? ` <span class="muted small">+${r.ips - 1} IPs</span>` : ''), fmt(r.req), ago(r.last)]))}
<h2>Automated browsers from data centres</h2><p class="lead">These load the page like a browser does (link checkers, security scanners, preview tools), so they are kept out of the people numbers.</p>
${table(['Network', 'Browsers', 'Page views'], dcRows.map((r) => [esc(r.network), fmt(r.people), fmt(r.views)]), 'None in this period.')}
<div class="grid2">
 <div><h2>Pages bots read most</h2><p class="lead">What search engines and AI tools are learning about ScndHand.</p>${table(['Page', 'Requests', 'Bots'], botPages.map((r) => [`<code>${esc(r.path)}</code>`, fmt(r.req), fmt(r.bots)]))}</div>
 <div><h2>Scanners</h2><p class="lead">Probing for weak spots. Normal background noise, all refused.</p>${table(['Tried', 'Hits'], scanners.map((r) => [`<code>${esc(r.path)}</code> <span class="muted small">${flag(r.country)}${esc(r.network || '')}</span>`, fmt(r.hits)]))}</div>
</div>

<p class="foot">First-party stats stored in ScndHand's own Cloudflare D1 database. No cookies. People are counted once per day from a code that resets daily (new vs returning comes from a visit count in the browser); data-centre browsers and your own browser (once you open this page in it) are left out; their IP addresses are never stored. Full IP kept for bots only. Location and network from Cloudflare.</p>
<script>
(function(){var m=document.getElementById('me-note');try{if(localStorage.getItem('scnd_me')!=='0'){localStorage.setItem('scnd_me','1');}
var on=localStorage.getItem('scnd_me')==='1';m.innerHTML=on?'Your visits from this browser are not counted. <a href="#" id="me-t">Count them again</a>':'Your visits from this browser are counted. <a href="#" id="me-t">Stop counting me</a>';
document.getElementById('me-t').onclick=function(e){e.preventDefault();localStorage.setItem('scnd_me',on?'0':'1');location.reload();};}catch(e){}})();
(function(){var n=document.getElementById('tag-name'),o=document.getElementById('tag-out');
function slug(){return n.value.toLowerCase().trim().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'');}
function link(){return slug()?'https://www.scndhand.com/?from='+slug():'';}
n.oninput=function(){o.textContent=link();};
function copy(t,done){navigator.clipboard.writeText(t).then(done,function(){o.textContent=t;});}
document.getElementById('tag-copy').onclick=function(){if(!link()){o.textContent='Give the link a name first.';return;}copy(link(),function(){o.textContent='Copied: '+link();});};
document.addEventListener('click',function(e){var b=e.target.closest('[data-copy]');if(!b)return;copy(b.dataset.copy,function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy';},1500);});});
})();
</script>
</div></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

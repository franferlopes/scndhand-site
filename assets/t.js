/* ScndHand first-party analytics: page views + clicks -> /api/t (see functions/api/t.js).
   No cookies, no personal data. An anonymous visit count lives in localStorage, only to tell
   new from returning. Add data-track="Name" to any element to give it a clear label. */
(function () {
  if (navigator.doNotTrack === '1' || /^\/admin/.test(location.pathname)) return;
  // Opening the stats page in a browser marks it as the owner's, so its visits are not counted.
  try { if (localStorage.getItem('scnd_me') === '1') return; } catch (e) {}
  // Tagged links: scndhand.com/?from=linkedin-post (utm_* works too). Kept for this tab only.
  var q = new URLSearchParams(location.search);
  var tag = q.get('from') || q.get('utm_campaign') || q.get('utm_source') || '';
  try { if (tag) sessionStorage.setItem('scnd_from', tag); else tag = sessionStorage.getItem('scnd_from') || ''; } catch (e) {}
  function send(o) {
    o.p = location.pathname;
    if (tag) o.c = tag.slice(0, 60);
    var body = JSON.stringify(o);
    if (navigator.sendBeacon) navigator.sendBeacon('/api/t', body);
    else fetch('/api/t', { method: 'POST', body: body, keepalive: true });
  }
  function visitNumber() {
    try {
      var today = new Date().toISOString().slice(0, 10);
      var v = JSON.parse(localStorage.getItem('scnd_visits') || 'null') || { n: 0, d: '' };
      if (v.d !== today) { v.n = (v.n || 0) + 1; v.d = today; localStorage.setItem('scnd_visits', JSON.stringify(v)); }
      return v.n;
    } catch (e) { return 0; }
  }
  // For page code: record a step that isn't a click, e.g. "Beta: joined".
  window.scndTrack = function (label) { send({ t: 'click', l: String(label).slice(0, 120), h: '' }); };
  send({ t: 'view', r: document.referrer, v: visitNumber() });

  document.addEventListener('click', function (ev) {
    if (!ev.isTrusted) return;
    var el = ev.target.closest && ev.target.closest('[data-track], a[href], button, summary');
    if (!el) return;
    var label = el.getAttribute('data-track') || el.getAttribute('aria-label') ||
      (el.textContent || '').replace(/\s+/g, ' ').trim() || el.getAttribute('title') ||
      ((el.querySelector && el.querySelector('img[alt]')) || {}).alt || el.getAttribute('href') || el.tagName.toLowerCase();
    if (el.tagName === 'SUMMARY') label = 'FAQ: ' + label;
    if (el.hasAttribute('data-l')) label = 'Language: ' + el.getAttribute('data-l').toUpperCase();
    send({ t: 'click', l: label.slice(0, 120), h: el.getAttribute('href') || '' });
  }, true);

  // How far down the page people get: one "Seen: ..." step per section, once per page view.
  var seen = {};
  function once(l) { if (!seen[l]) { seen[l] = 1; send({ t: 'click', l: l, h: '' }); } }
  if ('IntersectionObserver' in window) {
    var parts = [['#how', 'Seen: How it works'], ['#privacy', 'Seen: Privacy'], ['#faq', 'Seen: Questions'], ['footer', 'Seen: End of page']];
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { once(e.target.getAttribute('data-seen')); io.unobserve(e.target); } });
    }, { threshold: 0.25 });
    parts.forEach(function (p) {
      var el = document.querySelector(p[0]);
      if (el) { el.setAttribute('data-seen', p[1]); io.observe(el); }
    });
  }
})();

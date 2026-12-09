(function () {
  'use strict';
  if (document.body.dataset.page !== 'domains') return;
  var S = null, META = null, fLive = 'all', fDl = false;
  var LABEL = {
    LIVE: ['online', 'Online', 'serves a page'],
    BLOCKED: ['challenge', 'Online', 'behind a challenge'],
    EMPTY: ['resolves', 'No site', '404 or server default page'],
    PARKED: ['resolves', 'Parked', 'parking page'],
    SUSPENDED: ['resolves', 'Suspended', 'host or registrar page'],
    CF_WARNING: ['resolves', 'Warning page', 'Cloudflare interstitial'],
    SERVER_ERROR: ['resolves', 'Server error', '5xx'],
    ORIGIN_DOWN: ['resolves', 'Origin down', 'Cloudflare 52x'],
    HTTP_ERROR: ['resolves', 'No response', 'resolves, HTTP fails'],
    V6_ONLY: ['resolves', 'IPv6 only', ''],
    NO_DNS: ['down', 'Not resolving', 'no DNS answer'],
    NXDOMAIN: ['down', 'Not in DNS', 'NXDOMAIN']
  };
  var RANK = {online: 4, challenge: 3, resolves: 2, down: 1};
  var GROUPS = [['all', 'All'], ['online', 'Online'], ['challenge', 'Behind challenge'], ['resolves', 'Resolves, no site'], ['down', 'Not resolving']];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function rec(domain) {
    var a = S && S[(domain || '').toLowerCase()];
    if (!a) return null;
    var o = {}; META.fields.forEach(function (f, i) { o[f] = a[i]; });
    o.group = (LABEL[o.state] || ['resolves'])[0];
    return o;
  }
  function days(from, to) {
    var a = Date.parse(from), b = Date.parse(to);
    return isNaN(a) || isNaN(b) ? null : Math.max(0, Math.round((b - a) / 864e5));
  }
  function fmt(d) {
    var t = Date.parse(d);
    return isNaN(t) ? d : new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  }
  var decoder = document.createElement('textarea');
  function norm(t) { decoder.innerHTML = t || ''; return decoder.value.replace(/\s+/g, ' ').trim().toLowerCase(); }
  function annotate() {
    if (!S) return;
    window.DATA.forEach(function (r) { var s = rec(r.domain); r._live = s ? RANK[s.group] : 0.5; r._dl = s ? s.destroylist : 0; });
  }
  function lifeLines(r, s) {
    var reg = (r.registered_at || '').slice(0, 10), out = [];
    if (s.group === 'online' || s.group === 'challenge') {
      out.push('first seen online ' + fmt(s.first_live || s.since));
      var age = days(reg, s.checked);
      if (age !== null) out.push('registered ' + age + ' d ago');
    } else if (s.last_live) {
      out.push('last seen online ' + fmt(s.last_live));
      var lived = days(reg, s.last_live);
      if (lived !== null) out.push('online ≈' + lived + ' d after registration');
    } else {
      out.push(s.since === META.first_check ? 'not online since first check' : 'this state since ' + fmt(s.since));
    }
    return out;
  }

  function decorate() {
    if (!S) return;
    var rows = document.querySelectorAll('#tbody tr.trow');
    var start = window.page * window.PER_PAGE;
    rows.forEach(function (tr, i) {
      var r = window.FILT[start + i];
      if (!r) return;
      var s = rec(r.domain), cells = tr.children;
      if (s && s.destroylist && cells[0] && !cells[0].querySelector('.pd-ls-dl')) {
        var tags = cells[0].querySelector('.dom-tags');
        if (!tags) { tags = el('div', 'dom-tags'); cells[0].appendChild(tags); }
        tags.appendChild(el('span', 'tag pd-ls-dl', s.destroylist === 1 ? 'destroylist' : 'destroylist · community'));
      }
      if (s && s.title && s.group === 'online' && cells[3] && norm(s.title) !== norm(r.title).slice(0, norm(s.title).length) && !cells[3].querySelector('.pd-ls-now')) {
        var now = el('div', 'pd-ls-now');
        now.appendChild(el('b', '', 'Now '));
        now.appendChild(document.createTextNode(s.title));
        cells[3].appendChild(now);
      }
      var cell = cells[5];
      if (!cell) return;
      cell.textContent = '';
      if (!s) { cell.appendChild(el('span', 'pd-ls-none', 'not checked yet')); return; }
      var lab = LABEL[s.state] || ['resolves', s.state, ''];
      var badge = el('span', 'pd-ls-badge pd-ls-' + s.group, lab[1]);
      badge.title = s.state + (s.http ? ' · HTTP ' + s.http : '') + (lab[2] ? ' · ' + lab[2] : '') + ' · checked ' + fmt(s.checked);
      cell.appendChild(badge);
      if (lab[2]) cell.appendChild(el('div', 'pd-ls-sub', lab[2]));
      lifeLines(r, s).forEach(function (t) { cell.appendChild(el('div', 'pd-ls-life', t)); });
    });
  }

  function counts() {
    var c = {all: 0, online: 0, challenge: 0, resolves: 0, down: 0, dl: 0};
    window.DATA.forEach(function (r) { var s = rec(r.domain); c.all++; if (s) { c[s.group]++; if (s.destroylist) c.dl++; } });
    return c;
  }
  function controls() {
    var host = document.getElementById('cat-bar');
    if (!host || document.getElementById('pd-ls-bar')) return;
    var c = counts();
    var bar = el('div', 'pd-ls-bar'); bar.id = 'pd-ls-bar';
    var head = el('div', 'pd-ls-head');
    head.appendChild(el('span', 'pd-dot'));
    head.appendChild(el('strong', '', 'Live status'));
    head.appendChild(el('span', '', 'Automated check from ' + META.vantage + ' · last run ' + fmt(META.checked) + ' · no verdicts, only what the server answered.'));
    var links = el('span', 'pd-ls-links');
    [['live_content.txt', 'Serving a page'], ['live_dns.txt', 'Resolving']].forEach(function (x) {
      var a = el('a', '', '⬇ ' + x[1]);
      a.href = 'https://raw.githubusercontent.com/phishdestroy/nicenic-evidence/main/data/liveness/' + x[0];
      a.target = '_blank'; a.rel = 'noopener';
      links.appendChild(a);
    });
    head.appendChild(links);
    bar.appendChild(head);
    var seg = el('div', 'pd-ls-seg');
    GROUPS.forEach(function (g) {
      var b = el('button', 'pd-ls-btn' + (g[0] === fLive ? ' on' : ''), g[1] + ' ' + (c[g[0]] || 0).toLocaleString());
      b.type = 'button'; b.dataset.live = g[0];
      b.onclick = function () { fLive = g[0]; seg.querySelectorAll('.pd-ls-btn[data-live]').forEach(function (x) { x.classList.toggle('on', x.dataset.live === fLive); }); window.go(); };
      seg.appendChild(b);
    });
    var dl = el('button', 'pd-ls-btn pd-ls-dlbtn', 'In destroylist ' + c.dl.toLocaleString());
    dl.type = 'button';
    dl.onclick = function () { fDl = !fDl; dl.classList.toggle('on', fDl); window.go(); };
    seg.appendChild(dl);
    bar.appendChild(seg);
    host.parentNode.insertBefore(bar, host);
    var th = document.querySelectorAll('thead th')[5];
    if (th) { th.textContent = 'Live status ↕'; th.setAttribute('onclick', "sort('_live')"); }
  }

  function hook() {
    var origRender = window.render;
    window.render = function () { origRender(); decorate(); };
    var origGo = window.go;
    window.go = function () {
      annotate();
      origGo();
      if (fLive === 'all' && !fDl) return;
      window.FILT = window.FILT.filter(function (r) {
        var s = rec(r.domain);
        if (fDl && !(s && s.destroylist)) return false;
        return fLive === 'all' || (s && s.group === fLive);
      });
      window.page = 0;
      window.doSort();
      window.render();
      var cnt = document.getElementById('cnt');
      if (cnt) cnt.textContent = window.FILT.length.toLocaleString() + ' / ' + window.DATA.length.toLocaleString() + ' domains';
    };
  }

  function start(data) {
    S = data.d; META = data;
    var all = Object.keys(S).map(function (k) { return S[k][1]; }).filter(Boolean).sort();
    META.first_check = all[0] || data.checked;
    hook();
    controls();
    window.go();
  }
  function load(url) { return fetch(url, {cache: 'no-cache'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var raw = (window.PD_SOURCE_CONFIG && window.PD_SOURCE_CONFIG.raw_docs_base) || '';
  function boot() {
    if (typeof window.render !== 'function' || typeof window.go !== 'function') return;
    load('liveness-status.json').catch(function () { if (!raw) throw new Error('none'); return load(raw + 'liveness-status.json'); })
      .then(start).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

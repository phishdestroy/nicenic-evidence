(function () {
  'use strict';
  var root = document.getElementById('pd-takedowns');
  if (!root) return;
  var nf = new Intl.NumberFormat('en-US');
  var COLORS = {live: '#f48b85', cf_warning: '#e8bd82', suspended: '#a5d981', parked: '#bba5ee', empty: '#7de3cd',
    zone_hold: '#5fb89f', blocked: '#c79a6b', origin_down: '#8f79b8', server_error: '#7d6f66', expired: '#5d6a71', gone: '#3c464c', no_dns: '#4a555b', unreachable: '#6f7c83'};
  var SEV = {CRITICAL: '#f48b85', HIGH: '#e8bd82', MEDIUM: '#bba5ee', LOW: '#7de3cd', INFO: '#869198'};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function pct(a, b) { return b ? Math.round(a * 100 / b) + '%' : '0%'; }
  function fmtDate(s) {
    var d = new Date(s + 'T00:00:00Z');
    return isNaN(d) ? s : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  }
  function panel(title, sub, wide) {
    var p = el('section', 'pd-td-panel' + (wide ? ' pd-td-wide' : ''));
    p.appendChild(el('h2', '', title));
    if (sub) p.appendChild(el('p', 'pd-td-sub', sub));
    return p;
  }
  function canvas(p, height) {
    var box = el('div', 'pd-td-chart');
    box.style.height = height + 'px';
    var c = document.createElement('canvas');
    box.appendChild(c);
    p.appendChild(box);
    return c;
  }
  function chartDefaults() {
    if (!window.Chart) return false;
    Chart.defaults.color = '#869198';
    Chart.defaults.borderColor = '#2b3034';
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 11;
    return true;
  }

  function metric(value, label, note, tone) {
    var m = el('div', 'pd-td-metric' + (tone ? ' pd-td-' + tone : ''));
    m.appendChild(el('strong', '', value));
    m.appendChild(el('span', '', label));
    if (note) m.appendChild(el('small', '', note));
    return m;
  }

  function render(d) {
    root.replaceChildren();
    var t = d.totals, takenDown = 0;
    d.fates.forEach(function (f) {
      if (['cf_warning', 'suspended', 'zone_hold', 'empty', 'parked'].indexOf(f.key) >= 0) takenDown += f.count;
    });

    var stamp = el('div', 'pd-td-stamp');
    stamp.appendChild(el('span', 'pd-dot'));
    stamp.appendChild(document.createTextNode('Scanned ' + fmtDate(d.scan_date) + ' · ' + nf.format(d.domains) +
      ' domains · ' + Math.round(d.coverage * 100) + '% coverage · ' + d.vantage));
    root.appendChild(stamp);

    var hero = el('div', 'pd-td-hero');
    hero.appendChild(metric(nf.format(t.critical_live), 'critical-severity domains still online',
      pct(t.critical_live, t.critical_total) + ' of ' + nf.format(t.critical_total) + ' classified CRITICAL', 'hot'));
    hero.appendChild(metric(nf.format(t.high_live), 'high-severity domains still online',
      pct(t.high_live, t.high_total) + ' of ' + nf.format(t.high_total) + ' classified HIGH', 'warm'));
    hero.appendChild(metric(nf.format(t.live), 'domains serving a page today',
      pct(t.live, d.domains) + ' of the whole NICENIC set'));
    hero.appendChild(metric(t.median_days_live + ' days', 'median age of live threats',
      'days since registration · live CRITICAL/HIGH registered since ' + fmtDate(d.durations_from)));
    hero.appendChild(metric(nf.format(takenDown), 'with a visible takedown',
      'hold, suspension, warning, removal or parking', 'cool'));
    root.appendChild(hero);

    var grid = el('div', 'pd-td-grid');
    root.appendChild(grid);
    var hasChart = chartDefaults();

    // Where the domains ended up
    var fatePanel = panel('Where the domains are today',
      'Every domain in the set, by what our probes saw. “Still online” means a real page was served. “Put on hold” means the domain is still registered but was pulled from its TLD zone (clientHold / serverHold).');
    var fateWrap = el('div', 'pd-td-fate');
    var fateCanvas = canvas(fateWrap, 230);
    var legend = el('ul', 'pd-td-legend');
    d.fates.forEach(function (f) {
      var li = el('li');
      var sw = el('i');
      sw.style.background = COLORS[f.key] || '#6f7c83';
      li.appendChild(sw);
      li.appendChild(el('span', '', f.label));
      li.appendChild(el('b', '', nf.format(f.count)));
      legend.appendChild(li);
    });
    fateWrap.appendChild(legend);
    fatePanel.appendChild(fateWrap);
    grid.appendChild(fatePanel);
    if (hasChart) new Chart(fateCanvas, {
      type: 'doughnut',
      data: {labels: d.fates.map(function (f) { return f.label; }),
        datasets: [{data: d.fates.map(function (f) { return f.count; }),
          backgroundColor: d.fates.map(function (f) { return COLORS[f.key] || '#6f7c83'; }), borderWidth: 0}]},
      options: {cutout: '68%', maintainAspectRatio: false, plugins: {legend: {display: false},
        tooltip: {callbacks: {label: function (c) { return ' ' + nf.format(c.raw) + ' · ' + pct(c.raw, d.domains); }}}}}
    });

    // Severity
    var sevPanel = panel('Still online, by severity',
      'Share of each severity class that still answers. Classification comes from the investigation’s enrichment of ' +
      nf.format(d.enriched) + ' domains.');
    var bars = el('div', 'pd-td-bars');
    d.severity.forEach(function (s) {
      var row = el('div', 'pd-td-bar');
      row.appendChild(el('span', 'pd-td-bar-label', s.label));
      var track = el('div', 'pd-td-track');
      var fill = el('i');
      fill.style.width = (s.total ? s.live * 100 / s.total : 0) + '%';
      fill.style.background = SEV[s.label] || '#869198';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('b', '', pct(s.live, s.total)));
      row.appendChild(el('small', '', nf.format(s.live) + ' / ' + nf.format(s.total)));
      bars.appendChild(row);
    });
    sevPanel.appendChild(bars);
    if (d.hosting && (d.hosting.cloudflare || d.hosting.other)) {
      var cf = d.hosting.cloudflare || 0, other = d.hosting.other || 0;
      sevPanel.appendChild(el('p', 'pd-td-note', pct(cf, cf + other) + ' of the live domains with known hosting sit behind Cloudflare (' +
        nf.format(cf) + ' of ' + nf.format(cf + other) + ').'));
    }
    grid.appendChild(sevPanel);

    // Cohorts
    var cohorts = d.cohorts.filter(function (c) { return c.month >= d.durations_from.slice(0, 7) && c.total >= 20; });
    if (cohorts.length) {
      var cohortPanel = panel('How long registrations survive',
        'Domains grouped by registration month. The red share is still online today.', true);
      var cohortCanvas = canvas(cohortPanel, 250);
      grid.appendChild(cohortPanel);
      if (hasChart) new Chart(cohortCanvas, {
        type: 'bar',
        data: {labels: cohorts.map(function (c) { return c.month; }), datasets: [
          {label: 'Still online', data: cohorts.map(function (c) { return c.live; }), backgroundColor: '#f48b85', borderRadius: 3, stack: 's'},
          {label: 'Down', data: cohorts.map(function (c) { return c.total - c.live; }), backgroundColor: '#2f3a3f', borderRadius: 3, stack: 's'}]},
        options: {maintainAspectRatio: false, interaction: {mode: 'index', intersect: false},
          scales: {x: {stacked: true, grid: {display: false}, ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 12}},
            y: {stacked: true, ticks: {callback: function (v) { return nf.format(v); }}}},
          plugins: {legend: {labels: {boxWidth: 10, boxHeight: 10}},
            tooltip: {callbacks: {footer: function (items) {
              var c = cohorts[items[0].dataIndex];
              return pct(c.live, c.total) + ' still online';
            }}}}}
      });
    }

    // Categories
    if (d.categories.length) {
      var catPanel = panel('Live threats by category', 'Classified categories, live count against total.');
      var list = el('div', 'pd-td-bars');
      var max = Math.max.apply(null, d.categories.map(function (c) { return c.total; }));
      d.categories.forEach(function (c) {
        var row = el('div', 'pd-td-bar pd-td-cat');
        row.appendChild(el('span', 'pd-td-bar-label', c.label));
        var track = el('div', 'pd-td-track');
        var total = el('i', 'pd-td-total');
        total.style.width = (c.total * 100 / max) + '%';
        var live = el('i');
        live.style.width = (c.live * 100 / max) + '%';
        track.appendChild(total);
        track.appendChild(live);
        row.appendChild(track);
        row.appendChild(el('b', '', nf.format(c.live)));
        row.appendChild(el('small', '', 'of ' + nf.format(c.total)));
        list.appendChild(row);
      });
      catPanel.appendChild(list);
      grid.appendChild(catPanel);
    }

    // Trend
    var trendPanel = panel('Daily movement', d.trend.length > 1 ?
      'Live count per scan, with domains that went down or came back. A live domain is counted as down only after two failed scans in a row.' :
      'The first scan is in. This chart fills in as daily scans accumulate.');
    var trendCanvas = canvas(trendPanel, 220);
    grid.appendChild(trendPanel);
    if (hasChart) new Chart(trendCanvas, {
      data: {labels: d.trend.map(function (p) { return p.date; }), datasets: [
        {type: 'line', label: 'Live', data: d.trend.map(function (p) { return p.live; }), borderColor: '#f48b85',
          backgroundColor: '#f48b8522', fill: true, tension: .3, pointRadius: d.trend.length > 30 ? 0 : 3, yAxisID: 'y'},
        {type: 'bar', label: 'Went down', data: d.trend.map(function (p) { return p.died; }), backgroundColor: '#5fb89f', yAxisID: 'y2'},
        {type: 'bar', label: 'Came back', data: d.trend.map(function (p) { return p.revived; }), backgroundColor: '#e8bd82', yAxisID: 'y2'}]},
      options: {maintainAspectRatio: false, interaction: {mode: 'index', intersect: false},
        scales: {x: {grid: {display: false}, ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 8}},
          y: {position: 'left', ticks: {callback: function (v) { return nf.format(v); }}},
          y2: {position: 'right', grid: {display: false}, beginAtZero: true}},
        plugins: {legend: {labels: {boxWidth: 10, boxHeight: 10}}}}
    });

    // Wall
    if (d.longest_live.length) {
      var wall = panel('Oldest registrations still serving threats',
        'CRITICAL and HIGH severity domains registered since ' + fmtDate(d.durations_from) + ' that still answer today, oldest first. Domains are defanged.', true);
      var tableWrap = el('div', 'pd-td-table');
      var table = el('table');
      var head = el('tr');
      ['Domain', 'Severity', 'Category', 'Registered', 'Days since registration', 'Hosting country'].forEach(function (h) { head.appendChild(el('th', '', h)); });
      var thead = el('thead');
      thead.appendChild(head);
      table.appendChild(thead);
      var tbody = el('tbody');
      d.longest_live.forEach(function (w) {
        var tr = el('tr');
        tr.appendChild(el('td', 'pd-td-domain', w.domain));
        var sev = el('td');
        var tag = el('span', 'pd-td-sev', w.severity);
        tag.style.color = SEV[w.severity];
        tag.style.borderColor = SEV[w.severity] + '55';
        sev.appendChild(tag);
        tr.appendChild(sev);
        tr.appendChild(el('td', '', w.category || '—'));
        tr.appendChild(el('td', '', fmtDate(w.registered)));
        tr.appendChild(el('td', 'pd-td-days', nf.format(w.days) + ' days'));
        tr.appendChild(el('td', '', w.country || '—'));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      wall.appendChild(tableWrap);
      grid.appendChild(wall);
    }

    var foot = el('div', 'pd-td-foot');
    var src = 'https://github.com/' + (window.PD_SOURCE_REPO || 'phishdestroy/nicenic-evidence') + '/tree/main/data/liveness';
    foot.appendChild(document.createTextNode('Per-domain state, the live list and daily changes are published in '));
    var a = el('a', '', 'data/liveness');
    a.href = src;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    foot.appendChild(a);
    foot.appendChild(document.createTextNode('. Probes: DNS A lookup, then HTTPS → HTTP GET with redirects; pages are classified as live, parked, suspended, Cloudflare warning or removed.'));
    root.appendChild(foot);

    requestAnimationFrame(function () {
      if (window.Chart && Chart.instances) Object.values(Chart.instances).forEach(function (c) { if (c.canvas && c.canvas.offsetParent !== null) c.resize(); });
    });
  }

  function fail() {
    root.replaceChildren(el('div', 'pd-td-empty', 'Liveness data is not available yet. It appears after the next daily scan.'));
  }
  function load(url) { return fetch(url, {cache: 'no-cache'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var raw = (window.PD_SOURCE_CONFIG && window.PD_SOURCE_CONFIG.raw_docs_base) || '';
  load('liveness.json').catch(function () { if (!raw) throw new Error('none'); return load(raw + 'liveness.json'); })
    .then(render).catch(fail);
  window.addEventListener('hashchange', function () {
    if (location.hash === '#takedowns') requestAnimationFrame(function () {
      if (window.Chart && Chart.instances) Object.values(Chart.instances).forEach(function (c) { if (c.canvas && c.canvas.offsetParent !== null) c.resize(); });
    });
  });
})();

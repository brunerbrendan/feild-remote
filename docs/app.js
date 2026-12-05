import { createClient } from './api.js';

const api = createClient(window.APP_CONFIG || {});
const view = document.getElementById('view');
const ui = { filter: 'all', mins: 5, queueTab: 'alerts', lastSite: null, busy: false };
let ticker = null;

// ------------------------------------------------------------------ helpers

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (d, size = 20, sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 15z"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/>',
  clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 12h6M9 16h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 14v6h14v-6"/>'
};
const num = (n) => Number(n || 0).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

function relTime(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!isFinite(m)) return '';
  if (m < 1) return 'now';
  if (m < 60) return m + ' min';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h';
  if (h < 48) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short' });
}
function untilText(iso) {
  return new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}
function clock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

let toastTimer;
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), isError ? 5000 : 2500);
}

async function act(fn, okMsg) {
  if (ui.busy) return;
  ui.busy = true;
  try {
    await fn();
    if (okMsg) toast(okMsg);
  } catch (e) {
    toast(e.message || 'Something went wrong', true);
  } finally {
    ui.busy = false;
    await render();
  }
}

const modeTag = () => (api.mode === 'mock' ? '<span class="mode">Sample data</span>' : '');

// ------------------------------------------------------------------ screens

async function sitesScreen() {
  const [sites, alerts] = await Promise.all([api.listSites(), api.listAlerts()]);
  const online = sites.filter((s) => s.online !== false).length;
  const attention = sites.filter((s) => s.status === 'alert').length;
  const held = sites.filter((s) => s.status === 'rain').length;
  const top = alerts.find((a) => a.severity === 'high');
  const chips = [['all', 'All'], ['alert', 'Attention'], ['watering', 'Watering'], ['rain', 'Rain hold']];
  const shown = sites.filter((s) => ui.filter === 'all' || s.status === ui.filter);
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  return `
  <header class="row between" style="align-items:flex-end">
    <div><p class="eyebrow">${esc(today)} ${modeTag()}</p><h1>Sites</h1></div>
  </header>
  <div class="stats">
    <div class="stat"><b>${online}</b><span>Online</span></div>
    <div class="stat"><b style="color:var(--orange)">${attention}</b><span>Need attention</span></div>
    <div class="stat"><b style="color:var(--blue)">${held}</b><span>On rain hold</span></div>
  </div>
  ${top ? `
  <div class="banner">
    <div class="tile high">${icon(I.warn)}</div>
    <div class="grow"><div style="font-size:15px;font-weight:600">${esc(top.title)}</div><div class="small" style="color:#5C3410">${esc(top.siteName)} · ${esc(relTime(top.at))} ago</div></div>
    <a class="btn" href="#/queue" style="color:var(--orange-ink);font-weight:600;border:none">Review</a>
  </div>` : ''}
  <div class="chips" role="group" aria-label="Filter sites">
    ${chips.map(([id, label]) => `<button class="chip" data-act="filter" data-v="${id}" aria-pressed="${ui.filter === id}">${label}</button>`).join('')}
  </div>
  <div class="list">
    ${shown.map((s) => `
    <a class="card site" href="#/site/${encodeURIComponent(s.id)}">
      <div class="row between"><span class="name">${esc(s.name)}</span><span class="pill dot ${esc(s.status)}">${esc(s.pill)}</span></div>
      <div class="small">${esc(s.detail)}</div>
      <div class="meta"><span>${esc(s.meta)}</span><span>${s.zoneCount} zones</span></div>
    </a>`).join('') || '<div class="card empty">No sites match this filter.</div>'}
  </div>`;
}

async function siteScreen(id) {
  ui.lastSite = id;
  const [s, run] = await Promise.all([api.getSite(id), api.getRun(id)]);
  const w = s.weather || {};
  const water = s.water || {};
  const used = pct(water.usedGal, water.budgetGal);
  const runningZone = run && s.zones.find((z) => z.id === run.zoneId);

  return `
  <header class="row between">
    <a class="iconbtn back" href="#/sites" aria-label="Back to sites">${icon(I.back, 22)}</a>
    <span class="pill dot ${s.online === false ? 'alert' : 'ok'}">${s.online === false ? 'Controller offline' : 'Controller online'}</span>
  </header>
  <div><h1 style="font-size:26px">${esc(s.name)}</h1><p class="small">${s.zones.length} zones · ${esc(s.detail)} ${modeTag()}</p></div>

  ${runningZone ? `<a class="banner" href="#/walk/${encodeURIComponent(id)}" style="background:var(--blue-tint);border-color:#BCD3F7;color:var(--ink)">
    <div class="tile info">${icon(I.play)}</div>
    <div class="grow"><div style="font-size:15px;font-weight:600">Zone ${esc(runningZone.id)} running</div><div class="small">${esc(runningZone.name)} · open Walk-Site</div></div></a>` : ''}

  <section class="weather" aria-label="On-site weather">
    <div class="row between" style="align-items:flex-start">
      <div><div class="label">On-site weather now</div><div class="big">${esc(w.tempF)}°F</div></div>
      <span style="color:#9CC2FF">${icon(I.sun, 34, 1.6)}</span>
    </div>
    <div class="grid">
      <div><b>${esc(w.etIn)} in.</b><span>ET today</span></div>
      <div><b>${esc(w.rain24In)} in.</b><span>Rain, 24 h</span></div>
      <div><b>${esc(w.rainChance)}%</b><span>Rain chance ${esc(w.rainChanceDay)}</span></div>
    </div>
  </section>

  <div class="actions">
    <button class="action primary" data-act="run-programs" data-site="${esc(id)}">${icon(I.play)}Run now</button>
    <a class="action" href="#/walk/${encodeURIComponent(id)}">${icon(I.phone)}Walk-Site</a>
    <button class="action ${s.rainHoldUntil ? 'on' : ''}" data-act="rain-hold" data-site="${esc(id)}" data-on="${s.rainHoldUntil ? 'true' : 'false'}" aria-pressed="${!!s.rainHoldUntil}">${icon(I.rain)}${s.rainHoldUntil ? 'Clear hold' : 'Rain hold'}</button>
    <a class="action" href="#/queue">${icon(I.clip)}Inspect</a>
  </div>
  ${s.rainHoldUntil ? `<p class="small">Rain hold until ${esc(untilText(s.rainHoldUntil))}</p>` : ''}

  <section class="card" style="display:flex;flex-direction:column;gap:10px">
    <div class="row between"><span class="small">Water used this season</span><span class="small" style="font-weight:600;color:var(--green-ink)">${100 - used}% under budget</span></div>
    <div style="font-family:var(--display);font-size:24px;font-weight:700">${num(water.usedGal)} gal <span class="small" style="font-family:Inter,sans-serif;font-weight:500">of ${num(water.budgetGal)}</span></div>
    <div class="bar"><i style="width:${used}%"></i></div>
    <button class="linkbtn" data-act="share" data-text="${esc(`${s.name}: ${num(water.usedGal)} of ${num(water.budgetGal)} gallons used this season (${100 - used}% under budget).`)}">Share savings with client</button>
  </section>

  <h2 style="margin-top:4px">Programs</h2>
  <div class="rows">
    ${s.programs.map((p) => `
    <div class="rowitem">
      <span class="sq">${esc(p.id)}</span>
      <span class="grow"><span class="t">${esc(p.name)}</span><span class="s">${esc(p.schedule)}</span></span>
      <button class="switch" role="switch" aria-checked="${!!p.enabled}" aria-label="Program ${esc(p.id)} on" data-act="program" data-site="${esc(id)}" data-prog="${esc(p.id)}" data-on="${!!p.enabled}"></button>
    </div>`).join('')}
  </div>`;
}

async function walkScreen(id) {
  const sites = await api.listSites();
  if (!sites.length) return '<h1>Walk-Site</h1><div class="card empty">No sites on this account yet.</div>';
  const siteId = id || ui.lastSite || sites[0].id;
  ui.lastSite = siteId;
  const [s, run] = await Promise.all([api.getSite(siteId), api.getRun(siteId)]);
  const idx = run ? s.zones.findIndex((z) => z.id === run.zoneId) : -1;
  const zone = s.zones[Math.max(0, idx)];
  const running = !!run;

  return `
  <div><p class="eyebrow">Walk-Site remote ${modeTag()}</p><h1 style="font-size:28px">Run zones in the field</h1></div>
  <div class="picker">
    <label for="site-pick">Site</label>
    <select id="site-pick" data-change="site">
      ${sites.map((x) => `<option value="${esc(x.id)}" ${x.id === siteId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
    </select>
  </div>

  <section class="hero ${running ? '' : 'stopped'}" aria-label="Current zone">
    <div class="row between"><span class="sub" style="font-weight:600">${running ? 'Running now' : 'Stopped'}</span><span class="sub">${esc(zone.type)}</span></div>
    <div>
      <div class="zone">Zone ${esc(zone.id)} · ${esc(zone.name)}</div>
      <div class="clock" id="clock" data-ends="${running ? esc(run.endsAt) : ''}">${running ? clock(Date.parse(run.endsAt) - Date.now()) : clock(ui.mins * 60000)}</div>
    </div>
    <div class="heroctl">
      <button aria-label="Previous zone" data-act="step" data-site="${esc(siteId)}" data-zone="${esc(s.zones[(Math.max(0, idx) - 1 + s.zones.length) % s.zones.length].id)}">${icon(I.back, 22, 2.2)}</button>
      ${running
        ? `<button class="main stop" data-act="stop" data-site="${esc(siteId)}">Stop</button>`
        : `<button class="main" data-act="start" data-site="${esc(siteId)}" data-zone="${esc(zone.id)}">Start ${ui.mins} min</button>`}
      <button aria-label="Next zone" data-act="step" data-site="${esc(siteId)}" data-zone="${esc(s.zones[(Math.max(0, idx) + 1) % s.zones.length].id)}">${icon(I.next, 22, 2.2)}</button>
    </div>
  </section>

  <div>
    <div class="small" id="rt" style="font-weight:600;margin-bottom:8px">Run time per zone</div>
    <div class="seg c4" role="group" aria-labelledby="rt">
      ${[2, 5, 10, 15].map((m) => `<button data-act="mins" data-v="${m}" aria-pressed="${ui.mins === m}">${m} min</button>`).join('')}
    </div>
  </div>

  <div class="row between"><h2>All zones</h2><span class="small">Tap to run, tap again to stop</span></div>
  <div class="rows">
    ${s.zones.map((z) => {
      const on = running && z.id === run.zoneId;
      return `<button class="rowitem ${on ? 'active' : ''}" aria-pressed="${on}" data-act="${on ? 'stop' : 'start'}" data-site="${esc(siteId)}" data-zone="${esc(z.id)}">
        <span class="sq plain">${esc(z.id)}</span>
        <span class="grow"><span class="t">${esc(z.name)}</span><span class="s">${esc(z.type)}</span></span>
        <span class="state">${on ? 'Running' : 'Run'}</span></button>`;
    }).join('')}
  </div>`;
}

async function queueScreen() {
  const [alerts, inspections] = await Promise.all([api.listAlerts(), api.listInspections()]);
  const tabs = [['alerts', `Alerts (${alerts.length})`], ['insp', 'Inspections']];
  const body = ui.queueTab === 'alerts'
    ? (alerts.map((a) => `
      <article class="card alert-card">
        <div class="row" style="align-items:flex-start;gap:12px">
          <span class="tile ${esc(a.severity)}" style="width:40px;height:40px">${icon(I.warn, 18, 2.2)}</span>
          <div class="grow">
            <div class="row between"><span style="font-size:15px;font-weight:600">${esc(a.title)}</span><span class="small" style="font-size:12px">${esc(relTime(a.at))}</span></div>
            <div class="small">${esc(a.siteName)}</div>
            <div style="font-size:13px;margin-top:4px">${esc(a.body)}</div>
          </div>
        </div>
        <div class="btns">
          ${a.action ? `<a class="btn primary" href="${esc(a.action.route)}">${esc(a.action.label)}</a>` : ''}
          <button class="btn" data-act="dismiss" data-id="${esc(a.id)}">Dismiss</button>
        </div>
      </article>`).join('') || '<div class="card empty">All clear. New alerts show up here.</div>')
    : inspections.map((i) => `
      <article class="card" style="display:flex;flex-direction:column;gap:8px">
        <div class="row between"><span style="font-size:15px;font-weight:600">${esc(i.siteName)}</span><span class="pill ${esc(i.statusKind)}">${esc(i.status)}</span></div>
        <div class="small">${esc(i.detail)}</div>
        <div class="bar thin ${esc(i.statusKind)}"><i style="width:${pct(i.checked, i.total)}%"></i></div>
        <div class="row between small" style="font-size:12px"><span>${i.checked} of ${i.total} zones checked</span><span style="color:var(--blue-ink);font-weight:600">${esc(i.next)}</span></div>
      </article>`).join('');

  return `
  <header class="row between" style="align-items:flex-end">
    <div><p class="eyebrow">${modeTag()}</p><h1>Work queue</h1></div>
    <button class="btn dark" data-act="soon" data-v="New inspection">${icon(I.plus, 16, 2.4)}Inspection</button>
  </header>
  <div class="seg c2" role="tablist" aria-label="Queue">
    ${tabs.map(([id, label]) => `<button role="tab" data-act="qtab" data-v="${id}" aria-selected="${ui.queueTab === id}">${esc(label)}</button>`).join('')}
  </div>
  <div class="list">${body}</div>`;
}

async function reportsScreen() {
  const sites = await api.listSites();
  const rows = sites.filter((s) => s.water);
  const used = rows.reduce((a, s) => a + s.water.usedGal, 0);
  const budget = rows.reduce((a, s) => a + s.water.budgetGal, 0);
  return `
  <div><p class="eyebrow">This season ${modeTag()}</p><h1>Water use</h1></div>
  <section class="card" style="display:flex;flex-direction:column;gap:10px">
    <div class="small">All sites, gallons used against budget</div>
    <div style="font-family:var(--display);font-size:28px;font-weight:700">${num(budget - used)} gal saved</div>
    <div class="bar"><i style="width:${pct(used, budget)}%"></i></div>
    <div class="small">${num(used)} used of ${num(budget)} budgeted</div>
  </section>
  <div class="rows">
    ${rows.map((s) => {
      const p = pct(s.water.usedGal, s.water.budgetGal);
      return `<a class="rowitem" href="#/site/${encodeURIComponent(s.id)}" style="flex-direction:column;align-items:stretch;gap:6px">
        <span class="row between"><span class="t">${esc(s.name)}</span><span class="small">${100 - p}% under</span></span>
        <span class="bar thin"><i style="width:${p}%"></i></span></a>`;
    }).join('')}
  </div>`;
}

function errorScreen(e) {
  return `<h1>Couldn't load</h1><div class="card error">${esc(e.message || e)}</div>
  <button class="btn primary" data-act="reload" style="align-self:flex-start">Try again</button>`;
}

// ------------------------------------------------------------------ routing

function route() {
  const [name = 'sites', id] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: name || 'sites', id: id ? decodeURIComponent(id) : undefined };
}

function setTab(name) {
  const current = name === 'site' ? 'sites' : name;
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.tab === current) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
}

async function updateBadge() {
  try {
    const n = (await api.listAlerts()).filter((a) => a.severity !== 'info').length;
    const b = document.getElementById('badge');
    b.textContent = n;
    b.hidden = n === 0;
  } catch { /* the badge is optional */ }
}

async function render() {
  clearInterval(ticker);
  const r = route();
  setTab(r.name);
  try {
    if (r.name === 'site' && r.id) view.innerHTML = await siteScreen(r.id);
    else if (r.name === 'walk') view.innerHTML = await walkScreen(r.id);
    else if (r.name === 'queue') view.innerHTML = await queueScreen();
    else if (r.name === 'reports') view.innerHTML = await reportsScreen();
    else view.innerHTML = await sitesScreen();
  } catch (e) {
    view.innerHTML = errorScreen(e);
  }
  startClock();
  updateBadge();
}

function startClock() {
  const el = document.getElementById('clock');
  if (!el || !el.dataset.ends) return;
  const ends = Date.parse(el.dataset.ends);
  ticker = setInterval(() => {
    const left = ends - Date.now();
    el.textContent = clock(left);
    if (left <= 0) { clearInterval(ticker); setTimeout(render, 800); }
  }, 1000);
}

// ------------------------------------------------------------------ events

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const d = el.dataset;
  switch (d.act) {
    case 'filter': ui.filter = d.v; render(); break;
    case 'qtab': ui.queueTab = d.v; render(); break;
    case 'mins': ui.mins = Number(d.v); render(); break;
    case 'reload': render(); break;
    case 'program': act(() => api.setProgramEnabled(d.site, d.prog, d.on !== 'true'), `Program ${d.prog} turned ${d.on === 'true' ? 'off' : 'on'}`); break;
    case 'run-programs':
      if (confirm('Start the programs that are turned on at this site now?')) act(() => api.runPrograms(d.site), 'Watering started');
      break;
    case 'rain-hold':
      if (d.on === 'true') act(() => api.setRainHold(d.site, 0), 'Rain hold cleared');
      else if (confirm('Pause all watering at this site for 2 days?')) act(() => api.setRainHold(d.site, 2), 'Rain hold set for 2 days');
      break;
    case 'start': case 'step': act(() => api.startZone(d.site, d.zone, ui.mins), `Zone ${d.zone} on for ${ui.mins} min`); break;
    case 'stop': act(() => api.stopZone(d.site), 'Stopped'); break;
    case 'dismiss': act(() => api.dismissAlert(d.id), 'Alert dismissed'); break;
    case 'share':
      if (navigator.share) navigator.share({ text: d.text }).catch(() => {});
      else navigator.clipboard?.writeText(d.text).then(() => toast('Copied to clipboard'), () => toast(d.text));
      break;
    case 'soon': toast(`${d.v} isn't built yet in this version`); break;
  }
});

document.addEventListener('change', (e) => {
  if (e.target.dataset.change === 'site') location.hash = '#/walk/' + encodeURIComponent(e.target.value);
});

window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline launch is a bonus, not required */ });
}

render();

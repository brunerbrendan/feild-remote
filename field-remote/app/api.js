// Data layer.
//
// The screens in app.js only ever call the methods listed in CLIENT METHODS below.
// createClient() hands back either:
//   - MockClient: sample data kept in memory, so the app works with no account, or
//   - SmartLinkClient: real calls, sent through the small server in /server, which
//     adds your SmartLink developer key so the key never sits on the phone.
//
// CLIENT METHODS (all async)
//   listSites()                          -> SiteSummary[]
//   getSite(siteId)                      -> Site
//   setProgramEnabled(siteId, progId, on)
//   runPrograms(siteId)                  start every enabled program now
//   setRainHold(siteId, days)            days = 0 clears the hold
//   getRun(siteId)                       -> { zoneId, endsAt, minutes } | null
//   startZone(siteId, zoneId, minutes)
//   stopZone(siteId)
//   listAlerts()                         -> Alert[]
//   dismissAlert(alertId)
//   listInspections()                    -> Inspection[]
//
// Shapes the screens expect are documented next to the mock data.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3600e3;

// ---------------------------------------------------------------- sample data

function zoneList(count, names) {
  const types = ['Rotor · turf', 'Spray · turf', 'Drip · shrubs', 'Drip · trees', 'Spray · annuals'];
  return Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: names[i] || 'Zone ' + (i + 1),
    type: types[i % types.length]
  }));
}

function seed() {
  const now = Date.now();
  // Site: { id, name, status: 'alert'|'watering'|'rain'|'ok', pill, detail, meta,
  //         online, weather: { tempF, etIn, rain24In, rainChance, rainChanceDay },
  //         water: { usedGal, budgetGal }, rainHoldUntil: ISO|null,
  //         programs: [{ id, name, schedule, enabled }], zones: [{ id, name, type }] }
  const sites = [
    {
      id: 'oakridge', name: 'Oakridge Medical Plaza', status: 'alert', pill: 'High flow',
      detail: 'Zone 7 running 38% over its flow baseline', meta: 'Program A paused', online: true,
      weather: { tempF: 66, etIn: 0.12, rain24In: 0, rainChance: 10, rainChanceDay: 'Sat' },
      water: { usedGal: 688000, budgetGal: 760000 }, rainHoldUntil: null,
      programs: [
        { id: 'A', name: 'Turf rotors', schedule: 'Tue · Thu · Sat at 9:00 PM', enabled: false },
        { id: 'B', name: 'Beds & drip', schedule: 'Every 2 days at 5:00 AM', enabled: true }
      ],
      zones: zoneList(24, ['Main entrance', 'Drop-off loop', 'East lawn', 'East beds', 'Parking north', 'Parking south', 'Courtyard lawn'])
    },
    {
      id: 'cedar-creek', name: 'Cedar Creek HOA', status: 'watering', pill: 'Watering',
      detail: 'Program B · Zone 3 of 14 · ends 1:05 PM', meta: 'Flow normal', online: true,
      weather: { tempF: 63, etIn: 0.1, rain24In: 0, rainChance: 20, rainChanceDay: 'Sat' },
      water: { usedGal: 301000, budgetGal: 455000 }, rainHoldUntil: null,
      programs: [
        { id: 'A', name: 'Common turf', schedule: 'Mon · Wed · Fri at 10:00 PM', enabled: true },
        { id: 'B', name: 'Entry beds', schedule: 'Daily at 11:30 AM', enabled: true }
      ],
      zones: zoneList(14, ['Entry monument', 'Entry median', 'Pool lawn', 'Playground', 'Walking path'])
    },
    {
      id: 'northgate', name: 'Northgate Office Park', status: 'rain', pill: 'Rain hold',
      detail: '0.42 in. at on-site station · resumes Sun', meta: 'Next run Sun 4:00 AM', online: true,
      weather: { tempF: 58, etIn: 0.04, rain24In: 0.42, rainChance: 60, rainChanceDay: 'Sat' },
      water: { usedGal: 512000, budgetGal: 690000 }, rainHoldUntil: new Date(now + 40 * HOUR).toISOString(),
      programs: [{ id: 'A', name: 'All zones', schedule: 'Every 3 days at 4:00 AM', enabled: true }],
      zones: zoneList(18, ['Building 1 front', 'Building 1 side', 'Retention pond edge'])
    },
    {
      id: 'lakeview', name: 'Lakeview Apartments', status: 'ok', pill: 'Scheduled',
      detail: 'Program A tonight · ET 0.11 in. today', meta: 'Next run 10:00 PM', online: true,
      weather: { tempF: 64, etIn: 0.11, rain24In: 0, rainChance: 20, rainChanceDay: 'Sat' },
      water: { usedGal: 412000, budgetGal: 597000 }, rainHoldUntil: null,
      programs: [
        { id: 'A', name: 'Turf rotors', schedule: 'Mon · Wed · Fri at 10:00 PM · smart ET', enabled: true },
        { id: 'B', name: 'Shrub beds & drip', schedule: 'Every 3 days at 4:00 AM', enabled: true },
        { id: 'C', name: 'New sod grow-in', schedule: 'Daily at 6:00 AM', enabled: false }
      ],
      zones: zoneList(22, ['Clubhouse lawn', 'Pool deck beds', 'Entry median', 'Front lawn, bldg A', 'Parking islands', 'Dog park', 'Courtyard, bldg B'])
    },
    {
      id: 'riverbend', name: 'Riverbend Retail Center', status: 'alert', pill: 'Offline',
      detail: 'Controller last checked in 2 h ago', meta: 'Cellular signal weak', online: false,
      weather: { tempF: 65, etIn: 0.11, rain24In: 0, rainChance: 15, rainChanceDay: 'Sat' },
      water: { usedGal: 244000, budgetGal: 300000 }, rainHoldUntil: null,
      programs: [{ id: 'A', name: 'Storefront beds', schedule: 'Daily at 3:00 AM', enabled: true }],
      zones: zoneList(16, ['Storefront planters', 'Pylon sign beds'])
    },
    {
      id: 'westfield', name: 'Westfield Commons', status: 'ok', pill: 'Scheduled',
      detail: 'Program C tomorrow · smart budget 92%', meta: 'Next run Sat 5:00 AM', online: true,
      weather: { tempF: 62, etIn: 0.09, rain24In: 0, rainChance: 20, rainChanceDay: 'Sat' },
      water: { usedGal: 198000, budgetGal: 260000 }, rainHoldUntil: null,
      programs: [{ id: 'C', name: 'Turf & beds', schedule: 'Sat · Tue at 5:00 AM', enabled: true }],
      zones: zoneList(12, ['Green', 'Amphitheater lawn'])
    }
  ];

  // Alert: { id, severity: 'high'|'mid'|'info', title, siteId, siteName, at: ISO, body,
  //          action: { label, route } }
  const alerts = [
    { id: 'al1', severity: 'high', title: 'High flow · Zone 7', siteId: 'oakridge', at: new Date(now - 12 * 60e3).toISOString(),
      body: 'Flow 38% over baseline. Zone stopped automatically; likely a broken head or lateral.', action: { label: 'Walk-Site', route: '#/walk/oakridge' } },
    { id: 'al2', severity: 'high', title: 'Controller offline', siteId: 'riverbend', at: new Date(now - 2 * HOUR).toISOString(),
      body: 'No check-in for 2 hours. Cellular signal was weak this morning.', action: { label: 'Open site', route: '#/site/riverbend' } },
    { id: 'al3', severity: 'mid', title: 'Low flow · Zone 3', siteId: 'cedar-creek', at: new Date(now - 26 * HOUR).toISOString(),
      body: 'Flow 22% under baseline for 3 runs. Check for a clogged filter or closed valve.', action: { label: 'Walk-Site', route: '#/walk/cedar-creek' } },
    { id: 'al4', severity: 'info', title: 'Station battery low', siteId: 'northgate', at: new Date(now - 72 * HOUR).toISOString(),
      body: 'On-site weather station at 15%. Replace within 2 weeks.', action: { label: 'Open site', route: '#/site/northgate' } }
  ];

  // Inspection: { id, siteName, status, statusKind: 'draft'|'quote'|'done', detail, checked, total, next }
  const inspections = [
    { id: 'in1', siteName: 'Oakridge Medical Plaza', status: 'Draft', statusKind: 'draft', detail: 'Started today · 3 repairs found · 6 photos', checked: 9, total: 24, next: 'Continue' },
    { id: 'in2', siteName: 'Cedar Creek HOA', status: 'Ready to quote', statusKind: 'quote', detail: 'Dec 1 · 5 repairs · parts list attached', checked: 14, total: 14, next: 'Build proposal' },
    { id: 'in3', siteName: 'Lakeview Apartments', status: 'Sent', statusKind: 'done', detail: 'Nov 24 · proposal approved by client', checked: 22, total: 22, next: 'View' }
  ];

  const runs = { 'cedar-creek': { zoneId: '3', minutes: 10, endsAt: new Date(now + 7 * 60e3).toISOString() } };
  return { sites, alerts, inspections, runs };
}

function summary(s) {
  // SiteSummary = Site without programs, zones and weather, plus zoneCount.
  const { programs, zones, weather, ...rest } = s;
  return { ...rest, zoneCount: zones.length };
}

export class MockClient {
  constructor() { this.mode = 'mock'; this.db = seed(); }
  site(id) {
    const s = this.db.sites.find((x) => x.id === id);
    if (!s) throw new Error('Site not found');
    return s;
  }
  online(id) {
    const s = this.site(id);
    if (!s.online) throw new Error(s.name + ' is offline. Try again when the controller checks in.');
    return s;
  }
  async listSites() { await wait(120); return this.db.sites.map(summary); }
  async getSite(id) { await wait(120); return structuredClone(this.site(id)); }
  async setProgramEnabled(id, progId, on) {
    await wait(250);
    const p = this.online(id).programs.find((x) => x.id === progId);
    if (p) p.enabled = !!on;
  }
  async runPrograms(id) {
    await wait(300);
    const s = this.online(id);
    const p = s.programs.find((x) => x.enabled);
    if (!p) throw new Error('No programs are turned on at this site.');
    this.db.runs[id] = { zoneId: s.zones[0].id, minutes: 10, endsAt: new Date(Date.now() + 10 * 60e3).toISOString() };
    s.status = 'watering'; s.pill = 'Watering'; s.detail = 'Program ' + p.id + ' started from the app';
  }
  async setRainHold(id, days) {
    await wait(250);
    const s = this.online(id);
    if (days > 0) {
      s.rainHoldUntil = new Date(Date.now() + days * 24 * HOUR).toISOString();
      s.status = 'rain'; s.pill = 'Rain hold'; s.detail = 'Rain hold set from the app';
      delete this.db.runs[id];
    } else {
      s.rainHoldUntil = null;
      if (s.status === 'rain') { s.status = 'ok'; s.pill = 'Scheduled'; s.detail = 'Rain hold cleared'; }
    }
  }
  async getRun(id) {
    await wait(60);
    const r = this.db.runs[id];
    if (r && Date.parse(r.endsAt) <= Date.now()) { delete this.db.runs[id]; return null; }
    return r ? { ...r } : null;
  }
  async startZone(id, zoneId, minutes) {
    await wait(250);
    const s = this.online(id);
    if (!s.zones.some((z) => z.id === zoneId)) throw new Error('Zone not found');
    this.db.runs[id] = { zoneId, minutes, endsAt: new Date(Date.now() + minutes * 60e3).toISOString() };
  }
  async stopZone(id) { await wait(200); this.online(id); delete this.db.runs[id]; }
  async listAlerts() {
    await wait(100);
    return this.db.alerts.map((a) => ({ ...a, siteName: this.site(a.siteId).name }));
  }
  async dismissAlert(alertId) { await wait(150); this.db.alerts = this.db.alerts.filter((a) => a.id !== alertId); }
  async listInspections() { await wait(100); return this.db.inspections.map((i) => ({ ...i })); }
}

// ---------------------------------------------------------------- live SmartLink

// ============================================================================
// FILL THIS IN FROM WEATHERMATIC'S API DOCUMENTATION.
//
// Each entry turns one app action into one request to the SmartLink API, sent
// through /api on the server in /server (which adds the developer key).
// Return { method, path, body } for the request. `null` means not wired up yet:
// the app shows "not connected yet" for that action instead of guessing a URL.
//
// The matching FROM_API functions turn SmartLink's answers into the shapes the
// screens expect (see the mock data above for each shape).
// ============================================================================
const ENDPOINTS = {
  listSites: null,          // e.g. () => ({ method: 'GET', path: '/controllers' })
  getSite: null,            // e.g. (siteId) => ({ method: 'GET', path: `/controllers/${siteId}` })
  setProgramEnabled: null,  // (siteId, progId, on) => ...
  runPrograms: null,        // (siteId) => ...
  setRainHold: null,        // (siteId, days) => ...
  getRun: null,             // (siteId) => ...
  startZone: null,          // (siteId, zoneId, minutes) => ...
  stopZone: null,           // (siteId) => ...
  listAlerts: null,         // () => ...
  dismissAlert: null,       // (alertId) => ...
  listInspections: null     // () => ...
};

const FROM_API = {
  listSites: (data) => data,
  getSite: (data) => data,
  getRun: (data) => data,
  listAlerts: (data) => data,
  listInspections: (data) => data
};

export class SmartLinkClient {
  constructor(apiBase = '/api') {
    this.mode = 'live';
    this.base = apiBase.replace(/\/$/, '');
    for (const name of Object.keys(ENDPOINTS)) {
      this[name] = (...args) => this.call(name, args);
    }
  }
  async call(name, args) {
    const build = ENDPOINTS[name];
    if (!build) throw new Error(`Not connected yet: "${name}" needs its SmartLink endpoint in api.js.`);
    const { method = 'GET', path, body } = build(...args);
    const res = await fetch(this.base + path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`SmartLink said ${res.status}${text ? ': ' + text.slice(0, 140) : ''}`);
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    return FROM_API[name] ? FROM_API[name](data, ...args) : data;
  }
}

export function createClient(config = {}) {
  return config.dataSource === 'live' ? new SmartLinkClient(config.apiBase) : new MockClient();
}

/* Painless Planner - your one daily app.
   Data lives in your PRIVATE repo (painless-data) and is read and saved through the
   GitHub API with a key kept on this device. This public code holds no personal data. */
'use strict';
const APP_VERSION = '2026.12.18-6'; // bump with CACHE in sw.js on every release
const CFG_KEY = 'pp-config', CACHE_KEY = 'pp-cache2', TZ = 'Europe/London';
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).has('local');

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? esc(x.href) : '#'; } catch (e) { return '#'; } };
const viewUrl = u => { try { const x = new URL(u); x.searchParams.delete('forcedownload'); return x.protocol === 'https:' ? esc(x.href) : '#'; } catch (e) { return '#'; } };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const clone = o => JSON.parse(JSON.stringify(o));
function toast(msg, undo, ms = 3200) {
  const t = $('#toast'); t.innerHTML = esc(msg) + (undo ? ' <button data-act="undo">Undo</button>' : '');
  toast.undo = undo || null; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => { t.classList.remove('show'); toast.undo = null; }, undo ? 5000 : ms);
}

/* London-time dates, so "today" matches your clock in the UK */
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const londonDay = d => dayFmt.format(d);
const today = () => londonDay(new Date());
const parseD = k => new Date(k + 'T12:00:00Z');
const addDays = (k, n) => { const d = parseD(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const weekday = k => ((parseD(k).getUTCDay() + 6) % 7) + 1; // Mon=1..Sun=7
const weekStart = k => addDays(k, 1 - weekday(k));
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtDay = k => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(parseD(k));
const fmtLong = k => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(parseD(k));
const fmtWhen = iso => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const relDay = k => { const n = daysBetween(today(), k); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? DOW[weekday(k) - 1] : n > 0 ? fmtDay(k) : `${-n} days ago`; };
const fmtMin = m => { m = Math.round(m || 0); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
function ago(iso) { if (!iso) return 'never'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 36) return h + ' hours ago'; return Math.round(h / 24) + ' days ago'; }
const hourNow = () => +new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date());
const cleanName = n => String(n || '').replace(/\s*\([^)]*\)/g, '').replace(/&amp;/g, '&').trim();

const ICON = {
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  areas: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  school: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4M21.5 9.5v5"/>',
  barbell: '<path d="M2.5 12h19M5 8v8M8 6.5v11M16 6.5v11M19 8v8"/>',
  rocket: '<path d="M12 15c4-3 6-7 6-11-4 0-8 2-11 6l5 5z"/><path d="M7 10 4 11l2 3M14 17l-1 3-3-2M9 15c-2 0-3 2-3 4 2 0 4-1 4-3"/>',
  briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5h6v2M3.5 12.5h17"/>',
  heart: '<path d="M12 19s-7.5-4.5-7.5-10A4 4 0 0 1 12 7a4 4 0 0 1 7.5 2c0 5.5-7.5 10-7.5 10z"/>',
  star: '<path d="m12 4 2.4 5 5.3.6-4 3.6 1.1 5.3L12 15.8 7.2 18.5l1.1-5.3-4-3.6L9.6 9z"/>',
  book: '<path d="M4.5 5.5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2h-6zM19.5 5.5h-6a2 2 0 0 0-1 .3"/><path d="M19.5 5.5v12h-6"/>',
  money: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'
};
const icon = (n, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24">${ICON[n] || ICON.star}</svg>`;

/* ================= config and GitHub access ================= */
const cfg = Object.assign({ owner: 'airyanjenson', repo: 'painless-data', branch: 'main', token: '', theme: '' }, load(CFG_KEY, {}));
const saveCfg = () => save(CFG_KEY, cfg);
class AuthError extends Error {}
async function gh(path, opts = {}) {
  const r = await fetch('https://api.github.com' + path, Object.assign({}, opts, {
    headers: Object.assign({ Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json' }, opts.headers || {}),
    cache: 'no-store'
  }));
  if (r.status === 401) throw new AuthError('Your GitHub key was refused. It may have expired: make a new one in Settings.');
  return r;
}
const repoPath = () => `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
const contentPath = p => `${repoPath()}/contents/${p.split('/').map(encodeURIComponent).join('/')}`;
const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
function b64(str) { const bytes = typeof str === 'string' ? new TextEncoder().encode(str) : str; let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
async function readText(path) {
  if (LOCAL) { const r = await fetch('_local/' + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); return r.ok ? r.text() : null; }
  const r = await gh(contentPath(path) + '?ref=' + encodeURIComponent(cfg.branch), { headers: { Accept: 'application/vnd.github.raw+json' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub said ${r.status} for ${path}`);
  return r.text();
}
async function readJSON(path, fallback) { const t = await readText(path); if (t == null) return fallback; try { return JSON.parse(t); } catch (e) { return fallback; } }
async function putFile(path, contentB64, message, sha) {
  return gh(contentPath(path), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: contentB64, branch: cfg.branch, ...(sha ? { sha } : {}) }) });
}
async function checkAccess() {
  if (LOCAL) return { ok: true };
  const r = await gh(repoPath());
  if (r.status === 404) return { ok: false, msg: `This key can't see ${cfg.owner}/${cfg.repo}. When making the key, choose "Only select repositories" and pick ${cfg.repo}.` };
  if (!r.ok) return { ok: false, msg: `GitHub said ${r.status}. Try again in a minute.` };
  return { ok: true, branch: (await r.json()).default_branch };
}

/* ================= your data: synced files with merge ================= */
const FILES = { tasks: 'app/tasks.json', goals: 'app/goals.json', habits: 'app/habits.json', log: 'app/log.json', settings: 'app/settings.json' };
const MOODLE = { timetable: 'profile/timetable.json', modules: 'moodle/modules.json', deadlines: 'moodle/deadlines.json', announcements: 'moodle/announcements.json',
  changes: 'moodle/changes.json', health: 'state/health.json', done: 'state/done.json' };
const DEFAULT_SETTINGS = () => ({ v: 1, name: '', motto: 'Small steps, every day.', theme: 'warm', weather: { place: 'Nottingham', lat: 52.9548, lon: -1.1581 },
  areas: [{ id: 'uni', name: 'Uni', icon: 'school', show: true }, { id: 'fitness', name: 'Fitness', icon: 'barbell', show: true }, { id: 'business', name: 'Business', icon: 'rocket', show: true },
    { id: 'career', name: 'Career & roles', icon: 'briefcase', show: true }, { id: 'life', name: 'Life & admin', icon: 'home', show: true }], chipsCarried: 0, u: 0 });
const empty = name => name === 'settings' ? DEFAULT_SETTINGS() : { v: 1, items: {} };
const ST = {}; // name -> { data, sha, dirty, saving, err }
const cached = load(CACHE_KEY, null);
for (const n of Object.keys(FILES)) ST[n] = { data: (cached && cached.st && cached.st[n]) || empty(n), sha: cached && cached.sha && cached.sha[n] || null, dirty: !!(cached && cached.dirty && cached.dirty[n]) };
const M = (cached && cached.moodle) || {};
const S = { loaded: !!cached, loading: false, err: null, fetchedAt: cached && cached.fetchedAt, ui: { planTab: 'today', weekOff: 0, allQ: '', allArea: 'all', allDone: false, q: '', open: {} } };
function persistCache() {
  const st = {}, sha = {}, dirty = {};
  for (const n in ST) { st[n] = ST[n].data; sha[n] = ST[n].sha; dirty[n] = ST[n].dirty; }
  save(CACHE_KEY, { st, sha, dirty, moodle: M, fetchedAt: S.fetchedAt });
}
function merge(name, mine, theirs) {
  if (name === 'settings') return (mine.u || 0) >= (theirs.u || 0) ? mine : theirs;
  const out = { v: 1, items: Object.assign({}, theirs.items || {}) };
  for (const [id, it] of Object.entries(mine.items || {})) { const o = out.items[id]; if (!o || (it.u || 0) >= (o.u || 0)) out.items[id] = it; }
  return out;
}
async function loadFile(name) {
  const path = FILES[name];
  if (LOCAL) { const t = await readText(path); const ov = load('pp-local-' + name, null); return { data: ov || (t ? JSON.parse(t) : empty(name)), sha: null }; }
  const r = await gh(contentPath(path) + '?ref=' + encodeURIComponent(cfg.branch));
  if (r.status === 404) return { data: empty(name), sha: null };
  if (!r.ok) throw new Error(`GitHub said ${r.status} for ${path}`);
  const j = await r.json();
  const text = j.content ? fromB64(j.content) : await readText(path);
  return { data: JSON.parse(text), sha: j.sha };
}
function markDirty(name) {
  ST[name].dirty = true; persistCache(); syncDot(); queueSpeech();
  clearTimeout(ST[name].timer); ST[name].timer = setTimeout(() => flush(name), 1200);
}
async function flush(name) {
  const s = ST[name]; if (!s.dirty || s.saving) return;
  if (!cfg.token && !LOCAL) return;
  s.saving = true; s.dirty = false; syncDot();
  try {
    if (LOCAL) save('pp-local-' + name, s.data);
    else {
      let done = false;
      for (let a = 0; a < 3 && !done; a++) {
        const r = await putFile(FILES[name], b64(JSON.stringify(s.data, null, 1) + '\n'), `Update ${name} from the app`, s.sha);
        if (r.ok) { s.sha = (await r.json()).content.sha; done = true; }
        else if (r.status === 409 || r.status === 422) { const fresh = await loadFile(name); s.data = merge(name, s.data, fresh.data); s.sha = fresh.sha; }
        else if (r.status === 403 || r.status === 404) throw new Error('Your key can\'t save. Give it "Contents: Read and write" in GitHub.');
        else throw new Error(`Saving failed (GitHub said ${r.status}).`);
      }
      if (!done) throw new Error('Saving clashed with another device. Will try again.');
    }
    s.err = null;
  } catch (e) { s.dirty = true; s.err = e.message; setTimeout(() => flush(name), 20000); }
  s.saving = false; persistCache(); syncDot();
  if (s.dirty && !s.err) flush(name);
}
function syncDot() {
  const st = Object.values(ST), err = st.find(s => s.err), pend = st.some(s => s.dirty || s.saving);
  for (const el of $$('.sync')) { el.className = 'sync' + (err ? ' err' : pend ? ' pending' : ''); el.title = err ? err.err : pend ? 'Saving…' : 'Saved'; }
}
window.addEventListener('online', () => Object.keys(ST).forEach(flush));

async function refresh(quiet) {
  if (!cfg.token && !LOCAL) { render(); return; }
  S.loading = true; S.err = null; if (!quiet) render();
  try {
    const acc = await checkAccess(); if (!acc.ok) throw new Error(acc.msg);
    if (acc.branch) cfg.branch = acc.branch;
    const names = Object.keys(FILES);
    const got = await Promise.all(names.map(loadFile));
    names.forEach((n, i) => { const s = ST[n]; s.data = s.dirty ? merge(n, s.data, got[i].data) : got[i].data; s.sha = got[i].sha; });
    const mk = Object.keys(MOODLE), mv = await Promise.all(mk.map(k => readJSON(MOODLE[k], null)));
    mk.forEach((k, i) => M[k] = mv[i]);
    ensureExamGoals(); ensureSettings();
    S.fetchedAt = new Date().toISOString(); S.loaded = true; persistCache();
    names.forEach(n => { if (ST[n].dirty) flush(n); });
  } catch (e) { S.err = e.message || 'Could not load your data.'; }
  S.loading = false; render();
}

/* ================= data helpers ================= */
const items = n => Object.values(ST[n].data.items || {}).filter(x => !x.del);
const get = (n, id) => { const x = (ST[n].data.items || {})[id]; return x && !x.del ? x : null; };
function upsert(n, obj) { const old = n === 'tasks' ? (ST.tasks.data.items || {})[obj.id] : null; obj.u = Date.now(); (ST[n].data.items = ST[n].data.items || {})[obj.id] = obj; markDirty(n); if (n === 'tasks' && calRelevant(old, obj)) queueBridge(obj.id); }
function remove(n, id) { const old = (ST[n].data.items || {})[id]; (ST[n].data.items = ST[n].data.items || {})[id] = { id, del: 1, u: Date.now() }; markDirty(n); if (n === 'tasks' && old && old.on && old.time) queueBridge(id); }
const settings = () => ST.settings.data;
function setSettings(fn) { fn(ST.settings.data); ST.settings.data.u = Date.now(); markDirty('settings'); }
function ensureSettings() { const s = settings(); const d = DEFAULT_SETTINGS(); for (const k in d) if (s[k] === undefined) s[k] = d[k]; }
function logSet(id, entry) { if (entry) upsert('log', Object.assign({ id, d: today() }, entry)); else if (get('log', id)) remove('log', id); }
const areas = () => settings().areas || [];
const areaOf = id => areas().find(a => a.id === id) || { id, name: id ? id[0].toUpperCase() + id.slice(1) : 'No area', icon: 'star' };
const shownAreas = () => areas().filter(a => a.show !== false);
function ensureExamGoals() { // exams in your timetable become goals under Uni
  for (const e of ((M.timetable || {}).exams) || []) {
    const id = 'exam-' + e.date + '-' + e.module.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 10);
    if (items('goals').some(g => g.kind === 'exam' && g.date === e.date)) continue;
    if ((ST.goals.data.items || {})[id]) continue;
    upsert('goals', { id, title: e.module + ' exam', area: 'uni', kind: 'exam', date: e.date, time: e.start, notes: e.weight || '', status: 'open', created: Date.now() });
  }
}

/* ---- tasks ---- */
const spent = id => items('log').filter(l => l.kind === 'time' && l.ref === id).reduce((a, l) => a + (l.min || 0), 0);
const remaining = t => t.est ? Math.max(0, t.est - spent(t.id)) : null;
const chipsFor = t => Math.min(60, 10 + Math.round((t.est || 0) / 6));
function occursOn(t, d) {
  if (!t.repeat || t.status === 'done') return false;
  const start = t.start || londonDay(new Date(t.created || Date.now()));
  if (d < start || (t.until && d > t.until)) return false;
  const r = t.repeat, gap = daysBetween(start, d);
  if (r.unit === 'weekdays') return weekday(d) <= 5;
  if (r.unit === 'week') return gap % (7 * (r.every || 1)) === 0;
  return gap % (r.every || 1) === 0;
}
const occDone = (t, d) => !!get('log', `occ:${t.id}:${d}`);
const occSkipped = (t, d) => !!get('log', `skip:${t.id}:${d}`);
function repeatLabel(r) { if (!r) return ''; if (r.unit === 'weekdays') return 'Weekdays'; const n = r.every || 1; return r.unit === 'week' ? (n === 1 ? 'Weekly' : `Every ${n} weeks`) : (n === 1 ? 'Daily' : `Every ${n} days`); }
function dayItems(d) { // everything planned for a day
  const out = [];
  for (const t of items('tasks')) {
    if (t.repeat) { if (occursOn(t, d) && !occSkipped(t, d)) out.push({ t, d, rep: true, done: occDone(t, d) }); continue; }
    if (t.status === 'done') { if (t.doneAt === d && t.on) out.push({ t, d, done: true }); continue; }
    if (t.on === d || (d === today() && t.on && t.on < d)) out.push({ t, d, late: t.on < d, done: false });
  }
  const rank = x => (x.done ? 100 : 0) + (x.t.star ? 0 : 10) + (x.late ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || (a.t.time || '99').localeCompare(b.t.time || '99') || (a.t.due || '9').localeCompare(b.t.due || '9') || (a.t.created || 0) - (b.t.created || 0));
}
function completeTask(t, d = today(), quiet) {
  const chips = chipsFor(t);
  if (t.repeat) logSet(`occ:${t.id}:${d}`, { kind: 'occ', ref: t.id, d, chips });
  else { const n = clone(t); n.status = 'done'; n.doneAt = d; if (!n.on) n.on = d; upsert('tasks', n); logSet(`done:${t.id}`, { kind: 'done', ref: t.id, d, chips }); }
  if (!quiet) toast(`Done · +${chips} chips`, () => uncompleteTask(get('tasks', t.id) || t, d));
}
function uncompleteTask(t, d = today()) {
  if (t.repeat) logSet(`occ:${t.id}:${d}`, null);
  else { const n = clone(t); n.status = 'open'; delete n.doneAt; upsert('tasks', n); logSet(`done:${t.id}`, null); }
  render();
}
function newTask(fields) { const t = Object.assign({ id: uid(), title: 'Untitled', status: 'open', created: Date.now() }, fields); if (t.repeat && !t.start) t.start = t.on || today(); upsert('tasks', t); return t; }
const chipBalance = () => (settings().chipsCarried || 0) + items('log').reduce((a, l) => a + (l.chips || 0), 0);

/* ---- quick add: understands plain words ---- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseDateWord(w) {
  w = w.toLowerCase(); const t = today();
  if (w === 'today' || w === 'tonight') return t;
  if (w === 'tomorrow' || w === 'tmrw' || w === 'tmr') return addDays(t, 1);
  const di = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].findIndex(x => w.startsWith(x));
  if (di >= 0 && /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day|nesday|rsday|urday)?$/.test(w)) { let k = addDays(t, 1); while (weekday(k) !== di + 1) k = addDays(k, 1); return k; }
  return null;
}
function parseQuick(s) {
  let txt = ' ' + s + ' ', est, due, on, repeat, area, part;
  txt = txt.replace(/#([\w-]+)/g, (m, a) => { const f = areas().find(x => x.id.startsWith(a.toLowerCase()) || x.name.toLowerCase().startsWith(a.toLowerCase())); if (f) area = f.id; return ' '; });
  txt = txt.replace(/\s(\d+(?:\.\d+)?)\s?(h|hr|hrs|hour|hours|m|min|mins|minutes)(?=\s)/i, (m, n, u) => { est = Math.round(parseFloat(n) * (/^h/i.test(u) ? 60 : 1)); return ' '; });
  txt = txt.replace(/\s(every\s+(\d+)\s+(day|days|week|weeks)|every\s+(day|week|weekday)|daily|weekly|weekdays)(?=\s)/i, (m, all, n, u, single) => {
    const l = all.toLowerCase();
    if (l === 'daily' || single === 'day') repeat = { every: 1, unit: 'day' };
    else if (l === 'weekly' || single === 'week') repeat = { every: 1, unit: 'week' };
    else if (l === 'weekdays' || single === 'weekday') repeat = { unit: 'weekdays' };
    else repeat = { every: +n, unit: /^week/.test(u) ? 'week' : 'day' };
    return ' ';
  });
  txt = txt.replace(/\s(morning|afternoon|evening|tonight)(?=\s)/i, (m, p) => { part = p.toLowerCase() === 'tonight' ? 'evening' : p.toLowerCase(); if (p.toLowerCase() === 'tonight') on = today(); return ' '; });
  const dateRe = /\s(by\s+|due\s+|on\s+)?(today|tonight|tomorrow|tmrw|tmr|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*|\d{1,2}\/\d{1,2})(?=\s)/i;
  txt = txt.replace(dateRe, (m, pre, w) => {
    let k = parseDateWord(w);
    if (!k) {
      let dd, mm; const a = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)/i.exec(w), b = /^(\d{1,2})\/(\d{1,2})$/.exec(w);
      if (a) { dd = +a[1]; mm = MONTHS.indexOf(a[2].slice(0, 3).toLowerCase()) + 1; } else if (b) { dd = +b[1]; mm = +b[2]; }
      if (dd && mm) { let y = +today().slice(0, 4); k = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; if (k < today()) k = `${y + 1}${k.slice(4)}`; }
    }
    if (!k) return m;
    if (pre && /by|due/i.test(pre)) due = k; else on = k;
    return ' ';
  });
  const title = txt.replace(/\s+/g, ' ').trim();
  return { title: title ? title[0].toUpperCase() + title.slice(1) : '', est, due, on, repeat, area, part };
}
function describeParse(p) { return [p.on && 'on ' + relDay(p.on), p.due && 'due ' + relDay(p.due), p.est && fmtMin(p.est), p.repeat && repeatLabel(p.repeat).toLowerCase(), p.part, p.area && areaOf(p.area).name].filter(Boolean).join(' · '); }

/* ---- goals and habits ---- */
const goalSteps = g => items('tasks').filter(t => t.goal === g.id && !t.repeat);
function goalProgress(g) {
  const steps = goalSteps(g), done = steps.filter(t => t.status === 'done').length;
  const mins = steps.reduce((a, t) => a + spent(t.id) + (t.status === 'done' && t.est ? Math.max(0, t.est - spent(t.id)) : 0), 0);
  return { steps: steps.length, done, pct: steps.length ? Math.round(done / steps.length * 100) : 0, mins, days: g.date ? daysBetween(today(), g.date) : null };
}
const goalsOf = a => items('goals').filter(g => g.area === a && g.status !== 'done').sort((x, y) => (x.date || '9').localeCompare(y.date || '9'));
const nextExam = () => items('goals').filter(g => g.kind === 'exam' && g.date >= today() && g.status !== 'done').sort((a, b) => a.date.localeCompare(b.date))[0];
const habitDone = (h, d) => !!get('log', `habit:${h.id}:${d}`);
function habitStats(h) {
  const t = today(), ws = weekStart(t);
  if (h.type === 'break') {
    const slips = items('log').filter(l => l.kind === 'slip' && l.ref === h.id).map(l => l.d).sort();
    const from = slips.length ? slips[slips.length - 1] : (h.since || t);
    return { clean: Math.max(0, daysBetween(from, t)), slippedToday: slips.includes(t) };
  }
  const dates = new Set(items('log').filter(l => l.kind === 'habit' && l.ref === h.id).map(l => l.d));
  let week = 0; for (let i = 0; i < 7; i++) if (dates.has(addDays(ws, i))) week++;
  const target = h.perWeek || 7; let streak = 0, unit = 'day';
  if (target >= 7) { let k = dates.has(t) ? t : addDays(t, -1); while (dates.has(k)) { streak++; k = addDays(k, -1); } }
  else { unit = 'week'; const wk = w => { let n = 0; for (let i = 0; i < 7; i++) if (dates.has(addDays(w, i))) n++; return n; }; let w = wk(ws) >= target ? ws : addDays(ws, -7); while (wk(w) >= target) { streak++; w = addDays(w, -7); } }
  return { week, target, streak, unit, today: dates.has(t), last7: Array.from({ length: 7 }, (_, i) => dates.has(addDays(t, i - 6))) };
}
function toggleHabit(h) {
  const id = `habit:${h.id}:${today()}`;
  if (get('log', id)) { logSet(id, null); toast('Unticked ' + h.title); }
  else { logSet(id, { kind: 'habit', ref: h.id, d: today(), chips: 5 }); const s = habitStats(h); toast(`${h.title} · +5 chips${s.streak > 1 ? ` · ${s.streak} ${s.unit}s running` : ''}`); }
  render();
}

/* ---- Moodle (from the weekly sync) ---- */
const modules = () => (M.modules && M.modules.modules) || [];
const modName = code => { const m = modules().find(x => x.code === code); return m ? cleanName(m.name) : code; };
const moodleDone = cmid => !!(M.done && M.done.deadlines && M.done.deadlines[cmid]);
const moodleDeadlines = () => ((M.deadlines && M.deadlines.deadlines) || []).map(d => ({ ...d, day: londonDay(new Date(d.due)) }));
function fixedOn(d) {
  const wd = DOW[weekday(d) - 1], out = eventsOn(d).map(e => ({ label: e.title, when: e.allDay ? 'all day' : `${hm(londonMin(e.start))}–${hm(londonMin(e.end))}`, sort: e.allDay ? -1 : londonMin(e.start), cal: e.cal }));
  for (const r of ((M.timetable || {}).recurring) || []) if ((r.days || []).includes(wd) && !out.some(o => o.label.toLowerCase() === r.label.toLowerCase())) out.push({ label: r.label, when: r.start ? `${r.start}–${r.end}` : (r.window || ''), sort: r.start ? +r.start.slice(0, 2) * 60 + +r.start.slice(3) : 2000 });
  return out.sort((a, b) => a.sort - b.sort);
}
async function tickMoodle(cmid) {
  const done = clone(M.done || { deadlines: {} }); done.deadlines = done.deadlines || {};
  const was = !!done.deadlines[cmid]; if (was) delete done.deadlines[cmid]; else done.deadlines[cmid] = { at: new Date().toISOString() };
  const before = M.done; M.done = done; render();
  try {
    if (!LOCAL) {
      const head = await gh(contentPath(MOODLE.done) + '?ref=' + encodeURIComponent(cfg.branch));
      const sha = head.ok ? (await head.json()).sha : undefined;
      const r = await putFile(MOODLE.done, b64(JSON.stringify(done, null, 1) + '\n'), was ? 'Mark deadline not done' : 'Mark deadline done', sha);
      if (!r.ok) throw new Error(`Saving failed (GitHub said ${r.status}).`);
    }
    persistCache(); toast(was ? 'Marked as not done.' : 'Deadline done.');
  } catch (e) { M.done = before; render(); toast(e.message); }
}

/* ---- weather (Open-Meteo: free, no key) ---- */
const WX = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunder' };
let WEATHER = load('pp-weather', null);
async function loadWeather() {
  const w = settings().weather || {}; if (!w.lat) return;
  if (WEATHER && WEATHER.key === `${w.lat},${w.lon}` && Date.now() - WEATHER.at < 30 * 60000) return;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=Europe%2FLondon`);
    const j = await r.json();
    WEATHER = { key: `${w.lat},${w.lon}`, at: Date.now(), temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, hi: Math.round(j.daily.temperature_2m_max[0]), lo: Math.round(j.daily.temperature_2m_min[0]), rain: j.daily.precipitation_probability_max[0] };
    save('pp-weather', WEATHER); if (route() === 'home') render();
  } catch (e) {}
}


/* ================= calendar (live through the Painless bridge) ================= */
const BRIDGE = 'https://painless-bridge.airyanjenson.workers.dev';
const CAL = { weeks: load('pp-cal', {}), loading: {}, err: null };
const CAL_H0 = 7, CAL_H1 = 24, CAL_PX = 0.8; // 07:00-24:00, pixels per minute
function tzOffMin(utcMs) { // minutes London is ahead of UTC at that moment
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(utcMs)).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - utcMs) / 60000);
}
function londonToIso(day, hm) { const [h, m] = hm.split(':').map(Number), g = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h, m); let t = g - tzOffMin(g) * 60000; t = g - tzOffMin(t) * 60000; return new Date(t).toISOString(); }
const londonMin = iso => { const d = new Date(iso); return Math.round((d.getTime() / 60000 + tzOffMin(d.getTime())) % 1440 + 1440) % 1440; };
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
async function loadEvents(ws, force) {
  if (CAL.loading[ws] || (!force && CAL.weeks[ws] && Date.now() - CAL.weeks[ws].at < 120000)) return;
  CAL.loading[ws] = true;
  try {
    let events;
    if (LOCAL) { const r = await fetch('_local/calendar-sample.json', { cache: 'no-store' }); events = r.ok ? (await r.json()).events : []; }
    else {
      if (!cfg.token) return;
      const r = await fetch(`${BRIDGE}/events?from=${ws}&to=${addDays(ws, 6)}`, { headers: { Authorization: 'Bearer ' + cfg.token }, cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `The calendar bridge said ${r.status}.`);
      events = j.events || []; CAL.err = (j.errors || [])[0] || null;
    }
    CAL.weeks[ws] = { events, at: Date.now() };
    const keep = Object.keys(CAL.weeks).sort().slice(-4); save('pp-cal', Object.fromEntries(keep.map(k => [k, CAL.weeks[k]])));
  } catch (e) { CAL.err = e.message || 'Could not reach your calendar.'; }
  CAL.loading[ws] = false;
  if (['plan', 'home'].includes(route().split('/')[0])) render();
}
function eventsOn(d) { // calendar events for a London day; Painless copies of tasks are shown as the tasks themselves
  const w = CAL.weeks[weekStart(d)]; if (!w) return [];
  return w.events.filter(e => (e.allDay ? (e.start <= d && e.end > d) : londonDay(new Date(e.start)) === d) && !(e.cal === 'Painless' && e.task && get('tasks', e.task)));
}
/* keep the Painless calendar in step with tasks that have a day and a time */
const BQ = {};
function queueBridge(id) { clearTimeout(BQ[id]); BQ[id] = setTimeout(() => bridgeSync(id), 900); }
async function bridgeSync(id) {
  if (LOCAL || !cfg.token) return;
  const t = get('tasks', id);
  try {
    let r;
    if (t && t.on && t.time) {
      const start = londonToIso(t.on, t.time), mins = t.est || 60;
      r = await fetch(`${BRIDGE}/painless/${encodeURIComponent(id)}`, { method: 'PUT', headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: (t.status === 'done' ? '✓ ' : '') + t.title, start, end: new Date(Date.parse(start) + mins * 60000).toISOString(), notes: t.notes || '', task: id }) });
    } else r = await fetch(`${BRIDGE}/painless/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + cfg.token } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `bridge said ${r.status}`);
  } catch (e) { toast('Apple Calendar not updated yet: ' + (e.message || 'no connection') + '. It will retry.'); setTimeout(() => bridgeSync(id), 60000); }
}
function calRelevant(o, n) { const has = x => x && !x.del && x.on && x.time; return (has(o) || has(n)) && (!o || !n || o.on !== n.on || o.time !== n.time || o.est !== n.est || o.title !== n.title || o.status !== n.status || !!o.del !== !!n.del || o.notes !== n.notes); }
function placeTask(id, day, mins) {
  const t = clone(get('tasks', id)); if (!t) return;
  const before = { on: t.on, time: t.time }; mins = Math.max(CAL_H0 * 60, Math.min(CAL_H1 * 60 - 15, Math.round(mins / 15) * 15));
  t.on = day; t.time = hm(mins); if (!t.est) t.est = 60; upsert('tasks', t); S.ui.placing = null;
  toast(`${t.title}: ${fmtDay(day)} ${t.time} · in your Painless calendar`, () => { const x = clone(get('tasks', id)); if (before.on) x.on = before.on; else delete x.on; if (before.time) x.time = before.time; else delete x.time; upsert('tasks', x); render(); });
  render();
}
function calGrid(ws) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i)), H = (CAL_H1 - CAL_H0) * 60 * CAL_PX, t0 = today();
  const placing = S.ui.placing && get('tasks', S.ui.placing);
  const inWeek = items('tasks').filter(x => x.status !== 'done' && !x.repeat && ((x.on && x.on >= ws && x.on <= days[6] && !x.time) || !x.on));
  const tray = inWeek.sort((a, b) => (a.on ? 0 : 1) - (b.on ? 0 : 1) || (a.on || '').localeCompare(b.on || '') || (b.created || 0) - (a.created || 0)).slice(0, 30);
  const block = (top, h, cls, inner, attrs) => `<div class="cal-b ${cls}" style="top:${top}px;height:${Math.max(18, h)}px" ${attrs}>${inner}</div>`;
  const col = d => {
    const evs = eventsOn(d).filter(e => !e.allDay).map(e => { const s = londonMin(e.start), en = Math.max(s + 15, londonDay(new Date(e.end)) === d ? londonMin(e.end) : 1440);
      if (en <= CAL_H0 * 60) return ''; const top = (Math.max(s, CAL_H0 * 60) - CAL_H0 * 60) * CAL_PX;
      return block(top, (en - Math.max(s, CAL_H0 * 60)) * CAL_PX, 'ev', `<b>${esc(e.title)}</b><span>${hm(s)}</span>`, `data-act="evInfo" data-id="${esc(e.id)}" style="${e.color ? `--ev:${esc(e.color)}` : ''}"`); });
    const tks = [...items('tasks').filter(x => !x.repeat && x.on === d && x.time), ...items('tasks').filter(x => x.repeat && x.time && occursOn(x, d) && !occSkipped(x, d))].map(x => {
      const s = +x.time.slice(0, 2) * 60 + +x.time.slice(3, 5), len = x.est || 60, done = x.repeat ? occDone(x, d) : x.status === 'done';
      return block((Math.max(s, CAL_H0 * 60) - CAL_H0 * 60) * CAL_PX, len * CAL_PX, 'tk' + (done ? ' done' : ''), `<b>${done ? '✓ ' : ''}${esc(x.title)}</b><span>${x.time}–${hm(s + len)}</span>`,
        `data-act="itemMenu" data-id="${esc(x.id)}" data-d="${d}" draggable="true" data-drag="${esc(x.id)}"`); });
    const now = d === t0 ? (() => { const n = londonMin(new Date().toISOString()); return n >= CAL_H0 * 60 ? `<div class="cal-now" style="top:${(n - CAL_H0 * 60) * CAL_PX}px"></div>` : ''; })() : '';
    return `<div class="cal-col ${d === t0 ? 'today' : ''}" data-act="colClick" data-d="${d}" style="height:${H}px">${evs.join('')}${tks.join('')}${now}</div>`;
  };
  const allDay = d => [
    ...items('goals').filter(g => g.kind === 'exam' && g.date === d).map(g => `<div class="cal-chip exam">Exam: ${esc(g.title.replace(/ exam$/, ''))}</div>`),
    ...moodleDeadlines().filter(x => x.day === d && !moodleDone(x.cmid)).map(x => `<div class="cal-chip due">Due: ${esc(x.title)}</div>`),
    ...eventsOn(d).filter(e => e.allDay).map(e => `<div class="cal-chip ev" data-act="evInfo" data-id="${esc(e.id)}">${esc(e.title)}</div>`),
    ...items('tasks').filter(x => !x.repeat && x.status !== 'done' && x.on === d && !x.time).map(x => `<button class="cal-chip tk ${S.ui.placing === x.id ? 'sel' : ''}" data-act="pickPlace" data-id="${esc(x.id)}" draggable="true" data-drag="${esc(x.id)}">${esc(x.title)}</button>`)
  ].join('');
  const w = CAL.weeks[ws];
  return `${placing ? `<div class="card" style="border-color:var(--accent);position:sticky;top:8px;z-index:6"><div class="row between wrap"><span><b>Tap a time</b> to place "${esc(placing.title)}"${placing.est ? ` (${fmtMin(placing.est)})` : ''}</span><button class="btn sm" data-act="cancelPlace">Cancel</button></div></div>` : ''}
    <div class="cal-wrap"><div class="cal" style="--cols:7">
      <div class="cal-gut"></div>${days.map(d => `<div class="cal-dh ${d === t0 ? 'today' : ''}"><b>${esc(DOW[weekday(d) - 1])}</b> ${+d.slice(8)}<div class="cal-ad">${allDay(d)}</div></div>`).join('')}
      <div class="cal-gut">${Array.from({ length: CAL_H1 - CAL_H0 }, (_, i) => `<div style="height:${60 * CAL_PX}px">${String(CAL_H0 + i).padStart(2, '0')}:00</div>`).join('')}</div>${days.map(col).join('')}
    </div></div>
    <p class="tiny muted" style="margin:0">${CAL.err ? `<span style="color:var(--amber)">${esc(CAL.err)}</span>` : w ? `Google and Apple Calendar, live · updated ${esc(ago(new Date(w.at).toISOString()))}` : 'Loading your calendar…'} · <button class="btn ghost sm" style="padding:0;min-height:0" data-act="calRefresh">refresh</button></p>
    <div class="card"><div class="head"><h3>To place</h3><span class="small muted">drag onto the calendar, or tap then tap a time</span></div>
      ${tray.length ? `<div class="row wrap" style="gap:6px">${tray.map(x => `<button class="cal-chip tk ${S.ui.placing === x.id ? 'sel' : ''}" data-act="pickPlace" data-id="${esc(x.id)}" draggable="true" data-drag="${esc(x.id)}">${esc(x.title)}<span>${x.on ? esc(DOW[weekday(x.on) - 1]) : 'no day'}${x.est ? ' · ' + fmtMin(x.est) : ''}</span></button>`).join('')}</div>` : '<p class="muted small" style="margin:0">Everything this week has a time.</p>'}</div>`;
}

/* ================= spoken briefing (read out by the iPhone Shortcut) ================= */
const plain = x => String(x || '').replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '').replace(/…/g, '').replace(/\s+/g, ' ').trim();
const sayHm = t => { const h = +t.slice(0, 2), m = +t.slice(3, 5); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
const sayList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function speechFor(d) {
  const t0 = today(), open = dayItems(d).filter(x => !x.done);
  if (d > t0) for (const t of items('tasks')) if (!t.repeat && t.status !== 'done' && t.on && t.on < d && !open.some(x => x.t.id === t.id)) open.push({ t, d, late: true });
  open.sort((a, b) => (a.t.time || '99').localeCompare(b.t.time || '99'));
  const out = [];
  if (!open.length) out.push('Your list. Nothing planned today, so pick one thing that moves you forward.');
  else {
    const lead = ['First', 'Next', 'Then', 'After that', 'Also', 'And'];
    const shown = open.slice(0, 6), lines = shown.map((x, i) => `${i === shown.length - 1 && i > 0 ? 'Finally' : lead[i]}, ${plain(x.t.title)}${x.t.time ? `, at ${sayHm(x.t.time)}` : ''}.`);
    out.push(`Your list. ${open.length === 1 ? 'Just one thing today.' : `${open.length} things today.`} ${lines.join(' ')}${open.length > 6 ? ` Plus ${open.length - 6} more in the app.` : ''}`);
    const late = open.filter(x => x.late).length; if (late) out.push(`${late === 1 ? 'One of these was' : late + ' of these were'} carried over, so get ${late === 1 ? 'it' : 'them'} done early.`);
  }
  const due = moodleDeadlines().filter(x => x.day >= d && x.day <= addDays(d, 3) && !moodleDone(x.cmid)).map(x => `${plain(x.title)}, ${x.day === d ? 'today' : 'on ' + DOW_LONG(x.day)}.`);
  if (due.length) out.push(`Due soon. ${due.join(' ')}`);
  const hab = items('habits').filter(h => h.type !== 'break').map(h => [h, habitStats(h)]).filter(([h, s]) => s.week < s.target && !(d === t0 && s.today));
  if (hab.length) out.push(`Habits. ${hab.map(([h, s]) => `${plain(h.title)}${s.target < 7 ? `, ${s.week} of ${s.target} this week` : ''}.`).join(' ')}`);
  const ex = items('goals').filter(g => g.kind === 'exam' && g.date >= d && g.status !== 'done').sort((a, b) => a.date.localeCompare(b.date))[0];
  if (ex) { const n = daysBetween(d, ex.date), name = plain(ex.title.replace(/ exam$/i, '')); out.push(n === 0 ? `${name} exam is today. You've prepared for this. Good luck.` : n === 1 ? `${name} exam is tomorrow. Final push.` : `${n} days until ${name}. Every session counts.`); }
  return out.join('\n\n');
}
const DOW_LONG = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
let SPEECH_T = null, SPEECH_LAST = load('pp-speech-last', '');
function queueSpeech() { clearTimeout(SPEECH_T); SPEECH_T = setTimeout(pushSpeech, 4000); }
async function pushSpeech() {
  if (LOCAL || !cfg.token || !S.loaded) return;
  try {
    const s = settings(), days = {};
    for (let i = 0; i < 7; i++) { const d = addDays(today(), i); days[d] = { tasks: speechFor(d) }; }
    const body = JSON.stringify({ name: s.name || '', motto: s.motto || '', place: s.weather && s.weather.lat ? { lat: s.weather.lat, lon: s.weather.lon } : null, days });
    if (body === SPEECH_LAST) return;
    const r = await fetch(`${BRIDGE}/speech`, { method: 'PUT', headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' }, body });
    if (r.ok) { SPEECH_LAST = body; save('pp-speech-last', body); }
  } catch (e) {}
}
/* ================= views ================= */
const route = () => location.hash.slice(1) || 'home';
function nav() {
  const r = route().split('/')[0], tabs = [['home', 'Home'], ['plan', 'Plan'], ['goals', 'Goals'], ['areas', 'Areas'], ['settings', 'Settings']];
  const on = id => r === id || (id === 'areas' && (r === 'area' || r === 'uni'));
  $('#tabs').innerHTML = tabs.map(([id, l]) => `<a href="#${id}" class="${on(id) ? 'on' : ''}" ${on(id) ? 'aria-current="page"' : ''}>${icon(id)}<span>${l}</span></a>`).join('');
  $('#rail').innerHTML = `${LOGO}${tabs.map(([id, l]) => `<a href="#${id}" class="${on(id) ? 'on' : ''}">${icon(id)}<span>${l}</span></a>`).join('')}
    <div class="sub">Areas</div>${shownAreas().map(a => `<a href="#area/${esc(a.id)}" class="${route() === 'area/' + a.id ? 'on' : ''}">${icon(a.icon)}<span>${esc(a.name)}</span></a>`).join('')}
    <div class="foot"><span class="sync"></span> ${esc(chipBalance().toLocaleString())} chips</div>`;
}
function itemRow(x, opts = {}) {
  const t = x.t, rem = remaining(t), g = t.goal && get('goals', t.goal);
  const meta = [t.time ? `<b>${esc(t.time)}</b>` : '', opts.showDay && x.d !== today() ? relDay(x.d) : '', x.late ? '<span style="color:var(--amber)">from ' + esc(relDay(t.on)) + '</span>' : '', x.rep ? repeatLabel(t.repeat) : '',
    t.est ? (rem < t.est && rem > 0 ? `${fmtMin(rem)} left of ${fmtMin(t.est)}` : fmtMin(t.est)) : '', t.due ? 'due ' + esc(relDay(t.due)) : '', g ? esc(g.title) : esc(areaOf(t.area).name),
    (t.notes || (t.checklist || []).length || (t.files || []).length) ? '📎' : ''].filter(Boolean).join(' · ');
  return `<div class="li ${x.done ? 'done' : ''}">
    <button class="tick ${x.done ? 'on' : ''}" data-act="tick" data-id="${esc(t.id)}" data-d="${esc(x.d)}" aria-label="${x.done ? 'Mark not done' : 'Mark done'}: ${esc(t.title)}">${x.done ? '✓' : ''}</button>
    <div class="grow" data-act="openTask" data-id="${esc(t.id)}" style="cursor:pointer"><div class="t">${t.star ? '★ ' : ''}${esc(t.title)}</div>${meta ? `<div class="m">${meta}</div>` : ''}</div>
    ${x.done ? '' : `<button class="more" data-act="itemMenu" data-id="${esc(t.id)}" data-d="${esc(x.d)}" aria-label="Options for ${esc(t.title)}">⋯</button>`}</div>`;
}
function habitChips() {
  const hs = items('habits').filter(h => !h.archived);
  if (!hs.length) return '<p class="muted small" style="margin:0">No habits yet. Add one in Goals.</p>';
  return `<div class="row wrap" style="gap:8px">${hs.map(h => {
    const s = habitStats(h);
    if (h.type === 'break') return `<button class="pill ${s.slippedToday ? 'red' : 'on'}" data-act="habitInfo" data-id="${esc(h.id)}">${esc(h.title)}: ${s.clean} day${s.clean === 1 ? '' : 's'}</button>`;
    return `<button class="pill ${s.today ? 'on' : ''}" data-act="habit" data-id="${esc(h.id)}">${s.today ? '✓ ' : ''}${esc(h.title)}${s.target < 7 ? ` ${s.week}/${s.target}` : ''}</button>`;
  }).join('')}</div>`;
}

const LOGO = '<div class="brand" role="img" aria-label="Painless Planner">P<b>AI</b>NLESS<br>PLANNER</div>';
function viewSetup() {
  return `<div class="stack" style="max-width:560px">${LOGO}
  <div><div class="eyebrow">Welcome</div><h1>Connect your data</h1></div>
  <div class="card stack">
    <p style="margin:0">Painless Planner reads your private <b>${esc(cfg.repo)}</b> repo on GitHub. It needs a <b>key</b> that you make once on each device. The key stays on this device only.</p>
    <ol class="small" style="margin:0;padding-left:20px;line-height:1.7">
      <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub › New fine-grained key</a>.</li>
      <li>Name it after this device. Expiration: <b>90 days</b>.</li>
      <li>Repository access: <b>Only select repositories</b> › <b>${esc(cfg.repo)}</b>.</li>
      <li>Permissions: <b>Contents</b> and <b>Actions</b>, both <b>Read and write</b>.</li>
      <li>Generate it, copy it and paste it below.</li>
    </ol>
    <label class="f" for="tok">Your key<input type="password" id="tok" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
    <button class="btn primary" data-act="saveToken">Connect</button>
    ${S.err ? `<p class="small" style="color:var(--red);margin:0">${esc(S.err)}</p>` : ''}
  </div></div>`;
}
function banner() {
  const h = (M.health || {}).moodle_sync, bad = Object.values(ST).find(s => s.err);
  if (S.err) return `<div class="card bad"><b>Couldn't update.</b> <span class="small">${esc(S.err)}</span></div>`;
  if (bad) return `<div class="card warn"><b>Not saved yet.</b> <span class="small">${esc(bad.err)}</span></div>`;
  if (h && h.status === 'error') return `<div class="card bad"><b>Moodle check failed.</b> <span class="small">${esc(h.message)}</span></div>`;
  return '';
}

function viewHome() {
  const s = settings(), t = today(), hr = hourNow(), ex = nextExam();
  const todays = dayItems(t), open = todays.filter(x => !x.done), top = open.slice(0, 3);
  const builds = items('habits').filter(h => h.type !== 'break' && !h.archived), hDone = builds.filter(h => habitDone(h, t)).length;
  const soon = [
    ...moodleDeadlines().filter(d => !moodleDone(d.cmid) && d.day >= t && daysBetween(t, d.day) <= 7).map(d => ({ title: d.title, day: d.day, sub: modName(d.module), url: d.url })),
    ...items('tasks').filter(x => x.status !== 'done' && x.due && x.due >= t && daysBetween(t, x.due) <= 7).map(x => ({ title: x.title, day: x.due, sub: areaOf(x.area).name, id: x.id }))
  ].sort((a, b) => a.day.localeCompare(b.day));
  const fixed = fixedOn(t);
  return `<div class="stack">
    <div><div class="eyebrow">${esc(fmtLong(t))}</div><h1>${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}${s.name ? ', ' + esc(s.name) : ''}</h1>
      ${s.motto ? `<div class="motto">${esc(s.motto)}</div>` : ''}</div>
    ${banner()}
    <div class="tiles">
      ${ex ? `<a class="tile" href="#area/uni" style="text-decoration:none;color:inherit"><b>${daysBetween(t, ex.date)}</b><span>days to ${esc(ex.title.replace(/ exam$/, '').replace(/ (&|and) .*$/, ''))} exam</span></a>` : `<div class="tile"><b>${open.length}</b><span>left today</span></div>`}
      <div class="tile"><b>${hDone}/${builds.length}</b><span>habits today</span></div>
      <div class="tile"><b>${WEATHER ? WEATHER.temp + '°' : '–'}</b><span>${WEATHER ? esc((WX[WEATHER.code] || '') + (WEATHER.rain > 40 ? ` · ${WEATHER.rain}% rain` : '')) : esc((s.weather || {}).place || 'Weather')}</span></div>
    </div>
    ${weekday(t) === 7 || (weekday(t) === 1 && hr < 10) ? `<button class="card" data-act="planWeek" style="text-align:left;cursor:pointer;border-color:var(--accent)"><b>Plan your week</b><div class="small muted">${items('tasks').filter(x => x.status !== 'done' && !x.on && !x.repeat).length} tasks have no day yet. Give them one.</div></button>` : ''}
    <div class="card"><div class="head"><h3>Today's top 3</h3><a href="#plan" class="small">Full plan (${open.length} left)</a></div>
      ${top.length ? `<div class="list">${top.map(x => itemRow(x)).join('')}</div>` : `<p class="muted" style="margin:0">${todays.length ? 'All done for today. Nice.' : 'Nothing planned yet.'}</p>`}
      <div class="addbar" style="margin-top:10px"><input type="text" id="qa-home" placeholder="Add to today: CV checks 1h, gym tonight…" aria-label="Add to today" data-keep><button class="btn sm primary" data-act="quickAdd" data-src="qa-home">Add</button></div>
    </div>
    <div class="card"><div class="head"><h3>Habits</h3><span class="small muted">tap when done</span></div>${habitChips()}</div>
    ${fixed.length ? `<div class="card"><div class="head"><h3>On today</h3></div><div class="list">${fixed.map(f => `<div class="li"><div class="grow"><div class="t">${esc(f.label)}</div><div class="m">${esc(f.when)}</div></div></div>`).join('')}</div></div>` : ''}
    ${soon.length ? `<div class="card"><div class="head"><h3>Due this week</h3></div><div class="list">${soon.map(x => `<div class="li"><div class="grow"><div class="t">${x.url ? `<a href="${safeUrl(x.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(x.title)}</a>` : `<span data-act="openTask" data-id="${esc(x.id)}" style="cursor:pointer">${esc(x.title)}</span>`}</div><div class="m">${esc(x.sub)}</div></div><span class="pill ${daysBetween(t, x.day) <= 1 ? 'red' : daysBetween(t, x.day) <= 3 ? 'amber' : ''}">${esc(relDay(x.day))}</span></div>`).join('')}</div></div>` : ''}
    <div><h3 style="margin:4px 0 10px">Your areas</h3><div class="grid">${shownAreas().map(a => { const g = goalsOf(a.id)[0], p = g && goalProgress(g), n = items('tasks').filter(x => x.area === a.id && x.status !== 'done').length;
      return `<a class="tile" href="#area/${esc(a.id)}" style="text-decoration:none;color:inherit"><div class="row" style="gap:8px">${icon(a.icon)}<b style="font-size:15px">${esc(a.name)}</b></div>
        <div class="small muted" style="margin:6px 0 8px">${g ? esc(g.title) + (p.days != null ? ` · ${p.days}d` : '') : `${n} open task${n === 1 ? '' : 's'}`}</div>${g ? `<div class="bar"><i style="width:${p.pct}%"></i></div>` : ''}</a>`; }).join('')}</div></div>
    <p class="tiny muted" style="text-align:center;margin:0"><span class="sync"></span> ${esc(chipBalance().toLocaleString())} chips · updated ${esc(ago(S.fetchedAt))} · <button class="btn ghost sm" data-act="refresh" style="min-height:0;padding:0">refresh</button></p>
  </div>`;
}

function viewPlan() {
  const tab = S.ui.planTab;
  return `<div class="stack">
    <div class="row between wrap"><div><div class="eyebrow">Plan</div><h1>${tab === 'today' ? 'Today' : tab === 'tomorrow' ? 'Tomorrow' : tab === 'week' ? 'This week' : 'All tasks'}</h1></div>
      <div class="seg" role="group" aria-label="Plan view">${[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Week'], ['all', 'All']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="planTab" data-v="${k}">${l}</button>`).join('')}</div></div>
    ${banner()}
    ${tab === 'today' ? planToday() : tab === 'tomorrow' ? planToday(addDays(today(), 1)) : tab === 'week' ? planWeek() : planAll()}
  </div>`;
}
function planToday(day) {
  const isTom = !!day, t = day || today(), list = dayItems(t), open = list.filter(x => !x.done), done = list.filter(x => x.done);
  const groups = [['late', 'Carried over'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['any', 'Any time']];
  const grp = x => x.late ? 'late' : (x.t.part || 'any');
  const unplanned = items('tasks').filter(x => x.status !== 'done' && !x.on && !x.repeat);
  return `${isTom ? `<p class="small muted" style="margin:0">Plan ${esc(fmtLong(t))}. Anything you add here goes on tomorrow.</p>` : ''}
    <div class="addbar"><input type="text" id="qa-plan" placeholder="${isTom ? 'Add for tomorrow: gym morning, essay 2h' : 'Add: collect jeans fri · SimVenture every 2 days 30m'}" aria-label="Add a task" data-keep><button class="btn sm primary" data-act="quickAdd" data-src="qa-plan" data-on="${t}">Add</button></div>
    <p class="tiny muted" style="margin:-6px 4px 0">Type naturally: a day (fri, tomorrow, 20 jan), a time (1h, 30m), "every 2 days", "morning", "#uni". Tap ⋯ on a task to move it, log part of it or remove it from today.</p>
    <div class="card"><div class="head"><h3>${open.length} ${isTom ? 'planned' : 'to do'}</h3>${open.length > 1 && !isTom ? `<button class="btn sm" data-act="tickAll">Tick all done</button>` : ''}</div>
      ${open.length ? groups.map(([k, l]) => { const g = open.filter(x => grp(x) === k); return g.length ? `<div class="sect">${l}</div><div class="list">${g.map(x => itemRow(x)).join('')}</div>` : ''; }).join('') : '<p class="muted" style="margin:0">Nothing left for today.</p>'}
      ${done.length ? `<div class="sect">Done today</div><div class="list">${done.map(x => itemRow(x)).join('')}</div>` : ''}</div>
    ${isTom ? `<div class="card"><div class="head"><h3>Pick from your tasks</h3><span class="small muted">${unplanned.length} without a day</span></div>
      ${unplanned.length ? `<div class="list">${unplanned.sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (b.created || 0) - (a.created || 0)).slice(0, 15).map(x => `<div class="li"><div class="grow"><div class="t">${esc(x.title)}</div><div class="m">${esc(areaOf(x.area).name)}${x.est ? ' · ' + fmtMin(x.est) : ''}${x.due ? ' · due ' + esc(relDay(x.due)) : ''}</div></div><button class="btn sm" data-act="assign" data-id="${esc(x.id)}" data-v="${t}">Add</button></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">Every task has a day.</p>'}</div>`
      : `<div class="card"><div class="head"><h3>Habits</h3></div>${habitChips()}</div>`}`;
}
function planWeek() {
  const wsx = addDays(weekStart(today()), 7 * S.ui.weekOff); loadEvents(wsx);
  if (S.ui.weekView !== 'list') return `<div class="row between wrap"><div class="seg">${[[0, 'This week'], [1, 'Next week'], [2, 'In 2 weeks']].map(([k, l]) => `<button class="${S.ui.weekOff === k ? 'on' : ''}" data-act="weekOff" data-v="${k}">${l}</button>`).join('')}</div><button class="btn sm ghost" data-act="weekView" data-v="list">List view</button></div>${calGrid(wsx)}`;
  const ws = addDays(weekStart(today()), 7 * S.ui.weekOff), unplanned = items('tasks').filter(x => x.status !== 'done' && !x.on && !x.repeat);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  return `<div class="row between wrap"><div class="seg">${[[0, 'This week'], [1, 'Next week']].map(([k, l]) => `<button class="${S.ui.weekOff === k ? 'on' : ''}" data-act="weekOff" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="row"><button class="btn sm ghost" data-act="weekView" data-v="grid">Calendar view</button><button class="btn sm" data-act="planWeek">Plan unplanned (${unplanned.length})</button></div></div>
    ${days.map(d => { const its = dayItems(d), ex = items('goals').filter(g => g.kind === 'exam' && g.date === d), dl = moodleDeadlines().filter(x => x.day === d && !moodleDone(x.cmid)), fx = fixedOn(d);
      const mins = its.filter(x => !x.done).reduce((a, x) => a + (remaining(x.t) ?? 0), 0);
      return `<div class="card" style="${d === today() ? 'border-color:var(--accent)' : ''}"><div class="dayhead"><h3>${esc(fmtDay(d))}${d === today() ? ' · today' : ''}</h3><span class="small muted">${mins ? fmtMin(mins) + ' planned' : ''}</span></div>
        ${[...ex.map(g => `<div class="small" style="color:var(--red);font-weight:600">Exam: ${esc(g.title)} ${esc(g.time || '')}</div>`), ...dl.map(x => `<div class="small" style="color:var(--amber);font-weight:600">Due: ${esc(x.title)} (${esc(modName(x.module))})</div>`), ...fx.map(f => `<div class="small muted">${esc(f.label)} · ${esc(f.when)}</div>`)].join('')}
        ${its.length ? `<div class="list" style="margin-top:6px">${its.map(x => itemRow(x)).join('')}</div>` : '<div class="small muted" style="margin-top:4px">Nothing planned.</div>'}
        <button class="btn ghost sm" data-act="addOn" data-d="${d}" style="margin-top:4px">+ Add to ${esc(DOW[weekday(d) - 1])}</button></div>`; }).join('')}`;
}
function planAll() {
  const q = S.ui.allQ.trim().toLowerCase(), ar = S.ui.allArea;
  let list = items('tasks').filter(x => S.ui.allDone ? x.status === 'done' : x.status !== 'done');
  if (ar !== 'all') list = list.filter(x => x.area === ar);
  if (q) list = list.filter(x => (x.title + ' ' + (x.notes || '')).toLowerCase().includes(q));
  list.sort((a, b) => S.ui.allDone ? (b.doneAt || '').localeCompare(a.doneAt || '') || (b.u || 0) - (a.u || 0) : (b.created || 0) - (a.created || 0));
  return `<div class="addbar"><input type="text" id="qa-all" placeholder="Add a task (no day): Fin Econ catch-up 3h #uni" aria-label="Add a task" data-keep><button class="btn sm primary" data-act="quickAdd" data-src="qa-all">Add</button></div>
    <input type="search" id="all-q" placeholder="Search your tasks" value="${esc(S.ui.allQ)}" aria-label="Search tasks">
    <div class="row wrap" style="gap:6px"><button class="pill ${ar === 'all' ? 'on' : ''}" data-act="allArea" data-v="all">All areas</button>${areas().map(a => `<button class="pill ${ar === a.id ? 'on' : ''}" data-act="allArea" data-v="${esc(a.id)}">${esc(a.name)}</button>`).join('')}
      <button class="pill ${S.ui.allDone ? 'on' : ''}" data-act="allDone" style="margin-left:auto">${S.ui.allDone ? 'Showing done' : 'Show done'}</button></div>
    <div class="card"><div class="head"><h3>${list.length} ${S.ui.allDone ? 'done' : 'open'}</h3><span class="small muted">${S.ui.allDone ? 'most recent first' : 'newest first'}</span></div>
      ${list.length ? `<div class="list">${list.map(t => itemRow({ t, d: t.repeat ? today() : (t.on || today()), done: t.status === 'done', rep: !!t.repeat }, { showDay: true })).join('')}</div>` : '<p class="muted" style="margin:0">Nothing here.</p>'}</div>`;
}

function goalCard(g) {
  const p = goalProgress(g), a = areaOf(g.area);
  return `<div class="li" data-act="openGoal" data-id="${esc(g.id)}" style="cursor:pointer"><div class="grow"><div class="t">${esc(g.title)}</div>
    <div class="m">${esc(a.name)}${g.date ? ` · ${esc(fmtDay(g.date))}${p.days != null ? ` (${p.days >= 0 ? p.days + ' days' : 'passed'})` : ''}` : ''} · ${p.steps ? `${p.done}/${p.steps} steps` : 'no steps yet'}${p.mins ? ` · ${fmtMin(p.mins)} logged` : ''}</div>
    <div class="bar" style="margin-top:8px"><i style="width:${p.pct}%"></i></div></div><span class="muted" aria-hidden="true">›</span></div>`;
}
function viewGoals() {
  const year = today().slice(0, 4) === '2026' ? '2027' : today().slice(0, 4);
  return `<div class="stack">
    <div class="row between wrap"><div><div class="eyebrow">Goals</div><h1>Your ${year}</h1></div><button class="btn primary" data-act="newGoal">New goal</button></div>
    ${banner()}
    ${shownAreas().map(a => { const gs = goalsOf(a.id); return `<div class="card"><div class="head"><h3>${esc(a.name)}</h3><a class="small" href="#area/${esc(a.id)}">Open area</a></div>
      ${gs.length ? `<div class="list">${gs.map(goalCard).join('')}</div>` : `<p class="muted small" style="margin:0">No goals yet. <button class="btn ghost sm" data-act="newGoal" data-area="${esc(a.id)}">Add one</button></p>`}</div>`; }).join('')}
    <div class="card"><div class="head"><h3>Habits</h3><button class="btn sm" data-act="newHabit">New habit</button></div>
      <div class="list">${items('habits').filter(h => !h.archived).map(h => { const s = habitStats(h);
        return `<div class="li" data-act="habitInfo" data-id="${esc(h.id)}" style="cursor:pointer"><div class="grow"><div class="t">${esc(h.title)}</div><div class="m">${h.type === 'break' ? `Breaking it · ${s.clean} clean day${s.clean === 1 ? '' : 's'}` : `${s.week}/${s.target} this week · ${s.streak ? s.streak + ' ' + s.unit + (s.streak > 1 ? 's' : '') + ' running' : 'no streak yet'}`}</div></div>
          ${h.type === 'break' ? '' : `<div class="row" style="gap:4px">${s.last7.map(on => `<span style="width:9px;height:9px;border-radius:50%;background:${on ? 'var(--accent)' : 'var(--line)'}"></span>`).join('')}</div>`}</div>`; }).join('') || '<p class="muted small">No habits yet.</p>'}</div></div>
  </div>`;
}

function viewAreas() {
  return `<div class="stack">
    <div class="row between wrap"><div><div class="eyebrow">Areas</div><h1>Your areas</h1></div><button class="btn" data-act="manageAreas">Edit areas</button></div>
    <p class="small muted" style="margin:0">Each area holds its own goals, tasks and habits. Hide or reorder them as your priorities change.</p>
    <div class="grid">${shownAreas().map(a => { const gs = goalsOf(a.id), n = items('tasks').filter(x => x.area === a.id && x.status !== 'done').length, hs = items('habits').filter(h => h.area === a.id && !h.archived).length;
      return `<a class="card" href="#area/${esc(a.id)}" style="text-decoration:none;color:inherit"><div class="row">${icon(a.icon)}<h3>${esc(a.name)}</h3></div>
        <div class="small muted" style="margin-top:8px">${gs.length} goal${gs.length === 1 ? '' : 's'} · ${n} open task${n === 1 ? '' : 's'} · ${hs} habit${hs === 1 ? '' : 's'}</div></a>`; }).join('')}</div>
  </div>`;
}
function viewArea(id) {
  const a = areaOf(id), gs = goalsOf(id), hs = items('habits').filter(h => h.area === id && !h.archived);
  const ts = items('tasks').filter(x => x.area === id && x.status !== 'done').sort((x, y) => (x.on || '9').localeCompare(y.on || '9') || (y.created || 0) - (x.created || 0));
  return `<div class="stack">
    <div><a href="#areas" class="small">‹ Areas</a><div class="row" style="margin-top:8px">${icon(a.icon)}<h1>${esc(a.name)}</h1></div></div>
    ${banner()}
    <div class="card"><div class="head"><h3>Goals</h3><button class="btn sm" data-act="newGoal" data-area="${esc(id)}">New goal</button></div>${gs.length ? `<div class="list">${gs.map(goalCard).join('')}</div>` : '<p class="muted small" style="margin:0">No goals yet.</p>'}</div>
    ${id === 'uni' ? uniBlocks() : ''}
    <div class="card"><div class="head"><h3>Tasks</h3><span class="small muted">${ts.length} open</span></div>
      <div class="addbar" style="margin-bottom:8px"><input type="text" id="qa-area" placeholder="Add to ${esc(a.name)}" aria-label="Add a task to ${esc(a.name)}" data-keep><button class="btn sm primary" data-act="quickAdd" data-src="qa-area" data-area="${esc(id)}">Add</button></div>
      ${ts.length ? `<div class="list">${ts.map(t => itemRow({ t, d: t.repeat ? today() : (t.on || today()), rep: !!t.repeat }, { showDay: true })).join('')}</div>` : '<p class="muted small" style="margin:0">No open tasks.</p>'}</div>
    <div class="card"><div class="head"><h3>Habits</h3><button class="btn sm" data-act="newHabit" data-area="${esc(id)}">New habit</button></div>${hs.length ? `<div class="row wrap" style="gap:8px">${hs.map(h => { const s = habitStats(h); return h.type === 'break' ? `<button class="pill on" data-act="habitInfo" data-id="${esc(h.id)}">${esc(h.title)}: ${s.clean} days</button>` : `<button class="pill ${s.today ? 'on' : ''}" data-act="habit" data-id="${esc(h.id)}">${s.today ? '✓ ' : ''}${esc(h.title)} ${s.week}/${s.target}</button>`; }).join('')}</div>` : '<p class="muted small" style="margin:0">No habits here yet.</p>'}</div>
  </div>`;
}
function uniBlocks() {
  const t = today(), dls = moodleDeadlines().filter(d => d.day >= addDays(t, -14)).sort((a, b) => a.due.localeCompare(b.due)), anns = ((M.announcements || {}).announcements || []).slice(0, 5);
  return `<div class="card"><div class="head"><h3>Moodle deadlines</h3><span class="small muted">from your weekly Moodle check</span></div>
      ${dls.length ? `<div class="list">${dls.map(d => { const done = moodleDone(d.cmid); return `<div class="li ${done ? 'done' : ''}"><button class="tick ${done ? 'on' : ''}" data-act="tickMoodle" data-cmid="${esc(d.cmid)}" aria-label="Mark ${esc(d.title)}">${done ? '✓' : ''}</button><div class="grow"><div class="t"><a href="${safeUrl(d.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(d.title)}</a></div><div class="m">${esc(modName(d.module))} · due ${esc(fmtWhen(d.due))}${d.on_todo_list === false && !done ? ' · probably already submitted' : ''}</div></div></div>`; }).join('')}</div>` : '<p class="muted small" style="margin:0">No Moodle deadlines right now.</p>'}</div>
    <div class="card"><div class="head"><h3>Modules</h3><a class="small" href="#settings">Moodle health</a></div><div class="list">
      ${modules().map(m => `<a class="li" href="#uni/${encodeURIComponent(m.code)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(cleanName(m.name))}</div><div class="m">${esc(m.code)}</div></div><span class="muted">›</span></a>`).join('') || '<p class="muted small">No modules yet.</p>'}</div></div>
    ${anns.length ? `<div class="card"><div class="head"><h3>Latest announcements</h3></div><div class="list">${anns.map(a => `<details class="li" style="display:block"><summary style="cursor:pointer;list-style:none"><div class="t">${esc(a.subject)}</div><div class="m">${esc(modName(a.module))} · ${esc(fmtWhen(a.posted))}</div></summary><div class="ann-text">${esc(a.text)}</div><a class="small" href="${safeUrl(a.url)}" target="_blank" rel="noopener">Open on Moodle</a></details>`).join('')}</div></div>` : ''}`;
}
const MOD_CACHE = {};
function viewModule(code) {
  const m = modules().find(x => x.code === code);
  if (!m) return `<div class="empty">Module not found. <a href="#area/uni">Back to Uni</a></div>`;
  const anns = (((M.announcements || {}).announcements) || []).filter(a => a.module === code), c = MOD_CACHE[code];
  if (c === undefined) loadModule(code);
  const q = (S.ui.q || '').toLowerCase();
  let files = '<p class="muted">Loading files…</p>';
  if (c === 'error') files = '<p class="muted">Could not load this module\'s files.</p>';
  else if (c) files = c.sections.map((s, si) => {
    const its = s.items.filter(i => !q || (i.name + ' ' + (i.files || []).map(f => f.name).join(' ')).toLowerCase().includes(q));
    if (!its.length) return '';
    return `<details class="sec" data-sec="${esc(code + si)}" ${q || S.ui.open[code + si] ? 'open' : ''}><summary><span>${esc(s.name)}</span><span class="tiny muted">${its.length}</span></summary>
      ${its.map(i => (i.files && i.files.length ? i.files : [null]).map(f => { const name = f ? f.name : i.name, ext = f ? (i.type === 'page' ? 'page' : (name.split('.').pop() || '').slice(0, 4)) : i.type;
        return `<div class="file"><span class="kind">${esc(ext)}</span><div class="grow"><a href="${viewUrl(i.type === 'page' ? i.url : (i.link || (f && f.url) || i.url))}" target="_blank" rel="noopener" style="color:inherit">${esc(i.type === 'page' ? i.name : name)}</a>${f && f.note ? `<div class="tiny muted">${esc(f.note)}</div>` : ''}</div></div>`; }).join('')).join('')}</details>`;
  }).join('') || '<p class="muted">Nothing matches that search.</p>';
  return `<div class="stack"><div><a href="#area/uni" class="small">‹ Uni</a><div class="eyebrow" style="margin-top:8px">${esc(m.code)}</div><h1>${esc(cleanName(m.name))}</h1><a class="small" href="${safeUrl(m.url)}" target="_blank" rel="noopener">Open on Moodle</a></div>
    <div class="card"><div class="head"><h3>Announcements</h3><span class="small muted">${anns.length}</span></div>${anns.length ? `<div class="list">${anns.slice(0, 12).map(a => `<details class="li" style="display:block"><summary style="cursor:pointer;list-style:none"><div class="t">${esc(a.subject)}</div><div class="m">${esc(a.author)} · ${esc(fmtWhen(a.posted))}</div></summary><div class="ann-text">${esc(a.text)}</div></details>`).join('')}</div>` : '<p class="muted small" style="margin:0">No announcements.</p>'}</div>
    <div class="card"><div class="head"><h3>Files and pages</h3><span class="tiny muted">opens on Moodle</span></div><input type="search" id="mod-q" placeholder="Search this module" value="${esc(S.ui.q || '')}" style="margin-bottom:6px" aria-label="Search this module">${files}</div></div>`;
}
async function loadModule(code) { if (MOD_CACHE[code] !== undefined) return; MOD_CACHE[code] = null; try { MOD_CACHE[code] = (await readJSON(`moodle/${code}/contents.json`, null)) || 'error'; } catch (e) { MOD_CACHE[code] = 'error'; } if (route() === 'uni/' + code) render(); }

const THEMES = [['warm', 'Warm premium', '#F6F1E9', '#9C6B3F'], ['green', 'Card Room', '#F7F5F0', '#1F5C45'], ['pink', 'Pink', '#FBF1F3', '#C2577A'], ['dark', 'Dark', '#1B1A1F', '#D9A066']];
function viewSettings() {
  if (!S.speakLink && cfg.token && !LOCAL && !S.speakAsked) { S.speakAsked = true; fetch(`${BRIDGE}/speech-link`, { headers: { Authorization: 'Bearer ' + cfg.token } }).then(r => r.json()).then(j => { if (j.url) { S.speakLink = j.url; if (route() === 'settings') render(); } }).catch(() => { S.speakAsked = false; }); }
  const s = settings(), h = (M.health || {}).moodle_sync;
  const st = !h ? ['', 'not run yet'] : h.status === 'error' ? ['red', 'failing'] : (Date.now() - Date.parse(h.last_ok) > 8 * 864e5) ? ['amber', 'overdue'] : ['ok', 'working'];
  return `<div class="stack">
    <div><div class="eyebrow">Settings</div><h1>Settings</h1></div>
    <div class="card"><div class="head"><h3>Theme</h3><span class="small muted">this device</span></div>
      <div class="swatches">${THEMES.map(([k, l, bg, ac]) => `<button class="swatch ${curTheme() === k ? 'on' : ''}" data-act="theme" data-v="${k}" title="${l}" aria-label="${l} theme" style="background:linear-gradient(135deg,${bg} 55%,${ac} 55%)"></button>`).join('')}</div>
      <p class="tiny muted" style="margin:8px 0 0">${esc(THEMES.find(x => x[0] === curTheme())[1])}. Each device and each person can pick their own.</p></div>
    <div class="card"><div class="head"><h3>You</h3></div><div class="fgrid">
      <label class="f">Your name<input type="text" id="st-name" value="${esc(s.name || '')}" data-keep></label>
      <label class="f">Weather for<input type="text" id="st-place" value="${esc((s.weather || {}).place || '')}" placeholder="Nottingham" data-keep></label>
      <label class="f full">Motto on Home<input type="text" id="st-motto" value="${esc(s.motto || '')}" data-keep></label>
      <label class="f">Chips carried over from The Stack<input type="number" id="st-chips" value="${esc(s.chipsCarried || 0)}" min="0" step="1" data-keep></label></div>
      <button class="btn primary" style="margin-top:12px" data-act="saveMe">Save</button></div>
    <div class="card"><div class="head"><h3>Health</h3><span class="pill ${st[0]}">${st[1]}</span></div>
      <p class="small" style="margin:0">Moodle check: ${h ? `last worked ${esc(ago(h.last_ok))}. ${esc(h.message || '')}` : 'waiting for its first run.'}</p>
      <p class="small" style="margin:6px 0 0">Saving: <span class="sync"></span> ${Object.values(ST).some(x => x.err) ? esc(Object.values(ST).find(x => x.err).err) : 'everything saved to your private repo.'}</p>
      <div class="row wrap" style="margin-top:12px"><button class="btn" data-act="checkNow" ${S.checking ? 'disabled' : ''}>${S.checking ? 'Checking Moodle…' : 'Check Moodle now'}</button><button class="btn ghost" data-act="refresh">Reload my data</button></div></div>
    <div class="card"><div class="head"><h3>Alarm briefing</h3><span class="small muted">iPhone Shortcut</span></div>
      <p class="small" style="margin-top:0">When your alarm stops, Siri reads today's calendar, list, habits and exam countdown. This copies the private link the Shortcut needs. Keep it to yourself: anyone with it can hear your day's list.</p>
      <div class="row wrap"><button class="btn" data-act="copySpeak" ${S.speakLink ? '' : 'disabled'}>${S.speakLink ? 'Copy Shortcut link' : 'Getting link…'}</button><button class="btn ghost" data-act="hearBriefing">Hear it now</button></div></div>
    <div class="card"><div class="head"><h3>Areas</h3></div><p class="small muted" style="margin-top:0">${areas().map(a => esc(a.name) + (a.show === false ? ' (hidden)' : '')).join(' · ')}</p><button class="btn" data-act="manageAreas">Edit areas</button></div>
    <div class="card"><div class="head"><h3>GitHub key</h3>${cfg.token ? '<span class="pill ok">saved on this device</span>' : ''}</div>
      <p class="small" style="margin-top:0">Reads and saves <b>${esc(cfg.owner)}/${esc(cfg.repo)}</b>. The key stays on this device and is only sent to GitHub.</p>
      <div class="row wrap"><button class="btn" data-act="replaceToken">Replace key</button><button class="btn ghost" data-act="forget">Remove key from this device</button></div></div>
    <p class="tiny muted" style="text-align:center">Painless Planner ${APP_VERSION}</p></div>`;
}

/* ================= sheets ================= */
function openSheet(html) { $('#sheet').innerHTML = `<button class="btn sm close" data-act="close">Close</button>` + html; $('#scrim').hidden = false; $('#sheet').scrollTop = 0; }
function closeSheet() { $('#scrim').hidden = true; $('#sheet').innerHTML = ''; }
const areaOpts = sel => areas().map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const goalOpts = sel => `<option value="">No goal</option>` + items('goals').filter(g => g.status !== 'done').map(g => `<option value="${esc(g.id)}" ${g.id === sel ? 'selected' : ''}>${esc(g.title)}</option>`).join('');
function taskSheet(t) {
  const isNew = !t; t = t || { id: '', title: '', area: 'life', status: 'open' };
  const sp = t.id ? spent(t.id) : 0, rep = t.repeat ? (t.repeat.unit === 'weekdays' ? 'weekdays' : `${t.repeat.every || 1}${t.repeat.unit === 'week' ? 'w' : 'd'}`) : '';
  openSheet(`<div class="eyebrow">${isNew ? 'New task' : esc(areaOf(t.area).name)}</div>
    <input type="text" id="t-title" value="${esc(t.title)}" placeholder="What needs doing?" style="font-size:20px;font-weight:600;margin:8px 0 12px;font-family:var(--serif)" aria-label="Title">
    <div class="fgrid">
      <label class="f">Area<select id="t-area">${areaOpts(t.area)}</select></label>
      <label class="f">Goal<select id="t-goal">${goalOpts(t.goal)}</select></label>
      <label class="f">Do it on<input type="date" id="t-on" value="${esc(t.on || '')}"></label>
      <label class="f">At (optional)<input type="time" id="t-time" step="900" value="${esc(t.time || '')}"></label>
      <label class="f">Due by<input type="date" id="t-due" value="${esc(t.due || '')}"></label>
      <label class="f">Time of day<select id="t-part">${[['', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']].map(([v, l]) => `<option value="${v}" ${(t.part || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">How long (minutes)<input type="number" id="t-est" min="0" step="5" value="${esc(t.est || '')}" placeholder="e.g. 120"></label>
      <label class="f">Repeats<select id="t-rep">${[['', 'Does not repeat'], ['1d', 'Every day'], ['2d', 'Every 2 days'], ['3d', 'Every 3 days'], ['weekdays', 'Weekdays'], ['1w', 'Every week'], ['2w', 'Every 2 weeks']].map(([v, l]) => `<option value="${v}" ${rep === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f" style="justify-content:flex-end"><span class="check" style="padding:10px 0"><input type="checkbox" id="t-star" ${t.star ? 'checked' : ''}> Make it a top priority</span></label>
      <label class="f full">Notes<textarea id="t-notes" placeholder="Anything useful: links, details, ideas">${esc(t.notes || '')}</textarea></label>
    </div>
    ${t.est || sp ? `<p class="small muted">Logged ${fmtMin(sp)}${t.est ? ` of ${fmtMin(t.est)}` : ''}.</p>` : ''}
    <div class="sect">Checklist</div>
    <div id="t-check">${(t.checklist || []).map((c, i) => `<label class="check"><input type="checkbox" class="t-chk" data-i="${i}" ${c.done ? 'checked' : ''}><span class="grow">${esc(c.text)}</span></label>`).join('')}</div>
    <div class="row"><input type="text" id="t-newchk" placeholder="Add a checklist item" aria-label="Add a checklist item"><button class="btn sm" data-act="addCheck">Add</button></div>
    ${isNew ? '<p class="tiny muted">Save the task first, then you can attach files and photos.</p>' : `<div class="sect">Attachments</div>
    <div class="list">${(t.files || []).map((f, i) => `<div class="li"><div class="grow"><button class="btn ghost sm" style="padding:0;min-height:0;color:var(--accent)" data-act="openFile" data-i="${i}">${esc(f.name)}</button><div class="m">${Math.max(1, Math.round((f.size || 0) / 1024))} KB</div></div><button class="more" data-act="rmFile" data-i="${i}" aria-label="Remove ${esc(f.name)}">×</button></div>`).join('') || '<p class="small muted" style="margin:0">None yet.</p>'}</div>
    <label class="btn sm" style="margin-top:6px">Attach a file or photo<input type="file" id="t-file" hidden></label>`}
    <div class="row wrap between" style="margin-top:18px">
      <div class="row wrap">${isNew ? '' : `<button class="btn ghost danger" data-act="delTask">Delete</button>${t.repeat ? '<button class="btn ghost" data-act="stopRepeat">Stop repeating</button>' : ''}`}</div>
      <button class="btn primary" data-act="saveTask">Save</button></div>`);
  S.ui.edit = clone(t); S.ui.editNew = isNew;
}
function readTaskForm() {
  const e = S.ui.edit, title = $('#t-title').value.trim(); if (!title) { toast('Give the task a title.'); return null; }
  const rep = $('#t-rep').value;
  Object.assign(e, { title, area: $('#t-area').value, goal: $('#t-goal').value || undefined, on: $('#t-on').value || undefined, time: ($('#t-on').value && $('#t-time').value) || undefined, due: $('#t-due').value || undefined,
    part: $('#t-part').value || undefined, est: Math.round(+$('#t-est').value || 0) || undefined, notes: $('#t-notes').value.trim() || undefined, star: $('#t-star').checked || undefined });
  e.checklist = (e.checklist || []).map((c, i) => ({ ...c, done: !!($(`.t-chk[data-i="${i}"]`) || {}).checked }));
  if (!e.checklist.length) delete e.checklist;
  e.repeat = rep ? (rep === 'weekdays' ? { unit: 'weekdays' } : { every: +rep.slice(0, -1), unit: rep.endsWith('w') ? 'week' : 'day' }) : undefined;
  if (e.repeat && !e.start) e.start = e.on || today();
  for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
  return e;
}
function itemMenu(t, d) {
  const isToday = (t.on && t.on <= today()) || (t.repeat && occursOn(t, today())), rem = remaining(t);
  openSheet(`<div class="eyebrow">${esc(areaOf(t.area).name)}</div><h2 style="margin:4px 0 14px">${esc(t.title)}</h2>
    <div class="stack" style="gap:8px">
      <button class="btn primary" data-act="menuDone" data-id="${esc(t.id)}" data-d="${esc(d)}">Done</button>
      ${t.repeat ? '' : `<button class="btn" data-act="didSome" data-id="${esc(t.id)}">Did some of it${rem != null ? ` (${fmtMin(rem)} left)` : ''}</button>`}
      ${t.repeat ? '' : `<div class="sect">Move to</div>
      <div class="row wrap">${t.on !== today() ? `<button class="btn sm" data-act="moveTo" data-id="${esc(t.id)}" data-v="${today()}">Today</button>` : ''}<button class="btn sm" data-act="moveTo" data-id="${esc(t.id)}" data-v="${addDays(today(), 1)}">Tomorrow</button>
        <button class="btn sm" data-act="moveTo" data-id="${esc(t.id)}" data-v="${addDays(weekStart(today()), 7)}">Next Monday</button></div>
      <div class="row"><input type="date" id="mv-date" min="${today()}" aria-label="Pick a day"><button class="btn sm" data-act="moveDate" data-id="${esc(t.id)}">Move</button></div>`}
      <div class="sect">Or</div>
      ${t.repeat ? `<button class="btn" data-act="skipOcc" data-id="${esc(t.id)}" data-d="${esc(d)}">Skip ${d === today() ? 'today' : esc(fmtDay(d))}</button><button class="btn" data-act="stopRepeatId" data-id="${esc(t.id)}">Stop repeating</button>`
        : isToday ? `<button class="btn" data-act="unplan" data-id="${esc(t.id)}">Remove from today (keep the task)</button>` : t.on ? `<button class="btn" data-act="unplan" data-id="${esc(t.id)}">Take it off ${esc(fmtDay(t.on))}</button>` : ''}
      ${t.time && !t.repeat ? `<button class="btn" data-act="clearTime" data-id="${esc(t.id)}">Remove the time (keep it on ${esc(relDay(t.on))})</button>` : ''}
      <button class="btn ghost" data-act="openTask" data-id="${esc(t.id)}">Open details, notes and attachments</button>
    </div>`);
}
function goalSheet(g) {
  const isNew = !g; g = g || { id: '', title: '', area: S.ui.newArea || 'uni', kind: 'goal', status: 'open' };
  const p = isNew ? null : goalProgress(g), steps = isNew ? [] : goalSteps(g);
  openSheet(`<div class="eyebrow">${isNew ? 'New goal' : g.kind === 'exam' ? 'Exam' : 'Goal'}</div>
    <input type="text" id="g-title" value="${esc(g.title)}" placeholder="e.g. Catch up on Financial Economics" style="font-size:20px;font-weight:600;margin:8px 0 12px;font-family:var(--serif)" aria-label="Goal">
    <div class="fgrid"><label class="f">Area<select id="g-area">${areaOpts(g.area)}</select></label><label class="f">Target date<input type="date" id="g-date" value="${esc(g.date || '')}"></label>
      <label class="f full">Why it matters / notes<textarea id="g-notes" style="min-height:70px">${esc(g.notes || '')}</textarea></label></div>
    ${isNew ? '' : `<div class="card" style="margin-top:12px"><div class="row between"><b>${p.pct}% done</b><span class="small muted">${p.done}/${p.steps} steps${p.mins ? ` · ${fmtMin(p.mins)} logged` : ''}${p.days != null && p.days >= 0 ? ` · ${p.days} days left` : ''}</span></div><div class="bar" style="margin-top:8px"><i style="width:${p.pct}%"></i></div></div>
    <div class="sect">Steps</div>
    <div class="list">${steps.sort((a, b) => (a.status === 'done') - (b.status === 'done')).map(t => itemRow({ t, d: t.on || today(), done: t.status === 'done' }, { showDay: true })).join('') || '<p class="small muted">Break it into small steps. Each step is a task you can put on a day.</p>'}</div>
    <div class="addbar" style="margin-top:8px"><input type="text" id="g-step" placeholder="Add a step: Debt market notes 1h tomorrow" aria-label="Add a step"><button class="btn sm primary" data-act="addStep">Add</button></div>
    <button class="btn" style="margin-top:10px" data-act="bitToday">Do a bit today</button>`}
    <div class="row wrap between" style="margin-top:18px"><div>${isNew ? '' : `<button class="btn ghost danger" data-act="delGoal">Delete</button><button class="btn ghost" data-act="finishGoal">${g.status === 'done' ? 'Reopen' : 'Mark achieved'}</button>`}</div>
      <button class="btn primary" data-act="saveGoal">Save</button></div>`);
  S.ui.goal = clone(g); S.ui.goalNew = isNew;
}
function habitSheet(h) {
  const isNew = !h; h = h || { id: '', title: '', area: S.ui.newArea || 'fitness', type: 'build', perWeek: 7 };
  const s = isNew ? null : habitStats(h);
  openSheet(`<div class="eyebrow">${isNew ? 'New habit' : 'Habit'}</div>
    <input type="text" id="h-title" value="${esc(h.title)}" placeholder="e.g. Read 10 pages, No nail picking" style="font-size:20px;font-weight:600;margin:8px 0 12px;font-family:var(--serif)" aria-label="Habit">
    <div class="fgrid"><label class="f">Area<select id="h-area">${areaOpts(h.area)}</select></label>
      <label class="f">Type<select id="h-type"><option value="build" ${h.type !== 'break' ? 'selected' : ''}>Build it (tick when done)</option><option value="break" ${h.type === 'break' ? 'selected' : ''}>Break it (count clean days)</option></select></label>
      <label class="f">Times a week (build)<input type="number" id="h-per" min="1" max="7" value="${esc(h.perWeek || 7)}"></label></div>
    ${s ? (h.type === 'break' ? `<div class="card" style="margin-top:12px"><b style="font-size:28px">${s.clean}</b> clean day${s.clean === 1 ? '' : 's'}<div class="row wrap" style="margin-top:10px"><button class="btn" data-act="slip">${s.slippedToday ? 'Undo slip today' : 'I slipped today'}</button></div><p class="tiny muted" style="margin:8px 0 0">No need to tick anything: every day without a slip counts.</p></div>`
      : `<div class="card" style="margin-top:12px"><b>${s.week}/${s.target}</b> this week · ${s.streak ? `${s.streak} ${s.unit}${s.streak > 1 ? 's' : ''} running` : 'no streak yet'}<div class="row" style="gap:6px;margin-top:10px">${s.last7.map((on, i) => `<span title="${esc(fmtDay(addDays(today(), i - 6)))}" style="width:26px;height:26px;border-radius:8px;background:${on ? 'var(--accent)' : 'var(--line)'}"></span>`).join('')}</div>
        <button class="btn" style="margin-top:10px" data-act="habit" data-id="${esc(h.id)}">${s.today ? 'Untick today' : 'Done today'}</button></div>`) : ''}
    <div class="row wrap between" style="margin-top:18px"><div>${isNew ? '' : '<button class="btn ghost danger" data-act="archiveHabit">Remove habit</button>'}</div><button class="btn primary" data-act="saveHabit">Save</button></div>`);
  S.ui.habit = clone(h); S.ui.habitNew = isNew;
}
function areasSheet() {
  openSheet(`<div class="eyebrow">Areas</div><h2 style="margin:4px 0 6px">Edit your areas</h2><p class="small muted">Untick to hide an area. Use the arrows to change the order (top = most important right now).</p>
    <div class="list">${areas().map((a, i) => `<div class="li" style="align-items:center"><input type="checkbox" class="ar-show" data-i="${i}" ${a.show !== false ? 'checked' : ''} aria-label="Show ${esc(a.name)}" style="width:20px;height:20px;accent-color:var(--accent)">
      <input type="text" class="ar-name" data-i="${i}" value="${esc(a.name)}" aria-label="Name"><button class="btn sm icon" data-act="arUp" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button></div>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input type="text" id="ar-new" placeholder="New area, e.g. Sleep, Reading, Money"><button class="btn" data-act="arAdd">Add</button></div>
    <button class="btn primary" style="margin-top:16px;width:100%" data-act="arSave">Save areas</button>`);
}
function planWeekSheet() {
  const list = items('tasks').filter(x => x.status !== 'done' && !x.on && !x.repeat).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (b.star ? 1 : 0) - (a.star ? 1 : 0));
  const ws = weekday(today()) === 7 ? addDays(today(), 1) : today(), days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  openSheet(`<div class="eyebrow">Plan your week</div><h2 style="margin:4px 0 6px">${list.length} task${list.length === 1 ? '' : 's'} without a day</h2><p class="small muted">Tap a day for each one. Leave the rest for later.</p>
    <div class="list">${list.map(t => `<div class="li" style="display:block"><div class="t">${esc(t.title)}</div><div class="m">${esc(areaOf(t.area).name)}${t.est ? ' · ' + fmtMin(t.est) : ''}${t.due ? ' · due ' + esc(relDay(t.due)) : ''}</div>
      <div class="row wrap" style="gap:6px;margin-top:8px">${days.map(d => `<button class="pill" data-act="assign" data-id="${esc(t.id)}" data-v="${d}">${d === today() ? 'Today' : esc(DOW[weekday(d) - 1])}</button>`).join('')}</div></div>`).join('') || '<p class="muted">Everything has a day. Nice.</p>'}</div>`);
}

/* ================= render ================= */
const curTheme = () => [cfg.theme, settings().theme, 'warm'].find(t => THEMES.some(x => x[0] === t));
function applyTheme() { document.documentElement.dataset.theme = curTheme(); const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); $$('meta[name="theme-color"]').forEach(m => m.content = bg || '#F6F1E9'); }
function render() {
  applyTheme(); nav();
  const v = $('#view'), r = route(), ae = document.activeElement, keep = {};
  $$('[data-keep]', v).forEach(el => keep[el.id] = el.value);
  const focusId = ae && v.contains(ae) && ae.id, sel = focusId && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
  let html;
  try {
  if (!cfg.token && !LOCAL) html = viewSetup();
  else if (!S.loaded) html = S.err ? `<div class="stack">${banner()}<button class="btn" data-act="replaceToken">Check my key</button></div>` : '<div class="empty">Loading your planner…</div>';
  else if (r === 'home') html = viewHome();
  else if (r === 'plan' || r.startsWith('plan/')) { if (r.startsWith('plan/')) S.ui.planTab = r.slice(5); html = viewPlan(); }
  else if (r === 'goals') html = viewGoals();
  else if (r === 'areas') html = viewAreas();
  else if (r.startsWith('area/')) html = viewArea(decodeURIComponent(r.slice(5)));
  else if (r.startsWith('uni/')) html = viewModule(decodeURIComponent(r.slice(4)));
  else if (r === 'settings') html = viewSettings();
  else html = viewHome();
  } catch (e) {
    html = `<div class="stack"><div class="card bad"><b>This page hit a problem.</b><p class="small" style="margin:6px 0 0">Tell Claude this: <code>${esc(APP_VERSION)} · ${esc(r)} · ${esc((e && e.message) || String(e))}</code></p></div>
      <div class="row wrap"><button class="btn" data-act="hardReload">Reload the app</button><button class="btn ghost" data-act="replaceToken">Enter my key again</button></div></div>`;
  }
  v.innerHTML = html;
  for (const [id, val] of Object.entries(keep)) { const el = document.getElementById(id); if (el) el.value = val; }
  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  syncDot();
}

/* ================= actions ================= */
const task = el => get('tasks', el.dataset.id);
function readTaskFormSoft() { const e = S.ui.edit; if (!$('#t-title')) return e; const title = $('#t-title').value; const r = $('#t-title').value.trim() ? readTaskForm() : null; if (!r) { e.title = title; return e; } return r; }
const ACT = {
  undo() { const f = toast.undo; $('#toast').classList.remove('show'); toast.undo = null; if (f) f(); },
  close: closeSheet,
  async saveToken() {
    const t = ($('#tok').value || '').trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) { toast('That doesn\'t look like a GitHub key. It starts with github_pat_'); return; }
    cfg.token = t; saveCfg(); S.err = null; await refresh();
    if (S.err) { cfg.token = ''; saveCfg(); render(); } else toast('Connected.');
  },
  async hardReload() { try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {} location.reload(); },
  replaceToken() { cfg.token = ''; saveCfg(); S.err = null; location.hash = '#home'; render(); },
  forget() { cfg.token = ''; saveCfg(); try { localStorage.removeItem(CACHE_KEY); } catch (e) {} location.reload(); },
  refresh() { refresh(); loadWeather(); loadEvents(weekStart(today()), true); },
  theme(el) { cfg.theme = el.dataset.v; saveCfg(); render(); },
  planTab(el) { S.ui.planTab = el.dataset.v; if (location.hash !== '#plan') history.replaceState(null, '', '#plan'); render(); },
  weekOff(el) { S.ui.weekOff = +el.dataset.v; render(); },
  allArea(el) { S.ui.allArea = el.dataset.v; render(); },
  allDone() { S.ui.allDone = !S.ui.allDone; render(); },
  quickAdd(el) {
    const inp = $('#' + el.dataset.src), raw = (inp.value || '').trim(); if (!raw) { inp.focus(); return; }
    const p = parseQuick(raw); if (!p.title) { toast('Add a few words about the task.'); return; }
    const toToday = el.dataset.def === 'today' || el.dataset.src === 'qa-home';
    const fields = { title: p.title, area: el.dataset.area || p.area || 'life', est: p.est, due: p.due, part: p.part, repeat: p.repeat, on: p.on || el.dataset.on || (toToday || p.repeat ? today() : undefined) };
    for (const k of Object.keys(fields)) if (fields[k] === undefined) delete fields[k];
    const t = newTask(fields); inp.value = '';
    const desc = describeParse(p);
    toast(`Added "${t.title}"${desc ? ' · ' + desc : ''}`, () => { remove('tasks', t.id); render(); });
    render(); setTimeout(() => { const i = $('#' + el.dataset.src); if (i) i.focus(); }, 30);
  },
  addOn(el) {
    const d = el.dataset.d, title = prompt(`Add a task for ${fmtDay(d)}`); if (!title || !title.trim()) return;
    const p = parseQuick(title.trim()); newTask({ title: p.title || title.trim(), area: p.area || 'life', on: d, ...(p.est ? { est: p.est } : {}), ...(p.part ? { part: p.part } : {}), ...(p.repeat ? { repeat: p.repeat, start: d } : {}) }); render();
  },
  tick(el) { const t = task(el), d = el.dataset.d || today(); if (!t) return; const done = t.repeat ? occDone(t, d) : t.status === 'done'; if (done) uncompleteTask(t, d); else completeTask(t, d); render(); if (!$('#scrim').hidden && S.ui.goal && get('goals', S.ui.goal.id)) goalSheet(get('goals', S.ui.goal.id)); },
  tickAll() {
    const open = dayItems(today()).filter(x => !x.done); if (!open.length) return;
    if (!confirm(`Mark all ${open.length} of today's tasks as done?`)) return;
    open.forEach(x => completeTask(x.t, x.d, true));
    toast(`All ${open.length} done · +${open.reduce((a, x) => a + chipsFor(x.t), 0)} chips`, () => { open.forEach(x => uncompleteTask(get('tasks', x.t.id) || x.t, x.d)); });
    render();
  },
  itemMenu(el) { const t = task(el); if (t) itemMenu(t, el.dataset.d || today()); },
  menuDone(el) { const t = task(el); closeSheet(); completeTask(t, el.dataset.d || today()); render(); },
  didSome(el) {
    const t = task(el), rem = remaining(t);
    openSheet(`<div class="eyebrow">Did some of it</div><h2 style="margin:4px 0 12px">${esc(t.title)}</h2><p class="small muted">How long did you spend? The rest stays on the task${rem != null ? ` (${fmtMin(rem)} left now)` : ''}.</p>
      <div class="sect">Do the rest on</div><select id="ds-when" style="width:auto"><option value="${addDays(today(), 1)}">Tomorrow</option><option value="${today()}">Later today</option><option value="${addDays(weekStart(today()), 7)}">Next Monday</option><option value="">No day yet</option></select>
      <div class="sect">Time spent</div><div class="row wrap">${[15, 30, 45, 60, 90, 120].map(m => `<button class="btn sm" data-act="logMin" data-id="${esc(t.id)}" data-v="${m}">${fmtMin(m)}</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><input type="number" id="ds-min" min="5" step="5" placeholder="Other (minutes)"><button class="btn" data-act="logMin" data-id="${esc(t.id)}">Log</button></div>`);
  },
  logMin(el) {
    const t = task(el), m = +(el.dataset.v || $('#ds-min').value || 0); if (m < 5) { toast('Enter at least 5 minutes.'); return; }
    const when = $('#ds-when') ? $('#ds-when').value : addDays(today(), 1);
    logSet(`time:${t.id}:${Date.now()}`, { kind: 'time', ref: t.id, d: today(), min: m, chips: Math.round(m / 6) });
    const n = clone(t); if (n.est && spent(t.id) >= n.est) { closeSheet(); completeTask(n); render(); return; }
    if (!n.est) n.est = undefined;
    if (when) n.on = when; else delete n.on; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; upsert('tasks', n);
    closeSheet(); toast(`Logged ${fmtMin(m)}${remaining(n) != null ? ` · ${fmtMin(remaining(n))} left` : ''}${when ? ' · rest ' + relDay(when) : ''}`); render();
  },
  moveTo(el) { const t = clone(task(el)), before = t.on; t.on = el.dataset.v; upsert('tasks', t); closeSheet(); toast(`Moved to ${relDay(t.on)}`, () => { const x = clone(get('tasks', t.id)); if (before) x.on = before; else delete x.on; upsert('tasks', x); render(); }); render(); },
  moveDate(el) { const v = $('#mv-date').value; if (!v) { toast('Pick a date first.'); return; } el.dataset.v = v; ACT.moveTo(el); },
  assign(el) { const t = clone(task(el)); t.on = el.dataset.v; upsert('tasks', t); toast(`${t.title}: ${relDay(t.on)}`); if (!$('#scrim').hidden) planWeekSheet(); render(); },
  unplan(el) { const t = clone(task(el)), before = t.on; delete t.on; upsert('tasks', t); closeSheet(); toast('Removed from the day. It\'s still in All tasks.', () => { const x = clone(get('tasks', t.id)); x.on = before; upsert('tasks', x); render(); }); render(); },
  skipOcc(el) { const t = task(el), d = el.dataset.d || today(); logSet(`skip:${t.id}:${d}`, { kind: 'skip', ref: t.id, d }); closeSheet(); toast(`Skipped ${relDay(d)}`, () => { logSet(`skip:${t.id}:${d}`, null); render(); }); render(); },
  stopRepeatId(el) { const t = clone(task(el)); t.until = addDays(today(), -1); if (t.until < (t.start || today())) t.status = 'done'; upsert('tasks', t); closeSheet(); toast('It won\'t repeat any more. Past ticks are kept.'); render(); },
  stopRepeat() { const e = S.ui.edit; if (!e.id) return; const t = clone(get('tasks', e.id)); t.until = addDays(today(), -1); if (t.until < (t.start || today())) t.status = 'done'; upsert('tasks', t); closeSheet(); toast('It won\'t repeat any more.'); render(); },
  openTask(el) { const t = task(el); if (t) taskSheet(t); },
  addCheck() { const v = $('#t-newchk').value.trim(); if (!v) return; const isNew = S.ui.editNew, e = readTaskFormSoft(); (e.checklist = e.checklist || []).push({ text: v, done: false }); taskSheet(e.id ? e : Object.assign({}, e)); S.ui.editNew = isNew; },
  saveTask() {
    const e = readTaskForm(); if (!e) return;
    if (S.ui.editNew || !e.id) { delete e.id; newTask(e); } else upsert('tasks', e);
    closeSheet(); toast('Saved.'); render();
  },
  delTask(el) { if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Tap again to delete'; return; } const id = S.ui.edit.id, old = clone(get('tasks', id)); remove('tasks', id); closeSheet(); toast('Deleted.', () => { upsert('tasks', old); render(); }); render(); },
  async attach(file) {
    const e = S.ui.edit; if (!e || !e.id) return; if (file.size > 20 * 1024 * 1024) { toast('That file is over 20 MB.'); return; }
    toast('Uploading…', null, 20000);
    try {
      const path = `attachments/${e.id}/${Date.now()}-${file.name.replace(/[^\w.\- ]+/g, '_')}`;
      if (!LOCAL) { const r = await putFile(path, b64(new Uint8Array(await file.arrayBuffer())), 'Add attachment', undefined); if (!r.ok) throw new Error(`Upload failed (GitHub said ${r.status}).`); }
      const t = clone(get('tasks', e.id)); (t.files = t.files || []).push({ name: file.name, path, size: file.size, type: file.type }); upsert('tasks', t);
      toast('Attached.'); taskSheet(t);
    } catch (x) { toast(x.message || 'Upload failed.'); }
  },
  async openFile(el) {
    const f = (S.ui.edit.files || [])[+el.dataset.i]; if (!f) return;
    if (LOCAL) { toast('Local test mode: files are not uploaded.'); return; }
    const w = window.open('', '_blank');
    try {
      const r = await gh(contentPath(f.path) + '?ref=' + encodeURIComponent(cfg.branch), { headers: { Accept: 'application/vnd.github.raw+json' } });
      if (!r.ok) throw new Error(`GitHub said ${r.status}`);
      const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: f.type || 'application/octet-stream' }));
      if (w) w.location = url; else location.href = url;
    } catch (x) { if (w) w.close(); toast('Could not open it. ' + (x.message || '')); }
  },
  rmFile(el) { const t = clone(get('tasks', S.ui.edit.id)); t.files.splice(+el.dataset.i, 1); upsert('tasks', t); taskSheet(t); toast('Removed from the task.'); },
  openGoal(el) { const g = get('goals', el.dataset.id); if (g) goalSheet(g); },
  newGoal(el) { S.ui.newArea = el.dataset.area; goalSheet(null); },
  saveGoal() {
    const g = S.ui.goal, title = $('#g-title').value.trim(); if (!title) { toast('Name the goal.'); return; }
    Object.assign(g, { title, area: $('#g-area').value, date: $('#g-date').value || undefined, notes: $('#g-notes').value.trim() || undefined });
    if (S.ui.goalNew) { g.id = uid(); g.created = Date.now(); }
    for (const k of Object.keys(g)) if (g[k] === undefined) delete g[k];
    upsert('goals', g); closeSheet(); toast('Goal saved.'); render();
  },
  addStep() {
    const g = S.ui.goal, raw = $('#g-step').value.trim(); if (!raw) return;
    const p = parseQuick(raw); newTask({ title: p.title || raw, area: g.area, goal: g.id, ...(p.est ? { est: p.est } : {}), ...(p.on ? { on: p.on } : {}), ...(p.due ? { due: p.due } : {}) });
    goalSheet(get('goals', g.id)); render();
  },
  bitToday() {
    const g = S.ui.goal, m = +prompt('How long can you give it today? (minutes)', '45'); if (!m) return;
    newTask({ title: `${g.title.replace(/ exam$/, '')}: work on it`, area: g.area, goal: g.id, on: today(), est: Math.round(m) });
    closeSheet(); toast(`Added ${fmtMin(m)} for today.`); render();
  },
  finishGoal() { const g = clone(get('goals', S.ui.goal.id)); g.status = g.status === 'done' ? 'open' : 'done'; upsert('goals', g); closeSheet(); toast(g.status === 'done' ? 'Goal achieved. Brilliant.' : 'Goal reopened.'); render(); },
  delGoal(el) { if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Tap again to delete'; return; } remove('goals', S.ui.goal.id); closeSheet(); toast('Goal deleted. Its steps are kept as tasks.'); render(); },
  habit(el) { const h = get('habits', el.dataset.id); if (!h) return; toggleHabit(h); if (!$('#scrim').hidden) habitSheet(get('habits', h.id)); },
  habitInfo(el) { const h = get('habits', el.dataset.id); if (h) habitSheet(h); },
  newHabit(el) { S.ui.newArea = el.dataset.area; habitSheet(null); },
  saveHabit() {
    const h = S.ui.habit, title = $('#h-title').value.trim(); if (!title) { toast('Name the habit.'); return; }
    Object.assign(h, { title, area: $('#h-area').value, type: $('#h-type').value, perWeek: Math.max(1, Math.min(7, Math.round(+$('#h-per').value || 7))) });
    if (S.ui.habitNew) h.id = uid();
    if (h.type === 'break' && !h.since) h.since = today();
    upsert('habits', h); closeSheet(); toast('Habit saved.'); render();
  },
  slip() { const h = S.ui.habit, id = `slip:${h.id}:${today()}`; if (get('log', id)) logSet(id, null); else logSet(id, { kind: 'slip', ref: h.id, d: today() }); habitSheet(get('habits', h.id)); render(); },
  archiveHabit(el) { if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Tap again to remove'; return; } const h = clone(get('habits', S.ui.habit.id)); h.archived = true; upsert('habits', h); closeSheet(); toast('Habit removed. Its history is kept.'); render(); },
  manageAreas: () => areasSheet(),
  arUp(el) { const i = +el.dataset.i; setSettings(s => { const a = s.areas; [a[i - 1], a[i]] = [a[i], a[i - 1]]; }); areasSheet(); render(); },
  arAdd() { const n = $('#ar-new').value.trim(); if (!n) return; const id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid(); if (areas().some(a => a.id === id)) { toast('You already have that area.'); return; }
    const ic = /sleep/i.test(n) ? 'moon' : /read|book/i.test(n) ? 'book' : /money|financ|budget/i.test(n) ? 'money' : /health|fit|gym/i.test(n) ? 'barbell' : /love|friend|family|relation/i.test(n) ? 'heart' : 'star';
    setSettings(s => s.areas.push({ id, name: n, icon: ic, show: true })); areasSheet(); render(); },
  arSave() { setSettings(s => s.areas.forEach((a, i) => { const nm = $(`.ar-name[data-i="${i}"]`), sh = $(`.ar-show[data-i="${i}"]`); if (nm && nm.value.trim()) a.name = nm.value.trim(); if (sh) a.show = sh.checked; })); closeSheet(); toast('Areas saved.'); render(); },
  planWeek: () => planWeekSheet(),
  async saveMe() {
    const place = $('#st-place').value.trim();
    setSettings(s => { s.name = $('#st-name').value.trim(); s.motto = $('#st-motto').value.trim(); s.chipsCarried = Math.max(0, Math.round(+$('#st-chips').value || 0)); });
    if (place && place !== (settings().weather || {}).place) {
      try { const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(place))).json(); const g = j.results && j.results[0];
        if (g) { setSettings(s => s.weather = { place: g.name, lat: g.latitude, lon: g.longitude }); WEATHER = null; loadWeather(); } else toast('Couldn\'t find that place.'); } catch (e) {}
    }
    toast('Saved.'); render();
  },
  tickMoodle(el) { tickMoodle(el.dataset.cmid); },
  copySpeak() { navigator.clipboard.writeText(S.speakLink).then(() => toast('Shortcut link copied. Paste it into the Shortcut.'), () => openSheet(`<h2>Shortcut link</h2><p class="small">Press and hold to copy:</p><textarea readonly style="width:100%;height:120px;font-size:14px">${esc(S.speakLink)}</textarea>`)); },
  async hearBriefing() {
    SPEECH_LAST = ''; await pushSpeech();
    try { const r = await fetch(`${BRIDGE}/say-preview`, { headers: { Authorization: 'Bearer ' + cfg.token } }), j = await r.json(); if (!r.ok) throw new Error(j.error);
      S.briefText = j.text; openSheet(`<div class="eyebrow">What Siri will say</div><p style="font-size:17px;line-height:1.5">${esc(j.text)}</p><button class="btn primary" data-act="speakIt">Read it aloud</button>`);
    } catch (e) { toast('Could not get the briefing: ' + (e.message || 'no connection')); }
  },
  speakIt() { const u = new SpeechSynthesisUtterance(S.briefText || ''); u.lang = 'en-GB'; speechSynthesis.cancel(); speechSynthesis.speak(u); },
  weekView(el) { S.ui.weekView = el.dataset.v; render(); },
  calRefresh() { loadEvents(addDays(weekStart(today()), 7 * S.ui.weekOff), true); toast('Refreshing your calendar…'); },
  pickPlace(el) { S.ui.placing = S.ui.placing === el.dataset.id ? null : el.dataset.id; render(); },
  cancelPlace() { S.ui.placing = null; render(); },
  colClick(el, e) { if (!S.ui.placing) return; const y = e.clientY - el.getBoundingClientRect().top; placeTask(S.ui.placing, el.dataset.d, CAL_H0 * 60 + y / CAL_PX - 15); },
  clearTime(el) { const t = clone(task(el)); delete t.time; upsert('tasks', t); closeSheet(); toast('Time removed. It\'s still on ' + relDay(t.on) + '.'); render(); },
  evInfo(el) {
    const e = Object.values(CAL.weeks).flatMap(w => w.events).find(x => x.id === el.dataset.id); if (!e) return;
    openSheet(`<div class="eyebrow">${esc(e.cal)} · ${e.source === 'google' ? 'Google Calendar' : 'Apple Calendar'}</div><h2 style="margin:4px 0 8px">${esc(e.title)}</h2>
      <p class="small" style="margin:0">${e.allDay ? esc(fmtDay(e.start)) + ' · all day' : `${esc(fmtWhen(e.start))} – ${hm(londonMin(e.end))}`}</p>${e.location ? `<p class="small muted">${esc(e.location)}</p>` : ''}
      <p class="tiny muted">Edit this event in ${e.source === 'google' ? 'Google' : 'Apple'} Calendar. Painless never changes your own calendars.</p>`);
  },
  async checkNow() {
    if (LOCAL) { toast('Local test mode: not starting a real check.'); return; }
    S.checking = true; render();
    try {
      const r = await gh(`${repoPath()}/actions/workflows/moodle-sync.yml/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: cfg.branch }) });
      if (r.status === 403 || r.status === 404) throw new Error('Your key can\'t start checks. Give it "Actions: Read and write" in GitHub.');
      if (!r.ok) throw new Error(`GitHub said ${r.status}.`);
      toast('Checking Moodle. This usually takes about a minute.');
      const before = ((M.health || {}).moodle_sync || {}).last_run;
      for (let i = 0; i < 20; i++) {
        await new Promise(res => setTimeout(res, 15000));
        const h = await readJSON(MOODLE.health, null), now = h && h.moodle_sync && h.moodle_sync.last_run;
        if (now && now !== before) { await refresh(true); toast((h.moodle_sync.status === 'ok' ? 'Moodle checked: ' : 'Moodle check failed: ') + h.moodle_sync.message); break; }
      }
    } catch (e) { toast(e.message || 'Could not start the check.'); }
    S.checking = false; render();
  }
};

document.addEventListener('click', e => {
  if (e.target === $('#scrim')) { closeSheet(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
  e.stopPropagation();
  fn(el, e);
});
document.addEventListener('dragstart', e => { const el = e.target.closest && e.target.closest('[data-drag]'); if (el) { e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move'; S.ui.dragOff = el.classList.contains('cal-b') ? e.clientY - el.getBoundingClientRect().top : 0; } });
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('.cal-col')) e.preventDefault(); });
document.addEventListener('drop', e => { const c = e.target.closest && e.target.closest('.cal-col'); if (!c) return; e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (!id) return; placeTask(id, c.dataset.d, CAL_H0 * 60 + (e.clientY - c.getBoundingClientRect().top - (S.ui.dragOff || 0)) / CAL_PX); });
document.addEventListener('change', e => { if (e.target.id === 't-file' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; ACT.attach(f); } });
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.sec) S.ui.open[d.dataset.sec] = d.open; }, true);
document.addEventListener('input', e => {
  if (e.target.id === 'mod-q') { S.ui.q = e.target.value; render(); }
  if (e.target.id === 'all-q') { S.ui.allQ = e.target.value; render(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === 'Enter' && e.target.id === 'tok') ACT.saveToken();
  if (e.key === 'Enter' && /^qa-/.test(e.target.id)) { e.preventDefault(); const b = e.target.parentElement.querySelector('[data-act="quickAdd"]'); if (b) ACT.quickAdd(b); }
  if (e.key === 'Enter' && e.target.id === 'g-step') ACT.addStep();
  if (e.key === 'Enter' && e.target.id === 't-newchk') ACT.addCheck();
});
window.addEventListener('hashchange', () => { S.ui.q = ''; closeSheet(); render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Object.keys(ST).forEach(flush); else if (S.loaded && Date.now() - Date.parse(S.fetchedAt || 0) > 5 * 60000) refresh(true); });

if ('serviceWorker' in navigator && !LOCAL) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
refresh(S.loaded).then(() => { loadWeather(); loadEvents(weekStart(today())); queueSpeech(); });

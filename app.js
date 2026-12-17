/* Painless Planner - phase 2.
   Reads your PRIVATE data repo through the GitHub API with a key stored only on
   this device. This public code holds no personal data. */
'use strict';
const APP_VERSION = '2026.12.17-2'; // bump with CACHE in sw.js on every release
const CFG_KEY = 'pp-config', CACHE_KEY = 'pp-cache';
const TZ = 'Europe/London';
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).has('local');

/* ---------------- small helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? esc(x.href) : '#'; } catch (e) { return '#'; } };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms); }

const cfg = Object.assign({ owner: 'airyanjenson', repo: 'painless-data', branch: 'main', token: '', theme: 'auto' }, load(CFG_KEY, {}));
const saveCfg = () => save(CFG_KEY, cfg);

/* London-time dates, so "today" and "in 3 days" match your clock in the UK */
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const londonDay = d => dayFmt.format(d); // YYYY-MM-DD
const today = () => londonDay(new Date());
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const fmtWhen = iso => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const fmtDay = ymd => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(ymd + 'T12:00:00Z'));
function ago(iso) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 2) return 'just now'; if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 36) return h + ' hours ago';
  return Math.round(h / 24) + ' days ago';
}
const inDays = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`;
const weekdayShort = () => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short' }).format(new Date());

/* ---------------- GitHub data access ---------------- */
class AuthError extends Error {}
async function gh(path, opts = {}) {
  const r = await fetch('https://api.github.com' + path, Object.assign({}, opts, {
    headers: Object.assign({ Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json' }, opts.headers || {}),
    cache: 'no-store'
  }));
  if (r.status === 401) throw new AuthError('Your GitHub key was refused. It may have expired: make a new one in Settings.');
  return r;
}
const contentPath = p => `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${p.split('/').map(encodeURIComponent).join('/')}`;
async function readText(path) {
  if (LOCAL) { const r = await fetch('_local/' + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); return r.ok ? r.text() : null; }
  const r = await gh(contentPath(path) + '?ref=' + encodeURIComponent(cfg.branch), { headers: { Accept: 'application/vnd.github.raw+json' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub said ${r.status} for ${path}`);
  return r.text();
}
async function readJSON(path, fallback) {
  const t = await readText(path);
  if (t == null) return fallback;
  try { return JSON.parse(t); } catch (e) { return fallback; }
}
function b64(str) { const bytes = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
async function writeJSON(path, obj, message) {
  if (LOCAL) { await new Promise(r => setTimeout(r, 150)); return; }
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await gh(contentPath(path) + '?ref=' + encodeURIComponent(cfg.branch));
    const sha = head.ok ? (await head.json()).sha : undefined;
    const r = await gh(contentPath(path), { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, content: b64(JSON.stringify(obj, null, 1) + '\n'), branch: cfg.branch, ...(sha ? { sha } : {}) }) });
    if (r.ok) return;
    if (r.status === 409 && attempt === 0) continue; // someone saved at the same moment: try once more
    if (r.status === 403 || r.status === 404) throw new Error("Your key can't save to your data. Give it \"Contents: Read and write\" in GitHub.");
    throw new Error(`Saving failed (GitHub said ${r.status}).`);
  }
}
/* GitHub answers 404 (not 403) for a private repo the key can't see, so check first. */
async function checkAccess() {
  if (LOCAL) return { ok: true };
  const r = await gh(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`);
  if (r.status === 404) return { ok: false, msg: `This key can't see ${cfg.owner}/${cfg.repo}. When making the key, choose "Only select repositories" and pick ${cfg.repo}.` };
  if (!r.ok) return { ok: false, msg: `GitHub said ${r.status}. Try again in a minute.` };
  const j = await r.json();
  return { ok: true, branch: j.default_branch };
}

/* ---------------- state ---------------- */
const S = Object.assign({ data: null, loading: false, err: null, ui: { open: {}, q: '' } }, { data: load(CACHE_KEY, null) });
const FILES = { timetable: 'profile/timetable.json', modules: 'moodle/modules.json', deadlines: 'moodle/deadlines.json',
  announcements: 'moodle/announcements.json', changes: 'moodle/changes.json', health: 'state/health.json', done: 'state/done.json' };
async function refresh(quiet) {
  if (!cfg.token && !LOCAL) { render(); return; }
  S.loading = true; S.err = null; if (!quiet) render();
  try {
    const acc = await checkAccess();
    if (!acc.ok) throw new Error(acc.msg);
    if (acc.branch) cfg.branch = acc.branch;
    const keys = Object.keys(FILES);
    const vals = await Promise.all(keys.map(k => readJSON(FILES[k], null)));
    const d = {}; keys.forEach((k, i) => d[k] = vals[i]);
    d.done = d.done || { deadlines: {} }; d.done.deadlines = d.done.deadlines || {};
    d.fetchedAt = new Date().toISOString();
    S.data = d; save(CACHE_KEY, d);
  } catch (e) {
    S.err = e.message || 'Could not load your data.';
    if (e instanceof AuthError) S.authErr = true;
  }
  S.loading = false; render();
}

/* ---------------- derived data ---------------- */
const D = () => S.data || {};
const modules = () => (D().modules && D().modules.modules) || [];
const modName = code => { const m = modules().find(x => x.code === code); return m ? cleanName(m.name) : code; };
const cleanName = n => String(n || '').replace(/\s*\([^)]*\)/g, '').replace(/&amp;/g, '&').trim();
const isDone = cmid => !!(D().done && D().done.deadlines && D().done.deadlines[cmid]);
function exams() {
  const t = today();
  return (((D().timetable || {}).exams) || []).filter(e => e.date >= t).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
    .map(e => ({ ...e, days: daysBetween(t, e.date) }));
}
const norm = s => String(s || '').toLowerCase().replace(/&amp;|&/g, 'and').replace(/[^a-z]+/g, ' ').trim();
function examFor(mod) { const n = norm(cleanName(mod.name)); return exams().find(e => n.includes(norm(e.module)) || norm(e.module).includes(n)); }
function deadlines() { return ((D().deadlines && D().deadlines.deadlines) || []).map(d => ({ ...d, day: londonDay(new Date(d.due)), daysLeft: daysBetween(today(), londonDay(new Date(d.due))) })); }
function dueSoon() { return deadlines().filter(d => !isDone(d.cmid) && d.daysLeft <= 7 && (d.daysLeft >= 0 || d.on_todo_list)); }
function recentChanges() {
  const all = (D().changes && D().changes.changes) || [];
  const cutoff = Date.now() - 14 * 864e5;
  return all.filter(c => Date.parse(c.at) >= cutoff);
}
function todaysFixed() {
  const wd = weekdayShort(), t = today(), out = [];
  for (const r of ((D().timetable || {}).recurring) || []) if ((r.days || []).includes(wd)) out.push({ label: r.label, when: r.start ? `${r.start}–${r.end}` : (r.window || '') });
  for (const e of exams()) if (e.date === t) out.push({ label: e.module + ' exam', when: `${e.start}–${e.end}` });
  return out;
}

/* ---------------- views ---------------- */
const ICON = {
  today: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  uni: '<svg viewBox="0 0 24 24"><path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4M21.5 9.5v5"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>'
};
const route = () => { const h = location.hash.slice(1); return h || 'today'; };
function nav() {
  const r = route().split('/')[0], items = [['today', 'Today'], ['uni', 'Uni'], ['settings', 'Settings']];
  const links = items.map(([id, l]) => `<a href="#${id}" class="${r === id ? 'on' : ''}" ${r === id ? 'aria-current="page"' : ''}>${ICON[id]}<span>${l}</span></a>`).join('');
  $('#tabs').innerHTML = links;
  const h = (D().health || {}).moodle_sync;
  $('#rail').innerHTML = `<div class="brand">Painless Planner</div>${links}<div class="foot">${h ? 'Moodle checked ' + esc(ago(h.last_ok)) : ''}</div>`;
}
const realTag = '<span class="pill real" title="Comes from your own data, not an estimate">your data</span>';

function deadlineRow(d, showModule = true) {
  const done = isDone(d.cmid), late = d.daysLeft < 0;
  const urgency = done ? '' : late ? '<span class="pill red">overdue</span>' : d.daysLeft <= 1 ? '<span class="pill red">' + inDays(d.daysLeft) + '</span>' : d.daysLeft <= 3 ? '<span class="pill amber">' + inDays(d.daysLeft) + '</span>' : '';
  return `<div class="li ${done ? 'done' : ''}">
    <button class="tick ${done ? 'on' : ''}" data-act="tick" data-cmid="${esc(d.cmid)}" aria-label="${done ? 'Mark as not done' : 'Mark as done'}: ${esc(d.title)}">${done ? '✓' : ''}</button>
    <div class="grow"><div class="t"><a href="${safeUrl(d.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(d.title)}</a></div>
      <div class="m">${showModule ? esc(modName(d.module)) + ' · ' : ''}due ${esc(fmtWhen(d.due))}${d.on_todo_list === false && !done ? ' · not on your Moodle to-do list (probably already submitted)' : ''}</div></div>
    ${urgency}</div>`;
}
const CHANGE_LABEL = { deadline_new: 'New deadline', deadline_moved: 'Deadline moved', deadline_removed: 'Deadline removed', announcement_new: 'Announcement',
  announcement_updated: 'Announcement updated', file_new: 'New file', file_changed: 'Updated file', file_removed: 'File removed', module_new: 'New module' };

function viewSetup() {
  return `<div class="stack" style="max-width:560px">
  <div><div class="eyebrow">Welcome</div><h1>Connect your data</h1></div>
  <div class="card stack">
    <p style="margin:0">Painless Planner reads your private <b>${esc(cfg.repo)}</b> repo on GitHub. It needs a <b>key</b> that you make once on each device. The key stays on this device only.</p>
    <ol class="small" style="margin:0;padding-left:20px;line-height:1.7">
      <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub › New fine-grained key</a>.</li>
      <li>Name it after this device, e.g. <i>Painless – iPhone</i>. Expiration: <b>90 days</b>.</li>
      <li>Repository access: <b>Only select repositories</b> › pick <b>${esc(cfg.repo)}</b>.</li>
      <li>Permissions › Repository: <b>Contents: Read and write</b> and <b>Actions: Read and write</b>.</li>
      <li>Click <b>Generate token</b>, copy it, and paste it below.</li>
    </ol>
    <label class="small muted" for="tok">Your key</label>
    <input type="password" id="tok" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…">
    <button class="btn primary" data-act="saveToken">Connect</button>
    ${window.navigator.standalone === false && /iPhone|iPad/.test(navigator.userAgent) ? '<p class="tiny muted" style="margin:0">On iPhone: add this app to your Home Screen first (Share › Add to Home Screen) and set it up there. The Home Screen app keeps its own storage, separate from Safari.</p>' : ''}
    ${S.err ? `<p class="small" style="color:var(--red);margin:0">${esc(S.err)}</p>` : ''}
  </div></div>`;
}

function viewToday() {
  const d = D(), ex = exams(), soon = dueSoon().sort((a, b) => a.due.localeCompare(b.due)), ch = recentChanges(), fixed = todaysFixed();
  const later = deadlines().filter(x => !isDone(x.cmid) && x.daysLeft > 7).length;
  const h = (d.health || {}).moodle_sync;
  const first = ex[0];
  return `<div class="stack">
    <div><div class="eyebrow">${esc(fmtDay(today()))}</div><h1>${greeting()}</h1></div>
    ${staleBanner()}
    ${first ? `<div class="card hero"><div class="row between wrap" style="align-items:flex-start">
        <div><div class="eyebrow" style="color:inherit;opacity:.8">Next exam</div><h2 style="margin-top:4px">${esc(first.module)}</h2>
        <div class="small muted" style="margin-top:2px">${esc(fmtDay(first.date))}, ${esc(first.start)}–${esc(first.end)} · ${esc(first.weight || '')}</div></div>
        <div style="text-align:right"><div class="big">${first.days}</div><div class="small muted">${first.days === 1 ? 'day' : 'days'} to go</div></div></div>
        ${ex.length > 1 ? `<div class="small" style="margin-top:12px;opacity:.9">${ex.slice(1).map(e => `${esc(e.module)}: ${esc(fmtDay(e.date))} (${e.days} days)`).join(' · ')}</div>` : ''}
      </div>` : ''}
    ${fixed.length ? `<div class="card"><div class="head"><h3>On today</h3>${realTag}</div><div class="list">${fixed.map(f => `<div class="li"><span class="dot"></span><div class="grow"><div class="t">${esc(f.label)}</div><div class="m">${esc(f.when)}</div></div></div>`).join('')}</div></div>` : ''}
    <div class="card"><div class="head"><h3>Due this week</h3>${realTag}</div>
      ${soon.length ? `<div class="list">${soon.map(x => deadlineRow(x)).join('')}</div>` : '<p class="muted" style="margin:0">Nothing due in the next 7 days.</p>'}
      ${later ? `<p class="small muted" style="margin:10px 0 0">${later} more later on. <a href="#uni">See them in Uni</a>.</p>` : ''}</div>
    <div class="card"><div class="head"><h3>What changed on Moodle</h3><span class="small muted">last 14 days</span></div>
      ${ch.length ? `<div class="list">${ch.slice(0, 8).map(c => `<div class="li"><span class="dot"></span><div class="grow"><div class="t">${c.url ? `<a href="${safeUrl(c.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(c.title)}</a>` : esc(c.title)}</div><div class="m">${esc(CHANGE_LABEL[c.kind] || c.kind)} · ${esc(modName(c.module))}${c.detail && c.kind.startsWith('deadline') ? ' · ' + esc(niceDates(c.detail)) : ''} · ${esc(ago(c.at))}</div></div></div>`).join('')}</div>${ch.length > 8 ? `<p class="small muted" style="margin:10px 0 0">and ${ch.length - 8} more.</p>` : ''}`
        : `<p class="muted" style="margin:0">Nothing new since the last check${h ? ' (' + esc(ago(h.last_ok)) + ')' : ''}.</p>`}</div>
    <p class="tiny muted" style="text-align:center;margin:0">Updated from GitHub ${esc(ago(d.fetchedAt))} · <button class="linkbtn tiny muted" data-act="refresh">refresh</button></p>
  </div>`;
}
function viewUrl(u) { try { const x = new URL(u); x.searchParams.delete('forcedownload'); return x.protocol === 'https:' ? esc(x.href) : '#'; } catch (e) { return '#'; } }
const tidy = t => String(t || '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
const niceDates = s => String(s || '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z/g, m => fmtWhen(m));
function greeting() { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
function staleBanner() {
  const h = (D().health || {}).moodle_sync;
  if (S.err) return `<div class="card bad"><b>Couldn't update.</b> <span class="small">${esc(S.err)}</span>${S.data ? '<div class="tiny muted" style="margin-top:4px">Showing what was loaded before.</div>' : ''}</div>`;
  if (!h) return '';
  if (h.status === 'error') return `<div class="card bad"><b>Moodle check failed.</b> <span class="small">${esc(h.message)}</span></div>`;
  if (h.last_ok && Date.now() - Date.parse(h.last_ok) > 8 * 864e5) return `<div class="card warn"><b>Moodle hasn't been checked for ${esc(ago(h.last_ok).replace(' ago', ''))}.</b> <span class="small">Use Check Moodle now in Settings.</span></div>`;
  return '';
}

function viewUni() {
  const mods = modules(), dls = deadlines(), anns = ((D().announcements || {}).announcements) || [];
  const upcoming = dls.filter(d => !isDone(d.cmid) && d.daysLeft >= 0).sort((a, b) => a.due.localeCompare(b.due));
  return `<div class="stack">
    <div><div class="eyebrow">${esc((D().modules || {}).year ? '20' + D().modules.year.replace('-', '/') : '')}</div><h1>Uni</h1></div>
    <div class="card"><div class="head"><h3>Deadlines</h3>${realTag}</div>
      ${upcoming.length ? `<div class="list">${upcoming.map(x => deadlineRow(x)).join('')}</div>` : '<p class="muted" style="margin:0">No upcoming deadlines on Moodle.</p>'}</div>
    <div class="card"><div class="head"><h3>Modules</h3><span class="small muted">${mods.length}</span></div><div class="list">
      ${mods.map(m => { const e = examFor(m), n = dls.filter(d => d.module === m.code && !isDone(d.cmid) && d.daysLeft >= 0).length, a = anns.filter(x => x.module === m.code)[0];
        return `<a class="li" href="#uni/${encodeURIComponent(m.code)}" style="text-decoration:none;color:inherit"><span class="dot"></span><div class="grow"><div class="t">${esc(cleanName(m.name))}</div>
          <div class="m">${esc(m.code)}${e ? ` · exam ${esc(fmtDay(e.date))} (${e.days} days)` : ''}${n ? ` · ${n} deadline${n > 1 ? 's' : ''}` : ''}${a ? ` · last announcement ${esc(ago(a.posted))}` : ''}</div></div><span class="muted" aria-hidden="true">›</span></a>`; }).join('') || '<p class="muted">No modules yet. Run the Moodle check.</p>'}
    </div></div></div>`;
}

const MOD_CACHE = {};
function viewModule(code) {
  const m = modules().find(x => x.code === code);
  if (!m) return `<div class="empty">Module not found. <a href="#uni">Back to Uni</a></div>`;
  const dls = deadlines().filter(d => d.module === code).sort((a, b) => a.due.localeCompare(b.due));
  const anns = (((D().announcements || {}).announcements) || []).filter(a => a.module === code);
  const e = examFor(m), c = MOD_CACHE[code];
  if (!c) loadModule(code);
  const q = (S.ui.q || '').toLowerCase();
  let files = '<p class="muted">Loading files…</p>';
  if (c === 'error') files = '<p class="muted">Could not load this module\'s files.</p>';
  else if (c) {
    files = c.sections.map((s, si) => {
      const items = s.items.filter(i => !q || (i.name + ' ' + (i.files || []).map(f => f.name).join(' ')).toLowerCase().includes(q));
      if (!items.length) return '';
      const open = q || S.ui.open[code + si];
      return `<details class="sec" data-sec="${esc(code + si)}" ${open ? 'open' : ''}><summary><span>${esc(s.name)}</span><span class="tiny muted">${items.length}</span></summary>
        ${items.map(i => (i.files && i.files.length ? i.files : [null]).map(f => {
          const name = f ? f.name : i.name, ext = f ? (i.type === 'page' ? 'page' : (name.split('.').pop() || '').slice(0, 4)) : i.type;
          const href = viewUrl(i.type === 'page' ? i.url : (i.link || (f && f.url) || i.url));
          const read = `<a href="${href}" target="_blank" rel="noopener" style="color:inherit">${esc(i.type === 'page' ? i.name : name)}</a>`;
          return `<div class="file"><span class="kind">${esc(ext)}</span><div class="grow">${read}${f && f.note ? `<div class="tiny muted">${esc(f.note)}</div>` : ''}</div></div>`;
        }).join('')).join('')}</details>`;
    }).join('') || '<p class="muted">Nothing matches that search.</p>';
  }
  return `<div class="stack">
    <div><a href="#uni" class="small">‹ Uni</a><div class="eyebrow" style="margin-top:8px">${esc(m.code)}</div><h1>${esc(cleanName(m.name))}</h1>
      <div class="row wrap small muted" style="margin-top:6px">${e ? `<span class="pill amber">Exam ${esc(fmtDay(e.date))} · ${e.days} days</span>` : ''}<a href="${safeUrl(m.url)}" target="_blank" rel="noopener">Open on Moodle</a></div></div>
    <div class="card"><div class="head"><h3>Deadlines</h3></div>${dls.length ? `<div class="list">${dls.map(x => deadlineRow(x, false)).join('')}</div>` : '<p class="muted" style="margin:0">None on Moodle right now.</p>'}</div>
    <div class="card"><div class="head"><h3>Announcements</h3><span class="small muted">${anns.length}</span></div>
      ${anns.length ? `<div class="list">${anns.slice(0, 12).map(a => `<details class="li" style="display:block"><summary style="cursor:pointer;list-style:none"><div class="t">${esc(a.subject)}</div><div class="m">${esc(a.author)} · ${esc(fmtWhen(a.posted))}</div></summary><div class="ann-text">${esc(a.text)}</div><a class="small" href="${safeUrl(a.url)}" target="_blank" rel="noopener">Open on Moodle</a></details>`).join('')}</div>` : '<p class="muted" style="margin:0">No announcements.</p>'}</div>
    <div class="card"><div class="head"><h3>Files and pages</h3><span class="tiny muted">opens on Moodle</span></div>
      <input type="search" id="mod-q" placeholder="Search this module" value="${esc(S.ui.q || '')}" style="margin-bottom:6px" aria-label="Search this module">${files}</div>
  </div>`;
}
async function loadModule(code) {
  if (MOD_CACHE[code] !== undefined) return;
  MOD_CACHE[code] = null;
  try { const c = await readJSON(`moodle/${code}/contents.json`, null); MOD_CACHE[code] = c || 'error'; }
  catch (e) { MOD_CACHE[code] = 'error'; }
  if (route() === 'uni/' + code) render();
}

function viewSettings() {
  const h = D().health || {}, jobs = [['moodle_sync', 'Moodle check', 8]];
  return `<div class="stack">
    <div><div class="eyebrow">Settings</div><h1>Settings</h1></div>
    <div class="card"><div class="head"><h3>Health</h3><span class="small muted">is everything running?</span></div><div class="list">
      ${jobs.map(([k, label, maxDays]) => { const j = h[k];
        const state = !j ? ['', 'not run yet'] : j.status === 'error' ? ['red', 'failing'] : (Date.now() - Date.parse(j.last_ok) > maxDays * 864e5) ? ['amber', 'overdue'] : ['ok', 'working'];
        return `<div class="li"><div class="grow"><div class="t">${label}</div><div class="m">${j ? `Last worked ${esc(ago(j.last_ok))} · last ran ${esc(ago(j.last_run))}<br>${esc(j.message || '')}` : 'Waiting for its first run.'}</div></div><span class="pill ${state[0]}">${state[1]}</span></div>`; }).join('')}
    </div>
    <div class="row wrap" style="margin-top:12px"><button class="btn primary" data-act="checkNow" ${S.checking ? 'disabled' : ''}>${S.checking ? 'Checking Moodle…' : 'Check Moodle now'}</button><button class="btn" data-act="refresh">Reload my data</button></div>
    <p class="tiny muted" style="margin:8px 0 0">Moodle is checked automatically every Monday morning. A check with no new files takes about a minute.</p></div>
    <div class="card"><div class="head"><h3>Appearance</h3></div>
      <div class="seg" role="group" aria-label="Appearance">${['auto', 'light', 'dark'].map(t => `<button class="${cfg.theme === t ? 'on' : ''}" data-act="theme" data-v="${t}">${t === 'auto' ? 'Match phone' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
    <div class="card"><div class="head"><h3>GitHub key</h3>${cfg.token ? '<span class="pill ok">saved on this device</span>' : ''}</div>
      <p class="small" style="margin-top:0">Reads <b>${esc(cfg.owner)}/${esc(cfg.repo)}</b>. The key is stored only on this device and sent only to GitHub.</p>
      <div class="row wrap"><button class="btn" data-act="replaceToken">Replace key</button><button class="btn ghost" data-act="forget">Remove key from this device</button></div></div>
    <p class="tiny muted" style="text-align:center">Painless Planner ${APP_VERSION}</p>
  </div>`;
}

/* ---------------- render ---------------- */
function applyTheme() { if (cfg.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = cfg.theme; }
function render() {
  applyTheme(); nav();
  const v = $('#view'), r = route(), focus = document.activeElement && document.activeElement.id === 'mod-q';
  let html;
  if (!cfg.token && !LOCAL) html = viewSetup();
  else if (!S.data) html = S.err ? `<div class="stack">${staleBanner()}<button class="btn" data-act="replaceToken">Check my key</button></div>` : '<div class="empty">Loading your data…</div>';
  else if (r === 'today') html = viewToday();
  else if (r === 'uni') html = viewUni();
  else if (r.startsWith('uni/')) html = viewModule(decodeURIComponent(r.slice(4)));
  else if (r === 'settings') html = viewSettings();
  else html = viewToday();
  v.innerHTML = html;
  if (focus) { const q = $('#mod-q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
}

/* ---------------- actions ---------------- */
function openSheet(html) { $('#sheet').innerHTML = `<button class="btn sm close" data-act="close">Close</button>` + html; $('#scrim').hidden = false; $('#sheet').scrollTop = 0; }
function closeSheet() { $('#scrim').hidden = true; $('#sheet').innerHTML = ''; }
const ACT = {
  async saveToken() {
    const t = ($('#tok').value || '').trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) { toast('That doesn\'t look like a GitHub key. It starts with github_pat_'); return; }
    cfg.token = t; saveCfg(); S.err = null; await refresh();
    if (S.err) { cfg.token = ''; saveCfg(); render(); } else toast('Connected.');
  },
  replaceToken() { cfg.token = ''; saveCfg(); S.err = null; location.hash = '#today'; render(); },
  forget() { cfg.token = ''; saveCfg(); try { localStorage.removeItem(CACHE_KEY); } catch (e) {} S.data = null; toast('Key and data removed from this device.'); render(); },
  refresh() { refresh(); },
  theme(el) { cfg.theme = el.dataset.v; saveCfg(); render(); },
  close() { closeSheet(); },
  async tick(el) {
    const id = el.dataset.cmid, done = JSON.parse(JSON.stringify(D().done || { deadlines: {} }));
    done.deadlines = done.deadlines || {};
    const dl = deadlines().find(d => String(d.cmid) === id), was = !!done.deadlines[id];
    if (was) delete done.deadlines[id]; else done.deadlines[id] = { at: new Date().toISOString(), title: dl ? dl.title : '' };
    const before = S.data.done; S.data.done = done; render();
    try { await writeJSON(FILES.done, done, was ? 'Mark deadline not done' : 'Mark deadline done'); save(CACHE_KEY, S.data); toast(was ? 'Marked as not done.' : 'Done. Nice.'); }
    catch (e) { S.data.done = before; render(); toast(e.message || 'Could not save.', 4500); }
  },
  async read(el) {
    openSheet(`<div class="eyebrow">Reading</div><h2 style="margin:4px 0 6px">${esc(el.dataset.title)}</h2><p class="small"><a href="${safeUrl(el.dataset.url)}" target="_blank" rel="noopener">Open the original on Moodle</a></p><div class="reader muted">Loading…</div>`);
    try {
      const t = await readText(el.dataset.path);
      const body = (t || 'This file has no text.').split('\n---\n').slice(1).join('\n---\n') || t || '';
      $('#sheet .reader').classList.remove('muted');
      $('#sheet .reader').innerHTML = esc(tidy(body)).replace(/^## (.+)$/gm, '<h2>$1</h2>');
    } catch (e) { $('#sheet .reader').textContent = 'Could not load this file. ' + (e.message || ''); }
  },
  async checkNow() {
    if (LOCAL) { toast('Local test mode: not starting a real check.'); return; }
    S.checking = true; render();
    try {
      const r = await gh(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/actions/workflows/moodle-sync.yml/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: cfg.branch }) });
      if (r.status === 403 || r.status === 404) throw new Error('Your key can\'t start checks. Give it "Actions: Read and write" in GitHub.');
      if (!r.ok) throw new Error(`GitHub said ${r.status}.`);
      toast('Checking Moodle. This usually takes about a minute.', 4000);
      const before = ((D().health || {}).moodle_sync || {}).last_run;
      for (let i = 0; i < 20; i++) {
        await new Promise(res => setTimeout(res, 15000));
        const h = await readJSON(FILES.health, null);
        const now = h && h.moodle_sync && h.moodle_sync.last_run;
        if (now && now !== before) { await refresh(true); toast(h.moodle_sync.status === 'ok' ? 'Moodle checked: ' + h.moodle_sync.message : 'Moodle check failed: ' + h.moodle_sync.message, 5000); break; }
      }
    } catch (e) { toast(e.message || 'Could not start the check.', 4500); }
    S.checking = false; render();
  }
};
document.addEventListener('click', e => {
  if (e.target === $('#scrim')) { closeSheet(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el, e);
});
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.sec) S.ui.open[d.dataset.sec] = d.open; }, true);
document.addEventListener('input', e => { if (e.target.id === 'mod-q') { S.ui.q = e.target.value; render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'tok') ACT.saveToken(); });
window.addEventListener('hashchange', () => { S.ui.q = ''; closeSheet(); render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - Date.parse(S.data.fetchedAt || 0) > 10 * 60000) refresh(true); });

if ('serviceWorker' in navigator && !LOCAL) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
refresh(!!S.data);

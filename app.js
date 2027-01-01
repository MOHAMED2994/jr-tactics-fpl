'use strict';

/* JRTACTICS — static FPL dashboard.
   Reads JSON produced by scripts/fetch.mjs from the official FPL API. */

const API = 'https://fantasy.premierleague.com/api';
const BADGE = (code) => `https://resources.premierleague.com/premierleague/badges/70/t${code}.png`;
const PHOTO = (code) => `https://resources.premierleague.com/premierleague/photos/players/110x140/p${code}.png`;
const DEFAULT_ENTRY = 41311;

/* Storage can throw in hardened or in-app browsers; never let it break boot. */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

const S = {
  lang: store.get('jr_lang') || 'ar',
  tab: 'players',
  meta: null,
  teams: [],
  teamMap: {},
  players: [],
  byId: {},
  fixtures: [],
  byTeam: {},
  sort: { key: 'pts', dir: -1 },
  filters: { q: '', pos: 'all', team: 'all', band: 'all' },
  view: [],
  ready: false,
  entryLoaded: false,
  deadlineTimer: null,
};

/* ------------------------------------------------------------------ i18n */
const I18N = {
  ar: {
    tagline: 'إحصائيات فانتازي الدوري الإنجليزي',
    players: 'اللاعبين', clubs: 'الأندية', myteam: 'فريقي',
    search_ph: 'ابحث عن لاعب أو فريق',
    all: 'الكل', gk: 'حراسة', def: 'دفاع', mid: 'وسط', fwd: 'هجوم',
    player: 'اللاعب', price: 'السعر', pts: 'النقاط', form: 'الفورم',
    ppg: 'نقاط/مباراة', min: 'دقايق', goals: 'أهداف', assists: 'أسيست',
    xgi: 'xGI', own: 'الملكية', next5: 'الـ5 الجاية', gd: 'الفارق', avg_diff: 'صعوبة',
    clear: 'مسح الفلاتر', count: '{n} لاعب',
    loading: 'بنجيب البيانات…', no_results: 'مفيش لاعبين بالفلاتر دي.',
    error_title: 'مش قادرين نجيب البيانات دلوقتي.',
    retry: 'حاول تاني',
    updated: 'آخر تحديث: {t}', never: 'لسه مفيش تحديث',
    foot_note: 'البيانات من FPL API الرسمي، وبتتحدث كل 10 دقايق.',
    deadline: 'الموعد النهائي', gw: 'الجولة',
    stat_gw: 'الجولة الحالية', stat_players: 'لاعب متاح',
    stat_top: 'أعلى نقاط', stat_deadline: 'الموعد النهائي',
    stat_deadline_sub: 'باقي {t}',
    table_title: 'جدول الدوري', table_sub: 'الترتيب والنقاط والفورم',
    fixtures_title: 'مباريات الأندية القادمة', fixtures_sub: 'سهولة المباراة: 1 أسهل — 5 أصعب',
    played: 'لعب', won: 'ف', drawn: 'ت', lost: 'خ', points: 'نقاط',
    team_ph: 'رقم الفريق (FPL ID)', show: 'عرض',
    entry_hint: 'رقم فريقك موجود في رابط صفحتك على موقع فانتازي.',
    entry_loading: 'بنجيب بيانات الفريق…',
    entry_notfound: 'مش لاقيين الفريق ده. اتأكد من الرقم وحاول تاني.',
    entry_live: 'بحث مباشر', entry_cached: 'بيانات محدثة',
    gw_points: 'نقاط الجولة', total_points: 'إجمالي النقاط',
    overall_rank: 'الترتيب العام', gw_rank: 'ترتيب الجولة',
    squad: 'التشكيل', bench: 'البدلاء', chips: 'الشرائح المستخدمة',
    leagues: 'الدوريات', league: 'الدوري', rank: 'الترتيب', last_rank: 'قبله',
    captain: 'كابتن', vice: 'نائب', manager: 'المدير', value: 'قيمة الفريق',
    bank: 'المتبقي', transfers: 'التحويلات', no_leagues: 'مفيش دوريات خاصة.',
    close: 'إغلاق', fixtures: 'المباريات القادمة',
    details: 'التفاصيل', chance: 'فرصة المشاركة', news: 'أخبار',
    transfers_in: 'داخل', transfers_out: 'خارج', bonus: 'بونص', bps: 'BPS',
    saves: 'تصديات', cs: 'شباك نظيفة', gc: 'أهداف دخلت', cards: 'كروت',
    minutes: 'دقايق اللعب', selected_by: 'مختار من', price_now: 'السعر',
    form_label: 'الفورم', total_pts: 'إجمالي النقاط', per_game: 'لكل مباراة',
    no_data: 'البيانات لسه بتتحدث، جرب تاني بعد شوية.',
    load: 'تحميل', error_retry: 'حاول تاني',
  },
  en: {
    tagline: 'Fantasy Premier League statistics',
    players: 'Players', clubs: 'Clubs', myteam: 'My team',
    search_ph: 'Search a player or club',
    all: 'All', gk: 'GK', def: 'DEF', mid: 'MID', fwd: 'FWD',
    player: 'Player', price: 'Price', pts: 'Pts', form: 'Form',
    ppg: 'Pts/match', min: 'Min', goals: 'G', assists: 'A',
    xgi: 'xGI', own: 'Owned', next5: 'Next 5', gd: 'GD', avg_diff: 'FDR',
    clear: 'Clear filters', count: '{n} players',
    loading: 'Loading data…', no_results: 'No players match these filters.',
    error_title: 'We could not load the data.',
    retry: 'Retry',
    updated: 'Updated {t}', never: 'Not updated yet',
    foot_note: 'Data from the official FPL API, refreshed every 10 minutes.',
    deadline: 'Deadline', gw: 'GW',
    stat_gw: 'Current gameweek', stat_players: 'Players available',
    stat_top: 'Top scorer', stat_deadline: 'Next deadline',
    stat_deadline_sub: '{t} left',
    table_title: 'League table', table_sub: 'Position, points and form',
    fixtures_title: 'Upcoming club fixtures', fixtures_sub: 'Fixture difficulty: 1 easiest — 5 hardest',
    played: 'P', won: 'W', drawn: 'D', lost: 'L', points: 'Pts',
    team_ph: 'FPL entry ID', show: 'Show',
    entry_hint: 'Your entry ID is in the URL of your team page on fantasy.premierleague.com.',
    entry_loading: 'Loading this team…',
    entry_notfound: 'No team found with that ID. Check the number and try again.',
    entry_live: 'live lookup', entry_cached: 'cached data',
    gw_points: 'GW points', total_points: 'Total points',
    overall_rank: 'Overall rank', gw_rank: 'GW rank',
    squad: 'Squad', bench: 'Bench', chips: 'Chips played',
    leagues: 'Leagues', league: 'League', rank: 'Rank', last_rank: 'Previous',
    captain: 'C', vice: 'V', manager: 'Manager', value: 'Squad value',
    bank: 'In the bank', transfers: 'Transfers', no_leagues: 'No private leagues.',
    close: 'Close', fixtures: 'Next fixtures',
    details: 'Details', chance: 'Chance of playing', news: 'News',
    transfers_in: 'In', transfers_out: 'Out', bonus: 'Bonus', bps: 'BPS',
    saves: 'Saves', cs: 'Clean sheets', gc: 'Conceded', cards: 'Cards',
    minutes: 'Minutes', selected_by: 'Owned by', price_now: 'Price',
    form_label: 'Form', total_pts: 'Total points', per_game: 'Per match',
    no_data: 'Data is still being generated. Try again in a moment.',
    load: 'Load', error_retry: 'Retry',
  },
};

function t(key, vars) {
  const dict = I18N[S.lang] || I18N.en;
  let out = dict[key] != null ? dict[key] : (I18N.en[key] != null ? I18N.en[key] : key);
  if (vars) for (const k in vars) out = out.replace('{' + k + '}', vars[k]);
  return out;
}

/* --------------------------------------------------------------- helpers */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-US');
const fmtN = (n) => (n == null || isNaN(n) ? '—' : nf.format(Math.round(n)));
const fmt1 = (n) => (n == null || isNaN(n) ? '—' : Number(n).toFixed(1));
const fmt2 = (n) => (n == null || isNaN(n) ? '—' : Number(n).toFixed(2));
const fmtPrice = (c) => (c == null ? '—' : (c / 10).toFixed(1) + 'm');
const locale = () => (S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
function fmtDate(iso, opts) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return new Intl.DateTimeFormat(locale(), opts || { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}
function fmtRel(iso) {
  if (!iso) return '—';
  const ms = new Date(iso).getTime() - Date.now();
  if (isNaN(ms)) return '—';
  if (ms <= 0) return t('deadline') + ' ✓';
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (S.lang === 'ar') {
    if (d > 0) return `${d}ي ${h % 24}س`;
    if (h > 0) return `${h}س ${m % 60}د`;
    return `${m}د`;
  }
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}
const POS_SHORT = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };
function posLabel(p) { return { 1: t('gk'), 2: t('def'), 3: t('mid'), 4: t('fwd') }[p] || '—'; }
const diffClass = (d) => 'd' + Math.max(1, Math.min(5, Math.round(d || 3)));

async function getJSON(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 12000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(url + ' → ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ----------------------------------------------------------------- boot */
document.addEventListener('DOMContentLoaded', boot);

async function boot() {
  applyLang();
  bindUI();
  const hash = (location.hash || '').replace('#', '');
  if (['players', 'clubs', 'team'].includes(hash)) setTab(hash);

  try {
    const [meta, teams, players, fixtures] = await Promise.all([
      getJSON('data/meta.json'),
      getJSON('data/teams.json'),
      getJSON('data/players.json'),
      getJSON('data/fixtures.json'),
    ]);
    S.meta = meta;
    S.teams = teams;
    S.players = players;
    S.fixtures = fixtures;
    S.teams.forEach((tm) => (S.teamMap[tm.id] = tm));
    S.players.forEach((p) => (S.byId[p.id] = p));
    S.byTeam = buildTeamFixtures(fixtures);
    S.ready = true;
    renderStats();
    renderPlayerTable();
    renderClubs();
    renderUpdated();
    startDeadline();
    if (S.tab === 'team') ensureTeam();
  } catch (err) {
    console.error(err);
    showBootError();
  }
}

function showBootError() {
  const el = $('#players-state');
  el.hidden = false;
  el.className = 'state error';
  el.innerHTML = `<p>${esc(t('error_title'))}</p><p class="muted" style="font-size:12px">${esc(t('no_data'))}</p>
    <button class="btn" type="button" id="boot-retry">${esc(t('retry'))}</button>`;
  const b = $('#boot-retry');
  if (b) b.onclick = () => location.reload();
  $('#pbody').innerHTML = '';
  $('#stat-strip').innerHTML = '';
}

function buildTeamFixtures(fixtures) {
  const map = {};
  fixtures.forEach((f) => {
    (map[f.h] = map[f.h] || []).push({ e: f.e, opp: f.a, home: true, diff: f.hd, ko: f.ko });
    (map[f.a] = map[f.a] || []).push({ e: f.e, opp: f.h, home: false, diff: f.ad, ko: f.ko });
  });
  Object.keys(map).forEach((k) => map[k].sort((a, b) => a.e - b.e));
  return map;
}
const nextFixtures = (teamId, n) => (S.byTeam[teamId] || []).slice(0, n || 5);

/* ------------------------------------------------------------ stat strip */
function renderStats() {
  const m = S.meta || {};
  const cur = (m.events || []).find((e) => e.is_current) || (m.events || []).filter((e) => e.finished).slice(-1)[0];
  const next = (m.events || []).find((e) => e.is_next) || (m.events || []).find((e) => new Date(e.deadline) > new Date());
  const top = S.players.slice().sort((a, b) => b.pts - a.pts)[0];
  const cards = [
    { k: t('stat_gw'), v: cur ? t('gw') + ' ' + cur.id : '—', s: cur ? (cur.finished ? '' : fmtDate(cur.deadline)) : '', accent: true },
    { k: t('stat_deadline'), v: next ? fmtRel(next.deadline) : '—', s: next ? fmtDate(next.deadline) : '' },
    { k: t('stat_players'), v: fmtN(S.players.length), s: m.season ? m.season : '' },
    { k: t('stat_top'), v: top ? fmtN(top.pts) : '—', s: top ? top.n + ' · ' + (S.teamMap[top.t] ? S.teamMap[top.t].short : '') : '' },
  ];
  $('#stat-strip').innerHTML = cards.map((c) => `
    <div class="stat${c.accent ? ' accent' : ''}">
      <span class="k">${esc(c.k)}</span>
      <span class="v">${esc(c.v)}</span>
      ${c.s ? `<span class="s">${esc(c.s)}</span>` : ''}
    </div>`).join('');
}

function startDeadline() {
  if (S.deadlineTimer) clearInterval(S.deadlineTimer);
  const paint = () => {
    const next = ((S.meta && S.meta.events) || []).find((e) => e.is_next) || ((S.meta && S.meta.events) || []).find((e) => new Date(e.deadline) > new Date());
    const box = $('#deadline');
    if (!next || !box) { if (box) box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<span class="dot"></span><span>${esc(t('deadline'))}</span><b>${esc(fmtRel(next.deadline))}</b>`;
  };
  paint();
  S.deadlineTimer = setInterval(paint, 30000);
}

function renderUpdated() {
  const el = $('#updated');
  if (!el) return;
  const at = S.meta && S.meta.generated_at;
  el.textContent = at ? t('updated', { t: fmtDate(at) }) : t('never');
}

/* --------------------------------------------------------------- players */
const COLS = [
  { key: 'name', label: 'player', cls: 'p-cell', sortable: true },
  { key: 'c', label: 'price', sortable: true },
  { key: 'pts', label: 'pts', sortable: true },
  { key: 'form', label: 'form', sortable: true },
  { key: 'ppg', label: 'ppg', sortable: true, hide: 'hide-sm' },
  { key: 'min', label: 'min', sortable: true, hide: 'hide-sm' },
  { key: 'g', label: 'goals', sortable: true, hide: 'hide-sm' },
  { key: 'a', label: 'assists', sortable: true, hide: 'hide-sm' },
  { key: 'xgi', label: 'xgi', sortable: true, hide: 'hide-sm' },
  { key: 'own', label: 'own', sortable: true, hide: 'hide-sm' },
  { key: 'fdr', label: 'next5', sortable: true, hide: 'hide-sm' },
];

function renderPlayerHead() {
  $('#phead').innerHTML = COLS.map((c) => {
    const active = S.sort.key === c.key;
    return `<th class="${c.cls || ''} ${c.hide || ''} ${c.sortable ? 'sortable' : ''} ${active ? 'is-sorted' : ''}" data-sort="${c.key}">${esc(t(c.label))}<span class="arrow">${active ? (S.sort.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`;
  }).join('');
}

function applyFilters() {
  const f = S.filters;
  const q = f.q.trim().toLowerCase();
  S.view = S.players.filter((p) => {
    if (f.pos !== 'all' && p.p !== Number(f.pos)) return false;
    if (f.team !== 'all' && p.t !== Number(f.team)) return false;
    if (f.band !== 'all') {
      const c = p.c;
      if (f.band === 'lt45' && !(c <= 45)) return false;
      if (f.band === '45-60' && !(c > 45 && c <= 60)) return false;
      if (f.band === '60-80' && !(c > 60 && c <= 80)) return false;
      if (f.band === '80-100' && !(c > 80 && c <= 100)) return false;
      if (f.band === '100+' && !(c > 100)) return false;
    }
    if (q) {
      const team = S.teamMap[p.t];
      const hay = (p.n + ' ' + p.f + ' ' + p.s + ' ' + (team ? team.name + ' ' + team.short : '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const key = S.sort.key;
  const dir = S.sort.dir;
  const val = (p) => {
    if (key === 'name') return p.n.toLowerCase();
    if (key === 'fdr') {
      const fx = nextFixtures(p.t, 5);
      return fx.length ? fx.reduce((s, x) => s + x.diff, 0) / fx.length : 9;
    }
    const v = p[key];
    return v == null || v === '' ? -999 : Number(v);
  };
  S.view.sort((a, b) => {
    const va = val(a), vb = val(b);
    if (typeof va === 'string') return va.localeCompare(vb) * dir;
    if (va === vb) return b.pts - a.pts;
    return (va - vb) * dir;
  });
}

function renderPlayerTable() {
  if (!S.ready) return;
  applyFilters();
  renderPlayerHead();
  const rows = S.view.map((p) => {
    const team = S.teamMap[p.t];
    const fx = nextFixtures(p.t, 5);
    const chips = fx.length
      ? fx.map((f) => `<i class="${diffClass(f.diff)}" title="${esc((S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?') + ' ' + (f.home ? '(H)' : '(A)') + ' · ' + t('gw') + ' ' + f.e)}">${f.diff}</i>`).join('')
      : '<i class="blank">–</i>';
    const dots = fx.length
      ? `<span class="mini-fdr">${fx.map((f) => `<i class="${diffClass(f.diff)}" title="${esc((S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?') + ' ' + (f.home ? '(H)' : '(A)'))}"></i>`).join('')}</span>`
      : '';
    return `<tr data-id="${p.id}">
      <td class="p-cell">
        <span class="p-name">${esc(p.n)}</span>
        <span class="p-sub"><span class="pos pos-${p.p}">${POS_SHORT[p.p] || ''}</span><span class="team-short">${esc(team ? team.short : '')}</span></span>
        ${dots}
      </td>
      <td class="num">${fmtPrice(p.c)}</td>
      <td class="num"><b>${fmtN(p.pts)}</b></td>
      <td class="num dim">${fmt1(p.form)}</td>
      <td class="num dim hide-sm">${fmt1(p.ppg)}</td>
      <td class="num dim hide-sm">${fmtN(p.min)}</td>
      <td class="num">${fmtN(p.g)}</td>
      <td class="num">${fmtN(p.a)}</td>
      <td class="num dim hide-sm">${fmt2((p.xg || 0) + (p.xa || 0))}</td>
      <td class="num dim hide-sm">${fmt1(p.own)}%</td>
      <td class="num hide-sm"><span class="fdr">${chips}</span></td>
    </tr>`;
  });
  $('#pbody').innerHTML = rows.join('');
  const count = $('#player-count');
  if (count) count.textContent = t('count', { n: fmtN(S.view.length) });
  const state = $('#players-state');
  if (state) {
    const empty = S.view.length === 0;
    state.hidden = !empty;
    state.className = 'state';
    state.textContent = empty ? t('no_results') : '';
  }
}

/* ---------------------------------------------------------------- clubs */
function renderClubs() {
  if (!S.ready) return;
  const head = $('#chead');
  head.innerHTML = `<tr>
    <th style="text-align:start">#</th>
    <th style="text-align:start">${esc(t('clubs'))}</th>
    <th>${esc(t('played'))}</th><th>${esc(t('won'))}</th><th>${esc(t('drawn'))}</th><th>${esc(t('lost'))}</th>
    <th>${esc(t('gd'))}</th><th>${esc(t('points'))}</th><th>${esc(t('form'))}</th>
  </tr>`;
  $('#cbody').innerHTML = S.teams.map((tm) => `
    <tr>
      <td style="text-align:start"><span class="pos-badge">${tm.pos}</span></td>
      <td class="club-cell"><span class="club-in"><img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" /><span>${esc(tm.name)}</span></span></td>
      <td class="num dim">${tm.played}</td>
      <td class="num dim">${tm.win}</td>
      <td class="num dim">${tm.draw}</td>
      <td class="num dim">${tm.loss}</td>
      <td class="num dim"><span dir="ltr">${tm.gd > 0 ? '+' + tm.gd : tm.gd}</span></td>
      <td class="num"><b>${tm.pts}</b></td>
      <td><span class="form-dots">${(tm.form || '').split('').slice(-5).map((c) => `<i class="${c === 'W' ? 'w' : c === 'D' ? 'd' : 'l'}">${c}</i>`).join('')}</span></td>
    </tr>`).join('');

  $('#clubs-grid').innerHTML = S.teams.map((tm) => {
    const fx = nextFixtures(tm.id, 5);
    return `<article class="club-card">
      <div class="club-head">
        <img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
        <div class="ci"><h3>${esc(tm.name)}</h3><span>${esc(t('rank'))} ${tm.pos} · ${tm.pts} ${esc(t('points'))}${fx.length ? ' · ' + esc(t('avg_diff')) + ' ' + fmt1(fx.reduce((s, f) => s + f.diff, 0) / fx.length) : ''}</span></div>
      </div>
      <div class="club-fixtures">
        ${fx.length ? fx.map((f) => `<div class="fx-row">
          <span class="gw">${esc(t('gw'))} ${f.e}</span>
          <span class="opp"><b>${esc(S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?')}</b><span class="ha">${f.home ? 'H' : 'A'}</span></span>
          <span class="diff ${diffClass(f.diff)}">${f.diff}</span>
        </div>`).join('') : `<div class="fx-row"><span class="opp muted">${esc(t('no_data'))}</span></div>`}
      </div>
    </article>`;
  }).join('');
}

/* ------------------------------------------------------------- my team */
async function loadEntry(id) {
  const box = $('#entry-result');
  const clean = String(id || '').trim();
  if (!/^\d{1,9}$/.test(clean)) {
    box.innerHTML = `<div class="panel"><div class="state error">${esc(t('entry_notfound'))}</div></div>`;
    return;
  }
  box.innerHTML = `<div class="panel"><div class="skeleton"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div><p class="state">${esc(t('entry_loading'))}</p></div>`;
  let data = null, live = false;
  try {
    data = await getJSON('data/entries/' + clean + '.json', 9000);
  } catch (e) { /* not preloaded */ }
  if (!data) {
    try {
      data = await liveEntry(clean);
      live = true;
    } catch (e) { console.warn('live lookup failed', e); }
  }
  if (!data) {
    box.innerHTML = `<div class="panel"><div class="state error">${esc(t('entry_notfound'))}</div></div>`;
    return;
  }
  renderEntry(data, live);
  store.set('jr_entry', clean);
}

async function jinaJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch('https://r.jina.ai/' + url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('proxy ' + res.status);
    const txt = await res.text();
    const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
    if (a < 0 || b < 0) throw new Error('proxy body');
    return JSON.parse(txt.slice(a, b + 1));
  } finally {
    clearTimeout(timer);
  }
}

async function liveEntry(id) {
  const gw = currentGw();
  const entry = await jinaJSON(`${API}/entry/${id}/`);
  const [history, picks] = await Promise.all([
    jinaJSON(`${API}/entry/${id}/history/`).catch(() => null),
    gw ? jinaJSON(`${API}/entry/${id}/event/${gw}/picks/`).catch(() => null) : null,
  ]);
  return normalizeEntry(entry, history, picks);
}

function currentGw() {
  const m = S.meta || {};
  const cur = (m.events || []).find((e) => e.is_current) || (m.events || []).filter((e) => e.finished).slice(-1)[0];
  return cur ? cur.id : null;
}

function normalizeEntry(entry, history, picks) {
  return {
    id: entry.id,
    profile: {
      name: entry.name, first: entry.player_first_name, last: entry.player_last_name,
      region: entry.player_region_name, fav: entry.favourite_team, years: entry.years_active,
    },
    summary: {
      points: entry.summary_overall_points, event_points: entry.summary_event_points,
      event_rank: entry.summary_event_rank, overall_rank: entry.summary_overall_rank,
    },
    picks: picks ? {
      active_chip: picks.active_chip,
      entry_history: picks.entry_history,
      players: (picks.picks || []).map((p) => ({ e: p.element, pos: p.position, mult: p.multiplier, c: p.is_captain, v: p.is_vice_captain, type: p.element_type })),
    } : null,
    leagues: ((entry.leagues && entry.leagues.classic) || []).map((l) => ({ id: l.id, name: l.name, rank: l.entry_rank, last: l.entry_last_rank, count: l.rank_count })),
    chips: ((history && history.chips) || []).map((c) => ({ name: c.name, event: c.event })),
    current: ((history && history.current) || []).map((h) => ({ e: h.event, pts: h.points, total: h.total_points, rank: h.overall_rank, transfers: h.event_transfers, cost: h.event_transfers_cost, bank: h.bank, value: h.value })),
  };
}

function renderEntry(d, live) {
  const box = $('#entry-result');
  const p = d.profile || {}, s = d.summary || {};
  const cur = (d.current || []).slice(-1)[0] || {};
  const prev = (d.current || []).slice(-2)[0] || {};
  const rankDelta = cur.rank && prev.rank ? prev.rank - cur.rank : null;
  const favTeam = S.teamMap[p.fav];
  const initials = ((p.first || '') + ' ' + (p.last || '')).trim().split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase() || 'FPL';

  const tiles = [
    { k: t('gw_points'), v: fmtN(s.event_points) },
    { k: t('total_points'), v: fmtN(s.points) },
    { k: t('overall_rank'), v: fmtN(s.overall_rank), d: rankDelta == null ? '' : `<span class="${rankDelta > 0 ? 'up' : rankDelta < 0 ? 'down' : 'flat'}" dir="ltr">${rankDelta > 0 ? '▲' : rankDelta < 0 ? '▼' : '•'} ${fmtN(Math.abs(rankDelta))}</span>` },
    { k: t('gw_rank'), v: fmtN(s.event_rank) },
  ];

  let squadHtml = '';
  if (d.picks && d.picks.players && d.picks.players.length) {
    const groups = { 1: [], 2: [], 3: [], 4: [] };
    const bench = [];
    d.picks.players.forEach((pk) => {
      const pl = S.byId[pk.e] || {};
      const tm = S.teamMap[pl.t];
      const item = { ...pk, pl, tm };
      if (pk.pos <= 11) (groups[pk.type] = groups[pk.type] || []).push(item);
      else bench.push(item);
    });
    const card = (it) => {
      const badge = it.c ? `<em class="cap">${esc(t('captain'))}</em>` : it.v ? `<em class="cap v">${esc(t('vice'))}</em>` : '';
      return `<div class="pcard${it.pos > 11 ? ' bench' : ''}" data-player="${it.e}">
        <span class="pin">${POS_SHORT[it.type] || ''}</span>
        <span class="pi">
          <span class="pn"><span class="nm">${esc(it.pl.n || '—')}</span>${badge}</span>
          <span class="pt">${esc(it.tm ? it.tm.short : '')}${it.mult > 1 ? ' · ×' + it.mult : ''}</span>
        </span>
        <span class="pp">${fmtN(it.pl.ep)}</span>
      </div>`;
    };
    squadHtml = `<div class="pitch">
      ${[4, 3, 2, 1].map((tp) => groups[tp] && groups[tp].length ? `<div class="pitch-row"><div class="pitch-label">${esc(posLabel(tp))}</div><div class="pgrid">${groups[tp].map(card).join('')}</div></div>` : '').join('')}
      ${bench.length ? `<div class="pitch-row"><div class="pitch-label">${esc(t('bench'))}</div><div class="pgrid">${bench.map(card).join('')}</div></div>` : ''}
    </div>`;
  } else {
    squadHtml = `<div class="state">${esc(t('no_data'))}</div>`;
  }

  const chips = (d.chips || []).length
    ? `<div class="chips-row">${d.chips.map((c) => `<span class="chip-pill">${esc(c.name)} · ${esc(t('gw'))} ${c.event}</span>`).join('')}</div>` : '';

  const leagues = (d.leagues || []).filter((l) => l.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 10);
  const leagueHtml = leagues.length ? `<div class="leagues">
      <div class="sh-sub">${esc(t('leagues'))}</div>
      <table class="ltable"><tbody>
      ${leagues.map((l) => {
        const delta = l.rank && l.last ? l.last - l.rank : null;
        return `<tr><td>${esc(l.name)}</td><td class="num"><span dir="ltr">${fmtN(l.rank)}${delta ? ` <span class="${delta > 0 ? 'up' : 'down'}" style="font-size:10px">${delta > 0 ? '▲' : '▼'}</span>` : ''}</span></td></tr>`;
      }).join('')}
      </tbody></table></div>` : '';

  box.innerHTML = `<div class="panel">
    <div class="entry-head">
      <div class="entry-badge">${esc(initials)}</div>
      <div class="entry-id">
        <h2>${esc(p.name || '—')}</h2>
        <p>${esc([p.first, p.last].filter(Boolean).join(' '))}${p.region ? ' · ' + esc(p.region) : ''}${favTeam ? ' · ' + esc(favTeam.name) : ''}</p>
      </div>
      <span class="chip-pill">${esc(live ? t('entry_live') : t('entry_cached'))}</span>
    </div>
    <div class="tiles">${tiles.map((x) => `<div class="tile"><span class="k">${esc(x.k)}</span><span class="v">${x.v}</span>${x.d || ''}</div>`).join('')}</div>
    ${chips}
    ${squadHtml}
    ${leagueHtml}
  </div>`;
  $$('.pcard', box).forEach((el) => el.addEventListener('click', () => openPlayer(Number(el.dataset.player))));
}

/* ------------------------------------------------------------ player sheet */
function openPlayer(id) {
  const p = S.byId[id];
  if (!p) return;
  const tm = S.teamMap[p.t] || {};
  const fx = nextFixtures(p.t, 5);
  const cells = [
    [t('price_now'), fmtPrice(p.c)], [t('selected_by'), fmt1(p.own) + '%'], [t('total_pts'), fmtN(p.pts)],
    [t('form_label'), fmt1(p.form)], [t('per_game'), fmt1(p.ppg)], [t('minutes'), fmtN(p.min)],
    [t('goals'), fmtN(p.g)], [t('assists'), fmtN(p.a)], ['xG', fmt2(p.xg)], ['xA', fmt2(p.xa)],
    ['xGI', fmt2((p.xg || 0) + (p.xa || 0))], [t('bonus'), fmtN(p.bon)],
    [t('bps'), fmtN(p.bps)], ['ICT', fmt1(p.ict)], [t('saves'), fmtN(p.sv)],
    [t('cs'), fmtN(p.cs)], [t('gc'), fmtN(p.gc)], [t('cards'), fmtN((p.yc || 0) + (p.rc || 0))],
    [t('transfers_in'), fmtN(p.tin)], [t('transfers_out'), fmtN(p.tout)], [t('chance'), p.ch == null ? '—' : p.ch + '%'],
  ];
  const news = p.news ? `<div class="sh-news">${esc(p.news)}</div>` : '';
  const fixturesHtml = fx.length ? `<div class="sh-sub">${esc(t('fixtures'))}</div><div class="sh-fixtures">${fx.map((f) => `
      <div class="fx-row"><span class="gw">${esc(t('gw'))} ${f.e}</span>
      <span class="opp"><b>${esc(S.teamMap[f.opp] ? S.teamMap[f.opp].name : '?')}</b><span class="ha">${f.home ? 'H' : 'A'}</span></span>
      <span class="diff ${diffClass(f.diff)}">${f.diff}</span></div>`).join('')}</div>` : '';
  $('#sheet-body').innerHTML = `
    <div class="sh-head">
      <img class="sh-photo" src="${PHOTO(p.code)}" alt="" onerror="this.style.display='none'" />
      <div><h2 id="sheet-title">${esc(p.n)}</h2>
        <p>${esc([p.f, p.s].filter(Boolean).join(' '))} · ${esc(tm.name || '')} · <span class="pos pos-${p.p}">${POS_SHORT[p.p] || ''}</span></p></div>
    </div>
    <div class="sh-grid">${cells.map(([k, v]) => `<div class="sh-cell"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>
    ${fixturesHtml}${news}`;
  const sheet = $('#sheet');
  sheet.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeSheet() {
  $('#sheet').hidden = true;
  document.body.style.overflow = '';
}

/* ------------------------------------------------------------------ UI */
function applyLang() {
  const ar = S.lang === 'ar';
  document.documentElement.lang = ar ? 'ar' : 'en';
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  document.title = ar ? 'JRTACTICS — إحصائيات فانتازي الدوري الإنجليزي' : 'JRTACTICS — Fantasy Premier League statistics';
  $$('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (I18N[S.lang][key] != null) el.textContent = I18N[S.lang][key];
  });
  const lbl = $('#lang-label');
  if (lbl) lbl.textContent = ar ? 'EN' : 'ع';
  const search = $('#search');
  if (search) search.placeholder = t('search_ph');
  const entryInput = $('#entry-id');
  if (entryInput) entryInput.placeholder = t('team_ph');
  if (S.ready) {
    renderStats();
    renderPlayerTable();
    renderClubs();
    renderUpdated();
    startDeadline();
    renderQuick();
    const last = store.get('jr_entry');
    if (last && S.entryLoaded) loadEntry(last);
  }
}

function setTab(tab) {
  S.tab = tab;
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === 'view-' + tab));
  $$('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
  if (history.replaceState) history.replaceState(null, '', '#' + tab);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (tab === 'team') ensureTeam();
}

function ensureTeam() {
  if (S.entryLoaded || !S.ready) return;
  S.entryLoaded = true;
  loadQuick();
  const last = store.get('jr_entry') || DEFAULT_ENTRY;
  $('#entry-id').value = last;
  loadEntry(last);
}

async function loadQuick() {
  try {
    const idx = await getJSON('data/entries/index.json', 8000);
    S.quick = (idx.ids || []).slice(0, 8);
    renderQuick();
  } catch (e) { /* no index yet */ }
}

function renderQuick() {
  const box = $('#entry-quick');
  if (!box || !S.quick || !S.quick.length) return;
  box.innerHTML = S.quick.map((id) => `<button type="button" data-entry="${id}">#${id}${id === DEFAULT_ENTRY ? ' · ' + (S.lang === 'ar' ? 'فريقي' : 'my team') : ''}</button>`).join('');
  $$('button', box).forEach((b) => b.addEventListener('click', () => {
    $('#entry-id').value = b.dataset.entry;
    loadEntry(b.dataset.entry);
  }));
}

function bindUI() {
  $('#lang-btn').addEventListener('click', () => {
    S.lang = S.lang === 'ar' ? 'en' : 'ar';
    store.set('jr_lang', S.lang);
    applyLang();
  });

  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // filters
  const seg = $('#pos-seg');
  const positions = [['all', 'all'], ['1', 'gk'], ['2', 'def'], ['3', 'mid'], ['4', 'fwd']];
  seg.innerHTML = positions.map(([v, k]) => `<button type="button" data-pos="${v}" class="${v === 'all' ? 'is-active' : ''}">${esc(t(k))}</button>`).join('');
  $$('button', seg).forEach((b) => b.addEventListener('click', () => {
    S.filters.pos = b.dataset.pos;
    $$('button', seg).forEach((x) => x.classList.toggle('is-active', x === b));
    renderPlayerTable();
  }));

  let debounce;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(debounce);
    const v = e.target.value;
    debounce = setTimeout(() => { S.filters.q = v; renderPlayerTable(); }, 140);
  });

  $('#team-filter').addEventListener('change', (e) => { S.filters.team = e.target.value; renderPlayerTable(); });
  $('#price-filter').addEventListener('change', (e) => { S.filters.band = e.target.value; renderPlayerTable(); });
  $('#reset-filters').addEventListener('click', () => {
    S.filters = { q: '', pos: 'all', team: 'all', band: 'all' };
    $('#search').value = '';
    $('#team-filter').value = 'all';
    $('#price-filter').value = 'all';
    $$('button', seg).forEach((x) => x.classList.toggle('is-active', x.dataset.pos === 'all'));
    renderPlayerTable();
  });

  // sorting
  $('#phead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.dataset.sort;
    if (S.sort.key === key) S.sort.dir = -S.sort.dir;
    else S.sort = { key, dir: key === 'name' ? 1 : -1 };
    renderPlayerTable();
  });

  // player rows
  $('#pbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openPlayer(Number(tr.dataset.id));
  });

  $('#sheet-close').addEventListener('click', closeSheet);
  $('#sheet').addEventListener('click', (e) => { if (e.target.dataset.close) closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  $('#entry-form').addEventListener('submit', (e) => {
    e.preventDefault();
    loadEntry($('#entry-id').value);
  });

  // populate selects once data is ready
  const teamSel = $('#team-filter');
  const priceSel = $('#price-filter');
  const fill = () => {
    teamSel.innerHTML = `<option value="all">${esc(t('clubs'))}</option>` +
      S.teams.map((tm) => `<option value="${tm.id}">${esc(tm.name)}</option>`).join('');
    priceSel.innerHTML = [
      ['all', S.lang === 'ar' ? 'كل الأسعار' : 'Any price'],
      ['lt45', '≤ 4.5'],
      ['45-60', '4.5 – 6.0'],
      ['60-80', '6.0 – 8.0'],
      ['80-100', '8.0 – 10.0'],
      ['100+', '10.0+'],
    ].map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
    teamSel.value = S.filters.team;
    priceSel.value = S.filters.band;
  };
  fill();
  const watch = setInterval(() => {
    if (S.ready) { fill(); clearInterval(watch); }
  }, 300);
}

'use strict';

/* JRTACTICS — static FPL dashboard.
   Reads JSON produced by scripts/fetch.mjs from the official FPL API. */

const API = 'https://fantasy.premierleague.com/api';
const BADGE = (code) => `https://resources.premierleague.com/premierleague/badges/70/t${code}.png`;
const PHOTO = (code) => `https://resources.premierleague.com/premierleague/photos/players/110x140/p${code}.png`;
// goalkeepers wear the keeper kit: the same shirt file with _1 before the size
const SHIRT = (teamCode, pos) => `https://fantasy.premierleague.com/dist/img/shirts/standard/shirt_${teamCode}${pos === 1 ? '_1' : ''}-110.png`;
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
  filters: { q: '', pos: 'all', team: 'all', band: 'all', period: 'all', venue: 'all', per90: false, playedOnly: false, side: 'all' },
  history: null,
  view: [],
  ready: false,
  entryLoaded: false,
  deadlineTimer: null,
  matches: null,
  matchTeams: {},
  plPlayers: null,
  shotmap: null,
  touches: null,
  clubs: null,
  clubQuery: '',
  clubSide: 'all',
  clubSort: { key: 'pts', dir: -1 },
  match: { h: null, a: null, period: 3, mode: 'pos' },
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
    fdr_legend: 'صعوبة المباراة', fdr_legend_note: '1 أسهل — 5 أصعب',
    match_title: 'تحليل المباراة', back: 'رجوع',
    gw_fixtures: 'مواجهات الجولة',
    candidates: 'مرشحون للتألق',
    cand_all: 'الكل',
    refreshed_ago: 'تم التحديث منذ {t}',
    sec_short: 'ثانية',
    secs_short: 'ثواني',
    min_short: 'دقيقة',
    mins_short: 'دقائق',
    sec_target: 'استهدف هجومها',
    sec_target_sub: 'أضعف دفاع في الجولة الجاية',
    sec_avoid: 'ابتعد عن هجومها',
    sec_avoid_sub: 'أقوى دفاع في الجولة الجاية',
    sec_clean: 'الأقرب لشباك نظيفة',
    sec_clean_sub: 'دفاع قوي ضد هجوم ضعيف',
    reason_weak_def: 'دفاع الخصم ضعيف',
    reason_solid_def: 'دفاع صلب',
    reason_strong_def: 'دفاع قوي',
    sec_target_sub2: 'أرقام دفاع الخصم · آخر {w} جولات',
    sec_avoid_sub2: 'أرقام دفاع الخصم · آخر {w} جولات',
    sec_clean_sub2: 'أرقام النادي نفسه · آخر {w} جولات',
    reason_cs_chance: 'فرصة شباك نظيفة',
    reason_weak_atk: 'هجوم الخصم ضعيف',
    lbl_def_strength: 'قوة الدفاع',
    pos_gk_short: 'حارس',
    pos_def_short: 'دفاع',
    pos_mid_short: 'وسط',
    pos_fwd_short: 'هجوم',
    cand_reason: 'تألق متوقع',
    cand_pts: 'النقاط',
    cand_sel: 'الاختيار',
    fx_ft: 'نهاية',
    fx_ht: 'بين الشوطين',
    per90: 'لكل 90', played_only: 'شارك فقط', venue_home: 'على أرضه', venue_away: 'خارج أرضه',
    count_results: '{n} نتيجة', refresh_now: 'تحديث الآن',
    all_positions: 'كل المراكز',
    vs: 'ضد', no_fixture: 'مفيش مباراة قادمة', gw_curve: 'منحنى الجولات', attack: 'هجوم', defence: 'دفاع',
    box_shots: 'تسديدات الصندوق', box_touches: 'لمسات الصندوق',
    bc_total: 'فرص كبيرة', bc_created: 'صناعة كبيرة', bc_missed: 'فرص مهدرة', season_tag: '(موسم)', card_chances: 'فرص مصنوعة',
    big_created_season: 'فرص كبيرة مصنوعة (موسم)', big_missed_season: 'فرص مهدرة (موسم)',
    per90_note: 'لكل 90: بس اللاعيبة اللي لعبت {m} دقيقة أو أكتر في الفترة المختارة — {n} لاعب مستبعد.',
    stale_old: 'البيانات متأخرة — آخر تحديث {t}.',
    stale_failed: 'آخر محاولة تحديث فشلت — البيانات المعروضة من {t}.',
    matches: 'مباريات', xg: 'xG', xa: 'xA', threat: 'تهديد', creativity: 'إبداع', influence: 'تأثير',
    shots: 'تسديدات', sot: 'على المرمى', ibox: 'داخل الصندوق', chances_created: 'صناعة الفرص', big_created: 'فرص كبيرة',
    big_missed: 'فرص مهدرة', pen_goals: 'أهداف جزاء', def_contrib: 'مساهمات دفاعية',
    sp_goals: 'أهداف ثابتة', npxg: 'npxG',
    club: 'الأندية', club_search_ph: 'ابحث عن فريق', all_word: 'الكل',
    atk_strength: 'قوة الهجوم', def_strength: 'قوة الدفاع', open_goals: 'أهداف مفتوح',
    pen_goals_for: 'ضربات جزاء له', open_conceded: 'مستقبلة مفتوح', sp_conceded: 'مستقبلة ثابتة',
    pen_against: 'جزاء عليه', xgc: 'xGC', shots_faced: 'تسديدات مستقبلة', ibox_faced: 'مستقبلة داخل الصندوق',
    chances_faced: 'فرص مستقبلة', big_faced: 'فرص كبيرة مستقبلة', touches_faced: 'لمسات مستقبلة', ppda: 'PPDA',
    tackles: 'تدخلات', interceptions: 'اعتراضات', own: 'نسبة الاختيار', min: 'دقائق',
    pts: 'نقاط', price: 'السعر', cs: 'شباك نظيفة', gc: 'أهداف مستقبلة', saves: 'تصديات',
    xgi: 'xGI', xa: 'xA', g: 'أهداف', assists: 'أسيست',
    ict: 'ICT', yellow: 'أصفر', red: 'أحمر',
    side_att: 'هجوم', side_def: 'دفاع', p_n: 'آخر {n} جولات',
    fx_note: 'بيتحدث تلقائيًا · الجولة {gw} · {n} مباريات · تشمل أحدث المباريات والإحصائيات الهجومية والدفاعية كاملة.',
    conceded_title: 'استقبال الفرص', conceded_pos: 'حسب مركز اللاعب', conceded_loc: 'حسب مكان التسديدة',
    zone_left: 'شمال', zone_centre: 'وسط', zone_right: 'يمين',
    chance_word: 'فرصة', attempt_word: 'محاولة', zone_foot: '{n} {w} · {m} مباريات', zone_foot_box: '{n} {w} {b} · {m} مباريات', matches_n: '{n} مباريات',
    src_pl: 'البريميرليج', src_fm: 'FotMob', in_box: 'داخل الصندوق', match_src_one: '{c}: كل المحاولات {a} · تسديدات {s}',
    zone_unp: 'منها {n} {w} بدون اتجاه (لم تُوزَّع على شمال/وسط/يمين)',
    p_1: 'آخر جولة', p_2: 'آخر جولتين', p_3: 'آخر 3 جولات', p_5: 'آخر 5 جولات', p_all: 'كل الجولات',
    xg_per_match: 'xG/مباراة', xg_total: 'إجمالي {v} ({n} مباريات)',
    match_source: 'الفرص والمناطق: إحصائيات البريميرليج الرسمية (Opta). xG لكل لاعب: فانتازي البريميرليج. الفترة: {p}.',
    conceded_note: 'نسبة كل مركز من إجمالي xG المستقبل',
    shots_word: 'تسديدة',
    touches_box: 'لمسات داخل الصندوق',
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
    fdr_legend: 'Fixture difficulty', fdr_legend_note: '1 easiest — 5 hardest',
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
    match_title: 'Match analysis', back: 'Back',
    gw_fixtures: 'Gameweek fixtures',
    candidates: 'Players to watch',
    cand_all: 'All',
    refreshed_ago: 'Updated {t} ago',
    sec_short: 'sec',
    secs_short: 'secs',
    min_short: 'min',
    mins_short: 'mins',
    sec_target: 'Target their defence',
    sec_target_sub: 'weakest defences next',
    sec_avoid: 'Stay away',
    sec_avoid_sub: 'strongest defences next',
    sec_clean: 'Closest to a clean sheet',
    sec_clean_sub: 'good defence, weak attack to face',
    reason_weak_def: 'Weak opponent defence',
    reason_solid_def: 'Solid defence',
    reason_strong_def: 'Strong defence',
    sec_target_sub2: "Opponent's numbers · last {w} gameweeks",
    sec_avoid_sub2: "Opponent's numbers · last {w} gameweeks",
    sec_clean_sub2: "The club's own numbers · last {w} gameweeks",
    reason_cs_chance: 'Clean sheet chance',
    reason_weak_atk: 'Weak opponent attack',
    lbl_def_strength: 'Defence',
    pos_gk_short: 'GK',
    pos_def_short: 'DEF',
    pos_mid_short: 'MID',
    pos_fwd_short: 'FWD',
    cand_reason: 'Set to shine',
    cand_pts: 'Points',
    cand_sel: 'Owned',
    fx_ft: 'FT',
    fx_ht: 'HT',
    per90: 'Per 90', played_only: 'Played only', venue_home: 'Home', venue_away: 'Away',
    count_results: '{n} results', refresh_now: 'Refresh now',
    all_positions: 'All positions',
    vs: 'vs', no_fixture: 'No fixture', gw_curve: 'Gameweek curve', attack: 'Attack', defence: 'Defence',
    box_shots: 'Box shots', box_touches: 'Box touches',
    bc_total: 'Big chances', bc_created: 'Big chances created', bc_missed: 'Big chances missed', season_tag: '(season)', card_chances: 'Chances made',
    big_created_season: 'Big chances created (season)', big_missed_season: 'Big chances missed (season)',
    per90_note: 'Per 90: only players with {m}+ minutes in the selected window — {n} players left out.',
    stale_old: 'Data is behind — last update {t}.',
    stale_failed: 'The last data run failed — showing data from {t}.',
    matches: 'Matches', xg: 'xG', xa: 'xA', threat: 'Threat', creativity: 'Creativity', influence: 'Influence',
    shots: 'Shots', sot: 'On target', ibox: 'In box', chances_created: 'Chances created', big_created: 'Big chances',
    big_missed: 'Big chances missed', pen_goals: 'Penalty goals', def_contrib: 'Def. contribution',
    sp_goals: 'Set-piece goals', npxg: 'npxG',
    club: 'Club', club_search_ph: 'Search for a club', all_word: 'All',
    atk_strength: 'Attack strength', def_strength: 'Defence strength', open_goals: 'Open-play goals',
    pen_goals_for: 'Penalties for', open_conceded: 'Open-play conceded', sp_conceded: 'Set-piece conceded',
    pen_against: 'Penalties against', xgc: 'xGC', shots_faced: 'Shots faced', ibox_faced: 'In box faced',
    chances_faced: 'Chances faced', big_faced: 'Big chances faced', touches_faced: 'Touches faced', ppda: 'PPDA',
    tackles: 'Tackles', interceptions: 'Interceptions', own: 'Owned', min: 'Minutes',
    pts: 'Points', price: 'Price', cs: 'Clean sheets', gc: 'Conceded', saves: 'Saves',
    xgi: 'xGI', xa: 'xA', g: 'Goals', assists: 'Assists',
    ict: 'ICT', yellow: 'Yellow', red: 'Red',
    side_att: 'Attack', side_def: 'Defence', p_n: 'Last {n} GWs',
    fx_note: 'Updates automatically · gameweek {gw} · {n} matches · includes the latest matches and the full attacking and defensive numbers.',
    conceded_title: 'Chances conceded', conceded_pos: 'By player position', conceded_loc: 'By shot location',
    zone_left: 'Left', zone_centre: 'Centre', zone_right: 'Right',
    chance_word: 'chances', attempt_word: 'attempts', zone_foot: '{n} {w} · {m} matches', zone_foot_box: '{n} {w} {b} · {m} matches', matches_n: '{n} matches',
    src_pl: 'Premier League', src_fm: 'FotMob', in_box: 'in the box', match_src_one: '{c}: all attempts {a} · shots {s}',
    zone_unp: 'of which {n} {w} with no direction (not split left/centre/right)',
    p_1: 'Last GW', p_2: 'Last 2 GWs', p_3: 'Last 3 GWs', p_5: 'Last 5 GWs', p_all: 'All gameweeks',
    xg_per_match: 'xG per match', xg_total: 'total {v} ({n} matches)',
    match_source: 'Chances and zones: Premier League official stats (Opta). Per-player xG: Fantasy Premier League. Period: {p}.',
    conceded_note: "Each position's share of the xG conceded",
    shots_word: 'shots',
    touches_box: 'Touches in box',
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
const fmtPrice = (c) => (c == null ? '—' : '£' + (c / 10).toFixed(1));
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

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#070714' : '#eef1f8');
  const ico = $('#theme-ico');
  if (ico) {
    ico.innerHTML = theme === 'dark'
      ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>'
      : '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/>';
  }
}

async function boot() {
  applyTheme(store.get('jr_theme') || 'light');
  applyLang();
  bindUI();
  const hashTab = () => {
    const h = (location.hash || '').replace('#', '');
    if (h === 'match') { openMatch(); return; }
    if (['players', 'clubs', 'team'].includes(h) && h !== S.tab) setTab(h, true);
  };
  hashTab();
  window.addEventListener('hashchange', hashTab);

  try {
    const [meta, teams, players, fixtures] = await Promise.all([
      getJSON('data/meta.json'),
      getJSON('data/teams.json'),
      getJSON('data/players.json'),
      getJSON('data/fixtures.json'),
    ]);
    getJSON('data/big-chances.json', 15000).then((b) => { S.bigChances = (b && b.players) || {}; if (S.ready) renderPlayerTable(); }).catch((e) => console.warn('big chances', e));
    getJSON('data/matches.json', 15000).then((m) => { loadMatchData(m); if (S.tab === 'match') renderMatch(); }).catch((e) => console.warn('matches', e));
    getJSON('data/pl-players.json', 20000).then((d) => {
      S.plPlayers = (d && d.players) || null;
      renderPlayerTable();
    }).catch((e) => console.warn('pl players', e));
    getJSON('data/shotmap.json', 20000).then((d) => {
      S.shotmap = (d && d.players) || null;
      renderPlayerTable();
    }).catch((e) => console.warn('shotmap', e));
    getJSON('data/club-sections.json', 20000).then((d) => {
      S.clubSections = d || null;
      renderClubSections();
    }).catch((e) => console.warn('club sections', e));
    getJSON('data/candidates.json', 20000).then((d) => {
      S.candidates = d || null;
      renderCandidates();
    }).catch((e) => console.warn('candidates', e));
    getJSON('data/touches.json', 20000).then((d) => {
      S.touches = (d && d.players) || null;
      renderPlayerTable();
    }).catch((e) => console.warn('touches', e));
    getJSON('data/clubs.json', 20000).then((d) => {
      S.clubs = d || null;
      renderClubs();
    }).catch((e) => console.warn('clubs', e));
    getJSON('data/club-matches.json', 20000).then((cm) => {
      S.clubMatches = (cm && cm.rows) || null;
      buildOwnStrength();
      initClubPeriod();
      renderClubs();
    }).catch((e) => console.warn('club matches', e));
    getJSON('data/player-matches.json', 30000).then((pm) => {
      S.pm = pm || null;
      initPeriodControls();
      renderPlayerTable();
      renderClubs();
    }).catch((e) => console.warn('player matches', e));
    getJSON('data/history.json', 20000).then((h) => {
      S.history = h;
      S.history.maxGw = h.maxGw || histMaxGw();
      initPeriodControls();
    }).catch((e) => console.warn('history', e));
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
    bindMatchUI();
    renderMatchStrip();
    renderCandidates();
    ensureLivePoller();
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
    { k: t('stat_deadline'), v: next ? fmtRel(next.deadline) : '—', s: next ? fmtDate(next.deadline) : '', id: 'stat-deadline' },
    { k: t('stat_players'), v: fmtN(S.players.length), s: m.season ? m.season : '' },
    { k: t('stat_top'), v: top ? fmtN(top.pts) : '—', s: top ? top.n + ' · ' + (S.teamMap[top.t] ? S.teamMap[top.t].short : '') : '' },
  ];
  $('#stat-strip').innerHTML = cards.map((c) => `
    <div class="stat${c.accent ? ' accent' : ''}">
      <span class="k">${esc(c.k)}</span>
      <span class="v"${c.id ? ` id="${c.id}"` : ''}>${esc(c.v)}</span>
      ${c.s ? `<span class="s">${esc(c.s)}</span>` : ''}
    </div>`).join('');
}

function startDeadline() {
  if (S.deadlineTimer) clearInterval(S.deadlineTimer);
  const paint = () => {
    const next = ((S.meta && S.meta.events) || []).find((e) => e.is_next) || ((S.meta && S.meta.events) || []).find((e) => new Date(e.deadline) > new Date());
    const el = $('#stat-deadline');
    if (!next || !el) return;
    el.textContent = fmtRel(next.deadline);
  };
  paint();
  S.deadlineTimer = setInterval(paint, 30000);
}

/* Pull the published data again and repaint. Nothing is cleared first: the old
   numbers stay on screen until the new ones are ready, so a refresh can never
   leave an empty table, and a failed pull leaves the page exactly as it was. */
async function refreshData(button, showSpinner) {
  if (S.refreshing) return;
  S.refreshing = true;
  if (button && showSpinner) button.classList.add('is-busy');
  try {
    const bust = '?v=' + Date.now();
    const [meta, players, teams, fixtures] = await Promise.all([
      getJSON('data/meta.json' + bust), getJSON('data/players.json' + bust),
      getJSON('data/teams.json' + bust), getJSON('data/fixtures.json' + bust),
    ]);
    S.meta = meta; S.players = players; S.teams = teams; S.fixtures = fixtures;
    S.teamMap = {}; teams.forEach((tm) => (S.teamMap[tm.id] = tm));
    S.byId = {}; players.forEach((p) => (S.byId[p.id] = p));
    S.byTeam = buildTeamFixtures(fixtures);
    S.lastFetch = Date.now();
    renderStats(); renderPlayerTable(); renderClubs(); renderUpdated(); startDeadline();
    updateStamp();
  } catch (e) {
    console.warn('refresh failed', e);
  }
  if (button && showSpinner) button.classList.remove('is-busy');
  S.refreshing = false;
}

function updateStamp() {
  const el = $('#refresh-stamp');
  if (!el) return;
  const at = S.lastFetch || (S.meta && S.meta.generated_at ? new Date(S.meta.generated_at).getTime() : null);
  if (!at) { el.textContent = ''; return; }
  const secs = Math.max(0, Math.round((Date.now() - at) / 1000));
  let text;
  if (secs < 60) text = `${secs} ${secs === 1 ? t('sec_short') : t('secs_short')}`;
  else {
    const mins = Math.round(secs / 60);
    text = `${mins} ${mins === 1 ? t('min_short') : t('mins_short')}`;
  }
  el.textContent = t('refreshed_ago', { t: text });
}

function renderUpdated() {
  const el = $('#updated');
  const at = S.meta && S.meta.generated_at;
  if (el) el.textContent = at ? t('updated', { t: fmtDate(at) }) : t('never');

  // A stale cycle must be visible on the page, not only in the footer.
  const banner = $('#stale-banner');
  if (!banner) return;
  // The data is only behind when a match has actually been played since it was
  // built: a quiet morning with no fixtures is not a stale site. A finished
  // match needs about two and a half hours to settle, so that is the mark.
  const now = Date.now();
  const dataTime = at ? new Date(at).getTime() : 0;
  let newestKo = 0;
  (S.fixtures || []).forEach((f) => {
    const ko = Date.parse(f.ko);
    if (!Number.isNaN(ko) && ko + 2.5 * 3600 * 1000 < now && ko > newestKo) newestKo = ko;
  });
  const behind = newestKo > 0 && dataTime < newestKo;
  const failed = Boolean(S.meta && S.meta.stale);
  if (failed) {
    banner.hidden = false;
    banner.className = 'stale-banner is-bad';
    banner.textContent = t('stale_failed', { t: at ? fmtDate(at) : t('never') });
  } else if (behind) {
    banner.hidden = false;
    banner.className = 'stale-banner';
    banner.textContent = t('stale_old', { t: at ? fmtDate(at) : t('never') });
  } else {
    banner.hidden = true;
  }
}

/* ------------------------------------------------------- period stats */
/* data/history.json holds one row per player per match, so the period,
   home/away and per-90 filters all come from the same feed. Season totals
   from it match data/players.json exactly. */

const HIDX = {};
/* Every table number comes from one row per player per match
   (data/player-matches.json). Nothing reads a stored season total, so the
   period, venue and per-90 filters recompute the same columns from the same
   rows instead of switching between different sources. */
const PM_COLS = ['gw', 'fixture', 'home', 'opp', 'min', 'pts', 'g', 'a', 'xg', 'xa', 'xgi', 'bon', 'bps',
  'sv', 'cs', 'gc', 'dc', 'st', 'yc', 'rc', 'sh', 'ibox', 'tb'];

function pmCols() {
  return (S.pm && S.pm.columns) || PM_COLS;
}

function pmIndex() {
  const cols = pmCols();
  const map = {};
  cols.forEach((c, i) => { map[c] = i; });
  return map;
}

function histMaxGw() {
  if (S.pm && S.pm.max_gw) return S.pm.max_gw;
  let max = 0;
  const idx = pmIndex();
  Object.keys((S.pm && S.pm.players) || {}).forEach((id) => {
    ((S.pm.players[id]) || []).forEach((r) => { const gw = r[idx.gw] || 0; if (gw > max) max = gw; });
  });
  return max;
}

function periodRows(id) {
  if (!S.pm || !S.pm.players) return null;
  const rows = S.pm.players[id];
  if (!rows) return null;
  const idx = pmIndex();
  const f = S.filters;
  const maxGw = histMaxGw();
  const from = f.period === 'all' ? 0 : Math.max(1, maxGw - Number(f.period) + 1);
  return rows.filter((r) => {
    if (from && (r[idx.gw] || 0) < from) return false;
    if (f.venue !== 'all') {
      const home = r[idx.home] === 1;
      if (f.venue === 'home' && !home) return false;
      if (f.venue === 'away' && home) return false;
    }
    return true;
  });
}

function statOf(p) {
  const rows = periodRows(p.id);
  if (!rows) return null;
  const idx = pmIndex();
  const has = (k) => idx[k] != null;
  const sum = (k) => (has(k) ? rows.reduce((a, r) => a + (Number(r[idx[k]]) || 0), 0) : null);
  const minutes = sum('min') || 0;
  const matches = rows.filter((r) => (Number(r[idx.min]) || 0) > 0).length;
  const factor = S.filters.per90 ? (minutes > 0 ? 90 / minutes : 0) : 1;
  const sc = (v) => (v == null ? null : v * factor);
  const pts = sum('pts') || 0;
  return {
    matches,
    min: minutes,
    pts: sc(pts),
    ppg: matches ? pts / matches : 0,
    g: sc(sum('g')),
    a: sc(sum('a')),
    xg: sc(sum('xg')),
    xa: sc(sum('xa')),
    xgi: sc(sum('xgi')),
    bon: sc(sum('bon')),
    bps: sc(sum('bps')),
    sv: sc(sum('sv')),
    cs: sc(sum('cs')),
    gc: sc(sum('gc')),
    dc: sc(sum('dc')),
    yc: sc(sum('yc')),
    rc: sc(sum('rc')),
    shots: sc(sum('sh')),
    ibox: sc(sum('ibox')),
    tb: sc(sum('tb')),
    sot: sc(sum('sot')),
    chances_created: sc(sum('ch')),
    big_created: sc(sum('bcc')),
    big_missed: sc(sum('bcm')),
    npxg: sc(sum('npxg')),
    sp_goals: sc(sum('spg')),
  };
}

function initPeriodControls() {
  const season = $('#season-filter');
  if (season) {
    const label = (S.meta && S.meta.season) || '2026/27';
    season.innerHTML = `<option value="current">${esc(label)}</option>`;
  }
  const refresh = $('#refresh-btn');
  if (refresh) refresh.addEventListener('click', () => refreshData(refresh, true));

  // the page keeps itself current without anyone pressing anything
  if (!S.autoTimer) S.autoTimer = setInterval(() => refreshData(refresh, false), 5 * 60 * 1000);
  updateStamp();
  if (!S.stampTimer) S.stampTimer = setInterval(updateStamp, 5000);

  const sel = $('#period-filter');
  if (!sel || !S.history) return;
  const max = S.history.maxGw || 0;
  const opts = [`<option value="all">${esc(t('p_all'))}</option>`];
  for (let n = 1; n <= Math.min(max, 11); n++) opts.push(`<option value="${n}">${esc(n === 1 ? t('p_1') : t('p_n', { n }))}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = String(S.filters.period);

  const venue = $('#venue-seg');
  if (venue) venue.innerHTML = [['all', t('all')], ['home', t('venue_home')], ['away', t('venue_away')]]
    .map(([k, label]) => `<button type="button" data-venue="${k}" class="${S.filters.venue === k ? 'is-active' : ''}">${esc(label)}</button>`).join('');

  const side = $('#side-seg');
  if (side) side.innerHTML = [['all', t('all')], ['att', t('side_att')], ['def', t('side_def')]]
    .map(([k, label]) => `<button type="button" data-side="${k}" class="${S.filters.side === k ? 'is-active' : ''}">${esc(label)}</button>`).join('');

  const paint = () => {
    const per = $('#per90-btn'); const played = $('#played-btn');
    if (per) { per.classList.toggle('is-on', S.filters.per90); per.setAttribute('aria-pressed', String(S.filters.per90)); }
    if (played) { played.classList.toggle('is-on', S.filters.playedOnly); played.setAttribute('aria-pressed', String(S.filters.playedOnly)); }
  };
  paint();

  // boot() calls this once per data file that lands, so the listeners below are
  // attached on the first pass only. Attaching them twice made every click flip
  // the filter on and straight back off, which is why لكل 90 looked dead.
  if (S.periodBound) return;
  S.periodBound = true;

  sel.addEventListener('change', (e) => { S.filters.period = e.target.value; renderPlayerTable(); });
  if (venue) venue.addEventListener('click', (e) => {
    const b = e.target.closest('[data-venue]'); if (!b) return;
    S.filters.venue = b.dataset.venue;
    $$('[data-venue]', venue).forEach((x) => x.classList.toggle('is-active', x.dataset.venue === S.filters.venue));
    renderPlayerTable();
  });
  if (side) side.addEventListener('click', (e) => {
    const b = e.target.closest('[data-side]'); if (!b) return;
    S.filters.side = b.dataset.side;
    $$('[data-side]', side).forEach((x) => x.classList.toggle('is-active', x.dataset.side === S.filters.side));
    renderPlayerTable();
  });
  const per = $('#per90-btn');
  if (per) per.addEventListener('click', () => { S.filters.per90 = !S.filters.per90; paint(); renderPlayerTable(); });
  const played = $('#played-btn');
  if (played) played.addEventListener('click', () => { S.filters.playedOnly = !S.filters.playedOnly; paint(); renderPlayerTable(); });
}

/* --------------------------------------------------------------- players */
/* Column order follows his table: points, price, ownership and minutes stay
   pinned in all three views; the rest swap with the all / attack / defence
   toggle. `src: 'pl'` columns come from the Premier League feed and are season
   totals only, so they are dropped when a period or venue filter is active. */
const COLS = [
  { key: 'name', label: 'player', cls: 'p-cell', sortable: true, group: 'base', pin: true },
  { key: 'pts', label: 'pts', sortable: true, group: 'base', fmt: 'f1', pin: true },
  { key: 'c', label: 'price', sortable: true, group: 'base', fmt: 'price', pin: true },
  { key: 'own', label: 'own', sortable: true, group: 'base', fmt: 'pct', pin: true, hide: 'hide-sm' },
  { key: 'min', label: 'min', sortable: true, group: 'base', fmt: 'n', pin: true, hide: 'hide-sm' },
  { key: 'g', label: 'goals', sortable: true, group: 'att', fmt: 'n' },
  { key: 'sp_goals', label: 'sp_goals', sortable: true, group: 'att', fmt: 'n' },
  { key: 'xg', label: 'xg', sortable: true, group: 'att', fmt: 'f2' },
  { key: 'npxg', label: 'npxg', sortable: true, group: 'att', fmt: 'f2' },
  { key: 'xgi', label: 'xgi', sortable: true, group: 'att', fmt: 'f2' },
  { key: 'shots', label: 'shots', sortable: true, group: 'att', fmt: 'n' },
  { key: 'sot', label: 'sot', sortable: true, group: 'att', fmt: 'n' },
  { key: 'ibox', label: 'ibox', sortable: true, group: 'att', fmt: 'n' },
  { key: 'chances_created', label: 'chances_created', sortable: true, group: 'att', fmt: 'n' },
  { key: 'bcc_season', label: 'big_created_season', sortable: true, group: 'att', fmt: 'n', season: true },
  { key: 'bcm_season', label: 'big_missed_season', sortable: true, group: 'att', fmt: 'n', season: true },
  { key: 'xa', label: 'xa', sortable: true, group: 'att', fmt: 'f2' },
  { key: 'tb', label: 'touches_box', sortable: true, group: 'att', fmt: 'n' },
  { key: 'dc', label: 'def_contrib', sortable: true, group: 'def', fmt: 'n' },
  { key: 'sv', label: 'saves', sortable: true, group: 'def', fmt: 'n' },
];

/* Which columns show depends on the all / attack / defence toggle; the pinned
   ones show in every view. */
function visibleCols() {
  const side = S.filters.side;
  return COLS.filter((c) => c.pin || side === 'all' || c.group === side);
}

function plStat(p, key) {
  const rec = S.plPlayers && p.code != null ? S.plPlayers[String(p.code)] : null;
  return rec && rec[key] != null ? rec[key] : null;
}

/* Shot-map columns are keyed by FPL element id: shots, shots on target, shots
   inside the box, xG, xGOT, npxG, goals, set-piece goals, penalty goals. */
function smStat(p, key) {
  const rec = S.shotmap && p.id != null ? S.shotmap[String(p.id)] : null;
  return rec && rec[key] != null ? rec[key] : null;
}

/* Touches inside the opposition box, summed per player from every FotMob match. */
function tbStat(p) {
  const rec = S.touches && p.id != null ? S.touches[String(p.id)] : null;
  return rec == null ? null : rec;
}

/* One accessor for both the table and the sort, so a column never sorts on a
   different number from the one it shows. */
function colValue(p, c, st) {
  if (c.key === 'name' || c.key === 'c' || c.key === 'own') return p[c.key];
  // season-only figures are never scaled by the per-90 factor: dividing a season
  // total by a filtered minutes count would invent a number
  if (c.season) {
    const bc = S.bigChances && S.bigChances[p.id];
    if (!bc) return null;
    return c.key === 'bcc_season' ? bc.bcc : bc.bcm;
  }
  if (st && st[c.key] != null) return st[c.key];
  return p[c.key];
}

function renderPlayerHead() {
  $('#phead').innerHTML = visibleCols().map((c) => {
    const active = S.sort.key === c.key;
    return `<th class="${c.cls || ''} ${c.pin ? 'pinned' : ''} ${c.hide || ''} ${c.sortable ? 'sortable' : ''} ${active ? 'is-sorted' : ''}" data-sort="${c.key}">${esc(t(c.label))}<svg class="arrow" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">${active ? (S.sort.dir > 0 ? '<path d="M6 2.2 9.4 7H2.6z" fill="currentColor"/>' : '<path d="M6 9.8 2.6 5h6.8z" fill="currentColor"/>') : '<path d="M3.6 4.6 6 2.2l2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.6 7.4 6 9.8l2.4-2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'}</svg></th>`;
  }).join('') + '<th class="pin-spacer" aria-hidden="true"></th>';
}

function fmtCell(kind, v) {
  if (v == null || v === '' || (typeof v === 'number' && isNaN(v))) return '—';
  if (kind === 'price') return fmtPrice(v);
  if (kind === 'f0') return fmtN(v);
  if (kind === 'f1') return fmt1(v);
  if (kind === 'f2') return fmt2(v);
  if (kind === 'pct') return fmt1(v) + '%';
  return fmtN(v);
}

/* A per-90 rate off one minute of football is arithmetic without meaning, so
   the per-90 view only ranks players who have played at least this much in the
   window on screen. Season totals still show everyone. */
const PER90_MIN_MINUTES = 450;

function applyFilters() {
  const f = S.filters;
  S.per90Dropped = 0;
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
    if (f.playedOnly) {
      const st = statOf(p);
      if (!st || st.matches === 0) return false;
    }
    if (f.per90) {
      const st = statOf(p);
      if (!st || (st.min || 0) < PER90_MIN_MINUTES) { S.per90Dropped += 1; return false; }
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
  const periodActive = f.period !== 'all' || f.venue !== 'all' || f.per90 || f.playedOnly;
  const val = (p) => {
    if (key === 'name') return p.n.toLowerCase();
    if (key === 'fdr') {
      const fx = nextFixtures(p.t, 5);
      return fx.length ? fx.reduce((s, x) => s + fdrOf(x.opp), 0) / fx.length : 9;
    }
    const col = COLS.find((c) => c.key === key);
    const v = col ? colValue(p, col, statOf(p)) : p[key];
    return v == null || v === '' ? -999 : Number(v);
  };
  S.view.sort((a, b) => {
    const va = val(a), vb = val(b);
    if (typeof va === 'string') return va.localeCompare(vb) * dir;
    if (va === vb) return b.pts - a.pts;
    return (va - vb) * dir;
  });
}

/* The sticky table header has to clear the sticky topbar, and the last column
   needs to scroll clear of the floating player column. Both depend on sizes the
   CSS cannot know, so measure them once per render and on resize. */
function syncTableVars() {
  const bar = document.querySelector('.topbar');
  if (bar) document.documentElement.style.setProperty('--topbar-h', bar.offsetHeight + 'px');
  // The floating player/club column covers the end of the row. The spacer has to be
  // exactly as wide as the space left over once the pin and the last column are on
  // screen, otherwise the last column either hides under the pin or wastes the width.
  const measure = (wrapSel, cellSel, rowSel, prop) => {
    const wrap = document.querySelector(wrapSel);
    const cell = document.querySelector(cellSel);
    const row = document.querySelector(rowSel);
    if (!wrap || !cell || !row) return;
    const cells = [...row.children];
    const last = cells[cells.length - 2];
    const lastW = last ? last.getBoundingClientRect().width : 60;
    const spacer = Math.max(0, Math.round(wrap.clientWidth - cell.offsetWidth - lastW - 4));
    document.documentElement.style.setProperty(prop, spacer + 'px');
  };
  measure('#view-players .table-wrap', '#pbody td.p-cell', '#pbody tr', '--pin-w');
  measure('#view-clubs .table-wrap', '#cbody td.p-cell', '#cbody tr', '--pin-w-clubs');
}
window.addEventListener('resize', () => requestAnimationFrame(syncTableVars));

function renderPlayerTable() {
  if (!S.ready) return;
  applyFilters();
  renderPlayerHead();
  const periodActive = S.filters.period !== 'all' || S.filters.venue !== 'all' || S.filters.per90 || S.filters.playedOnly;
  const cols = visibleCols();
  const rows = S.view.map((p) => {
    const st = statOf(p);
    const team = S.teamMap[p.t];
    const fx = nextFixtures(p.t, 5);
    const chips = fx.length
      ? fx.map((f) => `<i class="${diffClass(fdrOf(f.opp))}" title="${esc((S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?') + ' ' + (f.home ? '(H)' : '(A)') + ' · ' + t('gw') + ' ' + f.e)}">${fdrOf(f.opp)}</i>`).join('')
      : '<i class="blank">–</i>';
    const dots = fx.length
      ? `<span class="mini-fdr">${fx.map((f) => `<i class="${diffClass(fdrOf(f.opp))}" title="${esc((S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?') + ' ' + (f.home ? '(H)' : '(A)'))}"></i>`).join('')}</span>`
      : '';
    const cells = cols.map((c) => {
      if (c.key === 'name') {
        return `<td class="p-cell pinned">
        <div class="p-row">
          <span class="p-photo-wrap">
            <span class="p-photo-ph">${esc((p.n || '?').slice(0, 1))}</span>
            <img class="p-shirt-inline" src="${team && team.code ? SHIRT(team.code, p.p) : PHOTO(p.code)}" alt="" loading="lazy" onerror="this.style.display='none'" />
          </span>
          <div class="p-txt">
            <span class="p-name">${esc(p.n)}</span>
            <span class="p-sub"><span class="pos pos-${p.p}">${esc(posLabel(p.p))}</span><span class="team-short">${esc(team ? team.short : '')}</span>${team && team.code ? `<img class="p-crest" src="${BADGE(team.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : ''}</span>
          </div>
        </div>
      </td>`;
      }
      const pinCls = c.pin ? ' pinned' : '';
      if (c.photo) return `<td class="p-photo"><img src="${team && team.code ? SHIRT(team.code) : PHOTO(p.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" /></td>`;
      const hideCls = c.hide ? ' ' + c.hide : '';
      if (c.key === 'c') return `<td class="num${pinCls}${hideCls}">${fmtPrice(p.c)}</td>`;
      if (c.key === 'own') return `<td class="num dim${pinCls}${hideCls}">${fmt1(p.own)}%</td>`;
      let raw;
      if (c.src === 'pl') raw = plStat(p, c.key);
      else if (c.src === 'sm') raw = smStat(p, c.key);
      else if (c.src === 'tb') raw = tbStat(p);
      else raw = st && st[c.key] != null ? st[c.key] : colValue(p, c, st);
      const body = fmtCell(c.fmt, raw);
      const cls = `num${c.key === 'pts' ? '' : ' dim'}${pinCls}${c.hide ? ' ' + c.hide : ''}`;
      return `<td class="${cls}">${body}</td>`;
    }).join('');
    return `<tr data-id="${p.id}">${cells}<td class="pin-spacer" aria-hidden="true"></td></tr>`;
  });
  $('#pbody').innerHTML = rows.join('');
  requestAnimationFrame(syncTableVars);
  const count = $('#player-count');
  if (count) count.textContent = t('count_results', { n: fmtN(S.view.length) });
  const note = $('#per90-note');
  if (note) {
    note.hidden = !S.filters.per90;
    note.textContent = S.filters.per90
      ? t('per90_note', { m: fmtN(PER90_MIN_MINUTES), n: fmtN(S.per90Dropped || 0) })
      : '';
  }
  const state = $('#players-state');
  if (state) {
    const empty = S.view.length === 0;
    state.hidden = !empty;
    state.className = 'state';
    state.textContent = empty ? t('no_results') : '';
  }
}

/* ---------------------------------------------------------------- clubs */
/* The clubs tab mirrors the players tab: same card, same table shape, same
   sortable headers, same all / attack / defence toggle. Only the statistics
   differ, because a club's numbers are about what it creates and what it
   concedes rather than what one player did. */
const CLUB_COLS = [
  { key: 'name', label: 'club', cls: 'p-cell', sortable: true, group: 'base', pin: true },
  { key: 'pts', label: 'points', sortable: true, group: 'base', pin: true },
  { key: 'played', label: 'played', sortable: true, group: 'base', pin: true, hide: 'hide-sm' },
  { key: 'goals', label: 'goals', sortable: true, group: 'att', fmt: 'n' },
  { key: 'xg', label: 'xg', sortable: true, group: 'att', fmt: 'f1' },
  { key: 'shots', label: 'shots', sortable: true, group: 'att', fmt: 'n' },
  { key: 'sot', label: 'sot', sortable: true, group: 'att', fmt: 'n' },
  { key: 'ibox', label: 'ibox', sortable: true, group: 'att', fmt: 'n' },
  { key: 'chances', label: 'chances_created', sortable: true, group: 'att', fmt: 'n' },
  { key: 'atk', label: 'atk_strength', sortable: true, group: 'att', fmt: 'n' },
  { key: 'gc', label: 'gc', sortable: true, group: 'def', fmt: 'n' },
  { key: 'sp_gc', label: 'sp_conceded', sortable: true, group: 'def', fmt: 'n' },
  { key: 'pen_against', label: 'pen_against', sortable: true, group: 'def', fmt: 'n' },
  { key: 'pen_for', label: 'pen_goals_for', sortable: true, group: 'att', fmt: 'n' },
  { key: 'xgc', label: 'xgc', sortable: true, group: 'def', fmt: 'f1' },
  { key: 'shots_faced', label: 'shots_faced', sortable: true, group: 'def', fmt: 'n' },
  { key: 'ibox_faced', label: 'ibox_faced', sortable: true, group: 'def', fmt: 'n' },
  { key: 'chances_faced', label: 'chances_faced', sortable: true, group: 'def', fmt: 'n' },
  { key: 'big_faced', label: 'big_faced', sortable: true, group: 'def', fmt: 'n' },
  { key: 'touches_faced', label: 'touches_faced', sortable: true, group: 'def', fmt: 'n' },
  { key: 'ppda', label: 'ppda', sortable: true, group: 'def', fmt: 'f2' },
  { key: 'def', label: 'def_strength', sortable: true, group: 'def', fmt: 'n' },
];

function clubCols() {
  return CLUB_COLS.filter((c) => c.pin || S.clubSide === 'all' || c.group === S.clubSide);
}

/* The clubs table, computed the same way as the players table: every column is
   an aggregate over the club's own per-match rows, filtered by the gameweek
   window and the venue. Strength indices are rebuilt for whatever set is on
   screen, against the average of that same set, so 50 is always the average of
   the numbers you are looking at. */
function clubPeriodOptions() {
  const sel = $('#club-period-filter');
  if (!sel) return;
  const rows = S.clubMatches || [];
  const maxGw = rows.reduce((m, r) => Math.max(m, r.gw || 0), 0);
  const opts = [['all', t('p_all')], ['1', 'آخر جولة'], ['2', 'آخر جولتين'], ['3', 'آخر 3 جولات'], ['4', 'آخر 4 جولات'], ['5', 'آخر 5 جولات']];
  sel.innerHTML = opts.map(([v, label]) => `<option value="${v}"${(S.clubPeriod || 'all') === v ? ' selected' : ''}>${esc(v === 'all' ? label : label)}</option>`).join('');
  sel.title = `${maxGw}`;
}

function initClubPeriod() {
  clubPeriodOptions();
  const sel = $('#club-period-filter');
  if (sel && !sel.dataset.bound) {
    sel.dataset.bound = '1';
    sel.addEventListener('change', () => { S.clubPeriod = sel.value; renderClubs(); });
  }
}

/* ------------------------------------------------------- fixture difficulty */
/* Our own difficulty rating, not FPL's: the opponent's rolling six-gameweek
   strength on the same 0-100 scale the tables use, cut into five bands. */
function buildOwnStrength() {
  const rows = S.clubMatches || [];
  if (!rows.length) { S.ownStrength = {}; return; }
  const maxGw = rows.reduce((m, r) => Math.max(m, r.gw || 0), 0);
  const from = Math.max(1, maxGw - 5);
  const agg = new Map();
  for (const r of rows) {
    if ((r.gw || 0) < from) continue;
    const a = agg.get(r.t) || { id: r.t, played: 0, xg: 0, xgc: 0, xgN: 0, xgcN: 0 };
    a.played += 1;
    if (r.xg != null) { a.xg += Number(r.xg) || 0; a.xgN += 1; }
    if (r.xgc != null) { a.xgc += Number(r.xgc) || 0; a.xgcN += 1; }
    agg.set(r.t, a);
  }
  const list = [...agg.values()];
  const mean = (k, n) => {
    const v = list.filter((a) => a[n] > 0).map((a) => a[k] / a[n]);
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
  };
  const avgFor = mean('xg', 'xgN');
  const avgAgainst = mean('xgc', 'xgcN');
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const out = {};
  list.forEach((a) => {
    const atk = a.xgN && avgFor > 0 ? clamp(50 * (a.xg / a.xgN) / avgFor) : null;
    const def = a.xgcN ? (a.xgc > 0 ? (avgAgainst > 0 ? clamp(50 * avgAgainst / (a.xgc / a.xgcN)) : null) : 100) : null;
    out[a.id] = (atk == null || def == null) ? null : Math.round((atk + def) / 2);
  });
  S.ownStrength = out;
}

function fdrOf(oppId) {
  const v = S.ownStrength ? S.ownStrength[oppId] : null;
  if (v == null) return 3;
  if (v >= 70) return 5;
  if (v >= 58) return 4;
  if (v >= 45) return 3;
  if (v >= 33) return 2;
  return 1;
}

function clubAgg() {
  const rows = S.clubMatches || [];
  const maxGw = rows.reduce((m, r) => Math.max(m, r.gw || 0), 0);
  const from = (!S.clubPeriod || S.clubPeriod === 'all') ? 0 : Math.max(1, maxGw - Number(S.clubPeriod) + 1);
  const venue = S.clubVenue || 'all';
  const kept = rows.filter((r) => {
    if (from && (r.gw || 0) < from) return false;
    if (venue === 'H' && r.home !== 1) return false;
    if (venue === 'A' && r.home !== 0) return false;
    return true;
  });
  const byClub = new Map();
  for (const r of kept) {
    const a = byClub.get(r.t) || { id: r.t, played: 0, pts: 0, goals: 0, gc: 0, xg: 0, xgc: 0, shots: 0, sot: 0, ibox: 0, chances: 0, shots_faced: 0, ibox_faced: 0, chances_faced: 0, big_faced: 0, touches_faced: 0, sp_gc: 0, pen_for: 0, pen_against: 0, spN: 0, penN: 0, xgN: 0, xgcN: 0, ppdaSum: 0, ppdaN: 0 };
    a.played += 1;
    a.pts += Number(r.pts) || 0;
    a.goals += Number(r.goals) || 0;
    a.gc += Number(r.goals_conceded) || 0;
    if (r.xg != null) { a.xg += Number(r.xg) || 0; a.xgN += 1; }
    if (r.xgc != null) { a.xgc += Number(r.xgc) || 0; a.xgcN += 1; }
    a.shots += Number(r.total_scoring_att) || 0;
    a.sot += Number(r.ontarget_scoring_att) || 0;
    a.ibox += Number(r.attempts_ibox) || 0;
    a.chances += Number(r.total_att_assist) || 0;
    a.shots_faced += Number(r.att_conceded) || 0;
    a.ibox_faced += Number(r.attempts_conceded_ibox) || 0;
    a.chances_faced += Number(r.chances_faced) || 0;
    a.big_faced += Number(r.big_faced) || 0;
    a.touches_faced += Number(r.touches_faced) || 0;
    if (r.sp_conceded != null) { a.sp_gc += Number(r.sp_conceded) || 0; a.spN += 1; }
    if (r.pen_for != null) { a.pen_for += Number(r.pen_for) || 0; a.pen_against += Number(r.pen_against) || 0; a.penN += 1; }
    if (r.ppda != null) { a.ppdaSum += Number(r.ppda); a.ppdaN += 1; }
    byClub.set(r.t, a);
  }
  const list = [...byClub.values()];
  // league average for and against over exactly the rows on screen
  // a match whose xG never arrived is left out of the average instead of
  // counting as a clean sheet
  const avg = (k, n) => {
    const vals = list.filter((a) => a[n] > 0).map((a) => a[k] / a[n]);
    return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
  };
  const avgFor = avg('xg', 'xgN');
  const avgAgainst = avg('xgc', 'xgcN');
  list.forEach((a) => {
    const tm = S.teamMap[a.id] || {};
    a.name = tm.name || '';
    a.short = tm.short || '';
    a.ppda = a.ppdaN ? +(a.ppdaSum / a.ppdaN).toFixed(2) : null;
    a.xg = +a.xg.toFixed(2);
    a.xgc = +a.xgc.toFixed(2);
    // 0-100 with 50 the average of the set on screen. A club that conceded
    // nothing in the window sits at the top of the scale instead of dividing by
    // zero, and nothing is allowed past 100.
    const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
    a.atk = a.xgN && avgFor > 0 ? clamp(50 * (a.xg / a.xgN) / avgFor) : null;
    a.def = a.xgcN ? (a.xgc > 0 ? (avgAgainst > 0 ? clamp(50 * avgAgainst / (a.xgc / a.xgcN)) : null) : 100) : null;
    // no set-piece or penalty rows yet means "—", never a zero
    if (!a.spN) a.sp_gc = null;
    if (!a.penN) { a.pen_for = null; a.pen_against = null; }
    delete a.ppdaSum; delete a.ppdaN;
  });
  list.sort((x, y) => y.pts - x.pts || y.goals - x.goals);
  list.forEach((a, i) => { a.pos = i + 1; });
  return list;
}

function renderClubsTable() {
  if (!S.ready) return;
  const rowsData = S.clubMatches ? clubAgg() : (S.clubs ? Object.values(S.clubs.teams) : []);
  const q = (S.clubQuery || '').trim().toLowerCase();
  const list = rowsData.filter((r) => !q || r.name.toLowerCase().includes(q) || (r.short || '').toLowerCase().includes(q));
  const key = S.clubSort.key, dir = S.clubSort.dir;
  list.sort((a, b) => {
    const va = a[key], vb = b[key];
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'string') return va.localeCompare(vb) * dir;
    if (va === vb) return b.pts - a.pts;
    return (va - vb) * dir;
  });

  const cols = clubCols();
  $('#chead').innerHTML = cols.map((c) => {
    const active = S.clubSort.key === c.key;
    return `<th class="${c.cls || ''} ${c.sortable ? 'sortable' : ''} ${c.hide || ''} ${active ? 'is-sorted' : ''}" data-csort="${c.key}">${esc(t(c.label))}<svg class="arrow" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">${active ? (dir > 0 ? '<path d="M6 2.2 9.4 7H2.6z" fill="currentColor"/>' : '<path d="M6 9.8 2.6 5h6.8z" fill="currentColor"/>') : '<path d="M3.6 4.6 6 2.2l2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.6 7.4 6 9.8l2.4-2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'}</svg></th>`;
  }).join('') + '<th class="pin-spacer" aria-hidden="true"></th>';

  $('#cbody').innerHTML = list.map((r) => {
    const tm = S.teamMap[r.id];
    const badge = tm ? BADGE(tm.code) : '';
    const cells = cols.map((c) => {
      if (c.key === 'name') {
        return `<td class="p-cell pinned">
          <div class="p-row">
            <img class="club-badge-inline" src="${badge}" alt="" loading="lazy" onerror="this.style.display='none'" />
            <div class="p-txt"><span class="p-name">${esc(r.name)}</span><span class="p-sub"><span class="pos">${r.pos}</span><span class="team-short">${esc(r.short)}</span></span></div>
          </div></td>`;
      }
      const v = r[c.key];
      const body = c.fmt === 'f1' ? fmt1(v) : c.fmt === 'f2' ? fmt2(v) : fmtN(v);
      // the two strength columns carry his colour scale: strong is teal-green,
      // middling is cyan, weak is near-black, so the row reads at a glance
      if (c.key === 'atk' || c.key === 'def') {
        // his scale: 50 is league average, strong reads mint green, above average
        // cyan, below average near-black, and the number is plain text on the row
        const tone = v == null ? 'st-lo' : v >= 85 ? 'st-hi' : v >= 50 ? 'st-mid' : 'st-lo';
        return `<td class="num st ${tone} ${c.hide || ''}">${body}</td>`;
      }
      return `<td class="num${c.key === 'pts' ? '' : ' dim'} ${c.hide || ''}">${c.key === 'pts' ? `<b>${body}</b>` : body}</td>`;
    }).join('');
    return `<tr data-club="${r.id}">${cells}<td class="pin-spacer" aria-hidden="true"></td></tr>`;
  }).join('');

  const count = $('#club-count');
  if (count) count.textContent = t('count_results', { n: fmtN(list.length) });
  requestAnimationFrame(syncTableVars);
}

function renderClubs() {
  if (!S.ready) return;
  renderClubsTable();

  // venue capsule: clubs whose next fixture is home or away
  const venueSeg = $('#club-venue-seg');
  if (venueSeg) {
    if (!S.clubVenue) S.clubVenue = 'all';
    venueSeg.innerHTML = [['all', t('all')], ['H', t('venue_home')], ['A', t('venue_away')]].map(([k, label]) =>
      `<button class="${S.clubVenue === k ? 'is-active' : ''}" type="button" data-venue="${k}">${esc(label)}</button>`).join('');
  }
  const venueOf = (id) => {
    const f = nextFixtures(id, 1)[0];
    return f ? (f.home ? 'H' : 'A') : null;
  };
  const teams = S.teams.filter((tm) => S.clubVenue === 'all' || venueOf(tm.id) === S.clubVenue);

  $('#clubs-grid').innerHTML = teams.map((tm) => {
    const fx = nextFixtures(tm.id, 5);
    return `<article class="club-card">
      <div class="club-head">
        <img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
        <div class="ci"><h3>${esc(tm.name)}</h3><span>${esc(t('rank'))} ${tm.pos} · ${tm.pts} ${esc(t('points'))}${fx.length ? ' · ' + esc(t('avg_diff')) + ' ' + fmt1(fx.reduce((s, f) => s + fdrOf(f.opp), 0) / fx.length) : ''}</span></div>
      </div>
      <div class="club-fixtures">
        ${fx.length ? fx.map((f) => `<div class="fx-row">
          <span class="gw">${esc(t('gw'))} ${f.e}</span>
          <span class="opp">${S.teamMap[f.opp] ? `<img class="fx-opp-crest" src="${BADGE(S.teamMap[f.opp].code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : ''}<b>${esc(S.teamMap[f.opp] ? S.teamMap[f.opp].short : '?')}</b><span class="ha">${f.home ? 'H' : 'A'}</span></span>
          <span class="diff ${diffClass(fdrOf(f.opp))}">${fdrOf(f.opp)}</span>
        </div>`).join('') : `<div class="fx-row"><span class="opp muted">${esc(t('no_data'))}</span></div>`}
      </div>
    </article>`;
  }).join('');
}

// --- the three club sections on the clubs tab ------------------------------
function clubSecCard(r, kind) {
  const tm = teamOf(r.id);
  // the band edges come from the spread of the scale itself (data/club-sections.json),
  // so "solid" only appears for the clubs in the top quarter of it
  const bands = (S.clubSections && S.clubSections.bands) || { solid: 63, strong: 58, weak: 44 };
  const reason = kind === 'target' ? t('reason_weak_def')
    : kind === 'avoid' ? (r.oppDef >= bands.solid ? t('reason_solid_def') : t('reason_strong_def'))
      : (r.oppAtk <= bands.weak ? t('reason_weak_atk') : t('reason_cs_chance'));
  const stats = kind === 'clean'
    ? `<div><span>GA · ${esc(r.short)}</span><b>${(Number(r.ga) || 0).toFixed(1)}</b></div><div><span>xGC · ${esc(r.short)}</span><b>${(Number(r.xgc) || 0).toFixed(2)}</b></div>`
    : `<div><span>xGC · ${esc(r.opp)}</span><b>${(Number(r.oppXgc) || 0).toFixed(2)}</b></div><div><span>${esc(t('lbl_def_strength'))} · ${esc(r.opp)}</span><b>${fmtN(r.oppDef)}</b></div>`;
  return `<article class="csc">
    <div class="csc-top">
      <img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <b>${esc(r.short)}</b>
    </div>
    <span class="csc-opp"><img src="${BADGE((teamOf(r.oppId) || {}).code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />vs ${esc(r.opp)} (${esc(r.ha)})</span>
    <span class="csc-reason">${esc(reason)}</span>
    <div class="csc-stats">${stats}</div>
  </article>`;
}

function renderClubSections() {
  if (!S.clubSections) return;
  const win = S.clubSections.window || {};
  const w = win.from && win.to ? (win.to - win.from + 1) : 6;
  const sub = (id, key) => {
    const el = document.querySelector(`[data-i18n="${id}"]`);
    if (el) el.textContent = t(key, { w });
  };
  sub('sec_target_sub', 'sec_target_sub2');
  sub('sec_avoid_sub', 'sec_avoid_sub2');
  sub('sec_clean_sub', 'sec_clean_sub2');
  const fill = (id, list, kind) => {
    const el = $('#' + id);
    if (el) el.innerHTML = (list || []).map((r) => clubSecCard(r, kind)).join('');
  };
  fill('sec-target', S.clubSections.target, 'target');
  fill('sec-avoid', S.clubSections.avoid, 'avoid');
  fill('sec-clean', S.clubSections.clean, 'clean');
}

/* ------------------------------------------------------------- my team */
async function loadEntry(id) {
  const box = $('#entry-result');
  if (!box) return;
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
  if (!box) return;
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
function playerSeason(p) {
  const rows = (S.pm && S.pm.players && S.pm.players[p.id]) || [];
  const idx = pmIndex();
  const sum = (k) => (idx[k] == null ? null : rows.reduce((a, r) => a + (Number(r[idx[k]]) || 0), 0));
  const byGw = new Map();
  rows.forEach((r) => {
    const gw = r[idx.gw] || 0;
    const cur = byGw.get(gw) || { pts: 0, xgi: 0, min: 0 };
    cur.pts += Number(r[idx.pts]) || 0;
    cur.xgi += Number(r[idx.xgi]) || 0;
    cur.min += Number(r[idx.min]) || 0;
    byGw.set(gw, cur);
  });
  return {
    rows,
    tot: {
      min: sum('min'), pts: sum('pts'), g: sum('g'), a: sum('a'), xg: sum('xg'), sh: sum('sh'), sot: sum('sot'),
      ibox: sum('ibox'), xgi: sum('xgi'), xa: sum('xa'), ch: sum('ch'), tb: sum('tb'),
      dc: sum('dc'), sv: sum('sv'), cs: sum('cs'), gc: sum('gc'), bps: sum('bps'), bon: sum('bon'),
      yc: sum('yc'), rc: sum('rc'),
    },
    byGw,
  };
}

/* Two lines on one chart, one scale each: points on the left, xGI on the right. */
function gwChart(byGw) {
  const played = [...byGw.keys()].sort((a, b) => a - b);
  if (!played.length) return '';
  // the axis runs to the newest gameweek that has actually kicked off
  const fixtureGw = (S.fixtures || []).reduce((m, f) => ((f.st || f.fi) ? Math.max(m, f.e || 0) : m), 0);
  const last = Math.max(histMaxGw(), fixtureGw, played[played.length - 1]);
  const gws = [];
  for (let g = 1; g <= last; g += 1) gws.push(g);
  const at = (g) => byGw.get(g) || { pts: 0, xgi: 0, min: 0 };
  const W = 340; const H = 170; const padL = 26; const padR = 30; const padT = 12; const padB = 22;
  const maxPts = Math.max(4, Math.ceil(Math.max(...gws.map((g) => at(g).pts)) / 2) * 2);
  const maxXgi = Math.max(0.5, Math.ceil(Math.max(...gws.map((g) => at(g).xgi)) * 10) / 10);
  const x = (i) => padL + (i * (W - padL - padR)) / Math.max(1, gws.length - 1);
  const yP = (v) => padT + (1 - v / maxPts) * (H - padT - padB);
  const yX = (v) => padT + (1 - v / maxXgi) * (H - padT - padB);
  const path = (get, y) => {
    const pts = gws.map((g, i) => [x(i), y(get(at(g)))]);
    if (pts.length < 3) return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  };
  const ticks = [0, 0.5, 1].map((f) => {
    const v = Math.round(maxPts * f);
    const yv = (maxXgi * f).toFixed(2).replace(/0$/, '');
    return `<line x1="${padL}" y1="${yP(v)}" x2="${W - padR}" y2="${yP(v)}" class="gwc-grid"/>
      <text x="${padL - 6}" y="${yP(v) + 3}" class="gwc-ax gwc-ax-l">${v}</text>
      <text x="${W - padR + 6}" y="${yP(v) + 3}" class="gwc-ax gwc-ax-r">${yv}</text>`;
  }).join('');
  const labels = gws.map((g, i) => (gws.length <= 10 || (g - 1) % 2 === 0 || i === gws.length - 1
    ? `<text x="${x(i)}" y="${H - 6}" class="gwc-ax gwc-ax-x">${g}</text>` : '')).join('');
  return `<div class="shp-chart"><svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="none" role="img">
    ${ticks}
    <path d="${path((r) => r.pts, yP)}" class="gwc-pts" fill="none"/>
    <path d="${path((r) => r.xgi, yX)}" class="gwc-xgi" fill="none"/>
    ${labels}
  </svg></div>
  <div class="shp-legend"><span><i class="lg-xgi"></i>xGI</span><span><i class="lg-pts"></i>${esc(t('points'))}</span></div>`;
}

function openPlayer(id) {
  const p = S.byId[id];
  if (!p) return;
  const tm = S.teamMap[p.t] || {};
  const season = playerSeason(p);
  const n = (v, d = 0) => (v == null ? '—' : Number(v).toFixed(d));
  const nBig = (v) => (v == null ? '—' : Number(v).toLocaleString('en-US'));
  const next = nextFixtures(p.t, 1)[0];
  const nextLine = next
    ? `${esc(t('vs'))} ${esc(S.teamMap[next.opp] ? S.teamMap[next.opp].short : '?')} (${next.home ? 'H' : 'A'}) · ${esc(fmtDate(next.ko, { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))}`
    : esc(t('no_fixture'));
  // tile order follows his reference card exactly, right to left
  const att = [
    [t('pts'), n(season.tot.pts, 1)], [t('minutes'), nBig(season.tot.min)],
    [t('goals'), n(season.tot.g, 1)], ['xG', n(season.tot.xg, 2)],
    [t('shots'), n(season.tot.sh, 1)], ['xGI', n(season.tot.xgi, 2)],
    [t('sot'), n(season.tot.sot, 1)], [t('box_shots'), n(season.tot.ibox, 1)],
    [t('assists'), n(season.tot.a, 1)], ['xA', n(season.tot.xa, 2)],
  ];
  // the only season-only numbers on the site: the Premier League's ranked feed
  // publishes big chances per player for the season, and FotMob has no per-match
  // player split, so these three are labelled as season figures
  const bc = (S.bigChances && S.bigChances[p.id]) || null;
  const tag = ' ' + t('season_tag');
  if (bc && bc.bcs != null && bc.bcm != null) att.push([t('bc_total') + tag, n(bc.bcs + bc.bcm, 1)]);
  att.push([t('card_chances'), n(season.tot.ch, 1)]);
  if (bc) {
    att.push([t('bc_created') + tag, n(bc.bcc, 1)]);
    att.push([t('bc_missed') + tag, n(bc.bcm, 1)]);
  }
  att.push([t('box_touches'), n(season.tot.tb, 1)]);
  const def = [
    [t('def_contrib'), n(season.tot.dc, 1)], [t('saves'), n(season.tot.sv, 1)],
    [t('cs'), n(season.tot.cs, 1)], [t('gc'), n(season.tot.gc, 1)],
    ['BPS', n(season.tot.bps, 1)], [t('bonus'), n(season.tot.bon, 1)],
    [t('cards'), n((season.tot.yc || 0) + (season.tot.rc || 0), 1)],
  ];
  const tiles = (list) => `<div class="shp-tiles">${list.map(([k, v]) => `<div class="shp-tile"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
  const news = p.news ? `<div class="sh-news">${esc(p.news)}</div>` : '';
  $('#sheet-body').innerHTML = `
    <div class="shp-top">
      <img class="shp-shirt" src="${SHIRT(tm.code, p.p)}" alt="" onerror="this.style.visibility='hidden'" />
      <div class="shp-id">
        <h2 id="sheet-title">${esc(p.s || p.n)}</h2>
        <p>${esc([p.f, p.s].filter(Boolean).join(' '))}</p>
      </div>
    </div>
    <div class="shp-meta">
      <b class="shp-price">${fmtPrice(p.c)}</b>
      <span class="pos pos-${p.p}">${esc(t(['gk', 'def', 'mid', 'fwd'][p.p - 1] || 'mid'))}</span>
      <span class="shp-club">${esc(tm.name || '')}<img src="${BADGE(tm.code)}" alt="" onerror="this.style.visibility='hidden'" /></span>
    </div>
    <div class="shp-own">${fmt1(p.own)}%</div>
    <div class="shp-next">· ${nextLine}</div>
    <div class="shp-sub">${esc(t('gw_curve'))}</div>
    ${gwChart(season.byGw)}
    <div class="shp-sub">${esc(t('attack'))}</div>
    ${tiles(att)}
    <div class="shp-sub">${esc(t('defence'))}</div>
    ${tiles(def)}
    ${news}`;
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

function setTab(tab, fromHash) {
  S.tab = tab;
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === 'view-' + tab));
  $$('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
  if (!fromHash && history.replaceState) history.replaceState(null, '', '#' + tab);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (tab === 'team') ensureTeam();
  // a hidden table measures as zero, so the pin and spacer are re-measured on show
  requestAnimationFrame(() => requestAnimationFrame(syncTableVars));
}

function ensureTeam() {
  // the team tab is its own module now: team.js owns the markup and the live read
  if (window.JRT_TEAM) { window.JRT_TEAM.mount(); return; }
  if (S.entryLoaded || !S.ready) return;
  S.entryLoaded = true;
  loadQuick();
  const last = store.get('jr_entry') || DEFAULT_ENTRY;
  const input = $('#entry-id');
  if (input) input.value = last;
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

  const themeBtn = $('#theme-btn');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const next = (document.documentElement.dataset.theme === 'dark') ? 'light' : 'dark';
    applyTheme(next);
    store.set('jr_theme', next);
  });

  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // filters
  const posSel = $('#pos-filter');
  if (posSel) {
    const positions = [['all', t('all_positions')], ['1', t('gk')], ['2', t('def')], ['3', t('mid')], ['4', t('fwd')]];
    posSel.innerHTML = positions.map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('');
    posSel.value = S.filters.pos;
    posSel.addEventListener('change', (e) => { S.filters.pos = e.target.value; renderPlayerTable(); });
  }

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

  // clubs: search, all / attack / defence toggle, sorting
  const clubSearch = $('#club-search');
  if (clubSearch) clubSearch.addEventListener('input', (e) => { S.clubQuery = e.target.value; renderClubsTable(); });
  const clubVenue = $('#club-venue-seg');
  if (clubVenue) clubVenue.addEventListener('click', (e) => {
    const b = e.target.closest('[data-venue]');
    if (!b) return;
    S.clubVenue = b.dataset.venue;
    renderClubs();
  });
  const clubSeg = $('#club-side-seg');
  if (clubSeg) {
    clubSeg.innerHTML = [['all', t('all_word')], ['att', t('side_att')], ['def', t('side_def')]]
      .map(([k, label]) => `<button type="button" data-cside="${k}" class="${S.clubSide === k ? 'is-active' : ''}">${esc(label)}</button>`).join('');
    clubSeg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cside]'); if (!b) return;
      S.clubSide = b.dataset.cside;
      $$('[data-cside]', clubSeg).forEach((x) => x.classList.toggle('is-active', x.dataset.cside === S.clubSide));
      renderClubsTable();
    });
  }
  const clubReset = $('#club-reset');
  if (clubReset) clubReset.addEventListener('click', () => {
    S.clubQuery = ''; S.clubSide = 'all';
    if (clubSearch) clubSearch.value = '';
    if (clubSeg) $$('[data-cside]', clubSeg).forEach((x) => x.classList.toggle('is-active', x.dataset.cside === 'all'));
    renderClubsTable();
  });
  const chead = $('#chead');
  if (chead) chead.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-csort]');
    if (!th) return;
    const k = th.dataset.csort;
    if (S.clubSort.key === k) S.clubSort.dir = -S.clubSort.dir;
    else S.clubSort = { key: k, dir: k === 'name' ? 1 : -1 };
    renderClubsTable();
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

  const entryForm = $('#entry-form');
  if (entryForm) entryForm.addEventListener('submit', (e) => {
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

/* ------------------------------------------------------------- match page */
/* Chances created come from the Premier League's own Opta team stats per
   match: attempts from inside the box split left / centre / right, plus
   attempts from outside the box. Per-player xG comes from the FPL API, which
   attributes each row to a fixture, so conceded xG can be bucketed by the
   position of the shooter. Neither feed publishes per-player shot counts per
   match, so the page shows each position's share of the xG instead. */

const BUCKETS = ['LW', 'CF', 'RW', 'CAM', 'CDM', 'CM', 'LB', 'CB', 'RB'];
const BUCKET_ROWS = [['LW', 'CF', 'RW'], ['CAM', 'CDM', 'CM'], ['LB', 'CB', 'RB']];
const MATCH_PERIODS = [1, 2, 3, 5, 0];

function loadMatchData(d) {
  S.matches = d;
  const byTeam = {};
  ((d && d.gameweeks) || []).forEach((g) => g.fixtures.forEach((f) => {
    [['home', f.home], ['away', f.away]].forEach(([side, team]) => {
      if (team.fpl == null) return;
      (byTeam[team.fpl] = byTeam[team.fpl] || []).push({ f, side });
    });
  }));
  Object.keys(byTeam).forEach((k) => byTeam[k].sort((a, b) => (a.f.kickoff < b.f.kickoff ? -1 : 1)));
  S.matchTeams = byTeam;
}

function windowOf(fplId, n, beforeIso) {
  const list = (S.matchTeams[fplId] || []).filter((x) => !beforeIso || x.f.kickoff < beforeIso);
  return n ? list.slice(-n) : list;
}

function aggCreated(fplId, n, beforeIso) {
  const out = { left: 0, centre: 0, right: 0, ibox: 0, unplaced: 0, chances: 0, matches: 0 };
  windowOf(fplId, n, beforeIso).forEach(({ f, side }) => {
    const z = f.zones && f.zones[side];
    if (!z) return;
    out.left += z.left; out.centre += z.centre; out.right += z.right;
    out.ibox += z.ibox || 0; out.unplaced += z.unplaced || 0;
    out.chances += z.chances; out.matches += 1;
  });
  return out;
}

function aggConcededLoc(fplId, n, beforeIso) {
  const out = { left: 0, centre: 0, right: 0, ibox: 0, unplaced: 0, chances: 0, matches: 0 };
  windowOf(fplId, n, beforeIso).forEach(({ f, side }) => {
    const z = f.zones && f.zones[side === 'home' ? 'away' : 'home'];
    if (!z) return;
    out.left += z.left; out.centre += z.centre; out.right += z.right;
    out.ibox += z.ibox || 0; out.unplaced += z.unplaced || 0;
    out.chances += z.chances; out.matches += 1;
  });
  return out;
}

function aggConcededPos(fplId, n, beforeIso) {
  const out = { total: 0, chances: 0, matches: 0, buckets: {}, shots: {}, shots_total: 0 };
  BUCKETS.forEach((b) => { out.buckets[b] = 0; out.shots[b] = 0; });
  windowOf(fplId, n, beforeIso).forEach(({ f, side }) => {
    const c = f.conceded && f.conceded[side];
    const z = f.zones && f.zones[side === 'home' ? 'away' : 'home'];
    if (!c) return;
    BUCKETS.forEach((b) => {
      out.buckets[b] += (c[b] && c[b].xg) || 0;
      out.shots[b] += (c[b] && c[b].shots) || 0;
    });
    out.total += c.total_xg || 0;
    out.shots_total += c.total_shots || 0;
    out.chances += z ? z.chances : 0;
    out.matches += 1;
  });
  return out;
}

function teamOf(fplId) {
  return S.teamMap[fplId] || { name: '?', short: '?', code: null };
}

function zonePanel(fplId, agg, label) {
  const tm = teamOf(fplId);
  // the three zones only cover attempts Opta could place, so the headline is the
  // PL in-box total and the unplaced attempts are named rather than dropped:
  // left + centre + right + unplaced = in-box attempts, every time.
  const placed = agg.left + agg.centre + agg.right;
  const tot = agg.ibox || placed + (agg.unplaced || 0);
  const pct = (v) => (placed ? Math.round((v / placed) * 100) : 0);
  const cells = [['left', t('zone_left')], ['centre', t('zone_centre')], ['right', t('zone_right')]];
  return `<article class="panel zone-panel">
    <header class="zone-head">
      <img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <b>${esc(tm.short || tm.name)}</b>
    </header>
    <div class="pitch" dir="ltr">
      ${cells.map(([k]) => {
        const p = pct(agg[k]);
        return `<div class="pz" style="--a:${(0.16 + 0.78 * (p / 100)).toFixed(3)}">
          <span class="pz-l">${esc(t('zone_' + k))}</span>
          <span class="pz-pct">${p}%</span>
          <span class="pz-n">${fmtN(agg[k])} ${esc(t('attempt_word'))}</span>
        </div>`;
      }).join('')}
    </div>
    <p class="zone-foot">${esc(t('zone_foot_box', { n: fmtN(tot), w: t('attempt_word'), b: t('in_box'), m: fmtN(agg.matches) }))} · ${esc(t('src_pl'))}</p>
    ${agg.unplaced ? `<p class="zone-unp">${esc(t('zone_unp', { n: fmtN(agg.unplaced), w: t('attempt_word') }))}</p>` : ''}
  </article>`;
}

function posGrid(fplId, agg, max) {
  const tm = teamOf(fplId);
  const share = (b) => (agg.total > 0 ? (agg.buckets[b] / agg.total) * 100 : 0);
  const cell = (b) => {
    const xg = agg.buckets[b];
    const shots = (agg.shots && agg.shots[b]) || 0;
    const sh = share(b);
    if (!(xg > 0) && !shots) {
      return `<div class="pc pc-empty"><span class="pc-b">${b}</span><span class="pc-xg">—</span><span class="pc-sh"></span></div>`;
    }
    const ratio = max > 0 ? Math.min(1, xg / max) : 0;
    const hue = 140 - 140 * ratio;
    const light = 66 - 26 * ratio;
    const ink = ratio > 0.5 ? '#fff' : '#12121c';
    return `<div class="pc" style="background:hsl(${hue.toFixed(0)},58%,${light.toFixed(0)}%);color:${ink}">
      <span class="pc-b">${b}</span>
      <span class="pc-xg">${fmt2(xg)}</span>
      <span class="pc-sh">${fmtN(shots)} ${esc(t('shots_word'))} · ${Math.round(sh)}%</span>
    </div>`;
  };
  const perMatch = agg.matches ? agg.total / agg.matches : 0;
  return `<article class="panel pos-panel">
    <header class="zone-head">
      <img src="${BADGE(tm.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <b>${esc(tm.short || tm.name)}</b>
    </header>
    <div class="pos-grid" dir="ltr">${BUCKET_ROWS.map((row) => row.map(cell).join('')).join('')}</div>
    <p class="pos-sum">${fmt2(perMatch)} ${esc(t('xg_per_match'))} · ${esc(t('xg_total', { v: fmt2(agg.total), n: fmtN(agg.matches) }))} · ${fmtN(agg.shots_total)} ${esc(t('shots_word'))} · ${esc(t('src_fm'))}</p>
  </article>`;
}

// --- مرشحون للتألق ---------------------------------------------------------
// Ranked in scripts/build-candidates.mjs from numbers the site already shows:
// scoring rate plus xGI, weighted by how kind the next fixture is. Nothing is
// invented on the page; the card shows the same points, ownership and xGI the
// players table shows.
function renderCandidates() {
  if (!S.candidates) return;
  if (S.candPos == null) S.candPos = 0;
  const CAND_POS = { 1: t('pos_gk_short'), 2: t('pos_def_short'), 3: t('pos_mid_short'), 4: t('pos_fwd_short') };
  const list = S.candPos ? (S.candidates.byPos[String(S.candPos)] || []) : (S.candidates.all || []);
  const cards = list.map((r) => {
    const tm = (S.teams || []).find((x) => x.id === r.t);
    const shirt = tm && tm.code
      ? SHIRT(tm.code, r.pos)
      : '';
    return `<article class="cand-card">
      <div class="cand-top">
        <div class="cand-id">
          <b class="cand-name">${esc(r.n)}</b>
          <span class="cand-sub"><span class="team-short">${esc(r.club || '')}</span><span class="pos pos-${r.pos}">${esc(CAND_POS[r.pos] || posLabel(r.pos))}</span></span>
          <span class="cand-opp">vs ${esc(r.opp)} (${esc(r.ha)})</span>
        </div>
        ${shirt ? `<img class="cand-shirt" src="${shirt}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : ''}
      </div>
      <span class="cand-reason">${esc(t('cand_reason'))}</span>
      <div class="cand-stats">
        <div><span>${esc(t('cand_pts'))}</span><b>${(Number(r.pts) || 0).toFixed(1)}</b></div>
        <div><span>${esc(t('cand_sel'))}</span><b>${(Number(r.sel) || 0).toFixed(1)}%</b></div>
        <div><span>xGI</span><b>${(Number(r.xgi) || 0).toFixed(2)}</b></div>
      </div>
    </article>`;
  }).join('');
  ['', '-clubs'].forEach((suffix) => {
    const seg = $('#cand-seg' + suffix);
    const strip = $('#cand-strip' + suffix);
    if (seg) {
      seg.innerHTML = [0, 1, 2, 3, 4].map((p) =>
        `<button class="${S.candPos === p ? 'is-active' : ''}" type="button" data-cp="${p}">${esc(p ? CAND_POS[p] : t('cand_all'))}</button>`).join('');
    }
    if (strip) strip.innerHTML = cards;
  });
}

function nextEventFixtures() {
  if (!S.fixtures.length) return [];
  const ev = S.fixtures.reduce((m, f) => (m == null || f.e < m ? f.e : m), null);
  return S.fixtures.filter((f) => f.e === ev);
}

// --- live scores -----------------------------------------------------------
// The published JSON is only as fresh as the last scheduled refresh, so while a
// match is on the page also reads the ESPN Premier League scoreboard directly
// from the browser. It is the one public feed found that answers with
// Access-Control-Allow-Origin, so a static page can read it with no proxy.
// The published data stays the source for everything else, and stays visible if
// this feed is unreachable.
const ESPN_SCOREBOARD = 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard';
const ESPN_CODE = { MAN: 'MUN', MNC: 'MCI' }; // ESPN abbreviations that differ from the FPL codes
const LIVE_POLL_MS = 30000;

function espnDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

function liveWindow(list) {
  const now = Date.now();
  return list.some((f) => {
    if (f.st && !f.fi) return true;
    const ko = Date.parse(f.ko);
    return !Number.isNaN(ko) && now > ko - 10 * 60000 && now < ko + 210 * 60000;
  });
}

async function pollLiveScores() {
  const list = nextEventFixtures();
  if (!list.length) return;
  // teams.json carries the FPL id in code and the three-letter mark in short
  const codeToId = {};
  (S.teams || []).forEach((tm) => { if (tm && tm.short) codeToId[String(tm.short).toUpperCase()] = tm.id; });
  const days = [...new Set(list.map((f) => espnDay(f.ko)).filter(Boolean))];
  const out = {};
  for (const day of days) {
    let data;
    try {
      const res = await fetch(`${ESPN_SCOREBOARD}?dates=${day}`, { cache: 'no-store' });
      if (!res.ok) continue;
      data = await res.json();
    } catch (err) { continue; }
    ((data && data.events) || []).forEach((ev) => {
      const c = ev.competitions && ev.competitions[0];
      if (!c) return;
      const comps = c.competitors || [];
      const hm = comps.find((x) => x.homeAway === 'home');
      const aw = comps.find((x) => x.homeAway === 'away');
      if (!hm || !aw) return;
      const idOf = (ab) => codeToId[ESPN_CODE[ab] || ab];
      const hid = idOf(hm.team && hm.team.abbreviation);
      const aid = idOf(aw.team && aw.team.abbreviation);
      if (hid == null || aid == null) return;
      const stt = (ev.status && ev.status.type) || {};
      out[`${hid}-${aid}`] = {
        hs: Number(hm.score) || 0,
        as: Number(aw.score) || 0,
        state: stt.state || 'pre',
        clock: (ev.status && ev.status.displayClock) || '',
        detail: stt.shortDetail || stt.detail || '',
      };
    });
  }
  S.live = out;
  renderMatchStrip();
}

function ensureLivePoller() {
  if (!liveWindow(nextEventFixtures())) return;
  if (S.liveTimer) return;
  S.liveTimer = setInterval(() => { if (liveWindow(nextEventFixtures())) pollLiveScores(); }, LIVE_POLL_MS);
  pollLiveScores();
}

function renderMatchStrip() {
  const strips = [$('#fx-strip'), $('#fx-strip-home'), $('#fx-strip-clubs')].filter(Boolean);
  const list = nextEventFixtures();
  if (!list.length) { strips.forEach((el) => (el.innerHTML = '')); return; }
  const { h, a } = S.match;
  const liveMap = S.live || {};
  const html = list.map((f) => {
    const ht = teamOf(f.h); const at = teamOf(f.a);
    const on = h === f.h && a === f.a;
    const lv = liveMap[`${f.h}-${f.a}`];
    const started = lv ? lv.state !== 'pre' : !!f.st;
    const finished = lv ? lv.state === 'post' : !!f.fi;
    const isLive = started && !finished;
    const hs = started ? (lv ? lv.hs : (f.hs == null ? 0 : f.hs)) : 0;
    const as = started ? (lv ? lv.as : (f.as == null ? 0 : f.as)) : 0;
    // The card runs home (right) then away (left), so the home score sits on
    // the right of the middle span: dir=ltr prints "away - home".
    const mid = started
      ? `<span class="fx-mid" dir="ltr">${esc(String(as))} - ${esc(String(hs))}</span>`
      : `<span class="fx-vs">vs</span>`;
    let status;
    if (isLive) {
      const minute = (lv && lv.detail === 'HT') ? t('fx_ht') : ((lv && lv.clock) || `${f.m}'`);
      status = `<span class="fx-ko"><span class="fx-live" dir="ltr"><i></i>${esc(minute)}</span></span>`;
    } else if (finished && started) {
      status = `<span class="fx-ko"><span class="fx-ft">${esc(t('fx_ft'))}</span></span>`;
    } else {
      status = `<span class="fx-ko">${esc(fmtDate(f.ko, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))}</span>`;
    }
    return `<button class="fx-card${on ? ' is-on' : ''}${isLive ? ' is-live' : ''}" type="button" data-h="${f.h}" data-a="${f.a}">
      <span class="fx-team"><img src="${BADGE(ht.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" /><b>${esc(ht.short || ht.name)}</b></span>
      ${mid}
      <span class="fx-team"><img src="${BADGE(at.code)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" /><b>${esc(at.short || at.name)}</b></span>
      ${status}
    </button>`;
  }).join('');
  strips.forEach((el) => (el.innerHTML = html));

  const gw = list.length ? list[0].e : null;
  const noteText = t('fx_note', { gw: gw == null ? '—' : gw, n: fmtN(list.length) });
  [$('#fx-note'), $('#fx-note-clubs')].filter(Boolean).forEach((el) => (el.textContent = noteText));
}

function renderMatch() {
  if (!S.matches || !S.ready) return;
  const strip = nextEventFixtures();
  if ((S.match.h == null || S.match.a == null) && strip.length) {
    S.match.h = strip[0].h; S.match.a = strip[0].a;
  }
  renderMatchStrip();
  ensureLivePoller();

  const row = $('#period-row');
  row.innerHTML = MATCH_PERIODS.map((n) => `<button class="chip${S.match.period === n ? ' is-on' : ''}" type="button" data-period="${n}">${esc(n ? t('p_' + n) : t('p_all'))}</button>`).join('');

  ['#cand-seg', '#cand-seg-clubs'].forEach((sel) => {
    const candSeg = $(sel);
    if (candSeg) candSeg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cp]');
      if (!b) return;
      S.candPos = Number(b.dataset.cp);
      renderCandidates();
    });
  });
  const seg = $('#conceded-seg');
  seg.innerHTML = `<button class="seg-btn${S.match.mode === 'pos' ? ' is-on' : ''}" type="button" data-mode="pos">${esc(t('conceded_pos'))}</button>
    <button class="seg-btn${S.match.mode === 'loc' ? ' is-on' : ''}" type="button" data-mode="loc">${esc(t('conceded_loc'))}</button>`;

  const h = S.match.h; const a = S.match.a;
  if (h == null || a == null) return;
  const n = S.match.period;
  const pair = S.fixtures.find((f) => f.h === h && f.a === a) || S.fixtures.find((f) => f.h === a && f.a === h);
  const before = pair ? pair.ko : null;

  $('#zones-pair').innerHTML = zonePanel(h, aggCreated(h, n, before)) + zonePanel(a, aggCreated(a, n, before));

  const body = $('#conceded-body');
  if (S.match.mode === 'pos') {
    const ph = aggConcededPos(h, n, before);
    const pa = aggConcededPos(a, n, before);
    const max = Math.max(...BUCKETS.map((b) => Math.max(ph.buckets[b], pa.buckets[b])), 0.0001);
    body.innerHTML = `<div class="pos-pair">${posGrid(h, ph, max)}${posGrid(a, pa, max)}</div>`;
  } else {
    body.innerHTML = `<div class="zones-pair">${zonePanel(h, aggConcededLoc(h, n, before))}${zonePanel(a, aggConcededLoc(a, n, before))}</div>`;
  }

  // the two panels count different things from different feeds, so the page
  // says which is which instead of leaving the numbers to look like a mistake
  const ch = aggCreated(h, n, before);
  const ca = aggCreated(a, n, before);
  const zh = aggConcededPos(h, n, before);
  const za = aggConcededPos(a, n, before);
  const pairNote = (id, plAgg, fmAgg) => {
    const tm = teamOf(id);
    return t('match_src_one', { c: (tm.short || tm.name || ''), a: fmtN(plAgg.chances || 0), s: fmtN(fmAgg.shots_total || 0) });
  };
  $('#match-source').textContent = t('match_source', { p: n ? t('p_' + n) : t('p_all') })
    + ' · ' + pairNote(h, ch, zh) + ' · ' + pairNote(a, ca, za);
}

function openMatch(h, a) {
  if (h != null) { S.match.h = Number(h); S.match.a = Number(a); }
  renderMatch();
  const sheet = $('#view-match');
  if (sheet) { sheet.classList.add('is-open'); sheet.setAttribute('aria-hidden', 'false'); }
  document.body.classList.add('sheet-open');
}

function closeMatch() {
  const sheet = $('#view-match');
  if (sheet) { sheet.classList.remove('is-open'); sheet.setAttribute('aria-hidden', 'true'); }
  document.body.classList.remove('sheet-open');
}

function bindMatchUI() {
  [$('#fx-strip'), $('#fx-strip-home'), $('#fx-strip-clubs')].filter(Boolean).forEach((strip) => strip.addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    openMatch(b.dataset.h, b.dataset.a);
  }));
  const close = $('#match-close');
  if (close) close.addEventListener('click', closeMatch);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMatch(); });
  const row = $('#period-row');
  if (row) row.addEventListener('click', (e) => {
    const b = e.target.closest('[data-period]');
    if (!b) return;
    S.match.period = Number(b.dataset.period);
    renderMatch();
  });
  ['#cand-seg', '#cand-seg-clubs'].forEach((sel) => {
    const candSeg = $(sel);
    if (candSeg) candSeg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cp]');
      if (!b) return;
      S.candPos = Number(b.dataset.cp);
      renderCandidates();
    });
  });
  const seg = $('#conceded-seg');
  if (seg) seg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    S.match.mode = b.dataset.mode;
    renderMatch();
  });
  const open = $('#open-match');
  if (open) open.addEventListener('click', () => openMatch());
}

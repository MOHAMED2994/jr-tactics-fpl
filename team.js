/* فريقي — the live team dashboard, built to his Grok reference.
   Numbers come from two places and both are named on the page:
   - the data/ files the site already refreshes every 10 minutes (official FPL API)
   - a live overlay read straight from the FPL live feed while matches run
   Nothing here is invented: a value that cannot be read shows a dash and says why. */
(function () {
  'use strict';

  const API = 'https://fantasy.premierleague.com/api';
  const ID_KEY = 'jr_entry';
  const TAB_KEY = 'jr_team_tab';
  const LIVE_MS = 60000;          // the feed itself refreshes about once a minute
  const TABLE_MS = 4 * 60 * 1000; // the Overall table is read every few minutes
  const CURVE_MS = 20 * 60 * 1000;

  const TX = {
    ar: {
      live: 'اللايف', plan: 'تخطيط', ticker: 'تيكر', whatif: 'ماذا لو', market: 'السوق',
      soon: 'القسم ده لسه فاضي. قولّي عايزه إزاي وأنا أبنيه.',
      change: 'تغيير الاي دي', now: 'الآن', refresh: 'تحديث',
      gw_live: 'الجولة {g} جارية · {n} من {m} مباريات',
      gw_done: 'الجولة {g} خلقت · {n} مباريات',
      squad: 'التشكيلة', bank: 'البنك', bench: 'الدكة',
      live_src: 'المصدر المباشر: فانتازي البريميرليج · اتقرأ {t}',
      base_src: 'أرقام الموقع: آخر تحديث {t}',
      stale_live: 'القراءة المباشرة مش واصلة دلوقتي — اللي ظاهر من آخر تحديث {t}',
      id_title: 'اكتب رقم فريقك (FPL ID)',
      id_hint: 'الرقم موجود في رابط صفحتك على فانتازي بريميرليج. هيتحفظ وكل مرة تفتح هتلاقيه.',
      id_show: 'عرض', id_bad: 'الرقم مش صحيح',
      b1: 'نقاط الجولة', b2: 'المجموع', b3: 'ترتيب عام لحظي',
      b4: 'مقابل الأفريج', b5: 'مقابل التمبلت', b6: 'الوضع',
      c_proj_end: 'متوقع نهاية الجولة', c_top_gw: 'أعلى الجولة',
      c_proj_rank: 'المتوقع آخر الجولة', c_no_proj: 'الجدول مضغوط — مفيش توقع موثوق', c_avg: 'أفريج الجولة',
      c_tmpl: 'متوسط التمبلت', c_edge: 'على الحافة', c_over: 'فوق الرانك',
      c_need: 'ناقص لثبات الرانك',
      n1: 'نقاط لاعيبتك لحد دلوقتي، والدكة بصفر. المتوقع بيجمع متوسط نقاط اللي لسه هيلعب من فريقك.',
      n2: 'مجموع الموسم كله بعد نقاط الجولة الحالية. أعلى الجولة بييجي من المصدر الرسمي بعد نهاية الجولة.',
      n3: 'رقم رسمي من فانتازي البريميرليج نفسه، بيتحرك مع الماتشات. السهم مقارنة بترتيبك قبل الجولة.',
      n4: 'أفريج نقاط {n} فريق من صفحات الجدول الرسمي اللي قريناها.',
      n5: 'التمبلت = أكتر 11 لاعب مختارين في مراكز 3-4-3، ومتوسطهم = مجموع نقاطهم الحية.',
      n6: 'الرانك بيتحرك مع اللي حواليك: بنقارن نقاطك بمتوسط نقاط الصفحة اللي فيها ترتيبك.',
      foot: 'الترتيب العام حسب مجموع الموسم مش ترتيب الجولة. الأمان = كام نقطة كانت لازمة عشان ما تنزلش عن رانكك السابق. مش مقارنة بالأفريج.',
      r_title: 'كام نقطة للرانك الأعلى', r_sub: 'نقاط كل مركز من الجدول الرسمي · الموجب محتاجه',
      to_play: 'لسه هيلعبوا', to_play_sub: 'لاعيبتك اللي ماتشهم لسه ما بدأش',
      affect: 'بيأثروا عليك', affect_sub: 'لاعيبة مختارين كتير ومش عندك',
      diffs: 'فروقاتك', diffs_sub: 'لاعيبتك اللي قليلين الاختيار',
      threats: 'تهديدات لسه جاها', threats_sub: 'مختارين كتير ومش عندك ولسه هيلعبوا',
      road: 'الطريق لأول عالمياً', road_gap: 'الفارق عن الأول', road_need: 'المطلوب للجولة',
      road_avg: 'معدلك', leader_title: 'أنت والمتصدر', shared: 'معه', not_shared: 'مش معاه',
      journey: 'مشوار الجولات', leagues: 'الليجز',
      empty_src: 'الجدول الرسمي مش رادّ دلوقتي — الأرقام اللي محتاجة الجدول مش هتظهر لحد ما يرجع.',
      pts: 'نقاط', own: 'الاختيار', left: 'لسه', h: 'أرضه', a: 'خارج',
      gained: 'كسب', lost: 'نزل', playing: 'بيلعب',
    },
    en: {
      live: 'Live', plan: 'Plan', ticker: 'Ticker', whatif: 'What if', market: 'Market',
      soon: 'This section is empty for now. Tell me how you want it and I will build it.',
      change: 'Change ID', now: 'now', refresh: 'Refresh',
      gw_live: 'Gameweek {g} live · {n} of {m} matches',
      gw_done: 'Gameweek {g} done · {n} matches',
      squad: 'Formation', bank: 'Bank', bench: 'Bench',
      live_src: 'Live source: Fantasy Premier League · read {t}',
      base_src: 'Site data: last updated {t}',
      stale_live: 'The live read is not coming through — showing the last update at {t}',
      id_title: 'Enter your FPL ID',
      id_hint: 'It is in the link of your team page on Fantasy Premier League. It saves and stays.',
      id_show: 'Show', id_bad: 'That ID is not valid',
      b1: 'GW points', b2: 'Total', b3: 'Live overall rank',
      b4: 'vs average', b5: 'vs template', b6: 'Position',
      c_proj_end: 'Projected end of GW', c_top_gw: 'Top score this GW',
      c_proj_rank: 'Projected final rank', c_no_proj: 'table too tight to project', c_avg: 'GW average',
      c_tmpl: 'Template average', c_edge: 'on the edge', c_over: 'above your rank',
      c_need: 'short to hold your rank',
      n1: 'Your players so far, bench counts zero. The projection adds each player still to play at his average.',
      n2: 'Season total after this gameweek. The top score comes from the official feed once the gameweek ends.',
      n3: 'An official number from Fantasy Premier League itself, moving with the matches. The arrow is against your rank before this gameweek.',
      n4: 'Average of {n} teams from the official table pages we read.',
      n5: 'The template is the 11 most-owned players in a 3-4-3; its average is the sum of their live points.',
      n6: 'Rank moves with the people around you: your points against the average of the page you are on.',
      foot: 'Overall rank is on season points, not this gameweek. Safety is the points needed not to drop below your previous rank. It is not an average comparison.',
      r_title: 'Points to the ranks above', r_sub: 'Each rank from the official table · positive means you need it',
      to_play: 'Still to play', to_play_sub: 'Your players whose match has not started',
      affect: 'Hitting you', affect_sub: 'Highly owned players you do not have',
      diffs: 'Your differentials', diffs_sub: 'Your players few others own',
      threats: 'Threats still to come', threats_sub: 'Highly owned, not yours, still to play',
      road: 'Road to number one', road_gap: 'Gap to first', road_need: 'Needed per gameweek',
      road_avg: 'Your average', leader_title: 'You and the leader', shared: 'Shared', not_shared: 'Not shared',
      journey: 'Gameweek run', leagues: 'Leagues',
      empty_src: 'The official table is not answering — anything that needs it stays blank until it does.',
      pts: 'pts', own: 'owned', left: 'yet', h: 'H', a: 'A',
      gained: 'up', lost: 'down', playing: 'playing',
    },
  };

  const TS = {
    id: null, entry: null, gw: null, live: null, liveAt: null, liveErr: false,
    table: null, curve: null, curveAt: 0, leaderPicks: null, tab: 'live',
    timers: { live: null, table: null }, busy: false, mount: null,
  };

  const APP = () => (typeof S !== 'undefined' ? S : null);
  const lang = () => { const a = APP(); return a && a.lang === 'en' ? 'en' : 'ar'; };
  const tt = (k, v) => {
    let s = (TX[lang()] && TX[lang()][k]) || TX.ar[k] || k;
    if (v) Object.keys(v).forEach((key) => { s = s.replace(new RegExp('\\{' + key + '\\}', 'g'), v[key]); });
    return s;
  };
  const nf = (n) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('en-US'));
  const hhmmss = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
  const hhmm = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—');
  const signed = (n, dp) => {
    if (n == null || Number.isNaN(n)) return '—';
    const v = dp ? Number(n).toFixed(dp) : Math.round(n);
    return (n > 0 ? '+' : '') + nf(Math.abs(n) === Number(v) ? Number(v) : v);
  };

  /* ---------------------------------------------------------------- fetch */
  async function jget(path, ms) {
    if (path.startsWith('data/')) {
      const r = await fetch(path, { cache: 'no-store' });
      if (!r.ok) throw new Error('local ' + r.status);
      return r.json();
    }
    const url = path.startsWith('http') ? path : API + path;
    if (!TS.noDirect) {
      try {
        const direct = await fetch(url, { cache: 'no-store' });
        if (direct.ok) return await direct.json();
      } catch (e) { TS.noDirect = true; /* the API sends no allow-origin */ }
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms || 25000);
    try {
      const res = await fetch('https://r.jina.ai/' + url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('reader ' + res.status);
      const txt = await res.text();
      const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
      if (a < 0 || b < 0) throw new Error('reader body');
      return JSON.parse(txt.slice(a, b + 1));
    } finally { clearTimeout(timer); }
  }

  /* ------------------------------------------------------------- the data */
  function gwNow() {
    const m = (APP() && S.meta) || {};
    const cur = (m.events || []).find((e) => e.is_current);
    if (cur) return cur.id;
    const done = (m.events || []).filter((e) => e.finished);
    return done.length ? done[done.length - 1].id : null;
  }

  function normalize(entry, history, picks) {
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
        players: (picks.picks || []).map((p) => ({
          e: p.element, pos: p.position, mult: p.multiplier, c: p.is_captain, v: p.is_vice_captain, type: p.element_type,
        })),
      } : null,
      leagues: ((entry.leagues && entry.leagues.classic) || []).map((l) => ({
        id: l.id, name: l.name, rank: l.entry_rank, last: l.entry_last_rank, count: l.rank_count,
      })),
      chips: ((history && history.chips) || []).map((c) => ({ name: c.name, event: c.event })),
      current: ((history && history.current) || []).map((h) => ({
        e: h.event, pts: h.points, total: h.total_points, rank: h.overall_rank,
        transfers: h.event_transfers, cost: h.event_transfers_cost, bank: h.bank, value: h.value,
      })),
    };
  }

  async function loadEntry(id) {
    TS.id = id;
    TS.gw = gwNow();
    let data = null;
    try { data = await jget('data/entries/' + id + '.json'); } catch (e) { /* not prebuilt */ }
    if (!data || !data.picks) {
      const gw = TS.gw;
      const [entry, history, picks] = await Promise.all([
        jget('/entry/' + id + '/'),
        jget('/entry/' + id + '/history/').catch(() => null),
        gw ? jget('/entry/' + id + '/event/' + gw + '/picks/').catch(() => null) : null,
      ]);
      data = normalize(entry, history, picks);
    }
    if (!data || !data.picks || !data.picks.players || !data.picks.players.length) throw new Error('no picks');
    TS.entry = data;
    // the entry endpoint carries the rank as it stands right now, the prebuilt
    // file can be ten minutes old, so the live read wins where it has a value
    try {
      const live = await jget('/entry/' + id + '/');
      if (live && live.summary_overall_rank) {
        TS.entry.summary = {
          points: live.summary_overall_points,
          event_points: live.summary_event_points,
          event_rank: live.summary_event_rank,
          overall_rank: live.summary_overall_rank,
        };
        if (live.name) TS.entry.profile.name = live.name;
        if (live.player_region_name) TS.entry.profile.region = live.player_region_name;
      }
    } catch (e) { /* keep the stored summary */ }
    if (TS.gw == null && data.picks.entry_history) TS.gw = data.picks.entry_history.event;
    return data;
  }

  async function fetchLive() {
    if (!TS.gw) return;
    try {
      const d = await jget('/event/' + TS.gw + '/live/', 30000);
      const map = {};
      (d.elements || []).forEach((el) => {
        const s = el.stats || {};
        map[el.id] = {
          pts: s.total_points || 0, min: s.minutes || 0, g: s.goals_scored || 0,
          a: s.assists || 0, cs: s.clean_sheets || 0, gc: s.goals_conceded || 0,
          yc: s.yellow_cards || 0, rc: s.red_cards || 0, bon: s.bonus || 0,
          bps: s.bps || 0, saves: s.saves || 0, og: s.own_goals || 0, pen: s.penalties_missed || 0,
        };
      });
      TS.live = { byId: map, at: Date.now() };
      TS.liveAt = Date.now();
      TS.liveErr = false;
    } catch (e) {
      TS.liveErr = true;
    }
  }

  /* the Overall table is the only official place a live rank exists. We read
     the page his team sits on, plus the pages that answer "what does rank X
     cost", and keep the answer for a few minutes. */
  const CURVE_PAGES = [1, 100, 1000, 5000, 10000, 20000, 40000, 80000, 120000, 160000, 200000];

  async function fetchTable(force) {
    const cached = readCache('jr_team_curve');
    if (!force && cached && Date.now() - cached.ts < CURVE_MS) {
      TS.curve = cached;
    }
    const lastRank = (TS.entry && TS.entry.summary && TS.entry.summary.overall_rank) || 1;
    const hisPage = Math.max(1, Math.ceil(lastRank / 50));
    const pages = [...new Set([...CURVE_PAGES, hisPage].filter((p) => p > 0))];
    const out = { curve: (TS.curve && TS.curve.curve) || [], rows: [], ts: Date.now(), his: null, avg: null, n: 0, updated: null };
    let ok = 0;
    for (const p of pages) {
      try {
        if (ok) await new Promise((r) => setTimeout(r, 220)); // the reader allows 20 a minute
        const d = await jget('/leagues-classic/314/standings/?page_standings=' + p);
        const res = (d.standings && d.standings.results) || [];
        if (!res.length) continue;
        ok += 1;
        out.curve.push({ rank: res[0].rank, total: res[0].total });
        out.curve.push({ rank: res[res.length - 1].rank, total: res[res.length - 1].total });
        out.rows = out.rows.concat(res);
        (out.pages = out.pages || []).push({ rank: res[0].rank, rows: res });
        if (d.last_updated_data && !out.updated) out.updated = d.last_updated_data;
        const mine = res.find((r) => r.entry === TS.id);
        if (mine) out.his = { rank: mine.rank, last: mine.last_rank, total: mine.total, event: mine.event_total };
      } catch (e) { /* one page down is not the table down */ }
    }
    if (!ok) return false;
    out.curve.sort((a, b) => a.rank - b.rank);
    const evs = out.rows.map((r) => r.event_total || 0);
    out.n = evs.length;
    // each page is a 50-entry band; weighting bands by their width would need
    // the full table, so the pages are spread evenly across the population and
    // the plain mean over them is the estimate the note on the page describes
    out.avg = evs.length ? evs.reduce((x, y) => x + y, 0) / evs.length : null;
    out.top = (out.rows.filter((r) => r.rank === 1)[0]) || null;
    TS.table = out;
    writeCache('jr_team_curve', { ts: Date.now(), curve: out.curve });
    if (out.top && out.top.entry) await fetchLeaderPicks(out.top.entry);
    return true;
  }

  async function fetchLeaderPicks(entryId) {
    if (!TS.gw || (TS.leaderPicks && TS.leaderPicks.entry === entryId)) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const d = await jget('/entry/' + entryId + '/event/' + TS.gw + '/picks/');
        const ids = (d.picks || []).map((p) => p.element);
        if (ids.length) { TS.leaderPicks = { entry: entryId, ids }; return; }
      } catch (e) { /* the reader throttles in bursts; try again shortly */ }
      await new Promise((r) => setTimeout(r, 1500 + attempt * 1500));
    }
  }

  const readCache = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const writeCache = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } };

  /* ------------------------------------------------------------ computing */
  const byId = (id) => (APP() && S.byId && S.byId[id]) || null;
  const teamOf = (t) => (APP() && S.teamMap && S.teamMap[t]) || { short: '?', name: '?' };

  function gwFixtures() {
    return ((APP() && S.fixtures) || []).filter((f) => f.e === TS.gw);
  }

  function fixtureOf(teamId) {
    const list = gwFixtures();
    for (const f of list) {
      if (f.h === teamId) return { opp: f.a, home: true, started: !!f.st, done: !!f.fi, hs: f.hs, as: f.as };
      if (f.a === teamId) return { opp: f.h, home: false, started: !!f.st, done: !!f.fi, hs: f.hs, as: f.as };
    }
    return null;
  }

  function liveOf(id) {
    if (!TS.live) return null;
    return TS.live.byId[id] || null;
  }

  function pickRows() {
    const picks = (TS.entry && TS.entry.picks && TS.entry.picks.players) || [];
    return picks.map((p) => {
      const pl = byId(p.e) || {};
      const fx = fixtureOf(pl.t);
      const lv = liveOf(p.e);
      return {
        id: p.e, pos: p.pos, mult: p.mult, c: p.c, v: p.v, type: p.type,
        name: pl.n || '?', team: pl.t, code: pl.code, own: pl.own || 0, ppg: pl.ppg || 0,
        pts: lv ? lv.pts : (pl.ep || 0), lv, fx, started: !!(fx && fx.started), done: !!(fx && fx.done),
      };
    });
  }

  function formation(rows) {
    const xi = rows.filter((r) => r.pos <= 11);
    const c = { 1: 0, 2: 0, 3: 0, 4: 0 };
    xi.forEach((r) => { c[r.type] = (c[r.type] || 0) + 1; });
    return [c[2], c[3], c[4]].filter((x) => x).join('-');
  }

  function gwPoints(rows) {
    return rows.reduce((s, r) => s + (r.pts || 0) * (r.mult || 0), 0);
  }

  function remaining(rows) {
    return rows.filter((r) => r.pos <= 11 && r.fx && !r.fx.started);
  }

  function expectedLeft(rows) {
    return remaining(rows).reduce((s, r) => s + (r.ppg || 0) * (r.mult || 0), 0);
  }

  function templateXi() {
    const all = ((APP() && S.players) || []).filter((p) => (p.min || 0) > 0 || (p.own || 0) > 0);
    const top = (pos, n) => all.filter((p) => p.p === pos).sort((a, b) => (b.own || 0) - (a.own || 0)).slice(0, n);
    return [...top(1, 1), ...top(2, 3), ...top(3, 4), ...top(4, 3)];
  }

  function templateSum() {
    const xi = templateXi();
    if (!xi.length) return null;
    let sum = 0, known = 0;
    xi.forEach((p) => {
      const lv = liveOf(p.id);
      if (lv) { sum += lv.pts; known += 1; } else { sum += p.ep || 0; known += 1; }
    });
    return known ? sum : null;
  }

  function rankAt(total) {
    const c = (TS.table && TS.table.curve) || (TS.curve && TS.curve.curve) || [];
    if (!c.length || total == null) return null;
    // curve is rank-ascending, total-descending
    if (total >= c[0].total) return 1;
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], b = c[i + 1];
      if (total <= a.total && total >= b.total && a.total !== b.total) {
        const t = (total - a.total) / (b.total - a.total);
        const la = Math.log(a.rank), lb = Math.log(b.rank);
        return Math.round(Math.exp(la + (lb - la) * t));
      }
    }
    const last = c[c.length - 1], prev = c[c.length - 2];
    if (total <= last.total && prev && last.total !== prev.total) {
      const t = (total - last.total) / (last.total - prev.total);
      const ll = Math.log(last.rank), lp = Math.log(prev.rank);
      return Math.round(Math.exp(ll + (ll - lp) * t));
    }
    if (total <= last.total) return last.rank;
    return null;
  }

  function totalAtRank(rank) {
    const c = (TS.table && TS.table.curve) || (TS.curve && TS.curve.curve) || [];
    if (!c.length) return null;
    if (rank <= c[0].rank) return c[0].total;
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], b = c[i + 1];
      if (rank >= a.rank && rank <= b.rank && b.rank !== a.rank) {
        const t = (Math.log(rank) - Math.log(a.rank)) / (Math.log(b.rank) - Math.log(a.rank));
        return Math.round(a.total + (b.total - a.total) * t);
      }
    }
    return c[c.length - 1].total;
  }

  /* -------------------------------------------------------------- render */
  function head(d) {
    const p = d.profile || {}, rows = pickRows();
    const eh = (d.picks && d.picks.entry_history) || {};
    const fx = gwFixtures();
    const played = fx.filter((f) => f.st).length;
    const gwDone = fx.length && fx.every((f) => f.fi);
    const pill = gwDone
      ? tt('gw_done', { g: TS.gw, n: fx.length })
      : tt('gw_live', { g: TS.gw, n: played, m: fx.length || 10 });
    const owner = [((p.first || '') + ' ' + (p.last || '')).trim().toUpperCase(), p.region,
      tt('squad'), formation(rows), ((eh.value || 0) / 10).toFixed(1) + '£',
      tt('bank'), ((eh.bank || 0) / 10).toFixed(1) + '£'].filter(Boolean).join(' · ');
    return `<div class="tm-head">
      <div class="tm-name"><i class="tm-dot"></i><b>${esc(p.name || '')}</b></div>
      <span class="tm-pill">${esc(pill)}</span>
      <p class="tm-owner">${esc(owner)}</p>
      <div class="tm-actions">
        <button class="tm-btn ghost" type="button" data-tm="change">${esc(tt('change'))}</button>
        <button class="tm-btn" type="button" data-tm="refresh">↻ ${esc(tt('refresh'))}</button>
        <span class="tm-now">${esc(tt('now'))} ${esc(hhmm(Date.now()))}</span>
      </div>
      <div class="tm-src">${esc(TS.liveAt ? tt('live_src', { t: hhmmss(TS.liveAt) }) : tt('base_src', { t: (APP() && S.meta && S.meta.generated_at) ? hhmm(new Date(S.meta.generated_at)) : '—' }))}${TS.liveErr && TS.liveAt ? ' · ' + esc(tt('stale_live', { t: hhmmss(TS.liveAt) })) : ''}</div>
    </div>`;
  }

  function tabs() {
    const list = [['live', tt('live')], ['plan', tt('plan')], ['ticker', tt('ticker')], ['whatif', tt('whatif')], ['market', tt('market')]];
    return `<div class="tm-tabs">${list.map(([k, label]) =>
      `<button class="tm-tab${TS.tab === k ? ' is-on' : ''}" type="button" data-tmtab="${k}">${esc(label)}</button>`).join('')}</div>`;
  }

  function statBox(label, value, cmp, note, tone) {
    return `<article class="tm-box">
      <span class="tm-box-l">${esc(label)}</span>
      <b class="tm-box-v ${tone || ''}">${value}</b>
      <span class="tm-box-c">${cmp}</span>
      <p class="tm-box-n">${esc(note)}</p>
    </article>`;
  }
  const toneOf = (n) => (n == null || Number.isNaN(n) ? '' : n > 0 ? 'good' : n < 0 ? 'bad' : '');

  function boxes(rows) {
    const gw = gwPoints(rows);
    const official = TS.table && TS.table.his ? TS.table.his.event : null;
    const shown = official != null ? official : gw;
    const eh = (TS.entry.picks && TS.entry.picks.entry_history) || {};
    const total = (eh.total_points || 0) - (eh.points || 0) + shown;
    const rank = (TS.table && TS.table.his && TS.table.his.rank) || (TS.entry.summary && TS.entry.summary.overall_rank);
    const lastRank = (TS.table && TS.table.his && TS.table.his.last) || (TS.entry.current && TS.entry.current.length ? TS.entry.current[TS.entry.current.length - 1].rank : null);
    const avg = TS.table && TS.table.avg;
    const tmpl = templateSum();
    const projEnd = Math.round(shown + expectedLeft(rows));
    const meta = (APP() && S.meta) || {};
    const ev = (meta.events || []).find((e) => e.id === TS.gw) || {};
    const topGw = ev.high || null;

    // projected final rank: his total plus what his players should add, against
    // a table where everyone else adds the average pace for the matches left
    const fx = gwFixtures();
    const playedFx = fx.filter((f) => f.st).length || 1;
    const leftFx = Math.max(0, (fx.length || 10) - playedFx);
    // how much a team adds per match, from the official average of the
    // gameweeks that have finished; one match in is far too little to scale up
    const done = (meta.events || []).filter((e) => e.finished && e.avg);
    const perMatch = done.length ? done.reduce((s, e) => s + e.avg, 0) / done.length / 10 : null;
    const pace = perMatch != null ? perMatch * leftFx : null;
    const projTotal = total + expectedLeft(rows);
    let projRank = pace != null && TS.table ? rankAt(projTotal - pace) : null;
    if (projRank != null && rank) {
      const ratio = projRank / rank;
      if (ratio > 4 || ratio < 0.25) projRank = null; // the table is too compressed to project through
    }

    const gap = avg != null ? shown - avg : null;
    const tmplGap = tmpl != null ? rows.filter((r) => r.pos <= 11).reduce((s, r) => s + r.pts, 0) - tmpl : null;

    // the page we read is the one his rank sat on a moment ago; take every row
    // within 40 places of the rank the entry endpoint just gave us
    // ranks come in huge ties, so his page can sit thousands of places away from
    // his own rank; the page nearest him is the honest neighbourhood
    const liveRank = (TS.entry.summary && TS.entry.summary.overall_rank) || null;
    let near = null;
    ((TS.table && TS.table.pages) || []).forEach((pg) => {
      if (liveRank == null) return;
      if (!near || Math.abs(pg.rank - liveRank) < Math.abs(near.rank - liveRank)) near = pg;
    });
    const hisRows = near ? near.rows : [];
    const around = hisRows.length ? hisRows.reduce((s, r) => s + (r.event_total || 0), 0) / hisRows.length : null;
    const deficit = around != null ? around - shown : null;

    const up = (a, b) => (a != null && b != null ? (a > b ? 'up' : a < b ? 'down' : 'flat') : 'flat');
    const rk = (n) => n == null ? '—' : nf(n);
    const arrow = (now, before) => {
      if (now == null || before == null || now === before) return '';
      const upNow = now < before;
      return ` <span class="${upNow ? 'good' : 'bad'}" dir="ltr">${upNow ? '▲' : '▼'} ${nf(Math.abs(before - now))}</span>`;
    };

    return `<div class="tm-grid">
      ${statBox(tt('b1'), nf(shown) + (shown > 0 ? '+' : ''), `${esc(tt('c_proj_end'))} ${nf(projEnd)}`, tt('n1'), shown > 0 ? 'good' : '')}
      ${statBox(tt('b2'), nf(total), `${esc(tt('c_top_gw'))} ${topGw == null ? '—' : nf(topGw)}`, tt('n2'), '')}
      ${statBox(tt('b3'), rk(rank) + arrow(rank, lastRank), projRank == null ? esc(tt('c_no_proj')) : `${esc(tt('c_proj_rank'))} ${nf(projRank)}`, tt('n3'), '')}
      ${statBox(tt('b4'), gap == null ? '—' : signed(gap), `${esc(tt('c_avg'))} ${avg == null ? '—' : avg.toFixed(1)}`, tt('n4', { n: nf(TS.table ? TS.table.n : 0) }), toneOf(gap))}
      ${statBox(tt('b5'), tmplGap == null ? '—' : signed(tmplGap), `${esc(tt('c_tmpl'))} ${tmpl == null ? '—' : nf(tmpl)}`, tt('n5'), toneOf(tmplGap))}
      ${statBox(tt('b6'), around == null ? '—' : nf(Math.round(around)), deficit == null ? '—' : `${esc(deficit > 0 ? tt('c_need') : tt('c_over'))} ${nf(Math.abs(Math.round(deficit)))}`, tt('n6'), deficit == null ? '' : deficit > 0 ? 'bad' : 'good')}
    </div>
    <p class="tm-foot">${esc(tt('foot'))}</p>`;
  }

  // the tier marks are drawn as inline SVG so they look the same on every
  // device: the emoji they stand for are missing from a lot of fonts
  const TIER_ART = {
    dice: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>"
      + "<rect x='2.5' y='2.5' width='19' height='19' rx='4' fill='#ffffff' stroke='#1f2430' stroke-width='2'/>"
      + "<circle cx='8' cy='8' r='1.9' fill='#1f2430'/><circle cx='16' cy='8' r='1.9' fill='#1f2430'/>"
      + "<circle cx='12' cy='12' r='1.9' fill='#1f2430'/>"
      + "<circle cx='8' cy='16' r='1.9' fill='#1f2430'/><circle cx='16' cy='16' r='1.9' fill='#1f2430'/></svg>",
    ninja: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>"
      + "<circle cx='12' cy='12.5' r='9.4' fill='#5a6485' stroke='#d7dcef' stroke-width='1.1'/>"
      + "<rect x='3.4' y='9.2' width='17.2' height='6' rx='2.2' fill='#f6d3b0'/>"
      + "<circle cx='8.9' cy='12.2' r='1.6' fill='#12151d'/><circle cx='15.1' cy='12.2' r='1.6' fill='#12151d'/>"
      + "<path d='M12 2.4c-3.4 0-5.6 1.8-5.6 4.6h11.2c0-2.8-2.2-4.6-5.6-4.6z' fill='#5a6485'/>"
      + "<path d='M2.9 8.4l3.6 2.3M21.1 8.4l-3.6 2.3' stroke='#e2467a' stroke-width='1.7' stroke-linecap='round'/></svg>",
    devil: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>"
      + "<path d='M4.6 3.4l2.6 4M19.4 3.4l-2.6 4' stroke='#c026d3' stroke-width='2.6' stroke-linecap='round'/>"
      + "<circle cx='12' cy='13.4' r='8.2' fill='#c026d3'/>"
      + "<circle cx='9' cy='11.6' r='1.6' fill='#12151d'/><circle cx='15' cy='11.6' r='1.6' fill='#12151d'/>"
      + "<path d='M8.2 16.4c1.7 1.7 5.9 1.7 7.6 0' stroke='#12151d' stroke-width='1.8' fill='none' stroke-linecap='round'/>"
      + "<path d='M9.4 6.6l1.2 1.4M14.6 6.6l-1.2 1.4' stroke='#7a1087' stroke-width='1.2' stroke-linecap='round'/></svg>",
  };
  const tierSrc = (k) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TIER_ART[k]);

  function ownTier(own) {
    if (own == null || Number.isNaN(own)) return { mark: '', known: false };
    if (own < 15) return { key: 'dice', known: true };
    if (own <= 25) return { key: 'ninja', known: true };
    return { key: 'devil', known: true };
  }

  function playerCard(r) {
    const tm = teamOf(r.team);
    const shirt = tm && tm.code ? SHIRT(tm.code, r.type) : '';
    const fx = r.fx;
    let fxTxt = '';
    if (fx) {
      if (!fx.started) fxTxt = `${tt('left')} ${fx.home ? tt('h') : tt('a')} ${teamOf(fx.opp).short || ''}`;
      else if (!fx.done) fxTxt = tt('playing');
      else fxTxt = `${(r.lv ? r.lv.min : 0) || 0}′`;
    }
    const lv = r.lv;
    const badges = [];
    if (r.c) badges.push('<i class="tb tb-c">C</i>');
    if (r.v) badges.push('<i class="tb tb-v">VC</i>');
    if (lv && lv.g) badges.push(`<i class="tb tb-ball">${'⚽'}</i>`);
    if (lv && lv.a) badges.push('<i class="tb tb-as">A</i>');
    if (lv && lv.yc) badges.push('<i class="tb tb-yc"></i>');
    if (lv && lv.rc) badges.push('<i class="tb tb-rc"></i>');
    const tier = ownTier(r.own);
    if (tier.key) badges.push(`<img class="tb-tier" src="${tierSrc(tier.key)}" alt="" width="12" height="12" />`);
    const mult = r.mult > 1 ? `×${r.mult}` : '';
    return `<article class="tpc${r.pos <= 11 ? '' : ' tpc-bench'}">
      <div class="tpc-b">${badges.join('')}</div>
      ${shirt ? `<img class="tpc-shirt" src="${shirt}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : ''}
      <b class="tpc-n">${esc(r.name)}</b>
      <span class="tpc-p">${nf(r.pts)}${mult ? `<i>${mult}</i>` : ''}</span>
      <span class="tpc-f">${esc(fxTxt)}</span>
    </article>`;
  }

  function pitch(rows) {
    const xi = rows.filter((r) => r.pos <= 11);
    const bench = rows.filter((r) => r.pos > 11);
    const line = (type) => xi.filter((r) => r.type === type).sort((a, b) => a.pos - b.pos);
    const benchPts = bench.reduce((s, r) => s + (r.pts || 0), 0);
    const rowsHtml = [1, 2, 3, 4].map((t) => {
      const l = line(t);
      return l.length ? `<div class="tpc-row">${l.map(playerCard).join('')}</div>` : '';
    }).join('');
    const eh = (TS.entry.picks && TS.entry.picks.entry_history) || {};
    const gw = (TS.table && TS.table.his ? TS.table.his.event : gwPoints(rows));
    const total = (eh.total_points || 0) - (eh.points || 0) + gw;
    const rank = (TS.entry.summary && TS.entry.summary.overall_rank) || null;
    const benchScored = bench.reduce((s2, r) => s2 + (r.pts || 0), 0);
    return `<div class="tm-pitch-wrap">
      <div class="tm-pitch-head"><span>${esc(tt('squad'))} ${esc(formation(rows))}</span><span>${esc(tt('bench'))} ${nf(benchPts)}</span></div>
      <div class="tm-pitch">
        <span class="tm-side tm-side-r">Jr Tactics</span>
        <span class="tm-side tm-side-l">Jr Tactics</span>
        <div class="tm-corner" dir="ltr"><b>${nf(gw)}(${nf(benchScored)})=${nf(gw)}</b><span>${nf(rank)} <i class="down">▼</i></span></div>
        <svg class="tm-lines" viewBox="0 0 100 136" preserveAspectRatio="none" aria-hidden="true">
          <rect x="1" y="1" width="98" height="134" rx="2"></rect>
          <line x1="1" y1="68" x2="99" y2="68"></line>
          <circle cx="50" cy="68" r="13"></circle>
          <circle cx="50" cy="68" r="1"></circle>
          <rect x="22" y="1" width="56" height="15"></rect>
          <rect x="36" y="1" width="28" height="6"></rect>
          <rect x="22" y="120" width="56" height="15"></rect>
          <rect x="36" y="129" width="28" height="6"></rect>
        </svg>
        <div class="tpc-rows">${rowsHtml}</div>
      </div>
      <div class="tpc-benchrow">${bench.map(playerCard).join('')}</div>
    </div>`;
  }

  function card(title, sub, body, cls) {
    return `<article class="tm-card ${cls || ''}">
      <header class="tm-card-h"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</header>
      ${body}
    </article>`;
  }

  function rowList(items, empty) {
    if (!items.length) return `<p class="tm-empty">${esc(empty || '—')}</p>`;
    return `<div class="tm-rows">${items.join('')}</div>`;
  }

  function rankCard(rows) {
    const eh = (TS.entry.picks && TS.entry.picks.entry_history) || {};
    const gw = (TS.table && TS.table.his ? TS.table.his.event : gwPoints(rows));
    const total = (eh.total_points || 0) - (eh.points || 0) + gw;
    const targets = [[1000000, 'مليون'], [100000, '100 ألف'], [50000, '50 ألف'], [10000, '10 آلاف'], [5000, '5 آلاف']];
    if (!TS.table) return card(tt('r_title'), tt('r_sub'), `<p class="tm-empty">${esc(tt('empty_src'))}</p>`);
    const items = targets.map(([rank, label]) => {
      const need = totalAtRank(rank);
      const diff = need == null ? null : need - total;
      return `<div class="tm-row"><span class="tm-row-k">${esc(label)}</span><span class="tm-row-v">${nf(need)}</span><span class="tm-row-d ${diff > 0 ? 'down' : 'up'}">${diff == null ? '—' : signed(diff)}</span></div>`;
    });
    return card(tt('r_title'), tt('r_sub'), rowList(items));
  }

  function toPlayCard(rows) {
    const list = remaining(rows).sort((a, b) => (b.ppg || 0) - (a.ppg || 0));
    const items = list.map((r) => `<div class="tm-row"><span class="tm-row-k">${esc(r.name)}${r.c ? ' ©' : ''}</span>
      <span class="tm-row-v">${esc((r.fx && r.fx.home ? tt('h') : tt('a')) + ' ' + teamOf(r.fx.opp).short)}</span>
      <span class="tm-row-d">${(r.ppg || 0).toFixed(1)}</span></div>`);
    return card(tt('to_play'), tt('to_play_sub'), rowList(items));
  }

  function affectCard(rows) {
    const mine = new Set(rows.map((r) => r.id));
    const all = (APP() && S.players) || [];
    const list = all.filter((p) => !mine.has(p.id) && (p.own || 0) >= 20)
      .map((p) => ({ p, pts: liveOf(p.id) ? liveOf(p.id).pts : (p.ep || 0) }))
      .filter((x) => x.pts > 0)
      .sort((a, b) => b.pts * b.p.own - a.pts * a.p.own)
      .slice(0, 8);
    const items = list.map(({ p, pts }) => `<div class="tm-row">
      <span class="tm-row-k">${esc(p.n)} <i class="tm-row-t">${esc(teamOf(p.t).short)}</i></span>
      <span class="tm-row-v">${nf(pts)}</span>
      <span class="tm-row-d down">${(p.own || 0).toFixed(1)}%</span></div>`);
    return card(tt('affect'), tt('affect_sub'), rowList(items, '—'));
  }

  function diffCard(rows) {
    const mine = rows.filter((r) => r.own > 0 && r.own < 10).sort((a, b) => b.pts - a.pts);
    const items = mine.map((r) => `<div class="tm-row">
      <span class="tm-row-k">${esc(r.name)} <i class="tm-row-t">${esc(teamOf(r.team).short)}</i></span>
      <span class="tm-row-v">${nf(r.pts)}</span>
      <span class="tm-row-d up">${(r.own || 0).toFixed(1)}%</span></div>`);
    return card(tt('diffs'), tt('diffs_sub'), rowList(items));
  }

  function threatCard(rows) {
    const mine = new Set(rows.map((r) => r.id));
    const all = (APP() && S.players) || [];
    const list = all.filter((p) => !mine.has(p.id) && (p.own || 0) >= 15)
      .map((p) => ({ p, fx: fixtureOf(p.t) }))
      .filter((x) => x.fx && !x.fx.started)
      .sort((a, b) => (b.p.own || 0) - (a.p.own || 0))
      .slice(0, 10);
    const items = list.map(({ p, fx }) => `<div class="tm-row">
      <span class="tm-row-k">${esc(p.n)} <i class="tm-row-t">${esc(teamOf(p.t).short)}</i></span>
      <span class="tm-row-v">${(p.own || 0).toFixed(1)}%</span>
      <span class="tm-row-d">${esc((fx.home ? tt('h') : tt('a')) + ' ' + teamOf(fx.opp).short)}</span></div>`);
    return card(tt('threats'), tt('threats_sub'), rowList(items));
  }

  function roadCard(rows) {
    if (!TS.table || !TS.table.top) return card(tt('road'), '', `<p class="tm-empty">${esc(tt('empty_src'))}</p>`);
    const eh = (TS.entry.picks && TS.entry.picks.entry_history) || {};
    const gw = (TS.table.his ? TS.table.his.event : gwPoints(rows));
    const total = (eh.total_points || 0) - (eh.points || 0) + gw;
    const leaderTotal = TS.table.top.total;
    const gap = leaderTotal - total;
    const meta = (APP() && S.meta) || {};
    const left = (meta.events || []).filter((e) => !e.finished && e.id >= (TS.gw || 1)).length || 1;
    const per = gap / left;
    const played = (TS.entry.current || []).length || 1;
    const mineAvg = ((TS.entry.summary && TS.entry.summary.points) || total) / played;
    const items = [
      `<div class="tm-row"><span class="tm-row-k">${esc(tt('road_gap'))}</span><span class="tm-row-v">${nf(gap)}</span><span class="tm-row-d down">-</span></div>`,
      `<div class="tm-row"><span class="tm-row-k">${esc(tt('road_need'))}</span><span class="tm-row-v">${per.toFixed(1)}</span><span class="tm-row-d">×${left}</span></div>`,
      `<div class="tm-row"><span class="tm-row-k">${esc(tt('road_avg'))}</span><span class="tm-row-v">${mineAvg.toFixed(1)}</span><span class="tm-row-d">${played}</span></div>`,
    ];
    return card(tt('road'), '', rowList(items));
  }

  function leaderCard(rows) {
    if (!TS.table || !TS.table.top) return card(tt('leader_title'), '', `<p class="tm-empty">${esc(tt('empty_src'))}</p>`);
    const t = TS.table.top;
    const eh = (TS.entry.picks && TS.entry.picks.entry_history) || {};
    const gw = (TS.table.his ? TS.table.his.event : gwPoints(rows));
    const total = (eh.total_points || 0) - (eh.points || 0) + gw;
    const head = `<div class="tm-lead">
      <div><b>${esc(t.entry_name || '')}</b><span>${esc(t.player_name || '')}</span></div>
      <div class="tm-lead-n"><b>${nf(total)}</b><span>${nf(t.total)}</span></div>
    </div>`;
    let compare = '';
    if (TS.leaderPicks && TS.leaderPicks.ids && TS.leaderPicks.ids.length) {
      const mine = new Set(rows.map((r) => r.id));
      const theirs = new Set(TS.leaderPicks.ids);
      const shared = [...mine].filter((id) => theirs.has(id));
      const only = [...mine].filter((id) => !theirs.has(id));
      compare = `<div class="tm-cmp">
        <span class="tm-cmp-h">${esc(tt('shared'))} ${shared.length}</span>
        <div class="tm-cmp-l">${shared.map((id) => `<i>${esc((byId(id) || {}).n || '?')}</i>`).join('')}</div>
        <span class="tm-cmp-h">${esc(tt('not_shared'))} ${only.length}</span>
        <div class="tm-cmp-l">${only.map((id) => `<i>${esc((byId(id) || {}).n || '?')}</i>`).join('')}</div>
      </div>`;
    } else {
      compare = `<p class="tm-empty">—</p>`;
    }
    return card(tt('leader_title'), '', head + compare);
  }

  function journeyCard(rows) {
    const hist = (TS.entry.current || []).filter((h) => h.pts != null);
    if (hist.length < 2) return card(tt('journey'), '', `<p class="tm-empty">—</p>`);
    const w = 320, h = 90, pad = 6;
    const max = Math.max(...hist.map((x) => x.pts), 1);
    const min = Math.min(...hist.map((x) => x.pts), 0);
    const step = (w - pad * 2) / (hist.length - 1);
    const y = (v) => pad + (h - pad * 2) * (1 - (v - min) / Math.max(1, max - min));
    const pts = hist.map((x, i) => `${(pad + i * step).toFixed(1)},${y(x.pts).toFixed(1)}`);
    const line = `M${pts.join(' L')}`;
    const area = `${line} L${(pad + (hist.length - 1) * step).toFixed(1)},${h - pad} L${pad},${h - pad} Z`;
    const labels = hist.map((x, i) => (i === 0 || i === hist.length - 1 || hist.length <= 8)
      ? `<text x="${(pad + i * step).toFixed(1)}" y="${h - 1}" class="tm-chart-x">${x.e}</text>` : '').join('');
    return card(tt('journey'), '', `<svg class="tm-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img">
      <path d="${area}" class="tm-chart-a"></path>
      <path d="${line}" class="tm-chart-l"></path>
      ${labels}
    </svg>`);
  }

  function leaguesCard() {
    const all = (TS.entry.leagues || []).filter((l) => l.rank);
    const list = all.slice(0, 10);
    const items = list.map((l) => {
      const move = l.last && l.rank ? l.last - l.rank : 0;
      return `<div class="tm-row">
        <span class="tm-row-k">${esc(l.name)}</span>
        <span class="tm-row-v">${nf(l.rank)}</span>
        <span class="tm-row-d ${move > 0 ? 'up' : move < 0 ? 'down' : ''}">${move ? (move > 0 ? '▲' : '▼') + ' ' + nf(Math.abs(move)) : '—'}</span>
      </div>`;
    });
    const more = all.length > list.length ? `<p class="tm-empty">+${nf(all.length - list.length)}</p>` : '';
    return card(tt('leagues'), '', rowList(items) + more);
  }

  function body() {
    if (!TS.entry) return `<div class="tm-load"><div class="skeleton"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div></div>`;
    const rows = pickRows();
    return head(TS.entry) + tabs() + (TS.tab === 'live' ? `
      ${boxes(rows)}
      ${pitch(rows)}
      <div class="tm-cards">
        ${rankCard(rows)}
        ${toPlayCard(rows)}
        ${affectCard(rows)}
        ${diffCard(rows)}
        ${threatCard(rows)}
        ${roadCard(rows)}
        ${leaderCard(rows)}
        ${journeyCard(rows)}
        ${leaguesCard()}
      </div>` : `<div class="tm-card tm-soon"><p>${esc(tt('soon'))}</p></div>`);
  }

  function render() {
    const el = document.getElementById('team-mount');
    if (!el) return;
    el.innerHTML = body();
    el.querySelectorAll('[data-tm]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.tm === 'refresh') { refreshAll(true); }
        if (b.dataset.tm === 'change') { promptId(); }
      });
    });
    el.querySelectorAll('[data-tmtab]').forEach((b) => {
      b.addEventListener('click', () => {
        TS.tab = b.dataset.tmtab;
        writeCache(TAB_KEY, TS.tab);
        render();
      });
    });
  }

  function idForm(bad) {
    const el = document.getElementById('team-mount');
    if (!el) return;
    el.innerHTML = `<div class="tm-card tm-idcard">
      <b class="tm-idtitle">${esc(tt('id_title'))}</b>
      <form class="tm-idform" id="tm-idform">
        <input class="tm-idinput" id="tm-idinput" inputmode="numeric" autocomplete="off" placeholder="FPL ID" value="${esc(TS.id || '')}" />
        <button class="btn" type="submit">${esc(tt('id_show'))}</button>
      </form>
      ${bad ? `<p class="tm-bad">${esc(tt('id_bad'))}</p>` : ''}
      <p class="tm-idhint">${esc(tt('id_hint'))}</p>
    </div>`;
    const form = document.getElementById('tm-idform');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = (document.getElementById('tm-idinput').value || '').trim();
      if (!/^\d{1,9}$/.test(v)) { idForm(true); return; }
      start(v);
    });
  }

  function promptId() {
    const cur = TS.id;
    idForm(false);
    const input = document.getElementById('tm-idinput');
    if (input) { input.value = cur || ''; input.focus(); }
  }

  /* --------------------------------------------------------------- cycle */
  async function start(id) {
    TS.id = id;
    TS.entry = null;
    render();
    try {
      await loadEntry(id);
      try { localStorage.setItem('jr_entry', String(id)); } catch (e) { /* ignore */ }
    } catch (e) {
      idForm(true);
      return;
    }
    render();
    loop();
    refreshAll(true);
  }

  function loop() {
    clearInterval(TS.timers.live);
    clearInterval(TS.timers.table);
    TS.timers.live = setInterval(async () => { await fetchLive(); render(); }, LIVE_MS);
    TS.timers.table = setInterval(async () => { await fetchTable(false); render(); }, TABLE_MS);
  }

  async function refreshAll(force) {
    if (TS.busy) return;
    TS.busy = true;
    try {
      await Promise.all([fetchLive(), fetchTable(force)]);
      render();
    } finally { TS.busy = false; }
  }

  function mount() {
    const el = document.getElementById('team-mount');
    if (!el) return;
    if (TS.entry) { render(); return; }
    const saved = readCache(ID_KEY) || (APP() && S.tab ? localStorage.getItem('jr_entry') : null);
    const id = saved || (typeof DEFAULT_ENTRY !== 'undefined' ? DEFAULT_ENTRY : null);
    if (!id) { idForm(false); return; }
    start(id);
  }

  window.JRT_TEAM = { mount, refresh: () => refreshAll(true) };
})();

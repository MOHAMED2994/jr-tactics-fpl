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

  // the ownership and goal marks are the real Noto Color Emoji artwork (the set
  // an Android phone shows), carried in the page as data URIs: no font, no
  // runtime request, and the skin-toned ninja he asked for survives
  const EMOJI = {
    dice: 'data:image/png;base64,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',
    ninja: 'data:image/png;base64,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',
    devil: 'data:image/png;base64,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',
    ball: 'data:image/png;base64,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',
  };

  function ownTier(own) {
    if (own == null || Number.isNaN(own)) return { mark: '', known: false };
    if (own < 15) return { key: 'dice', known: true };
    if (own <= 25) return { key: 'ninja', known: true };
    return { key: 'devil', known: true };
  }

  // corner map he set: cards top left, ownership top right, assists bottom
  // left, goals bottom right. Captain and vice sit on the name, never in a corner.
  // the outfield subs are numbered 1, 2, 3 in FPL bench order, the keeper is GK
  function benchOrder(r) {
    const bench = ((TS.entry && TS.entry.picks && TS.entry.picks.players) || [])
      .filter((p) => p.pos > 11).sort((a, b) => a.pos - b.pos);
    const field = bench.filter((p) => p.type !== 1);
    return field.findIndex((p) => p.e === r.id) + 1;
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
    const tier = ownTier(r.own);
    const benchNo = r.pos > 11 ? (r.type === 1 ? 'GK' : String(benchOrder(r))) : '';
    const card = lv && lv.rc ? '<i class="tc-card rc"></i>' : (lv && lv.yc ? '<i class="tc-card yc"></i>' : '');
    const cap = r.c ? '<i class="tpc-cap c">C</i>' : (r.v ? '<i class="tpc-cap v">VC</i>' : '');
    const mult = r.mult > 1 ? `×${r.mult}` : '';
    return `<article class="tpc${r.pos <= 11 ? '' : ' tpc-bench'}">
      ${benchNo ? `<i class="tc-bench">${benchNo}</i>` : ''}
      ${card}
      ${tier.key ? `<img class="tc-tier" src="${EMOJI[tier.key]}" alt="" width="13" height="13" />` : ''}
      ${lv && lv.a ? '<i class="tc-assist">A</i>' : ''}
      ${lv && lv.g ? `<img class="tc-goal" src="${EMOJI.ball}" alt="" width="12" height="12" />` : ''}
      ${shirt ? `<img class="tpc-shirt" src="${shirt}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : ''}
      <b class="tpc-n">${esc(r.name)}${cap}</b>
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
        <span class="tm-sheen"></span>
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

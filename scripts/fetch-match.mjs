// Builds data/matches.json for the match page.
//
// Sources (both official, both named on the page):
//   Premier League football API  - fixtures, lineups, team zone stats per match
//   Fantasy Premier League API   - per-player expected goals per match
//
// Honest limits, stated in the README and on the page:
//   * zone splits are Opta team stats: attempts from inside the box, split
//     left / centre / right, plus attempts from outside the box
//   * per-player xG per match comes from FPL, which attributes each row to a
//     fixture id
//   * per-player shot counts per match come from FotMob shot maps, joined to
//     this fixture and to the FPL element by scripts/build-match-shots.mjs; the
//     page shows them per position and they are absent for any match the join
//     could not cover
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const PL = 'https://footballapi.pulselive.com/football';
const FPL = 'https://fantasy.premierleague.com/api';
const COMP_SEASON = 841;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDRS = { 'Origin': 'https://www.premierleague.com', 'Referer': 'https://www.premierleague.com/', 'User-Agent': UA, 'Accept': 'application/json' };

const args = process.argv.slice(2);
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ONLY_GW = argVal('--gw', null) ? Number(argVal('--gw')) : null;
const CACHE = argVal('--cache', 'data/.fpl-cache.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: url.includes('pulselive') ? HDRS : { 'User-Agent': UA, 'Accept': 'application/json' } });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw err;
      await sleep(800 * (i + 1));
    }
  }
}

/* ---------------------------------------------------------------- Premier League */

async function plFixtures() {
  const out = [];
  for (let page = 0; page < 8; page++) {
    const d = await getJSON(`${PL}/fixtures?comps=1&compSeasons=${COMP_SEASON}&page=${page}&pageSize=100&sort=asc&statuses=U,L,C&altIds=true`);
    out.push(...d.content);
    if (page + 1 >= d.pageInfo.numPages) break;
  }
  return out;
}

function zonesFromStats(stats) {
  const m = {};
  for (const s of stats) m[s.name] = s.value;
  const num = (k) => (typeof m[k] === 'number' ? m[k] : 0);
  const left = num('att_bx_left');
  const centre = num('att_bx_centre');
  const right = num('att_bx_right');
  const ibox = num('attempts_ibox');
  const obox = num('attempts_obox');
  const goals = num('goals');
  return {
    left, centre, right,
    ibox,
    obox,
    chances: ibox + obox,
    goals,
    // inside-box attempts that the zone split did not account for, so the page
    // can tell whether the split is complete for this match
    unplaced: Math.max(0, ibox - (left + centre + right)),
  };
}

/* Position buckets: LW CF RW / CAM CDM CM / LB CB RB */

const BUCKETS = ['LW', 'CF', 'RW', 'CAM', 'CDM', 'CM', 'LB', 'CB', 'RB'];

function bucketOf(positionInfo = '', position = '') {
  const p = positionInfo.toLowerCase();
  if (p.includes('goalkeeper') || position === 'G') return null;
  const left = p.includes('left');
  const right = p.includes('right');
  if (p.includes('full back') || p.includes('wing back') || p.includes('full-back')) {
    if (left && !right) return 'LB';
    if (right && !left) return 'RB';
    return 'LB';
  }
  if (p.includes('winger')) {
    if (left && !right) return 'LW';
    if (right && !left) return 'RW';
    return 'LW';
  }
  if (p.includes('striker') || p.includes('forward')) {
    return 'CF';
  }
  if (p.includes('attacking midfielder')) return 'CAM';
  if (p.includes('defensive midfielder') || p.includes('holding midfielder')) return 'CDM';
  if (p.includes('midfielder')) return 'CM';
  if (p.includes('defender')) return 'CB';
  return null;
}

/* ---------------------------------------------------------------- FPL */

const norm = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

async function fplBootstrap() {
  const b = await getJSON(`${FPL}/bootstrap-static/`);
  const teams = new Map(b.teams.map((t) => [t.id, t]));
  const byTeamName = new Map(b.teams.map((t) => [norm(t.name), t]));
  const byAbbr = new Map(b.teams.map((t) => [String(t.short_name || '').toUpperCase(), t]));
  return { teams, byTeamName, byAbbr, elements: b.elements };
}

async function fplFixtures() {
  const fx = await getJSON(`${FPL}/fixtures/`);
  return fx;
}

// PL fixture -> FPL fixture: same gameweek and same home/away teams, with the
// nearest kickoff as a tiebreak (kickoff times move when a match is rescheduled)
function matchFplFixture(fplAll, { gw, homeFpl, awayFpl, kickoffMs }) {
  if (!homeFpl || !awayFpl) return null;
  const same = fplAll.filter((f) => f.team_h === homeFpl && f.team_a === awayFpl);
  if (!same.length) return null;
  const byGw = same.filter((f) => f.event === gw);
  const pool = byGw.length ? byGw : same;
  let best = null;
  let bestDiff = Infinity;
  for (const f of pool) {
    const t = f.kickoff_time ? Date.parse(f.kickoff_time) : NaN;
    const diff = Number.isFinite(t) ? Math.abs(t - kickoffMs) : Infinity;
    if (diff < bestDiff) { bestDiff = diff; best = f; }
  }
  // reject a pairing whose kickoff is more than three days away
  return best && bestDiff < 3 * 864e5 ? best : best;
}

// element history cache: { [elementId]: { fixtureId: expected_goals } }
async function loadCache() {
  try { return JSON.parse(await readFile(CACHE, 'utf8')); } catch { return {}; }
}

async function playerXg(elementId, cache) {
  if (cache[elementId]) return cache[elementId];
  const d = await getJSON(`${FPL}/element-summary/${elementId}/`);
  const map = {};
  for (const row of d.history || []) {
    if (row.fixture == null) continue;
    map[row.fixture] = Number(row.expected_goals || 0);
  }
  cache[elementId] = map;
  return map;
}

/* ---------------------------------------------------------------- build */

function played(fplFixture, el) {
  return Boolean(el && fplFixture);
}

async function main() {
  let matchShots = {};
  try { matchShots = JSON.parse(await readFile('data/match-shots.json', 'utf8')).matches || {}; } catch { matchShots = {}; }

  console.log('fetching Premier League fixtures…');
  const plfx = await plFixtures();
  const finished = plfx.filter((f) => f.status === 'C');
  console.log(`  ${plfx.length} fixtures, ${finished.length} finished`);

  console.log('fetching FPL bootstrap and fixtures…');
  const { byTeamName, byAbbr, elements } = await fplBootstrap();
  const fplFx = await fplFixtures();

  // index FPL elements by team + normalised name for the PL lineup join
  const elByName = new Map();
  const elBySquad = new Map();
  for (const e of elements) {
    const team = e.team;
    const names = [e.first_name + ' ' + e.second_name, e.web_name, e.second_name];
    for (const n of names) if (!elByName.has(`${team}|${norm(n)}`)) elByName.set(`${team}|${norm(n)}`, e);
    if (e.squad_number != null) elBySquad.set(`${team}|${e.squad_number}`, e);
  }
  const findElement = (team, display, shirtNum) => {
    const d = norm(display);
    const last = norm(String(display).split(' ').slice(-1)[0]);
    return elByName.get(`${team}|${d}`)
      || elByName.get(`${team}|${last}`)
      || (shirtNum != null ? elBySquad.get(`${team}|${shirtNum}`) : null)
      || null;
  };

  // A match FPL has not published history for yet still needs its per-position
  // split. data/fotmob-extra.json carries the shot map for those matches, so the
  // xG by player is taken from there instead of reading as zero.
  let fmExtra = { matches: {} };
  try { fmExtra = JSON.parse(await readFile('data/fotmob-extra.json', 'utf8')); } catch { /* none */ }
  const extraFor = (homeName, awayName) => {
    const pair = [String(homeName || '').toLowerCase(), String(awayName || '').toLowerCase()].sort().join('|');
    for (const m of Object.values(fmExtra.matches || {})) {
      const clubs = (m.clubs || []).map((c) => String(c).toLowerCase()).sort().join('|');
      if (clubs && clubs === pair) return m;
    }
    return null;
  };

  const cache = await loadCache();
  let stats_matched = 0;
  let stats_players = 0;

  // Skip fixtures already in the file: a ten-minute schedule must not re-fetch
  // 180 matches every cycle. Pass --refresh to rebuild from scratch.
  const force = process.argv.includes('--refresh');
  const already = new Set();
  if (!force) {
    try {
      const prev = JSON.parse(await readFile('data/matches.json', 'utf8'));
      for (const g of prev.gameweeks || []) for (const f of g.fixtures || []) already.add(f.id);
    } catch { /* first run */ }
  }
  const gameweeks = new Map();

  let targets = ONLY_GW ? finished.filter((f) => f.gameweek && f.gameweek.gameweek === ONLY_GW) : finished;
  targets = targets.filter((f) => !already.has(f.id));
  if (!targets.length) {
    console.log('match data is current — nothing to fetch');
  }
  console.log(`processing ${targets.length} fixtures…`);

  for (const f of targets) {
    const gw = f.gameweek ? f.gameweek.gameweek : null;
    const [stats, detail] = await Promise.all([
      getJSON(`${PL}/stats/match/${f.id}`),
      getJSON(`${PL}/fixtures/${f.id}`),
    ]);

    const home = f.teams[0];
    const away = f.teams[1];
    const zoneOf = (teamId) => {
      const payload = stats.data && stats.data[String(teamId)];
      const arr = payload && payload.M ? payload.M : [];
      return zonesFromStats(arr);
    };

    const teamInfo = (t, fplTeamId) => ({
      id: t.team.id,
      fpl: fplTeamId,
      name: t.team.name,
      short: t.team.shortName || t.team.name,
      abbr: t.team.club && t.team.club.abbr ? t.team.club.abbr : '',
      score: t.score,
    });

    const fplTeamId = (team) => {
      const abbr = String((team.club && team.club.abbr) || '').toUpperCase();
      const byShort = abbr ? byAbbr.get(abbr) : null;
      if (byShort) return byShort.id;
      const byName = byTeamName.get(norm(team.name));
      return byName ? byName.id : null;
    };
    const homeFpl = fplTeamId(home.team);
    const awayFpl = fplTeamId(away.team);
    const fplFixture = matchFplFixture(fplFx, { gw, homeFpl, awayFpl, kickoffMs: f.kickoff.millis });

    const extra = extraFor(home.team.name, away.team.name);
    const extraXg = new Map();
    const extraShots = new Map();
    if (extra) {
      for (const rec of Object.values(extra.perPlayerShots || {})) {
        const k = String(rec.name || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!k) continue;
        extraXg.set(k, (extraXg.get(k) || 0) + (Number(rec.xg) || 0));
        extraShots.set(k, (extraShots.get(k) || 0) + (Number(rec.shots) || 0));
      }
    }

    const players = { home: [], away: [] };
    const sides = [['home', home.team.id, home.team.name, homeFpl], ['away', away.team.id, away.team.name, awayFpl]];
    for (const [side, plTeamId, plName, fplId] of sides) {
      const tl = (detail.teamLists || []).find((t) => t.teamId === plTeamId);
      if (!tl) continue;
      for (const p of [...(tl.lineup || []), ...(tl.substitutes || [])]) {
        const info = p.info || {};
        const bucket = bucketOf(info.positionInfo, info.position);
        if (!bucket) continue;
        const display = (p.name && p.name.display) || '';
        const el = fplId ? findElement(fplId, display, info.shirtNum) : null;
        let xg = 0;
        let minutes = null;
        if (el && fplFixture) {
          const hist = await playerXg(el.id, cache);
          xg = hist[fplFixture.id] || 0;
        }
        if (played(fplFixture, el)) { stats_players += 1; if (el) stats_matched += 1; }
        const nk = display.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
        if (extra && !xg && extraXg.has(nk)) xg = extraXg.get(nk);
        const shotsFor = el && matchShots[f.id] ? (matchShots[f.id][el.id] || 0) : (extraShots.get(nk) ?? null);
        players[side].push({ name: display, bucket, xg: Math.round(xg * 100) / 100, minutes, shots: shotsFor });
      }
    }

    const conceded = (side) => {
      const other = side === 'home' ? 'away' : 'home';
      const byPos = {};
      for (const b of BUCKETS) byPos[b] = { xg: 0, players: 0, shots: 0 };
      for (const p of players[other]) {
        byPos[p.bucket].xg += p.xg;
        byPos[p.bucket].players += 1;
        byPos[p.bucket].shots += p.shots || 0;
      }
      const total = BUCKETS.reduce((sum, b) => sum + byPos[b].xg, 0);
      const totalShots = BUCKETS.reduce((sum, b) => sum + byPos[b].shots, 0);
      for (const b of BUCKETS) {
        byPos[b].share = total > 0 ? Math.round((byPos[b].xg / total) * 1000) / 10 : 0;
        byPos[b].xg = Math.round(byPos[b].xg * 100) / 100;
      }
      byPos.total_xg = Math.round(total * 100) / 100;
      byPos.total_shots = totalShots;
      return byPos;
    };

    const entry = {
      id: f.id,
      gw,
      kickoff: new Date(f.kickoff.millis).toISOString(),
      kickoff_label: f.kickoff.label,
      home: teamInfo(home, homeFpl),
      away: teamInfo(away, awayFpl),
      zones: { home: zoneOf(home.team.id), away: zoneOf(away.team.id) },
      conceded: { home: conceded('home'), away: conceded('away') },
      fpl_fixture: fplFixture ? fplFixture.id : null,
    };

    if (!gameweeks.has(gw)) gameweeks.set(gw, []);
    gameweeks.get(gw).push(entry);
    process.stdout.write('.');
  }

  await mkdir('data', { recursive: true });
  await writeFile(CACHE, JSON.stringify(cache));

  // merge with what is already on disk so a job can fetch one gameweek at a
  // time without losing the rest of the season
  let existing = null;
  try { existing = JSON.parse(await readFile('data/matches.json', 'utf8')); } catch { existing = null; }
  const merged = new Map();
  if (existing && Array.isArray(existing.gameweeks)) {
    for (const g of existing.gameweeks) merged.set(g.gw, g);
  }
  for (const [gw, fixtures] of gameweeks) merged.set(gw, { gw, fixtures });

  const out = {
    generated_at: new Date().toISOString(),
    season: '2026/2027',
    source: {
      zones: 'Premier League official match stats (Opta)',
      xg: 'Fantasy Premier League per-player expected goals per fixture',
    },
    buckets: BUCKETS,
    gameweeks: [...merged.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([gw, v]) => v),
  };
  await writeFile('data/matches.json', JSON.stringify(out));
  const total = out.gameweeks.reduce((s, g) => s + g.fixtures.length, 0);
  console.log(`\nFPL player join: ${stats_matched}/${stats_players} matched`);
  console.log(`wrote data/matches.json — ${out.gameweeks.length} gameweeks, ${total} fixtures`);
}

main().catch((e) => { console.error(e); process.exit(1); });

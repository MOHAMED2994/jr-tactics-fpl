/**
 * One row per player per match — the only source the players and clubs tables
 * are allowed to read from, so every filter (period, venue, per-90, side)
 * recomputes the same numbers from the same rows instead of picking between
 * stored season totals.
 *
 * Sources joined here:
 *   FPL element-summary history  — round, fixture, home/away, minutes, points,
 *                                  goals, assists, xG, xA, xGI, bonus, bps,
 *                                  saves, clean sheets, conceded, defensive work
 *   FotMob match shot maps       — shots, shots inside the box per match
 *   FotMob match player stats    — touches in the opposition box per match
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
// apostrophes go before the collapse, so FPL's "Nott'm Forest" and FotMob's
// "Nottingham Forest" both land on the same key instead of drifting apart
const norm = (s) => (s || '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = {
  'manchester city': 'man city', 'manchester united': 'man utd', 'man united': 'man utd',
  'newcastle united': 'newcastle', 'leeds united': 'leeds', 'tottenham hotspur': 'spurs',
  tottenham: 'spurs', 'nottingham forest': 'nottm forest', 'nottm forest': 'nottm forest', 'nott m forest': 'nottm forest',
  'nott m forest': 'nottm forest', 'brighton and hove albion': 'brighton',
  'brighton hove albion': 'brighton', ipswich: 'ipswich town',
};
const key = (n) => ALIAS[norm(n)] || norm(n);

const readIf = async (p, fallback) => { try { return await read(p); } catch (e) { return fallback; } };

async function main() {
  const history = await read('data/history.json');
  const matches = await read('data/matches.json');
  const shots = await readIf('/tmp/matchshots.json', { matches: {} });
  const touches = await readIf('/tmp/touches.json', { matches: {} });
  const fmExtra = await readIf('/tmp/fm-player-matches.json', { matches: {} });
  const bf = await readIf('/tmp/bf_partial_saved.json', { structured: { matches: [] } });
  const fmTeams = await readIf('/tmp/fm_teams.json', {});
  const links = await readIf('/tmp/shotmap_links_final.json', { links: {} });
  const previous = await readIf('data/player-matches.json', null);
  const prevCols = (previous && previous.columns) || [];
  const prevPlayers = (previous && previous.players) || {};

  const fplByPid = new Map();
  for (const [fplId, rec] of Object.entries(links.links || {})) fplByPid.set(String(rec.pid), Number(fplId));

  // FotMob match -> fixture id. The match file keys fixtures by its own id, not
  // the FPL fixture id, so the join runs through what both sides know: the
  // gameweek, the two FPL team ids and which side was at home.
  const byTeams = new Map();
  for (const gw of matches.gameweeks || []) {
    for (const f of gw.fixtures || []) {
      if (!f.home || !f.away || f.home.fpl == null || f.away.fpl == null) continue;
      byTeams.set(`${f.gw}|${f.home.fpl}|${f.away.fpl}|1`, f.id);
      byTeams.set(`${f.gw}|${f.away.fpl}|${f.home.fpl}|0`, f.id);
    }
  }

  const matchClubs = {};
  for (const m of bf.structured.matches) {
    const ids = Object.keys(m.teams || {});
    if (ids.length !== 2) continue;
    const clubs = ids.map((id) => fmTeams[id]).filter(Boolean);
    if (clubs.length === 2) matchClubs[m.id] = [key(clubs[0]), key(clubs[1])].sort().join('|');
  }
  const fixturesByPair = new Map();
  for (const gw of matches.gameweeks || []) {
    for (const f of gw.fixtures || []) {
      if (!f.home || !f.away) continue;
      const k = [key(f.home.name), key(f.away.name)].sort().join('|');
      if (!fixturesByPair.has(k)) fixturesByPair.set(k, []);
      fixturesByPair.get(k).push(f);
    }
  }
  const fixtureOf = {};
  const pairSeen = new Map();
  const fmIds = [...new Set([...Object.keys(shots.matches || {}), ...Object.keys(touches.matches || {})])];
  for (const fmId of fmIds) {
    const pair = matchClubs[fmId];
    if (!pair) continue;
    const candidates = fixturesByPair.get(pair) || [];
    if (!candidates.length) continue;
    const seen = pairSeen.get(pair) || 0;
    pairSeen.set(pair, seen + 1);
    fixtureOf[fmId] = candidates[seen % candidates.length].id;
  }

  // per fixture: fplId -> { sh, ibox, xgFm, tb }
  const extra = {};
  const bump = (fx, fplId, field, value) => {
    if (fx == null || !fplId) return;
    extra[fx] = extra[fx] || {};
    const row = extra[fx][fplId] = extra[fx][fplId] || { sh: 0, ibox: 0, tb: 0, sot: 0, ch: 0, bcc: 0, bcm: 0, npxg: 0, spg: 0 };
    row[field] += Number(value) || 0;
  };
  for (const [fmId, perPlayer] of Object.entries(shots.matches || {})) {
    const fx = fixtureOf[fmId];
    if (fx == null) continue;
    for (const rec of Object.values(perPlayer)) {
      const fplId = fplByPid.get(String(rec.pid));
      if (!fplId) continue;
      bump(fx, fplId, 'sh', rec.shots);
      bump(fx, fplId, 'ibox', rec.ibox);
    }
  }
  for (const [fmId, perPlayer] of Object.entries(touches.matches || {})) {
    const fx = fixtureOf[fmId];
    if (fx == null) continue;
    for (const [pid, value] of Object.entries(perPlayer)) {
      const fplId = fplByPid.get(String(pid));
      if (!fplId) continue;
      bump(fx, fplId, 'tb', value);
    }
  }
  // shots on target, chances created, big chances, non-penalty xG, set-piece goals
  const FM_FIELDS = { sot: 'sot', ch: 'ch', bcc: 'bcc', bcm: 'bcm', npxg: 'npxg', spg: 'spg' };
  let fmMatches = 0;
  for (const [fmId, perPlayer] of Object.entries(fmExtra.matches || {})) {
    const fx = fixtureOf[fmId];
    if (fx == null) continue;
    fmMatches += 1;
    for (const [pid, rec] of Object.entries(perPlayer || {})) {
      const fplId = fplByPid.get(String(pid));
      if (!fplId) continue;
      for (const [src, dst] of Object.entries(FM_FIELDS)) {
        if (rec[src] != null) bump(fx, fplId, dst, rec[src]);
      }
    }
  }
  console.log(`per-match FotMob stats merged for ${fmMatches} matches`);

  const squad = await read('data/players.json');
  const teamOf = {};
  squad.forEach((pl) => { teamOf[pl.id] = pl.t; });

  // per-field carry-forward: whatever the raw caches on disk could not supply
  // (they are absent on a scheduled refresh) is taken from the published file
  // for the same fixture and player, so a refresh never blanks a column
  const prevIdx = {};
  prevCols.forEach((c, i) => { prevIdx[c] = i; });
  const prevExtra = {};
  Object.entries(prevPlayers).forEach(([fplId, rows]) => {
    (rows || []).forEach((r) => {
      const fx = r[prevIdx.fixture];
      const grab = (k) => (prevIdx[k] != null ? r[prevIdx[k]] : null);
      prevExtra[`${fx}|${fplId}`] = { sh: grab('sh'), ibox: grab('ibox'), tb: grab('tb'), sot: grab('sot'), ch: grab('ch'), bcc: grab('bcc'), bcm: grab('bcm'), npxg: grab('npxg'), spg: grab('spg') };
    });
  });
  const pick = (ex, prev, k) => {
    const v = ex ? ex[k] : null;
    if (v != null) return v;
    const pv = prev ? prev[k] : null;
    return pv == null ? null : pv;
  };

  const FIELDS = history.fields;
  const at = (row, name) => row[FIELDS.indexOf(name)];
  const players = {};
  let rows = 0;
  let withShots = 0;
  let withTouches = 0;

  for (const [fplId, list] of Object.entries(history.players)) {
    const out = [];
    for (const r of list) {
      const teamId = teamOf[fplId];
      const fixture = byTeams.get(`${at(r, 'round')}|${teamId}|${at(r, 'opponent_team')}|${at(r, 'was_home') ? 1 : 0}`) || at(r, 'fixture');
      const fixtureRow = extra[fixture] || null;
      const ex = fixtureRow ? (fixtureRow[fplId] || { sh: 0, ibox: 0, tb: 0, sot: 0, ch: 0, bcc: 0, bcm: 0, npxg: 0, spg: 0 }) : null;
      const covered = !!fixtureRow && (at(r, 'minutes') || 0) > 0;
      const pv = prevExtra[`${fixture}|${fplId}`] || null;
      if (covered) withShots += 1;
      if (covered && ex.tb) withTouches += 1;
      out.push([
        at(r, 'round'),                       // 0 gameweek
        fixture,                              // 1 fixture id
        at(r, 'was_home') ? 1 : 0,            // 2 home
        at(r, 'opponent_team'),               // 3 opponent team id
        at(r, 'minutes'),                     // 4
        at(r, 'total_points'),                // 5
        at(r, 'goals_scored'),                // 6
        at(r, 'assists'),                     // 7
        at(r, 'expected_goals'),              // 8
        at(r, 'expected_assists'),            // 9
        at(r, 'expected_goal_involvements'),  // 10
        at(r, 'bonus'),                       // 11
        at(r, 'bps'),                         // 12
        at(r, 'saves'),                       // 13
        at(r, 'clean_sheets'),                // 14
        at(r, 'goals_conceded'),              // 15
        at(r, 'defensive_contribution'),      // 16
        at(r, 'starts'),                      // 17
        at(r, 'yellow_cards'),                // 18
        at(r, 'red_cards'),                   // 19
        covered ? pick(ex, pv, 'sh') : (pv ? pv.sh : null),               // 20 shots
        covered ? pick(ex, pv, 'ibox') : (pv ? pv.ibox : null),           // 21 shots inside the box
        covered ? pick(ex, pv, 'tb') : (pv ? pv.tb : null),               // 22 touches in the opposition box
        covered ? pick(ex, pv, 'sot') : (pv ? pv.sot : null),             // 23 shots on target
        covered ? pick(ex, pv, 'ch') : (pv ? pv.ch : null),               // 24 chances created
        covered ? pick(ex, pv, 'bcc') : (pv ? pv.bcc : null),             // 25 big chances created
        covered ? pick(ex, pv, 'bcm') : (pv ? pv.bcm : null),             // 26 big chances missed
        covered ? pick(ex, pv, 'npxg') : (pv ? pv.npxg : null),           // 27 non-penalty xG
        covered ? pick(ex, pv, 'spg') : (pv ? pv.spg : null),             // 28 set-piece goals
      ]);
      rows += 1;
    }
    players[fplId] = out;
  }

  // safety: never replace a file that has per-match extras with one that has
  // none. That happens when the raw FotMob caches are gone and the carry
  // forward found nothing to carry, and it would blank six columns silently.
  const hadExtras = prevCols.includes('tb') && Object.values(prevPlayers).some((rows) => (rows || []).some((r) => r[22] != null));
  const hasExtras = Object.values(players).some((rows) => rows.some((r) => r[22] != null));
  if (hadExtras && !hasExtras) {
    console.error('refusing to write: this build has no per-match extras and the published file does; keeping the published file');
    process.exit(3);
  }

  await writeFile('data/player-matches.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    max_gw: history.maxGw,
    columns: ['gw', 'fixture', 'home', 'opp', 'min', 'pts', 'g', 'a', 'xg', 'xa', 'xgi', 'bon', 'bps',
      'sv', 'cs', 'gc', 'dc', 'st', 'yc', 'rc', 'sh', 'ibox', 'tb', 'sot', 'ch', 'bcc', 'bcm', 'npxg', 'spg'],
    players,
  }));

  console.log(`wrote data/player-matches.json — ${Object.keys(players).length} players, ${rows} player-match rows, ${withShots} with shots, ${withTouches} with touches`);
  const sample = players[Object.keys(players)[0]] || [];
  console.log('sample rows', sample.length, JSON.stringify(sample.slice(0, 2)));
}

main().catch((e) => { console.error(e); process.exit(1); });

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
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = {
  'manchester city': 'man city', 'manchester united': 'man utd', 'man united': 'man utd',
  'newcastle united': 'newcastle', 'leeds united': 'leeds', 'tottenham hotspur': 'spurs',
  tottenham: 'spurs', 'nottingham forest': 'nottm forest', 'nottm forest': 'nottm forest',
  'nott m forest': 'nottm forest', 'brighton and hove albion': 'brighton',
  'brighton hove albion': 'brighton', ipswich: 'ipswich town',
};
const key = (n) => ALIAS[norm(n)] || norm(n);

async function main() {
  const history = await read('data/history.json');
  const matches = await read('data/matches.json');
  const shots = await read('/tmp/matchshots.json');
  const touches = await read('/tmp/touches.json');
  let fmExtra = { matches: {} };
  try { fmExtra = await read('/tmp/fm-player-matches.json'); } catch (e) { console.warn('no per-match FotMob stats yet:', e.message); }
  const bf = await read('/tmp/bf_partial_saved.json');
  const fmTeams = await read('/tmp/fm_teams.json');
  const links = await read('/tmp/shotmap_links_final.json');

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
        covered ? ex.sh : null,               // 20 shots
        covered ? ex.ibox : null,             // 21 shots inside the box
        covered ? ex.tb : null,               // 22 touches in the opposition box
        covered ? ex.sot : null,              // 23 shots on target
        covered ? ex.ch : null,               // 24 chances created
        covered ? ex.bcc : null,              // 25 big chances created
        covered ? ex.bcm : null,              // 26 big chances missed
        covered ? ex.npxg : null,             // 27 non-penalty xG
        covered ? ex.spg : null,              // 28 set-piece goals
      ]);
      rows += 1;
    }
    players[fplId] = out;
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

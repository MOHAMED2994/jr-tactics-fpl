/**
 * Per-match set-piece and penalty goals, from the FotMob shot maps already
 * collected for the 181 Premier League matches. Writes three fields onto every
 * club-match row in data/club-matches.json so the clubs table can show goals
 * conceded from set pieces and penalties for/against as real per-match sums
 * instead of a season total sitting inside a filtered table.
 *
 * Reads: /tmp/fmshots.json   { matches: { fmMatchId: [[teamId, playerId, situation, eventType, minute], ...] } }
 *        /tmp/bf_partial_saved.json  (FotMob match id -> the two clubs)
 *        /tmp/fm_teams.json         (FotMob team id -> club name)
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const readIf = async (p, f) => { try { return await read(p); } catch (e) { return f; } };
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

const SET_PIECE = new Set(['FromCorner', 'SetPiece', 'FreeKick', 'ThrowInSetPiece', 'Corner']);

const extra = await readIf('data/fotmob-extra.json', { matches: {} });
const [shots, bf, fmTeams, matches, teams, cm] = await Promise.all([
  readIf('/tmp/fmshots.json', { matches: {} }),
  readIf('/tmp/bf_partial_saved.json', { structured: { matches: [] } }),
  readIf('/tmp/fm_teams.json', {}),
  read('data/matches.json'),
  read('data/teams.json'),
  read('data/club-matches.json'),
]);

if (!Object.keys(shots.matches || {}).length) {
  console.log('no shot map input in /tmp/fmshots.json — club-match rows left alone');
  process.exit(0);
}

// repo-held extra matches are merged in so a fresh sandbox keeps them
for (const [id, m] of Object.entries(extra.matches || {})) {
  if (m && m.shots) shots.matches[id] = m.shots;
  if (m && m.teams) {
    bf.structured = bf.structured || { matches: [] };
    bf.structured.matches = bf.structured.matches.filter((x) => String(x.id) !== String(id));
    bf.structured.matches.push({ id: String(id), n: 0, teams: m.teams });
  }
}

// FotMob match -> the two clubs, then -> our fixture id (same join the player
// rows use: same pair of clubs, fixtures in order)
const matchClubs = {};
for (const m of bf.structured.matches || []) {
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
const pairSeen = new Map();
const fixtureOf = {};
for (const fmId of Object.keys(shots.matches || {})) {
  const pair = matchClubs[fmId];
  if (!pair) continue;
  const cands = fixturesByPair.get(pair) || [];
  if (!cands.length) continue;
  const seen = pairSeen.get(pair) || 0;
  pairSeen.set(pair, seen + 1);
  fixtureOf[fmId] = cands[seen % cands.length].id;
}

const teamIdOf = new Map();
for (const t of teams) teamIdOf.set(key(t.name), t.id);
for (const t of teams) if (t.short) teamIdOf.set(key(t.short), t.id);

// per fixture per club: set-piece goals conceded, penalty goals conceded, penalties scored
// fallback: a match whose pair did not line up with the fixture list is still
// placed when exactly one fixture of that pair is still unassigned
const used = new Set(Object.values(fixtureOf));
const pairOfFixture = new Map();
for (const gw of matches.gameweeks || []) {
  for (const f of gw.fixtures || []) {
    if (!f.home || !f.away) continue;
    pairOfFixture.set(f.id, [key(f.home.name), key(f.away.name)].sort().join('|'));
  }
}
const assigned = new Set(Object.values(fixtureOf));
for (const fmId of Object.keys(shots.matches || {})) {
  if (fixtureOf[fmId] != null) continue;
  // the pair can come straight from the shot map when the match list missed it
  let pair = matchClubs[fmId];
  if (!pair) {
    const names = [...new Set((shots.matches[fmId] || []).map(([tid]) => fmTeams[tid]).filter(Boolean))];
    if (names.length === 2) pair = names.map(key).sort().join('|');
  }
  if (!pair) continue;
  const open = (fixturesByPair.get(pair) || []).filter((f) => !assigned.has(f.id));
  if (open.length === 1) { fixtureOf[fmId] = open[0].id; assigned.add(open[0].id); }
}

const perFixture = new Map();
let joined = 0;
let missing = 0;
for (const [fmId, list] of Object.entries(shots.matches || {})) {
  const fx = fixtureOf[fmId];
  if (fx == null) { missing += 1; continue; }
  joined += 1;
  const byTeam = new Map();
  for (const [fmTeam, situation, eventType] of list) {
    const t = teamIdOf.get(key(fmTeams[fmTeam] || ''));
    if (t == null) continue;
    const cur = byTeam.get(t) || { sp: 0, pen: 0 };
    const goal = eventType === 'Goal' || eventType === 'OwnGoal';
    if (goal && situation === 'Penalty') cur.pen += 1;
    else if (goal && SET_PIECE.has(situation)) cur.sp += 1;
    byTeam.set(t, cur);
  }
  const ids = [...byTeam.keys()];
  for (const t of ids) {
    const mine = byTeam.get(t);
    const opp = ids.find((x) => x !== t);
    const o = opp != null ? byTeam.get(opp) : { sp: 0, pen: 0 };
    perFixture.set(`${fx}|${t}`, { sp: mine.sp, pen_for: mine.pen, pen_against: o.pen });
  }
}

let filled = 0;
for (const r of cm.rows || []) {
  const hit = perFixture.get(`${r.f}|${r.t}`);
  if (!hit) { r.sp_conceded = null; r.pen_for = null; r.pen_against = null; continue; }
  r.sp_conceded = hit.sp;
  r.pen_for = hit.pen_for;
  r.pen_against = hit.pen_against;
  filled += 1;
}
cm.fields = [...new Set([...(cm.fields || []), 'sp_conceded', 'pen_for', 'pen_against'])];
await writeFile('data/club-matches.json', JSON.stringify(cm));
console.log(`fotmob matches ${Object.keys(shots.matches || {}).length}, joined ${joined}, unmatched ${missing}`);
console.log(`club-match rows filled ${filled} of ${(cm.rows || []).length}`);
const tot = (k) => (cm.rows || []).reduce((a, r) => a + (Number(r[k]) || 0), 0);
console.log('totals  set-piece conceded', tot('sp_conceded'), '| pens for', tot('pen_for'), '| pens against', tot('pen_against'));

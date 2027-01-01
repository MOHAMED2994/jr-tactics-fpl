// Maps FotMob per-match per-player shot counts onto Premier League fixture ids
// and FPL player ids, so the match page can show shots by position.
//
// Two joins are needed: the match (FotMob match id -> PL fixture id, by the pair
// of clubs) and the player (FotMob player id -> FPL element id, from the same
// link table the players table uses).
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = {
  'manchester city': 'man city',
  'manchester united': 'man utd',
  'man united': 'man utd',
  'newcastle united': 'newcastle',
  'leeds united': 'leeds',
  'tottenham hotspur': 'spurs',
  tottenham: 'spurs',
  'nottingham forest': 'nottm forest',
  'nottm forest': 'nottm forest',
  'nott m forest': 'nottm forest',
  'brighton and hove albion': 'brighton',
  'brighton hove albion': 'brighton',
  ipswich: 'ipswich town',
};
const key = (n) => ALIAS[norm(n)] || norm(n);

async function main() {
  const shots = await read('/tmp/matchshots.json');          // {ok, fail, matches: {fmMatchId: {pid: {...}}}}
  const bf = await read('/tmp/bf_partial_saved.json');       // match -> team ids
  const fmTeams = await read('/tmp/fm_teams.json');          // fotmob team id -> club name
  const links = await read('/tmp/shotmap_links_final.json'); // fpl id -> {pid,...}
  const matches = await read('data/matches.json');

  // fpl element id -> fotmob player id
  const fplByPid = new Map();
  for (const [fplId, rec] of Object.entries(links.links || {})) fplByPid.set(String(rec.pid), Number(fplId));

  // fixture lookup by unordered club pair
  const fixtures = [];
  for (const gw of matches.gameweeks || []) for (const f of gw.fixtures || []) {
    if (f.home && f.away) fixtures.push(f);
  }
  const byPair = new Map();
  for (const f of fixtures) {
    const k = [key(f.home.name), key(f.away.name)].sort().join('|');
    if (!byPair.has(k)) byPair.set(k, []);
    byPair.get(k).push(f);
  }

  const matchClubs = {};
  for (const m of bf.structured.matches) {
    const ids = Object.keys(m.teams || {});
    if (ids.length !== 2) continue;
    const clubs = ids.map((id) => fmTeams[id]).filter(Boolean);
    if (clubs.length !== 2) continue;
    matchClubs[m.id] = [key(clubs[0]), key(clubs[1])].sort().join('|');
  }

  const pairSeen = new Map();
  const out = {};
  let matchedMatches = 0, matchedPlayers = 0, unmatchedPlayers = 0;
  for (const [fmMatchId, perPlayer] of Object.entries(shots.matches || {})) {
    const pair = matchClubs[fmMatchId];
    if (!pair) continue;
    const candidates = byPair.get(pair) || [];
    if (!candidates.length) continue;
    // the same pair of clubs meets twice, home and away, so take the next
    // fixture for that pair in the order the match list walks the season
    const seen = pairSeen.get(pair) || 0;
    pairSeen.set(pair, seen + 1);
    const fixture = candidates[seen % candidates.length];
    const row = {};
    for (const rec of Object.values(perPlayer)) {
      const fplId = fplByPid.get(String(rec.pid));
      if (!fplId) { unmatchedPlayers += 1; continue; }
      row[fplId] = (row[fplId] || 0) + rec.shots;
      matchedPlayers += 1;
    }
    out[fixture.id] = row;
    matchedMatches += 1;
  }

  await writeFile('data/match-shots.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'FotMob shot maps per match, joined to Premier League fixtures and FPL players',
    matches: out,
  }));
  console.log(`wrote data/match-shots.json — ${matchedMatches} fixtures, ${matchedPlayers} player-match rows, ${unmatchedPlayers} unmatched players`);
  const first = Object.entries(out)[0];
  if (first) console.log('sample fixture', first[0], JSON.stringify(Object.entries(first[1]).slice(0, 5)));
}

main().catch((e) => { console.error(e); process.exit(1); });

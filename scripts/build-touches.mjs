// Season touches inside the opposition box per player.
//
// FotMob's match page carries "Touches in opposition box" for every player in
// every match (key touches_opp_box). Summing it over all played matches gives the
// season total the players table shows, joined to the FPL element through the same
// FotMob-player-id link table the shot columns use.
import { readFile, writeFile } from 'node:fs/promises';

async function main() {
  const raw = JSON.parse(await readFile('/tmp/touches.json', 'utf8'));
  const links = JSON.parse(await readFile('/tmp/shotmap_links_final.json', 'utf8'));
  const matches = raw.matches || {};

  const fplByPid = new Map();
  for (const [fplId, rec] of Object.entries(links.links || {})) fplByPid.set(String(rec.pid), Number(fplId));

  const totals = {};
  const perMatch = {};
  let matchedMatches = 0, matchedRows = 0, unmatchedPlayers = 0;

  for (const [matchId, perPlayer] of Object.entries(matches)) {
    if (!perPlayer || !Object.keys(perPlayer).length) continue;
    matchedMatches += 1;
    const row = {};
    for (const [pid, value] of Object.entries(perPlayer)) {
      const fplId = fplByPid.get(String(pid));
      if (!fplId) { unmatchedPlayers += 1; continue; }
      totals[fplId] = (totals[fplId] || 0) + Number(value || 0);
      row[fplId] = Number(value || 0);
      matchedRows += 1;
    }
    perMatch[matchId] = row;
  }

  await writeFile('data/touches.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'FotMob match pages, touches in the opposition box summed over every played match',
    matches_covered: matchedMatches,
    players: totals,
  }));

  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.log(`wrote data/touches.json — ${Object.keys(totals).length} players from ${matchedMatches} matches (${matchedRows} player-match rows, ${unmatchedPlayers} unmatched)`);
  console.log('top:', top.map(([id, v]) => `${id}:${v}`).join(' '));
}

main().catch((e) => { console.error(e); process.exit(1); });

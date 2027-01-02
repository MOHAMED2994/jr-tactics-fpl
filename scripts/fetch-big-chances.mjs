/**
 * Big chances per player — the one set of numbers on the site that is a season
 * total rather than a per-match sum.
 *
 * FotMob's per-match player payload carries big chances at team level only, so
 * there is no per-match player split to sum. The Premier League's own ranked
 * player feed does publish them per player for the season, so that is what this
 * reads, and the site labels these three tiles as season figures.
 *
 *   big_chance_scored  — big chances taken
 *   big_chance_missed  — big chances missed
 *   big_chance_created — big chances created for others
 *
 * Players are joined on the Opta id, which FPL carries as the element `code`.
 */
import { readFile, writeFile } from 'node:fs/promises';

const PL = 'https://footballapi.pulselive.com/football';
const COMP_SEASON = 841;
const HDRS = {
  Origin: 'https://www.premierleague.com', Referer: 'https://www.premierleague.com/',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};
const ENTITIES = ['big_chance_scored', 'big_chance_missed', 'big_chance_created'];

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));

async function ranked(entity) {
  const rows = {};
  for (let page = 0; page < 8; page += 1) {
    const url = `${PL}/stats/ranked/players/${entity}?comps=1&compSeasons=${COMP_SEASON}&page=${page}&pageSize=100&altIds=true`;
    const res = await fetch(url, { headers: HDRS, signal: AbortSignal.timeout(25000) });
    if (!res.ok) throw new Error(`${entity} page ${page} -> HTTP ${res.status}`);
    const d = await res.json();
    const list = (d.stats && d.stats.content) || [];
    for (const it of list) {
      const opta = it.owner && it.owner.altIds && it.owner.altIds.opta;
      if (!opta) continue;
      rows[String(opta).replace(/^p/, '')] = Number(it.value) || 0;
    }
    const pages = (d.stats && d.stats.pageInfo && d.stats.pageInfo.numPages) || 1;
    if (page + 1 >= pages || !list.length) break;
  }
  return rows;
}

const players = await read('data/players.json');
const byCode = new Map(players.map((p) => [String(p.code), p]));
const out = {};
for (const entity of ENTITIES) out[entity] = await ranked(entity);

const merged = {};
for (const p of players) {
  const scored = out.big_chance_scored[String(p.code)];
  const missed = out.big_chance_missed[String(p.code)];
  const created = out.big_chance_created[String(p.code)];
  if (scored == null && missed == null && created == null) continue;
  merged[p.id] = {
    bcs: scored == null ? null : scored,
    bcm: missed == null ? null : missed,
    bcc: created == null ? null : created,
  };
}

await writeFile('data/big-chances.json', JSON.stringify({
  generated_at: new Date().toISOString(),
  source: 'Premier League ranked player stats (Opta), season totals',
  season: '2026/27',
  note: 'Season totals, not per-match sums: FotMob has no per-player big-chance split per match.',
  players: merged,
}));

const h = players.find((p) => /Haaland/.test(p.s || ''));
console.log(`big chances for ${Object.keys(merged).length} players`);
if (h) console.log('Haaland', JSON.stringify(merged[h.id]), '| mapped', byCode.size);

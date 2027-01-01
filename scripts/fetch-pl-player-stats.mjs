// Season totals per player from the Premier League's own statistics feed.
//
// FPL publishes points, price, ownership, minutes, goals, assists, xG, xA, xGI,
// big chances, defensive contribution and saves, but it has no shot counts. The
// Premier League ranked feed does have them, as season totals per player, so
// they live here and are joined to FPL players by Opta id: FPL's element `code`
// is the same number the Premier League feed returns as `altIds.opta` ("p223094").
//
// Everything in this file is a season total. It cannot be cut by gameweek or by
// venue, so the site only shows these columns when the period is the whole
// season.
import { writeFile, mkdir } from 'node:fs/promises';

const PL = 'https://footballapi.pulselive.com/football';
const COMP_SEASON = 841;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDRS = { Origin: 'https://www.premierleague.com', Referer: 'https://www.premierleague.com/', 'User-Agent': UA, Accept: 'application/json' };

const ENTITIES = {
  total_scoring_att: 'shots',
  ontarget_scoring_att: 'shots_on_target',
  total_att_assist: 'chances_created',
  big_chance_created: 'big_chances_created',
  big_chance_missed: 'big_chances_missed',
  att_pen_goal: 'penalty_goals',
  total_tackle: 'tackles',
  interception: 'interceptions',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: HDRS });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw err;
      await sleep(700 * (i + 1));
    }
  }
}

async function ranked(entity) {
  const rows = [];
  for (let page = 0; page < 12; page++) {
    const d = await getJSON(`${PL}/stats/ranked/players/${entity}?comps=1&compSeasons=${COMP_SEASON}&page=${page}&pageSize=100&altIds=true`);
    const stats = d.stats || {};
    rows.push(...(stats.content || []));
    const info = stats.pageInfo || {};
    if (page + 1 >= (info.numPages || 1)) break;
  }
  return rows;
}

async function main() {
  const players = {};
  const found = {};
  // The ranked feed lists only players with a value, so a player who took no
  // shot and missed no big chance is simply absent. Fill every entity with 0
  // for anyone the feed does mention, so the table shows a real 0 rather than
  // an empty cell for a count that genuinely happened zero times.
  const allKeys = Object.values(ENTITIES);
  for (const [entity, key] of Object.entries(ENTITIES)) {
    const rows = await ranked(entity);
    found[key] = rows.length;
    for (const row of rows) {
      const owner = row.owner || {};
      const opta = owner.altIds && owner.altIds.opta ? String(owner.altIds.opta).replace(/^p/, '') : null;
      if (!opta) continue;
      const rec = players[opta] || (players[opta] = {});
      rec[key] = row.value;
    }
  }
  for (const rec of Object.values(players)) {
    for (const key of allKeys) if (rec[key] == null) rec[key] = 0;
  }
  await mkdir('data', { recursive: true });
  await writeFile('data/pl-players.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    season: '2026/2027',
    source: 'Premier League official statistics feed (Opta), season totals per player',
    scope: 'season totals — not filterable by gameweek or venue',
    entities: found,
    players,
  }));
  console.log(`wrote data/pl-players.json — ${Object.keys(players).length} players`, found);
}

main().catch((e) => { console.error(e); process.exit(1); });

// Builds data/history.json: every player's gameweek-by-gameweek record, which
// the players table needs for its period filter (last N gameweeks), its
// home/away toggle and its per-90 toggle.
//
// Source: the official Fantasy Premier League API, element-summary history.
// Each row is one player in one match: gameweek, fixture id, home/away,
// opponent, minutes, points and the attacking and defensive numbers.
//
// The file is written incrementally so a job can fetch in chunks and resume.
import { writeFile, readFile, mkdir } from 'node:fs/promises';

const FPL = 'https://fantasy.premierleague.com/api';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'data/history.json';
const BUDGET_MS = Number(process.argv.includes('--budget') ? process.argv[process.argv.indexOf('--budget') + 1] : 100) * 1000;

const FIELDS = [
  'round', 'fixture', 'was_home', 'opponent_team', 'minutes', 'total_points',
  'goals_scored', 'assists', 'expected_goals', 'expected_assists', 'expected_goal_involvements',
  'bonus', 'bps', 'threat', 'creativity', 'influence', 'ict_index',
  'saves', 'clean_sheets', 'goals_conceded', 'yellow_cards', 'red_cards',
  'penalties_missed', 'penalties_saved', 'own_goals', 'starts', 'tackles',
  'clearances_blocks_interceptions', 'recoveries', 'defensive_contribution',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(600 * (i + 1));
    }
  }
}

async function load() {
  try { return JSON.parse(await readFile(OUT, 'utf8')); } catch { return null; }
}

async function main() {
  const started = Date.now();
  const bootstrap = await getJSON(`${FPL}/bootstrap-static/`);
  const elements = bootstrap.elements.map((e) => e.id);
  const finishedGw = (bootstrap.events || []).filter((e) => e.finished).reduce((m, e) => Math.max(m, e.id), 0);

  let data = await load();
  // Only rebuild when a gameweek has finished since the last build, so a
  // ten-minute schedule does not re-fetch 695 players every cycle.
  if (data && data.maxGw >= finishedGw && Object.keys(data.players || {}).length >= elements.length * 0.95) {
    console.log(`history is current through GW ${data.maxGw} — nothing to fetch`);
    return;
  }
  if (data) data.players = {};   // a new gameweek finished: rebuild every player
  if (!data) {
    data = {
      generated_at: new Date().toISOString(),
      source: 'Fantasy Premier League API — element-summary history',
      fields: FIELDS,
      maxGw: 0,
      players: {},
    };
  }

  let fetched = 0;
  let missing = 0;
  for (const id of elements) {
    if (data.players[id]) continue;
    if (Date.now() - started > BUDGET_MS) break;
    try {
      const d = await getJSON(`${FPL}/element-summary/${id}/`);
      data.players[id] = (d.history || []).map((row) => FIELDS.map((f) => {
        const v = row[f];
        if (v == null) return null;
        if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
        return v;
      }));
      fetched += 1;
    } catch (e) {
      missing += 1;
      console.warn('skip', id, e.message);
    }
  }

  data.generated_at = new Date().toISOString();
  data.maxGw = finishedGw;
  await mkdir('data', { recursive: true });
  await writeFile(OUT, JSON.stringify(data));
  const have = Object.keys(data.players).length;
  console.log(`fetched ${fetched}, skipped ${missing}, have ${have}/${elements.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

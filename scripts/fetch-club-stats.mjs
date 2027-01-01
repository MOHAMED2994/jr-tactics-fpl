// Per-club, per-match Opta numbers from the Premier League's own match stats feed.
//
// The ranked player feed has no team-level equivalent (its team endpoint 404s),
// but every match stats payload carries both teams' full Opta metric set, so a
// club's season totals are the sum over its matches. Anything a club concedes is
// the opponent's own number in the same payload, which keeps for and against on
// exactly the same definition.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const PL = 'https://footballapi.pulselive.com/football';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDRS = { Origin: 'https://www.premierleague.com', Referer: 'https://www.premierleague.com/', 'User-Agent': UA, Accept: 'application/json' };

const FIELDS = [
  'goals', 'goals_conceded', 'goals_openplay', 'total_scoring_att', 'ontarget_scoring_att', 'attempts_ibox', 'attempts_obox',
  'big_chance_created', 'big_chance_scored', 'big_chance_missed', 'total_att_assist',
  'attempts_conceded_ibox', 'attempts_conceded_obox', 'touches_in_opp_box', 'ppda',
  'possession_percentage', 'total_pass', 'interceptions_in_box', 'saves', 'goals_ibox',
  'expected_goals', 'expected_goals_conceded', 'goals_from_set_piece', 'goals_conceded_from_set_piece',
  'penalty_goals', 'penalty_conceded', 'attempts_conceded_total', 'assists_total',
];
const AVG = new Set(['ppda', 'possession_percentage']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getMatch(id, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`${PL}/stats/match/${id}`, { headers: HDRS, signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw err;
      await sleep(600 * (i + 1));
    }
  }
}

function metricsFor(payload, teamId) {
  const rows = (payload.content || payload).data?.[String(teamId)]?.M || [];
  const out = {};
  for (const row of rows) if (row && row.name) out[row.name] = row.value;
  return out;
}

async function main() {
  const matches = JSON.parse(await readFile('data/matches.json', 'utf8'));
  const fixtures = [];
  for (const gw of matches.gameweeks || []) {
    for (const f of gw.fixtures || []) {
      if (f.home && f.away && f.home.score != null && f.away.score != null) fixtures.push(f);
    }
  }
  console.log(`fetching ${fixtures.length} match stat payloads`);

  const clubs = {};
  // every club's own numbers, one row per match: the clubs tab filters by
  // gameweek window and by venue, so the season totals above must be
  // reproducible from these rows rather than trusted on their own
  const perMatch = [];
  const blank = () => {
    const o = { matches: 0 };
    for (const k of FIELDS) o[k] = 0;
    o.ppda_sum = 0;
    o.possession_sum = 0;
    return o;
  };
  const seenNames = new Set();
  let ok = 0;
  const failed = [];

  const queue = [...fixtures];
  const worker = async () => {
    while (queue.length) {
      const f = queue.shift();
      try {
        const payload = await getMatch(f.id);
        const home = metricsFor(payload, f.home.id);
        const away = metricsFor(payload, f.away.id);
        Object.keys(home).forEach((k) => seenNames.add(k));
        const sides = [[f.home, home, away], [f.away, away, home]];
        for (const [team, own, opp] of sides) {
          const c = clubs[team.fpl] || (clubs[team.fpl] = { ...blank(), name: team.name, against: blank() });
          c.matches += 1;
          c.against.matches += 1;
          for (const k of FIELDS) {
            const v = Number(own[k]);
            const ov = Number(opp[k]);
            if (Number.isFinite(v)) c[k] += v;
            if (Number.isFinite(ov)) c.against[k] += ov;
          }
          const row = { f: f.id, gw: f.gw, t: team.fpl, opp: (team === f.home ? f.away : f.home).fpl, home: team === f.home ? 1 : 0 };
          for (const k of FIELDS) {
            const v = Number(own[k]);
            row[k] = Number.isFinite(v) ? v : null;
          }
          const num = (x) => { const v = Number(x); return Number.isFinite(v) ? v : null; };
          row.att_conceded = num(opp.total_scoring_att);
          row.chances_faced = num(opp.total_att_assist);
          row.big_faced = num(opp.big_chance_created);
          row.touches_faced = num(opp.touches_in_opp_box);
          perMatch.push(row);
          if (Number.isFinite(Number(own.ppda))) c.ppda_sum += Number(own.ppda);
          if (Number.isFinite(Number(own.possession_percentage))) c.possession_sum += Number(own.possession_percentage);
        }
        ok += 1;
      } catch (err) {
        failed.push(`${f.id}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  for (const c of Object.values(clubs)) {
    c.ppda = c.matches ? +(c.ppda_sum / c.matches).toFixed(2) : null;
    c.possession = c.matches ? +(c.possession_sum / c.matches).toFixed(1) : null;
    delete c.ppda_sum;
    delete c.possession_sum;
  }

  await mkdir('data', { recursive: true });
  await writeFile('data/club-matches.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'Premier League official match stats (Opta), one row per club per match',
    fields: FIELDS,
    rows: perMatch,
  }));
  console.log(`wrote data/club-matches.json — ${perMatch.length} club-match rows`);
  await writeFile('data/clubs-stats.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'Premier League official match stats (Opta), summed over every played match',
    matches: ok,
    fields: FIELDS,
    teams: clubs,
  }));
  console.log(`wrote data/clubs-stats.json — ${Object.keys(clubs).length} clubs from ${ok}/${fixtures.length} matches, ${failed.length} failed`);
  if (failed.length) console.log(failed.slice(0, 5).join(' | '));
  console.log('metric names seen:', seenNames.size);
  const probe = Object.values(clubs)[0];
  if (probe) console.log('sample', probe.name, JSON.stringify({ goals: probe.goals, x: probe.big_chance_created, ppda: probe.ppda, touches: probe.touches_in_opp_box, conceded: probe.against.goals }));
}

main().catch((e) => { console.error(e); process.exit(1); });

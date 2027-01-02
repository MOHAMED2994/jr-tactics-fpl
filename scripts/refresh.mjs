/**
 * Refresh guard + data run for JRTactics.
 *
 * GitHub's scheduled workflow is disabled, so a wake drives the refresh from
 * here instead. The whole point of this file is to make a quiet cycle free:
 * it fingerprints the FPL bootstrap before doing any work, and if nothing has
 * moved since the last run it exits without touching data/ or git.
 *
 * Exit codes: 0 = refreshed (data/ changed, ready to commit and push),
 *             2 = nothing changed, no commit, 1 = the run failed.
 */
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const BS = 'https://fantasy.premierleague.com/api/bootstrap-static/';
// Second, independent feed: the Premier League's own fixtures list reports a
// match finished even when the FPL numbers have not moved yet, so a cycle is not
// blind to a single source going quiet.
const PL = 'https://footballapi.pulselive.com/football';
const COMP_SEASON = 841; // 2026/27
const PL_HDRS = {
  Origin: 'https://www.premierleague.com', Referer: 'https://www.premierleague.com/',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};
const FX = 'https://fantasy.premierleague.com/api/fixtures/';
const UA = 'jrtactics-data/1.0 (+https://github.com/MOHAMED2994/jr-tactics-fpl)';

const getJson = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
};

const sum = (rows, key) => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0);

function plFingerprint(d) {
  const list = (d && d.content) || [];
  const done = list.filter((f) => f.status === 'C');
  const goals = done.reduce((a, f) => a + (Number(f.teams[0].score) || 0) + (Number(f.teams[1].score) || 0), 0);
  return `${done.length}:${goals}`;
}

function fingerprint(bs, fixtures) {
  return [
    sum(bs.elements, 'total_points'),
    sum(bs.elements, 'minutes'),
    sum(bs.elements, 'bonus'),
    sum(bs.elements, 'bps'),
    sum(bs.elements, 'goals_scored'),
    bs.events.filter((e) => e.finished).length,
    fixtures.filter((f) => f.finished_provisional || f.finished).length,
    // live clock: a running match changes minute by minute even when nothing
    // else moves, and the fixtures strip shows that minute
    fixtures.filter((f) => f.started && !f.finished && !f.finished_provisional).length,
    fixtures.reduce((a, f) => a + (f.started && !f.finished ? (f.minutes || 0) : 0), 0),
  ].join(':');
}

async function main() {
  // every completed fixture, paged, so the count and the goal total move the
  // moment one more match is played
  const getPl = async () => {
    const all = [];
    for (let page = 0; page < 8; page += 1) {
      const url = `${PL}/fixtures?comps=1&compSeasons=${COMP_SEASON}&page=${page}&pageSize=100&sort=asc&statuses=C&altIds=true`;
      const res = await fetch(url, { headers: PL_HDRS, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`PL -> HTTP ${res.status}`);
      const d = await res.json();
      const list = d.content || [];
      all.push(...list);
      const pages = (d.pageInfo && d.pageInfo.numPages) || 1;
      if (page + 1 >= pages || !list.length) break;
    }
    return { content: all };
  };
  const [bsRes, fxRes, espnRes] = await Promise.allSettled([getJson(BS), getJson(FX), getPl()]);
  if (bsRes.status !== 'fulfilled' || fxRes.status !== 'fulfilled') {
    console.error('FPL API unavailable:', (bsRes.reason || fxRes.reason || {}).message || 'unknown');
    process.exit(1);
  }
  const bs = bsRes.value;
  const fixtures = fxRes.value;
  const pl = espnRes.status === 'fulfilled' ? plFingerprint(espnRes.value) : 'pl:down';
  const fp = `${fingerprint(bs, fixtures)}|pl:${pl}`;

  let previous = null;
  try {
    previous = JSON.parse(await readFile('data/meta.json', 'utf8')).fingerprint || null;
  } catch (err) {
    console.warn('could not read the previous fingerprint:', err.message);
  }

  if (previous && previous === fp) {
    console.log(`NOCHANGE ${fp}`);
    process.exit(2);
  }

  console.log(`CHANGED previous=${previous || 'none'} now=${fp}`);

  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/fetch.mjs'], {
      stdio: 'inherit',
      env: { ...process.env, JR_FINGERPRINT: fp },
    });
    child.on('close', resolve);
    child.on('error', (err) => { console.error('fetch.mjs could not start:', err.message); resolve(1); });
  });

  if (code !== 0) {
    console.error(`fetch.mjs exited with ${code}`);
    process.exit(1);
  }
  console.log(`REFRESHED ${fp}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

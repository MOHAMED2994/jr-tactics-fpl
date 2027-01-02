/**
 * JRTACTICS data fetcher.
 *
 * Pulls the official Fantasy Premier League API and writes trimmed JSON into ./data.
 * Runs on a GitHub Actions schedule; the site reads those files from its own domain.
 * No dependencies, no API keys.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { spawn } from 'node:child_process';

const API = 'https://fantasy.premierleague.com/api';
const OUT = 'data';
const FEATURED = [41311];        // entry IDs that always get a prebuilt JSON file
const OVERALL_LEAGUE = 314;      // the overall classic league
const TOP_ENTRIES = 20;          // how many top overall managers to preload
const NEXT_FIXTURE_GWS = 6;      // how many gameweeks of fixtures to publish
const UA = 'jrtactics-data/1.0 (+https://github.com/MOHAMED2994/jrtactics)';

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

const FALLBACK_BASE = 'https://r.jina.ai/https://fantasy.premierleague.com/api';

/* A plain fetch with exponential backoff, then a reader-proxy fallback.
   GitHub's runners are sometimes refused by the FPL API while ordinary
   addresses get through, so one retry path is not enough. */
async function getOnce(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res;
}

async function get(path, tries = 4) {
  let lastErr;
  const backoff = [1500, 5000, 12000, 25000];
  for (let i = 0; i < tries; i++) {
    try {
      const res = await getOnce(API + path);
      return await res.json();
    } catch (err) {
      lastErr = err;
      console.warn(`try ${i + 1}/${tries} failed for ${path}: ${err.message}`);
      if (i < tries - 1) await new Promise((r) => setTimeout(r, backoff[Math.min(i, backoff.length - 1)]));
    }
  }
  try {
    const res = await getOnce(FALLBACK_BASE + path);
    const text = await res.text();
    const parsed = JSON.parse(text);
    usedFallback = true;
    console.warn(`fallback source used for ${path}`);
    return parsed;
  } catch (err) {
    console.error(`fallback source also failed for ${path}: ${err.message}`);
  }
  throw lastErr;
}

let usedFallback = false;

async function writeJson(file, data, pretty = false) {
  const path = `${OUT}/${file}`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, (pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)) + '\n');
  console.log('wrote', path);
}

function trimPlayer(p) {
  return {
    id: p.id,
    n: p.web_name,
    f: p.first_name,
    s: p.second_name,
    t: p.team,
    p: p.element_type,
    c: p.now_cost,
    pts: p.total_points,
    ep: p.event_points,
    form: num(p.form),
    ppg: num(p.points_per_game),
    min: p.minutes,
    g: p.goals_scored,
    a: p.assists,
    cs: p.clean_sheets,
    gc: p.goals_conceded,
    xg: num(p.expected_goals),
    xa: num(p.expected_assists),
    own: num(p.selected_by_percent),
    st: p.status,
    news: p.news || '',
    ch: p.chance_of_playing_next_round,
    bon: p.bonus,
    bps: p.bps,
    ict: num(p.ict_index),
    sv: p.saves,
    dc: p.defensive_contribution == null ? 0 : p.defensive_contribution,
    xgi: num(p.expected_goal_involvements),
    yc: p.yellow_cards,
    rc: p.red_cards,
    tin: p.transfers_in_event,
    tout: p.transfers_out_event,
    code: p.code,
  };
}

async function fetchEntry(id, gw) {
  const entry = await get(`/entry/${id}/`);
  const [history, picks] = await Promise.all([
    get(`/entry/${id}/history/`).catch(() => null),
    gw ? get(`/entry/${id}/event/${gw}/picks/`).catch(() => null) : null,
  ]);
  return {
    id,
    profile: {
      name: entry.name,
      first: entry.player_first_name,
      last: entry.player_last_name,
      region: entry.player_region_name,
      fav: entry.favourite_team,
      years: entry.years_active,
    },
    summary: {
      points: entry.summary_overall_points,
      event_points: entry.summary_event_points,
      event_rank: entry.summary_event_rank,
      overall_rank: entry.summary_overall_rank,
    },
    picks: picks
      ? {
          active_chip: picks.active_chip,
          entry_history: picks.entry_history,
          players: (picks.picks || []).map((p) => ({
            e: p.element,
            pos: p.position,
            mult: p.multiplier,
            c: p.is_captain,
            v: p.is_vice_captain,
            type: p.element_type,
          })),
        }
      : null,
    leagues: ((entry.leagues && entry.leagues.classic) || []).map((l) => ({
      id: l.id,
      name: l.name,
      rank: l.entry_rank,
      last: l.entry_last_rank,
      count: l.rank_count,
    })),
    chips: ((history && history.chips) || []).map((c) => ({ name: c.name, event: c.event })),
    current: ((history && history.current) || []).map((h) => ({
      e: h.event,
      pts: h.points,
      total: h.total_points,
      rank: h.overall_rank,
      transfers: h.event_transfers,
      cost: h.event_transfers_cost,
      bank: h.bank,
      value: h.value,
    })),
  };
}

function buildTable(teams, fixtures) {
  const rows = new Map();
  teams.forEach((t) =>
    rows.set(t.id, {
      id: t.id,
      name: t.name,
      short: t.short_name,
      code: t.code,
      played: 0, win: 0, draw: 0, loss: 0,
      gf: 0, ga: 0, gd: 0, pts: 0,
      form: '',
      strength: t.strength,
      pos: 0,
    })
  );
  fixtures
    .filter((f) => f.finished && f.team_h_score != null && f.team_a_score != null)
    .sort((a, b) => (a.event || 0) - (b.event || 0))
    .forEach((f) => {
      const h = rows.get(f.team_h);
      const a = rows.get(f.team_a);
      if (!h || !a) return;
      h.played++; a.played++;
      h.gf += f.team_h_score; h.ga += f.team_a_score;
      a.gf += f.team_a_score; a.ga += f.team_h_score;
      if (f.team_h_score > f.team_a_score) { h.win++; h.pts += 3; a.loss++; h.form += 'W'; a.form += 'L'; }
      else if (f.team_h_score < f.team_a_score) { a.win++; a.pts += 3; h.loss++; a.form += 'W'; h.form += 'L'; }
      else { h.draw++; a.draw++; h.pts++; a.pts++; h.form += 'D'; a.form += 'D'; }
    });
  const list = [...rows.values()];
  list.forEach((r) => (r.gd = r.gf - r.ga));
  list.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
  list.forEach((r, i) => {
    r.pos = i + 1;
    r.form = r.form.slice(-5);
  });
  return list;
}

async function main() {
  console.log('fetching bootstrap + fixtures');
  const [bs, fixtures] = await Promise.all([get('/bootstrap-static/'), get('/fixtures/')]);

  const current = bs.events.find((e) => e.is_current) || [...bs.events].reverse().find((e) => e.finished);
  const next = bs.events.find((e) => e.is_next);
  const gw = current ? current.id : next ? next.id - 1 : 1;
  // Keep the gameweek that is being played in the published set until the
  // gameweek ends, so the fixtures strip stays on it through the whole gameweek
  // instead of jumping to the next one at the first kickoff. "Ends" = its last
  // match finished and eight hours have passed since that kickoff; after that
  // the strip moves on to the next gameweek.
  const curId = current && !current.finished ? current.id : null;
  const curFx = curId ? fixtures.filter((f) => f.event === curId) : [];
  const curLive = curFx.some((f) => !(f.finished || f.finished_provisional));
  const lastKo = curFx.reduce((m, f) => Math.max(m, Date.parse(f.kickoff_time) || 0), 0);
  const keepCurrent = curId && (curLive || (lastKo && Date.now() - lastKo < 8 * 3600 * 1000));
  const fromEvent = keepCurrent ? curId : next ? next.id : current ? current.id : 1;
  const seasonStart = new Date(bs.events[0].deadline_time).getUTCFullYear();

  const meta = {
    generated_at: new Date().toISOString(),
    source: usedFallback ? 'fallback' : 'direct',
    fingerprint: process.env.JR_FINGERPRINT || null,
    season: `${seasonStart}/${String((seasonStart + 1) % 100).padStart(2, '0')}`,
    current_event: current ? current.id : null,
    next_event: next ? next.id : null,
    total_players: bs.total_players,
    events: bs.events.map((e) => ({
      id: e.id,
      name: e.name,
      deadline: e.deadline_time,
      finished: e.finished,
      is_current: e.is_current,
      is_next: e.is_next,
      avg: e.average_entry_score,
      high: e.highest_score,
    })),
  };

  const teams = buildTable(bs.teams, fixtures);

  const players = bs.elements.map(trimPlayer);

  const maxEvent = fromEvent + NEXT_FIXTURE_GWS - 1;
  const fx = fixtures
    .filter((f) => f.event && f.event >= fromEvent && f.event <= maxEvent)
    .map((f) => ({
      e: f.event, h: f.team_h, a: f.team_a,
      hd: f.team_h_difficulty, ad: f.team_a_difficulty, ko: f.kickoff_time,
      i: f.id,
      st: f.started ? 1 : 0,
      fi: f.finished || f.finished_provisional ? 1 : 0,
      m: f.minutes || 0,
      hs: f.team_h_score == null ? null : f.team_h_score,
      as: f.team_a_score == null ? null : f.team_a_score,
    }))
    .sort((a, b) => a.e - b.e || (a.ko || '').localeCompare(b.ko || ''));

  await writeJson('meta.json', meta, true);
  await writeJson('teams.json', teams);
  await writeJson('players.json', players);
  await writeJson('fixtures.json', fx);

  const ids = new Set(FEATURED);
  try {
    const standings = await get(`/leagues-classic/${OVERALL_LEAGUE}/standings/?page_standings=1`);
    ((standings.standings && standings.standings.results) || [])
      .slice(0, TOP_ENTRIES)
      .forEach((r) => ids.add(r.entry));
  } catch (err) {
    console.warn('overall standings unavailable:', err.message);
  }

  const written = [];
  for (const id of ids) {
    try {
      const data = await fetchEntry(id, gw);
      await writeJson(`entries/${id}.json`, data);
      written.push(id);
    } catch (err) {
      console.warn('entry', id, 'failed:', err.message);
    }
  }
  await writeJson('entries/index.json', { ids: written, featured: FEATURED.filter((i) => written.includes(i)) }, true);

  console.log(`done — ${players.length} players, ${fx.length} fixtures, ${written.length} entries, GW ${gw}`);

  // The match page and the players-table history ride on this same job: the
  // workflow only knows about this script, so it runs them here. Both skip
  // work they have already done, and neither failure fails the run.
  // the tables read one row per player per match and one row per club per
  // match, so those files are rebuilt on every refresh, after the raw feeds
  for (const script of ['scripts/fetch-match.mjs', 'scripts/fetch-history.mjs', 'scripts/build-player-matches.mjs', 'scripts/build-club-matches.mjs', 'scripts/merge-shotmap-club.mjs', 'scripts/build-club-sections.mjs', 'scripts/fetch-big-chances.mjs', 'scripts/check-sources.mjs']) {
    try {
      await new Promise((resolve) => {
        const child = spawn(process.execPath, [script], { stdio: 'inherit' });
        child.on('close', (code) => {
          if (code !== 0) console.warn(`${script} exited with ${code}`);
          resolve();
        });
        child.on('error', (err) => { console.warn(`${script} could not start:`, err.message); resolve(); });
      });
    } catch (err) {
      console.warn(`${script} failed:`, err.message);
    }
  }
}

main().catch(async (err) => {
  console.error(err);
  // Leave a marker the page can show, so a failed cycle is visible on the site
  // instead of silently serving yesterday's numbers. The run then goes red.
  try {
    const { readFile } = await import('node:fs/promises');
    const prev = JSON.parse(await readFile(`${OUT}/meta.json`, 'utf8'));
    await writeJson('meta.json', {
      ...prev,
      stale: true,
      stale_since: new Date().toISOString(),
      stale_error: String(err && err.message ? err.message : err).slice(0, 300),
    }, true);
  } catch (writeErr) {
    console.error('could not write the stale marker:', writeErr.message);
  }
  process.exit(1);
});

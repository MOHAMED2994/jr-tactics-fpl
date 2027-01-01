/**
 * JRTACTICS data fetcher.
 *
 * Pulls the official Fantasy Premier League API and writes trimmed JSON into ./data.
 * Runs on a GitHub Actions schedule; the site reads those files from its own domain.
 * No dependencies, no API keys.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const API = 'https://fantasy.premierleague.com/api';
const OUT = 'data';
const FEATURED = [41311];        // entry IDs that always get a prebuilt JSON file
const OVERALL_LEAGUE = 314;      // the overall classic league
const TOP_ENTRIES = 20;          // how many top overall managers to preload
const NEXT_FIXTURE_GWS = 6;      // how many gameweeks of fixtures to publish
const UA = 'jrtactics-data/1.0 (+https://github.com/MOHAMED2994/jrtactics)';

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

async function get(path, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(API + path, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (i < tries - 1) await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
    }
  }
  throw lastErr;
}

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
  const fromEvent = next ? next.id : current ? current.id : 1;
  const seasonStart = new Date(bs.events[0].deadline_time).getUTCFullYear();

  const meta = {
    generated_at: new Date().toISOString(),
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
    .map((f) => ({ e: f.event, h: f.team_h, a: f.team_a, hd: f.team_h_difficulty, ad: f.team_a_difficulty, ko: f.kickoff_time }))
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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

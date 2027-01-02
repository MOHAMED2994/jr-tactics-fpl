/**
 * Adds the numbers the Premier League match payload does not carry to
 * data/club-matches.json: expected goals for and against per club per match
 * (from FotMob's team stats on the same match), plus points and result.
 *
 * The clubs table filters by gameweek window and venue, and its strength
 * numbers are rebuilt from these rows for whatever set is on screen, so the
 * season figures and the filtered figures are the same arithmetic.
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
// apostrophes go before the collapse, so FPL's "Nott'm Forest" and FotMob's
// "Nottingham Forest" both land on the same key instead of drifting apart
const norm = (s) => (s || '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = {
  'manchester city': 'man city', 'manchester united': 'man utd', 'man united': 'man utd',
  'newcastle united': 'newcastle', 'leeds united': 'leeds', 'tottenham hotspur': 'spurs',
  tottenham: 'spurs', 'nottingham forest': 'nottm forest', 'nottm forest': 'nottm forest', 'nott m forest': 'nottm forest',
  'brighton and hove albion': 'brighton', 'brighton hove albion': 'brighton', ipswich: 'ipswich town',
};
const key = (n) => ALIAS[norm(n)] || norm(n);

async function main() {
  const base = await read('data/club-matches.json');
  const readIf = async (p, f) => { try { return await read(p); } catch (e) { return f; } };
  const bf = await readIf('/tmp/bf_partial_saved.json', { structured: { matches: [] } });
  // matches fetched after the bulk cache was built live in the repo, so a fresh
  // sandbox still has them
  const extra = await readIf('data/fotmob-extra.json', { matches: {} });
  bf.structured = bf.structured || { matches: [] };
  for (const [id, m] of Object.entries(extra.matches || {})) {
    if (m && m.teams) bf.structured.matches = bf.structured.matches.filter((x) => String(x.id) !== String(id));
    if (m && m.teams) bf.structured.matches.push({ id: String(id), n: 0, teams: m.teams });
  }
  const fmTeams = await readIf('/tmp/fm_teams.json', {});
  const prev = new Map(base.rows.map((r) => [`${r.f}|${r.t}`, r]));
  const matches = await read('data/matches.json');
  const teams = await read('data/teams.json');

  // FPL team id by normalised club name
  const idByKey = new Map();
  teams.forEach((t) => { idByKey.set(key(t.name), t.id); idByKey.set(key(t.short), t.id); });

  const fixtures = [];
  for (const gw of matches.gameweeks || []) for (const f of gw.fixtures || []) if (f.home && f.away) fixtures.push(f);
  const byPair = new Map();
  for (const f of fixtures) {
    const k = [key(f.home.name), key(f.away.name)].sort().join('|');
    if (!byPair.has(k)) byPair.set(k, []);
    byPair.get(k).push(f);
  }

  // FotMob match -> { fplTeamId: {xg, xgc} }
  const perMatch = {};
  const pairSeen = new Map();
  const usedFixtures = new Set();
  for (const m of bf.structured.matches || []) {
    const ids = Object.keys(m.teams || {});
    if (ids.length !== 2) continue;
    const clubs = ids.map((id) => fmTeams[id]);
    if (!clubs[0] || !clubs[1]) continue;
    const pair = [key(clubs[0]), key(clubs[1])].sort().join('|');
    const candidates = byPair.get(pair) || [];
    if (!candidates.length) continue;
    // A pair meets twice a season, so the two matches of a pair have to land on
    // the right legs. Prefer a fixture that still has no xG, then one this run
    // has not used yet: that keeps the newest match off the older leg even when
    // one of the pair is missing from the FotMob cache.
    const filled = (f) => {
      const h = idByKey.get(key(f.home.name));
      const a = idByKey.get(key(f.away.name));
      const r1 = prev.get(`${f.id}|${h}`);
      const r2 = prev.get(`${f.id}|${a}`);
      return Boolean(r1 && r1.xg != null && r2 && r2.xgc != null);
    };
    const open = candidates.filter((f) => !filled(f) && !usedFixtures.has(f.id));
    const seen = pairSeen.get(pair) || 0;
    pairSeen.set(pair, seen + 1);
    const fx = open[0] || candidates[seen % candidates.length];
    usedFixtures.add(fx.id);
    const row = {};
    ids.forEach((fmId, i) => {
      const fpl = idByKey.get(key(clubs[i]));
      const other = idByKey.get(key(clubs[1 - i]));
      if (!fpl) return;
      const xg = Number((m.teams[fmId] || {}).xg);
      const xgc = Number((m.teams[ids[1 - i]] || {}).xg);
      row[fpl] = {
        xg: Number.isFinite(xg) ? +xg.toFixed(2) : null,
        xgc: Number.isFinite(xgc) ? +xgc.toFixed(2) : null,
        opp: other || null,
      };
    });
    perMatch[fx.id] = row;
  }

  // goals come from the fixture score, which is complete, rather than from the
  // match payload's own goals metric, which is missing on a third of the rows
  const score = {};
  for (const f of fixtures) {
    if (f.home.score == null || f.away.score == null) continue;
    score[f.id] = { [f.home.fpl]: [f.home.score, f.away.score], [f.away.fpl]: [f.away.score, f.home.score] };
  }

  let withXg = 0;
  const rows = base.rows.map((r) => {
    const fm = (perMatch[r.f] || {})[r.t] || null;
    const out = { ...r };
    if (fm) {
      out.xg = fm.xg;
      out.xgc = fm.xgc;
      if (fm.xg != null) withXg += 1;
    } else {
      // no FotMob cache on disk: keep what the published file already had
      const p = prev.get(`${r.f}|${r.t}`);
      out.xg = p && p.xg != null ? p.xg : null;
      out.xgc = p && p.xgc != null ? p.xgc : null;
    }
    const sc = (score[r.f] || {})[r.t];
    if (sc) { out.goals = sc[0]; out.goals_conceded = sc[1]; }
    const gf = Number(out.goals);
    const ga = Number(out.goals_conceded);
    out.pts = Number.isFinite(gf) && Number.isFinite(ga) ? (gf > ga ? 3 : gf === ga ? 1 : 0) : null;
    return out;
  });

  await writeFile('data/club-matches.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: base.source,
    xg_source: 'FotMob team stats on the same match',
    fields: base.fields,
    rows,
  }));
  console.log(`club-matches: ${rows.length} rows, ${withXg} with xG for and against`);
  const a = rows.filter((r) => r.t === 1);
  const sum = (k) => a.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  console.log('Arsenal check — goals', sum('goals'), 'conceded', sum('goals_conceded'), 'xg', sum('xg').toFixed(2), 'xgc', sum('xgc').toFixed(2), 'pts', sum('pts'));
}

main().catch((e) => { console.error(e); process.exit(1); });

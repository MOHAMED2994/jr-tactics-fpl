/**
 * مرشحون للتألق — candidates to shine in each club's next fixture.
 *
 * Every number here is one the site already publishes, ranked by an open
 * formula rather than a black box:
 *   attack (MID/FWD): xGI per 90  x  (6 - opponent difficulty)
 *   defence/GK      : points per game x (6 - opponent difficulty)
 * Difficulty is FPL's own rating for that specific fixture (1 easy - 5 hard),
 * so a home game against a weak side lifts a player and a trip to a strong one
 * drops him. Players under 450 minutes are left out: their per-90 numbers are
 * noise.
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));

const MIN_MINUTES = 450;

const [players, fixtures, teams] = await Promise.all([
  read('data/players.json'),
  read('data/fixtures.json'),
  read('data/teams.json'),
]);

const teamById = new Map(teams.map((t) => [t.id, t]));
const now = Date.now();

// each club's next fixture that has not kicked off yet
const nextByTeam = new Map();
fixtures.forEach((f) => {
  const ko = Date.parse(f.ko);
  if (Number.isNaN(ko) || ko < now - 3 * 3600 * 1000) return;
  for (const [team, opp, diff, ha] of [[f.h, f.a, f.hd, 'H'], [f.a, f.h, f.ad, 'A']]) {
    const cur = nextByTeam.get(team);
    if (!cur || ko < cur.ko) nextByTeam.set(team, { ko, opp, diff, ha, event: f.e });
  }
});

const POS = { 1: 'حارس', 2: 'دفاع', 3: 'وسط', 4: 'هجوم' };
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

const rows = [];
players.forEach((pl) => {
  const fx = nextByTeam.get(pl.t);
  if (!fx) return;
  if ((pl.min || 0) < MIN_MINUTES) return;
  if (pl.st && pl.st !== 'a') return; // injured, suspended, unavailable
  const n90 = pl.min / 90;
  const opp = teamById.get(fx.opp);
  if (!opp) return;
  const ease = (6 - (fx.diff || 3)) / 3; // 1 = neutral fixture, >1 easier, <1 harder
  const attack = n90 > 0 ? (pl.xgi || 0) / n90 : 0;
  const ppg = pl.ppg || 0;
  // Everything on a points-per-game scale: the player's own scoring rate, plus
  // the extra a creator or finisher adds through xGI, all adjusted for how kind
  // the fixture is. A neutral fixture leaves the rate untouched.
  const base = ppg + ((pl.p === 3 || pl.p === 4) ? attack * 4 : 0);
  const score = base * ease;
  rows.push({
    id: pl.id,
    n: pl.n,
    t: pl.t,
    club: opp ? (teamById.get(pl.t) || {}).short : null,
    pos: pl.p,
    posName: POS[pl.p] || '',
    opp: opp.short,
    ha: fx.ha,
    diff: fx.diff || 3,
    event: fx.event,
    ko: new Date(fx.ko).toISOString(),
    pts: round(pl.pts || 0, 1),
    sel: round(pl.own || 0, 1),
    xgi: round(pl.xgi || 0, 2),
    xgi90: round(attack, 2),
    ppg: round(ppg, 1),
    score: round(score, 3),
  });
});

rows.sort((a, b) => b.score - a.score);

// Rank inside a position before ranking across positions: a defender's points
// per game and a forward's xGI are not on the same scale, so "all" interleaves
// the positions by each player's standing among his own kind.
const maxByPos = {};
rows.forEach((r) => { maxByPos[r.pos] = Math.max(maxByPos[r.pos] || 0, r.score); });
rows.forEach((r) => { r.rel = round(r.score / (maxByPos[r.pos] || 1), 3); });
const interleaved = [];
const buckets = [1, 2, 3, 4].map((p) => rows.filter((r) => r.pos === p));
for (let i = 0; i < 8; i += 1) buckets.forEach((b) => { if (b[i]) interleaved.push(b[i]); });
rows.sort((a, b) => b.rel - a.rel || b.score - a.score);

const perPos = {};
[1, 2, 3, 4].forEach((p) => { perPos[p] = rows.filter((r) => r.pos === p).slice(0, 8); });

const out = {
  generated_at: new Date().toISOString(),
  formula: 'MID/FWD: xGI per 90 x (6 - fixture difficulty) · GK/DEF: points per game x (6 - fixture difficulty) · 450+ minutes only',
  min_minutes: MIN_MINUTES,
  all: interleaved.slice(0, 16),
  byPos: perPos,
};

await writeFile('data/candidates.json', JSON.stringify(out));
console.log(`candidates: ${rows.length} eligible, ${out.all.length} interleaved, ${Object.values(perPos).reduce((a, b) => a + b.length, 0)} across positions`);
console.log('top 5:', out.all.slice(0, 5).map((r) => `${r.n} (${r.club}) vs ${r.opp} ${r.ha} ${r.score}`).join(' | '));

/**
 * The three club sections on the clubs tab:
 *   استهدف هجومها   — clubs whose next opponent has the weakest defence
 *   ابتعد عن هجومها — clubs whose next opponent has the strongest defence
 *   الأقرب لشباك نظيفة — clubs best placed for a clean sheet in their next match
 *
 * Strength is the site's own 0-100 scale (50 = the average of the clubs on
 * screen), computed here over the last six gameweeks from data/club-matches.json
 * with the same formula the clubs table uses in app.js, so a number means the
 * same thing in the table and on the card. The band edges for the "solid
 * defence" label come from the actual spread of that scale, not a guess.
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const round = (v, d) => Math.round((Number(v) || 0) * 10 ** d) / 10 ** d;
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const WINDOW = 6;

const [cm, fixtures, teams, clubs] = await Promise.all([
  read('data/club-matches.json'),
  read('data/fixtures.json'),
  read('data/teams.json'),
  read('data/clubs.json'),
]);

const rows = Array.isArray(cm.rows) ? cm.rows : [];
const maxGw = rows.reduce((m, r) => Math.max(m, r.gw || 0), 0);
const from = Math.max(1, maxGw - WINDOW + 1);
const kept = rows.filter((r) => (r.gw || 0) >= from);

const agg = new Map();
for (const r of kept) {
  const a = agg.get(r.t) || { id: r.t, played: 0, pts: 0, goals: 0, gc: 0, xg: 0, xgc: 0, xgN: 0, xgcN: 0 };
  a.played += 1;
  a.pts += Number(r.pts) || 0;
  a.goals += Number(r.goals) || 0;
  a.gc += Number(r.goals_conceded) || 0;
  if (r.xg != null) { a.xg += Number(r.xg) || 0; a.xgN += 1; }
  if (r.xgc != null) { a.xgc += Number(r.xgc) || 0; a.xgcN += 1; }
  agg.set(r.t, a);
}
const list = [...agg.values()].filter((a) => a.played > 0);
// a match whose xG never arrived is left out rather than read as a clean sheet
const mean = (k, n) => {
  const v = list.filter((a) => a[n] > 0).map((a) => a[k] / a[n]);
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
};
const avgFor = mean('xg', 'xgN');
const avgAgainst = mean('xgc', 'xgcN');
list.forEach((a) => {
  a.atk = a.xgN && avgFor > 0 ? clamp(50 * (a.xg / a.xgN) / avgFor) : null;
  const conceded = a.xgcN ? a.xgc / a.xgcN : null;
  a.def = conceded == null ? null : (conceded > 0 ? (avgAgainst > 0 ? clamp(50 * avgAgainst / conceded) : null) : 100);
  a.xg = round(a.xg, 2);
  a.xgc = round(a.xgc, 2);
});
const byId = new Map(list.map((a) => [a.id, a]));

// band edges straight from the spread of the 20 numbers the scale produces
const defs = list.map((a) => a.def).filter((v) => v != null).sort((x, y) => x - y);
const pct = (p) => (defs.length ? defs[Math.min(defs.length - 1, Math.floor((defs.length - 1) * p))] : 50);
const bands = { solid: pct(0.75), strong: pct(0.5), weak: pct(0.25) };

const clubArr = Array.isArray(clubs.teams) ? clubs.teams : Object.values(clubs.teams || {});
const nameById = new Map(clubArr.map((c) => [c.id, c]));
const teamOf = (id) => teams[id] || teams[String(id)] || {};

const now = Date.now();
const next = new Map();
fixtures.forEach((f) => {
  const ko = Date.parse(f.ko);
  if (Number.isNaN(ko) || ko < now - 3 * 3600 * 1000) return;
  for (const [team, opp, diff, ha] of [[f.h, f.a, f.hd, 'H'], [f.a, f.h, f.ad, 'A']]) {
    const cur = next.get(team);
    if (!cur || ko < cur.ko) next.set(team, { ko, opp, diff, ha });
  }
});

const out = list.map((c) => {
  const fx = next.get(c.id);
  const opp = fx ? byId.get(fx.opp) : null;
  if (!fx || !opp) return null;
  const t = teamOf(c.id);
  const ot = teamOf(opp.id);
  const nm = nameById.get(c.id) || {};
  return {
    id: c.id,
    short: nm.short || t.short || t.name || '',
    opp: (nameById.get(opp.id) || {}).short || ot.short || ot.name || '',
    oppId: opp.id,
    ha: fx.ha,
    diff: fx.diff || 3,
    xgc: c.xgc,
    ga: c.gc,
    def: c.def,
    atk: c.atk,
    oppXgc: opp.xgc,
    oppDef: opp.def,
    oppAtk: opp.atk,
  };
}).filter((r) => r && r.def != null && r.oppDef != null && r.oppAtk != null);

const target = [...out].sort((a, b) => a.oppDef - b.oppDef || b.oppXgc - a.oppXgc).slice(0, 6);
const avoid = [...out].sort((a, b) => b.oppDef - a.oppDef || a.oppXgc - b.oppXgc).slice(0, 6);
const clean = [...out]
  .map((r) => ({ ...r, cs: r.def + (100 - r.oppAtk) }))
  .sort((a, b) => b.cs - a.cs)
  .slice(0, 6);

await writeFile('data/club-sections.json', JSON.stringify({
  generated_at: new Date().toISOString(),
  window: { from, to: maxGw },
  bands,
  target,
  avoid,
  clean,
}));

console.log('window GW', from, '-', maxGw, '| defs', defs.join(','));
console.log('bands', JSON.stringify(bands));
console.log('target:', target.map((r) => `${r.short} v ${r.opp}(${r.ha}) oppDef ${r.oppDef}`).join(' | '));
console.log('avoid :', avoid.map((r) => `${r.short} v ${r.opp}(${r.ha}) oppDef ${r.oppDef}`).join(' | '));
console.log('clean :', clean.map((r) => `${r.short} v ${r.opp}(${r.ha}) def ${r.def} oppAtk ${r.oppAtk}`).join(' | '));

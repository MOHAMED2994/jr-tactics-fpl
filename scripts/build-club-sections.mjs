/**
 * The three club sections on the clubs tab, all from data/clubs.json:
 *   استهدف هجومها   — clubs whose next opponent has the weakest defence
 *   ابتعد عن هجومها — clubs whose next opponent has the strongest defence
 *   الأقرب لشباك نظيفة — clubs best placed for a clean sheet in their next match
 * Strength numbers are the site's own 0-100 scale where 50 is the league average.
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const round = (v, d) => Math.round((Number(v) || 0) * 10 ** d) / 10 ** d;

const [clubs, fixtures, teams] = await Promise.all([
  read('data/clubs.json'),
  read('data/fixtures.json'),
  read('data/teams.json'),
]);

const clubArr = Array.isArray(clubs.teams) ? clubs.teams : Object.values(clubs.teams || {});
const clubById = new Map(clubArr.map((c) => [c.id, c]));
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

const rows = clubArr.map((c) => {
  const fx = next.get(c.id);
  if (!fx) return null;
  const opp = clubById.get(fx.opp);
  if (!opp) return null;
  return {
    id: c.id,
    short: c.short,
    opp: opp.short,
    oppId: opp.id,
    ha: fx.ha,
    diff: fx.diff || 3,
    xgc: round(c.xgc, 2),
    ga: round(c.gc, 1),
    def: c.def,
    atk: c.atk,
    oppXgc: round(opp.xgc, 2),
    oppDef: opp.def,
    oppAtk: opp.atk,
  };
}).filter(Boolean);

const target = [...rows].sort((a, b) => a.oppDef - b.oppDef || b.oppXgc - a.oppXgc).slice(0, 6);
const avoid = [...rows].sort((a, b) => b.oppDef - a.oppDef || a.oppXgc - b.oppXgc).slice(0, 6);
const clean = [...rows]
  .map((r) => ({ ...r, cs: r.def + (100 - r.oppAtk) }))
  .sort((a, b) => b.cs - a.cs)
  .slice(0, 6);

await writeFile('data/club-sections.json', JSON.stringify({
  generated_at: new Date().toISOString(),
  scale: clubs.strength || null,
  target,
  avoid,
  clean,
}));

console.log('target:', target.map((r) => `${r.short} v ${r.opp}(${r.ha}) oppDef ${r.oppDef}`).join(' | '));
console.log('avoid :', avoid.map((r) => `${r.short} v ${r.opp}(${r.ha}) oppDef ${r.oppDef}`).join(' | '));
console.log('clean :', clean.map((r) => `${r.short} v ${r.opp}(${r.ha}) def ${r.def} oppAtk ${r.oppAtk}`).join(' | '));

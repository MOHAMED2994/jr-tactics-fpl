/**
 * Where two feeds cover the same match, they must agree before anything renders.
 * The Premier League feed is authoritative for attempts; FotMob fills only what
 * the PL feed does not publish (its shot maps and, late, its xG). This compares
 * the two per match per club and records every disagreement instead of blending
 * them, so the difference is visible and fixable.
 *
 *   PL  zones.<side>.chances  — attempts the club made (inside + outside box)
 *   FM  conceded.<other>.total_shots — the same club's shots, from the shot map
 */
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const matches = await read('data/matches.json');

const rows = [];
for (const gw of matches.gameweeks || []) {
  for (const f of gw.fixtures || []) {
    if (!f.zones || !f.conceded) continue;
    for (const [side, other, name] of [['home', 'away', 'home'], ['away', 'home', 'away']]) {
      const plAttempts = f.zones[side] ? f.zones[side].chances : null;
      const fmShots = f.conceded[other] ? f.conceded[other].total_shots : null;
      if (plAttempts == null || fmShots == null) continue;
      rows.push({
        fixture: f.id,
        gw: f.gw,
        side,
        club: (f[side] && (f[side].short || f[side].name)) || '',
        pl_attempts: plAttempts,
        fm_shots: fmShots,
        delta: fmShots - plAttempts,
      });
    }
  }
}

// a zero from FotMob is a missing shot map, not a disagreement about the count
const missing = rows.filter((r) => r.fm_shots === 0 && r.pl_attempts > 0);
const comparable = rows.filter((r) => !(r.fm_shots === 0 && r.pl_attempts > 0));
const off = comparable.filter((r) => Math.abs(r.delta) > 0);
const big = rows.filter((r) => Math.abs(r.delta) > 3);
const byFixture = new Set(off.map((r) => r.fixture));
const meanAbsAll = comparable.length ? comparable.reduce((a, r) => a + Math.abs(r.delta), 0) / comparable.length : 0;
const meanAbs = off.length ? off.reduce((a, r) => a + Math.abs(r.delta), 0) / off.length : 0;
const sumPl = rows.reduce((a, r) => a + r.pl_attempts, 0);
const sumFm = rows.reduce((a, r) => a + r.fm_shots, 0);

const out = {
  generated_at: new Date().toISOString(),
  rule: 'Premier League feed wins wherever it carries the number; FotMob only fills what the PL feed lacks.',
  compared: rows.length,
  comparable: comparable.length,
  fotmob_missing: missing.length,
  fixtures_compared: new Set(rows.map((r) => r.fixture)).size,
  fixtures_with_any_difference: byFixture.size,
  rows_with_difference: off.length,
  rows_off_by_more_than_3: big.length,
  mean_absolute_difference: Math.round(meanAbs * 100) / 100,
  mean_absolute_difference_all_comparable: Math.round(meanAbsAll * 100) / 100,
  total_pl_attempts: sumPl,
  total_fm_shots: sumFm,
  worst: [...off].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 15),
  rows: off,
  missing_rows: missing,
};
await writeFile('data/source-check.json', JSON.stringify(out));
console.log(`compared ${out.fixtures_compared} fixtures (${out.compared} club-matches)`);
console.log(`differing club-matches ${out.rows_with_difference} across ${out.fixtures_with_any_difference} fixtures, mean |delta| ${out.mean_absolute_difference}, off by >3: ${out.rows_off_by_more_than_3}`);
console.log(`comparable ${comparable.length}, FotMob missing ${missing.length}, mean |delta| over all comparable ${out.mean_absolute_difference_all_comparable}`);
console.log(`totals: PL attempts ${sumPl}, FotMob shots ${sumFm}`);
console.log('worst:', out.worst.slice(0, 5).map((r) => `GW${r.gw} ${r.club} PL${r.pl_attempts}/FM${r.fm_shots}`).join(' | '));

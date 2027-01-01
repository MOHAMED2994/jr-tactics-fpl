// Builds data/clubs.json — one row per club for the clubs tab.
//
// Three sources, each doing what it is good at:
//   data/teams.json         the league table (position, played, won, drawn, lost, points, form)
//   data/clubs-stats.json   the Premier League's own per-match Opta numbers, summed per club,
//                           with the conceded side taken from the opponent in the same match
//   data/shotmap-teams.json FotMob shot maps per club: xG, xGC and the goal split by situation
//                           (open play / set piece / penalty), which the league feed does not carry
//
// قوة الهجوم and قوة الدفاع are defined here and documented in README.md:
//   attack = 100 * (club xG per match / league average xG per match)
//   defence = 100 * (league average xGC per match / club xGC per match)
// so 100 is exactly league average, above 100 is better than average, and the two
// are on the same scale so they can be read against each other.
import { readFile, writeFile } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = {
  'man utd': 'man utd', 'manchester united': 'man utd', 'man united': 'man utd',
  'nottm forest': "nott'm forest", "nott'm forest": "nott'm forest", 'nottingham forest': "nott'm forest",
  tottenham: 'spurs', spurs: 'spurs',
  ipswich: 'ipswich town', 'ipswich town': 'ipswich town',
  brighton: 'brighton', 'brighton and hove albion': 'brighton',
};
const key = (n) => ALIAS[norm(n)] || norm(n);

async function main() {
  const teams = await read('data/teams.json');
  const stats = await read('data/clubs-stats.json');
  let shot = { teams: {} };
  try { shot = await read('data/shotmap-teams.json'); } catch { console.warn('no data/shotmap-teams.json — xG columns will be null'); }

  const byName = new Map(teams.map((t) => [key(t.name), t]));
  const shotByFpl = {};
  for (const [fmId, rec] of Object.entries(shot.teams || {})) {
    const t = byName.get(key(rec.club));
    if (t) shotByFpl[t.id] = rec;
    else console.warn('unmapped shot-map club:', rec.club || fmId);
  }

  const rows = {};
  for (const t of teams) {
    const s = stats.teams[String(t.id)];
    if (!s) { console.warn('no league stats for', t.name); continue; }
    const sm = shotByFpl[t.id] || null;
    rows[t.id] = {
      id: t.id,
      name: t.name,
      short: t.short,
      pos: t.pos,
      played: t.played,
      won: t.won,
      drawn: t.drawn,
      lost: t.lost,
      gd: t.gd,
      pts: t.pts,
      form: t.form || '',
      // scored
      goals: s.goals,
      // Open play is the remainder once set-piece and penalty goals are taken out, so the
      // three always add back to the goals total. The league's own goals_openplay metric
      // does not, because it leaves fast breaks and own goals outside the open-play bucket.
      open_goals: sm ? s.goals - sm.sp_goals - sm.pen_goals : null,
      sp_goals: sm ? sm.sp_goals : null,
      pen_goals: sm ? sm.pen_goals : null,
      xg: sm ? +sm.xg.toFixed(1) : null,
      shots: s.total_scoring_att,
      sot: s.ontarget_scoring_att,
      ibox: s.attempts_ibox,
      chances: s.total_att_assist,
      big_created: s.big_chance_created,
      big_missed: s.big_chance_missed,
      // conceded (the opponent's own numbers in the same matches)
      gc: s.against.goals,
      open_gc: sm ? s.against.goals - sm.faced_sp - sm.faced_pen : null,
      sp_gc: sm ? sm.faced_sp : null,
      pen_against: sm ? sm.faced_pen : null,
      xgc: sm ? +sm.faced_xg.toFixed(1) : null,
      shots_faced: s.against.total_scoring_att,
      ibox_faced: s.against.attempts_ibox,
      chances_faced: s.against.total_att_assist,
      big_faced: s.against.big_chance_created,
      touches_faced: s.against.touches_in_opp_box,
      ppda: s.ppda,
      possession: s.possession,
      matches: s.matches,
    };
  }

  // strength indices, from xG where the shot maps cover the club
  const list = Object.values(rows).filter((r) => r.xg != null && r.xgc != null && r.matches);
  const avgFor = list.reduce((a, r) => a + r.xg / r.matches, 0) / (list.length || 1);
  const avgAgainst = list.reduce((a, r) => a + r.xgc / r.matches, 0) / (list.length || 1);
  for (const r of Object.values(rows)) {
    if (r.xg == null || r.xgc == null || !r.matches) { r.atk = null; r.def = null; continue; }
    // on a 0-100 scale where 50 is exactly league average, as his own table reads
    r.atk = Math.round(50 * (r.xg / r.matches) / avgFor);
    r.def = Math.round(50 * avgAgainst / (r.xgc / r.matches));
  }

  await writeFile('data/clubs.json', JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'Premier League match stats (Opta) per club, FotMob shot maps for the xG split',
    strength: {
      attack: '50 = league average xG created per match; above 50 is better',
      defence: '50 = league average xGC per match; above 50 concedes less than average',
      league_avg_xg_for: +avgFor.toFixed(2),
      league_avg_xg_against: +avgAgainst.toFixed(2),
    },
    teams: rows,
  }, null, 0));

  const missing = Object.values(rows).filter((r) => r.xg == null).map((r) => r.name);
  console.log(`wrote data/clubs.json — ${Object.keys(rows).length} clubs, avg xG ${avgFor.toFixed(2)} / xGC ${avgAgainst.toFixed(2)}`);
  if (missing.length) console.log('clubs without shot-map data:', missing.join(', '));
  const a = rows[1];
  if (a) console.log('Arsenal:', JSON.stringify({ pts: a.pts, goals: a.goals, open: a.open_goals, sp: a.sp_goals, pen: a.pen_goals, xg: a.xg, gc: a.gc, spgc: a.sp_gc, xgc: a.xgc, ppda: a.ppda, atk: a.atk, def: a.def, touches_faced: a.touches_faced }));
}

main().catch((e) => { console.error(e); process.exit(1); });

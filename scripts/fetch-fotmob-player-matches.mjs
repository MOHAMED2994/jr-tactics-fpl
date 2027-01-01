/**
 * Per-player, per-match Premier League stats from FotMob match pages.
 *
 * Writes /tmp/fm-player-matches.json as { matches: { fmMatchId: { pid: {...} } } }
 * with the metrics the players table needs but FPL does not publish per match:
 * shots on target, chances created, big chances created and missed, non-penalty
 * xG, set-piece goals, touches in the opposition box.
 *
 * The page fetch itself runs in the cloud browser (FotMob blocks plain HTTP
 * clients); this script only plans the id list and merges the collected chunks.
 */
import { readFile, writeFile } from 'node:fs/promises';

const MODE = process.argv[2] || 'plan';

// FotMob playerStats metric names we keep, mapped to the short keys the site uses
export const METRICS = {
  touches_opp_box: 'tb',
  chances_created: 'ch',
  big_chance_created: 'bcc',
  big_chance_missed: 'bcm',
  ontarget_scoring_att: 'sot',
  total_shots: 'sh',
  goals: 'g',
  expected_goals: 'xg',
  expected_assists: 'xa',
  non_penalty_expected_goals: 'npxg',
  set_piece_goals: 'spg',
};

async function plan() {
  const touches = JSON.parse(await readFile('/tmp/touches.json', 'utf8'));
  const ids = Object.keys(touches.matches || {});
  await writeFile('/tmp/fm-plan.json', JSON.stringify({ ids, metrics: METRICS }));
  console.log(`${ids.length} match ids planned -> /tmp/fm-plan.json`);
}

async function merge() {
  const raw = JSON.parse(await readFile('/tmp/fm-raw.json', 'utf8'));
  const out = {};
  let rows = 0;
  for (const [matchId, players] of Object.entries(raw)) {
    const perPlayer = {};
    for (const [pid, stats] of Object.entries(players || {})) {
      const rec = {};
      for (const [metric, short] of Object.entries(METRICS)) {
        const v = stats[metric];
        if (v != null && v !== '') rec[short] = Number(v) || 0;
      }
      if (Object.keys(rec).length) { perPlayer[pid] = rec; rows += 1; }
    }
    out[matchId] = perPlayer;
  }
  await writeFile('/tmp/fm-player-matches.json', JSON.stringify({ matches: out }));
  console.log(`merged ${Object.keys(out).length} matches, ${rows} player-match records`);
}

(MODE === 'merge' ? merge() : plan()).catch((e) => { console.error(e); process.exit(1); });

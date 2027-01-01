import fs from 'fs';
const bf=JSON.parse(fs.readFileSync('/tmp/bf_partial_saved.json','utf8')).structured;
const L=JSON.parse(fs.readFileSync('/tmp/shotmap_links.json','utf8'));
const bs=JSON.parse(fs.readFileSync('/tmp/bs.json','utf8'));
const els=bs.elements, teams=Object.fromEntries(bs.teams.map(t=>[t.id,t.name]));
const fmTeam=L.fmTeam;
const STOP=new Set(['da','de','dos','das','do','junior','jr','filho','neto','santos','silva','pereira','gouveia','lomba','borges','edward','andres','andrés']);
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/ø/gi,'o').replace(/ł/gi,'l').replace(/æ/gi,'ae').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
const toks=s=>norm(s).split(' ').filter(t=>t.length>1&&!STOP.has(t));
const linked=new Set(Object.keys(L.links).map(Number));
const resolved={}, stillUn=[];
for (const name of L.unmatched.map(s=>s.replace(/ \(.*$/,''))) {
  const p=bf.players[name]; if(!p) continue;
  const club=fmTeam[p.team]; const ft=toks(name);
  const cands=els.filter(e=>teams[e.team]===club && !linked.has(e.id));
  let best=null,bestScore=0,second=0;
  for (const e of cands) {
    const et=new Set([...toks(e.first_name),...toks(e.second_name),...toks(e.web_name)]);
    let sc=0; for (const t of ft) if (et.has(t)) sc++;
    if (sc>bestScore){second=bestScore;bestScore=sc;best=e;} else if(sc>second) second=sc;
  }
  const dx = best? Math.abs((+best.expected_goals)-p.xg) : 99;
  if (best && bestScore>=1 && bestScore>second && dx<=0.15) {
    resolved[best.id]={...p,club,how:'token+xg'}; linked.add(best.id);
    console.log(`OK  ${name} (${club}) -> ${best.first_name} ${best.second_name} [${teams[best.team]}] xg ${p.xg.toFixed(2)} vs ${best.expected_goals}`);
  } else stillUn.push(`${name} (${club}) xg ${p.xg.toFixed(2)} best ${best?best.web_name+' score '+bestScore+' dx '+dx.toFixed(2):'none'}`);
}
console.log('\nresolved', Object.keys(resolved).length, 'still unmatched', stillUn.length);
stillUn.forEach(s=>console.log('  ??', s));
const all={...L.links, ...resolved};
// final club reconciliation
const fplXg={},smXg={};
for(const e of els){const c=teams[e.team]; fplXg[c]=(fplXg[c]||0)+(+e.expected_goals);}
for(const l of Object.values(all)) smXg[l.club]=(smXg[l.club]||0)+l.xg;
const bad=Object.keys(fplXg).map(c=>[c,+fplXg[c].toFixed(1),+(smXg[c]||0).toFixed(1)]).filter(([,a,b])=>Math.abs(a-b)>1.5);
console.log('\nclub diffs >1.5:', bad.length?bad.map(([c,a,b])=>`${c} ${a}/${b}`).join(' | '):'NONE');
console.log('totals FPL', Object.values(fplXg).reduce((a,b)=>a+b,0).toFixed(1), 'shotmap(linked)', Object.values(smXg).reduce((a,b)=>a+b,0).toFixed(1));
fs.writeFileSync('/tmp/shotmap_links_final.json', JSON.stringify({fmTeam, links:all},null,1));
console.log('linked total', Object.keys(all).length, 'of', Object.keys(bf.players).length, 'shot-map players; FPL elements', els.length);

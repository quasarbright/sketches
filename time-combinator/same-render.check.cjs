// node time-combinator/same-render.check.cjs <page url> [level ids]
// Plays every level's solution live, then watches its replay loop twice, and checks that:
//  1. live play and the replay draw the same step (every copy's slide, from where to where) for
//     every turn they share;
//  2. in the replay, every copy that leaves the board (into a portal, onto the goal, or at the
//     jump back to t=0) slides there instead of skipping.
const {chromium}=require('playwright');
const K={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',wait:' '};
const grab=()=>{const S=__tc.S;return {turn:'t='+(S.viewTurn??S.game.tapes[S.game.live].length),moves:(S.anim?S.anim.moves:[]).map(m=>[m.c.k,m.from,m.to,!!m.leaving,!!m.fadeIn]).sort((a,b)=>a[0]-b[0]||+a[3]-+b[3]),vt:S.viewTurn}};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:700}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(process.argv[2]+'?v='+Date.now());await p.waitForTimeout(700);
let bad=0;const ids=await p.evaluate(()=>__tc.LEVELS.filter(l=>l.solution).map(l=>l.id));
const rep_=(a,n)=>Array(n).fill(a);
// other ways through, for orders the levels' own solutions don't cover. Two plates with the middle
// stretch of you the last one into a portal (Mike's bug: it skipped that step in the replay)
const EXTRA=[['two-plates',[[...rep_('right',5),...rep_('wait',8),'down','down','left'],[...rep_('wait',4),'up','up','left','left',...rep_('wait',6),'down','down','left','left'],['right','right','right',...rep_('wait',5),'down','down']]]];
const only=process.argv.slice(3);
const cases=ids.map(id=>[id,null]).concat(EXTRA).filter(([id])=>!only.length||only.includes(id));
for(const [id,given] of cases){
  await p.evaluate(id=>{const L=__tc.LEVELS.find(l=>l.id===id);__tc.playLevel(L)},id);
  const sol=given||await p.evaluate(id=>__tc.LEVELS.find(l=>l.id===id).solution,id);
  const live={};
  for(const [ti,tape] of sol.entries())for(const a of tape){await p.keyboard.press(K[a]);await p.waitForTimeout(40);const r=await p.evaluate(grab);if(ti===sol.length-1)live[r.turn]=r;await p.waitForTimeout(200);}
  await p.waitForTimeout(300);
  if(!await p.evaluate(()=>!!__tc.S.game.solved)){bad++;console.log(id,given?'(extra)':'','did not solve');continue;}
  const rep={};let last=null,laps=0,n=0;const T0=Date.now();
  while(Date.now()-T0<20000&&laps<2){
    let r=await p.evaluate(grab);
    if(r.vt!==last){
      await p.waitForTimeout(40); r=await p.evaluate(grab); // let the clock catch up with the turn
      if(last!=null&&r.vt<last)laps++;
      // which copies must slide this step
      const need=await p.evaluate(([bt,at])=>{const sim=__tc.S.settle.sim,B=sim.frames[bt],A=sim.frames[at];const out=[],two=__tc.S.L.sides>1; // two rooms: one of you can be standing there already
        if(at<bt){sim.copies.forEach(c=>{if(c.gone===bt+1&&B.copies[c.k].here)out.push([c.k,B.copies[c.k].pos,two&&__tc.S.L.pins[c.via]===B.copies[c.k].pos])})}
        else A.copies.forEach((c,i)=>{const p=B.copies[i];if(p&&p.here&&!c.here)out.push([c.k,p.pos,two&&p.pos===c.pos])});return out},[last??0,r.vt]);
      for(const [k,pos,sits] of last==null?[]:need){n++;if(!r.moves.some(m=>m[1]===pos&&(m[1]!==m[2]||sits)&&(m[0]===k||m[0]===k+1))){bad++;console.log(id,'SKIP: copy',k,'does not slide on the step to',r.turn);}}
      if(!rep[r.turn]&&last!=null&&r.vt>last)rep[r.turn]=r; // the replay starts on the turn you finished, with no step to compare
      last=r.vt;
    }
    await p.waitForTimeout(10);
  }
  let same=0;for(const t of Object.keys(live)){if(!rep[t]||t==='t=0')continue;same++;if(JSON.stringify(live[t].moves)!==JSON.stringify(rep[t].moves)){bad++;console.log(id,t,'live and replay steps differ',JSON.stringify(live[t].moves),JSON.stringify(rep[t].moves));}}
  console.log(`${id}${given?' (middle self last)':''}: ${same} steps compared with live play, ${n} exits checked over ${laps} loops`);
  if(!same){bad++;console.log(id,'compared nothing: the replay never ran');}
}
console.log(bad?`FAIL: ${bad} problems`:'OK: live play and replay take the same steps, and nobody skips',errs.length?errs:'');await b.close();process.exit(bad?1:0);})();

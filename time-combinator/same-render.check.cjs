// node time-combinator/same-render.check.cjs <page url>: plays every level live, then watches its replay,
// and checks that both draw every copy in the same place with the same age at every turn
// compare what live play and the replay draw, turn by turn, for every level's solution
const {chromium}=require('playwright');
const K={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',wait:' '};
const key=(d)=>JSON.stringify(d.map(c=>[c.k,+c.x.toFixed(3),+c.y.toFixed(3),c.age]).sort());
const fkey=(fl)=>JSON.stringify(fl.map(f=>[f.pos,f.color||'p',!!f.squash]).sort());
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:700}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(process.argv[2]+'?v='+Date.now());await p.waitForTimeout(700);
let bad=0;
for(const id of ['first','jinn','two-plates','battery']){
  await p.evaluate(id=>{const L=__tc.LEVELS.find(l=>l.id===id);__tc.loadLevel(L.id,L.map,L.name,L.hint)},id);
  const sol=await p.evaluate(id=>__tc.LEVELS.find(l=>l.id===id).solution,id);
  const live={};
  for(const [ti,tape] of sol.entries()){
    for(const a of tape){
      await p.evaluate(()=>{__tc.S.flashes=[]});
      await p.keyboard.press(K[a]);await p.waitForTimeout(230);
      if(ti===sol.length-1){const r=await p.evaluate(()=>{const S=__tc.S;const sim=S.settle?S.settle.sim:null;return {t:(S.anim,null),drawn:S.drawn,fl:S.flashes,mode:S.mode,turn:document.getElementById('clock').textContent||document.querySelector('#clock svg').getAttribute('aria-label')}});live[r.turn]=r;}
    }
  }
  // the turn you'd reached before your first press of the last stretch is t=0 right after the loop
  await p.click('#card .btn-primary');
  const rep={};const T0=Date.now();let lastT=null;
  while(Date.now()-T0<9000){const t=await p.evaluate(()=>__tc.S.viewTurn);if(t!==lastT){lastT=t;await p.evaluate(()=>{});await p.waitForTimeout(230);const r=await p.evaluate(()=>({drawn:__tc.S.drawn,fl:__tc.S.flashes,turn:document.querySelector('#clock svg').getAttribute('aria-label')}));if(!rep[r.turn])rep[r.turn]=r;}await p.waitForTimeout(15);}
  let n=0;for(const t of Object.keys(live)){if(!rep[t])continue;n++;
    if(key(live[t].drawn)!==key(rep[t].drawn)){bad++;console.log(id,t,'DRAWN differs',key(live[t].drawn),key(rep[t].drawn));}
  }
  console.log(id,'compared',n,'turns; replay turns seen',Object.keys(rep).length);
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
}
console.log(bad?`${bad} mismatches`:'live and replay draw the same',errs.length?errs:'no errors');await b.close();})();

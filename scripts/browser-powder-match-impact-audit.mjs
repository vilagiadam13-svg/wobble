import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4921');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const [touch,scenario] of [false,true].flatMap(touch=>['preset','crowd'].map(s=>[touch,s]))){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'1640531537','render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,place}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html'+(scenario==='preset'?'':'?debug=1'),origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  if(scenario==='crowd'){await page.locator('#ffa').check();await page.locator('#physical-damage').check();}
  await press(scenario==='preset'?'quick-battle':'crowd-trial');
  await page.waitForFunction(count=>window.__audit.lab.dummyCount===count,scenario==='preset'?6:16);
  const proof=await page.evaluate(()=>{
   const {lab,step,match,controllers}=window.__audit,m=match(),pops=[],records=[],owners=new Map(),sample=()=>m.health.map((hp,i)=>({hp,p:lab.units[i]?.get('pelvis')?.body.translation(),state:controllers[i]?.state}));
   let peakToys=0;
   const take=m.powder.takeEvents.bind(m.powder);
   m.powder.takeEvents=()=>{const events=take();for(const e of events)if(e.cue==='pop')pops.push({...e,tick:lab.simulationTick,owner:owners.get(e.id)});return events;};
   for(let n=0;n<1750;n++){
    const before=sample(),prev=pops.length;for(const toy of m.powder.toys)owners.set(toy.id,toy.owner);
    step();peakToys=Math.max(peakToys,m.powder.toys.length);const after=sample(),tick=lab.simulationTick;
    for(const rec of records)for(const near of rec.near)if(tick-rec.tick===24&&after[near.i]?.p){
     const p=after[near.i].p;near.travel24=+Math.hypot(p.x-near.start.x,p.z-near.start.z).toFixed(2);near.state24=after[near.i].state;
    }
    for(const pop of pops.slice(prev)){
     const near=after.flatMap(({p,hp},i)=>{
      if(!p||!before[i]?.p||before[i].hp<=0)return [];
      const d=Math.hypot(p.x-pop.point.x,p.z-pop.point.z,Math.max(0,Math.abs(p.y-pop.point.y)-.75));
      if(d>5)return [];
      const hits=m.frameImpacts.filter(h=>h.victim===i&&h.sound==='powder');
      return [{i,d:+d.toFixed(2),damage:+hits.reduce((s,h)=>s+h.power,0).toFixed(2),hpChange:+(before[i].hp-hp).toFixed(2),state:before[i].state,start:p}];
     }).sort((a,b)=>a.d-b.d);
     records.push({tick,owner:pop.owner,point:pop.point,near});
    }
    if(records.length&&tick>=records.at(-1).tick+24&&(m.finished||records.length>=3))break;
   }
   return {records,peakToys,totalHits:m.hits,shots:[...m.powder.units.values()].map(s=>s.shots),hits:m.powderHits,repairs:lab.integrityRepairs};
  });
  assert.equal(proof.repairs,0);
  assert.deepEqual(errors,[]);
  assert.ok(proof.totalHits>0,JSON.stringify(proof));
  assert.ok(proof.peakToys<=(scenario==='preset'?1:2));
  if(process.env.POWDER_BASELINE!=='1'&&scenario==='preset'){
   assert.ok(proof.records.length&&proof.hits>0);
   assert.ok(proof.records.some(pop=>pop.near.some(target=>target.i!==pop.owner&&target.damage>=30&&target.travel24>=.85)),JSON.stringify(proof));
  }
  if(scenario==='crowd')assert.ok(proof.shots.some(n=>n>0)&&proof.records.length>0,JSON.stringify(proof));
  console.log('POWDER_MATCH_IMPACT',JSON.stringify({touch,scenario,...proof}));
  await page.close();
 }
}finally{await browser.close();}

import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:40384'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:40385')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [touch,arena] of [[false,'grid'],[true,'timber']]){
  const pair=[];
  for(const origin of urls){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1250,height:850}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,ffa:true,randomize:false,seed:42,'render-quality':'50'})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
   const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
   for(const [team,dz,yaw] of [['blue',-3.1,0],['red',3.3,Math.PI]]){
    await click('team-'+team);await click('add-bowman');
    await page.evaluate(({arena,dz,yaw})=>{
     const x=arena==='timber'?-4.4:0,z=arena==='timber'?dz-5:dz;
     const {place,lab}=window.__audit;place({x,y:lab.groundHeight(x,z),z},yaw);
    },{arena,dz,yaw});
   }
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===2);
   const report=await page.evaluate(async()=>{
    const {view,lab,step,match}=window.__audit,m=match();
    const {meshEnvelopeClips,sphereEnvelopeClip}=await import('/prototypes/equipment/pose-clearance.mjs');
    const before=new Map(),traces=[],shots=[];
    const chest={center:[0,-.025,0],half:[.275,.247,.213],margin:.022,label:'drawing arm into jerkin'};
    let clips=0,checked=0;
    for(let i=0;i<720;i++){
     step();view.sync(lab,1,null);
     for(const [slot,bow] of m.bows.units){
      const kit=view.bowmen.units.get(slot),prior=before.get(slot),nocked=kit.arrow.visible;
      if(prior&&prior.shots<bow.shots)shots.push({slot,tick:lab.simulationTick,shots:bow.shots,nocked:prior.nocked});
      before.set(slot,{nocked,shots:bow.shots});
      if(nocked&&bow.draw>.62){
       const torso=kit.mounts.get('torso'),forearm=kit.mounts.get('right forearm'),hand=kit.mounts.get('right hand');
       const palm=sphereEnvelopeClip(hand.getWorldPosition(hand.position.clone()),torso,{...chest,radius:.083});
       const cuff=meshEnvelopeClips(forearm,torso,chest);
       clips+=Number(palm.depth>0||cuff.depth>0);checked+=cuff.sampled;
      }
     }
     if(i%8===0)traces.push([lab.simulationTick,m.bows.arrows.map(a=>[a.id,{...a.point},{...a.direction},a.stuck])]);
    }
    return {shots,traces,clips,checked,hits:m.arrowHits,hp:m.health,repairs:lab.integrityRepairs};
   });
   assert.ok(report.checked>1000&&report.shots.length>3);assert.equal(report.repairs,0);
   pair.push(report);await page.close();
  }
  const [a,b]=pair;
  const delivery=x=>x.shots.map(({slot,tick,shots})=>[slot,tick,shots]);
  assert.deepEqual([delivery(b),b.traces,b.hits,b.hp,b.repairs],[delivery(a),a.traces,a.hits,a.hp,a.repairs]);
  const metrics={touch,arena,total:b.shots.length,missedBefore:a.shots.filter(v=>!v.nocked).map(v=>v.tick),
   missedAfter:b.shots.filter(v=>!v.nocked).map(v=>v.tick),samples:b.checked,clipsBefore:a.clips,clipsAfter:b.clips,hits:b.hits,repairs:b.repairs};
  console.log('BOW_DRAW_SHOULDER',JSON.stringify(metrics));
  assert.ok(metrics.missedAfter.length<metrics.missedBefore.length,JSON.stringify(metrics));
  assert.ok(!a.shots.some((event,i)=>event.nocked&&!b.shots[i].nocked),'an already visible draw must not disappear');
  assert.equal(metrics.clipsAfter,0);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

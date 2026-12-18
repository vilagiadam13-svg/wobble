import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:40378'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:40379')];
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
    const {BOW_TIPS}=await import('/prototypes/equipment/bowman-geometry.mjs');
    const before=new Map(),sequence=[],traces=[],shots=[];
    for(let i=0;i<720;i++){
     step();view.sync(lab,1,null);
     for(const [slot,bow] of m.bows.units){
      const kit=view.bowmen.units.get(slot),prior=before.get(slot),depth=BOW_TIPS[0][2]-2*kit.strings[0].position.z;
      const frame={tick:lab.simulationTick,depth,arrow:kit.arrow.visible,armed:bow.armed};
      if(prior&&prior.shots<bow.shots){
       shots.push([slot,frame.tick,bow.shots,frame.arrow,prior.depth,prior.arrow,frame.armed]);
       if(prior.depth>.217&&prior.arrow&&frame.armed)sequence.push({slot,launch:frame.tick,frames:[prior,frame]});
      }else for(const s of sequence)if(s.slot===slot&&frame.tick-s.launch<=4)s.frames.push(frame);
      before.set(slot,{...frame,shots:bow.shots});
     }
     if(i%8===0)traces.push([lab.simulationTick,m.bows.arrows.map(a=>[a.id,{...a.point},{...a.direction},a.stuck])]);
    }
    return {sequence,shots,traces,hits:m.arrowHits,hp:m.health,repairs:lab.integrityRepairs};
   });
   assert.ok(report.sequence.some(s=>s.frames.length>=5),JSON.stringify({touch,arena,shots:report.shots,max:report.sequence.length}));assert.equal(report.repairs,0);
   pair.push(report);await page.close();
  }
  const [a,b]=pair;
  assert.deepEqual([b.shots.map(s=>s.slice(0,4)),b.traces,b.hits,b.hp,b.repairs],[a.shots.map(s=>s.slice(0,4)),a.traces,a.hits,a.hp,a.repairs]);
  let improved=0;
  for(const x of b.sequence){
   if(x.frames.length<5||x.frames.some(f=>!f.armed))continue;
   // A later pose fix can make additional arrows visible. Only compare
   // relaxation on shots that were already visibly nocked in the original.
   const old=a.sequence.find(y=>y.slot===x.slot&&y.launch===x.launch);
   if(!old)continue;
   assert.ok(old.frames[0].depth-old.frames[1].depth>.025,'fixture must start with an abrupt old release');
   assert.ok(x.frames.slice(1).every(f=>!f.arrow),'the in-hand arrow must disappear at launch');
   const d=x.frames.map(f=>+f.depth.toFixed(5));
   assert.ok(d[1]>.19&&d.at(-1)<=.19001,JSON.stringify(d));
   assert.ok(d.every((n,i)=>i===0||n<=d[i-1]+1e-5&&d[i-1]-n<=.111),JSON.stringify(d));
   improved++;
  }
  assert.ok(improved>0);
  console.log('BOW_STRING_RECOVERY',JSON.stringify({touch,arena,improved,hits:b.hits,shots:b.shots.length,repairs:b.repairs,first:{before:a.sequence[0].frames.map(f=>f.depth),after:b.sequence[0].frames.map(f=>f.depth)}}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

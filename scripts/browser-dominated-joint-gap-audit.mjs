import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4661'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4662')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const result=await page.evaluate(()=>{
    const {lab,step,match}=window.__audit,m=match();
    const doGap=lab.jointGap.bind(lab),scan=lab.repairSeparatedRigs.bind(lab),hypot=Math.hypot;
    let active=false,scanning=false,lengths=0,connections=0;
    lab.repairSeparatedRigs=()=>{scanning=true;try{return scan();}finally{scanning=false;}};
    lab.jointGap=(...args)=>{if(scanning)connections++;active=scanning;try{return doGap(...args);}finally{active=false;}};
    Math.hypot=(...args)=>{if(active)lengths++;return hypot(...args);};
    const trace=[],gaps=[];
    const state=()=>[lab.simulationTick,lab.currentGap,lab.peakGap,lab.integrityRepairs,[...m.health],m.hits,m.electricHits,
     lab.parts.map(p=>[p.unit,p.def.name,p.current,p.body.linvel(),p.body.angvel()])];
    try{
     for(let i=0;i<420;i++){
      step();gaps.push([lab.currentGap,lab.peakGap,lab.integrityRepairs]);
      if(i%30===0)trace.push(state());
     }
     const normal={hits:m.hits,losses:m.eliminations,repairs:lab.integrityRepairs,connections,lengths,tick:lab.simulationTick};
     const foot=lab.get('left foot',0),p=foot.body.translation();
     foot.body.setTranslation({x:p.x+1.9,y:p.y+.8,z:p.z},true);
     lab.repairSeparatedRigs();
     const repair=state();
     return {normal,gaps,trace,repair};
    }finally{Math.hypot=hypot;}
   });
   assert.ok(result.normal.hits>0&&result.normal.connections>60000&&result.normal.repairs===0);
   assert.equal(result.repair[3],result.normal.repairs+1);
   console.log('DOMINATED_JOINT_GAP_BROWSER',JSON.stringify({arena,touch,version,...result.normal,deliberateRepairs:result.repair[3]}));
   pair.push(result);await page.close();
  }
  const [before,after]=pair;
  assert.equal(after.normal.connections,before.normal.connections);
  assert.ok(after.normal.lengths<.15*before.normal.lengths,JSON.stringify(pair.map(a=>a.normal)));
  assert.deepEqual(after.trace,before.trace);assert.deepEqual(after.gaps,before.gaps);assert.deepEqual(after.repair,before.repair);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

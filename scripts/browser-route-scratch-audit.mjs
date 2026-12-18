import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4657'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4658')];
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
   await page.route('**/src/arena-navigation.ts*',async route=>{
    const response=await route.fetch(),source=await response.text();
    const point=/const pos = \(i\) => ([^;]+);/;
    const buffer='new Float64Array(N)';
    assert.ok(point.test(source)&&source.includes(buffer),'route-local profiler insertion points');
    const body=source.replace(point,'const pos = (i) => (globalThis.__routeAudit.points++, $1);')
     .replace(buffer,'(globalThis.__routeAudit.allocations++, new Float64Array(N))');
    await route.fulfill({response,body});
   });
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,match:()=>match}; '+anchor)});
   });
   await page.addInitScript(()=>globalThis.__routeAudit={points:0,allocations:0});
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const report=await page.evaluate(async()=>{
    const nav=await import('/src/arena-navigation.ts'),{view,lab,clock,step,reset,match}=window.__audit,m=match();
    const {setNavigationProfiling,readNavigationProfiling}=nav,stages=[];
    Object.assign(globalThis.__routeAudit,{points:0,allocations:0});setNavigationProfiling(true);
    try{
     if(lab.arena==='grid'){
      for(const [x,z] of [[-.35,-2.5],[1.0,1.9],[-1.2,3.8]])lab.spawnProp('block',{x,y:.45,z});
     }
     for(let i=0;i<650;i++){
      clock.singleStep(step);
      if(i%20===0)stages.push(JSON.stringify([m.health,lab.parts.map(p=>p.current),m.hits,m.eliminations]));
     }
     view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
     const outcome={hits:m.hits,losses:m.eliminations,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls,
      stats:readNavigationProfiling(),...globalThis.__routeAudit};
     reset(true);view.sync(lab,1,null);
     return {stages,...outcome,residual:lab.dummyCount};
    }finally{setNavigationProfiling(false);}
   });
   assert.ok(report.hits>0&&report.repairs===0&&report.draws>0);
   assert.equal(report.residual,0);
   console.log('ROUTE_SCRATCH_BROWSER',JSON.stringify({arena,touch,version,...report,stages:undefined}));
   pair.push(report);await page.close();
  }
  const [a,b]=pair;
  assert.ok(a.stats.routeEdgeChecks>=15);
  assert.ok(a.allocations>=2);
  assert.equal(b.allocations,1,'each browser only needs its arena size once');
  assert.ok(a.points-b.points>=2*a.stats.routeEdgeChecks,'eliminate both short-lived cell points per fresh tested edge');
  assert.ok(b.points<.45*a.points,'materially fewer temporary cell points');
  assert.deepEqual({...a,points:undefined,allocations:undefined},{...b,points:undefined,allocations:undefined});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

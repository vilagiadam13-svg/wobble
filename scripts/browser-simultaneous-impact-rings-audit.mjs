import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4724'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4725')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true})));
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
   const v=await page.evaluate(()=>{
    const {view,lab,step,match}=window.__audit,m=match(),frames=[];
    const actual=view.impact.bind(view);let shown=[];
    view.impact=(point,dir,power,electric,...extra)=>{
     if(!electric)shown.push([point,power]);
     return actual(point,dir,power,electric,...extra);
    };
    for(let i=0;i<800;i++){
     shown=[];step();
     const hits=m.frameImpacts.map(h=>[h.point,h.power,h.electric,h.sound]);
     if(hits.length||shown.length)frames.push({tick:lab.simulationTick,hits,shown});
    }
    return {frames,hits:m.hits,electric:m.electricHits,repairs:lab.integrityRepairs,health:[...m.health]};
   });
   assert.ok(v.hits>0&&v.repairs===0);
   assert.ok(v.frames.every(f=>f.shown.length<=(version?3:1)));
   for(const f of v.frames)for(const e of f.shown)
    assert.ok(f.hits.some(h=>!h[2]&&h[3]!=='powder'&&h[1]===e[1]&&h[0].x===e[0].x&&h[0].y===e[0].y&&h[0].z===e[0].z));
   pair.push(v);
   await page.close();
  }
  const exact=r=>r.frames.filter(f=>f.hits.length).map(({tick,hits})=>[tick,hits]);
  assert.deepEqual(exact(pair[0]),exact(pair[1]));
  assert.deepEqual(pair[0].health,pair[1].health);
  const added=pair[1].frames.filter(f=>f.shown.length>1);
  assert.ok(added.length>0,'need real same-tick separated impacts');
  console.log('SIMULTANEOUS_IMPACT_RINGS_BROWSER_OK',JSON.stringify({touch,hits:pair[1].hits,electric:pair[1].electric,repairs:pair[1].repairs,multi:added.map(f=>[f.tick,f.shown.length]),max:Math.max(...pair[1].frames.map(f=>f.shown.length))}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

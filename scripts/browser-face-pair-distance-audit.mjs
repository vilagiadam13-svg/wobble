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
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const report=await page.evaluate(()=>{
    const {view,lab,clock,step,reset,match}=window.__audit,m=match();
    const update=lab.updateFaces.bind(lab),trace=[],stages=[];
    let reads=0,steps=0,activeSum=0;
    lab.updateFaces=()=>{
     const parts=lab.units.flatMap((rig,i)=>lab.limpUnits.has(i)||!rig.get('head')?[]:[rig.get('head').current]);
     activeSum+=parts.length;steps++;
     const saved=parts.map(p=>[p,p.p]);
     for(const [pose,point] of saved)Object.defineProperty(pose,'p',{configurable:true,enumerable:true,get(){reads++;return point;}});
     try{return update();}finally{for(const [pose,point] of saved)Object.defineProperty(pose,'p',{value:point,configurable:true,enumerable:true,writable:true});}
    };
    for(let i=0;i<600;i++){
     clock.singleStep(step);
     trace.push([...lab.faces].map(([i,f])=>[i,f.x,f.y,f.age,f.death?.age]));
     if(i%80===0)stages.push([m.health,lab.parts.map(p=>p.current),m.hits,m.eliminations]);
    }
    view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    const outcome={hits:m.hits,losses:m.eliminations,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls};
    reset(true);view.sync(lab,1,null);
    return {reads,steps,activeSum,trace,stages,...outcome,cachedAfterReset:(lab.faceHeads?.length??0)+(lab.facePoints?.filter(Boolean).length??0)};
   });
   assert.ok(report.hits>0&&report.losses>0&&report.repairs===0&&report.draws>0);
   assert.equal(report.steps,600);assert.equal(report.cachedAfterReset,0);
   console.log('FACE_PAIR_DISTANCE_BROWSER',JSON.stringify({arena,touch,version,...report,trace:undefined,stages:undefined}));
   pair.push(report);await page.close();
  }
  const [a,b]=pair;
  assert.equal(b.activeSum,a.activeSum);
  assert.equal(b.reads,b.activeSum,'read each solved head position once per face update');
  assert.ok(b.reads<.10*a.reads);
  assert.deepEqual({...a,reads:undefined},{...b,reads:undefined});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

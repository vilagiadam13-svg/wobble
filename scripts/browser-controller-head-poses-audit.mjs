import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4670'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4671')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:false})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,controllers,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   await page.evaluate(()=>{
    const {lab,clock,step,controllers,match}=window.__audit;
    if(document.querySelector('#ffa').checked)throw Error('idle fixture must start without auto fight');
    const p=Object.getPrototypeOf(lab.get('head').body),translation=p.translation,head=new Set(lab.units.map(rig=>rig.get('head').body.handle));
    const host=Object.getPrototypeOf(controllers[0]),impl=host.step,gaze=host.updateGaze,steady=host.steadyHead;
    let inStep=false,inGaze=false;
    const report={reads:0,readsInGaze:0,calls:0,gazes:0,frames:[]};
    p.translation=function(){if(inStep&&head.has(this.handle)){report.reads++;if(inGaze)report.readsInGaze++;}return translation.call(this);};
    host.step=function(...args){inStep=true;report.calls++;try{return impl.apply(this,args);}finally{inStep=false;}};
    host.updateGaze=function(...args){inGaze=true;report.gazes++;try{return gaze.apply(this,args);}finally{inGaze=false;}};
    host.steadyHead=function(...args){inGaze=true;report.gazes++;try{return steady.apply(this,args);}finally{inGaze=false;}};
    const run=n=>{
     const m=match();report.reads=report.readsInGaze=report.calls=report.gazes=0;report.frames=[];
     for(let i=0;i<n;i++){
      clock.singleStep(step);
      if(i%12===0)report.frames.push(JSON.stringify([m.health,lab.parts.map(p=>[p.current,p.body.linvel()]),m.hits,m.eliminations,controllers.map(c=>[c.gaze,c.gazePitch,c.footGroundMask])]));
     }
     return {...report,repairs:lab.integrityRepairs,hits:m.hits,losses:m.eliminations};
    };
    window.__audit.run=run;window.__audit.idle=run(140);
    window.__audit.cleanup=()=>{p.translation=translation;host.step=impl;host.updateGaze=gaze;host.steadyHead=steady;};
   });
   if(touch)await page.locator('#ffa').tap();else await page.locator('#ffa').check();
   const report=await page.evaluate(()=>{
    const a=window.__audit;
    try{
     if(!document.querySelector('#ffa').checked)throw Error('real auto fight toggle failed');
     const fight=a.run(620);
     a.reset(true);a.view.sync(a.lab,1,null);
     return {idle:a.idle,fight,residual:a.lab.dummyCount};
    }finally{a.cleanup();}
   });
   assert.ok(report.idle.calls===2240&&report.fight.hits>0&&report.fight.losses>0&&report.fight.repairs===0);
   assert.equal(report.residual,0);
   const compact=phase=>({...phase,frames:undefined});
   console.log('CONTROLLER_HEAD_POSES_BROWSER',JSON.stringify({arena,touch,version,idle:compact(report.idle),fight:compact(report.fight)}));
   pair.push(report);await page.close();
  }
  for(const name of ['idle','fight']){
   const a=pair[0][name],b=pair[1][name];
   assert.ok(a.reads>b.reads&&a.readsInGaze>b.readsInGaze);
   if(name==='idle')assert.ok(b.readsInGaze<.10*a.readsInGaze&&b.reads<.15*a.reads);
   assert.deepEqual({...a,reads:undefined,readsInGaze:undefined},{...b,reads:undefined,readsInGaze:undefined});
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

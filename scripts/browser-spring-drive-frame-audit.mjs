import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4638'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4639')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,reset,Controller:ActiveRagdollController}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(arena=>{
    const {view,lab,clock,step,controllers,match,reset,Controller}=window.__audit;
    const inp=id=>document.querySelector('#'+id);clock.advance=()=>0;
    inp('arena').value=arena;inp('randomize').checked=false;inp('seed').value='42';inp('ffa').checked=true;inp('remove-corpses').checked=false;
    reset(true);clock.setPaused(true);
    const m=match();
    for(const dir of [-1,1])for(const x of [-1.9,0,1.9]){
     const z=dir*(arena==='grid'?1.66:2.08),i=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},dir===1?Math.PI:0,(42+Math.imul(x*10,19)+dir*697)>>>0,dir===1?'blue':'red');
     if(i===null)throw Error('missing Spring fighter');
     m.addFighter(i);controllers[i]=new Controller(lab,i);
     if(!m.equipFist(i))throw Error('missing Spring Fist');
     lab.spreadSpawn(i);
    }
    const loose=m.spawnLoose('fist',{x:3.72,y:lab.groundHeight(3.72,-1.7)+.62,z:-1.7},0);
    if(!loose)throw Error('missing loose launcher');
    const ws=[...lab.fists.values()],trace=[];
    const proto=Object.getPrototypeOf(loose.body),originalT=proto.translation,originalR=proto.rotation;
    let drives=0,inDrive=false,translations=0,rotations=0,manualFired=false;
    proto.translation=function(...args){if(inDrive)translations++;return originalT.apply(this,args);};
    proto.rotation=function(...args){if(inDrive)rotations++;return originalR.apply(this,args);};
    for(const w of ws){
     const drive=w.drive.bind(w);
     w.drive=()=>{inDrive=true;drives++;try{return drive();}finally{inDrive=false;}};
    }
    try{
     for(let t=0;t<(arena==='grid'?410:310);t++){
      if(t===34)manualFired=loose.fire(loose.axis,true);
      step();
      if(t%12===0)trace.push({
       poses:lab.parts.map(p=>[p.current.p,p.current.q]),
       gear:ws.filter(w=>w.body.isValid()&&w.glove.isValid()).map(w=>[w.current,w.gloveCurrent,w.age,w.shots,w.hits,w.firing,w.wasOutgoing,w.previousScale,w.currentScale,w.boingAge,w.boingStart,w.collider.radius()]),
       health:[...m.health],hits:m.hits,fistHits:m.fistHits,repairs:lab.integrityRepairs
      });
     }
    }finally{proto.translation=originalT;proto.rotation=originalR;}
    lab.collapse();view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    return {manualFired,drives,translations,rotations,trace,fistHits:m.fistHits,hits:m.hits,totalShots:ws.reduce((n,w)=>n+w.shots,0),repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls};
   },arena);
   assert.ok(result.manualFired&&result.totalShots>0&&result.draws>0,JSON.stringify({...result,trace:undefined}));
   if(arena==='timber')assert.ok(result.fistHits>0&&result.totalShots>1);
   pair.push(result);
   console.log('SPRING_DRIVE_FRAME_BROWSER_OK',JSON.stringify({arena,touch,version,...result,trace:undefined}));
   await page.close();
  }
  assert.deepEqual(pair[0].trace,pair[1].trace);
  assert.equal(pair[1].repairs,pair[0].repairs);
  assert.equal(pair[0].drives,pair[1].drives);
  assert.equal(pair[1].translations,pair[1].drives*2);
  assert.equal(pair[1].rotations,pair[1].drives);
  assert.ok(pair[1].translations<=pair[0].translations*.51);
  assert.ok(pair[1].rotations<=pair[0].rotations*.34);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

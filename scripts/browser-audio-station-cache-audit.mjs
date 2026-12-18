import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4684'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4685')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50'}));
   const proto=AudioParam.prototype,original=proto.setTargetAtTime,byParam=new WeakMap();
   window.__mixHistory=byParam;
   proto.setTargetAtTime=function(value,time,tau){const prior=byParam.get(this)??[];prior.push([value,tau]);byParam.set(this,prior);return original.call(this,value,time,tau);};
  });
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.loops.size===3);
  const proof=await page.evaluate(()=>{
   const {audio,clock,lab}=window.__audit;
   clock.advance=()=>0;clock.setPaused(true);
   const update=audio.updateMap.bind(audio);audio.updateMap=()=>{};
   const targetParams=()=>Object.fromEntries([...audio.loops].flatMap(([name,run])=>[
    [name+':gain',run.gain.gain],...(run.pan?[[name+':pan',run.pan.pan]]:[]),...(run.filter?[[name+':filter',run.filter.frequency]]:[])
   ]));
   const hist=p=>window.__mixHistory.get(p)??[];
   const snapshot=(parameters)=>Object.fromEntries(Object.entries(parameters).map(([k,p])=>[k,hist(p).at(-1)]));
   const counts=(parameters)=>Object.values(parameters).reduce((n,p)=>n+hist(p).length,0);
   const params=targetParams();
   const camera={x:4,y:2.6,z:15.8},look={x:1,y:.3,z:11};
   audio.listener(camera,look);audio.setAmbience(.35);update();
   const start=snapshot(params),n=counts(params);
   const hypot=Math.hypot;let work=0,earChanges=0;
   // Count the exact Web Audio listener/map distance computations; use
   // the installed runner and decoded looping banks, not a mock audio mix.
   Math.hypot=(...args)=>{work++;return hypot(...args);};
   try{
    for(let f=0;f<120;f++){
     const prior=audio.ear;audio.listener(camera,look);update();
     if(audio.ear!==prior)earChanges++;
    }
   }finally{Math.hypot=hypot;}
   const stationary=counts(params)-n;
   audio.listener({...camera,y:7},look);update();
   const higher=snapshot(params);
   audio.listener({...camera,y:7},{...look,x:9,z:17});update();
   const turned=snapshot(params);
   audio.listener({x:-14,y:7,z:5},{x:-11,y:1,z:11});update();
   const moved=snapshot(params);
   audio.setAmbience(.67);update();
   const louder=snapshot(params);
   const silentCtx=audio.ctx.currentTime;
   audio.mute();
   const stopped=audio.loops.size;
   return {start,moved,louder,higher,turned,stationary,work,earChanges,channels:Object.keys(params).length,stopped,silentCtx,repairs:lab.integrityRepairs};
  });
  assert.equal(proof.repairs,0);assert.equal(proof.stopped,0);
  assert.equal(proof.channels,7);
  assert.equal(proof.stationary,0);
  assert.equal(proof.work,version?480:3120);
  assert.equal(proof.earChanges,version?0:120);
  assert.notDeepEqual(proof.start,proof.higher);
  assert.notDeepEqual(proof.higher,proof.turned);
  assert.ok(Object.values(proof.start).every(Array.isArray));
  assert.notDeepEqual(proof.start,proof.moved);assert.notDeepEqual(proof.moved,proof.louder);
  if(version){const old=rows.at(-1);for(const field of ['start','moved','louder','higher','turned'])assert.deepEqual(proof[field],old[field]);}
  const {silentCtx,...report}=proof;
  console.log('AUDIO_STATION_CACHE_BROWSER_OK',JSON.stringify({touch,version,...report}));
  assert.deepEqual(errors,[]);rows.push(proof);await page.close();
 }
}finally{await browser.close();}

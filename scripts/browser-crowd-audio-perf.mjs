import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const count=Number(process.env.CROWD_COUNT??16),sampleTicks=Number(process.env.CROWD_TICKS??240);
assert.ok(Number.isInteger(count)&&count>=1&&count<=16);
assert.ok(Number.isInteger(sampleTicks)&&sampleTicks>=120&&sampleTicks<=1200);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__crowd={view,lab,clock,step,audio,objectAudio,worldAudio,match:()=>match,place,selectKind,controllers,armor:()=>footmanArmor(lab)}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#render-quality','75');
 await page.evaluate(()=>{
  document.querySelector('#randomize').checked=false;
  document.querySelector('#seed').value='42';
  document.querySelector('#remove-corpses').checked=false;
  window.__crowd.clock.advance=()=>0;
 });
 await page.selectOption('#arena','timber');
 await page.locator('#reset').click();
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__crowd.audio.active&&window.__crowd.audio.loops.size>=3);
 const initial=await page.evaluate(n=>{
  const a=window.__crowd,positions=[],types=['footman','plain','thunder','fist','bowman','ram','footman','plain'];
  for(let i=0;i<n;i++){
   const j=i>>1,red=i%2===0,x=red?-7:7,z=(j-3.5)*2.1+(red?-.35:.35);
   document.querySelector('#team-'+(red?'red':'blue')).click();
   a.selectKind(types[j]);
   for(const [dx,dz] of [[0,0],[1,0],[-1,0],[0,.8],[0,-.8],[1,.8],[-1,-.8],[2,0],[-2,0],[3,0],[-3,0],[2,1.4],[-2,-1.4],[4,2],[-4,-2]]){
    const px=x+dx,pz=z+dz;
    a.place({x:px,y:a.lab.groundHeight(px,pz),z:pz},red?Math.PI/2:-Math.PI/2);
    if(a.lab.dummyCount===i+1){positions.push([px,pz]);break;}
   }
   if(a.lab.dummyCount!==i+1)throw Error('catalog blocked fighter '+i+' '+types[j]+' at '+x+','+z+': '+document.querySelector('#placement-status').textContent);
  }
  a.view.camera.position.set(0,8,15);a.view.controls.target.set(0,1,0);a.view.controls.update();
  a.audio.listener(a.view.camera.position,a.view.controls.target);
  a.clock.setPaused(true);
  return {count:a.lab.dummyCount,arena:a.lab.arena,types,positions,parts:a.lab.parts.length,joints:a.lab.joints.length,props:a.lab.props.length,active:a.audio.active};
 },count);
 assert.equal(initial.count,count,'all positions must spawn through the actual editor placement validation');
 assert.equal(initial.arena,'timber');assert.equal(initial.active,true);
 await page.evaluate(options=>{window.__countCaptureRecords=options.records;window.__countArmorReads=options.armor;window.__countImpactVelocityReads=options.impactVelocity;},
  {records:process.env.CROWD_CAPTURE_RECORDS==='1',armor:process.env.CROWD_ARMOR_CAPTURE_READS==='1',impactVelocity:process.env.CROWD_CHECKED_VELOCITY_READS==='1'});
 await page.evaluate(()=>{
  const a=window.__crowd,m=a.match();
  window.__samples={};window.__cues={};
  if(window.__countImpactVelocityReads){
   const d=a.lab.destruction,call=d.capture,proto=Object.getPrototypeOf(a.lab.parts[0].body);
   let inCapture=false;window.__impactVelocityReads={sampleCount:0,linvel:0,angvel:0};
   d.capture=function(...args){
    inCapture=true;
    try{const r=call.apply(this,args);window.__impactVelocityReads.sampleCount+=d.motion.size;return r;}finally{inCapture=false;}
   };
   for(const prop of ['linvel','angvel']){
    const read=proto[prop];proto[prop]=function(...args){if(inCapture)window.__impactVelocityReads[prop]++;return read.apply(this,args);};
   }
  }
  if(window.__countCaptureRecords){
   const d=a.lab.destruction,call=d.capture,cold=new WeakSet();
   window.__captureRecords={snapshots:0,bodySamples:0,colliderSamples:0,newRecords:0};
   d.capture=function(...args){
    const value=call.apply(this,args),counts=window.__captureRecords;
    counts.snapshots++;counts.bodySamples+=d.motion.size;counts.colliderSamples+=d.colliderPose.size;
    for(const entries of [d.motion,d.colliderPose])for(const x of entries.values())if(!cold.has(x)){cold.add(x);counts.newRecords++;}
    return value;
   };
  }
  if(window.__countArmorReads){
   const armor=a.armor(),capture=armor.capture;let sampling=false;
   const body=Object.getPrototypeOf(a.lab.parts[0].body),collider=Object.getPrototypeOf(a.lab.parts[0].collider);
   window.__armorCaptureReads={ticks:0,worldCom:0,linvel:0,angvel:0,translation:0,rotation:0};
   armor.capture=function(...args){
    sampling=true;window.__armorCaptureReads.ticks++;
    try{return capture.apply(this,args);}finally{sampling=false;}
   };
   for(const [object,methods] of [[body,['worldCom','linvel','angvel']],[collider,['translation','rotation']]])for(const key of methods){
    const read=object[key];object[key]=function(...args){if(sampling)window.__armorCaptureReads[key]++;return read.apply(this,args);};
   }
  }
  const wrap=(o,k,label)=>{
   const old=o[k];o[k]=function(...args){const t=performance.now();try{return old.apply(this,args);}finally{window.__samples[label]=(window.__samples[label]??0)+performance.now()-t;}};
  };
  wrap(a.lab.world,'step','rapier');wrap(a.lab,'step','world');wrap(a.lab,'resolveDestruction','destruction');wrap(m,'beforeStep','preAI');wrap(m,'afterStep','combatResolve');wrap(m,'capturePhysics','contactCapture');wrap(a.objectAudio,'capture','captureAudio');wrap(a.objectAudio,'collect','collectAudio');wrap(a.worldAudio,'impacts','weaponAudio');wrap(a.audio,'gait','gait');wrap(a.audio,'fighter','voice');
  const play=a.audio.play;a.audio.play=function(cue,...args){const played=play.call(this,cue,...args);if(played)window.__cues[cue]=(window.__cues[cue]??0)+1;return played;};
  for(let i=0;i<60;i++)a.clock.singleStep(a.step);
 });
 const devtools=await page.context().newCDPSession(page);
 if(process.env.CROWD_PROFILE){await devtools.send('Profiler.enable');await devtools.send('Profiler.setSamplingInterval',{interval:250});await devtools.send('Profiler.start');}
 const trace=[],results=[];
 for(let i=0;i<sampleTicks;i+=12){
  const out=await page.evaluate(n=>{
   const a=window.__crowd,m=a.match(),steps=[],draw=[],sync=[];
   window.__samples={};
   for(let j=0;j<n;j++){const t=performance.now();a.clock.singleStep(a.step);steps.push(performance.now()-t);}
   let t=performance.now();a.view.setHealth(m.health);a.view.sync(a.lab,1,null);sync.push(performance.now()-t);
   t=performance.now();a.view.render(t);draw.push(performance.now()-t);
   return {timing:window.__samples,steps,draw,sync,hash:[a.lab.simulationTick,m.health,m.hits,m.electricHits,m.blocks,m.physicalHits,a.lab.limpUnits.size,a.lab.props.length,a.lab.parts.map(p=>{const t=p.body.translation();return [t.x,t.y,t.z]})],stats:{alive:m.living,parts:a.lab.parts.length,joints:a.lab.joints.length,props:a.lab.props.length,awake:a.lab.parts.filter(p=>!p.body.isSleeping()).length,repairs:a.lab.integrityRepairs,transients:a.audio.playing.length,cues:window.__cues,impactVelocityReads:window.__impactVelocityReads??undefined,captureRecords:window.__captureRecords??undefined,armorCaptureReads:window.__armorCaptureReads??undefined}};
  },Math.min(12,sampleTicks-i));
  trace.push(out.hash);results.push(out);
 }
 if(process.env.CROWD_PROFILE){const {profile}=await devtools.send('Profiler.stop');writeFileSync(process.env.CROWD_PROFILE,JSON.stringify(profile));}
 const time=k=>results.flatMap(r=>r[k]);
 function dist(a){const s=[...a].sort((a,b)=>a-b),p=x=>+s[Math.floor((s.length-1)*x)].toFixed(3);return {mean:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(3),p50:p(.5),p95:p(.95),p99:p(.99),over16_7:a.filter(x=>x>16.667).length};}
 const report={initial,sampleTicks,stepMs:dist(time('steps')),syncMs:dist(time('sync')),drawSubmitMs:dist(time('draw')),meanSegmentMs:Object.fromEntries(Object.keys(results[0].timing).map(k=>[k,+(results.reduce((n,r)=>n+(r.timing[k]??0),0)/sampleTicks).toFixed(3)])),final:results.at(-1).stats};
 assert.ok(Object.keys(report.final.cues).some(c=>c.startsWith('footstep-')),'actual audio played while profiling');
 assert.deepEqual(errors,[]);
 console.log('WOBBLE_CROWD_AUDIO '+JSON.stringify(report));
 if(process.env.CROWD_TRACE)writeFileSync(process.env.CROWD_TRACE,JSON.stringify(trace));
}finally{await browser.close();}

// #88 real normal-mode matched crowd profile. Instrumentation only.
// KOs are fixture setup through production defeat(), not natural deaths.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {cpus,platform,arch,totalmem} from 'node:os';
import {execFileSync} from 'node:child_process';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const viewport={width:1280,height:800},seed=42,nFrames=Number(process.env.AUDIT_FRAMES||32);
assert.ok(Number.isInteger(nFrames)&&nFrames>=8&&nFrames<=120);
const arenas=(process.env.AUDIT_ARENAS||'grid,timber').split(',');assert.ok(arenas.length&&arenas.every(a=>['grid','timber'].includes(a)));
const software=process.env.AUDIT_SOFTWARE!=='0',headed=process.env.AUDIT_HEADED==='1';
let sha=null;try{sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:!headed,args:['--disable-dev-shm-usage',...(software?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
const report={schema:1,sha,host:{cpu:cpus()[0]?.model,cores:cpus().length,platform:platform(),arch:arch(),memory:totalmem()},browser:browser.version(),software,headed,viewport,seed,nFrames,scenes:[],notes:['Production live RAF and fixed clock; no clock changes.','Retained corpses use real defeat/limp/drop lifecycle, cleanup disabled in fixture only.','Stage timing is CPU-side; frame interval is not GPU-only.','Under 30 intervals = low-sample tail estimates. CI SwiftShader is not user hardware.','Same seeded initial state and camera, dynamic final states can differ as actual tick counts differ.']};
function stats(a){if(!a.length)return null;assert.ok(a.every(x=>Number.isFinite(x)&&x>=0));const s=[...a].sort((a,b)=>a-b),p=q=>s[Math.max(0,Math.ceil(q*s.length)-1)];return {n:s.length,mean:s.reduce((n,x)=>n+x,0)/s.length,p50:p(.5),p95:p(.95),p99:p(.99),max:s.at(-1),over33ms:a.filter(x=>x>33.333).length,over50ms:a.filter(x=>x>50).length,over100ms:a.filter(x=>x>100).length};}
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/mixed-crowd-profile.json',JSON.stringify(report,null,2)+'\n');
async function scene(arena,living,dead,shadowMode,chaos=false){
 const page=await browser.newPage({viewport,deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 try{
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__mixAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController,reset,samples:{frame:frames,tick:costs,ai:aiCosts,contact:contactCosts,world:worldCosts,post:postCosts,sync:syncCosts,render:renderCosts}}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const setup=await page.evaluate(({arena,living,dead,shadowMode,seed,chaos})=>{
   const a=window.__mixAudit,{lab,clock,view,step,controllers,Controller}=a;
   const set=(id,value,event='change')=>{const e=document.getElementById(id);if(typeof value==='boolean')e.checked=value;else e.value=String(value);e.dispatchEvent(new Event(event,{bubbles:true}));};
   set('randomize',false);set('seed',seed);set('arena',arena);
   for(const id of ['ffa','active-balance','auto-recovery','idle-motion','physical-damage'])set(id,true);
   for(const id of ['remove-corpses','anchors','colliders'])set(id,false);
   set('gravity',9.81,'input');set('solver',4,'input');set('muscle-strength',1,'input');set('render-quality','100');
   a.reset(true);clock.setPaused(true);clock.setSpeed(1);const match=a.match(),spawns=[];
   const spawn=(x,z,index,team,deadFixture=false)=>{
    const y=lab.groundHeight(x,z),yaw=team==='red'?Math.PI/2:-Math.PI/2,id=lab.addDummyAt({x,y,z},yaw,seed+index*997,team);
    if(id===null)throw Error('fixture spawn failed');
    controllers[id]=new Controller(lab,id);match.addFighter(id);
    if((deadFixture?index:index-dead)===0&&living+dead>1)match.equipThunder(id);
    if((deadFixture?index:index-dead)===1&&living+dead>1)match.equipFist(id);
    if(deadFixture){match.fighters[id].hp=0;match.defeat(id,controllers);}
    spawns.push({id,x,y,z,yaw,team,dead:deadFixture});
   };
   for(let i=0;i<dead;i++)spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,i%2?'blue':'red',true);
   for(let i=0;i<300;i++)step();
   const rows=Math.ceil(living/2);
   for(let i=0;i<living;i++){const team=i%2?'blue':'red';spawn(living===1?0:team==='red'?-5:5,living===1?0:(Math.floor(i/2)-(rows-1)/2)*1.8+(team==='blue'?.45:-.45),dead+i,team);}
   clock.reset();lab.collapse();view.sync(lab,1,null);
   view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.camera.fov=45;view.camera.updateProjectionMatrix();view.controls.update();
   set('shadows',shadowMode!=='off');view.sunlight.shadow.autoUpdate=shadowMode==='native';view.sunlight.shadow.needsUpdate=true;
   const renderer=view.renderer,gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
   let shadowBinds=0;const setTarget=renderer.setRenderTarget.bind(renderer);renderer.setRenderTarget=(target,...rest)=>{if(target&&target===view.sunlight.shadow.map)shadowBinds++;return setTarget(target,...rest);};
   const snapshot=()=>{
    const m=a.match(),world=lab.world,info=renderer.info.render;
    let bodies=0,sleeping=0,dynamic=0,colliders=0,joints=0,meshes=0,instances=0,awakeRig=0;const pairs=new Set();
    world.forEachRigidBody(b=>{bodies++;if(b.isDynamic()){dynamic++;if(b.isSleeping())sleeping++;}});
    world.forEachCollider(c=>{colliders++;world.contactPairsWith(c,o=>{const x=c.handle,y=o.handle;pairs.add(x<y?x+':'+y:y+':'+x);});});
    world.impulseJoints.forEach(()=>joints++);view.scene.traverseVisible(o=>{if(o.isMesh){meshes++;if(o.isInstancedMesh)instances+=o.count;}});
    for(const p of lab.parts)if(!p.body.isSleeping())awakeRig++;
    return {tick:lab.simulationTick,clockTicks:clock.ticks,lostSeconds:clock.droppedSeconds,paused:clock.paused,speed:clock.speed,units:lab.dummyCount,living:m.living,dead:lab.limpUnits.size,health:m.health,rigBodies:lab.parts.length,props:lab.props.length,rigJoints:lab.joints.length,hits:m.hits,physicalHits:m.physicalHits,integrityRepairs:lab.integrityRepairs,gap:lab.currentGap,shadowBinds,drawCalls:info.calls,triangles:info.triangles,bodies,dynamic,sleeping,colliders,joints,contactPairs:pairs.size,visibleMeshes:meshes,activeInstances:instances,awakeRig,view:{camera:view.camera.position.toArray(),target:view.controls.target.toArray(),fov:view.camera.fov,ratio:renderer.getPixelRatio(),buffer:[renderer.domElement.width,renderer.domElement.height],shadows:renderer.shadowMap.enabled,shadowAuto:view.sunlight.shadow.autoUpdate}};
   };
   let capture=null;
   for(const [name,arr] of Object.entries(a.samples)){const push=arr.push;arr.push=function(...values){if(capture){capture.samples[name].push(...values);if(name==='render'){const {calls,triangles}=renderer.info.render;capture.frames.push({atMs:performance.now()-capture.t0,units:lab.dummyCount,living:a.match().living,dead:lab.limpUnits.size,calls,triangles,shadowBinds});if(capture.frames.length>=capture.wanted){const done=capture.done;capture=null;done();}}}return push.apply(this,values);};}
   a.measure=async(wanted)=>{
    for(let i=0;i<4;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
    const start=snapshot(),data={wanted,t0:performance.now(),samples:Object.fromEntries(Object.keys(a.samples).map(k=>[k,[]])),frames:[],done:null};
    await new Promise(resolve=>{data.done=resolve;capture=data;});
    const elapsedMs=performance.now()-data.t0,end=snapshot();clock.setPaused(true);
    return {start,end,elapsedMs,samples:data.samples,frames:data.frames};
   };
   const initial=snapshot(),device={userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),webglVersion:gl.getParameter(gl.VERSION)};
   if(chaos){if(!lab.destruction.releaseLogs(lab))throw Error('actual trap release fixture failed');}
   clock.setPaused(false);return {initial,device,spawns};
  },{arena,living,dead,shadowMode,seed,chaos});
  assert.equal(setup.initial.units,living+dead);assert.equal(setup.initial.living,living);assert.equal(setup.initial.dead,dead);
  const measured=await page.evaluate(n=>window.__mixAudit.measure(n),nFrames);
  assert.equal(measured.frames.length,nFrames);assert.equal(measured.end.tick-measured.start.tick,measured.end.clockTicks-measured.start.clockTicks);
  assert.ok(measured.end.tick>measured.start.tick);assert.equal(measured.start.paused,false);assert.equal(measured.end.paused,false);assert.equal(measured.start.speed,1);
  const {camera:c0,target:t0,...v0}=measured.start.view,{camera:c1,target:t1,...v1}=measured.end.view;
  assert.deepEqual(v0,v1,'resolution and shadow settings unchanged');
  assert.ok(c0.every((x,i)=>Math.abs(x-c1[i])<1e-5)&&t0.every((x,i)=>Math.abs(x-t1[i])<1e-5),'base camera unchanged across window');
  assert.deepEqual(errors,[]);
  const summary=Object.fromEntries(Object.entries(measured.samples).map(([k,a])=>[k,stats(k==='frame'?a.slice(1):a)]));
  const result={arena,living,dead,shadowMode,chaos,setup,measured,summary,simSeconds:(measured.end.clockTicks-measured.start.clockTicks)/60,droppedSeconds:measured.end.lostSeconds-measured.start.lostSeconds,shadowPasses:measured.end.shadowBinds-measured.start.shadowBinds};
  if(shadowMode==='off')assert.equal(result.shadowPasses,0);
  report.scenes.push(result);await save();
  console.log('MIXED_CROWD_WINDOW',JSON.stringify({arena,living,dead,shadowMode,chaos,summary,elapsedMs:measured.elapsedMs,simSeconds:result.simSeconds,droppedSeconds:result.droppedSeconds,shadowPasses:result.shadowPasses,start:measured.start,end:measured.end}));
 }finally{await page.close();}
}
try{
 for(const arena of arenas){
  for(const [living,dead] of [[1,0],[7,0],[15,0],[7,8]]){
   for(const mode of ['off','cache'])await scene(arena,living,dead,mode);
  }
  await scene(arena,7,8,'native');
  if(arena==='timber')await scene(arena,7,8,'cache',true);
 }
 console.log('MIXED_CROWD_PROFILE_OK',JSON.stringify({scenes:report.scenes.length,sha}));
}finally{await save();await browser.close();}

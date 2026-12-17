// #69 visual identity audit, requires A's impact-log model + B's isImpactLog.
// Actual ray picking, release and held input. The two controlled impact poses
// are fixtures; neither gameplay blast nor VFX is injected. Run on composed
// candidate only; the standalone D branch intentionally lacks A/B APIs.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:850},deviceScaleFactor:1});
 page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__impactAudit={view,lab,step,clock,grab}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const canvas=page.locator('#viewport canvas');
 const reset=async(arena)=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>{const {view,lab,clock}=window.__impactAudit;return lab.arena===a&&view.arena===a&&lab.sceneSeed===42&&clock.paused&&view.propMeshes.size===lab.props.length;},arena);await frame();};
 const state=()=>page.evaluate(()=>{
  const {view,lab}=window.__impactAudit;
  const logs=lab.props.filter(p=>p.def.name==='Log');
  const marked=logs.filter(p=>lab.destruction.isImpactLog(p));
  const models=logs.map(p=>({p,m:view.propMeshes.get(p)}));
  const refs=window.__impactRefs;
  return {arena:lab.arena,released:lab.destruction.logsReleased,logs:logs.length,marked:marked.length,index:logs.indexOf(marked[0]),
   modelNames:models.map(({m})=>m?.name??null),modelCount:[...view.propMeshes.values()].filter(m=>m.name==='arena-impact-log').length,
   ordinaryShared:models.filter(({p})=>!lab.destruction.isImpactLog(p)).every(({m},i,a)=>m?.geometry===a[0]?.m?.geometry),
   allVisible:models.every(({m})=>m?.visible&&m.parent===view.scene),
   same:refs?marked[0]===refs.source&&view.propMeshes.get(marked[0])===refs.mesh&&marked[0]?.body===refs.body:false,
   staleDetached:refs?refs.mesh.parent===null:false,
   cacheReused:refs&&marked[0]?view.propMeshes.get(marked[0])?.geometry===refs.geometry:false,
   selected:refs?view.selected===refs.source:false,held:refs?window.__impactAudit.grab.part===refs.source:false,
   transforms:models.map(({p,m})=>({positionError:m?Math.hypot(m.position.x-p.current.p.x,m.position.y-p.current.p.y,m.position.z-p.current.p.z):Infinity,
    angleError:m?2*Math.acos(Math.min(1,Math.abs(m.quaternion.dot(view.q.copy(p.current.q))))):Infinity,
    scale:m?.scale.toArray(),size:[p.def.size.x,p.def.size.y,p.def.size.z]}))};
 });
 function verify(s){assert.equal(s.logs,5);assert.equal(s.marked,1);assert.equal(s.index,1);assert.equal(s.modelCount,1);assert.equal(s.modelNames[1],'arena-impact-log');assert.equal(s.modelNames.filter(n=>n==='arena-log').length,4);assert.ok(s.ordinaryShared&&s.allVisible);for(const t of s.transforms){assert.ok(t.positionError<.0001&&t.angleError<.001,'rendered pose diverges from collapsed physical pose');assert.deepEqual(t.scale,t.size);}}
 await reset('timber');await canvas.scrollIntoViewIfNeeded();
 await page.evaluate(()=>{
  const {view,lab,clock}=window.__impactAudit,source=lab.props.find(p=>lab.destruction.isImpactLog(p));
  if(!source)throw Error('missing registered impact log');const mesh=view.propMeshes.get(source);
  if(!mesh)throw Error('missing impact mesh');
  window.__impactRefs={source,mesh,body:source.body,geometry:mesh.geometry,events:[]};
  const real=view.timberImpact.bind(view);view.timberImpact=e=>{window.__impactRefs.events.push({kind:e.kind,tick:lab.simulationTick,point:{...e.point}});real(e);};
  lab.collapse();view.sync(lab,1,null);
 });
 let s=await state();verify(s);assert.ok(s.same);assert.equal(s.released,false);
 // Find the special log by actual visible surface ray, from several
 // camera positions if the lower row is occluded by an ordinary log.
 async function findHit(marked){
  return page.evaluate(marked=>{
   const {view,lab}=window.__impactAudit,source=marked?window.__impactRefs.source:lab.props.find(p=>p.def.name==='Log'&&!lab.destruction.isImpactLog(p));
   const mesh=view.propMeshes.get(source),r=view.renderer.domElement.getBoundingClientRect(),c=source.body.translation(),point=view.camera.position.clone(),attr=mesh.geometry.getAttribute('position');
   for(const [dx,dy,dz] of [[5,3,7],[-6,2,7],[7,2,-3],[-7,3,-4],[0,9,3],[3,1,7]]){
    view.controls.target.set(c.x,c.y,c.z);view.camera.position.set(c.x+dx,c.y+dy,c.z+dz);view.controls.update();view.camera.updateMatrixWorld(true);mesh.updateMatrixWorld(true);
    const candidates=[point.set(c.x,c.y,c.z).clone()];const stride=Math.max(1,Math.floor(attr.count/160));
    for(let i=0;i<attr.count;i+=stride)candidates.push(mesh.localToWorld(point.set(attr.getX(i),attr.getY(i),attr.getZ(i))).clone());
    for(const a of candidates){a.project(view.camera);const cx=Math.round(r.left+(a.x+1)*r.width/2),cy=Math.round(r.top+(1-a.y)*r.height/2);
     for(const ox of [0,-2,2])for(const oy of [0,-2,2]){const x=cx+ox,y=cy+oy;if(x<r.left+8||x>r.right-8||y<r.top+8||y>r.bottom-8)continue;const hit=view.pick(x,y);if(hit?.part===source)return {x,y,label:hit.label};}}
   }return null;
  },marked);
 }
 const ordinary=await findHit(false);assert.ok(ordinary&&ordinary.label==='Log','ordinary log remains pickable and named Log');
 const hit=await findHit(true);assert.ok(hit&&hit.label==='Impact Log','special rendered mesh must actually ray pick as Impact Log');
 await frame();await canvas.screenshot({path:'audit-results/impact-log-bound.png'});
 // Freeze simulation at the UI's first unpause for deterministic input
 // checks, but use genuine mouse events and the actual release callback.
 await page.evaluate(()=>{const {clock}=window.__impactAudit,original=clock.setPaused;clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};});
 await page.mouse.click(hit.x,hit.y);
 s=await state();verify(s);assert.ok(s.released&&s.same&&!s.held,'first click releases real bindings, does not grab');
 const second=await findHit(true);assert.ok(second&&second.label==='Impact Log');
 await page.evaluate(()=>{const {clock}=window.__impactAudit,original=clock.setPaused;clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};});
 await page.mouse.move(second.x,second.y);await page.mouse.down();
 s=await state();assert.ok(s.selected&&s.held&&s.same,'released marked log is genuinely grabbed');
 await page.mouse.move(second.x+18,second.y-15,{steps:2});await page.mouse.up();
 s=await state();assert.ok(!s.held&&!s.selected&&s.same);
 console.log('IMPACT_LOG_PICK_RELEASE_OK',JSON.stringify({ordinary,marked:hit,released:s.released,identity:s.same}));
 // Two distinct solver contacts of the same physical part; controlled
 // poses isolate renderer identity from runout geometry and timing.
 const results=await page.evaluate(async()=>{
  const {lab,view,step}=window.__impactAudit,{source,mesh,body,events}=window.__impactRefs;
  const {LOG_TRAP}=await import('/src/arena-layout.ts');
  const pose=(p,xyz,vel,q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2})=>{
   p.body.setTranslation(xyz,true);p.body.setRotation(q,true);p.body.setLinvel(vel,true);p.body.setAngvel({x:0,y:0,z:0},true);lab.world.propagateModifiedBodyPositionsToColliders();
  };
  const count=()=>events.filter(e=>e.kind==='blast').length;
  const identity=()=>lab.props.includes(source)&&lab.destruction.isImpactLog(source)&&source.body===body&&view.propMeshes.get(source)===mesh;
  const capture=()=>{lab.collapse();view.sync(lab,1,null);if(!identity())throw Error('marked mesh/part replaced');};
  // Separate other logs from the observed source contact, without changing
  // their type, collider, mass or registration.
  lab.props.filter(p=>p.def.name==='Log'&&p!==source).forEach((p,i)=>pose(p,{x:-18+i*4,y:65,z:-15},{x:0,y:0,z:0}));
  pose(source,{x:0,y:70,z:-3},{x:0,y:0,z:0});for(let i=0;i<90;i++)step();capture();
  const quiet=count();
  const results=[];
  for(let n=0;n<2;n++){
   const x=9.5843,z=3.4157,vel={x:Math.sin(LOG_TRAP.yaw)*3.5,y:-5,z:Math.cos(LOG_TRAP.yaw)*3.5};
   pose(source,{x,y:lab.groundHeight(x,z)+.9,z},vel);
   const before=count();let impact=null;
   for(let i=0;i<60;i++){step();if(count()>before){impact=events.filter(e=>e.kind==='blast').at(-1);break;}}
   if(!impact)throw Error('no real blast from controlled contact '+n);
   capture();results.push({tick:impact.tick,point:impact.point,delta:count()-before,same:identity()});
   if(n===0){pose(source,{x:0,y:70,z:-3},{x:0,y:0,z:0});const q=count();for(let i=0;i<90;i++)step();capture();if(count()!==q)throw Error('airborne timer generated blast');}
  }
  return {quiet,results};
 });
 assert.equal(results.quiet,0);assert.equal(results.results.length,2);
 for(const e of results.results){assert.equal(e.delta,1);assert.ok(e.same&&Object.values(e.point).every(Number.isFinite));}
 assert.ok(results.results[1].tick>results.results[0].tick);
 s=await state();verify(s);assert.ok(s.same);
 console.log('IMPACT_LOG_REPEAT_IDENTITY_OK',JSON.stringify(results));
 await findHit(true);await frame();await canvas.screenshot({path:'audit-results/impact-log-released.png'});
 // Changing arena retires old mesh; resetting Timber creates a new body
 // and mesh of the exact registered identity but reuses cached geometry.
 await reset('grid');s=await state();assert.equal(s.logs,0);assert.equal(s.modelCount,0);assert.ok(s.staleDetached);
 await reset('timber');await page.evaluate(()=>{const {view,lab}=window.__impactAudit;lab.collapse();view.sync(lab,1,null);});
 s=await state();verify(s);assert.ok(!s.same&&s.staleDetached&&s.cacheReused&&!s.released);
 assert.deepEqual(errors,[]);
 console.log('IMPACT_LOG_IDENTITY_AUDIT_OK',JSON.stringify({reset:s,errors}));
}finally{await browser.close();}

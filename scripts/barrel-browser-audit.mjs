import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const base=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock,grab}; function controls()')});
 });
 await page.goto(base+'/ragdoll.html?debug=1',{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 // Pin the fixture seed before the arena change resets the scene.
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 await page.selectOption('#arena','grid');
 await page.evaluate(()=>window.__audit.clock.setPaused(true));
 assert.equal(await page.evaluate(()=>window.__audit.lab.sceneSeed),42);
 await page.locator('#mode-grab').click();
 await page.evaluate(()=>{
  const {view,lab}=window.__audit;
  lab.setGravity(0);
  const barrel=lab.spawnProp('barrel',{x:0,y:1,z:0});
  const stone=lab.spawnProp('block',{x:2,y:1,z:0});
  window.__testBarrel=barrel;window.__testStone=stone;
  view.camera.position.set(1.8,2.4,4.6);view.controls.target.set(0,1,0);view.controls.update();view.sync(lab,1,null);
 });
 await page.waitForTimeout(500);
 const canvas=page.locator('#viewport canvas');await canvas.scrollIntoViewIfNeeded();
 await canvas.screenshot({path:'/tmp/barrel-intact.png'});
 await page.evaluate(()=>{window.__testStone.body.setLinvel({x:-12,y:0,z:0},true);for(let i=0;i<24;i++)window.__audit.step();const {view,lab}=window.__audit;const pieces=lab.props.filter(p=>p.def.name==='Barrel fragment');const center=pieces.reduce((s,p)=>{const a=p.body.translation();return s.add(new view.camera.position.constructor(a.x,a.y,a.z));},new view.camera.position.constructor()).multiplyScalar(1/pieces.length);view.controls.target.copy(center);view.camera.position.copy(center).add(new view.camera.position.constructor(1.8,2.4,4.6));view.controls.update();view.sync(lab,1,null);});
 await page.waitForTimeout(500);
 const broken=await page.evaluate(()=>{const {lab,view}=window.__audit;const pieces=lab.props.filter(p=>p.def.name==='Barrel fragment');return {count:lab.destruction.barrelsBroken,pieces:pieces.length,visible:pieces.filter(p=>view.propMeshes.get(p)?.visible).length,triangles:pieces.reduce((s,p)=>s+(view.propMeshes.get(p)?.geometry.getAttribute('position').count||0)/3,0)};});
 console.log('BARREL_BROWSER',JSON.stringify(broken));assert.equal(broken.count,1);assert.ok(broken.pieces>=5&&broken.pieces<=6);assert.equal(broken.visible,broken.pieces);
 await canvas.screenshot({path:'/tmp/barrel-broken.png'});
 // Pick a real rendered fragment through the production raycaster.
 const hit=await page.evaluate(()=>{
  const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
  for(const [part,mesh] of view.propMeshes){
   if(part.def.name!=='Barrel fragment')continue;
   for(const panel of part.shell){
    const v=view.camera.position.clone().set(panel.p.x,panel.p.y,panel.p.z);mesh.localToWorld(v);v.project(view.camera);
    const x=Math.round(r.left+(v.x+1)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);
    if(x<r.left+10||x>r.right-70||y<r.top+10||y>r.bottom-10)continue;
    if(view.pick(x,y)?.part===part){window.__dragFragment=part;return {x,y};}
   }
  }return null;
 });
 assert.ok(hit,'must find a visible fragment for mouse grabbing');
 await page.mouse.move(hit.x,hit.y);
 // Production grab unpauses the clock. Re-pause synchronously inside that
 // one call, before an animation frame can add uncontrolled simulation ticks.
 // Do not use the UI pause button: it releases the real pointer grab.
 const beforeDown=await page.evaluate(()=>{
  const {clock,lab}=window.__audit,original=clock.setPaused;
  clock.setPaused=function(paused){
   original.call(this,paused);
   if(!paused){this.setPaused=original;original.call(this,true);}
  };
  return lab.simulationTick;
 });
 await page.mouse.down();
 const selected=await page.evaluate(()=>{
  const {view,grab,clock,lab}=window.__audit;
  return {picked:view.selected===window.__dragFragment,held:grab.part===window.__dragFragment,paused:clock.paused,tick:lab.simulationTick};
 });
 assert.equal(selected.picked,true);assert.equal(selected.held,true);assert.equal(selected.paused,true);assert.equal(selected.tick,beforeDown);
 // The natural fracture was already verified above. Isolate drag causality
 // from its residual momentum, including the stone and neighboring debris.
 const start=await page.evaluate(()=>{
  const {lab,grab}=window.__audit;
  for(const part of lab.props){part.body.setLinvel({x:0,y:0,z:0},true);part.body.setAngvel({x:0,y:0,z:0},true);}
  const p=window.__dragFragment.body;
  return {tick:lab.simulationTick,target:grab.points[1],position:p.translation(),com:p.worldCom(),speed:Math.hypot(p.linvel().x,p.linvel().y,p.linvel().z)};
 });
 assert.ok(start.speed<1e-6,'fragment must start with no residual linear velocity');
 await page.mouse.move(hit.x+60,hit.y,{steps:5});
 const moved=await page.evaluate(start=>{
  const {lab,grab,clock,step}=window.__audit,p=window.__dragFragment.body;
  const [anchor,target]=grab.points;
  const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  const norm=a=>Math.hypot(a.x,a.y,a.z);
  const direction=delta(target,anchor),length=norm(direction);
  const targetShift=norm(delta(target,start.target)),tickBefore=lab.simulationTick,paused=clock.paused;
  for(let i=0;i<35;i++)step();
  const displacement=delta(p.worldCom(),start.com);
  return {tickBefore,tickAfter:lab.simulationTick,paused,targetShift,distance:norm(delta(p.translation(),start.position)),toward:length>1e-6?(displacement.x*direction.x+displacement.y*direction.y+displacement.z*direction.z)/length:0};
 },start);
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>{const {view,grab}=window.__audit;return view.selected===null&&grab.part===null&&grab.points===null;}),true,'pointer release clears view and physics grab');
 console.log('BARREL_FRAGMENT_DRAG',JSON.stringify({seed:42,startTick:start.tick,...moved}));
 assert.equal(moved.paused,true);assert.equal(moved.tickBefore,start.tick);assert.equal(moved.tickAfter-moved.tickBefore,35);
 assert.ok(moved.targetShift>.1,'real pointer move must move the grab target');
 assert.ok(moved.distance>.1,'fragment must move');
 assert.ok(moved.toward>.1,'fragment center of mass must move toward the requested target');
 console.log('BARREL_FRAGMENT_GRAB_OK',moved.distance);
 await page.locator('#reset').click();await page.waitForFunction(()=>[...window.__audit.view.propMeshes.keys()].every(p=>p.def.name!=='Barrel fragment'),null,{timeout:15000});
 assert.equal(await page.evaluate(()=>window.__audit.lab.destruction.barrelsBroken),0);
 assert.equal(await page.evaluate(()=>[...window.__audit.view.propMeshes.keys()].filter(p=>p.def.name==='Barrel fragment').length),0);
 assert.deepEqual(errors,[]);console.log('BARREL_BROWSER_OK');
}finally{await browser.close();}

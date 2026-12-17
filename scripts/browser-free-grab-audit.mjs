// Actual pointer and Q/E keyboard audit against the local game.
// Run with local Vite, explicit debug mode for deterministic stepping.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 await page.selectOption('#arena','grid');
 const canvas=page.locator('#viewport canvas');await canvas.scrollIntoViewIfNeeded();
 const fixtures=['bat','crate','barrel','block','fist'];
 for(const kind of fixtures){
  await page.locator('#reset').click();await page.locator('#mode-grab').click();
  await page.evaluate(kind=>{
   const {lab,view,match}=window.__audit;
   lab.setGravity(9.81);
   if(kind==='bat'||kind==='fist'){
    const w=match().spawnLoose(kind==='bat'?'thunder':'fist',{x:0,y:3,z:0});
    if(!w)throw Error('weapon fixture spawn failed');
    window.__object=w.body;window.__objectModel=kind==='bat'?view.bats[w.owner].group:view.fists[w.owner].housing;
   }else{
    const p=lab.spawnProp(kind,{x:0,y:3,z:0});if(!p)throw Error('prop fixture spawn failed');window.__object=p.body;window.__objectModel=null;
   }
   lab.collapse();view.sync(lab,1,null);
   view.camera.position.set(2,3.8,5.7);view.controls.target.set(0,3,0);view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
  },kind);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const hit=await page.evaluate(()=>{
   const {view}=window.__audit,body=window.__object,r=view.renderer.domElement.getBoundingClientRect(),p=body.translation(),com=body.worldCom();
   const model=window.__objectModel??[...view.propMeshes].find(([part])=>part.body.handle===body.handle)?.[1];
   if(!model||!model.visible)throw Error('fixture mesh not visible');
   model.updateMatrixWorld(true);view.camera.updateMatrixWorld(true);
   const candidates=[],point=view.camera.position.clone();
   // Sample actual mesh vertices, not only the body origin: a loose bat is
   // initially horizontal and its thin handle may be <8 screen pixels.
   model.traverse(o=>{
    if(!o.isMesh||!o.visible)return;const attr=o.geometry?.getAttribute('position');if(!attr)return;
    const stride=Math.max(1,Math.floor(attr.count/150));
    for(let i=0;i<attr.count;i+=stride){
     point.set(attr.getX(i),attr.getY(i),attr.getZ(i));o.localToWorld(point);point.project(view.camera);
     candidates.push([Math.round(r.left+(point.x+1)*r.width/2),Math.round(r.top+(1-point.y)*r.height/2)]);
    }
   });
   let best=null;const seen=new Set();
   for(const [cx,cy] of candidates)for(const dy of [0,-2,2])for(const dx of [0,-2,2]){
    const x=cx+dx,y=cy+dy,key=x+':'+y;if(seen.has(key))continue;seen.add(key);
    if(x<r.left+12||x>r.right-12||y<r.top+12||y>r.bottom-12)continue;
    const h=view.pick(x,y);if(h?.part.body.handle!==body.handle)continue;
    const lever=Math.hypot(h.point.x-com.x,h.point.y-com.y,h.point.z-com.z);
    if(!best||lever>best.lever)best={x,y,lever};
   }
   return best;
  });
  assert.ok(hit&&hit.lever>.025,'must pick actual off-centre rendered '+kind);
  await page.mouse.move(hit.x,hit.y);
  const tick0=await page.evaluate(()=>{
   const {clock,lab}=window.__audit,original=clock.setPaused;
   clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};
   return lab.simulationTick;
  });
  await page.mouse.down();
  const start=await page.evaluate(()=>{
   const {view,grab,lab,clock}=window.__audit;
   if(view.selected?.body.handle!==window.__object.handle||grab.part?.body.handle!==window.__object.handle)throw Error('wrong physical item selected');
   const b=window.__object;b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);
   return {tick:lab.simulationTick,paused:clock.paused,q:b.rotation(),target:grab.points[1],orientation:grab.active.orientation};
  });
  assert.equal(start.tick,tick0);assert.equal(start.paused,true);assert.equal(start.orientation,null);
  let maxRotation=0,maxOmega=0;
  for(let k=0;k<8;k++){
   await page.mouse.move(hit.x+Math.round(65*Math.sin(k*Math.PI/4)),hit.y+Math.round(40*Math.cos(k*Math.PI/4)),{steps:2});
   const sample=await page.evaluate(q=>{
    const {step,lab,grab}=window.__audit,b=window.__object;
    for(let i=0;i<20;i++)step();
    const r=b.rotation(),w=b.angvel(),angle=2*Math.acos(Math.min(1,Math.abs(q.x*r.x+q.y*r.y+q.z*r.z+q.w*r.w)));
    return {angle,omega:Math.hypot(w.x,w.y,w.z),tick:lab.simulationTick,orientation:grab.active.orientation};
   },start.q);
   assert.equal(sample.orientation,null);assert.equal(sample.tick,tick0+(k+1)*20);maxRotation=Math.max(maxRotation,sample.angle);maxOmega=Math.max(maxOmega,sample.omega);
  }
  assert.ok(maxRotation>.25,'free pivot must rotate '+kind);
  assert.ok(maxOmega>0&&maxOmega<180);
  await page.keyboard.press('KeyE');
  const commanded=await page.evaluate(()=>window.__audit.grab.active.orientation);
  assert.ok(commanded,'E must activate explicit orientation lock');
  await page.keyboard.press('KeyQ');
  const locked=await page.evaluate(()=>{
   const {grab}=window.__audit;return grab.active.orientation;
  });
  assert.ok(locked);assert.ok(Math.abs(locked.x*commanded.x+locked.y*commanded.y+locked.z*commanded.z+locked.w*commanded.w)<.999,'Q changes held target');
  await page.mouse.move(hit.x+35,hit.y,{steps:2});
  const result=await page.evaluate(()=>{
   const {step,lab,clock,grab}=window.__audit,b=window.__object;
   for(let i=0;i<180;i++)step();
   const q=b.rotation(),d=grab.active.orientation,w=b.angvel(),[p,t]=grab.points;
   return {tick:lab.simulationTick,paused:clock.paused,angleError:2*Math.acos(Math.min(1,Math.abs(q.x*d.x+q.y*d.y+q.z*d.z+q.w*d.w))),anchorError:Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z),omega:Math.hypot(w.x,w.y,w.z)};
  });
  assert.equal(result.tick,tick0+340);assert.equal(result.paused,true);assert.ok(result.angleError<.25&&result.anchorError<.28&&result.omega<1,'explicit lock must settle '+kind+' '+JSON.stringify(result));
  await page.mouse.up();assert.ok(await page.evaluate(()=>{const {grab,view}=window.__audit;return !grab.part&&!view.selected&&!grab.points;}));
  console.log('FREE_GRAB_BROWSER',JSON.stringify({kind,lever:hit.lever,maxRotation,maxOmega,...result}));
 }
 assert.deepEqual(errors,[]);console.log('FREE_GRAB_BROWSER_OK',fixtures.length);
}finally{await browser.close();}

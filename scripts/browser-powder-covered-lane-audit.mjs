import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1260,height:840},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__coverAudit={view,lab,clock,step,controllers,match:()=>match,reset,RAPIER,Controller:ActiveRagdollController}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const result=await page.evaluate(()=>{
   const {view,lab,clock,step,controllers,match,reset,RAPIER,Controller}=window.__coverAudit;
   const inp=id=>document.querySelector('#'+id);
   inp('randomize').checked=false;inp('seed').value='42';inp('arena').value='grid';inp('ffa').checked=true;
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const m=match(),red=lab.addDummyAt({x:0,y:0,z:0},0,42,'red');
   controllers[red]=new Controller(lab,red);m.addFighter(red);
   if(!m.powder.equip(red))throw Error('test Juggler did not equip');
   for(const [x,z,seed] of [[0,4.1,167],[2.4,4.7,19]]){
    const blue=lab.addDummyAt({x,y:0,z},Math.PI,seed,'blue');m.addFighter(blue);
    // Keep both potential targets physically present and clear of each
    // other, without moving them toward the Juggler during this proof.
    for(const part of lab.units[blue].values())part.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
   }
   const wall=lab.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.3,1.85));
   lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.66,1.30,.16),wall);
   const incoming=m.powder.takeEvents.bind(m.powder),events=[];
   m.powder.takeEvents=()=>{const out=incoming();events.push(...out.map(x=>[x.cue,x.id,lab.simulationTick]));return out;};
   let velocity=null,owner=null,raster=0,alt=null,hits=null;
   for(let i=0;i<240;i++){
    step();
    if(!velocity&&m.powder.toys.length){
     const x=m.powder.toys[0];velocity=x.body.linvel();owner=x.owner;
     alt=m.powder.units.get(red)?.aimTarget??null;
     view.camera.position.set(6,4,8);view.controls.target.set(.85,1.1,1.6);view.controls.update();
     view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);raster=view.renderer.info.render.calls;
    }
    if(velocity&&events.some(x=>x[0]==='pop')){hits=m.powderHits;break;}
   }
   return {velocity,owner,alt,hits,events,redirects:m.powder.units.get(red).redirects??0,repairs:lab.integrityRepairs,raster};
  });
  assert.equal(result.repairs,0);
  if(version===0){assert.equal(result.velocity,null);assert.equal(result.redirects,0);}
  else{
   assert.ok(result.velocity?.x>1&&result.velocity.z>1&&result.raster>0,JSON.stringify(result));assert.equal(result.owner,0);assert.equal(result.alt,2);
   assert.equal(result.redirects,1);assert.ok(result.events.some(x=>x[0]==='lob'));assert.ok(result.events.some(x=>x[0]==='pop'));
  }
  console.log('POWDER_COVERED_LANE_BROWSER',JSON.stringify({touch,version,...result}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

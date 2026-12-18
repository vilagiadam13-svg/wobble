import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const bases=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(bases.every(b=>b.protocol==='http:'&&['127.0.0.1','localhost'].includes(b.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
try{
 for(const base of bases){
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__lostKit={view,lab,clock,step,reset,addCatalogFighter,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  results.push(await page.evaluate(()=>{
   const a=window.__lostKit,{lab,view}=a;
   a.clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#arena').value='grid';document.querySelector('#seed').value='42';
   a.reset(true);a.clock.setPaused(true);
   document.querySelector('#ffa').checked=false;
   const p=(x,y,z)=>({x,y,z});
   if(a.addCatalogFighter('footman',p(-3,0,-1),0,'red',42)!==0||a.addCatalogFighter('footman',p(3,0,1),Math.PI,'blue',31)!==1)throw Error('catalog');
   const aKit=lab.footmanWeapons.get(0),bKit=lab.footmanWeapons.get(1),lost=aKit.sword,safe=bKit.shield;
   lost.drop();safe.drop();lost.body.setTranslation(p(11.45,2.4,-5),true);lost.body.setLinvel(p(12,0,0),true);
   safe.body.setTranslation(p(0,1.3,4),true);safe.body.setLinvel(p(0,0,0),true);
   const id=lost.body.handle,cIds=lost.colliders.map(c=>c.handle);
   const snap=()=>{
    lab.collapse();view.sync(lab,1,null);let bodies=0,colliders=0;
    lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);
    return {bodies,colliders,draws:view.footmen.weapons.size};
   };
   const before=snap();let floor=null,off=0;
   for(let i=0;i<240;i++){
    a.clock.singleStep(a.step);
    if(lost.body.isValid())off=Math.min(off,lost.body.translation().y);
   }
   floor=safe.body.translation();
   const after=snap();
   return {before,after,off,cols:cIds.length,sameShield:lab.footmanWeapons.get(0).shield===aKit.shield,
    attached:aKit.shield.joint&&bKit.sword.joint?true:false,groundRendered:view.footmen.weapons.has(safe),floor,
    ownerAlive:a.match().alive(0),lostBodyGone:!lab.world.getRigidBody(id),lostCollidersGone:cIds.every(h=>!lab.world.getCollider(h)),
    lostNotRendered:!view.footmen.weapons.has(lost),integrity:lab.integrityRepairs};
  }));
  assert.deepEqual(errors,[]);await page.close();
 }
 const [old,next]=results;
 assert.deepEqual(old.before,next.before);
 assert.ok(old.off< -20&&next.off< -7);
 assert.equal(old.lostBodyGone,false);assert.equal(old.lostNotRendered,false);
 assert.equal(next.lostBodyGone,true);assert.equal(next.lostCollidersGone,true);assert.equal(next.lostNotRendered,true);
 assert.equal(next.after.bodies,old.after.bodies-1);assert.equal(next.after.colliders,old.after.colliders-next.cols);
 assert.equal(next.after.draws,old.after.draws-1);
 assert.deepEqual(next.floor,old.floor);
 assert.ok(next.groundRendered&&next.sameShield&&next.attached&&next.ownerAlive);
 assert.equal(next.integrity,0);assert.equal(old.integrity,0);
 console.log('LOST_KNIGHT_GEAR_BROWSER_OK',JSON.stringify({old,next}));
}finally{await browser.close();}

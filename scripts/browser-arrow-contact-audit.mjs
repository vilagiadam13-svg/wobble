import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1250,height:850}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__arrowContacts={audio,view,lab,step,clock,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#reset').click();
 const cases=await page.evaluate(()=>{
  const {audio,view,lab,step,clock,match}=window.__arrowContacts,m=match(),out=[];
  clock.advance=()=>0;clock.setPaused(true);
  audio.mute();
  const events=[],old=view.arrowContact.bind(view);
  view.arrowContact=e=>{events.push(e);old(e);};
  lab.setGravity(0);lab.step();
  function hit(expected,origin,dir,handles,count){
   view.clearImpacts();events.length=0;
   view.camera.position.set(origin.x+1,origin.y+2,origin.z+2.5);
   view.controls.target.set(origin.x,1,origin.z);view.controls.update();
   const bodies=lab.world.bodies.len(),id=m.bows.launch(-1,origin,dir);
   for(let i=0;i<32&&!m.bows.arrows.find(a=>a.id===id)?.stuck;i++)step();
   const a=m.bows.arrows.find(a=>a.id===id);
   if(!a?.stuck||!handles.includes(a.anchor.handle))throw Error(expected+' did not hit intended mesh');
   const fx=view.timberFX;
   view.render(performance.now());
   const e=events[0],chips=fx.dirt.count;
   const outward=e&&fx.chips.every(c=>c.v.x*e.normal.x+c.v.y*e.normal.y+c.v.z*e.normal.z>0);
   const idMatches=e?.id===id;
   const initialCount=events.length,shake=fx.shakeOffset(view.camera.position.clone()).length();
   for(let i=0;i<30;i++)step();
   const later=events.length;
   fx.update(.4);view.render(performance.now()+35);
   out.push({expected,count,chips,actual:e?.cue??null,initialCount,later,outward,idMatches,shake,expired:fx.dirt.count,extraBodies:lab.world.bodies.len()-bodies});
  }
  const crate=lab.spawnProp('crate',{x:0,y:1.3,z:2},0);lab.step();
  hit('wood',{x:0,y:1.3,z:-2},{x:0,y:0,z:1},crate.colliders.map(c=>c.handle),2);
  hit('stone',{x:-3,y:2,z:1},{x:0,y:-1,z:0},[lab.ground.handle],2);
  const i=lab.addDummyAt({x:4,y:0,z:0},0,241,'blue');m.addFighter(i);
  const kit=m.equipFootmanWeapons(i);lab.step();
  const s=kit.shield.collider.translation();
  hit('metal',{x:s.x,y:s.y,z:s.z+3},{x:0,y:0,z:-1},kit.shield.colliders.map(c=>c.handle),3);
  const f=lab.addDummyAt({x:-5,y:0,z:0},0,42,'red');m.addFighter(f);lab.step();
  const torso=lab.get('torso',f).collider,t=torso.translation();
  hit('flesh',{x:t.x,y:t.y,z:t.z-3},{x:0,y:0,z:1},[torso.handle],0);
  return out;
 });
 console.log('ARROW_CONTACT_BROWSER',JSON.stringify(cases));
 for(const c of cases){
  assert.equal(c.chips,c.count,c.expected);assert.equal(c.shake,0);assert.equal(c.expired,0);assert.equal(c.extraBodies,0);
  if(c.expected==='flesh'){assert.equal(c.initialCount,0);assert.equal(c.later,0);continue;}
  assert.equal(c.actual,c.expected);assert.ok(c.outward&&c.idMatches);
  assert.equal(c.initialCount,1);assert.equal(c.later,1);
 }
 assert.deepEqual(errors,[]);
 console.log('ARROW_CONTACT_BROWSER_OK');
}finally{await browser.close();}

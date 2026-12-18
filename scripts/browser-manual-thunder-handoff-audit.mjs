import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[], checkAudio=process.env.AUDIT_HANDOFF_AUDIO==='1';
try{
 for(const touch of [false,true])for(const swap of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__passBat={view,lab,clock,grab,reset,step,controllers,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(checkAudio){
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__passBat.audio.active&&window.__passBat.audio.fixed.ready('contact-details'));
   await page.evaluate(()=>{
    const aa=window.__passBat.audio,play=aa.play.bind(aa),option=aa.option.bind(aa);let take=null;window.__handoffCues=[];
    aa.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
    aa.play=(cue,...args)=>{take=null;const did=play(cue,...args);if(did&&(cue==='release'||cue==='pickup'))window.__handoffCues.push({cue,id:take?.id,bank:take?.bank});return did;};
   });
  }
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(async({swap})=>{
   const a=window.__passBat,{lab,view,match,clock,reset}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   const {mulQ}=await import('/src/ragdoll.ts');
   const {GRIP_ROTATION}=await import('/src/thunder-bat.ts');
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';document.querySelector('#ffa').checked=false;
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red'),m=match();
   m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   for(let n=0;n<115;n++)a.step();
   if(swap){
    const old=m.equipFist(id);old.drop();
    const d={x:3,y:0,z:1},far=p=>({x:p.x+d.x,y:p.y+d.y,z:p.z+d.z});
    old.body.setTranslation(far(old.body.translation()),true);
    if(old.glove)old.glove.setTranslation(far(old.glove.translation()),true);
    window.__oldGear=old;
   }
   const h=lab.get('right hand',id).body,at=h.translation(),q=mulQ(h.rotation(),GRIP_ROTATION);
   const p={x:at.x+.155,y:at.y,z:at.z+.025};
   const bat=m.spawnLoose('thunder',p,0);bat.body.setRotation(q,true);bat.body.setLinvel(h.linvel(),true);
   bat.previous=bat.current={p:bat.body.translation(),q:bat.body.rotation()};
   window.__actualBat=bat;
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(at.x,at.y+.22,at.z+5.25);
   view.controls.target.set(at.x+.27,at.y-.08,at.z);view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect();
   const project=p=>{const s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);return {x:r.left+(s.x+1)*r.width/2,y:r.top+(1-s.y)*r.height/2};};
   window.__projectPassBat=project;
   const center=project(p);
   for(const dx of [0,4,-4,8,-8,14,-14])for(const dy of [0,4,-4,8,-8,14,-14]){
    const x=center.x+dx,y=center.y+dy;
    if(view.pick(x,y)?.part.body===bat.body)return {x,y};
   }
   return null;
  },{swap});
  assert.ok(pick);
  const cdp=touch?await page.context().newCDPSession(page):null;
  const gesture=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
  const start=async p=>{if(touch)await gesture('touchStart',p);else{await page.mouse.move(p.x,p.y);await page.mouse.down();}};
  const move=p=>touch?gesture('touchMove',p):page.mouse.move(p.x,p.y);
  const cancel=async()=>{if(touch)await gesture('touchCancel');else{await page.keyboard.press('Escape');await page.mouse.up();}};
  const release=()=>touch?gesture('touchEnd'):page.mouse.up();
  const state=()=>page.evaluate(()=>{
   const {grab,lab,match}=window.__passBat,w=window.__actualBat,m=match(),h=lab.get('right hand',0).body,pos=w.body.translation(),hand=h.translation();
   return {held:grab.part?.body===w.body,mounted:!!w.joint,taking:m.batGrasps.get(0)?.manual===true,owner:w.owner,pickups:m.pickups,
    gap:Math.hypot(pos.x-hand.x,pos.y-hand.y,pos.z-hand.z),y:pos.y,repairs:lab.integrityRepairs};
  });
  const oldGear=()=>page.evaluate(()=>{
   const w=window.__oldGear;if(!w)return null;
   return {owner:w.owner,valid:w.body.isValid(),p:w.body.translation(),mounted:!!w.joint,rail:w.rail?.isValid()??null};
  });
  const oldBefore=await oldGear();
  await start(pick);
  assert.equal((await state()).held,true);
  await cancel();
  await page.waitForFunction(()=>!window.__passBat.grab.part,{},{timeout:4000});
  const cancelled=await state();
  assert.deepEqual([cancelled.held,cancelled.taking,cancelled.mounted],[false,false,false]);
  await start(pick);
  const before=await state();assert.equal(before.held,true);
  await move({x:pick.x-3,y:pick.y});
  await page.evaluate(()=>{const a=window.__passBat;for(let i=0;i<5;i++)a.step();});
  const near=await state();assert.ok(near.held&&near.gap<.22,JSON.stringify(near));
  await release();
  const accepted=await state();assert.equal(accepted.held,false);assert.ok(accepted.taking||accepted.mounted,JSON.stringify({near,accepted}));
  const physical=await page.evaluate(()=>{
   const a=window.__passBat,w=window.__actualBat;let peak=w.body.translation().y;
   for(let n=0;n<83&&!w.joint;n++){
    a.step();peak=Math.max(peak,w.body.translation().y);
   }
   return {peak};
  });
  const done=await state();
  assert.deepEqual([done.mounted,done.owner,done.pickups,done.taking,done.repairs],[true,0,1,false,0]);
  if(swap){const old=await oldGear();assert.ok(old.valid&&!old.mounted&&old.owner>=32&&old.rail);assert.ok(Math.hypot(old.p.x-oldBefore.p.x,old.p.z-oldBefore.p.z)<.25);}
  assert.ok(!accepted.taking||physical.peak>accepted.y+.08);
  const foley=checkAudio?await page.evaluate(()=>{
   const a=window.__passBat;for(let i=0;i<2;i++)a.step();return window.__handoffCues;
  }):undefined;
  if(checkAudio){
   assert.equal(foley.filter(c=>c.cue==='release').length,0,'cancel and accepted handoff do not play an extra release');
   assert.equal(foley.filter(c=>c.cue==='pickup'&&c.bank==='contact-details'&&c.id?.startsWith('pickup-')).length,1,'confirmed physical mount plays one recording');
  }
  console.log('MANUAL_THUNDER_HANDOFF_BROWSER',JSON.stringify({touch,swap,cancelled,near,accepted,physical,done,foley}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

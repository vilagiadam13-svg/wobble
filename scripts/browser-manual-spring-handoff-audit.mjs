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
   await route.fulfill({response,body:source.replace(anchor,'window.__passSpring={view,lab,clock,grab,reset,step,controllers,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(checkAudio){
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__passSpring.audio.active&&window.__passSpring.audio.fixed.ready('contact-details'));
   await page.evaluate(()=>{
    const aa=window.__passSpring.audio,play=aa.play.bind(aa),option=aa.option.bind(aa);let take=null;window.__handoffCues=[];
    aa.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
    aa.play=(cue,...args)=>{take=null;const did=play(cue,...args);if(did&&(cue==='release'||cue==='pickup'))window.__handoffCues.push({cue,id:take?.id,bank:take?.bank});return did;};
   });
  }
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(async ({touch,swap})=>{
   const a=window.__passSpring,{lab,view,match,clock,reset}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   const {add,rotate,v}=await import('/src/ragdoll.ts');
   const {REST}=await import('/src/spring-fist.ts');
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';document.querySelector('#ffa').checked=false;
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red'),m=match();
   m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   for(let n=0;n<115;n++)a.step();
   if(swap){
    const old=m.equipThunder(id);old.drop();
    const d={x:3,y:0,z:1},far=p=>({x:p.x+d.x,y:p.y+d.y,z:p.z+d.z});
    old.body.setTranslation(far(old.body.translation()),true);
    if(old.glove)old.glove.setTranslation(far(old.glove.translation()),true);
    window.__oldGear=old;
   }
   const h=lab.get('right hand',id).body,at=h.translation(),q=h.rotation();
   const p={x:at.x+.155,y:at.y,z:at.z+.025};
   const spring=m.spawnLoose('fist',p,0);spring.body.setRotation(q,true);spring.body.setLinvel(h.linvel(),true);
   spring.glove.setTranslation(add(p,rotate(v(0,0,REST),q)),true);spring.glove.setRotation(q,true);spring.glove.setLinvel(h.linvel(),true);
   spring.previous=spring.current={p:spring.body.translation(),q:spring.body.rotation()};
   spring.glovePrevious=spring.gloveCurrent={p:spring.glove.translation(),q:spring.glove.rotation()};
   window.__actualSpring={spring,body:touch?spring.glove:spring.body};
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(at.x,at.y+.22,at.z+5.25);
   view.controls.target.set(at.x+.27,at.y-.08,at.z);view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect();
   const project=p=>{const s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);return {x:r.left+(s.x+1)*r.width/2,y:r.top+(1-s.y)*r.height/2};};
   const heldBody=touch?spring.glove:spring.body;
   for(const [x,z] of [[4,2],[5,0],[4,-2],[2,4],[0,5],[-3,4]]){
    const focus=heldBody.translation();
    view.camera.position.set(focus.x+x,focus.y+.56,focus.z+z);
    view.controls.target.set(focus.x,focus.y,focus.z);view.controls.update();view.camera.updateMatrixWorld(true);
    const center=project(focus);
    for(const dx of [0,4,-4,8,-8,14,-14,22,-22])for(const dy of [0,4,-4,8,-8,14,-14]){
     const px=center.x+dx,py=center.y+dy;
     if(view.pick(px,py)?.part.body===heldBody)return {x:px,y:py};
    }
   }
   return null;
  },{touch,swap});
  assert.ok(pick);
  const cdp=touch?await page.context().newCDPSession(page):null;
  const gesture=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
  const start=async p=>{if(touch)await gesture('touchStart',p);else{await page.mouse.move(p.x,p.y);await page.mouse.down();}};
  const cancel=async()=>{if(touch)await gesture('touchCancel');else{await page.keyboard.press('Escape');await page.mouse.up();}};
  const release=()=>touch?gesture('touchEnd'):page.mouse.up();
  const state=()=>page.evaluate(()=>{
   const {grab,lab,match}=window.__passSpring,{spring:w,body}=window.__actualSpring,m=match(),h=lab.get('right hand',0).body,pos=w.body.translation(),hand=h.translation();
   return {held:grab.part?.body===body,mounted:!!w.joint,owner:w.owner,pickups:m.pickups,
    gap:Math.hypot(pos.x-hand.x,pos.y-hand.y,pos.z-hand.z),extension:w.extension,rail:w.rail.isValid(),ready:w.ready,repairs:lab.integrityRepairs};
  });
  const oldGear=()=>page.evaluate(()=>{
   const w=window.__oldGear;if(!w)return null;
   return {owner:w.owner,valid:w.body.isValid(),p:w.body.translation(),mounted:!!w.joint,rail:w.rail?.isValid()??null};
  });
  const oldBefore=await oldGear();
  await start(pick);
  assert.equal((await state()).held,true);
  await cancel();
  await page.waitForFunction(()=>!window.__passSpring.grab.part,{},{timeout:4000});
  const cancelled=await state();
  assert.deepEqual([cancelled.held,cancelled.mounted],[false,false]);
  await start(pick);
  const before=await state();assert.equal(before.held,true);
  const near=await state();assert.ok(near.held&&near.gap<.20&&near.extension<.12,JSON.stringify(near));
  await release();
  const done=await state();
  assert.deepEqual([done.held,done.mounted,done.owner,done.pickups,done.rail,done.ready,done.repairs],[false,true,0,1,true,true,0]);
  if(swap){const old=await oldGear();assert.ok(old.valid&&!old.mounted&&old.owner>=32);assert.deepEqual(old.p,oldBefore.p);}
  assert.equal(near.gap,done.gap,'a player release does not teleport the grip');
  await page.evaluate(()=>{const a=window.__passSpring;for(let i=0;i<18;i++)a.step();});
  const solved=await state();
  assert.ok(solved.mounted&&solved.ready&&solved.gap<.08,JSON.stringify(solved));
  const foley=checkAudio?await page.evaluate(()=>{
   const a=window.__passSpring;for(let i=0;i<2;i++)a.step();return window.__handoffCues;
  }):undefined;
  if(checkAudio){
   assert.equal(foley.filter(c=>c.cue==='release').length,0,'cancel and accepted handoff do not play an extra release');
   assert.equal(foley.filter(c=>c.cue==='pickup'&&c.bank==='contact-details'&&c.id?.startsWith('pickup-')).length,1,'confirmed physical mount plays one recording');
  }
  console.log('MANUAL_SPRING_HANDOFF_BROWSER',JSON.stringify({touch,swap,cancelled,near,done,solved,foley}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

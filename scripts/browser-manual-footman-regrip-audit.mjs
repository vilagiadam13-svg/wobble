import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true])for(const kind of ['sword','shield']){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,ffa:false,'render-quality':'50'})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,reset,step,controllers,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-details'));
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(async kind=>{
   const a=window.__audit,{lab,view,match,clock,reset,audio}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   const {footmanArmor}=await import('/src/footman-armor.ts');
   const {FOOTMAN_SWORD_BIND,FOOTMAN_SHIELD_BIND}=await import('/src/footman-weapons.ts');
   const {add,mulQ,rotate,v}=await import('/src/ragdoll.ts');
   const play=audio.play.bind(audio),option=audio.option.bind(audio);let take=null;
   a.cues=[];
   audio.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
   audio.play=(cue,...args)=>{take=null;const did=play(cue,...args);if(did&&(cue==='release'||cue==='pickup'))a.cues.push({cue,id:take?.id,bank:take?.bank});return did;};
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red'),m=match();
   m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   const kit=m.equipFootmanWeapons(id);footmanArmor(lab).equip(id,false);
   for(let n=0;n<118;n++)a.step();
   const item=a.item=kit[kind];item.drop();
   const hand=item.hand.body,at=hand.translation(),q=mulQ(hand.rotation(),kind==='sword'?FOOTMAN_SWORD_BIND:FOOTMAN_SHIELD_BIND);
   const p={x:at.x+(kind==='sword'?.132:-.132),y:at.y+.025,z:at.z};
   item.body.setTranslation(p,true);item.body.setRotation(q,true);
   item.body.setLinvel(hand.linvel(),true);item.body.setAngvel(hand.angvel(),true);
   lab.world.propagateModifiedBodyPositionsToColliders();
   item.sync();item.capture();lab.collapse();view.sync(lab,1,null);view.scene.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect();
   const project=p=>{const s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);return {x:r.left+(s.x+1)*r.width/2,y:r.top+(1-s.y)*r.height/2};};
   a.findItem=()=>{
    view.sync(lab,1,null);view.scene.updateMatrixWorld(true);
    const focus=add(item.body.translation(),rotate(kind==='sword'?v(0,.35,0):v(0,.02,.17),item.body.rotation()));
    for(const [x,z] of [[4,2],[5,0],[4,-2],[2,4],[0,5],[-3,4],[-5,0],[-4,-2]]){
    view.camera.position.set(focus.x+x,focus.y+.56,focus.z+z);
    view.controls.target.set(focus.x,focus.y,focus.z);view.controls.update();view.camera.updateMatrixWorld(true);
    const center=project(focus);
    for(const dx of [0,4,-4,8,-8,14,-14,22,-22])for(const dy of [0,4,-4,8,-8,14,-14]){
     const px=center.x+dx,py=center.y+dy;
     if(view.pick(px,py)?.part.body===item.body)return {x:px,y:py};
    }
    }
    return null;
   };
   return a.findItem();
  },kind);
  assert.ok(pick,'requires a visible real piece');
  const cdp=touch?await page.context().newCDPSession(page):null;
  const gesture=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  const start=async (point=pick)=>{
   if(touch)await gesture('touchStart',[{...point,id:1}]);else{await page.mouse.move(point.x,point.y);await page.mouse.down();}
   await page.waitForFunction(()=>window.__audit.grab.part?.body===window.__audit.item.body,null,{timeout:4000});
  };
  const noGrab=()=>page.waitForFunction(()=>!window.__audit.grab.part,null,{timeout:4000});
  const cancel=async()=>{if(touch)await gesture('touchCancel',[]);else{await page.keyboard.press('Escape');await page.mouse.up();}await noGrab();};
  const release=async()=>{if(touch)await gesture('touchEnd',[]);else await page.mouse.up();await noGrab();};
  const state=()=>page.evaluate(()=>{
   const {grab,item,lab,cues}=window.__audit,body=item.body,p=body.translation(),at=item.hand.body.translation();
   return {held:grab.part?.body===body,mounted:!!item.joint,owner:item.owner,part:item.hand.def.name,
    gap:Math.hypot(p.x-at.x,p.y-at.y,p.z-at.z),p,q:body.rotation(),v:body.linvel(),w:body.angvel(),repairs:lab.integrityRepairs,cues:[...cues]};
  });
  await start();assert.equal((await state()).held,true);
  assert.match(await page.locator('#touch-hint').textContent(),kind==='sword'?/right hand/:/left hand/);
  await cancel();const cancelled=await state();
  assert.doesNotMatch(await page.locator('#touch-hint').textContent(),/Footman/);
  assert.deepEqual([cancelled.held,cancelled.mounted,cancelled.cues.length],[false,false,0]);
  await start();const near=await state();
  assert.ok(near.held&&near.gap<.16,JSON.stringify(near));
  await release();const done=await state();
  assert.deepEqual([done.held,done.mounted,done.owner,done.part,done.repairs],[false,true,0,kind==='sword'?'right hand':'left hand',0]);
  assert.deepEqual([done.p,done.q,done.v,done.w],[near.p,near.q,near.v,near.w],'no pose or velocity setters on release');
  await page.evaluate(()=>{const a=window.__audit;for(let i=0;i<24;i++)a.step();});
  const solved=await state();
  assert.ok(solved.mounted&&solved.gap<.065&&solved.repairs===0,JSON.stringify(solved));
  assert.equal(solved.cues.filter(c=>c.cue==='release').length,0);
  assert.equal(solved.cues.filter(c=>c.cue==='pickup'&&c.bank==='contact-details'&&c.id?.startsWith('pickup-')).length,1);
  const mountedPick=await page.evaluate(()=>window.__audit.findItem());assert.ok(mountedPick);
  await start(mountedPick);assert.equal((await state()).held,true);
  if(touch){
   const b=await page.locator('#touch-gear-detach').boundingBox();assert.ok(b);
   await gesture('touchStart',[{...mountedPick,id:1},{x:b.x+b.width/2,y:b.y+b.height/2,id:2}]);
  }else await page.keyboard.press('KeyG');
  await page.waitForFunction(()=>!window.__audit.item.joint,null,{timeout:4000});
  assert.equal((await state()).mounted,false);
  assert.match(await page.locator('#touch-hint').textContent(),/grab the gear again/);
  await release();
  const afterDetach=await state();
  assert.deepEqual([afterDetach.held,afterDetach.mounted,afterDetach.repairs],[false,false,0]);
  // Immediately undo the real user-directed detach: no fixture alignment
  // or replacement is used for this second return.
  const realLoosePick=await page.evaluate(()=>window.__audit.findItem());assert.ok(realLoosePick);
  await start(realLoosePick);assert.equal((await state()).held,true);
  await release();const returnedAgain=await state();
  assert.equal(returnedAgain.mounted,true);assert.equal(returnedAgain.repairs,0);
  assert.deepEqual([returnedAgain.p,returnedAgain.q],[afterDetach.p,afterDetach.q]);
  console.log('MANUAL_FOOTMAN_REGRIP_BROWSER',JSON.stringify({touch,kind,cancelled:cancelled.cues.length,gapBefore:near.gap,gapAfter:solved.gap,repairs:solved.repairs,foley:solved.cues,sameGrabStaysDetached:true,nativeDetachThenReturn:true}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

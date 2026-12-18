import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [kind,touch] of [['spring',true],['ram',true],['thunder',false]]){
  const page=await browser.newPage(touch?{viewport:{width:393,height:852},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__detachAudit={view,lab,clock,grab,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const detach=page.locator('#touch-gear-detach');assert.equal(await detach.isVisible(),false);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(async kind=>{
   const a=window.__detachAudit,{lab,view,match,clock,reset}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red'),m=match();
   m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   const kit=kind==='ram'?m.equipFootmanWeapons(id,true)?.shield:kind==='spring'?m.equipFist(id):m.equipThunder(id);
   if(!kit?.joint)throw Error('missing mounted equipment');
   for(let i=0;i<12;i++)a.step();
   const body=kind==='spring'?kit.glove:kit.body;
   window.__actualGear={kit,body};
   lab.collapse();view.sync(lab,1,null);
   const p=body.translation(),r=view.renderer.domElement.getBoundingClientRect();
   for(const [x,z] of [[0,5],[2,5],[-2,5],[4,2],[-4,2],[0,-5]]){
    view.camera.position.set(x,2.1,z);view.controls.target.set(p.x,p.y,p.z);view.controls.update();
    view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
    const s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(s.x+1)*r.width/2),cy=Math.round(r.top+(1-s.y)*r.height/2);
    for(const dx of [0,4,-4,8,-8,14,-14,22,-22])for(const dy of [0,4,-4,8,-8,14,-14]){
     const px=cx+dx,py=cy+dy;
     if(view.pick(px,py)?.part.body===body)return {x:px,y:py};
    }
   }
   return null;
  },kind);
  assert.ok(pick,'actual visible equipment must be grabbable');
  const state=()=>page.evaluate(()=>{
   const {grab,lab,view,match}=window.__detachAudit,{kit,body}=window.__actualGear,b=document.querySelector('#touch-gear-detach');
   return {held:grab.part?.body===body,focus:document.activeElement===view.renderer.domElement,mounted:!!kit.joint,handedOff:match().pickups,startedHandoff:match().batGrasps?.size??0,hidden:b.hidden,disabled:b.disabled,valid:body.isValid(),p:body.translation(),repairs:lab.integrityRepairs};
  });
  if(touch){
   const cdp=await page.context().newCDPSession(page),primary={...pick,id:1};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary]});
   await detach.waitFor({state:'visible'});
   const before=await state();
   assert.deepEqual([before.held,before.mounted,before.hidden,before.disabled],[true,true,false,false]);
   const r=await detach.boundingBox(),secondary={x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),id:2};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary,secondary]});
   const detached=await state();
   assert.deepEqual([detached.held,detached.focus,detached.mounted,detached.hidden,detached.valid],[true,true,false,true,true]);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...primary,x:primary.x+38,y:primary.y-22},secondary]});
   await page.evaluate(()=>{const a=window.__detachAudit;for(let i=0;i<30;i++)a.step();});
   const moved=await state();
   assert.ok(moved.held&&Math.hypot(moved.p.x-detached.p.x,moved.p.y-detached.p.y,moved.p.z-detached.p.z)>.10);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const after=await state();assert.deepEqual([after.held,after.mounted,after.hidden,after.repairs,after.startedHandoff,after.handedOff],[false,false,true,0,0,0]);
   console.log('TOUCH_GEAR_DETACH_BROWSER',JSON.stringify({kind,before,detached,moved,after}));
  }else{
   await page.mouse.move(pick.x,pick.y);await page.mouse.down();
   assert.deepEqual([(await state()).held,(await state()).mounted,await detach.isVisible()],[true,true,false]);
   await page.keyboard.press('KeyG');
   const detached=await state();assert.deepEqual([detached.held,detached.mounted],[true,false]);await page.mouse.up();
   const after=await state();assert.deepEqual([after.held,after.mounted,after.hidden,after.repairs,after.startedHandoff,after.handedOff],[false,false,true,0,0,0]);
   console.log('DESKTOP_GEAR_DETACH_BROWSER',JSON.stringify({kind,after}));
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

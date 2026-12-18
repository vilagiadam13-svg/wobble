import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4631'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4632')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const distance=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):Infinity;
try{
 for(const [version,url] of urls.entries()){
  const page=await browser.newPage({...devices['iPhone 13'],deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {lab,view,grab,clock}=window.__audit;
   clock.advance=()=>0;
   const prop=lab.spawnProp('crate',{x:0,y:2.1,z:0});
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,2.1,0);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const canvas=view.renderer.domElement,r=canvas.getBoundingClientRect(),at=prop.body.translation();
   const c=view.camera.position.clone().set(at.x,at.y,at.z).project(view.camera);
   const cx=Math.round(r.left+(c.x+1)*r.width/2),cy=Math.round(r.top+(1-c.y)*r.height/2);
   const pointerEvents=[],releases=[];
   for(const event of ['pointerdown','pointermove','pointercancel','lostpointercapture']){
    // Capture trusted browser input before the sandbox stops propagation.
    window.addEventListener(event,e=>{if(e.target===canvas)pointerEvents.push({kind:event,id:e.pointerId,primary:e.isPrimary,trusted:e.isTrusted});},true);
   }
   const end=view.events.end;view.events.end=intentional=>{releases.push(intentional);end(intentional);};
   window.__sample=()=>({target:grab.points?.[1]??null,held:grab.part?.body===prop.body,enabled:view.controls.enabled,
     pointerEvents:[...pointerEvents],releases:[...releases],repairs:lab.integrityRepairs});
   for(const dx of [0,5,-5])for(const dy of [0,5,-5]){
    const x=cx+dx,y=cy+dy;
    if(view.pick(x,y)?.part.body===prop.body)return {x,y,x2:Math.round(r.left+r.width*.76),y2:Math.round(r.top+r.height*.30)};
   }
   return null;
  });
  assert.ok(pick,'crate presented to the actual hit test');
  const cdp=await page.context().newCDPSession(page),gesture=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const sample=()=>page.evaluate(()=>window.__sample());
  const primary={x:pick.x,y:pick.y,id:1},secondary={x:pick.x2,y:pick.y2,id:2};
  await gesture('touchStart',[primary]);
  await page.waitForFunction(()=>window.__sample().held);
  await gesture('touchMove',[{...primary,x:primary.x+9}]);
  primary.x+=9;
  const before=await sample(); assert.ok(before.held&&before.target&&!before.enabled);
  await gesture('touchStart',[primary,secondary]);
  await gesture('touchMove',[primary,{...secondary,x:secondary.x-28,y:secondary.y+21}]);
  secondary.x-=28;secondary.y+=21;
  const moved=await sample();
  const other=moved.pointerEvents.find(e=>e.kind==='pointerdown'&&!e.primary&&e.trusted)?.id;
  assert.ok(other!==undefined&&moved.pointerEvents.some(e=>e.kind==='pointermove'&&e.id===other&&e.trusted),'native second finger touched and moved on canvas');
  assert.ok(moved.held);
  const delta=distance(before.target,moved.target);
  if(version)assert.ok(delta<1e-10,JSON.stringify({before,moved,delta}));
  else assert.ok(delta>.1,JSON.stringify({before,moved,delta}));
  const captured=await page.evaluate(id=>{
   const canvas=window.__audit.view.renderer.domElement;
   if(!canvas.hasPointerCapture(id))return false;
   canvas.releasePointerCapture(id);return true;
  },other);
  assert.equal(captured,true,'native implicit capture belongs to the secondary touch');
  await gesture('touchMove',[primary,{...secondary,y:secondary.y+14}]);
  secondary.y+=14;
  await page.waitForFunction(id=>window.__sample().pointerEvents.some(e=>e.kind==='lostpointercapture'&&e.id===id&&e.trusted),other);
  const lost=await sample();
  assert.equal(lost.held,!!version);
  assert.equal(lost.enabled,!version);
  assert.deepEqual(lost.releases,version?[]:[false]);
  if(version){
   await gesture('touchMove',[{...primary,x:primary.x-45},secondary]);
   await page.waitForFunction(before=>{
    const now=window.__sample(),t=now.target;
    return now.held&&t&&Math.hypot(t.x-before.x,t.y-before.y,t.z-before.z)>.15;
   },lost.target,{timeout:3500}).catch(async e=>{throw Error(JSON.stringify({lost,ownerMoved:await sample()}),{cause:e});});
   await gesture('touchCancel');
   await page.waitForFunction(()=>!window.__sample().held);
   const cancelled=await sample();
   assert.ok(cancelled.enabled&&cancelled.pointerEvents.some(e=>e.kind==='pointercancel'&&e.primary&&e.trusted));
   assert.deepEqual(cancelled.releases,[false]);
   await gesture('touchStart',[primary]);
   await page.waitForFunction(()=>window.__sample().held);
   await gesture('touchEnd');
   await page.waitForFunction(()=>!window.__sample().held);
   const finished=await sample();
   assert.deepEqual(finished.releases,[false,true]);
   assert.equal(finished.repairs,0);
  }else await gesture('touchCancel');
  assert.deepEqual(errors,[]);
  console.log('DRAG_POINTER_OWNER_BROWSER_OK',JSON.stringify({version,unrelatedTargetDrift:delta,grabStayedAfterSecondaryCaptureLoss:lost.held,repairs:lost.repairs}));
  await page.close();
 }
}finally{await browser.close();}

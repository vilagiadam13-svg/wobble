import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname),'local dev server only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
const failures=[];
try{
 const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 page.setDefaultTimeout(45000);
 const errors=[],consoleErrors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'),'production audit hook anchor');
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock,grab}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__audit);
 await page.evaluate(()=>{
  document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';
  const {view,lab}=window.__audit,trace=[];
  const point=p=>p?{x:p.x,y:p.y,z:p.z}:null;
  const snapshot=()=>{const b=document.getElementById('place-confirm'),r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),root=view.placement.root;
   return {count:lab.dummyCount,mode:view.mode,placing:view.placing,overArena:view.overArena,cache:point(view.touchPlacement),ghost:{visible:root.visible,p:point(root.position)},status:document.getElementById('placement-status').textContent,button:{disabled:b.disabled,rect:{x:r.x,y:r.y,w:r.width,h:r.height},hit:hit?.id||hit?.tagName},units:lab.units.map(u=>point(u.get('pelvis')?.body.translation()))};
  };
  window.__placeTrace={trace,snapshot};
  for(const name of ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','click'])document.addEventListener(name,e=>{
   const button=e.target instanceof Element?e.target.closest('#place-confirm'):null;
   if(button||e.target===view.renderer.domElement)trace.push({event:name,target:button?'place-confirm':'canvas',trusted:e.isTrusted,pointerType:e.pointerType??null,prevented:e.defaultPrevented,count:lab.dummyCount});
  },true);
  const confirm=view.confirmPlacement;
  view.confirmPlacement=function(...args){trace.push({event:'confirm-enter',state:snapshot()});try{return confirm.apply(this,args);}finally{trace.push({event:'confirm-exit',state:snapshot()});}};
  const place=view.events.place;
  view.events.place=function(p,yaw){trace.push({event:'place-enter',point:point(p),yaw,count:lab.dummyCount});try{return place.call(this,p,yaw);}finally{trace.push({event:'place-exit',count:lab.dummyCount});}};
 });
 const cdp=await page.context().newCDPSession(page);
 const count=()=>page.evaluate(()=>window.__audit.lab.dummyCount);
 const twoFrames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const snap=()=>page.evaluate(()=>window.__placeTrace.snapshot());
 const clearTrace=()=>page.evaluate(()=>window.__placeTrace.trace.length=0);
 const trace=()=>page.evaluate(()=>window.__placeTrace.trace.slice());
 const gesture=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:p.x,y:p.y,id:0,radiusX:2,radiusY:2,force:1}))});
 async function aim(x,z){
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const p=await page.evaluate(({x,z})=>{const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const v=view.camera.position.clone().set(x,lab.groundHeight(x,z),z).project(view.camera);return {x:Math.round(r.left+(v.x+1)*r.width/2),y:Math.round(r.top+(1-v.y)*r.height/2),rect:{left:r.left,right:r.right,top:r.top,bottom:r.bottom}};},{x,z});
  assert.ok(p.x>p.rect.left+4&&p.x<p.rect.right-4&&p.y>p.rect.top+4&&p.y<p.rect.bottom-4,'projected input on canvas: '+JSON.stringify(p));return p;
 }
 for(const name of ['grid','timber'])for(let attempt=1;attempt<=2;attempt++){
  await page.selectOption('#arena',name);await page.locator('#reset').click();
  await page.waitForFunction(name=>{const {lab,clock,view}=window.__audit;return lab.arena===name&&lab.sceneSeed===42&&clock.paused&&lab.dummyCount===0&&view.propMeshes.size===lab.props.length;},name);
  await page.locator('#add-dummy').tap();const p=await aim(-1.2,-3);
  await page.touchscreen.tap(p.x,p.y);await twoFrames();assert.equal(await count(),1,name+' valid touch tap');
  await clearTrace();
  await gesture('touchStart',[p]);await gesture('touchMove',[{x:p.x+36,y:p.y}]);await gesture('touchMove',[{x:p.x+60,y:p.y+8}]);await gesture('touchEnd');await twoFrames();assert.equal(await count(),1,name+' swipe must not place');
  // Tap performs normal scroll/actionability. Record the displayed preview both
  // before scrolling and at the actual confirm call; a changed preview must not
  // be confused with a stale screenshot of the old camera.
  const before=await snap();
  await page.locator('#place-confirm').tap();await twoFrames();
  const after=await snap(),events=await trace();
  const clicks=events.filter(e=>e.event==='click'&&e.target==='place-confirm'&&e.trusted).length;
  const confirmed=events.filter(e=>e.event==='confirm-enter');
  const atConfirm=confirmed.at(-1)?.state??before;
  const spawned=after.units[1],ghost=atConfirm.ghost.p,dist=spawned&&ghost?Math.hypot(spawned.x-ghost.x,spawned.z-ghost.z):null;
  const ready=atConfirm.ghost.visible&&atConfirm.status.startsWith('Ready');
  const result={arena:name,attempt,before,atConfirm,after,clicks,confirmCalls:confirmed.length,dist,events};
  report('PLACEMENT_CONFIRM_TRACE',result);
  if(!ready||clicks!==1||confirmed.length!==1||after.count!==2||dist===null||dist>.02){
   failures.push({arena:name,attempt,ready,clicks,confirmCalls:confirmed.length,count:after.count,dist});
   if(after.count===1){await clearTrace();await page.evaluate(()=>document.getElementById('place-confirm').click());await twoFrames();report('PLACEMENT_PROGRAMMATIC_CONTROL',{arena:name,attempt,after:await snap(),events:await trace()});}
  }
 }
 report('PLACEMENT_CONFIRM_DIAGNOSTICS',{errors,consoleErrors,failures});
 assert.deepEqual(errors,[],'no uncaught page errors');
 assert.deepEqual(failures,[],'real Place tap should confirm exactly one visible ready placement at its preview');
 console.log('PLACEMENT_CONFIRM_AUDIT_OK');
}finally{await browser.close();}

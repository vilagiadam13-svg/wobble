import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4621'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4622')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{const a=window.__audit;a.clock.advance=()=>0;a.clock.setPaused(true);});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  const cdp=touch?await page.context().newCDPSession(page):null;
  const point=async({x,y,z,cam,look})=>{
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   return page.evaluate(({x,y,z,cam,look})=>{
    const a=window.__audit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.position.set(...cam);a.view.controls.target.set(...look);a.view.controls.update();a.view.camera.updateMatrixWorld(true);
    a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
    const p=a.view.camera.position.clone().set(x,y,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },{x,y,z,cam,look});
  };
  const dragStart=async ({x,y})=>{if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});else{await page.mouse.move(x,y);await page.mouse.down();}};
  const dragEnd=async()=>{if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();};
  const start=await page.evaluate(()=>window.__audit.lab.props.length);
  const x=0,z=-10.3,clear=[1.6,2.1,-7],behind=[.3,2.1,-17.4],look=[x,.45,z];
  await press('#spawn-crate');
  const y=await page.evaluate(({x,z})=>window.__audit.lab.groundHeight(x,z),{x,z});
  const pos=await point({x,y,z,cam:clear,look});
  if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');}
  await page.waitForFunction(n=>window.__audit.lab.props.length===n,start+1);
  await press('#mode-grab');
  const crate=await page.evaluate(()=>{const a=window.__audit,p=a.lab.props.at(-1),q=p.body.translation();return {x:q.x,y:q.y,z:q.z,handle:p.body.handle};});
  const hidden=await point({...crate,cam:behind,look});
  const before=await page.evaluate(({x,y})=>{
   const a=window.__audit; a.view.ray(x,y);
   const staticMesh=a.view.fort.group.children[0],hits=a.view.rays.intersectObject(staticMesh,false),prop=a.view.pickProp();
   return {blockedByVisibleGate:!!prop&&hits[0]?.distance+.15<prop.distance,prop:prop?.pick?.part?.body.handle};
  },hidden);
  assert.equal(before.prop,crate.handle);assert.equal(before.blockedByVisibleGate,true);
  const pickTiming=await page.evaluate(({x,y})=>{
   const a=window.__audit,v=a.view,t=performance.now();v.pick(x,y);const first=performance.now()-t;
   const warmed=[];
   for(let i=0;i<60;i++){const t=performance.now();v.pick(x+(i%5)*.11,y);warmed.push(performance.now()-t);}
   warmed.sort((a,b)=>a-b);
   return {firstMs:first,warmMedianMs:warmed[30],warmP95Ms:warmed[57]};
  },hidden);
  await dragStart(hidden);
  const blocked=await page.evaluate(()=>({held:window.__audit.grab.part?.body?.handle??null,paused:window.__audit.clock.paused}));
  await dragEnd();
  assert.equal(blocked.held,version?null:crate.handle,`hidden Timber crate ${touch?'touch':'mouse'}`);
  if(version)assert.equal(blocked.paused,true);
  const exposed=await point({...crate,cam:clear,look});
  await dragStart(exposed);
  await page.waitForFunction(handle=>window.__audit.grab.part?.body?.handle===handle,crate.handle);
  const after=await page.evaluate(()=>{const a=window.__audit;return {held:a.grab.part.body.handle,repairs:a.lab.integrityRepairs};});
  await dragEnd();await page.waitForFunction(()=>window.__audit.grab.part===null);
  assert.equal(after.held,crate.handle);assert.equal(after.repairs,0);
  assert.deepEqual(errors,[]);
  console.log('VISIBLE_GRAB_BROWSER_OK',JSON.stringify({touch,version,visibleGate:before.blockedByVisibleGate,hidden:blocked.held!==null,visible:true,repairs:after.repairs,pickTiming}));
  await page.close();
 }
}finally{await browser.close();}

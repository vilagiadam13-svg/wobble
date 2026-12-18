import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4693');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [touch,x,kind,seed] of [[false,-10,'plain',167],[true,2.5,'footman',42]]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(seed=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:String((seed-2654435761)>>>0),'render-quality':'50',ffa:false})),seed);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  await click(kind==='plain'?'add-dummy':'add-footman');
  // Pass the surveyed legal point through the real catalog validation.
  await page.evaluate(x=>{
   const {view,lab}=window.__audit;
   view.events.place({x,y:lab.supportHeight(x,18.7,.52),z:18.7},Math.PI);
  },x);
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===1);
  await click('mode-grab');
  await page.evaluate(x=>{
   const {view,lab,step}=window.__audit;for(let i=0;i<45;i++)step();
   view.camera.position.set(x+.7,13,11.86);view.controls.target.set(x,lab.groundHeight(x,11.2),11.2);view.controls.update();view.camera.updateMatrixWorld(true);
  },x);
  await click('mode-goal');
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const p=await page.evaluate(x=>{
   const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
   const q=view.camera.position.clone().set(x,lab.groundHeight(x,11.2),11.2).project(view.camera);
   return {x:r.left+(q.x+1)*r.width/2,y:r.top+(1-q.y)*r.height/2};
  },x);
  if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
  await page.waitForFunction(()=>window.__audit.goal());
  const data=await page.evaluate(x=>{
   const a=window.__audit,{lab,step,controllers}=a,m=a.match(),g=a.goal(),c=controllers[0];
   let onDeck=0,reached=false,ticks=0;
   for(let i=0;i<1000;i++){
    step();ticks++;
    const p=lab.get('pelvis',0).body.translation();
    if(p.z>13&&p.z<17&&Math.abs(p.x-x)<.9&&c.walking&&c.footGroundMask!==0)onDeck++;
    if(Math.hypot(p.x-g.x,p.z-g.z)<.85&&Math.abs(p.y-g.y-1.10)<.48){reached=true;break;}
   }
   return {onDeck,reached,ticks,g,hp:m.health[0],hits:m.physicalHits,repairs:lab.integrityRepairs};
  },x);
  assert.ok(data.reached&&data.onDeck>100,JSON.stringify({touch,kind,...data}));
  assert.deepEqual([data.hp,data.hits,data.repairs],[100,0,0]);
  console.log('TIMBER_BRIDGE_HEALTH_BROWSER_OK',JSON.stringify({touch,kind,seed,...data}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

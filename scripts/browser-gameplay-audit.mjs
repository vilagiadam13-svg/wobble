import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const base=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname),'instrument local development server only');
async function init(page){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock,match:()=>match}; function controls()')});
 });
 await page.goto(base+'/ragdoll.html?debug=1',{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 await page.selectOption('#arena','timber');await page.waitForFunction(()=>!!window.__audit);
 await page.evaluate(()=>window.__audit.clock.setPaused(true));
 return errors;
}
async function aim(page,x,z,y=0){
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 return page.evaluate(({x,y,z})=>{
  const view=window.__audit.view,rect=view.renderer.domElement.getBoundingClientRect();
  view.camera.updateMatrixWorld(true);
  const a=view.camera.position.clone().set(x,y,z).project(view.camera);
  return {x:Math.round(rect.left+(a.x+1)*rect.width/2),y:Math.round(rect.top+(1-a.y)*rect.height/2)};
 },{x,y,z});
}
const count=page=>page.evaluate(()=>window.__audit.lab.dummyCount);
async function place(page,x,z,kind='add-dummy',touch=false){
 const n=await count(page);
 await page.locator('#'+kind).click();
 const p=await aim(page,x,z);
 if(touch)await page.touchscreen.tap(p.x,p.y);
 else {await page.mouse.click(p.x,p.y);assert.equal(await count(page),n,'desktop click must not spawn');await page.keyboard.press('KeyF');}
 await page.waitForFunction(n=>window.__audit.lab.dummyCount===n+1,n,{timeout:5000});
}
async function ticks(page,n){
 for(let i=0;i<n;i+=60)await page.evaluate(n=>{for(let k=0;k<n;k++)window.__audit.step();},Math.min(60,n-i));
}
async function telemetry(page){
 return page.evaluate(()=>Object.fromEntries(['fps','physics','ai-cost','contact-cost','world-cost','post-cost','sync-cost','render-cost','fight-status'].map(id=>[id,document.getElementById(id).textContent])));
}
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=await init(page);
 await page.locator('#team-red').click();await place(page,-1.1,-3,'add-thunder');await place(page,-2.8,-3,'add-dummy');
 await page.locator('#team-blue').click();await place(page,1.1,-3,'add-fist');await place(page,2.8,-3,'add-dummy');
 await page.locator('#ffa').check();
 await ticks(page,600);
 const fight=await page.evaluate(()=>{const a=window.__audit,m=a.match();return {tick:a.lab.simulationTick,hits:m.hits,health:m.health,red:m.teamCounts.red,blue:m.teamCounts.blue,gap:a.lab.currentGap};});
 console.log('BROWSER_COMBAT',JSON.stringify(fight));
 assert.ok(fight.hits>0,'actual app combat must produce hits');assert.ok(fight.gap<.481);
 // Exercise real animation loop as well as deterministic fixed steps.
 await page.evaluate(()=>window.__audit.clock.setPaused(false));await page.waitForTimeout(3000);await page.evaluate(()=>window.__audit.clock.setPaused(true));
 console.log('BROWSER_TELEMETRY',JSON.stringify(await telemetry(page)));
 assert.deepEqual(errors,[]);assert.notEqual(await page.locator('#status').textContent(),'Error');
 await page.close();
 const mobile=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const mobileErrors=await init(mobile);
 await mobile.locator('#team-red').tap();await place(mobile,-1.2,-3,'add-dummy',true);
 await mobile.locator('#team-blue').tap();await place(mobile,1.2,-3,'add-dummy',true);
 await mobile.locator('#ffa').check();await ticks(mobile,420);
 const result=await mobile.evaluate(()=>({count:window.__audit.lab.dummyCount,hits:window.__audit.match().hits,health:window.__audit.match().health}));
 console.log('MOBILE_COMBAT',JSON.stringify(result));assert.equal(result.count,2);assert.ok(result.hits>0);assert.deepEqual(mobileErrors,[]);
 assert.notEqual(await mobile.locator('#status').textContent(),'Error');
 console.log('BROWSER_GAMEPLAY_OK');
}finally{await browser.close();}

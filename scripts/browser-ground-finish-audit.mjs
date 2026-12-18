import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
const baseline=new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4174');
assert.ok(baseline.protocol==='http:'&&['127.0.0.1','localhost'].includes(baseline.hostname));
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
async function capture(old){
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__groundAudit={view,lab,clock}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',old?baseline:base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','timber');await page.locator('#reset').click();
 await page.evaluate(()=>{const a=window.__groundAudit;a.clock.setPaused(true);a.view.camera.position.set(8,6,9);a.view.controls.target.set(.15,.1,3);a.view.controls.update();});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const canvas=page.locator('#viewport canvas'),shot=await canvas.screenshot({path:'audit-results/ground-'+(old?'before':'after')+'.png'});
 const report=await page.evaluate(()=>{const {view,lab}=window.__groundAudit,mesh=view.referenceGround.getObjectByName('physical-yard-surface'),g=mesh.geometry;return {vertices:g.getAttribute('position').count,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),camera:view.camera.position.toArray()};});
 assert.deepEqual(errors,[]);await page.close();return {shot,report};
}
try{
 const before=await capture(true),after=await capture(false);
 assert.deepEqual(before.report,after.report,'ground finish must not change draw count or scene geometry');
 assert.notDeepEqual(before.shot,after.shot,'actual game render should show a different finish');
 console.log('GROUND_FINISH_BROWSER',JSON.stringify({before:before.report,after:after.report}));console.log('GROUND_FINISH_BROWSER_OK');
}finally{await browser.close();}

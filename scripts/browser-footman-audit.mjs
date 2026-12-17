import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__footmanAudit={view,lab,clock,step,grab,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.locator('#team-red').click();
 await page.locator('#add-footman').click();await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const point=await page.evaluate(()=>{const a=window.__footmanAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,0).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};});
 await page.mouse.click(point.x,point.y);assert.equal(await page.evaluate(()=>window.__footmanAudit.lab.dummyCount),0);
 await page.keyboard.press('KeyF');await page.waitForFunction(()=>window.__footmanAudit.lab.dummyCount===1&&window.__footmanAudit.view.footmen.root.children.length===13);
 const spawn=await page.evaluate(()=>{const a=window.__footmanAudit,w=a.lab.footmanWeapons.get(0);return {paused:a.clock.paused,armor:a.armor().attached(0).length,team:a.lab.team(0),joints:!!w.sword.joint&&!!w.shield.joint,tick:a.lab.simulationTick,meshes:a.view.footmen.root.children.map(x=>x.name)};});
 console.log('FOOTMAN_NORMAL_SPAWN',JSON.stringify(spawn));assert.equal(spawn.paused,false);assert.equal(spawn.armor,10);assert.equal(spawn.team,'red');assert.equal(spawn.joints,true);assert.equal(spawn.meshes.length,13);
 await page.waitForFunction(t=>window.__footmanAudit.lab.simulationTick>t+15,spawn.tick);
 await page.evaluate(()=>{const a=window.__footmanAudit;a.clock.setPaused(true);a.lab.collapse();a.view.sync(a.lab,1,null);});
 const follow=await page.evaluate(()=>{const a=window.__footmanAudit,w=a.lab.footmanWeapons.get(0),visuals=a.view.footmen;return [w.sword,w.shield].map(i=>{const m=visuals.weapons.get(i),p=i.body.translation();return {positionError:Math.hypot(m.position.x-p.x,m.position.y-p.y,m.position.z-p.z),orientationError:1-Math.abs(m.quaternion.x*i.body.rotation().x+m.quaternion.y*i.body.rotation().y+m.quaternion.z*i.body.rotation().z+m.quaternion.w*i.body.rotation().w)};});});
 console.log('FOOTMAN_ACTUAL_WEAPON_POSE',JSON.stringify(follow));assert.ok(follow.every(x=>x.positionError<1e-5&&Math.abs(x.orientationError)<1e-5));
 await page.locator('#viewport canvas').screenshot({path:'audit-results/footman-equipped.png'});
 await page.locator('#mode-grab').click();
 const hit=await page.evaluate(()=>{const a=window.__footmanAudit,w=a.lab.footmanWeapons.get(0),mesh=a.view.footmen.weapons.get(w.sword),r=a.view.renderer.domElement.getBoundingClientRect(),pos=mesh.geometry.attributes.position;
  const original=a.clock.setPaused;a.clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};
  a.view.camera.updateMatrixWorld(true);
  for(let i=0;i<pos.count;i+=3){const p=a.view.camera.position.clone().fromBufferAttribute(pos,i).add(a.view.camera.position.clone().fromBufferAttribute(pos,i+1)).add(a.view.camera.position.clone().fromBufferAttribute(pos,i+2)).multiplyScalar(1/3);mesh.localToWorld(p);p.project(a.view.camera);const x=Math.round(r.left+(p.x+1)*r.width/2),y=Math.round(r.top+(1-p.y)*r.height/2);if(x<r.left+10||x>r.right-70||y<r.top+10||y>r.bottom-10)continue;if(a.view.pick(x,y)?.part.body===w.sword.body)return {x,y};}return null;
 });
 assert.ok(hit,'actual rendered sword must be pickable');await page.mouse.move(hit.x,hit.y);await page.mouse.down();assert.ok(await page.evaluate(()=>{const a=window.__footmanAudit;return a.grab.part?.body===a.lab.footmanWeapons.get(0).sword.body;}));
 await page.keyboard.press('KeyG');assert.equal(await page.evaluate(()=>!!window.__footmanAudit.lab.footmanWeapons.get(0).sword.joint),false);await page.mouse.up();
 await page.locator('#viewport canvas').screenshot({path:'audit-results/footman-live.png'});
 await page.locator('#reset').click();await page.waitForFunction(()=>window.__footmanAudit.lab.dummyCount===0&&window.__footmanAudit.view.footmen.root.children.length===0);assert.deepEqual(errors,[]);
 // Actual touch placement on the ordinary mobile sandbox (no direct
 // spawn helper). Keep the existing UI's live mode and same catalog path.
 const mobile=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true}),mobileErrors=[];
 mobile.on('pageerror',e=>mobileErrors.push(String(e)));
 await mobile.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__footmanAudit={view,lab,clock,step,grab,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await mobile.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await mobile.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await mobile.selectOption('#arena','grid');await mobile.locator('#reset').tap();await mobile.locator('#team-blue').tap();await mobile.locator('#add-footman').tap();
 await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const tap=await mobile.evaluate(()=>{const a=window.__footmanAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,0).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};});
 await mobile.touchscreen.tap(tap.x,tap.y);await mobile.waitForFunction(()=>window.__footmanAudit.lab.dummyCount===1&&window.__footmanAudit.view.footmen.root.children.length===13);
 const mobileSpawn=await mobile.evaluate(()=>{const a=window.__footmanAudit,w=a.lab.footmanWeapons.get(0);return {team:a.lab.team(0),armor:a.armor().attached(0).length,joints:!!w.sword.joint&&!!w.shield.joint,paused:a.clock.paused};});
 console.log('FOOTMAN_MOBILE_SPAWN',JSON.stringify(mobileSpawn));assert.deepEqual(mobileSpawn,{team:'blue',armor:10,joints:true,paused:false});
 await mobile.screenshot({path:'audit-results/footman-mobile.png',fullPage:true});assert.deepEqual(mobileErrors,[]);await mobile.close();
 console.log('FOOTMAN_BROWSER_OK');
}finally{await browser.close();}

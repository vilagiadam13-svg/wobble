import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4174'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4175')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 for(const touch of [false,true]){
 const results=[];
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1440,height:950}}),errors=[];
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text();
   assert.ok(source.includes('function controls()'));
   await route.fulfill({response,body:source.replace('function controls()','window.__suitAudit={view,lab,clock}; function controls()')});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await click('#reset');
  for(const [team,x] of [['red',-1.2],['blue',1.2]]){
   await click('#team-'+team);await click('#add-thunder');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(x=>{const {view}=window.__suitAudit,r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const p=view.camera.position.clone().set(x,0,0).project(view.camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},x);
   if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');} await page.waitForFunction(n=>window.__suitAudit.lab.weapons.size===n,team==='red'?1:2);
  }
  assert.equal(await page.evaluate(()=>window.__suitAudit.lab.weapons.size),2,await page.locator('#placement-status').textContent());
  if(!touch)await page.keyboard.press('Escape');
  const a=await page.evaluate(()=>{const {view,lab,clock}=window.__suitAudit;clock.setPaused(true);view.clearImpacts();view.camera.position.set(1.3,2.1,5.25);view.controls.target.set(0,1.35,0);view.controls.update();lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   const rig=view.scene.getObjectByName('thunder-neo-ninja-wardrobe');
   const m=rig??view.scene.getObjectByName('thunder-suit-cloth'),head=view.scene.getObjectByName('thunder-ninja-head-wrap');
   const counter=()=>{view.renderer.render(view.scene,view.camera);return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};};
   const visible=counter();let hidden=visible;
   if(m){m.visible=false;if(head)head.visible=false;hidden=counter();m.visible=true;if(head)head.visible=true;counter();}
   return {png:view.renderer.domElement.toDataURL(),...visible,addedDraws:visible.draws-hidden.draws,addedTriangles:visible.triangles-hidden.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),suits:rig?.children.length??m?.count??0,headWraps:rig?.children.filter(o=>o.skeleton?.getBoneByName('ninja-head')).length??head?.count??0,skinned:!!rig,batKeys:view.bats[0]?.group?.children.map(o=>o.name)??[]};});
  const {png,...report}=a;
  if(index){
   const portraits=await page.evaluate(()=>{
    const {view,lab}=window.__suitAudit,p=lab.get('torso',0).body.translation();
    return [['three-quarter',2.45,3.8],['side',4.2,.25],['back',-.9,-4.5]].map(([angle,x,z])=>{
     view.camera.position.set(p.x+x,p.y+.75,p.z+z);view.controls.target.set(p.x,p.y-.15,p.z);view.controls.update();view.render(1100);
     return {angle,png:view.renderer.domElement.toDataURL()};
    });
   });
   for(const {angle,png} of portraits){
    const b=Buffer.from(png.split(',')[1],'base64');
    assert.ok(b.length>4000);
    await writeFile('audit-results/neo-ninja-volume-'+(touch?'touch-':'desktop-')+angle+'.png',b);
   }
  }
  const shot=Buffer.from(png.split(',')[1],'base64');
  assert.ok(shot.length>(touch?4000:10000));
  await writeFile('audit-results/thunder-neo-ninja-'+(touch?'touch-':'desktop-')+(index?'after':'before')+'.png',shot);
  results.push({...report,shot});
  if(index){
   await page.evaluate(()=>{const {lab,view}=window.__suitAudit;lab.weapons.get(0).drop();view.sync(lab,1,null);});
   assert.equal(await page.evaluate(()=>window.__suitAudit.view.scene.getObjectByName('thunder-neo-ninja-wardrobe').children.length),2);
   await click('#reset');
   await page.waitForFunction(()=>window.__suitAudit.view.scene.getObjectByName('thunder-neo-ninja-wardrobe').children.length===0);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 const [{shot:before,...a},{shot:after,...b}]=results;
 assert.notDeepEqual(before,after);
 assert.equal(a.bodies,b.bodies);assert.equal(a.colliders,b.colliders);
 assert.equal(b.suits,2);assert.equal(a.headWraps,2);assert.equal(b.headWraps,2);assert.ok(b.skinned);assert.equal(b.addedDraws,2);assert.ok(b.addedTriangles>900&&b.addedTriangles<=2400);if(a.skinned)assert.ok(b.addedTriangles<a.addedTriangles);
 console.log('THUNDER_NEO_NINJA_BROWSER_OK',JSON.stringify({touch,before:a,after:b}));
 }
}finally{await browser.close();}

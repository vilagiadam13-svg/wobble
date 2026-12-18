import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4174'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4175')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 const results=[];
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:950}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text();
   assert.ok(source.includes('function controls()'));
   await route.fulfill({response,body:source.replace('function controls()','window.__suitAudit={view,lab,clock}; function controls()')});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();
  for(const [team,x] of [['red',-1.2],['blue',1.2]]){
   await page.locator('#team-'+team).click();await page.locator('#add-fist').click();
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(x=>{const {view}=window.__suitAudit,r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const p=view.camera.position.clone().set(x,0,0).project(view.camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},x);
   await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');
  }
  assert.equal(await page.evaluate(()=>window.__suitAudit.lab.fists.size),2,await page.locator('#placement-status').textContent());
  await page.keyboard.press('Escape');
  const a=await page.evaluate(()=>{const {view,lab,clock}=window.__suitAudit;clock.setPaused(true);view.clearImpacts();view.camera.position.set(1.3,2.1,5.25);view.controls.target.set(0,1.35,0);view.controls.update();lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   const m=view.scene.getObjectByName('spring-trickster-cloth');
   const counter=()=>{view.renderer.render(view.scene,view.camera);return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};};
   const visible=counter();let hidden=visible;
   if(m){m.visible=false;hidden=counter();m.visible=true;counter();}
   return {png:view.renderer.domElement.toDataURL(),...visible,addedDraws:visible.draws-hidden.draws,addedTriangles:visible.triangles-hidden.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),suits:m?.count??0};});
  const {png,...report}=a;
  const shot=Buffer.from(png.split(',')[1],'base64');
  assert.ok(shot.length>10000);
  await writeFile('audit-results/spring-trickster-'+(index?'after':'before')+'.png',shot);
  results.push({...report,shot});
  if(index){
   await page.evaluate(()=>{const {lab,view}=window.__suitAudit;lab.fists.get(0).drop();view.sync(lab,1,null);});
   assert.equal(await page.evaluate(()=>window.__suitAudit.view.springDetail.count),2);
   await page.locator('#reset').click();
   await page.waitForFunction(()=>window.__suitAudit.view.springDetail.count===0);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 const [{shot:before,...a},{shot:after,...b}]=results;
 assert.notDeepEqual(before,after);
 assert.equal(a.bodies,b.bodies);assert.equal(a.colliders,b.colliders);
 assert.equal(b.suits,2);assert.equal(b.addedDraws,1);assert.ok(b.addedTriangles>0&&b.addedTriangles<=36);
 console.log('SPRING_TRICKSTER_BROWSER_OK',JSON.stringify({before:a,after:b}));
}finally{await browser.close();}

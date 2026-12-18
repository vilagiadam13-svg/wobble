import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4293'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4294')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 for(const mode of ['desktop','phone']){
  const results=[];
  for(const [index,url] of origins.entries()){
   const page=await browser.newPage(mode==='phone'?{viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:950}}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text();
    assert.ok(source.includes('function controls()'));
    await route.fulfill({response,body:source.replace('function controls()','window.__reedAudit={view,lab,clock}; function controls()')});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.selectOption('#arena','timber');await page.locator('#reset').click();
   const {png,...info}=await page.evaluate(()=>{
    const {view,lab,clock}=window.__reedAudit;clock.setPaused(true);
    view.camera.position.set(10,4.7,19);view.controls.target.set(7.05,.10,15.2);view.controls.update();
    view.renderer.render(view.scene,view.camera);
    const grass=view.referenceGround.getObjectByName('batched-grass');
    return {png:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,
     bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),grass:grass.geometry.getAttribute('position').count/3,roots:(grass.userData.reedRoots?.length||0)/3};
   });
   const shot=Buffer.from(png.split(',')[1],'base64');
   assert.ok(shot.length>10000);await writeFile('audit-results/timber-reeds-'+mode+'-'+(index?'after':'before')+'.png',shot);
   results.push({info,shot});assert.deepEqual(errors,[]);await page.close();
  }
  const [before,after]=results;
  assert.notDeepEqual(before.shot,after.shot);
  for(const k of ['draws','bodies','colliders'])assert.equal(before.info[k],after.info[k],k);
  assert.ok(after.info.triangles<=before.info.triangles&&after.info.grass<=4500&&after.info.roots>=16);
  console.log('TIMBER_REEDS_BROWSER_OK',JSON.stringify({mode,before:before.info,after:after.info}));
 }
}finally{await browser.close();}

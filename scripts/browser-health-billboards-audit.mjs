import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4295'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4296')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 for(const mode of ['desktop','phone']){
  const reports=[];
  for(const [index,url] of origins.entries()){
   const page=await browser.newPage(mode==='phone'?{viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:950}}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text();
    assert.ok(source.includes('function controls()'));
    await route.fulfill({response,body:source.replace('function controls()','window.__barsAudit={view,lab,clock}; function controls()')});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.selectOption('#arena','timber');await page.locator('#reset').click();
   const {png,...info}=await page.evaluate(()=>{
    const {view,lab,clock}=window.__barsAudit;clock.setPaused(true);view.setShadows(false);
    const hp=[];
    for(let i=0;i<16;i++){const x=i%4*1.35-3.1,z=Math.floor(i/4)*1.32-4;const id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,47+i,i%2?'red':'blue');if(id==null)throw new Error('test crowd did not spawn');hp[id]=Math.max(14,100-i*6);}
    view.camera.position.set(6,7,9);view.controls.target.set(-.6,1.8,-1.7);view.controls.update();
    lab.collapse();view.setHealth(hp);view.sync(lab,1,null);view.render(performance.now());
    const counters=()=>({draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles});
    const shown=counters(),png=view.renderer.domElement.toDataURL();view.setHealth(null);view.render(performance.now());const hidden=counters();
    return {png,shown,hidden,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()};
   });
   const shot=Buffer.from(png.split(',')[1],'base64');assert.ok(shot.length>10000);
   await writeFile('audit-results/health-bars-'+mode+'-'+(index?'after':'before')+'.png',shot);
   assert.deepEqual(errors,[]);reports.push(info);await page.close();
  }
  const [before,after]=reports;
  assert.equal(before.shown.draws-before.hidden.draws,32);assert.equal(after.shown.draws-after.hidden.draws,2);
  assert.equal(before.shown.triangles,after.shown.triangles);
  assert.equal(before.bodies,after.bodies);assert.equal(before.colliders,after.colliders);
  console.log('HEALTH_BILLBOARDS_BROWSER_OK',JSON.stringify({mode,before,after}));
 }
}finally{await browser.close();}

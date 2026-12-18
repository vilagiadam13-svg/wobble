import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4275'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4276')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 const scenes=[];
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__flightAudit={view,lab,clock,step,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.selectOption('#render-quality','50');
  const {png,...info}=await page.evaluate(()=>{
   const {view,lab,clock,step,match}=window.__flightAudit,m=match();
   clock.advance=()=>0;clock.setPaused(true);view.setShadows(false);
   view.camera.position.set(0,7.8,12);view.controls.target.set(0,.65,0);view.controls.update();
   const render=()=>{lab.collapse();view.sync(lab,1,null);view.render(performance.now());return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};};
   const before=render();
   for(let i=0;i<12;i++){
    const x=(i%4-1.5)*1.13,z=(Math.floor(i/4)-1)*1.13;
    const t=m.powder.launch(i,{x,y:.60+(i%3)*.10,z},{x:0,y:0,z:0});
    t.body.setGravityScale(0,true);
    if(i%2===0)t.age=t.fuse-23;
   }
   for(let j=0;j<2;j++)step();
   const visible=render(),toys=m.powder.toys.length,warned=m.powder.toys.filter(t=>t.warned).length;
   const png=view.renderer.domElement.toDataURL();
   for(const t of m.powder.toys.splice(0))lab.world.removeRigidBody(t.body);
   const emptyAgain=render();
   return {png,before,visible,emptyAgain,toys,warned};
  });
  const image=Buffer.from(png.split(',')[1],'base64');assert.ok(image.length>15000);
  await writeFile('audit-results/flight-powder-'+(index?'after':'before')+'.png',image);
  assert.deepEqual(errors,[]);await page.close();scenes.push(info);
 }
 const [old,next]=scenes;
 assert.equal(old.toys,12);assert.equal(next.toys,12);assert.equal(old.warned,6);assert.equal(next.warned,6);
 assert.equal(old.visible.draws-old.before.draws,12*4+6);
 assert.equal(next.visible.draws-next.before.draws,4+6);
 assert.equal(old.visible.triangles,next.visible.triangles);
 assert.deepEqual(old.before,old.emptyAgain);assert.deepEqual(next.before,next.emptyAgain);
 console.log('POWDER_FLIGHT_BATCH_BROWSER_OK',JSON.stringify({old,next}));
}finally{await browser.close();}

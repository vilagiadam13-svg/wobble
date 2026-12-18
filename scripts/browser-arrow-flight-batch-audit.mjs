import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4264'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4265')];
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
   for(let i=0;i<48;i++){
    const x=(i%8-3.5)*.51,z=(Math.floor(i/8)-2.5)*.55,stuck=i%2===0;
    m.bows.launch(-1,{x,y:stuck?.23:1.04+(i%3)*.10,z},{x:0,y:stuck?-1:0,z:stuck?0:1});
   }
   for(let j=0;j<2;j++)step();
   const visible=render(),arrows=m.bows.arrows.length,stuck=m.bows.arrows.filter(a=>a.stuck).length;
   const png=view.renderer.domElement.toDataURL();m.bows.arrows.length=0;const emptyAgain=render();
   return {png,before,visible,emptyAgain,arrows,stuck};
  });
  const image=Buffer.from(png.split(',')[1],'base64');assert.ok(image.length>15000);
  await writeFile('audit-results/flight-arrows-'+(index?'after':'before')+'.png',image);
  assert.deepEqual(errors,[]);await page.close();scenes.push(info);
 }
 const [old,next]=scenes;
 assert.equal(old.arrows,48);assert.equal(next.arrows,48);assert.equal(old.stuck,24);assert.equal(next.stuck,24);
 assert.equal(old.visible.draws-old.before.draws,48*5);
 assert.equal(next.visible.draws-next.before.draws,3);
 assert.equal(old.visible.triangles,next.visible.triangles);
 assert.deepEqual(old.before,old.emptyAgain);assert.deepEqual(next.before,next.emptyAgain);
 console.log('ARROW_FLIGHT_BATCH_BROWSER_OK',JSON.stringify({old,next}));
}finally{await browser.close();}

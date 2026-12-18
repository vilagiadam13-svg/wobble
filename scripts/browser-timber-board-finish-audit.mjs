import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4221'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4222')];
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
   await route.fulfill({response,body:source.replace(anchor,'window.__boardAudit={view,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','timber');
  await page.evaluate(()=>{document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';});
  await page.locator('#reset').click();
  const shots=await page.evaluate(()=>{
   const {view,lab,clock}=window.__boardAudit;clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(true);
   return [
    {name:'gate',from:[5,4.2,-4.7],look:[0,2.1,-13.5]},
    {name:'bridge',from:[6.5,3.8,11],look:[2.5,.4,15]},
   ].map(({name,from,look})=>{
    view.camera.position.set(...from);view.controls.target.set(...look);view.controls.update();
    lab.collapse();view.sync(lab,1,null);view.render(performance.now());
    const g=view.fort.group.children[0].geometry,r=view.renderer.info.render;
    return {name,png:view.renderer.domElement.toDataURL(),metrics:{vertices:g.getAttribute('position').count,draws:r.calls,triangles:r.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()}};
   });
  });
  const result=[];
  for(const {png,name,metrics} of shots){
   const b=Buffer.from(png.split(',')[1],'base64');
   assert.ok(b.length>25000);await writeFile('audit-results/timber-boards-'+name+'-'+(index?'after':'before')+'.png',b);
   result.push({name,b,metrics});
  }
  assert.deepEqual(errors,[]);await page.close();scenes.push(result);
 }
 for(let i=0;i<scenes[0].length;i++){
  const before=scenes[0][i],after=scenes[1][i];
  assert.deepEqual(before.metrics,after.metrics);
  assert.notDeepEqual(before.b,after.b);
  console.log('TIMBER_BOARD_FINISH_BROWSER',JSON.stringify({name:after.name,...after.metrics}));
 }
}finally{await browser.close();}

import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4743'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4745')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 for(const touch of [false,true]){
 const scenes=[];
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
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
  if(touch)await page.locator('#reset').tap();else await page.locator('#reset').click();
  const shots=await page.evaluate(()=>{
   const {view,lab,clock}=window.__boardAudit;clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(true);
   return [
    {name:'mine-close',from:[13.9,2.58,4.8],look:[17.18,1.84,1.0]},
    {name:'mine-approach',from:[9.6,4.35,7.3],look:[17.0,1.65,1.0]},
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
   assert.ok(b.length>(touch?2600:25000)&&b.readUInt32BE(16)>=330&&b.readUInt32BE(20)>=240,JSON.stringify({name,touch,bytes:b.length,width:b.readUInt32BE(16),height:b.readUInt32BE(20)}));await writeFile('audit-results/timber-mine-floor-'+(touch?'touch-':'desktop-')+name+'-'+(index?'after':'before')+'.png',b);
   result.push({name,b,metrics});
  }
  assert.deepEqual(errors,[]);await page.close();scenes.push(result);
 }
 for(let i=0;i<scenes[0].length;i++){
  const before=scenes[0][i],after=scenes[1][i];
  const {vertices:v0,triangles:t0,...old}=before.metrics,{vertices:v1,triangles:t1,...now}=after.metrics;
  assert.deepEqual(old,now,'same draw count and unchanged physics objects');
  assert.ok(v1>=v0&&v1-v0<3600);
  assert.ok(t1>=t0&&t1-t0<1200);
  assert.notDeepEqual(before.b,after.b);
  console.log('TIMBER_MINE_FLOOR_BROWSER',JSON.stringify({touch,name:after.name,...after.metrics}));
 }
 }
}finally{await browser.close();}

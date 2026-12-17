import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const state=page=>page.evaluate(()=>{
 const {view,lab,clock}=window.__audit;
 const r=view.renderer,c=r.domElement,rect=c.getBoundingClientRect(),size=r.getSize(view.pointer.clone());
 return {ratio:r.getPixelRatio(),dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,
 buffer:[c.width,c.height],size:[size.x,size.y],css:[rect.width,rect.height],
 camera:[...view.camera.position.toArray(),...view.camera.quaternion.toArray(),view.camera.fov,view.camera.aspect],
 projection:view.camera.projectionMatrix.toArray(),shadows:r.shadowMap.enabled,
 ticks:clock.ticks,simTick:lab.simulationTick,count:lab.dummyCount,
 bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()};
});
function verify(s,q){
 const ratio=Math.min(s.dpr,s.coarse?1:1.5)*Number(q)/100;
 assert.equal(s.ratio,ratio);
 assert.deepEqual(s.buffer,s.size.map(x=>Math.floor(x*ratio)));
}
async function setQuality(page,q){
 await page.selectOption('#render-quality',q);
 await page.waitForFunction(q=>window.__audit.view.renderer.getPixelRatio()===Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1:1.5)*Number(q)/100,q);
}
async function place(page,touch){
 const before=(await state(page)).count;
 await page.locator('#add-dummy').click();
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const p=await page.evaluate(()=>{
  const v=window.__audit.view,r=v.renderer.domElement.getBoundingClientRect();
  v.camera.updateMatrixWorld(true);
  const a=v.camera.position.clone().set(0,0,0).project(v.camera);
  return {x:Math.round(r.left+(a.x+1)*r.width/2),y:Math.round(r.top+(1-a.y)*r.height/2)};
 });
 if(touch)await page.touchscreen.tap(p.x,p.y);
 else {await page.mouse.click(p.x,p.y);assert.equal((await state(page)).count,before);await page.keyboard.press('KeyF');}
 await page.waitForFunction(n=>window.__audit.lab.dummyCount===n+1,before,{timeout:10000});
}
async function exercise(touch){
 const page=await browser.newPage({viewport:touch?{width:393,height:852}:{width:1280,height:800},deviceScaleFactor:2,isMobile:touch,hasTouch:touch,acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,clock}; function controls()')});
 });
 await page.addInitScript(()=>{if(!localStorage.getItem('wobble.lab.preferences.v1'))localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:'42'}));});
 await page.goto(base+'/ragdoll.html?debug=1',{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 await page.waitForFunction(()=>!!window.__audit);
 assert.equal(await page.locator('#render-quality').inputValue(),'100');
 for(const q of ['100','75','50','100']){
  await page.locator('#reset').click();
  const before=await state(page);
  await setQuality(page,q);
  const after=await state(page);
  verify(after,q);
  for(const key of ['size','css','camera','projection','shadows','ticks','simTick','count','bodies','colliders'])assert.deepEqual(after[key],before[key],key+' changed by resolution');
  await place(page,touch);
  await page.locator('#step').click();
  assert.equal((await state(page)).ticks,before.ticks+1);
  console.log('QUALITY_STATE',JSON.stringify({touch,q,before,after}));
 }
 await setQuality(page,'50');
 await page.setViewportSize(touch?{width:852,height:393}:{width:1000,height:700});
 await page.waitForFunction(()=>{const v=window.__audit.view,s=v.renderer.getSize(v.pointer.clone());return s.x===v.host.clientWidth&&s.y===v.host.clientHeight;});
 verify(await state(page),'50');
 await page.reload({waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 assert.equal(await page.locator('#render-quality').inputValue(),'50');
 verify(await state(page),'50');
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#export-config').click()]);
 const stream=await download.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
 const content=Buffer.concat(chunks);assert.equal(JSON.parse(content).settings['render-quality'],'50');
 await setQuality(page,'100');
 await page.locator('#config-file').setInputFiles({name:'quality.json',mimeType:'application/json',buffer:content});
 await page.waitForFunction(()=>document.getElementById('config-status').textContent.includes('Imported and saved'));
 assert.equal(await page.locator('#render-quality').inputValue(),'50');
 verify(await state(page),'50');
 assert.deepEqual(errors,[]);
 await page.close();
}
try{await exercise(false);await exercise(true);console.log('RENDER_QUALITY_AUDIT_OK');}finally{await browser.close();}

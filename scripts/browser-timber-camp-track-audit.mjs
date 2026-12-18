import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';

const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4957');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password);
const out=new URL('../audit-results/',import.meta.url);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'100',shadows:true,ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async request=>{
   const response=await request.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const proof=await page.evaluate(async()=>{
   const {makeTimberGroundMaterial}=await import('/src/timber-ground-finish.ts');
   const {view,lab,clock}=window.__audit,bank=view.terrainSurface,finish=bank.material;
   assertCampMaterial();
   function assertCampMaterial(){
    if(!finish.customProgramCacheKey().includes('camp-track'))throw Error('the actual game did not enable the camp material');
   }
   clock.advance=()=>0;clock.setPaused(true);
   const comparison=makeTimberGroundMaterial(finish.side,finish.roughness);
   const cameras=[
    {name:'overview',from:[17.5,6.1,17.1],look:[12.3,1.3,13.7]},
    {name:'entry',from:[16.5,2.5,14.05],look:[12.2,1.05,13.95]},
   ];
   return cameras.map(({name,from,look})=>{
    view.camera.position.set(...from);view.controls.target.set(...look);view.controls.update();
    lab.collapse();view.sync(lab,1,null);
    const images=[comparison,finish].map(material=>{
     bank.material=material;view.render(500);
     const r=view.renderer.info.render;
     return {png:view.renderer.domElement.toDataURL(),metrics:{draws:r.calls,triangles:r.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()}};
    });
    return {name,images};
   });
  });
  for(const {name,images:[before,after]} of proof){
   assert.deepEqual(before.metrics,after.metrics);
   assert.notEqual(before.png,after.png,'the worn grass path must actually render');
   for(const [label,{png}] of [['before',before],['after',after]]){
    const data=Buffer.from(png.split(',')[1],'base64');
    assert.ok(data.readUInt32BE(16)>=330&&data.readUInt32BE(20)>=240);
    await writeFile(new URL('camp-track-'+(touch?'touch':'desktop')+'-'+name+'-'+label+'.png',out),data);
   }
   console.log('TIMBER_CAMP_TRACK_BROWSER',JSON.stringify({name,touch,...after.metrics}));
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}

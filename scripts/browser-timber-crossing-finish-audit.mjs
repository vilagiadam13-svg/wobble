import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BRIDGE_BASE_URL||'http://127.0.0.1:4834'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4835')];
assert.ok(origins.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try {
 for(const touch of [false,true]){
  const seen=[];
  for(const [version,base] of origins.entries()){
   const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   p.on('pageerror',e=>errors.push(String(e)));
   await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'100',shadows:false})));
   await p.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock}; '+anchor)});
   });
   await p.goto(new URL('/ragdoll.html',base).href);
   await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const evidence=await p.evaluate(async()=>{
    const {view,lab,clock}=window.__audit;clock.advance=()=>0;
    const {CROSSINGS}=await import('/src/timber-terrain.ts'),images=[];
    for(const [i,x] of CROSSINGS.entries()){
     view.camera.position.set(x+4.4,3.8,10.5);view.controls.target.set(x,.16,14.1);view.controls.update();
     view.sync(lab,1,null);view.render(1100);
     images.push({i,render:{calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles},img:view.renderer.domElement.toDataURL(),span:lab.supportHeight(x,15,2),approach:lab.supportHeight(x,12.12,2)});
    }
    return images;
   });
   for(const {i,img} of evidence)await writeFile('audit-results/crossing-'+i+'-'+(touch?'touch':'desktop')+(version?'-new':'-old')+'.png',Buffer.from(img.split(',')[1],'base64'));
   seen.push(evidence);await p.close();
  }
  assert.equal(seen[0].length,seen[1].length);
  for(const [i,after] of seen[1].entries()){
   const before=seen[0][i];
   assert.ok(before.img!==after.img&&after.render.triangles>before.render.triangles);
   assert.ok(after.render.calls<=before.render.calls+1);
   assert.equal(after.span,before.span);assert.equal(after.approach,before.approach);
   console.log('TIMBER_CROSSING_FINISH',JSON.stringify({touch,i,before:before.render,after:after.render,span:after.span,approach:after.approach}));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

// Actual game startup, original repeated projection versus cached geometry.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={notes:['Same model factory and projection; control bypasses geometry cache only.','Actual ray count and allocated geometry identities, not hardware FPS.'],runs:[]};
await mkdir('audit-results',{recursive:true});
try{
 for(const cached of [false,true]){
  const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/src/spring-fist-model.ts*',async route=>{
   const response=await route.fetch();let source=await response.text();
   const cache=/if\s*\(\s*bandageGeometry\s*\)\s*return\s+bandageGeometry\s*;/g;
   assert.equal([...source.matchAll(cache)].length,1,'served cache guard');
   if(!cached)source=source.replace(cache,'');
   const ray=/ray\.intersectObject\(\s*knuckles\s*,\s*false\s*\)\[0\]/g;
   assert.equal([...source.matchAll(ray)].length,1,'served projection call');
   source=source.replace(ray,hit=>'((globalThis.__bandageRays=(globalThis.__bandageRays||0)+1),'+hit+')');
   await route.fulfill({response,body:source});
  });
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__bandageAudit={view,lab,clock,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.waitForFunction(()=>window.__bandageAudit.lab.arena==='grid'&&window.__bandageAudit.clock.paused);await page.locator('#shadows').check();
  const result=await page.evaluate(()=>{
   const {view,lab,controllers,Controller,match}=window.__bandageAudit,m=match();
   const strips=view.fists.flatMap(f=>f.glove.getObjectByName('glove-bandage-x').children);
   const startup={rays:globalThis.__bandageRays,models:view.fists.length,meshes:new Set(strips).size,geometries:new Set(strips.map(x=>x.geometry)).size};
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red');controllers[id]=new Controller(lab,id);m.addFighter(id);
   const equipped=m.equipFist(id),loose=m.spawnLoose('fist',{x:1.6,y:1.3,z:.2},.8);if(!equipped||!loose)throw Error('fist fixture');
   view.camera.position.set(3.5,2.4,5);view.controls.target.set(.5,1.05,0);view.controls.update();lab.collapse();view.setHealth(m.health);view.sync(lab,1,null);
   view.lastFrame=1000;view.render(1000);const gl=view.renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   let nonuniform=0;for(let i=0;i<pixels.length;i++)if(pixels[i]!==pixels[i%4])nonuniform++;
   let encoded='';for(let i=0;i<pixels.length;i+=32768)encoded+=String.fromCharCode(...pixels.subarray(i,i+32768));
   return {startup,finalRays:globalThis.__bandageRays,visible:view.fists.filter(f=>f.glove.visible).length,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,nonuniform,pixels:btoa(encoded)};
  });
  assert.deepEqual(errors,[]);assert.equal(result.startup.models,64);assert.equal(result.startup.meshes,128);assert.equal(result.visible,2);assert.ok(result.nonuniform>100);
  assert.equal(result.startup.rays,cached?130:8320);assert.equal(result.startup.geometries,cached?2:128);
  const {pixels,...summary}=result;report.runs.push({cached,...summary});console.log('FIST_BANDAGE_BROWSER',JSON.stringify({cached,...summary}));
  await page.locator('#viewport canvas').screenshot({path:'audit-results/fist-bandage-'+(cached?'cached':'original')+'.png'});
  if(!cached)report.reference=pixels;else{const ref=Buffer.from(report.reference,'base64'),actual=Buffer.from(pixels,'base64');assert.equal(ref.length,actual.length);let changed=0;for(let i=0;i<ref.length;i++)if(ref[i]!==actual[i])changed++;report.parity={bytes:ref.length,changed};assert.equal(changed,0);assert.equal(report.runs[0].draws,summary.draws);assert.equal(report.runs[0].triangles,summary.triangles);}
  await page.close();
 }
 console.log('FIST_BANDAGE_CACHE_AUDIT_OK',JSON.stringify(report.parity));
}finally{delete report.reference;await writeFile('audit-results/fist-bandage-cache.json',JSON.stringify(report,null,2)+'\n');await browser.close();}

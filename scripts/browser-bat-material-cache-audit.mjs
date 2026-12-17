// Actual game startup, original independent palette versus shared immutable palette.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={runs:[],parity:[],notes:['Actual same scene and independently charged bat models.','Control bypasses static material lookup only.','Allocation identity counts, not hardware FPS.']};
await mkdir('audit-results',{recursive:true});let reference;
try{
 for(const cached of [false,true]){
  const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/src/thunder-bat-model.ts*',async route=>{
   const response=await route.fetch();let source=await response.text();
   const guard=/if\s*\(\s*cached\s*\)\s*return\s+cached\s*;/g;
   assert.equal([...source.matchAll(guard)].length,1,'served cache guard');
   if(!cached)source=source.replace(guard,'');
   await route.fulfill({response,body:source});
  });
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__batAudit={view,lab,clock,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.waitForFunction(()=>window.__batAudit.lab.arena==='grid'&&window.__batAudit.clock.paused);await page.locator('#shadows').check();
  const result=await page.evaluate(()=>{
   const {view,lab,controllers,Controller,match}=window.__batAudit,m=match();
   const meshes=view.bats.flatMap(b=>b.group.children),glowing=mesh=>mesh.name.startsWith('charge')||mesh.name==='tip';
   const materials=items=>new Set(items.map(x=>x.material)).size;
   const startup={models:view.bats.length,meshes:meshes.length,staticMaterials:materials(meshes.filter(x=>!glowing(x))),dynamicMaterials:materials(meshes.filter(glowing)),materials:materials(meshes)};
   const id=lab.addDummyAt({x:0,y:0,z:0},0,42,'red');controllers[id]=new Controller(lab,id);m.addFighter(id);
   const equipped=m.equipThunder(id),loose=m.spawnLoose('thunder',{x:1.6,y:1.3,z:.2},.8);if(!equipped||!loose)throw Error('bat fixture');
   const weapons=[...lab.weapons.values()];if(weapons.length!==2)throw Error('two real bats required');
   for(const w of weapons)if(!w.discharge(true))throw Error('charge fixture');const full=weapons[0].remaining;
   view.camera.position.set(3.5,2.4,5);view.controls.target.set(.5,1.05,0);view.controls.update();lab.collapse();view.setHealth(m.health);
   const samples=[];
   for(const [a,b] of [[0,full],[full,0],[Math.floor(full/2),Math.floor(full/4)]]){
    weapons[0].remaining=a;weapons[1].remaining=b;view.sync(lab,1,null);view.lastFrame=1000;view.render(1000);
    const gl=view.renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let nonuniform=0;for(let i=0;i<pixels.length;i++)if(pixels[i]!==pixels[i%4])nonuniform++;
    let encoded='';for(let i=0;i<pixels.length;i+=32768)encoded+=String.fromCharCode(...pixels.subarray(i,i+32768));
    const visible=view.bats.filter(x=>x.group.visible),charges=visible.map(x=>x.group.children.filter(glowing).map(y=>[y.name,y.material.color.getHex(),y.material.emissiveIntensity]));
    samples.push({charges,visible:visible.length,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,nonuniform,pixels:btoa(encoded)});
   }
   return {startup,samples};
  });
  assert.deepEqual(errors,[]);assert.deepEqual(result.startup,{models:64,meshes:704,staticMaterials:cached?6:384,dynamicMaterials:320,materials:cached?326:704});
  for(const sample of result.samples){assert.equal(sample.visible,2);assert.ok(sample.nonuniform>100);assert.notDeepEqual(sample.charges[0],sample.charges[1]);}
  const summaries=result.samples.map(({pixels,...rest})=>rest);report.runs.push({cached,startup:result.startup,samples:summaries});
  if(!cached)reference=result.samples;else{
   for(let i=0;i<result.samples.length;i++){
    const {pixels,...summary}=result.samples[i],{pixels:original,...baseline}=reference[i];assert.deepEqual(summary,baseline);
    const a=Buffer.from(original,'base64'),b=Buffer.from(pixels,'base64');assert.equal(a.length,b.length);let changed=0;for(let j=0;j<a.length;j++)if(a[j]!==b[j])changed++;
    report.parity.push({bytes:a.length,changed});assert.equal(changed,0);
   }
  }
  console.log('BAT_MATERIAL_BROWSER',JSON.stringify(report.runs.at(-1)));
  await page.locator('#viewport canvas').screenshot({path:'audit-results/bat-material-'+(cached?'cached':'original')+'.png'});await page.close();
 }
 console.log('BAT_MATERIAL_CACHE_AUDIT_OK',JSON.stringify(report.parity));
}finally{await writeFile('audit-results/bat-material-cache.json',JSON.stringify(report,null,2)+'\n');await browser.close();}

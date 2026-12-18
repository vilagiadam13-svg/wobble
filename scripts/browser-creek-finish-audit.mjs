import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4364'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4365')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try {
 const rows=[];
 for(const phone of [false,true])for(const [version,url] of origins.entries()){
  const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error'&&/shader|GL_INVALID|WebGLProgram/i.test(m.text()))errors.push(m.text());});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__creekArt={view,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','timber');await page.locator('#reset').click();
  const result=await page.evaluate(()=>{
   const {view,lab,clock}=window.__creekArt;
   clock.advance=()=>0;clock.setPaused(true);
   view.camera.position.set(-5.4,6.5,23);view.controls.target.set(-3,.1,14.4);view.controls.update();
   lab.collapse();view.sync(lab,1,null);
   const get=(t)=>{
    view.render(t);
    return {image:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};
   };
   const first=get(12000),later=get(14500);
   const g=view.streamSurface.geometry;
   return {first,later,positions:Array.from(g.getAttribute('position').array),indices:Array.from(g.index.array),bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),visible:view.streamSurface.visible};
  });
  for(const [suffix,buf] of [['',result.first.image],['-later',result.later.image]]){
   const b=Buffer.from(buf.split(',')[1],'base64');assert.ok(b.length>14000);
   await writeFile('audit-results/creek-'+(phone?'phone':'desktop')+(version?'-after':'-before')+suffix+'.png',b);
  }
  assert.equal(result.first.draws,result.later.draws);assert.equal(result.first.triangles,result.later.triangles);
  assert.ok(result.visible);assert.deepEqual(errors,[]);
  rows.push({phone,animated:result.first.image!==result.later.image,draws:result.first.draws,triangles:result.first.triangles,bodies:result.bodies,colliders:result.colliders,positions:result.positions,indices:result.indices});
  await page.close();
 }
 for(let i=0;i<rows.length;i+=2){
  const [a,b]=rows.slice(i,i+2);
  assert.equal(a.draws,b.draws);assert.equal(a.triangles,b.triangles);assert.equal(a.bodies,b.bodies);assert.equal(a.colliders,b.colliders);
  assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
  assert.ok(b.animated,'the compiled creek surface changes with current phase');
 }
 console.log('CREEK_FINISH_BROWSER_OK',JSON.stringify(rows.map(({positions,indices,...r})=>({...r,waterVertices:positions.length/3,waterTriangles:indices.length/3}))));
}finally{await browser.close();}

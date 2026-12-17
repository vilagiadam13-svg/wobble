// Actual V2 workshop browser parity; original and merged static mounts run the same viewer.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const url=process.env.AUDIT_URL||'http://127.0.0.1:4173';assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url));
await mkdir('audit-results',{recursive:true});const report=[];
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pagePath='/prototypes/equipment/trickster-bruiser.html';
try{
 const all=[];
 for(const merged of [false,true]){
  const page=await browser.newPage({viewport:{width:950,height:720},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route(/\/prototypes\/equipment\/trickster-bruiser\.html(?:\?.*)?$/,async route=>{
   const response=await route.fetch();let html=await response.text();
   // This is a dev-server audit of the actual workshop; do not modify shipped HTML.
   const b="if(!cache.has(k))cache.set(k,createCostume(kind,team));",c="window.__street={stats:report";
   if(!html.includes(c)){await route.fulfill({response});return;}
   assert.ok(html.includes(b),'served cache anchor');
   if(merged){html=html.replace(b,"if(!cache.has(k)){const model=createCostume(kind,team);batchCostume(model);cache.set(k,model);}");const start=html.indexOf('import * as THREE');assert.ok(start>=0);html=html.slice(0,start)+"import {batchCostume} from '/prototypes/equipment/costume-batches.mjs';\n"+html.slice(start);}
   html=html.replace(c,"window.__streetPixels=()=>{renderer.render(scene,camera);const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,data=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);let out='';for(let i=0;i<data.length;i+=16384)out+=String.fromCharCode(...data.subarray(i,i+16384));return {w,h,data:btoa(out),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles};}; "+c);
   await route.fulfill({response,body:html});
  });
  await page.goto(url+pagePath,{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__streetPixels);
  const samples=[];
  for(const [kind,team,pose,view,charge] of [
   ['trickster','red','ready','quarter',null],['trickster','blue','held','rear',null],['trickster','blue','held','front',null],
   ['bruiser','red','ready','quarter','full'],['bruiser','blue','held','front','half'],['bruiser','blue','held','side','empty']
  ]){
   for(const id of [kind,team,pose,view,...(charge?[charge]:[])])await page.locator('#'+id).click();
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const capture=await page.evaluate(()=>window.__streetPixels()),name=[kind,team,pose,view,charge].filter(Boolean).join('-');
   samples.push({name,w:capture.w,h:capture.h,draws:capture.draws,triangles:capture.triangles,data:Buffer.from(capture.data,'base64')});
   await page.screenshot({path:'audit-results/costume-'+(merged?'merged':'original')+'-'+name+'.png'});
  }
  assert.deepEqual(errors,[]);all.push(samples);await page.close();
 }
 for(let i=0;i<all[0].length;i++){
  const a=all[0][i],b=all[1][i];assert.equal(a.name,b.name);assert.equal(a.w,b.w);assert.equal(a.h,b.h);assert.equal(a.triangles,b.triangles);
  let changed=0,large=0,max=0,sum=0;
  for(let p=0;p<a.data.length;p+=4){let d=0;for(let k=0;k<4;k++){const x=Math.abs(a.data[p+k]-b.data[p+k]);d=Math.max(d,x);sum+=x;}if(d)changed++;if(d>2)large++;max=Math.max(max,d);}
  const row={name:a.name,originalDraws:a.draws,mergedDraws:b.draws,triangles:a.triangles,pixels:a.w*a.h,changed,large,max,mean:sum/a.data.length};report.push(row);console.log('COSTUME_BATCH_BROWSER',JSON.stringify(row));
  assert.ok(b.draws<a.draws*.8,'meaningful actual draw reduction');assert.ok(large<=row.pixels*.005&&row.mean<.06,'strict rendered color parity '+a.name);
 }
 console.log('COSTUME_BATCH_BROWSER_OK',report.length);
}finally{await writeFile('audit-results/costume-batch-report.json',JSON.stringify(report,null,2)+'\n');await browser.close();}

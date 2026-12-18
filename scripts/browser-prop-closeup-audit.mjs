import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4468'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4469')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
await mkdir('audit-results',{recursive:true});
try {
 for(const phone of [false,true])for(const [version,url] of origins.entries()){
  const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__closeProp={view,grab,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();
  const result=await page.evaluate(()=>{
   const {view,lab,clock}=window.__closeProp;
   clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(false);
   for(let i=0;i<24;i++){
    const kind=['crate','barrel','block'][i%3],x=(i%6-2.5)*1.58,z=(Math.floor(i/6)-1.5)*2.02;
    lab.spawnProp(kind,{x,y:kind==='barrel'?.47:.42,z},i*.11);
   }
   for(let n=0;n<45;n++)lab.step();
   lab.collapse();view.sync(lab,1,null);
   function draw(x,y,z,lookX,lookZ){
    view.camera.position.set(x,y,z);view.controls.target.set(lookX,.36,lookZ);view.controls.update();
    view.render(performance.now());
    return {image:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,grouped:view.propBatches.root.children.reduce((sum,o)=>sum+o.count,0)};
   }
   const wide=draw(0,13,16,0,0),close=draw(-4.2,1.52,4.7,-3.85,3.0);
   const panned=draw(4.0,1.64,-4.95,3.88,-3);
   view.setShadows(true);
   const shadows=draw(-4.2,1.52,4.7,-3.85,3.0);
   return {wide,close,panned,shadows};
  });
  const clean={};
  for(const [test,{image,...m}] of Object.entries(result)){
   const buffer=Buffer.from(image.split(',')[1],'base64');assert.ok(buffer.length>5000);
   await writeFile('audit-results/prop-close-'+(phone?'phone':'desktop')+(version?'-after-':'-before-')+test+'.png',buffer);clean[test]=m;
  }
  assert.deepEqual(errors,[]);rows.push({phone,...clean});await page.close();
 }
 for(let i=0;i<rows.length;i+=2){
  const [a,b]=rows.slice(i,i+2);
  assert.deepEqual(a.wide,b.wide);assert.deepEqual(a.shadows,b.shadows);
  assert.ok(a.close.triangles>b.close.triangles&&a.panned.triangles>b.panned.triangles,JSON.stringify({a,b}));
  assert.ok(b.close.grouped<24&&b.panned.grouped<24);
 }
 console.log('PROP_CLOSEUP_BROWSER_OK',JSON.stringify(rows));
}finally{await browser.close();}

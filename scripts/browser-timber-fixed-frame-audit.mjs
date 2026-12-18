import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {makeTimberTwentyFixture} from './timber-twenty-fixture.mjs';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const sampleCount=Number(process.env.AUDIT_FRAME_SAMPLES||12),touch=process.env.AUDIT_TOUCH==='1';
assert.ok(Number.isInteger(sampleCount)&&sampleCount>=6&&sampleCount<=40&&sampleCount%2===0);
const args=['--disable-dev-shm-usage'];
if(process.env.AUDIT_SOFTWARE!=='0')args.push('--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args});
try{
 const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1,reducedMotion:'reduce'}:{viewport:{width:1366,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
 const only=process.env.AUDIT_VIEW, isolate=process.env.AUDIT_ISOLATE==='1', colorPair=process.env.AUDIT_COLOR_PAIR==='1';
 assert.ok(!only||['yard','gallery'].includes(only));
 assert.ok(!isolate||!colorPair);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42',ffa:true,'render-quality':'100'})));
 await page.route('**/src/ragdoll-main.ts*',async request=>{
  const response=await request.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,reset,addCatalogFighter,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const fixture=await page.evaluate(makeTimberTwentyFixture);
 assert.equal(fixture.count,20);assert.equal(fixture.repairs,0);assert.ok(fixture.hits>0);
 console.log('TIMBER_FIXED_FIXTURE',JSON.stringify({touch,...fixture}));
 for(const camera of only?[only]:['yard','gallery']){
  const rows=await page.evaluate(({camera,sampleCount,isolate,colorPair})=>{
   const {view,lab,match,draw}=window.__audit, r=view.renderer,g=r.getContext();
   const now=1000,onePixel=new Uint8Array(4), refresh=view.refreshPixelRatio, shadow=view.sunlight.shadow, fortSync=view.fort.tiles.sync, bodySync=view.bodyFrustum.sync;
   const targets={yard:[[13.5,13.2,17.4],[0,.8,-1.2]],gallery:[[16,5.4,-5.7],[14,3,-7.3]]};
   const [eye,target]=targets[camera];view.camera.position.set(...eye);view.controls.target.set(...target);
   view.controls.update();view.camera.updateMatrixWorld(true);
   const reconcile=()=>[lab.simulationTick,lab.dummyCount,match().hits,...[...view.camera.position.toArray(),...view.controls.target.toArray()].map(x=>+x.toFixed(9))];
   const before=reconcile(),variants=[
    {name:'shadows-cached',shadow:true,ratio:1},
    {name:'shadows-forced',shadow:true,ratio:1,forced:true},
    {name:'no-shadows',shadow:false,ratio:1},
    {name:'half-linear-resolution-only',shadow:false,ratio:.5},
    {name:'no-static-world',shadow:false,ratio:1,skip:[0,1,2,3]},
   ];
   const world=[view.fort.group,view.referenceGround,view.terrainSurface,view.streamSurface];
   if(isolate)variants.splice(0,variants.length,
    {name:'no-shadows',shadow:false,ratio:1},
    {name:'diagnostic-no-fort',shadow:false,ratio:1,skip:[0]},
    {name:'diagnostic-no-dressing',shadow:false,ratio:1,skip:[1]},
    {name:'diagnostic-no-ground',shadow:false,ratio:1,skip:[2]},
    {name:'diagnostic-no-water',shadow:false,ratio:1,skip:[3]});

   if(colorPair)variants.splice(0,variants.length,
    {name:'complete-color-cached',shadow:true,ratio:1,original:true},
    {name:'compact-color-cached',shadow:true,ratio:1},
    {name:'complete-color-rebuilt',shadow:true,ratio:1,original:true,forced:true},
    {name:'compact-color-rebuilt',shadow:true,ratio:1,forced:true});
   const raw=new Map();
   const summary=s=>{const sorted=[...s].sort((a,b)=>a-b),f=q=>+sorted[Math.min(sorted.length-1,Math.floor(sorted.length*q))].toFixed(2);return {p50:f(.5),p95:f(.95)};};
   // Alternate order between repeat blocks and warm each configuration.
   for(const block of [0,1]){
    for(const v of block===0?variants:[...variants].reverse()){
     view.setShadows(v.shadow);
     if(colorPair){
      view.fort.tiles.sync=v.original?()=>view.fort.tiles.restore():fortSync;
      view.bodyFrustum.sync=v.original?(_scene,_camera,source)=>view.bodyFrustum.restore(source):bodySync;
     }
     const visible=world.map(o=>o.visible);
     for(const index of v.skip??[])world[index].visible=false;
     view.refreshPixelRatio=()=>{};r.setPixelRatio(v.ratio);
     const drawNow=()=>{
      if(v.forced)shadow.needsUpdate=true;
      view.lastFrame=now;draw(now);
     };
     const row=raw.get(v.name)??{name:v.name,js:[],endToEnd:[],byBlock:[],draws:0,triangles:0,canvas:[]};
     const blockTimes=[];
     try{
      for(let j=0;j<3;j++){drawNow();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,onePixel);}
      for(let j=0;j<sampleCount/2;j++){
       const start=performance.now();drawNow();const submitted=performance.now();
       // Read back one pixel to finish preceding work: comparative wall
       // time, not an FPS result or direct GPU timer.
       g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,onePixel);
       row.js.push(submitted-start);row.endToEnd.push(performance.now()-start);blockTimes.push(row.endToEnd.at(-1));
      }
      row.draws=r.info.render.calls;row.triangles=r.info.render.triangles;
      if(colorPair){
       const width=r.domElement.width,height=r.domElement.height,data=new Uint8Array(width*height*4);
       g.readPixels(0,0,width,height,g.RGBA,g.UNSIGNED_BYTE,data);
       let hash=0x811c9dc5,sum=0;
       for(const b of data){hash=Math.imul(hash^b,0x01000193);sum+=b;}
       row.pixels=[hash>>>0,sum];
      }
      row.canvas=[r.domElement.width,r.domElement.height];row.byBlock.push(summary(blockTimes));
      raw.set(v.name,row);
     } finally {
      world.forEach((o,j)=>{o.visible=visible[j];});view.refreshPixelRatio=refresh;view.fort.tiles.sync=fortSync;view.bodyFrustum.sync=bodySync;
     }
    }
   }
   return {before,after:reconcile(),cases:[...raw.values()].map(({js,endToEnd,...row})=>({...row,js:summary(js),finish:summary(endToEnd)}))};
  },{camera,sampleCount,isolate,colorPair});
  assert.deepEqual(rows.before,rows.after);
  assert.ok(rows.cases.every(c=>c.draws>0&&c.triangles>0&&c.finish.p50>=c.js.p50));
  console.log('TIMBER_FIXED_FRAME',JSON.stringify({touch,camera,...rows}));
  if(colorPair){
   assert.deepEqual(rows.cases[0].pixels,rows.cases[1].pixels);
   assert.deepEqual(rows.cases[2].pixels,rows.cases[3].pixels);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4568'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4569')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:414,height:896},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__placementAudit={view,lab,clock,reset}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async()=>{
   const a=window.__placementAudit,{view,lab,clock}=a;
   const {cursorSurface,evaluatePlacement}=await import('/src/sandbox-catalog.ts');
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='timber';
   a.reset(true);clock.setPaused(true);
   const p={x:0,y:2.4,z:-5.1};lab.spawnProp('block',p,.7);
   lab.addDummyAt({x:4,y:0,z:-1},0,42,'blue');
   const proto=Object.getPrototypeOf(lab.ground);
   const counts={cast:0,overlap:0},cast=proto.castRay,intersect=proto.intersectsShape;
   proto.castRay=function(...args){counts.cast++;return cast.apply(this,args);};
   proto.intersectsShape=function(...args){counts.overlap++;return intersect.apply(this,args);};
   let seed=26344,occupied=0,misses=0,rays=0;
   const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const trace=[];
   for(let n=0;n<280;n++){
    const origin={x:(rand()-.5)*57,y:1.8+rand()*22,z:(rand()-.5)*54},dir={x:(rand()-.5)*1.25,y:-rand()*1.7,z:(rand()-.5)*1.25},max=5+rand()*90;
    const hit=cursorSurface(lab,origin,dir,max);rays+=Number(!!hit);misses+=Number(!hit);
    const result=evaluatePlacement(lab,n%2?'crate':'footman',hit,rand()*Math.PI*2);occupied+=Number(result.reason==='Blocked at cursor');
    trace.push([hit,result]);
   }
   view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
   return {counts,rays,misses,occupied,trace,draws:view.renderer.info.render.calls,repairs:lab.integrityRepairs};
  });
  assert.equal(data.repairs,0);assert.ok(data.rays>70&&data.occupied>20);assert.deepEqual(errors,[]);
  const {trace,...rest}=data;
  rows.push({index,...rest,trace:createHash('sha256').update(JSON.stringify(trace)).digest('hex')});
  await page.close();
 }
 const [base,next]=rows;
 assert.equal(base.trace,next.trace);assert.equal(base.draws,next.draws);
 assert.ok(next.counts.cast<base.counts.cast*.25&&next.counts.overlap<base.counts.overlap*.25);
 console.log('PLACEMENT_BOUNDS_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}

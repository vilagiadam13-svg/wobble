// Focused diagnostic: identify exact caster changes in genuinely live,
// settled Timber without quantizing matrices or hiding dynamic shadows.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__restAudit={view,lab,clock,step}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','timber');await page.locator('#shadows').check();
 const result=await page.evaluate(async()=>{
  const {view,lab,clock,step}=window.__restAudit;const cache=view.shadowInvalidation,shadow=view.sunlight.shadow,r=view.renderer,records=[];
  clock.setPaused(true);for(let i=0;i<600;i++)step();lab.collapse();view.sync(lab,1,null);clock.setPaused(false);
  let frame=0,binds=0;const rt=r.setRenderTarget.bind(r);r.setRenderTarget=(t,...rest)=>{if(t&&t===shadow.map)binds++;return rt(t,...rest);};
  const real=cache.changed.bind(cache);cache.changed=(scene,camera)=>{
   const previous=cache.casters,changes=[];
   scene.traverseVisible(o=>{
    const old=previous.get(o);if(!old)return;
    const elements=o.matrixWorld.elements,delta=elements.map((n,i)=>n-old.matrix[i]),max=Math.max(...delta.map(Math.abs));if(!max)return;
    const part=[...view.propMeshes].find(([,m])=>m===o)?.[0];
    const a=part?.previous,b=part?.current;
    changes.push({name:o.name,type:o.type,max,position:delta.slice(12,15),rotation:Math.max(...delta.slice(0,12).map(Math.abs)),sleeping:part?.body.isSleeping(),
     identicalSnapshot:!!a&&!!b&&['x','y','z'].every(k=>a.p[k]===b.p[k])&&['x','y','z','w'].every(k=>a.q[k]===b.q[k]),
     quaternionNorm:b?Math.hypot(b.q.x,b.q.y,b.q.z,b.q.w):null});
   });
   const changed=real(scene,camera);
   records.push({frame:frame++,tick:lab.simulationTick,alpha:clock.alpha,changed,valid:cache.valid,count:cache.casters.size,changes:changes.slice(0,5),changedMeshes:changes.length});
   return changed;
  };
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));records.length=0;const start=binds,tick=clock.ticks;
  for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  cache.changed=real;
  return {binds:binds-start,tickBefore:tick,tickAfter:clock.ticks,props:lab.props.length,sleeping:lab.props.filter(p=>p.body.isSleeping()).length,records};
 });
 console.log('SHADOW_LIVE_REST_DIAG',JSON.stringify(result));assert.ok(result.tickAfter>result.tickBefore);assert.ok(result.sleeping===result.props&&result.props>0);assert.deepEqual(errors,[]);
 console.log('SHADOW_REST_DIAGNOSTIC_OK');
}finally{await browser.close();}

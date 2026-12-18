import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const bases=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(bases.every(b=>b.protocol==='http:'&&['127.0.0.1','localhost'].includes(b.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
try{
 for(const base of bases){
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__lostProps={view,lab,clock,step,reset,controls}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  results.push(await page.evaluate(async()=>{
   const a=window.__lostProps,{lab,view}=a;
   const C=await import('/src/sandbox-catalog.ts');
   a.clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';
   a.reset(true);a.clock.setPaused(true);
   const p=(x,y,z)=>({x,y,z}),safe=lab.spawnProp('crate',p(0,.43,-4));
   const lost=['crate','barrel','block'].map((kind,i)=>lab.spawnProp(kind,p(11.35,2.4,-5+i*4)));
   if(!safe||lost.some(x=>!x))throw Error('missing real fixture prop');
   const lostIds=lost.map(p=>({p,handle:p.body.handle,cols:(p.colliders??[p.collider]).length}));
   const snapshot=()=>{
    lab.collapse();view.sync(lab,1,null);let bodies=0,colliders=0;
    lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);
    return {bodies,colliders,props:lab.props.length,draws:view.propMeshes.size};
   };
   const before=snapshot(),traces=lost.map(p=>({min:p.body.translation().y,last:null}));
   for(const p of lost)p.body.setLinvel({x:12,y:0,z:0},true);
   for(let i=0;i<240;i++){
    a.clock.singleStep(a.step);
    for(const [k,p] of lost.entries())if(lab.props.includes(p)){
     const q=p.body.translation();traces[k].min=Math.min(traces[k].min,q.y);traces[k].last=q;
    }
   }
   const after=snapshot(),gone=lostIds.map(x=>!lab.world.getRigidBody(x.handle)&&!lab.props.includes(x.p)&&!view.propMeshes.has(x.p));
   // Normal menu readiness at cap, after the same actual escaped test.
   let extra=0;
   while(lab.props.length<64){if(!lab.spawnProp('block',p(0,20+3*extra++,0)))throw Error('cap fixture');}
   a.controls();
   return {before,after,traces,gone,colRemoved:lostIds.reduce((n,x)=>n+x.cols,0),
    capacityStillFull:C.capacity(lab,'crate')===false,extra,safe:safe.body.isValid()&&lab.props.includes(safe),
    breaks:[lab.destruction.cratesBroken,lab.destruction.barrelsBroken]};
  }));
  assert.deepEqual(errors,[]);await page.close();
 }
 const [old,next]=results;
 assert.deepEqual(old.before,next.before);assert.deepEqual(old.gone,[false,false,false]);assert.deepEqual(next.gone,[true,true,true]);
 assert.ok(old.traces.every(x=>x.last.x>12&&x.min< -20));
 assert.ok(next.traces.every(x=>x.last.x>12&&x.min< -18));
 assert.equal(next.after.bodies,old.after.bodies-3);assert.equal(next.after.colliders,old.after.colliders-next.colRemoved);
 assert.equal(next.after.props,1);assert.equal(next.after.draws,1);assert.equal(next.extra-old.extra,3);
 assert.ok(old.safe&&next.safe&&old.capacityStillFull&&next.capacityStillFull);
 assert.deepEqual(old.breaks,[0,0]);assert.deepEqual(next.breaks,[0,0]);
 console.log('LOST_INTACT_PROP_BROWSER_OK',JSON.stringify({old,next}));
}finally{await browser.close();}

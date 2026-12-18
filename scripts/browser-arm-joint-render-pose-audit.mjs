import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4466'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4468')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try {
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__armAudit={view,lab,clock,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.evaluate(()=>{document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';});await page.locator('#reset').click();await page.locator('#remove-corpses').uncheck();
  const result=await page.evaluate(async()=>{
   const a=window.__armAudit,{view,lab,clock,step,controllers}=a,m=a.match();
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(false);view.setAnchors(false);
   view.camera.position.set(1,7,10);view.controls.target.set(0,.65,0);view.controls.update();
   for(let i=0;i<16;i++){
    const k=lab.addDummyAt({x:(i%4-1.5)*2.1,y:0,z:(Math.floor(i/4)-1.5)*2.05},i%2?Math.PI/2:-Math.PI/2,42+i,i%2?'blue':'red');
    m.addFighter(k);controllers[k]=new ActiveRagdollController(lab,k);
    if(i===2){m.equipThunder(k);view.markThunderSuit(lab,k);}
    if(i===3){m.equipFist(k);view.markSpringTrickster(lab,k);}
   }
   const sockets=view.armJoints,original=sockets.setColorAt.bind(sockets),trace=[];
   let writes=0,topologyReused=0,slerps=0,copies=0;
   const q=view.anchorQ,realSlerp=q.slerp.bind(q),realCopy=q.copy.bind(q);
   q.slerp=(...args)=>{slerps++;return realSlerp(...args);};q.copy=(...args)=>{copies++;return realCopy(...args);};
   sockets.setColorAt=(...args)=>{writes++;return original(...args);};
   function capture(){
    const n=sockets.count;
    trace.push([n,Array.from(sockets.instanceMatrix.array.subarray(0,n*16)),Array.from(sockets.instanceColor.array.subarray(0,n*3))]);
   }
   function sync(){view.sync(lab,.71,null);}
   sync();const initial=sockets.count;writes=slerps=copies=0;const times=[];
   for(let i=0;i<120;i++){
    const list=view.armSockets;
    step();const t=performance.now();sync();times.push(performance.now()-t);capture();
    if(list&&list===view.armSockets)topologyReused++;
   }
   const steady=writes,steadySlerps=slerps,steadyCopies=copies;writes=0;
   view.selected=lab.get('right forearm',0);sync();capture();const selected=writes;writes=0;
   view.selected=null;sync();capture();const cleared=writes;writes=0;
   lab.teams.set(2,'blue');sync();capture();const retint=writes;writes=0;
   lab.removeDummy(4);delete controllers[4];sync();capture();const afterRemove=sockets.count;
   const revive=lab.addDummyAt({x:-6,y:0,z:0},0,141,'blue');m.addFighter(revive);sync();capture();const replaced=sockets.count;
   const t=performance.now();view.render(t);
   const image=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls,triangles=view.renderer.info.render.triangles;
   lab.reset('standing',42,true,'grid');view.setAnchors(true);sync();view.render(t);
   return {initial,steady,steadySlerps,steadyCopies,meanSyncMs:times.reduce((a,b)=>a+b,0)/times.length,selected,cleared,retint,afterRemove,replaced,trace,topologyReused,image,draws,triangles,reset:sockets.count,resetAnchors:view.dots.count};
  });
  assert.equal(result.initial,96);assert.equal(result.afterRemove,90);assert.equal(result.replaced,96);
  assert.equal(result.reset,0);assert.equal(result.resetAnchors,0);
  assert.ok(result.selected>=96&&result.cleared>=96&&result.retint>=96);
  assert.deepEqual(errors,[]);
  const {trace,image,...rest}=result;
  const hash=v=>createHash('sha256').update(v).digest('hex');
  rows.push({index,...rest,trace:hash(JSON.stringify(trace)),frame:hash(image)});
  await page.close();
 }
 const [old,next]=rows;
 assert.equal(old.trace,next.trace);assert.equal(old.frame,next.frame);
 assert.equal(old.draws,next.draws);assert.equal(old.triangles,next.triangles);
 assert.equal(old.steady,0);assert.equal(next.steady,0);assert.equal(next.topologyReused,120);
 assert.ok(old.steadySlerps>10000&&old.steadyCopies>10000);assert.equal(next.steadySlerps,0);assert.equal(next.steadyCopies,0);
 console.log('ARM_JOINT_RENDER_POSE_BROWSER_OK',JSON.stringify(rows));
}finally{await browser.close();}

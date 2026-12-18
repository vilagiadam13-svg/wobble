import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1160,height:800}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__arrowPoseAudit={view,lab,clock,reset,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const data=await page.evaluate(()=>{
  const a=window.__arrowPoseAudit,{view,lab,clock}=a;
  clock.advance=()=>0;
  document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
  document.querySelector('#arena').value='grid';a.reset(true);clock.setPaused(true);
  lab.setGravity(0);lab.step();const bow=a.match().bows;
  for(let i=0;i<72;i++)bow.launch(-1,{x:-5+(i%9)*1.25,y:2,z:-4+Math.floor(i/9)*1.14},{x:0,y:-1,z:0});
  let cueCount=0;
  for(let i=0;i<22;i++){bow.advance(()=>{});cueCount+=bow.takeEvents().filter(e=>e.cue==='stone').length;}
  if(bow.arrows.filter(q=>q.stuck&&q.anchor.handle===lab.ground.handle).length!==72)throw Error('ground failed to catch a real arrow');
  view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
  const names=['flying-arrow-shafts','flying-arrow-tips','flying-arrow-feathers'],batches=names.map(n=>view.bowmen.root.getObjectByName(n));
  if(!batches.every(b=>b?.count===72))throw Error('real flight batches did not render 72 arrows');
  let writes=0;
  for(const b of batches){const f=b.setMatrixAt.bind(b);b.setMatrixAt=(i,m)=>{writes++;f(i,m);};}
  const before=batches.map(b=>b.instanceMatrix.version);
  const trace=[],draws=[],screens=[];
  view.camera.position.set(6,7,9);view.controls.target.set(0,0,0);view.controls.update();
  for(let n=1;n<=120;n++){
   bow.advance(()=>{});
   if([1,60,120].includes(n)){
    trace.push(bow.arrows.map(q=>[q.id,q.point,q.direction,q.age]));
    view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);draws.push(view.renderer.info.render.calls);
    screens.push(view.renderer.domElement.toDataURL());
   }
  }
  const stableWrites=writes,stableUpdates=batches.map((b,i)=>b.instanceMatrix.version-before[i]);
  bow.launch(-1,{x:2,y:3,z:-2},{x:0,y:0,z:1});
  for(let i=0;i<2;i++){bow.advance(()=>{});view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);}
  if(!batches.every(b=>b.count===73)||writes<=stableWrites)throw Error('new physical flight did not update its visual slot');
  trace.push(bow.arrows.at(-1).point);screens.push(view.renderer.domElement.toDataURL());
  return {stableWrites,stableUpdates,movingWrites:writes-stableWrites,cueCount,trace,draws,screens,repairs:lab.integrityRepairs};
 });
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const {trace,screens,...rest}=data;
 console.log('ARROW_MATRIX_REST',JSON.stringify({...rest,trace:hash(JSON.stringify(trace)),screens:screens.map(hash)}));
 assert.equal(data.cueCount,72);assert.equal(data.repairs,0);assert.deepEqual(errors,[]);
 const base=process.env.EXPECT_BASELINE==='1';
 assert.equal(data.stableWrites,base?72*3*3:0);
 assert.deepEqual(data.stableUpdates,base?[3,3,3]:[0,0,0]);
 assert.equal(data.movingWrites,base?73*3*2:6);
}finally{await browser.close();}

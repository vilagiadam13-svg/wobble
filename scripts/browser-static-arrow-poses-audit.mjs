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
  const collider=bow.arrows[0].anchor,translate=collider.translation.bind(collider),rotate=collider.rotation.bind(collider);
  let queries=0;
  collider.translation=()=>{queries++;return translate();};
  collider.rotation=()=>{queries++;return rotate();};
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
  return {queries,cueCount,trace,draws,screens,repairs:lab.integrityRepairs};
 });
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const {trace,screens,...rest}=data;
 console.log('ARROW_ARENA_POSES',JSON.stringify({...rest,trace:hash(JSON.stringify(trace)),screens:screens.map(hash)}));
 assert.equal(data.cueCount,72);assert.equal(data.repairs,0);assert.deepEqual(errors,[]);
 assert.equal(data.queries,process.env.EXPECT_BASELINE==='1'?72*120*2:0);
}finally{await browser.close();}

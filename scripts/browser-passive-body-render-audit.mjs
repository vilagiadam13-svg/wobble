import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4552'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4553')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__passiveRender={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async()=>{
   const a=window.__passiveRender,{view,lab,clock}=a;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   const inp=id=>document.getElementById(id);
   inp('randomize').checked=false;inp('seed').value='42';inp('arena').value='grid';inp('remove-corpses').checked=false;inp('ffa').checked=false;
   a.reset(true);clock.setPaused(true);
   const m=a.match();
   for(let i=0;i<15;i++){
    const id=lab.addDummyAt({x:(i%4-1.5)*2.6,y:0,z:(Math.floor(i/4)-1.5)*2.6},0,42+i,i%2?'blue':'red');
    m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   for(let n=0;n<18;n++)clock.singleStep(a.step);
   for(let i=7;i<15;i++){m.fighters[i].hp=0;m.defeat(i,a.controllers);}
   for(let n=0;n<260;n++)clock.singleStep(a.step);
   const passive=lab.parts.filter(p=>lab.limpUnits.has(p.unit));
   for(const p of passive)p.body.sleep();
   lab.collapse();
   view.setShadows(false);view.setAnchors(false);view.controls.enableDamping=false;
   view.camera.position.set(1,8,11);view.controls.target.set(0,.65,0);view.controls.update();
   const meshes=Object.values(view.batches),trace=[],images=[],writes=[];
   let counter=0;
   for(const b of meshes){const f=b.setMatrixAt.bind(b);b.setMatrixAt=(i,m)=>{counter++;return f(i,m);};}
   function frame(){view.setHealth(m.health);view.sync(lab,.71,null);view.render(performance.now());}
   function capture(){
    trace.push(meshes.map(b=>[b.count,Array.from(b.instanceMatrix.array.subarray(0,b.count*16)),Array.from(b.instanceColor?.array.subarray(0,b.count*3)??[])]));
    images.push(view.renderer.domElement.toDataURL());writes.push(counter);counter=0;
   }
   frame();capture();
   for(let n=0;n<18;n++)frame();capture();
   for(let n=0;n<22;n++){clock.singleStep(a.step);frame();}capture();
   const limb=lab.get('right forearm',9);view.selected=limb;
   limb.body.applyImpulse({x:.9,y:1.5,z:0},true);
   for(let n=0;n<4;n++){clock.singleStep(a.step);frame();}capture();
   lab.removeDummy(5);delete a.controllers[5];frame();capture();
   const fresh=lab.addDummyAt({x:4,y:0,z:5},0,102,'red');m.addFighter(fresh);
   a.controllers[fresh]=new ActiveRagdollController(lab,fresh);frame();capture();
   return {writes,trace,images,initial:[7,passive.length],current:lab.parts.length,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls};
  });
  assert.equal(data.repairs,0);assert.deepEqual(errors,[]);
  const {trace,images,...rest}=data;
  rows.push({index,...rest,trace:hash(trace),images:images.map(hash)});
  await page.close();
 }
 const [base,next]=rows;
 assert.deepEqual(base.images,next.images);assert.equal(base.trace,next.trace);assert.equal(base.draws,next.draws);
 assert.equal(base.writes[1],225*18);assert.equal(next.writes[1],105*18);
 assert.ok(next.writes[2]<base.writes[2]&&next.writes[3]>0);
 console.log('PASSIVE_BODY_RENDER_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}

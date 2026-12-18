import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,seed] of [['grid',7],['timber',167]]){
  const touch=arena==='timber',page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__batGrasp={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async({arena,seed})=>{
   const a=window.__batGrasp,{view,lab,clock}=a;
   const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value=String(seed);
   document.querySelector('#arena').value=arena;
   a.reset(true);clock.setPaused(true);
   const z=arena==='grid'?-2:-7,foeZ=arena==='grid'?8:-1,m=a.match();
   for(const [i,p] of [{z,yaw:0,seed},{z:foeZ,yaw:Math.PI,seed:seed^0x9e3779b9}].entries()){
    const site=resolvePlacement(lab,'plain',{x:0,y:lab.groundHeight(0,p.z),z:p.z},p.yaw);
    if(!site)throw Error('real placement rejected the fixture');
    const id=lab.addDummyAt(site,p.yaw,p.seed,i%2?'blue':'red');m.addFighter(id);
    // Keep the distant foe physically present but without a voluntary walk.
    if(i===0)a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   const x=(seed%3-1)*.27+.25,bz=z+2,ground=lab.groundHeight(x,bz);
   const bat=m.spawnLoose('thunder',{x,y:ground+.12,z:bz},0);
   let first=null,completed=null,peak=0,floor=Infinity,provisional=null;
   for(let tick=1;tick<=680;tick++){
    clock.singleStep(a.step);
    const grasp=m.batGrasps?.get(0);
    if(grasp&&first===null){first=tick;provisional=grasp.joint;}
    const y=bat.body.translation().y-ground;
    if(first!==null){peak=Math.max(peak,y);floor=Math.min(floor,y);}
    if(bat.joint){completed=tick;break;}
   }
   view.camera.position.set(6,5,z+8);view.controls.target.set(0,.7,bz);view.controls.update();
   view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
   return {first,completed,peak,floor,stats:m.pickups,owner:bat.owner,valid:!!bat.joint?.isValid(),temporaryStillLive:provisional?.isValid()??false,
    correctItem:lab.weapons.get(0)===bat,draws:view.renderer.info.render.calls,repairs:lab.integrityRepairs};
  },{arena,seed});
  console.log('THUNDER_GROUNDED_GRASP_BROWSER',JSON.stringify({arena,touch, ...data}));
  assert.equal(data.repairs,0);assert.ok(data.draws>0);assert.equal(data.temporaryStillLive,false);
  if(process.env.EXPECT_BASELINE==='1')assert.deepEqual([data.first,data.completed,data.stats,data.valid],[null,null,0,false]);
  else{
   assert.ok(data.first>40&&data.completed>data.first&&data.peak>.38&&data.floor>-.10);
   assert.deepEqual([data.stats,data.owner,data.valid,data.correctItem],[1,0,true,true]);
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

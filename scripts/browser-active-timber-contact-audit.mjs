import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [seed,count,unit,limit] of [[7,2,1,190],[314159,8,5,205]]){
  const touch=count===8,page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__activeFeet={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async({seed,count,unit,limit})=>{
   const a=window.__activeFeet,{view,lab,clock}=a;
   const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value=String(seed);
   document.querySelector('#arena').value='timber';a.reset(true);clock.setPaused(true);
   const m=a.match();
   for(let i=0;i<count;i++){
    const sign=i%2?1:-1,z=((i>>1)-(count/4-.5))*1.65+sign*.22,yaw=-sign*Math.PI/2;
    let site=null;
    for(const dx of [0,.5,-.5,1,1.5]){
     const x=sign*(4.05+dx);site=resolvePlacement(lab,'plain',{x,y:lab.groundHeight(x,z),z},yaw);
     if(site)break;
    }
    if(!site)throw Error('real placement rejected the fixture');
    const id=lab.addDummyAt(site,yaw,seed+Math.imul(i+1,137),i%2?'blue':'red');m.addFighter(id);
    a.controllers[id]=new ActiveRagdollController(lab,id);
   }
   view.camera.position.set(6,5,9);view.controls.target.set(0,.8,0);view.controls.update();
   let down=null,firstHit=null,air=0,maxAir=0;
   for(let t=1;t<=limit;t++){
    clock.singleStep(a.step);
    const c=a.controllers[unit];
    if(!c)throw Error('fixture actor disappeared unexpectedly');
    if(c.state==='fallen'&&down===null)down=t;
    if(m.hits&&firstHit===null)firstHit=t;
    if(c.footGroundMask!==0)air=0;else{air++;maxAir=Math.max(maxAir,air);}
    if(t%60===0||t===limit){view.setHealth(m.health);view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);}
   }
   return {down,firstHit,maxAir,state:a.controllers[unit].state,draws:view.renderer.info.render.calls,repairs:lab.integrityRepairs};
  },{seed,count,unit,limit});
  console.log('ACTIVE_TIMBER_CONTACT_BROWSER',JSON.stringify({seed,count,touch,...data}));
  assert.equal(data.repairs,0);assert.ok(data.draws>0);
  if(process.env.EXPECT_BASELINE==='1')assert.equal(data.down,count===8?198:147);
  else assert.equal(data.down,null);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

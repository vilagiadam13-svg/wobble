import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const arena of ['grid','timber']){
  const touch=arena==='timber',page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__bowLane={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  for(const cover of [true,false]){
   const data=await page.evaluate(async({arena,cover})=>{
    const a=window.__bowLane,{view,lab,clock}=a;
    const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
    const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
    clock.advance=()=>0;
    document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='7';
    document.querySelector('#arena').value=arena;
    a.reset(true);clock.setPaused(true);
    const coverProps=[];
    if(cover)for(const y of [.39,1.17])coverProps.push(lab.spawnProp('block',{x:0,y:lab.groundHeight(0,0)+y,z:0},0));
    for(let n=0;n<100;n++)lab.step();
    const m=a.match(),gx=arena==='grid'?0:.55,gz=arena==='grid'?2.1:1.75;
    const setup=[{x:0,z:-2.1,kind:'bowman',yaw:Math.atan2(gx,gz+2.1)},{x:gx,z:gz,kind:'plain',yaw:Math.PI}];
    for(const [i,p] of setup.entries()){
     const site=resolvePlacement(lab,p.kind,{x:p.x,y:lab.groundHeight(p.x,p.z),z:p.z},p.yaw);
     if(!site)throw Error('real placement rejected the fixture');
     const id=lab.addDummyAt(site,p.yaw,7+Math.imul(i+1,137),i%2?'blue':'red');
     m.addFighter(id);a.controllers[id]=new ActiveRagdollController(lab,id);
    }
    m.bows.equip(0);
    // One stationary, fully physical target. Only its voluntary steering is disabled.
    const realGoal=m.goal.bind(m),realTarget=m.target.bind(m);let seekTick=null;
    m.goal=i=>{const goal=i===1?null:realGoal(i);if(goal&&seekTick===null)seekTick=clock.ticks+1;return goal;};
    m.target=(i,face)=>i===1?null:realTarget(i,face);
    const bow=m.bows.units.get(0);
    let first=null,bodyHit=null,lodgedTarget=null,maxX=0;
    for(let tick=1;tick<=520;tick++){
     clock.singleStep(a.step);
     maxX=Math.max(maxX,Math.abs(lab.get('pelvis',0).body.translation().x));
     if(bow.shots&&first===null)first=tick;
     if(m.arrowHits){
      bodyHit=tick;
      lodgedTarget=m.bows.arrows.some(q=>q.owner===0&&q.stuck&&q.anchor&&lab.rigOwnerOfCollider(q.anchor.handle)===1);
      break;
     }
    }
    view.camera.position.set(6,5,7);view.controls.target.set(0,.8,0);view.controls.update();
    view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    return {seekTick,first,bodyHit,lodgedTarget,maxX,health:m.health[1],shots:bow.shots,repairs:lab.integrityRepairs,
     blockMoved:coverProps.some(p=>!p.body.isValid()||Math.abs(p.body.translation().x)>.17),draws:view.renderer.info.render.calls};
   },{arena,cover});
   console.log('BOW_CLEAR_LANE_BROWSER',JSON.stringify({arena,touch,cover,...data}));
   assert.equal(data.repairs,0);assert.ok(data.draws>0);assert.equal(data.blockMoved,false);
   if(cover&&process.env.EXPECT_BASELINE==='1'){
    assert.equal(data.first,null);assert.equal(data.seekTick,null);assert.ok(data.maxX<.48);
   }else{
    assert.ok(data.first!==null&&data.bodyHit>data.first&&data.lodgedTarget&&data.health<100);
    assert.equal(data.shots,1);
    if(cover){assert.ok(data.seekTick>=24&&data.first>data.seekTick+60&&data.maxX>.60);}
    else assert.equal(data.seekTick,null);
   }
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

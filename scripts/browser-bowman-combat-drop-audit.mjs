import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4957');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const scenarios=[
 {name:'alive-and-recovered',seed:42,kind:'thunder',distance:4},
 {name:'defeated-while-armed',seed:42,kind:'footman',distance:2.4},
 {name:'airborne-stagger-regression',seed:71,kind:'thunder',distance:4},
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:true})));
  await page.route('**/src/ragdoll-main.ts*',async request=>{
   const response=await request.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,addCatalogFighter}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const reset=()=>touch?page.locator('#reset').tap():page.locator('#reset').click();
  for(const scenario of scenarios){
   const proof=await page.evaluate(async({name,seed,kind,distance})=>{
    const a=window.__audit,{view,lab,clock,step,controllers,match,addCatalogFighter}=a;
    const {evaluatePlacement}=await import('/src/sandbox-catalog.ts');
    clock.advance=()=>0;clock.setPaused(true);
    if(!document.querySelector('#ffa').checked)throw Error('Auto fight must run');
    const stage=(kind,z,yaw,team,i)=>{
     const x=1.75,point=evaluatePlacement(lab,kind,{x,y:lab.groundHeight(x,z),z},yaw).point;
     if(!point||addCatalogFighter(kind,point,yaw,team,seed+i*5)!==i)throw Error('Deterministic catalog placement failed');
    };
    stage('bowman',-5.5,0,'red',0);stage(kind,-5.5+distance,Math.PI,'blue',1);
    const m=match(),bow=m.bows.units.get(0);
    let damageEvents=0,firstImpact=null,travel=0,airborne=0,dropped=null,recoveredAt=0,koAt=0,maxLoose=0;
    for(let tick=1;tick<=2100;tick++){
     const hp=m.health[0],beforeArmed=bow.armed;
     step();
     const pelvis=lab.get('pelvis',0).body,pos=pelvis.translation();
     if(m.health[0]<hp){
      damageEvents++;
      if(!firstImpact)firstImpact={tick,hp:m.health[0],x:pos.x,z:pos.z,speed:Math.hypot(pelvis.linvel().x,pelvis.linvel().z)};
     }
     if(firstImpact&&tick-firstImpact.tick<=15){
      travel=Math.max(travel,Math.hypot(pos.x-firstImpact.x,pos.z-firstImpact.z));
      if(!controllers[0]?.footGroundMask)airborne++;
     }
     const item=m.bows.drops.loose[0];
     if(!dropped&&item){
      a.dropItem=item;
      dropped={tick,hp:m.health[0],state:controllers[0]?.state,shots:bow.shots,armed:bow.armed,draw:bow.draw,
       released:bow.release!==null,wasArmed:beforeArmed,dynamic:item.part.body.isDynamic()};
     }
     maxLoose=Math.max(maxLoose,m.bows.drops.loose.length);
     if(dropped&&m.alive(0)&&controllers[0]?.state==='balancing'&&!recoveredAt)recoveredAt=tick;
     if(!m.alive(0)&&!koAt)koAt=tick;
     if((name==='alive-and-recovered'&&recoveredAt&&tick-recoveredAt>=36)||(name==='defeated-while-armed'&&koAt&&tick-koAt>=60)||name==='airborne-stagger-regression'&&tick===480)break;
    }
    const p=a.dropItem?.part.body.translation();
    if(p){view.camera.position.set(p.x+3,p.y+2,p.z+4);view.controls.target.set(p.x,p.y,p.z);view.controls.update();}
    lab.collapse();view.sync(lab,1,null);view.render(performance.now());
    return {damageEvents,firstImpact,travel,airborne,dropped,recoveredAt,koAt,maxLoose,shots:bow.shots,armed:bow.armed,hp:m.health[0],win:m.winningTeam,
     mesh:!!a.dropItem&&view.bowmen.loose.has(a.dropItem.id),p,repairs:lab.integrityRepairs};
   },scenario);
   console.log('BOWMAN_COMBAT_DROP',JSON.stringify({touch,...scenario,...proof}));
   assert.ok(proof.damageEvents>0&&proof.mesh&&proof.dropped&&proof.dropped.shots>0);
   assert.deepEqual([proof.maxLoose,proof.dropped.wasArmed,proof.dropped.armed,proof.dropped.dynamic,proof.dropped.draw,proof.dropped.released,proof.armed,proof.repairs],[1,true,false,true,0,false,false,0]);
   assert.equal(proof.shots,proof.dropped.shots,'a dropped bow fires no new arrows');
   if(scenario.name==='alive-and-recovered'){
    assert.ok(proof.dropped.hp>0&&proof.hp>0&&proof.recoveredAt>proof.dropped.tick&&!proof.koAt);
    assert.ok(['fallen','recovering'].includes(proof.dropped.state));
   }else if(scenario.name==='defeated-while-armed'){
    assert.equal(proof.dropped.tick,proof.koAt,'an armed knockout drops immediately');
    assert.deepEqual([proof.dropped.hp,proof.hp,proof.recoveredAt,proof.win],[0,0,0,'blue']);
   }else{
    assert.ok(proof.firstImpact.hp<96&&proof.firstImpact.speed>3&&proof.airborne>=8&&proof.travel>.85,
     'keep the actual contact and launch, not merely the lack of a repair');
   }
   await reset();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===0&&window.__audit.view.bowmen.loose.size===0);
   const clear=await page.evaluate(()=>{
    const {lab,match}=window.__audit;
    return {arrows:match().bows.arrows.length,drops:match().bows.drops.loose.length,fighters:lab.dummyCount};
   });
   assert.deepEqual(clear,{arrows:0,drops:0,fighters:0});
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

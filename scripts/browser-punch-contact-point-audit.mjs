import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4647'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4648')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['grid',false,42],['timber',true,167]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,reset,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('impacts'));
   const result=await page.evaluate(async({arena,seed})=>{
    const {view,lab,clock,step,audio,reset,controllers,match,Controller}=window.__audit;
    const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
    const {impactDamage}=await import('/src/boxing.ts');
    const {add,rotate}=await import('/src/ragdoll.ts');
    clock.advance=()=>0;reset(true);clock.setPaused(true);
    const m=match(),x=0,z=arena==='timber'?-4.5:0;
    for(const [i,dz,yaw,team] of [[0,-2.1,0,'red'],[1,2.1,Math.PI,'blue']]){
     const p=resolvePlacement(lab,'plain',{x,y:lab.groundHeight(x,z+dz),z:z+dz},yaw);
     if(!p||lab.addDummyAt(p,yaw,(seed+i*997)>>>0,team)!==i)throw Error('real fist fixture rejected catalog placement');
     m.addFighter(i);controllers.push(new Controller(lab,i));
    }
    const original=m.resolveCombat.bind(m),record=m.recordImpact.bind(m),draw=view.impact.bind(view),mix=audio.impactFrame.bind(audio);
    let next=null;
    const events=[],rings=[],mixInputs=[],trace=[];
    m.resolveCombat=(...args)=>{
     const made=new Map();
     for(const a of m.pending){
      if(a.weapon||a.fist)continue;
      let impulse=0,strongest=0,point=null;
      lab.world.contactPair(a.hand.collider,a.part.collider,(man,flip)=>{
       for(let i=0;i<man.numContacts();i++){
        const impulseNow=Math.max(0,man.contactImpulse(i));impulse+=impulseNow;
        if(impulseNow<=strongest)continue;
        const local=flip?man.localContactPoint1(i):man.localContactPoint2(i);
        if(local){strongest=impulseNow;point=add(a.part.collider.translation(),rotate(local,a.part.collider.rotation()));}
       }
      });
      const damage=impactDamage(impulse,a.speed,a.part.def.name);
      const old=made.get(a.attacker);
      if(damage>(old?.damage??0))made.set(a.attacker,{victim:a.victim,damage,point,limb:a.part.def.name,center:a.part.body.translation()});
     }
     next=made;try{return original(...args);}finally{next=null;}
    };
    m.recordImpact=h=>{
     const expected=next&&[...next.values()].find(e=>e.victim===h.victim&&e.damage===h.power);
     if(expected?.point&&h.sound==='body')events.push({tick:lab.simulationTick,limb:expected.limb,center:expected.center,
      manifold:expected.point,emitted:h.point,damage:h.power});
     return record(h);
    };
    view.impact=(p,...args)=>{rings.push([lab.simulationTick,p]);return draw(p,...args);};
    audio.impactFrame=(hits,tick)=>{for(const h of hits)if(h.sound==='body')mixInputs.push([tick,h.point]);return mix(hits,tick);};
    for(let i=0;i<900;i++){
     step();
     if(i%30===0)trace.push([lab.simulationTick,m.health,m.hits,lab.parts.map(p=>[p.current,p.body.linvel(),p.body.angvel()])]);
     if(events.length>=6&&m.eliminations>0)break;
    }
    return {events,rings,mixInputs,trace,hits:m.hits,health:m.health,repairs:lab.integrityRepairs};
   },{arena,seed});
   assert.ok(result.events.length>=3&&result.hits>0&&result.repairs===0,JSON.stringify({...result,trace:undefined}));
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),substantial=result.events.filter(h=>dist(h.manifold,h.center)>.08);
   assert.ok(substantial.length>=2,'real off-center fists');
   for(const e of result.events){
    assert.ok(dist(e.emitted,version?e.manifold:e.center)<1e-8);
    assert.ok(result.mixInputs.some(([t,p])=>t===e.tick&&dist(p,e.emitted)<1e-8));
   }
   const visible=substantial.filter(e=>result.rings.some(([t,p])=>t===e.tick&&dist(p,e.emitted)<1e-8)).length;
   assert.ok(visible>=2,'show actual effects in real scored hand exchanges');
   console.log('PUNCH_CONTACT_POINT_BROWSER',JSON.stringify({arena,touch,version,manifoldHits:result.events.length,offCenter:substantial.length,visible,hits:result.hits,health:result.health,repairs:result.repairs,
    shifts:substantial.slice(0,5).map(e=>Number(dist(e.manifold,e.center).toFixed(3)))}));
   pair.push({...result,visible,events:result.events.map(({emitted,...e})=>e),rings:undefined,mixInputs:undefined});
   await page.close();
  }
  assert.ok(pair[1].visible>=pair[0].visible,'a closer, accurate impact must not hide an authored punch');
  assert.deepEqual({...pair[0],visible:undefined},{...pair[1],visible:undefined},'the chosen contact, damage and whole physical trace do not change');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

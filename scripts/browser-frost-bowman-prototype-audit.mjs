import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40441');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error'&&/shader|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text());});
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:true,shadows:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__audit={view,lab,clock,step,controllers,match:()=>match}; '+anchor)});
  });
  const ready=async(path)=>{await page.goto(new URL(path,origin).href);await page.locator('#loading').waitFor({state:'hidden',timeout:45000});};
  // Neither regular play nor the ordinary developer roster silently adds it.
  await ready('/ragdoll.html?prototype=frost');
  assert.equal(await page.locator('#add-frost-bowman').isVisible(),false);
  await ready('/ragdoll.html?debug=1');
  assert.equal(await page.locator('#add-frost-bowman').isVisible(),false);
  await ready('/ragdoll.html?debug=1&prototype=frost');
  assert.equal(await page.locator('#add-frost-bowman').isVisible(),true);
  async function spawn(team,id,x,z,turns){
   await click('team-'+team);await click(id);
   for(let j=0;j<turns;j++)await click('place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pt=await page.evaluate(({x,z})=>{
    const {view,lab}=window.__audit,y=lab.groundHeight(x,z);
    view.camera.position.set(x+.10,y+9.1,z+.78);view.controls.target.set(x,y,z);
    view.controls.update();view.camera.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
   },{x,z});
   if(touch)await page.touchscreen.tap(pt.x,pt.y);
   else{await page.mouse.click(pt.x,pt.y);await page.keyboard.press('KeyF');}
  }
  await spawn('red','add-frost-bowman',0,-8,0);
  await spawn('blue','add-dummy',0,-1.8,12);
  await click('mode-grab');
  const outcome=await page.evaluate(()=>{
   const {lab,step,view,match}=window.__audit,m=match();
   if(lab.dummyCount!==2||m.bows.units.get(0)?.kit!=='frost')throw Error('real catalog placement needed');
   let first=null,visible=null,thaw=null,maxDepth=0,flightAura=false;
   for(let n=1;n<=575;n++){
    step();const bow=m.bows.units.get(0),remaining=m.bows.chillLeft(1);
    if(bow?.draw>0)maxDepth=Math.max(maxDepth,bow.draw);
    if(!flightAura&&m.bows.arrows.some(a=>a.frost&&!a.stuck)){
     view.sync(lab,1,null);flightAura=view.scene.getObjectByName('frost-arrow-flight-aura')?.count===1;
    }
    if(first===null&&remaining){
     first={n,hp:m.health[1],pace:m.bows.walkPace(1),remaining,shots:bow?.shots,hits:m.arrowHits,hulls:lab.staticColliders.length};
     view.sync(lab,1,null);
     visible={chill:!!view.scene.getObjectByName('frost-chill-boot-chips'),cloth:!!view.scene.getObjectByName('frost-viking-helmet')};
    }
    if(first&&remaining===0&&m.alive(1)){thaw={n,pace:m.bows.walkPace(1)};break;}
   }
   view.sync(lab,1,null);view.render(performance.now());
   return {first,visible,thaw,flightAura,maxDepth,repairs:lab.integrityRepairs};
  });
  console.log('FROST_PROTOTYPE_FIGHT',JSON.stringify({touch,...outcome}));
  assert.ok(outcome.first?.hp<100&&outcome.first?.pace===.63&&outcome.first?.remaining===180&&outcome.first?.shots>0&&outcome.first?.hits>0,JSON.stringify(outcome));
  assert.deepEqual(outcome.visible,{chill:true,cloth:true});
  assert.equal(outcome.first.hulls,500);assert.equal(outcome.repairs,0);
  assert.equal(outcome.flightAura,true);
  await click('reset');
  const empty=await page.evaluate(()=>{const a=window.__audit;a.view.sync(a.lab,1,null);return [a.lab.dummyCount,[...a.match().bows.frosted()].length,!!a.view.scene.getObjectByName('frost-chill-boot-chips')];});
  assert.deepEqual(empty,[0,0,false]);
  await click('frost-skirmish');
  const skirmish=await page.evaluate(()=>{
   const {lab,clock,step,match}=window.__audit,m=match();
   const teams=m.teamCounts,startTick=lab.simulationTick,kit=[...m.bows.units.values()].map(s=>s.kit);
   let firstChill=null;
   for(let n=1;n<=720;n++){
    clock.singleStep(step);
    const chilled=[...m.bows.frosted()];
    if(!firstChill&&chilled.length)firstChill={n,teams:chilled.map(i=>lab.team(i))};
   }
   return {teams,startTick,kit,firstChill,hits:m.hits,frostShots:[...m.bows.units.values()].find(s=>s.kit==='frost')?.shots,repairs:lab.integrityRepairs};
  });
  console.log('FROST_PROTOTYPE_SKIRMISH',JSON.stringify({touch,...skirmish}));
  assert.deepEqual(skirmish.teams,{red:3,blue:3,neutral:0});assert.deepEqual(skirmish.kit,['frost']);
  assert.ok(skirmish.startTick===0&&skirmish.hits>3&&skirmish.frostShots>0&&skirmish.repairs===0,JSON.stringify(skirmish));
  assert.ok(skirmish.firstChill?.teams.every(team=>team==='blue'),JSON.stringify(skirmish));
  // Controlled spacing for three real projectile sweeps, independent of AI
  // aim variance. Native catalog units, normal clash/damage and render paths.
  await click('reset');
  await page.selectOption('#arena','grid');
  await spawn('red','add-frost-bowman',0,-5,0);
  await spawn('blue','add-dummy',0,1,12);
  await click('mode-grab');
  const staged=await page.evaluate(()=>{
   const {lab,clock,step,view,match}=window.__audit,m=match(),b=m.bows;
   const hit=()=>{
    const p=lab.get('torso',1).body.translation();
    b.launch(0,{x:p.x,y:p.y,z:p.z-1.6},{x:0,y:0,z:1});
    for(let n=0;n<8;n++)clock.singleStep(step);
    return b.walkPace(1);
   };
   const pace=[hit(),hit(),hit()];
   for(let n=0;n<11;n++)clock.singleStep(step);
   const p=lab.get('torso',1).body.translation();
   view.renderer.setPixelRatio(1);view.camera.position.set(p.x+3.55,p.y+1.35,p.z+2.95);view.controls.target.set(p.x,p.y-.17,p.z);
   view.controls.update();view.camera.updateMatrixWorld(true);
   view.sync(lab,1,null);view.render(performance.now());
   const visible=(count,prefix)=>Array.from({length:count},(_,i)=>view.scene.getObjectByName(prefix+i)?.visible).filter(Boolean).length;
   return {pace,ice:visible(6,'frost-ice-crystal-'),shots:m.arrowHits,hp:m.health[1],frozen:b.frozen(1),activeAura:view.scene.getObjectByName('frost-arrow-flight-aura')?.count??0};
  });
  assert.deepEqual(staged.pace,[.63,.32,0]);assert.equal(staged.shots,3);
  assert.ok(staged.frozen&&staged.ice===6&&!staged.activeAura,JSON.stringify(staged));
  if(!touch&&process.env.FROST_CAPTURE)await page.locator('#viewport canvas').screenshot({path:process.env.FROST_CAPTURE+'-frozen.png'});
  const melted=await page.evaluate(()=>{
   const {lab,clock,step,view,match}=window.__audit,m=match(),b=m.bows;
   const hp=m.health[1],left=b.chillLeft(1);
   for(let n=0;n<left+4;n++)clock.singleStep(step);
   const v=()=>Array.from({length:6},(_,i)=>view.scene.getObjectByName('frost-thaw-shard-'+i)?.visible).filter(Boolean).length;
   view.sync(lab,1,null);view.render(performance.now());
   return {damage:hp-m.health[1],pace:b.walkPace(1),frozen:b.frozen(1),shards:v(),repairs:lab.integrityRepairs};
  });
  assert.ok(Math.abs(melted.damage-8)<1e-8&&!melted.frozen&&melted.pace>0&&melted.shards===6&&melted.repairs===0,JSON.stringify(melted));
  if(!touch&&process.env.FROST_CAPTURE)await page.locator('#viewport canvas').screenshot({path:process.env.FROST_CAPTURE+'-thaw.png'});
  console.log('FROST_OVERHAUL_FREEZE',JSON.stringify({touch,staged,melted}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

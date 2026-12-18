import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4643'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4644')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,x,z,seed] of [['grid',false,.6,2.45,42],['timber',true,.3,2.85,42]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,reset,controllers,match:()=>match,Controller:ActiveRagdollController,armor:()=>footmanArmor(lab)}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('impacts'));
   const result=await page.evaluate(async ({arena,x,z,seed})=>{
    const {view,lab,clock,step,audio,reset,controllers,match,Controller,armor}=window.__audit;
    const {resolvePlacement}=await import('/src/sandbox-catalog.ts');
    clock.advance=()=>0;reset(true);clock.setPaused(true);
    const m=match(),cx=arena==='timber'?-5:0,cz=arena==='timber'?-5:0;
    for(const [i,kind,xx,zz,yaw,team] of [[0,'ram',cx,cz-z,0,'red'],[1,'footman',cx+x,cz+z,Math.PI,'blue']]){
     const p=resolvePlacement(lab,kind,{x:xx,y:lab.groundHeight(xx,zz),z:zz},yaw);
     if(!p||lab.addDummyAt(p,yaw,(seed+i*997)>>>0,team)!==i)throw Error('real catalog placement failed');
     m.addFighter(i);controllers.push(new Controller(lab,i));
     if(!m.equipFootmanWeapons(i,kind==='ram')||!armor().equip(i,kind==='ram'))throw Error('physical shield fixture failed');
    }
    const play=audio.play.bind(audio),option=audio.option.bind(audio),impactFrame=audio.impactFrame.bind(audio);
    let watch=false,take=null,probe=null;const heard=[];
    audio.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
    audio.play=(cue,gain,rank,...args)=>{
     take=null;const played=play(cue,gain,rank,...args);
     if(watch&&played)heard.push({cue,bank:take?.bank,id:take?.id,rank,gain});
     return played;
    };
    audio.impactFrame=(hits,tick)=>{
     // Use actual physical Ram block as the subject. Supply one deterministic
     // ordinary cue in this test only to simulate an already-occupied common
     // lane. None of this touches collision, damage or simulation state.
     if(probe||m.ramBlocks===0)return impactFrame(hits,tick);
     const block=hits.find(h=>h.power===18&&(h.sound==='shield'||h.sound==='ram-block'));
     if(!block)return impactFrame(hits,tick);
     probe={tick,kind:block.sound,point:block.point,normal:block.direction,hp:m.health.slice(),bodies:lab.parts.map(p=>[p.current,p.body.linvel(),p.body.angvel()])};
     audio.clearTransient();audio.nextImpact=0;
     audio.listener({x:block.point.x,y:block.point.y+2,z:block.point.z+2},block.point);
     watch=true;
     try{impactFrame([{point:block.point,sound:'body',power:75},...hits],tick);}finally{watch=false;}
    };
    let before=null;
    for(let i=0;i<650&&!probe;i++){before=m.health.slice();step();}
    view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
    return {probe,heard,before,charges:m.ramCharges,hits:m.ramHits,blocks:m.ramBlocks,repairs:lab.integrityRepairs,draws:view.renderer.info.render.calls};
   },{arena,x,z,seed});
   assert.ok(result.probe&&result.charges>0&&result.blocks===1&&result.draws>0,JSON.stringify({...result,probe:undefined}));
   assert.equal(result.repairs,0);assert.equal(result.probe.hp[1],result.before[1],'the real shield catch does not damage the Footman');
   assert.equal(result.heard.filter(h=>h.cue==='body'&&h.id).length,1);
   const blocks=result.heard.filter(h=>h.cue==='shield'&&h.bank==='impacts'&&h.id);
   assert.equal(blocks.length,version,'one real decoded clang only in the candidate with the ordinary lane occupied');
   if(version){assert.equal(result.probe.kind,'ram-block');assert.equal(blocks[0].gain,.62);}
   else assert.equal(result.probe.kind,'shield');
   const {bodies,kind,...probe}=result.probe;
   console.log('RAM_SHIELD_BLOCK_BROWSER',JSON.stringify({arena,touch,version,...result,probe:{kind,...probe}}));
   pair.push({...result,heard:undefined,probe:{bodies,...probe}});
   await page.close();
  }
  assert.deepEqual(pair[0],pair[1],'same shield contact, hits, health, pose, velocity and frame; only sound scheduling changes');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

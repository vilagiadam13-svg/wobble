// Browser integration of actual catalog placement and production fighter decisions.
// Read-only audit hook exposes deterministic stepping; it does not edit the fighters.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 const omitParryBank=process.env.OMIT_PARRY_BANK==='1';
 let omitted=0;
 if(omitParryBank)await page.route('**/knight-parry.wav*',route=>{omitted++;return route.fulfill({status:503,body:'Intentional optional-bank failure for this audit'});});

 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__duelAudit={view,lab,clock,step,audio,worldAudio,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#advanced').evaluate(el=>el.open=true);
 await page.locator('#randomize').uncheck();
 await page.locator('#seed').fill('1640531537'); // first production spawn seed 42
 await page.locator('#reset').click();
 await page.locator('#ffa').check();
 await page.locator('#physical-damage').check();
 await page.locator('#remove-corpses').uncheck();
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(omit=>window.__duelAudit.audio.fixed.ready('knight-shove')&&window.__duelAudit.audio.fixed.ready(omit?'impacts':'knight-parry'),omitParryBank);
 await page.evaluate(()=>{
  const a=window.__duelAudit;
  a.clock.advance=()=>0;a.clock.setPaused(true);
  const old=a.audio.play.bind(a.audio),get=a.audio.option.bind(a.audio);
  let sample=null;window.knightShoveSounds=[];window.knightParrySounds=[];window.knightFlashProof=[];window.knightFlashPixels=null;
  a.audio.option=(...args)=>{const entry=get(...args);if(entry)sample=entry.take;return entry;};
  window.knightContactSounds=[];
  const oldImpacts=a.worldAudio.impacts.bind(a.worldAudio),oldImpact=a.audio.impact.bind(a.audio);
  let inContactAudio=false;
  a.worldAudio.impacts=(...args)=>{inContactAudio=true;try{return oldImpacts(...args);}finally{inContactAudio=false;}};
  a.audio.impact=(point,power,kind,...args)=>{
   if(inContactAudio&&(kind==='steel'||kind==='shield')){
    const match=a.match(),tick=a.lab.simulationTick;
    const parries=[...a.lab.footmanWeapons.entries()].filter(([,w])=>w.sword.lastParryFlashTick===tick).map(([i])=>i);
    window.knightContactSounds.push({tick,kind,parries,matchedParry:match.frameImpacts.some(h=>h.sound==='knight-parry')});
   }
   return oldImpact(point,power,kind,...args);
  };
  a.audio.play=(cue,...args)=>{
   sample=null;const played=old(cue,...args);
   if(played&&cue==='knight-shove')window.knightShoveSounds.push({id:sample?.id,bank:sample?.bank,verifiedShoves:a.match()?.knightShoveHits});
   if(played&&cue==='knight-parry')window.knightParrySounds.push({id:sample?.id,bank:sample?.bank,verifiedParries:a.match()?.knightParries});
   return played;
  };
 });
 async function spawn(team,z,yaw,count){
  await page.locator('#team-'+team).click();await page.locator('#add-footman').click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__duelAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__duelAudit.lab.dummyCount===n,count);
 }
 await spawn('red',-2.5,0,1);await spawn('blue',2.5,12,2);
 await page.evaluate(()=>{const a=window.__duelAudit;a.view.camera.position.set(0,3.8,5.5);a.view.controls.target.set(0,1,0);a.view.controls.update();a.audio.listener(a.view.camera.position,a.view.controls.target);});
 const start=await page.evaluate(()=>{const a=window.__duelAudit;a.clock.setPaused(true);return {teams:[a.lab.team(0),a.lab.team(1)],equipment:[...a.lab.footmanWeapons.values()].map(w=>!!w.sword.joint&&!!w.shield.joint),armor:[a.armor().attached(0).length,a.armor().attached(1).length]};});
 assert.deepEqual(start,{teams:['red','blue'],equipment:[true,true],armor:[10,10]});

 const actions = new Set(), moves = new Set();
 let result;
 for(let i=0;i<60;i++){
  result=await page.evaluate(()=>{
   const a=window.__duelAudit,m=a.match(),seen=new Set(),moves=new Set();
   let peakGrip=0;
   for(let j=0;j<30;j++){
    const parries=m.knightParries;
    a.step();
    if(m.knightParries>parries){
     a.lab.collapse();a.view.sync(a.lab,1,null);
     const items=[...a.lab.footmanWeapons.entries()],winner=items.find(([,w])=>w.sword.lastParryFlashTick===a.lab.simulationTick);
     if(!winner)throw Error('real parry had no winning sword');
     const [unit,w]=winner,glint=a.view.footmen.weapons.get(w.sword),material=glint.material;
     const others=items.filter(([i])=>i!==unit).map(([,item])=>a.view.footmen.weapons.get(item.sword).material.emissive.getHex());
     window.knightFlashProof.push({unit,parries:m.knightParries,color:material.emissive.getHex(),intensity:material.emissiveIntensity,others});
     if(!window.knightFlashPixels){
      const camera=a.view.camera,controls=a.view.controls,prior=camera.position.clone(),priorTarget=controls.target.clone(),s=w.sword.body.translation();
      camera.position.set(s.x+1.55,s.y+.65,s.z+2.15);controls.target.set(s.x,s.y,s.z);controls.update();
      const t=performance.now();a.view.render(t);const on=a.view.renderer.domElement.toDataURL(),draws=a.view.renderer.info.render.calls,i=material.emissiveIntensity;
      material.emissiveIntensity=0;a.view.render(t);const off=a.view.renderer.domElement.toDataURL(),sameDraws=draws===a.view.renderer.info.render.calls;
      material.emissiveIntensity=i;camera.position.copy(prior);controls.target.copy(priorTarget);controls.update();
      window.knightFlashPixels={on,off,sameDraws};
     }
    }
    for(const f of m.fighters){if(!f)continue;seen.add(f.action);if(f.striking&&f.knightMove)moves.add(f.knightMove);}
    for(const w of a.lab.footmanWeapons.values())for(const item of [w.sword,w.shield])if(item.joint){
     const x=item.body.translation(),y=item.hand.body.translation();peakGrip=Math.max(peakGrip,Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z));
    }
   }
   a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
   return {seen:[...seen],moves:[...moves],health:m.health,parries:m.knightParries,attempts:m.knightGuardAttempts,shoves:m.knightShoveHits,steel:m.knightSteelHits,hits:m.hits,duelFinished:m.finished,
    tick:a.lab.simulationTick,repairs:a.lab.integrityRepairs,peakGrip,draws:a.view.renderer.info.render.calls,shoveAudio:window.knightShoveSounds,parryAudio:window.knightParrySounds};
  });
  assert.equal(result.repairs,0);
  assert.ok(result.peakGrip<.12);
  for(const name of result.seen)actions.add(name);
  for(const name of result.moves)moves.add(name);
  if(result.duelFinished||moves.size===4&&actions.has('dodge')&&result.shoves>0&&result.steel>0&&result.hits>0&&result.shoveAudio.length>0&&result.parryAudio.length>0)break;
 }
 assert.deepEqual([...moves].sort(),['overhead','shove','slash','thrust']);
 assert.ok(actions.has('dodge'),'a real duel triggers lateral defense');
 assert.ok(result.shoves>0&&result.steel>0&&result.hits>0,'actual solver contacts trigger shove, steel, and HP scoring');
 assert.ok(result.draws>0);
 assert.ok(result.parries>0&&result.parries<=result.attempts,JSON.stringify(result));
 if(omitParryBank){
  assert.equal(omitted,2,'optional parry downloads retry once');
  assert.ok(result.parryAudio?.some(e=>e.verifiedParries>0&&['impacts','shield-foley'].includes(e.bank)&&e.id?.startsWith('shield-')),JSON.stringify(result));
 }else assert.ok(result.parryAudio?.some(e=>e.verifiedParries>0&&e.bank==='knight-parry'&&e.id?.startsWith('knight-parry-')),JSON.stringify(result));
 assert.ok(result.shoveAudio?.some(e=>e.verifiedShoves>0&&e.bank==='knight-shove'&&e.id?.startsWith('knight-shove-')),JSON.stringify(result));
 const {proof,pixels,contacts}=await page.evaluate(()=>({proof:window.knightFlashProof,pixels:window.knightFlashPixels,contacts:window.knightContactSounds}));
 assert.equal(proof.length,result.parries);
 assert.ok(proof.every(p=>p.color===0xffcb70&&p.intensity===.33&&p.others.every(c=>c===0)),JSON.stringify(proof));
 assert.ok(pixels.sameDraws&&pixels.on!==pixels.off,'one real solved parry produces visible gold in the same draws');
 if(process.env.KNIGHT_FLASH_IMAGES){
  await mkdir('audit-results',{recursive:true});
  for(const key of ['on','off'])await writeFile('audit-results/knight-parry-'+key+'.png',Buffer.from(pixels[key].split(',')[1],'base64'));
 }
 assert.ok(contacts.some(c=>c.kind==='shield'&&!c.matchedParry),'ordinary shield contacts still use their own recordings');
 assert.ok(!contacts.some(c=>c.kind==='shield'&&c.matchedParry),'a consumed sword contact must not request the generic shield layer again');
 console.log('KNIGHT_CONTACT_FOLEY',JSON.stringify(contacts));
 console.log('KNIGHT_REVAMP_BROWSER_OK',JSON.stringify({...result,actions:[...actions],moves:[...moves],bladeGlints:proof,sameDraws:pixels.sameDraws}));
 await page.locator('#reset').click();await page.waitForFunction(()=>window.__duelAudit.lab.dummyCount===0&&window.__duelAudit.lab.footmanWeapons.size===0&&window.__duelAudit.view.footmen.root.children.length===0);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

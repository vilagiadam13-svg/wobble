import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4713');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,seed] of [['timber',false,167],['grid',true,42]]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(({arena,seed})=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:String((seed-2654435761)>>>0),ffa:true,'render-quality':'50','remove-corpses':false})),{arena,seed});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  const action=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await action('#audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active);
  for(const [team,dz,yaw] of [['red',-2,0],['blue',2,Math.PI]]){
   await action('#team-'+team);await action('#add-footman');
   await page.evaluate(({arena,dz,yaw})=>{const a=window.__audit,z=(arena==='timber'?-5:0)+dz;a.place({x:0,y:a.lab.groundHeight(0,z),z},yaw);},{arena,dz,yaw});
  }
  await page.evaluate(async()=>{
   const {view,lab,audio,match}=window.__audit,m=match(),{solvedSwordMotion}=await import('/src/sword-motion-audio.ts');
   const {recordings}=await import('/src/recorded-audio.ts');
   if(lab.footmanWeapons.size!==2)throw Error('real duel setup');
   const banks=[...new Set(recordings.whoosh.map(x=>x.bank))];
   window.__audit.ready=()=>banks.some(x=>audio.fixed.ready(x));
   view.camera.position.set(1.7,3.8,lab.arena==='timber'?.3:5.5);view.controls.target.set(0,1.1,lab.arena==='timber'?-5:0);
   view.controls.update();audio.listener(view.camera.position,view.controls.target);
   const report={motion:[],generic:[],impacts:[],states:[]};window.__audit.report=report;
   const move=audio.swordMotion.bind(audio),play=audio.play.bind(audio),get=audio.option.bind(audio);
   let fromMotion=false,selected=null;
   audio.option=(...args)=>{const entry=get(...args);if(entry)selected=entry.take;return entry;};
   audio.play=(cue,gain,...args)=>{
    const actual=play(cue,gain,...args);
    if(cue==='whoosh'&&!fromMotion)report.generic.push({tick:lab.simulationTick,actual});
    if(['knight-parry','shield','steel'].includes(cue)&&actual)report.impacts.push({cue,tick:lab.simulationTick});
    return actual;
   };
   audio.swordMotion=(point,speed)=>{
    const w=[...lab.footmanWeapons].find(([,w])=>{
     const x=solvedSwordMotion(w.sword.previous,w.sword.current);
     return x&&w.sword.committedEdge&&x.speed===speed&&w.sword.joint&&x.point.x===point.x&&x.point.y===point.y&&x.point.z===point.z;
    });
    if(!w)throw Error('positional swish needs the actual solved blade');
    fromMotion=true;selected=null;
    try{
     const heard=move(point,speed);
     report.motion.push({who:w[0],serial:m.fighters[w[0]].serial,speed,point,take:selected?.id,heard,tick:lab.simulationTick});
     return heard;
    }finally{fromMotion=false;}
   };
  });
  await page.waitForFunction(()=>window.__audit.ready());
  for(let i=0;i<34;i++){
   await page.evaluate(()=>{const a=window.__audit;for(let n=0;n<12;n++)a.clock.singleStep(a.step);});
   if(await page.evaluate(()=>window.__audit.report.motion.filter(x=>x.heard).length>=2))break;
   // Real Web Audio time must advance for the normal shared voice budget.
   await page.waitForTimeout(38);
  }
  const warm=await page.evaluate(()=>{const a=window.__audit;return {...a.report,parries:a.match().knightParries,repairs:a.lab.integrityRepairs};});
  const played=warm.motion.filter(e=>e.heard);
  assert.ok(played.length>=2&&played.every(x=>x.speed>=2.64&&x.take?.startsWith('whoosh-')),JSON.stringify(warm));
  assert.equal(new Set(warm.motion.map(x=>x.who+':'+x.serial)).size,warm.motion.length);
  assert.equal(warm.repairs,0);
  const before=warm.motion.length;await action('#audio-toggle');
  const muted=await page.evaluate(()=>{
   const {clock,step,lab,match,report,audio}=window.__audit,m=match();
   let mark=null;
   for(let n=0;n<480;n++){
    clock.singleStep(step);
    const active=[...lab.footmanWeapons].find(([i,w])=>w.sword.committedEdge&&w.sword.lastAudibleMove===m.fighters[i].serial&&m.fighters[i].striking&&
     !report.motion.some(x=>x.who===i&&x.serial===m.fighters[i].serial));
    if(active){mark={who:active[0],serial:m.fighters[active[0]].serial};break;}
   }
   return {mark,delivered:report.motion.length,active:audio.active};
  });
  assert.equal(muted.active,false);assert.equal(muted.delivered,before);assert.ok(muted.mark);
  await action('#audio-toggle');await page.waitForFunction(()=>window.__audit.audio.active);
  const after=await page.evaluate(mark=>{
   const {clock,step,report}=window.__audit;
   for(let n=0;n<145;n++)clock.singleStep(step);
   return report.motion.some(x=>x.who===mark.who&&x.serial===mark.serial);
  },muted.mark);
  assert.equal(after,false,'a move already in progress while muted never replays');
  console.log('SWORD_MOTION_FOLEY_BROWSER',JSON.stringify({arena,touch,played,motion:warm.motion.length,parries:warm.parries,repairs:warm.repairs,muted,after}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

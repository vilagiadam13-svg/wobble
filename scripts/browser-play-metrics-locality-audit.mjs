import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4640'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4641')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,debug] of [['timber',false,false],['grid',true,false],['grid',false,true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,metrics,frames,reset,loadBattlePreset,planCrowdTrial,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html'+(debug?'?debug=1':''),url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(arena=>{
    const {lab,clock,step,metrics,frames,loadBattlePreset,planCrowdTrial,reset,match}=window.__audit;
    const inp=id=>document.querySelector('#'+id);clock.advance=()=>0;
    inp('arena').value=arena;inp('randomize').checked=false;inp('seed').value='42';inp('ffa').checked=true;
    reset(true);clock.setPaused(true);
    const plan=planCrowdTrial(lab);
    if(!plan||!loadBattlePreset(plan,'crowd-trial-note','Audit roster loaded'))throw Error('missing legal preset positions');
    for(let i=0;i<220;i++)clock.singleStep(step);
    frames.length=0;frames.push(16.667);
    const bodies=lab.parts.length;
    const proto=Object.getPrototypeOf(lab.parts[0].body),sleep=proto.isSleeping,tick=lab.simulationTick;
    let reads=0;
    proto.isSleeping=function(...args){reads++;return sleep.apply(this,args);};
    let hiddenWrites=0;
    const observer=new MutationObserver(()=>{});
    for(const id of ['balance-state','balance-tilt','physics','awake','simtime','ticks','joints','gap','peak','arena-status'])
     observer.observe(inp(id),{childList:true});
    try{
     for(let i=0;i<48;i++)metrics();
     hiddenWrites=observer.takeRecords().length;
    }finally{proto.isSleeping=sleep;observer.disconnect();}
    const texts=ids=>Object.fromEntries(ids.map(id=>[id,inp(id).textContent]));
    return {reads,bodies,hiddenWrites,tick,afterTick:lab.simulationTick,hits:match().hits,repair:lab.integrityRepairs,
      play:texts(['play-fps','fight-status','red-count','blue-count','dummy-count','status']),
      debug:texts(['fps','balance-state','awake','bodies','simtime','ticks','joints','gap','peak','arena-status'])};
   },arena);
   assert.ok(result.bodies>200&&result.hits>0&&result.tick===220&&result.afterTick===result.tick,JSON.stringify(result));
   assert.equal(result.reads,version&&!debug?0:48*result.bodies);
   if(!version)assert.equal(result.hiddenWrites,48*10);
   else if(!debug)assert.equal(result.hiddenWrites,0); // debug may deduplicate identical label writes
   pair.push(result);
   console.log('PLAY_METRICS_LOCALITY_BROWSER_OK',JSON.stringify({arena,touch,debugMode:debug,version,...result}));
   await page.close();
  }
  assert.deepEqual(pair[0].play,pair[1].play);
  assert.equal(pair[0].hits,pair[1].hits);
  assert.equal(pair[0].repair,pair[1].repair);
  if(debug)assert.deepEqual(pair[0].debug,pair[1].debug);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

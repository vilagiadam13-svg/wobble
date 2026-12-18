import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:40454'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:40455')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 for(const [arena,touch] of [['grid',false],['timber',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',err=>errors.push(String(err)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:'42',ffa:true,'render-quality':'50','physical-damage':true,'remove-corpses':true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__crossfire={lab,view,step,place:addCatalogFighter,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   assert.equal(await page.locator('#arena').inputValue(),arena);
   const report=await page.evaluate(async ({arena,fixtureText})=>{
    const {knightCrossfireWaves,knightCrossfireLineup,makeSecondaryGuardObserver}=await import(URL.createObjectURL(new Blob([fixtureText],{type:'text/javascript'})));
    const {evaluatePlacement}=await import('/src/sandbox-catalog.ts');
    const {lab,view,step,place,match}=window.__crossfire,m=match();
    if(lab.dummyCount!==0)throw Error('empty lab needed');
    for(const a of knightCrossfireLineup(arena)){
     const {point}=evaluatePlacement(lab,a.kind,{x:a.x,y:lab.groundHeight(a.x,a.z),z:a.z},a.yaw);
     if(!point||place(a.kind,point,a.yaw,a.team,a.seed)===null)throw Error('exact production catalog placement failed');
    }
    lab.collapse();
    const observer=makeSecondaryGuardObserver(lab,m),before=m.beforeStep.bind(m),after=m.afterStep.bind(m);
    m.beforeStep=(...args)=>{before(...args);observer.before();};
    m.afterStep=(...args)=>{after(...args);observer.after();};
    for(let n=0;n<knightCrossfireWaves[arena].cap&&!m.finished;n++)step();
    view.sync(lab,1,null);view.render(performance.now());
    return {...observer.report(),draws:view.renderer.info.render.calls};
   },{arena,fixtureText:await (await import('node:fs/promises')).readFile(new URL('./knight-secondary-fixture.mjs',import.meta.url),'utf8')});
   assert.ok(report.repairs===0&&report.active>0&&report.hits>0&&report.peakGrip<.12&&report.draws>0,JSON.stringify(report));
   console.log('KNIGHT_SECONDARY_BROWSER',JSON.stringify({arena,touch,version,...report}));
   pair.push(report);await page.close();
  }
  assert.equal(pair[0].parries.length,0);
  assert.ok(pair[1].parries.some(p=>p.attacker!==p.nearest&&p.actual&&p.cue===1),JSON.stringify(pair));
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}

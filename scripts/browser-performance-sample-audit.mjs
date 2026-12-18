import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4627');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [touch,arena] of [[false,'grid'],[true,'timber']]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=sel=>touch?page.locator(sel).tap():page.locator(sel).click();
  await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,match:()=>match}; '+anchor)});
  });
  const boot=async debug=>{
   await page.goto(new URL('/ragdoll.html'+(debug?'?debug=1':''),origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  };
  await boot(false);assert.equal(await page.locator('#perf-sample').isVisible(),false);
  await boot(true);await click('#crowd-trial');
  assert.equal(await page.evaluate(()=>window.__audit.lab.dummyCount),16);
  await click('#perf-sample');assert.match(await page.locator('#perf-sample-note').textContent(),/Press Run first/);
  await click('#pause');
  await page.waitForFunction(()=>window.__audit.clock.ticks>=30,null,{timeout:45000});
  await click('#perf-sample');
  assert.match(await page.locator('#perf-sample-note').textContent(),/Sampling for 10 seconds/);
  await page.waitForFunction(()=>/s sampled/.test(document.querySelector('#perf-sample-note').textContent),null,{timeout:30000});
  const result=await page.locator('#perf-sample-note').textContent();
  const match=result.match(/([\d.]+) FPS average · ([\d.]+) ms slow frame · ([\d.]+) ms slow tick · ([\d.]+) s simulated · ([\d.]+) s skipped · ([\d.]+) s sampled/);
  assert.ok(match,result);
  const [fps,p95Frame,p95Tick,sim,skipped,wall]=match.slice(1).map(Number);
  assert.ok(fps>0&&p95Frame>0&&p95Tick>0&&sim>0&&skipped>=0&&wall>=10,result);
  assert.ok(Math.abs(sim+skipped-wall)<.1,'same fixed clock accounting: '+result);
  assert.ok(result.includes(arena+' · 50% resolution')&&result.includes('× speed')&&result.includes(' active'));
  assert.ok(await page.evaluate(()=>window.__audit.match().hits>0),'sample should run in a real fight');
  await click('#perf-sample');await page.selectOption('#render-quality','75');
  await page.waitForFunction(()=>/Sample stopped/.test(document.querySelector('#perf-sample-note').textContent));
  await click('#perf-sample');await click('#perf-sample');
  assert.match(await page.locator('#perf-sample-note').textContent(),/Sample cancelled/);
  await click('#perf-sample');await click('#reset');
  assert.match(await page.locator('#perf-sample-note').textContent(),/Sample stopped when the arena reset/);
  const integrity=await page.evaluate(()=>({repairs:window.__audit.lab.integrityRepairs,count:window.__audit.lab.dummyCount}));
  assert.deepEqual(integrity,{repairs:0,count:0});
  console.log('PERFORMANCE_SAMPLE_BROWSER',JSON.stringify({touch,arena,fps,p95Frame,p95Tick,sim,skipped,wall,visibleOnly:true,cancelOnSettings:true,resetClears:true}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

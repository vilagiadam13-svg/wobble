// Exercises the ordinary built playtest, not the debug entry point.
import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir} from 'node:fs/promises';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4794');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
await mkdir('audit-results',{recursive:true});
try {
 for(const touch of [false,true]){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  const errors=[];const failed=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('response',r=>{if(r.status()>=400&&/\.js$|\.wav$|\.mp3$|\.wasm$/.test(new URL(r.url()).pathname))failed.push([r.status(),new URL(r.url()).pathname]);});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  const canvas=p.locator('#viewport canvas');
  await p.goto(new URL('/ragdoll.html',url).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('playable')),true);
  assert.equal(await p.locator('#pause').isVisible(),false);
  assert.equal(await p.locator('#audio-toggle').getAttribute('aria-pressed'),'false');
  await p.selectOption('#arena','timber');await p.selectOption('#render-quality','50');await p.selectOption('#blood-level','off');
  const pref=await p.locator('#arena').inputValue();
  const audio=await p.locator('#audio-toggle').getAttribute('aria-pressed');
  await press('#quick-battle');
  await p.waitForFunction(()=>Number(document.querySelector('#red-count').textContent)===3&&Number(document.querySelector('#blue-count').textContent)===3);
  assert.equal(await p.locator('#quick-battle').isDisabled(),true);
  await press('#frame-fighters');
  await p.waitForFunction(()=>/\b[1-9]\d* hits\b/.test(document.querySelector('#fight-status').textContent),{},{timeout:85000});
  const combat=await p.locator('#fight-status').textContent();
  await canvas.screenshot({path:'audit-results/timber-first-session-'+(touch?'touch':'desktop')+'.png',timeout:30000});
  await press('#reset');
  await p.waitForFunction(()=>Number(document.querySelector('#red-count').textContent)===0&&Number(document.querySelector('#blue-count').textContent)===0);
  assert.equal(await p.locator('#quick-battle').isEnabled(),true);
  await press('#release-log-trap');
  await p.waitForFunction(()=>/released|unlatched|already|rolling/i.test(document.querySelector('#log-trap-status').textContent),{},{timeout:16000});
  const trap=await p.locator('#log-trap-status').textContent();
  await p.reload();
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await p.locator('#arena').inputValue(),pref);
  assert.equal(await p.locator('#render-quality').inputValue(),'50');
  assert.equal(await p.locator('#blood-level').inputValue(),'off');
  assert.equal(await p.locator('#audio-toggle').getAttribute('aria-pressed'),audio);
  await press('#add-dummy');
  assert.equal(await p.locator('#add-dummy').getAttribute('aria-pressed'),'true');
  await canvas.scrollIntoViewIfNeeded();
  const bbox=await canvas.boundingBox();
  assert.ok(bbox&&bbox.height>=225);
  const receipts=[];
  for(const [u,v] of [[.5,.64],[.41,.63],[.62,.65],[.46,.72],[.53,.81]]){
   const x=bbox.x+bbox.width*u,y=bbox.y+bbox.height*v;
   if(touch)await p.touchscreen.tap(x,y);
   else{await p.mouse.move(x,y);await p.keyboard.press('KeyF');}
   await p.waitForTimeout(140);
   receipts.push(await p.locator('#placement-status').textContent());
   if(Number(await p.locator('#red-count').textContent())>0)break;
  }
  assert.equal(Number(await p.locator('#red-count').textContent()),1,JSON.stringify({touch,receipts}));
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  const report={touch,combat,trap,settings:await p.locator('#render-quality').inputValue(),placed:Number(await p.locator('#red-count').textContent()),version:await p.locator('.version').textContent()};
  results.push(report);
  console.log('TIMBER_FIRST_SESSION',JSON.stringify(report));
  await p.close();
 }
 assert.equal(results.length,2);
}finally{await browser.close();}

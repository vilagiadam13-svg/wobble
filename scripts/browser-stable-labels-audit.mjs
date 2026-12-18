import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4647'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4648')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,controls,metrics,frames}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html'+(touch?'':'?debug=1'),url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const result=await page.evaluate(()=>{
    const {clock,controls,metrics,frames}=window.__audit;
    clock.advance=()=>0;frames.length=0;frames.push(16.667);controls();metrics();
    const ids=['status','fight-status','red-count','blue-count','dummy-count','play-fps'];
    const read=()=>Object.fromEntries(ids.map(id=>[id,document.getElementById(id).textContent]));
    const observer=new MutationObserver(()=>{});
    for(const id of ids)observer.observe(document.getElementById(id),{childList:true});
    const baseline=read();
    for(let i=0;i<32;i++){controls();metrics();}
    const repeated=observer.takeRecords().length;
    return {baseline,after:read(),repeated};
   });
   assert.deepEqual(result.after,result.baseline);
   assert.ok(result.baseline['play-fps']==='60');
   assert.equal(result.repeated,version?0:256,JSON.stringify(result));
   if(!touch){
    await page.locator('#pause').click();
    assert.equal(await page.locator('#status').textContent(),'Running');
    await page.locator('#pause').click();
    assert.equal(await page.locator('#status').textContent(),'Paused');
    await page.locator('#crowd-trial').click();
    assert.match(await page.locator('#dummy-count').textContent(),/^16 /);
    await page.locator('#reset').click();
   }else{
    await page.locator('#quick-battle').tap();
    assert.match(await page.locator('#dummy-count').textContent(),/^6 /);
    await page.locator('#reset').tap();
   }
   assert.match(await page.locator('#dummy-count').textContent(),/^0 /);
   console.log('STABLE_LABEL_BROWSER_OK',JSON.stringify({touch,version,...result}));
   pair.push(result);await page.close();
  }
  assert.deepEqual(pair[0].baseline,pair[1].baseline);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

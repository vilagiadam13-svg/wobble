import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  const loaded=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(/\/assets\/rapier-engine-[\w-]+\.js$/.test(r.url()))loaded.push({file:new URL(r.url()).pathname,status:r.status()});});
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(await page.locator('#arena').inputValue()!=='grid')await page.selectOption('#arena','grid');
  await page.locator('#quick-battle').click();
  await page.waitForFunction(()=>Number(document.querySelector('#red-count').textContent)===3&&Number(document.querySelector('#blue-count').textContent)===3);
  await page.waitForFunction(()=>/\b[1-9]\d* hits\b/.test(document.querySelector('#fight-status').textContent),{},{timeout:55000});
  const data={touch,loaded,status:await page.locator('#fight-status').textContent(),version:await page.locator('.version').textContent()};
  assert.equal(loaded.length,1);assert.equal(loaded[0].status,200);assert.deepEqual(errors,[]);
  console.log('BUILT_PHYSICS_CACHE_BROWSER',JSON.stringify(data));
  await page.close();
 }
}finally{await browser.close();}

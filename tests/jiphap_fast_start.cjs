// 집합건물 앱 빠른 시작 검증(2026-12-05) — 화면 코드 번역 결과를 IndexedDB('arap-jsx-cache')에 기억해 두 번째부터는 번역 없이 연다
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_fast_start.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:900}});const errors=[];
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    await ctx.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');});
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(60000);
    const boot=()=>p.evaluate(()=>window.__arapBoot);
    const ready=async()=>{await p.locator('#root .jr-rail').waitFor();await p.waitForFunction(()=>!!window.__arapBoot);};
    await p.goto(base+'/s3r86w8a.html');await ready();
    let b=await boot();assert.equal(b.blocks,2);assert.equal(b.compiled,2,'처음엔 두 블록 다 번역');
    assert.equal(await p.locator('#arap-boot').count(),0,'준비 안내는 끝나면 사라짐');
    await p.waitForTimeout(1500);   // 기억 장치에 다 적힐 때까지
    await p.goto(base+'/s3r86w8a.html');await ready();
    b=await boot();assert.equal(b.compiled,0,'두 번째부터는 번역 없이');
    assert.equal(await p.locator('#root .jr-rail').count(),1,'단일 호수 화면 한 번만 그림');
    await p.goto(base+'/s3r86w8a.html?mode=multi');await p.locator('#root-multi .jr-rail').waitFor();
    assert.equal((await boot()).compiled,0);
    // 기억해 둔 번역본이 지금 코드와 다르면(앱 업데이트) 다시 번역
    await p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('arap-jsx-cache');q.onsuccess=()=>{const t=q.result.transaction('c','readwrite');t.objectStore('c').put({key:'old',code:'window.__stale=1;'},'s3r86w8a:1');t.oncomplete=()=>{q.result.close();res();};};}));
    await p.goto(base+'/s3r86w8a.html?mode=multi');await p.locator('#root-multi .jr-rail').waitFor();await p.waitForFunction(()=>!!window.__arapBoot);
    assert.equal((await boot()).compiled,1,'바뀐 블록만 다시 번역');assert.equal(await p.evaluate(()=>window.__stale),undefined,'옛 번역본은 실행 안 함');
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

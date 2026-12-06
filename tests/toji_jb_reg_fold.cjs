// 토건 시점수정 지역 목록 접기(2026-11-30) — 버튼으로 접기/펼치기, 접어도 선택 표시·계산 그대로, 새로고침해도 기억.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_jb_reg_fold.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1400}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    const open=async()=>{await page.waitForFunction(()=>window.ARAP_JIBYUN_DATA&&window.jbRegFold);
      await page.evaluate(()=>{['base_gongsi','base_gijun','jb_region','jb_use'].forEach((k,i)=>document.getElementById(k).value=['2026.01.01','2026.05.22','전북 군산시','녹지지역'][i]);showTab('gongsi');});
      await page.locator('#btnJb').click();await page.waitForFunction(()=>/완료/.test(document.getElementById('jbStatus').textContent));};
    await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});await open();
    const box=page.locator('#jbRegBox'),btn=page.locator('#jbRegFold');
    assert(await box.isVisible(),'처음엔 펼침');assert.equal(await btn.textContent(),'▲ 지역 목록 접기');
    await btn.click();
    assert.equal(await box.isVisible(),false,'접힘');assert.equal(await page.locator('#jbRegQ').isVisible(),false,'검색칸도 숨김');
    assert.match(await page.locator('#jbRegSel').textContent(),/전북 > 군산시/,'선택 표시는 남음');
    assert.equal(await btn.textContent(),'▼ 지역 목록 펼치기');
    if(process.env.SHOT)await page.locator('#gsJbCard').screenshot({path:process.env.SHOT});
    // 새로고침해도 접힌 채
    await page.reload({waitUntil:'domcontentloaded'});await open();
    assert.equal(await box.isVisible(),false,'새로고침 기억');
    assert(await page.locator('#jb_factor').inputValue(),'접혀도 계산은 됨');
    await btn.click();assert(await box.isVisible(),'다시 펼침');
    assert.equal(await page.evaluate(()=>localStorage.getItem('tojigeonmul-jb-reg-fold')),null);
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

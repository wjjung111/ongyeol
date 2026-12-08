// 입주권 금액 칸 천 단위 콤마 — 치는 동안 커서가 끝으로 튀지 않게(arap_comma.js, 2026-12-02 사용자 「집합건물·입주권에도」)
//   종전자산평가액(KvIn comma): 가운데에 숫자 넣어도 커서 자리 유지, 콤마 뒤 Backspace는 앞 숫자, 추정비례율(소수)엔 안 붙음
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/ipj_comma.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(url)?r.continue():r.abort();});
    await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
    await page.goto(url+'/입주권.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('text=3. 서류 · 청구서',{timeout:60000});
    const box=page.getByLabel('종전자산평가액',{exact:true});
    if(!(await box.isVisible().catch(()=>false))){for(const t of ['② 사업개요','② 사업 개요','②']){const b=page.getByText(t).first();if(await b.count()){await b.click().catch(()=>{});if(await box.isVisible().catch(()=>false))break;}}}
    await box.click();await box.press('Control+a');await box.press('Backspace');await box.type('913624810');
    assert.equal(await box.inputValue(),'913,624,810');
    await box.evaluate(e=>e.setSelectionRange(1,1));await page.keyboard.type('5');
    assert.equal(await box.inputValue(),'9,513,624,810');
    assert.equal(await box.evaluate(e=>e.selectionStart),3,'커서 자리 유지(9,5|13…)');
    await box.evaluate(e=>e.setSelectionRange(2,2));await page.keyboard.press('Backspace');
    assert.equal(await box.inputValue(),'513,624,810','콤마 뒤 Backspace = 앞 숫자');
    const birye=page.getByLabel('추정비례율',{exact:true});
    assert.equal(await birye.getAttribute('data-comma'),null,'비례율엔 안 붙음');
    assert.deepEqual(errors,[]);console.log('✅ ipj_comma 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

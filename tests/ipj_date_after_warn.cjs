// 입주권 — 기준시점(작성일자) 이후 거래사례·평가전례 경고(집건 dateAfterWarn과 같게, 2026-12-08)
//  줄 빨간 바탕 · 날짜 옆 ⚠️ · 표 위 빨간 띠 · 제목 줄 「기준시점 이후 n건」 · 선정 사례면 3탭 내려받기 전 확인에 걸림
// node tests/ipj_date_after_warn.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
  await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return u.startsWith(url)?r.continue():r.abort();});
  await page.addInitScript(()=>{try{if(!sessionStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('arap-user-name','wdw');sessionStorage.setItem('seeded','1');}}catch(e){}});
  try{
    await page.goto(url+'/입주권.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('text=3. 서류 · 청구서',{timeout:60000});
    await page.click('text=2. 사례 · 가격산출');
    const tbl=page.locator('table:has(td.sel-chk)'),rows=tbl.locator('tbody tr');
    assert.equal(await page.locator('.ipj-late-bar').count(),0,'처음엔 경고 없음(샘플 사례는 기준시점 이전)');
    // 선정된 첫 사례(㉠)의 거래시점을 기준시점 뒤로
    const td=rows.nth(0).locator('td').nth(11).locator('input');const orig=await td.inputValue();
    await td.fill('2099-01-05');await page.waitForTimeout(200);
    const bar=page.locator('.ipj-late-bar').first();assert.ok(await bar.isVisible(),'표 위 빨간 띠');assert.match(await bar.innerText(),/이후 거래사례 1건/);
    assert.equal(await rows.nth(0).evaluate(r=>getComputedStyle(r).backgroundColor),'rgb(254, 226, 226)','줄 빨간 바탕');
    assert.equal(await rows.nth(0).locator('.ipj-late').count(),1,'날짜 옆 ⚠️');assert.match(await rows.nth(0).locator('.ipj-late').getAttribute('title'),/기준시점\(.+\) 이후/);
    assert.equal(await rows.nth(1).locator('.ipj-late').count(),0,'다른 줄은 그대로');
    assert.ok(await page.locator('.s3-card b',{hasText:'기준시점 이후 1건'}).isVisible(),'제목 줄 개수');
    // 3탭: 내려받기 전 확인에 걸림
    await page.click('text=3. 서류 · 청구서');
    const pf=page.locator('.pf-list');assert.match(await pf.innerText(),/선정 사례 거래시점[\s\S]*2099-01-05 — 기준시점 이후/);
    // 되돌리면 경고 사라짐
    await page.click('text=2. 사례 · 가격산출');await td.fill(orig);await page.waitForTimeout(200);
    assert.equal(await page.locator('.ipj-late-bar').count(),0,'되돌리면 경고 없음');
    // 평가전례: 기준시점 이후
    await page.locator('.kapa-paste').evaluate(el=>{const dt=new DataTransfer();
      dt.setData('text','평가목적\t소재지\t지번\t건물명\t동층호\t전용면적\t평가액/면적\t평가액(개별)\t기준시점\n일반거래\t서울특별시 서초구 방배동\t3283\t방배그랑자이\t106 18 1801\t59.96\t47,000,000\t2,818,120,000\t2099-03-02\n');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
    await page.waitForSelector('.ipj-late-bar');assert.match(await page.locator('.ipj-late-bar').innerText(),/이후 평가전례 1건/);
    assert.equal(await page.locator('.s3-card table').last().locator('.ipj-late').count(),1,'전례 날짜 옆 ⚠️');
    assert.deepEqual(errors,[]);console.log('PASS ipj_date_after_warn');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

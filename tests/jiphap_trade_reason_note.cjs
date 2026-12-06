// 집합건물(단일 호수) ③ 거래사례 표 위 「의견서 선정 이유」 미리 보기(2026-12-06 사용자 요청)
//  · 선정 사례가 기준시점에서 3년을 넘으면 초과 문장 + 주황 안내, 이내면 「비교적 최근의 거래사례로서,」, 선정이 없으면 안 보임
// node tests/jiphap_trade_reason_note.cjs   (SHOT=파일경로 주면 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const TSV=['소재지\t지번\t기타주소\t거래시점\t전용면적\t물건금액\t단가\t사용승인일자',
  '잠실동\t35-2\t트리지움 상가동 158호\t2020.11.03\t40.05\t1,250,000,000\t31,210,986\t2007-08-24',
  '잠실동\t35-2\t트리지움 상가동 154호\t2026.04.16\t30.78\t900,000,000\t29,239,766\t2007-08-24'].join('\n');
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    await page.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode','single');sessionStorage.setItem('arap-jiphap-mode','single');});
    await page.goto(base+'/s3r86w8a.html');
    const scope=page.locator('#root');
    await scope.getByText('2. 사례 · 가격산출',{exact:true}).waitFor({timeout:60000});
    await scope.locator('input[placeholder^="20260310"]').first().fill('20261231');   // 기준시점
    await scope.getByText('2. 사례 · 가격산출',{exact:true}).click();
    await scope.locator('textarea[placeholder^="카이스에서 복사"]').first().evaluate((ta,t)=>{const dt=new DataTransfer();dt.setData('text/plain',t);ta.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));},TSV);
    const table=scope.locator('table',{has:page.locator('th',{hasText:'거래시점'})}).first();
    await table.locator('tbody tr').nth(1).waitFor();
    const note=scope.locator('[data-trade-reason]');
    assert.equal(await note.count(),0,'선정 전에는 안 보임');
    // 「선정」 칸 = 행의 세 번째 칸
    const pick=i=>table.locator('tbody tr').nth(i).locator('td').nth(2).locator('input,button,span,div').first();
    await pick(0).click();
    await note.waitFor();
    assert.equal(await note.getAttribute('data-trade-reason'),'old');
    let t=await note.innerText();
    assert.ok(t.includes('기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한 거래사례이나,')&&t.includes('3년을 넘어'),t);
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
    await pick(0).click();await pick(1).click();
    await page.waitForFunction(()=>{const e=document.querySelector('#root [data-trade-reason]');return e&&e.getAttribute('data-trade-reason')==='recent';});
    t=await note.innerText();assert.ok(t.includes('비교적 최근의 거래사례로서,')&&!t.includes('초과'),t);
    assert.deepEqual(errors,[]);
    console.log('jiphap_trade_reason_note OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

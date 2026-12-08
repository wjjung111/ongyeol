// 토건 「개별요인비교」 카드 아래 지대별 개별요인 비교항목 참고표(표준지공시지가 조사·평가 기준 별표 1~6, arap_fac_std.js) 검증
// - 접힌 상자, 펼치면 카드 지대 선택을 따라 표(상업 → 주택 바꾸면 주택)
// - 농경지대 = 별표 4(전)·5(답) 한 표, 다른 줄(획지 첫 항목)만 전/답 나눠 적음
// - 단추 5개로 다른 지대 보기, 조건 칸 세로 병합(rowspan), 별표 원문 항목 들어 있음
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_fac_std.cjs [캡처폴더]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),shot=process.argv[2];
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapFacStd&&window.ArapTojiDocuments);
    // 데이터: 별표 1~6, 지대 5개(전·답 묶음)
    const names=await page.evaluate(()=>ArapFacStd.data.map(d=>d.name+':'+d.src));
    assert.deepEqual(names,['상업지대:별표 1','주택지대:별표 2','공업지대:별표 3','농경지대:별표 4·5','임야지대:별표 6']);
    await page.evaluate(()=>showTab('gongsi'));
    assert.equal(await page.evaluate(()=>document.getElementById('facStdWrap').open),false,'처음엔 접힘');
    await page.click('#facStdWrap>summary');await page.waitForFunction(()=>document.querySelector('#facStdBox .fstd-tabs'));   // ontoggle은 다음 틱에 그림
    const tbl=()=>page.evaluate(()=>({sel:document.querySelector('#facStdBox .fstd-tabs .btn:not(.gh)').textContent,
      conds:[...document.querySelectorAll('#facStdBox .fstd-c')].map(e=>e.textContent+'/'+e.rowSpan),txt:document.getElementById('facStdBox').textContent}));
    let t=await tbl();
    assert.equal(t.sel,'상업지대');
    assert.deepEqual(t.conds,['가로조건/1','접근조건/1','환경조건/3','획지조건/3','행정적조건/1','기타조건/1']);
    assert.ok(t.txt.includes('고객의 유동성과의 적합성')&&t.txt.includes('삼각지, 자루형획지, 맹지')&&t.txt.includes('[별표 1]'));
    if(shot)await page.locator('#gsFacCard').screenshot({path:path.join(shot,'toji_fac_std.png')});
    // 카드 지대 바꾸면 따라감
    await page.selectOption('#g_daegu','주택지대');
    t=await tbl();assert.equal(t.sel,'주택지대');assert.ok(t.txt.includes('공공 및 편익시설과의 접근성')&&t.txt.includes('[별표 2]'));
    await page.selectOption('#g_daegu','농경지대');
    t=await tbl();assert.equal(t.sel,'농경지대');assert.ok(t.txt.includes('재해의 위험성')&&t.txt.includes('[별표 4·5] 농경지대(전·답 지대)'));
    assert.ok(t.txt.includes('면적, 경사 등(전) / 면적 등(답)')&&t.txt.includes('전: 면적, 경사도, 경사의 방향 / 답: 면적, 경사'),'전·답 다른 줄');
    assert.deepEqual(t.conds,['접근조건/1','자연조건/4','획지조건/2','행정적조건/1','기타조건/1']);
    if(shot)await page.locator('#facStdWrap').screenshot({path:path.join(shot,'toji_fac_std_nong.png')});
    // 단추로 다른 지대
    await page.click('#facStdBox .fstd-tabs button[data-n="임야지대"]');
    t=await tbl();assert.equal(t.sel,'임야지대');assert.deepEqual(t.conds,['접근조건/1','자연조건/3','행정적조건/1','기타조건/1']);
    await page.click('#facStdBox .fstd-tabs button[data-n="공업지대"]');
    t=await tbl();assert.ok(t.txt.includes('철도전용인입선')&&t.txt.includes('[별표 3]'));
    if(shot)await page.locator('#facStdWrap').screenshot({path:path.join(shot,'toji_fac_std_gong.png')});
    assert.deepEqual(errors,[]);
    console.log('toji_fac_std OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

// 토지건물 메모장 = 본문 맨 위 가로 띠(2026-12-06, 집합건물과 같은 모양) 검증
// - 켤 때 접힘(한 줄: 「📝 메모 ▼」·개수·최근 글), 펼치면 왼쪽 입력칸 + 오른쪽 메모 카드 가로 배열
// - 오른쪽 세로 칸·너비 손잡이 없음(본문이 화면 오른쪽 끝까지), 메모가 요약 띠보다 위
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_memo_top.cjs [캡처폴더]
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
    const ctx=await browser.newContext({viewport:{width:1500,height:900}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiDocuments);
    // 켤 때 접힘 + 한 줄 띠
    assert.ok(await page.evaluate(()=>document.getElementById('memoPanel').classList.contains('collapsed')),'켤 때 접힘');
    assert.equal(await page.textContent('#memoCnt'),'없음');
    // 2026-12-07 화면 틀 통일: 건 관리 바 → 요약 띠(.js-bar), 왼쪽 = 최근 평가서 띠 + 본문 한 칸(오른쪽 칸 없음)
    const g=await page.evaluate(()=>{const m=document.getElementById('memoPanel').getBoundingClientRect(),c=document.querySelector('.js-bar').getBoundingClientRect(),
      t=document.querySelector('.tabs').getBoundingClientRect(),sh=document.getElementById('mainShell'),cols=Array.from(sh.children).filter(e=>getComputedStyle(e).display!=='none').length;
      return {mTop:m.top,mH:m.height,mR:m.right,cTop:c.top,tR:t.right,cols,vw:innerWidth};});
    assert.equal(g.cols,2,'오른쪽 메모 칸이 없어짐(왼쪽 띠 + 본문 2칸)');
    assert.ok(g.mTop<g.cTop,'메모 띠가 요약 띠보다 위');
    assert.ok(g.mH<40,'접으면 한 줄 높이: '+g.mH);
    assert.ok(g.vw-g.tR<30,'본문이 오른쪽 끝까지: '+(g.vw-g.tR));
    assert.equal(await page.$('#memoResize'),null,'너비 손잡이 없음');
    if(shot)await page.screenshot({path:path.join(shot,'toji_memo_collapsed.png'),clip:{x:0,y:0,width:1500,height:300}});
    // 펼치고 메모 셋 추가 → 가로로 줄지음
    await page.click('#memoPanel .memo-open');
    assert.ok(!(await page.evaluate(()=>document.getElementById('memoPanel').classList.contains('collapsed'))),'펼침');
    for(const t of ['첫 메모','둘째 메모\n두 줄','셋째 메모']){await page.fill('#memoInput',t);await page.click('#memoPanel .memo-in .btn');}
    const items=await page.$$eval('#memoList .memo-item',els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width};}));
    assert.equal(items.length,3);
    assert.ok(items[0].y===items[1].y&&items[1].y===items[2].y&&items[0].x<items[1].x&&items[1].x<items[2].x,'카드가 가로로');
    assert.ok(Math.abs(items[0].w-220)<1,'카드 폭 220px');
    const inp=await page.evaluate(()=>{const a=document.getElementById('memoInput').getBoundingClientRect(),l=document.getElementById('memoList').getBoundingClientRect();return a.right<=l.left;});
    assert.ok(inp,'입력칸이 카드 목록 왼쪽');
    if(shot)await page.screenshot({path:path.join(shot,'toji_memo_open.png'),clip:{x:0,y:0,width:1500,height:360}});
    // 접으면 개수·최근 글(가장 최근 = 셋째)
    await page.click('#memoPanel .memo-close');
    assert.equal(await page.textContent('#memoCnt'),'3개');
    assert.equal(await page.textContent('#memoLast'),'· 셋째 메모');
    // 지우기
    await page.click('#memoPanel .memo-open');
    await page.click('#memoList .memo-item .mi-del');
    assert.equal(await page.$$eval('#memoList .memo-item',e=>e.length),2);
    assert.deepEqual(errors,[]);
    console.log('toji_memo_top OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

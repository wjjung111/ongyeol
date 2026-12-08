// 토건 거래사례 대장·토지특성 조회 중 표시(2026-12-08 사용자 「위 문구가 잘 안 보여 — 소재지 옆에서 뱅글뱅글」)
// ① 조회 중인 사례: 소재지 칸 옆 도는 원(.loc-spin) + 칸 파란 테두리 깜빡임(td.chk-run) + 아래 「대장·토지특성 조회 중…」
// ② 차례를 기다리는 사례: 회색 원 + 「조회 대기」 ③ 표를 다시 그려도 그대로 ④ 하나 끝나면 바로 ✓, 다음 사례가 도는 원
// ⑤ 실패해도 도는 원이 남지 않음 ⑥ 저장값(TRADES)에 조회 상태가 안 들어감
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_trade_lookup_spin.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderTrade&&window.tradeLookup&&window.chkSetBusy);
    // 조회는 가짜(chkFetch를 바꿔 끼움) — 테스트가 끝내라고 할 때까지 기다림
    await page.evaluate(()=>{
      LANDS=[{소재지:'충청남도 보령시 은현면',지번:'100',지목:'대',면적:'300',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
      TRADES=[{loc:'은현면 선암리 216-4',landA:'322',bldA:'148.33',total:'190000000'},{loc:'은현면 선암리 300',landA:'500',total:'100000000'},{}];
      renderLands();renderTrade();showTab('gongsi');
      window.__q=[];
      window.chkFetch=function(){return new Promise(function(res,rej){window.__q.push({res:res,rej:rej});});};
      window.__done=false;tradeLookup().then(function(){window.__done=true;});});
    const st=()=>page.evaluate(()=>{const tds=[...document.querySelectorAll('#tblTrade .loc-w')].map(w=>w.closest('td'));
      return {cells:tds.map(td=>({spin:!!td.querySelector('.loc-spin'),wait:!!td.querySelector('.loc-spin.wait'),run:td.classList.contains('chk-run'),
        note:(td.querySelector('.chk-busy,.chk-ok,.chk-e')||{}).textContent||''})),
        msgSpin:!!document.querySelector('#pTradeMsg .spin'),msg:document.getElementById('pTradeMsg').textContent,
        anim:(()=>{const s=document.querySelector('#tblTrade .loc-spin');return s?getComputedStyle(s).animationName:'';})(),
        spinNextToInput:(()=>{const s=document.querySelector('#tblTrade .loc-spin');return !!(s&&s.previousElementSibling&&s.previousElementSibling.tagName==='INPUT');})()};});
    await page.waitForFunction(()=>window.__q.length===1);
    let s=await st();console.log('① ②',JSON.stringify(s));
    assert.deepEqual(s.cells.map(c=>[c.spin,c.wait,c.run]),[[true,false,true],[true,true,false],[false,false,false]]);
    assert.match(s.cells[0].note,/조회 중/);assert.match(s.cells[1].note,/조회 대기/);
    assert.ok(s.msgSpin,'위 문구에도 도는 원');assert.match(s.msg,/조회 중… \(1\/2\)/);
    assert.equal(s.anim,'chkSpin','실제로 돈다');assert.ok(s.spinNextToInput,'소재지 입력칸 바로 옆');
    // ③ 표를 다시 그려도 그대로
    await page.evaluate(()=>renderTrade());
    s=await st();assert.deepEqual(s.cells.map(c=>[c.spin,c.wait,c.run]),[[true,false,true],[true,true,false],[false,false,false]],'다시 그려도');
    // ④ 첫 사례 끝 → ✓, 둘째가 조회 중
    await page.evaluate(()=>window.__q[0].res({pnu:'1',addr:'충청남도 보령시 은현면 선암리 216-4',land:{area:'322',jimok:'대',use:'계획관리지역',road:'세로(가)'},
      bld:{strct:'일반철골구조',tot:'148.33',appr:'1997.11.29',purps:'제1종근린생활시설',n:1}}));
    await page.waitForFunction(()=>window.__q.length===2);
    s=await st();console.log('④',JSON.stringify(s.cells));
    assert.deepEqual(s.cells.map(c=>[c.spin,c.wait,c.run]),[[false,false,false],[true,false,true],[false,false,false]]);
    assert.match(s.cells[0].note,/대장/);assert.match(s.msg,/\(2\/2\)/);
    // ⑤ 둘째 실패 → 도는 원 없음, 실패 안내
    await page.evaluate(()=>window.__q[1].rej(new Error('필지를 찾지 못함')));
    await page.waitForFunction(()=>window.__done);
    s=await st();console.log('⑤',JSON.stringify(s));
    assert.ok(s.cells.every(c=>!c.spin&&!c.run),'끝나면 도는 원 없음');assert.ok(!s.msgSpin);
    assert.match(s.cells[1].note,/조회 실패/);
    // ⑥ 저장값에 조회 상태 없음
    const js=await page.evaluate(()=>JSON.stringify(TRADES));
    assert.ok(!/busy|run"|wait"/.test(js),'저장값 깨끗');
    assert.deepEqual(errs,[],errs.join('\n'));
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

// 표준지 행 옮기기 검증 — ▲▼·끌어 놓기로 순서를 바꾸면 A·B·C가 다시 매겨지고, 그 표준지를 쓰던 필지·그 밖의 요인·사례 기억이 따라간다
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_std_move.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  await ctx.route('**/*',r=>{const u=r.request().url();
    if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.moveStd&&window.etcStdIdx);
  await page.evaluate(()=>{
    LANDS=[{소재지:'보동리',지번:'120-64',면적:'2155',stdIdx:0},{소재지:'보동리',지번:'120-65',면적:'219',stdIdx:2}];
    STDS=[{소재지:'보동리',지번:'1',공시지가:'131,000',daegu:'주택지대'},{소재지:'보동리',지번:'2',공시지가:'200,000'},{소재지:'보동리',지번:'산3',공시지가:'56,700',daegu:'임야지대'}];
    TRADES=[{loc:'보동리 9',total:'500000000',landA:'1000',date:'2026.05.18',etcMem:{f:{},std:2},etcMemBy:{0:{f:{e_opinion:'A기억'}},2:{f:{e_opinion:'C기억'}}}},{},{}];
    APPRS=[{},{},{}];ETC={type:'t',idx:-1,std:2};GA={idx:-1};
    document.getElementById('base_gijun').value='2026.12.31';document.getElementById('base_gongsi').value='2026.01.01';
    renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();showTab('gongsi');
  });
  const snap=()=>page.evaluate(()=>({
    stds:STDS.map(S=>S.지번),daegu:STDS.map(S=>S.daegu||''),lands:LANDS.map(L=>STDS[L.stdIdx].지번),
    etc:STDS[ETC.std].지번,mem:STDS[TRADES[0].etcMem.std].지번,
    by:Object.keys(TRADES[0].etcMemBy).map(k=>STDS[k].지번+'='+TRADES[0].etcMemBy[k].f.e_opinion).sort(),
    letters:[...document.querySelectorAll('#stdTbl tr[data-j] td:nth-child(2)')].map(td=>td.textContent)}));
  const s0=await snap();console.log('처음',s0);

  // ① ▲: C(산3)를 한 칸 위로 → A 1, B 산3, C 2
  await page.locator('#stdTbl tr[data-j="2"] .bld-up').click();
  let s=await snap();console.log('① ▲',s);
  assert.deepEqual(s.stds,['1','산3','2']);assert.deepEqual(s.letters,['A','B','C']);
  assert.deepEqual(s.lands,['1','산3']);          // 120-65는 계속 산3 표준지
  assert.equal(s.etc,'산3');assert.equal(s.mem,'산3');
  assert.deepEqual(s.by,['1=A기억','산3=C기억']);
  assert.deepEqual(s.daegu,['주택지대','임야지대','']);   // 표준지별 지대도 따라감

  // ② ▼: 첫 행(1)을 아래로
  await page.locator('#stdTbl tr[data-j="0"] .bld-dn').click();
  s=await snap();console.log('② ▼',s.stds);
  assert.deepEqual(s.stds,['산3','1','2']);assert.deepEqual(s.lands,['1','산3']);

  // ③ 끌기: 마지막(2)을 맨 위로
  const src=page.locator('#stdTbl tr[data-j="2"] .bld-mv'),dst=page.locator('#stdTbl tr[data-j="0"]');
  await src.dragTo(dst,{targetPosition:{x:200,y:3}});
  s=await snap();console.log('③ 끌기',s.stds);
  assert.deepEqual(s.stds,['2','산3','1']);assert.deepEqual(s.lands,['1','산3']);assert.equal(s.etc,'산3');
  // 적용 표준지 드롭다운도 새 글자
  const gr=await page.evaluate(()=>GONGSI_RESULT.rows.map(r=>STDS[r.stdIdx].지번));
  assert.deepEqual(gr,['1','산3']);

  // ④ 지우기: 쓰지 않던 '2'(A)를 지우면 기억 키도 당겨짐
  await page.evaluate(()=>delStd(0));
  s=await snap();console.log('④ 지우기',s);
  assert.deepEqual(s.stds,['산3','1']);assert.deepEqual(s.lands,['1','산3']);assert.deepEqual(s.by,['1=A기억','산3=C기억']);

  await page.locator('#stdTbl').scrollIntoViewIfNeeded();
  await page.locator('#stdTbl').screenshot({path:process.env.SHOT||'/tmp/std_move.png'});
  assert.deepEqual(errs,[],'콘솔 오류: '+errs.join(' | '));
  console.log('OK toji_std_move');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

// 토건 시산가액 표에서 필지별 비교표준지 고르기(2026-11-29) — 본건 필지 → 고른 표준지 → 그 표준지의 그 밖의 요인을 한 줄에서.
// 표준지가 둘 이상이면 공시지가기준법 시산가액 표 「비교표준지」 칸이 드롭다운, 바꾸면 공시지가·개별요인 표·그 밖의 요인(사례 × 표준지 쌍)이 따라가고,
// 그 표준지에 사례 표 「선정」으로 짝지어 둔 사례가 있으면 그 필지의 그 밖의 요인 사례도 그 사례로.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_std_sisan.cjs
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
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1000}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderGaebyeol&&window.etcStdIdx);
    await page.evaluate(()=>{
      LANDS=[{소재지:'쌍봉리',지번:'248-5',면적:'1885',stdIdx:0},{소재지:'쌍봉리',지번:'788-1',면적:'350',stdIdx:0},{소재지:'오곡리',지번:'104-5',면적:'456',stdIdx:0}];
      STDS=[{소재지:'쌍봉리',지번:'245-1',공시지가:'46,500'},{소재지:'쌍봉리',지번:'621',공시지가:'36,600'},{소재지:'오곡리',지번:'104-1',공시지가:'25,600'}];
      TRADES=[{loc:'쌍봉리 1',total:'100000000',landA:'1000',date:'2026.03.18'},{loc:'오곡리 2',total:'50000000',landA:'1000',date:'2026.02.03'},{}];
      APPRS=[{no:'a',loc:'쌍봉리 3',unit:'70,000',base:'2025.05.08'},{},{}];ETC={type:'t',idx:-1};GA={idx:-1};
      document.getElementById('base_gijun').value='2026.05.22';document.getElementById('base_gongsi').value='2026.01.01';
      renderStds();renderLands();renderTrade();renderAppr();syncPick();pickEtc('a',0);calcGongsi();showTab('land');
    });
    // ① 시산가액 표 「비교표준지」 = 필지마다 드롭다운
    const sel=page.locator('#tblSisan select.std-pick[data-std]');
    assert.equal(await sel.count(),3,'필지 3줄 모두 드롭다운');
    await sel.nth(1).selectOption('1');
    let r=await page.evaluate(()=>({std:LANDS.map(L=>L.stdIdx||0),rows:GONGSI_RESULT.rows.map(x=>[x.stdIdx,x.price])}));
    assert.deepEqual(r.std,[0,1,0]);
    assert.deepEqual(r.rows.map(x=>x[0]),[0,1,0]);assert.equal(r.rows[1][1],36600,'필지 2 = 표준지 B 공시지가');
    assert.equal(await page.locator('#tblSisan select.std-pick[data-std]').nth(1).inputValue(),'1','다시 그려도 B');
    assert.equal(await page.locator('#tblGaebyeol_1 select.std-pick[data-std]').inputValue(),'1','개별요인 표도 표준지 B 표로');
    // ② 그 밖의 요인 사례를 필지별로 고정한 뒤, 표준지 C에 사례 #2를 짝지어 두면 → 필지 3을 C로 바꿀 때 사례도 #2로
    await page.evaluate(()=>{setEtcPick(0,'a0');STDS[2].etcCid=caseId(TRADES[1]);calcGongsi();});
    assert.equal(await page.evaluate(()=>LANDS[2].etcPick),await page.evaluate(()=>caseId(APPRS[0])),'고정 = 평가 a');
    await page.locator('#tblSisan select.std-pick[data-std]').nth(2).selectOption('2');
    r=await page.evaluate(()=>({pick:LANDS[2].etcPick,cid:caseId(TRADES[1]),keys:GONGSI_RESULT.rows.map(x=>x.etcKey),price:GONGSI_RESULT.rows[2].price}));
    assert.equal(r.pick,r.cid,'표준지 C의 짝 사례로');assert.deepEqual(r.keys,['a0','a0','t1']);assert.equal(r.price,25600);
    // 짝 사례가 없는 표준지 B로 바꾼 필지 2는 쓰던 사례(평가 a) 그대로 — 사례 a × 표준지 B 쌍
    assert.equal(await page.evaluate(()=>etcRefOf(LANDS[1]).type+etcRefOf(LANDS[1]).idx),'a0');
    // 그 밖의 요인 블록이 표준지별로 펼쳐짐
    assert(await page.evaluate(()=>ETC_MULTI&&ETC_BLOCKS.length>=3),'사례 × 표준지 블록 3개 이상');
    if(process.env.SHOT)await page.locator('#tblSisan').screenshot({path:process.env.SHOT});
    // ③ 표준지 하나만 선택하면 글자(드롭다운 없음)
    await page.evaluate(()=>{STDS[1].off=true;STDS[2].off=true;renderStds();renderLands();calcGongsi();});
    assert.equal(await page.locator('#tblSisan select.std-pick[data-std]').count(),0,'표준지 하나 = 글자');
    assert.deepEqual(errs,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

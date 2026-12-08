// (2026-12-08 거래사례 입력·거사비는 2-2 탭 — showTab('georae'))
// 토지건물 — 채택 거래사례 표 아래 「의견서 선정 이유」 미리 보기(2026-12-06 사용자 요청, 고양 도내동)
//  · 채택 사례가 기준시점에서 3년(도시지역 밖 5년)을 넘으면 초과 문장 + 주황 안내, 이내면 종전 문장, 채택이 없으면 숨김
//  · 화면 문장 = 의견서에 나가는 문장(거래_선정범위·거래_채택기호)
// node tests/toji_trade_reason_note.cjs   (SHOT=파일경로 주면 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
const SETUP=()=>{
  const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
  LANDS=[{소재지:'도내동',지번:'970',지목:'주',면적:'2255.1',용도지역:'일반상업',공시지가:'4421000',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
  STDS=[{소재지:'도내동',지번:'976',지목:'대',면적:'858.9',공시지가:'3845000',용도지역:'일반상업'}];
  TRADES=[{loc:'도내동 954',total:'17,824,000,000',landA:'2481.3',date:'2025-08-05'},
          {loc:'도내동 956',total:'24,500,000,000',landA:'3015.5',date:'2020-12-02'}];
  APPRS=[];ETC={type:'t',idx:0};GA={idx:1};
  for(const [k,v] of Object.entries({base_gijun:'2026.12.31',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
  for(let i=1;i<=6;i++)set('e_f'+i,1);
  renderStds();renderLands();document.getElementById('bldBody').innerHTML='';renderTrade();syncPick();calcGongsi();
};
const READ=()=>{const el=document.getElementById('gaReasonNote'),m=ArapTojiOpinion.data();
  const g=m.global||m;return {shown:el.style.display!=='none',over:el.getAttribute('data-over'),text:el.textContent,scope:g['거래_선정범위'],sym:g['거래_채택기호'],keys:Object.keys(m).slice(0,8)};};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:900}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.ArapTojiOpinion&&window.tradeReasonText);
    await page.evaluate(SETUP);await page.evaluate(()=>showTab('georae'));
    let r=await page.evaluate(READ);
    assert.ok(r.shown,'채택하면 보임');assert.equal(r.over,'1');
    assert.ok(r.text.includes('본건은 도시지역 내 토지로서 기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한 거래사례 중'),r.text);
    assert.ok(r.text.includes('거래사례#2을 선정하였음.')&&r.text.includes('3년을 넘어'),r.text);
    assert.ok(r.text.includes(r.scope)&&r.text.includes(r.sym),'화면 문장 = 의견서 문장 '+JSON.stringify([r.scope,r.sym,r.keys]));
    if(process.env.SHOT){await page.locator('#gaReasonNote').scrollIntoViewIfNeeded();await page.locator('#georae_layout').screenshot({path:process.env.SHOT});}
    // 3년 이내 사례로 바꾸면 종전 문장
    await page.locator('input[name="pickTradeGa"]').nth(0).click();
    r=await page.evaluate(READ);
    assert.equal(r.over,'0');assert.ok(r.text.includes('3년 이내의 거래사례 중')&&r.text.includes('거래사례#1을')&&!r.text.includes('초과'),r.text);
    // 채택을 풀면 숨김
    await page.locator('input[name="pickTradeGa"]').nth(0).click();
    r=await page.evaluate(()=>({shown:document.getElementById('gaReasonNote').style.display!=='none',idx:GA.idx}));
    if(r.idx<0)assert.equal(r.shown,false,'채택 없으면 숨김');
    assert.deepEqual(errs,[]);
    console.log('toji_trade_reason_note OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

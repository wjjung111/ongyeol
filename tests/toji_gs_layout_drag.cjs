// 토건 2-1 카드 자유 배치(2026-11-29, 12-08 거사비 2-2 분리 뒤 기본 배치: 시산가액 맨 위, 오른쪽 = 평가사례 + 거래사례 목록) — 제목 ⠿를 끌어 왼쪽·오른쪽 칸 어디로든, 새로고침해도 유지, 「↺ 기본 배치」로 되돌림.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_gs_layout_drag.cjs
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
    const ctx=await browser.newContext({viewport:{width:1700,height:2400}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.initGsLayout&&document.querySelector('#pinLand .gs-grip'));
    await page.evaluate(()=>showTab('gongsi'));
    const def=await page.evaluate(()=>gsLayoutNow());
    assert.deepEqual(def,{gsMain:['pinLand','gsStdCard','gsJbCard','gsFacCard','gsEtcCard'],gsSide:['gsApprCard','gsTradeList']},'기본 배치');
    assert.equal(await page.locator('#gongsi_layout .gs-grip').count(),7,'카드마다 ⠿');
    // 시산가액 카드 ⠿ → 오른쪽 칸 평가사례 위로 끌기(실제 포인터)
    const grip=page.locator('#pinLand .gs-grip'),gb=await grip.boundingBox();
    const tb=await page.locator('#gsApprCard').boundingBox();
    await page.mouse.move(gb.x+gb.width/2,gb.y+gb.height/2);await page.mouse.down();
    await page.mouse.move(tb.x+tb.width/2,tb.y+10,{steps:12});
    assert.equal(await page.locator('#gsSide .gs-ph').count(),1,'끼울 자리 표시');
    await page.mouse.up();
    let o=await page.evaluate(()=>gsLayoutNow());
    assert.deepEqual(o.gsSide,['pinLand','gsApprCard','gsTradeList'],'시산가액이 오른쪽 맨 위로');
    assert.deepEqual(o.gsMain,['gsStdCard','gsJbCard','gsFacCard','gsEtcCard']);
    assert.equal(await page.locator('.gs-ph').count(),0);
    // 그 밖의 요인 카드를 왼쪽 맨 위로
    await page.evaluate(()=>gsLayoutMove('gsEtcCard','gsMain','gsStdCard'));
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
    // 새로고침해도 유지
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.initGsLayout&&document.querySelector('#pinLand .gs-grip'));
    o=await page.evaluate(()=>gsLayoutNow());
    assert.deepEqual(o,{gsMain:['gsEtcCard','gsStdCard','gsJbCard','gsFacCard'],gsSide:['pinLand','gsApprCard','gsTradeList']},'새로고침 유지');
    assert.equal(await page.locator('#pinLand .gs-grip').count(),1,'⠿ 하나만');
    // 계산은 그대로 돌아감(시산가액 표가 다른 칸에서도 그려짐)
    await page.evaluate(()=>{LANDS=[{소재지:'검증동',지번:'1',면적:'100',stdIdx:0}];STDS=[{공시지가:'1,000'}];renderStds();renderLands();calcGongsi();});
    assert(await page.locator('#gsSide #tblSisan tr').count()>1);
    // 기본 배치
    await page.evaluate(()=>showTab('gongsi'));
    await page.locator('#gsLayoutReset').click();
    assert.deepEqual(await page.evaluate(()=>gsLayoutNow()),def,'기본 배치로');
    assert.equal(await page.evaluate(()=>localStorage.getItem('tojigeonmul-gs-layout2')),null);
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

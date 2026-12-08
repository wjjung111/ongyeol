// 토건 거래사례비교법 2-2 탭 분리(2026-12-08) — 2-1 공시지가기준법이 너무 복잡해 거사비를 다시 별도 탭으로.
// 2-2 탭에 거래사례 입력 + 거사비, 2-1 오른쪽엔 평가사례 + 거래사례 목록(그 밖의 요인 선정용), 두 탭 결과 줄에 격차 % 칩,
// 개별요인비교 카드 위 「본건 · 표준지 비교」(표준지와 다른 값은 노란 칸), 옛 배치 저장키(tojigeonmul-gs-layout)는 더 안 읽음.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_georae_tab.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1200}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(60000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return u.startsWith(base)?r.continue():r.abort();});
    // 옛 배치(거래사례 카드가 2-1 오른쪽에 있던 때) 저장값 — 새 키로 바뀌어 무시돼야 함
    await ctx.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');
      localStorage.setItem('tojigeonmul-gs-layout',JSON.stringify({gsMain:['gsStdCard','gsJbCard','gsFacCard','gsEtcCard'],gsSide:['pinLand','gsTradeCard','gsApprCard']}));});
    await page.goto(base+'/'+encodeURI('토지건물.html'),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.showTab&&window.calcGongsi&&window.renderTradeList&&document.querySelector('#pinLand .gs-grip'));

    // 1) 탭 셋: 2-1 / 2-2 / 2-3, 거래사례 입력 카드는 2-2 안
    const labels=await page.$$eval('#tabbtn-gongsi,#tabbtn-georae,#tabbtn-gyeoljeong',bs=>bs.map(b=>b.textContent.trim()));
    assert.deepEqual(labels,['2-1. 공시지가기준법','2-2. 거래사례비교법','2-3. 토지평가액 결정'],'탭 이름 '+labels);
    assert.equal(await page.locator('#tab-georae #gsTradeCard').count(),1,'거래사례 입력 카드는 2-2');
    assert.equal(await page.locator('#tab-georae #georae_sec').count(),1,'거사비 본문은 2-2');
    assert.deepEqual(await page.evaluate(()=>gsLayoutNow()),{gsMain:['pinLand','gsStdCard','gsJbCard','gsFacCard','gsEtcCard'],gsSide:['gsApprCard','gsTradeList']},'옛 저장 배치 무시, 새 기본 배치');
    await page.evaluate(()=>showTab('georae'));
    assert(await page.locator('#tab-georae').isVisible()&&!(await page.locator('#tab-gongsi').isVisible()),'showTab(georae)는 2-2 그대로(2-1로 안 돌림)');
    assert.equal(await page.locator('#tabbtn-georae.active').count(),1,'2-2 버튼 활성');
    await page.evaluate(()=>showTab('gongsi'));

    // 2) 본건 · 표준지 비교 — 표준지와 다른 값만 노란 칸
    await page.evaluate(()=>{
      STDS=[{소재지:'표준동',지번:'2',면적:'200',지목:'대',용도지역:'일반상업지역',이용상황:'상업용',도로교통:'광대한면',형상:'세로장방',지세:'평지',공시지가:'1,000,000'}];
      LANDS=[{소재지:'검증동',지번:'1',면적:'100',지목:'대',용도지역:'일반상업지역',이용상황:'상업용',도로교통:'중로한면',형상:'세로장방',지세:'평지',stdIdx:0}];
      renderStds();renderLands();calcGongsi();});
    assert(await page.locator('#facCmpWrap').isVisible(),'비교 표 보임');
    const cmp=await page.$$eval('#facCmp table.fcmp-t tr',trs=>trs.map(tr=>[...tr.children].map(c=>c.textContent.trim()+(c.classList.contains('fc-df')?'*':''))));
    assert.deepEqual(cmp[0],['','표준지 A','기호 1'],'머리 '+JSON.stringify(cmp[0]));
    assert.deepEqual(cmp.find(r=>r[0]==='도로교통'),['도로교통','광대한면','중로한면*'],'도로교통 다름 → 노란 칸');
    assert.deepEqual(cmp.find(r=>r[0]==='형상'),['형상','세로장방','세로장방'],'같은 값은 그대로');
    assert.equal(await page.locator('#facCmp td.fc-df').count(),1,'다른 칸은 하나');
    assert.deepEqual(cmp.find(r=>r[0]==='면적(㎡)'),['면적(㎡)','200','100'],'면적 줄');

    // 3) 2-1 거래사례 목록 — 빈 상태 → 사례 넣으면 줄, 선정 단추로 그 밖의 요인 사례 고름
    assert.match(await page.locator('#tblTradeList').innerText(),/2-2 거래사례비교법 탭/,'빈 목록 안내');
    await page.evaluate(()=>{TRADES=[{loc:'가동 1-1',use:'일반상업',jimok:'대',landA:'100',date:'2025.01.01',total:'110,000,000',landOnly:true},{}];renderTrade();syncPick();});
    assert.equal(await page.locator('#tblTradeList tr').count(),2,'데이터 있는 사례만(머리 + 1줄)');
    const row=await page.locator('#tblTradeList tr').nth(1).innerText();
    assert.match(row,/가동 1-1/);assert.match(row,/토지만/);
    await page.locator('#tblTradeList input[name="pickTradeL"]').first().check();
    assert.deepEqual(await page.evaluate(()=>[ETC.type,ETC.idx,document.getElementById('etcPick').value]),['t',0,'t0'],'목록에서 고른 사례 = 그 밖의 요인 사례');
    assert.equal(await page.locator('#tblTradeList input[name="pickTradeL"]').first().isChecked(),true,'다시 그려도 체크 유지');

    // 4) 격차 % 칩 — 두 방법 시산가액이 다 있을 때만, 2-1·2-2 결과 줄 모두
    await page.evaluate(()=>{window.GONGSI_RESULT={total:100000000,rows:[]};gaVsGongsiNote(102200000);});
    assert.equal(await page.locator('#resGapGs').innerText(),'거래사례비교법 102,200,000원 · 격차 +2.2%','2-1 칩');
    assert.equal(await page.locator('#resGapGa').innerText(),'공시지가기준법 100,000,000원 · 격차 +2.2%','2-2 칩');
    await page.evaluate(()=>resGapSync(100000000,95000000));
    assert.match(await page.locator('#resGapGs').innerText(),/격차 -5\.0%/,'낮으면 −');
    await page.evaluate(()=>resGapSync(100000000,0));
    assert.equal(await page.locator('#resGapGs').innerText(),'','거사비 없으면 칩 비움');
    assert.equal(await page.locator('#resGapGa').innerText(),'');
    if(process.env.SHOT){await page.evaluate(()=>{resGapSync(100000000,102200000);showTab('gongsi');});await page.screenshot({path:process.env.SHOT,fullPage:true});}

    assert.deepEqual(errors,[]);await ctx.close();
    console.log('✅ 모두 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

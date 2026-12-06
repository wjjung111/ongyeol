// 토건 표준지별 시점수정(2026-11-29) — 선택한 표준지가 둘 이상이면 표준지마다 그 용도지역의 지가변동률.
// 자동조회 → 표준지 A·B 녹지지역, C 생산관리지역(전북 군산시, 내장 지가변동률 자료) → 시산가액 줄·그 밖의 요인·의견서 시점수정 표가 표준지별,
// 직접 고치기·용도 바꾸기·저장 복원·표준지 하나면 종전 한 줄.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_std_time.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
async function opinionText(page){return page.evaluate(async()=>{
  const bytes=await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data());
  const entries=await ArapCheonggu.parseZip(bytes.buffer||Uint8Array.from(bytes).buffer);
  return entries.filter(e=>/^Contents\/section\d+\.xml$/.test(e.name)).map(e=>{const x=new TextDecoder().decode(e.data);
    if(/\{\{[^}]+\}\}/.test(x))throw Error('토큰 남음');
    return new DOMParser().parseFromString(x,'application/xml').documentElement.textContent;}).join('\n');});}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ARAP_JIBYUN_DATA);
    await page.evaluate(()=>{
      const set=(k,v)=>document.getElementById(k).value=String(v);
      LANDS=[{소재지:'쌍봉리',지번:'248-5',지목:'답',면적:'1885',용도지역:'생산녹지',공시지가:'40900',stdIdx:0,gf:[1,1,1,1,1,1]},
             {소재지:'쌍봉리',지번:'788-1',지목:'임야',면적:'350',용도지역:'자연녹지',공시지가:'28800',stdIdx:1,gf:[1,1,1,1,1,1]},
             {소재지:'오곡리',지번:'104-5',지목:'전',면적:'456',용도지역:'생산관리',공시지가:'25600',stdIdx:2,gf:[1,1,1,1,1,1]}];
      STDS=[{소재지:'쌍봉리',지번:'245-1',면적:'3967',지목:'답',용도지역:'생산녹지',공시지가:'46,500'},
            {소재지:'쌍봉리',지번:'621',면적:'793',지목:'전',용도지역:'자연녹지',공시지가:'36,600'},
            {소재지:'오곡리',지번:'104-1',면적:'114',지목:'전',용도지역:'생산관리',공시지가:'25,600'}];
      APPRS=[{no:'a',loc:'쌍봉리 3',use:'생산녹지',unit:'70,000',base:'2025.05.08'},{},{}];TRADES=[];ETC={type:'a',idx:0};GA={idx:-1};
      for(const [k,v] of Object.entries({ov_client:'표준지별 시점',base_gongsi:'2026.01.01',base_gijun:'2026.05.22',base_josa:'2026.05.23',jb_region:'전북 군산시',jb_use:'녹지지역',g_daegu:'농경지대',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
      setEvalKind('land',true);updatePeriod();renderStds();renderLands();renderAppr();syncPick();calcGongsi();showTab('gongsi');
    });
    assert(await page.locator('#jbStdWrap').isVisible(),'표준지 셋 = 표준지별 표');
    assert.equal(await page.locator('#jbOneWrap').isVisible(),false,'한 줄 표는 숨김');
    // 자동조회
    await page.locator('#btnJb').click();
    await page.waitForFunction(()=>/표준지별 시점수정/.test(document.getElementById('jbStatus').textContent),null,{timeout:30000});
    const exp=await page.evaluate(async()=>{const g=parseYmd('2026.01.01'),e=parseYmd('2026.05.22');
      return {nok:(await roneCumulative('전북 > 군산시','녹지지역',g,e)).toFixed(5),gw:(await roneCumulative('전북 > 군산시','생산관리지역',g,e)).toFixed(5)};});
    assert.notEqual(exp.nok,exp.gw,'녹지·생산관리 변동률이 달라야 검증이 됨');
    let r=await page.evaluate(()=>({jb:STDS.map(S=>[S.jb.use,S.jb.factor,S.jb.reg]),time:GONGSI_RESULT.rows.map(x=>x.time.toFixed(5)),
      cell:[...document.querySelectorAll('#tblSisan tr')].slice(1,4).map(tr=>tr.children[3].textContent),status:document.getElementById('jbStatus').textContent}));
    console.log(r.status);
    assert.deepEqual(r.jb,[['녹지지역',exp.nok,'전북 군산시'],['녹지지역',exp.nok,'전북 군산시'],['생산관리지역',exp.gw,'전북 군산시']]);
    assert.deepEqual(r.time,[exp.nok,exp.nok,exp.gw],'시산가액 줄 = 그 표준지 시점수정');
    assert.deepEqual(r.cell,[exp.nok,exp.nok,exp.gw],'화면 시점수정 칸');
    // 그 밖의 요인 — 표준지 C 쌍의 표준지 시점 = C 값
    assert.equal(await page.evaluate(()=>etcPairCalc({type:'a',idx:0,c:APPRS[0]},2,{}).stdTime.toFixed(5)),exp.gw);
    // 의견서 3) 시점수정 표: 표준지마다 그 용도·변동률
    let txt=await opinionText(page);
    const pct=f=>((+f-1)*100).toFixed(3)+'%('+f+')';
    assert(txt.includes('생산관리지역')&&txt.includes(pct(exp.gw))&&txt.includes(pct(exp.nok)),'의견서 시점수정 표 표준지별');
    // 직접 고치기 — B 시점수정치
    const fb=page.locator('#jbStdWrap input[data-j="1"][data-k="factor"]');
    await fb.fill('1.01000');
    assert.equal(await page.evaluate(()=>GONGSI_RESULT.rows[1].time.toFixed(5)),'1.01000','직접 고친 값');
    assert.equal(await page.locator('#jbStdWrap input[data-j="1"][data-k="rate"]').inputValue(),'1.000');
    // 용도 바꾸기 — A를 계획관리로 → A만 다시
    await page.locator('#jbStdWrap select[data-j="0"]').selectOption('계획관리지역');
    await page.waitForFunction(()=>STDS[0].jb.use==='계획관리지역'&&/표준지별/.test(document.getElementById('jbStatus').textContent));
    const gy=await page.evaluate(async()=>(await roneCumulative('전북 > 군산시','계획관리지역',parseYmd('2026.01.01'),parseYmd('2026.05.22'))).toFixed(5));
    assert.equal(await page.evaluate(()=>STDS[0].jb.factor),gy);assert.equal(await page.evaluate(()=>STDS[1].jb.factor),'1.01000','B는 그대로');
    if(process.env.SHOT)await page.locator('#gsJbCard').screenshot({path:process.env.SHOT});
    // 저장·복원
    await page.evaluate(()=>doSave());
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion);
    await page.evaluate(()=>{calcGongsi();showTab('gongsi');});
    r=await page.evaluate(()=>({f:STDS.map(S=>S.jb&&S.jb.factor),t:GONGSI_RESULT.rows.map(x=>x.time.toFixed(5))}));
    assert.deepEqual(r.f,[gy,'1.01000',exp.gw],'저장·복원');assert.deepEqual(r.t,[gy,'1.01000',exp.gw]);
    // 표준지 하나만 선택 → 종전 한 줄(jb_factor)
    await page.evaluate(()=>{STDS[1].off=true;STDS[2].off=true;LANDS.forEach(L=>L.stdIdx=0);renderStds();renderLands();calcGongsi();});
    assert.equal(await page.locator('#jbStdWrap').isVisible(),false);assert(await page.locator('#jbOneWrap').isVisible());
    const one=await page.evaluate(()=>document.getElementById('jb_factor').value);
    assert.equal(await page.evaluate(()=>GONGSI_RESULT.rows[0].time.toFixed(5)),(+one).toFixed(5),'표준지 하나 = 지가변동률 한 줄');
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

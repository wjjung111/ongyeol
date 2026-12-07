// 여러 동 건축물대장 불러오기 검증 — 대구 율암동 1147-3 실제 응답(주1·주2(증축)·부속 3동, 동 이름 공백, 고유번호 22자리)
// ① 층이 동별로 모여 나온다(주1 → 딸린 부속 → 주2) ② 구분 = 대장 명칭(주1·부·주2), 동 = 가·나 ③ 사용승인일이 동마다(2017.04.24 / 2024.10.10)
// ④ 위 칸은 첫 주건축물(주1) 표제부 ⑤ 경과연수·의견서 건물 표가 동별 날짜 ⑥ 저장했다 불러와도 그대로 ⑦ 건축물대장 화면도 동별 층·구분
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_multi_dong.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const FX=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','bld_yulam_1147_3.json'),'utf8'));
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
    if(u.includes('arap_access.js')||u.includes('arap_user.js')||u.includes('arap_name.js')||u.includes('arap_visit.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.startsWith(base))return r.continue();
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});
    const m=/\/bld\?op=(\w+)/.exec(u);
    if(m)return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
      body:FX[m[1]]||'{"response":{"header":{"resultCode":"00"},"body":{"items":"","totalCount":"0"}}}'});
    return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&window.addBldRow&&window.fetchBuilding&&window.bldPlan);

  await page.evaluate(()=>{
    LANDS[0]=Object.assign(LANDS[0]||{},{pnu:'2714012000111470003','소재지':'율암동','지번':'1147-3','공시지가':'688700',roadAddr:'대구광역시 동구 율암로 140-6'});
    document.getElementById('base_gijun').value='2026.03.31';
    window.BLD_STATE={_rUnit:'100',_rMode:'round'};
    fetchBuilding();});
  await page.waitForFunction(()=>/불러옴/.test(document.getElementById('bldStatus').textContent));
  const s=await page.evaluate(()=>({
    rows:bldRows().map(r=>[r['동'],r['구분'],r['층별'],r['연면적'],r['사용승인일']].join('|')),
    top:['bt_strct','bt_mainStrct','bt_roof','bt_flrs','bt_useApr'].map(id=>document.getElementById(id).value),
    aprOn:document.getElementById('bldTbl').classList.contains('apr-on'),
    hint:document.getElementById('bt_aprHint').textContent,
    status:document.getElementById('bldStatus').textContent,
    elapsed:BLD_RESULT.rows.map(r=>r.elapsed)}));
  console.log(s);
  assert.deepEqual(s.rows,[
    '가|주1|1층|488.16|2017.04.24','가|주1|2층|488.16|2017.04.24',
    '가|부|1층|345.96|2017.04.24','가|부|2층|324.24|2017.04.24',
    '나|주2|1층|886.06|2024.10.10','나|주2|2층|880.11|2024.10.10']);
  assert.deepEqual(s.top,['일반철골구조','일반철골구조','기타지붕(판넬)','2/0','2017.04.24']);   // 부속(일반철골조)이 아니라 주1 표제부
  assert.ok(s.aprOn,'사용승인일 칸이 보여야 함');
  assert.match(s.hint,/가 2017\.04\.24 \/ 나 2024\.10\.10/);
  assert.match(s.status,/6개 층 불러옴/);
  assert.deepEqual(s.elapsed,[8,8,8,8,1,1]);   // 기준시점 2026.03.31

  // 의견서 건물 표 — 동별 사용승인일
  const doc=await page.evaluate(()=>{[0,1,2,3,4,5].forEach(i=>bldSet(i,'reCost','767000'));
    try{return ArapTojiOpinion.buildings(BLD_RESULT.rows).map(m=>m['건물_번호']+':'+m['건물_승인일']);}catch(e){return 'ERR '+e.message;}});
  console.log('의견서',doc);
  assert.deepEqual(doc,['가:2017.04.24','나:2024.10.10']);

  // 동별 소계 — 건물평가 표에 가·나 소계 줄, 층 표 합계 옆에 동별 면적
  const sub=await page.evaluate(()=>({rows:[...document.querySelectorAll('#tblBldCalc tr.subrow')].map(tr=>[...tr.children].map(td=>td.textContent.trim()).filter(Boolean).join('|')),
    st:BLD_SUBTOTALS.map(x=>x.dong+':'+Math.round(x.size*100)/100+':'+x.total),tot:BLD_RESULT.total,n:BLD_RESULT.rows.length,dong:document.getElementById('bldSumDong').textContent}));
  console.log('소계',sub);
  assert.equal(sub.rows.length,2);assert.match(sub.rows[0],/^가 소계\|1,646\.52\|/);assert.match(sub.rows[1],/^나 소계\|1,766\.17\|/);
  assert.equal(BigInt(Math.round(sub.st.reduce((a,x)=>a+ +x.split(':')[2],0))),BigInt(Math.round(sub.tot)));assert.equal(sub.n,6);   // 소계 합 = 건물가액, 서류용 줄 수는 그대로
  assert.equal(sub.dong,'(가 1,646.52 · 나 1,766.17)');
  await page.evaluate(()=>showTab('bld'));
  await page.locator('#tblBldCalc').screenshot({path:(process.env.SHOT||'x.png').replace(/\.png$/,'_calc.png')}).catch(()=>{});await page.evaluate(()=>showTab('daesang')).catch(()=>{});

  // 기준시가 카드 — 신축연도가 다른 동은 따로 계산해 합침
  const gjs=await page.evaluate(()=>document.getElementById('gjsBox').textContent);
  assert.match(gjs,/2017년 신축/);assert.match(gjs,/2024년 신축/);assert.match(gjs,/3,412\.69/);

  // 층 줄 날짜를 지우면 위 칸 날짜로
  await page.evaluate(()=>{const i=document.querySelectorAll('#bldBody input.bld-apr')[4];i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.deepEqual(await page.evaluate(()=>BLD_RESULT.rows.map(r=>r.elapsed)),[8,8,8,8,8,1]);
  await page.evaluate(()=>{const i=document.querySelectorAll('#bldBody input.bld-apr')[4];i.value='20241010';i.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.evaluate(()=>bldRows()[4]['사용승인일']),'2024.10.10');   // 8자리 → 날짜 자동

  // 저장 → 다시 불러오기
  const before=await page.evaluate(()=>{saveForm();return bldRows().map(r=>r['사용승인일']);});await page.waitForTimeout(700);
  await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&window.bldPlan&&document.querySelectorAll('#bldBody tr').length>=6);
  const re=await page.evaluate(()=>({after:bldRows().map(r=>r['사용승인일']),on:document.getElementById('bldTbl').classList.contains('apr-on')}));
  assert.deepEqual(re.after,before);assert.ok(re.on);

  // 한 동짜리(표제부 1개)는 예전 그대로 — 동·사용승인일 칸 비움
  const one=await page.evaluate(FXs=>{const T=JSON.parse(FXs.getBrTitleInfo.replace(/"mgmBldrgstPk":(\d+)/g,'"mgmBldrgstPk":"$1"')).response.body.items.item,
    F=JSON.parse(FXs.getBrFlrOulnInfo.replace(/"mgmBldrgstPk":(\d+)/g,'"mgmBldrgstPk":"$1"')).response.body.items.item;
    const t=T.filter(x=>x.bldNm==='주2'),f=F.filter(x=>x.bldNm==='주2');
    return bldPlan(t,f).rows.map(r=>[r['동'],r['구분'],r['층별'],r['사용승인일']].join('|'));},FX);
  assert.deepEqual(one,['|주|1층|','|주|2층|']);

  await page.locator('#bldTbl').scrollIntoViewIfNeeded();
  await page.locator('.card.bld-only').first().screenshot({path:process.env.SHOT||path.join(require('os').tmpdir(),'bld_multi_dong.png')});

  // ⑦ 건축물대장 화면 — 동마다 자기 층만, 구분은 대장 명칭
  const p2=await ctx.newPage();p2.on('pageerror',e=>errs.push(e.message));
  await p2.goto(base+'/건축물대장.html',{waitUntil:'domcontentloaded'});
  await p2.waitForFunction(()=>window.curFlrs&&window.gubun&&window.ArapBldFetch);
  const d=await p2.evaluate(async()=>{
    const u=k=>PROXY_BASE+'/bld?op='+k+'&pnu=2714012000111470003';
    const T=(await ArapBldFetch.json(u('getBrTitleInfo'))).response.body.items.item,F=(await ArapBldFetch.json(u('getBrFlrOulnInfo'))).response.body.items.item;
    const isA=t=>/부속/.test(t.mainAtchGbCdNm);
    T.sort((a,b)=>(isA(a)-isA(b))||String(a.bldNm).localeCompare(String(b.bldNm),'ko',{numeric:true}));
    STATE.titles=T;STATE.flrs=F;
    return T.map((t,i)=>{STATE.dongIdx=i;const l=curFlrs();return dongLabel(t,i)+':'+l.map(f=>gubun(f)+' '+f.flrNoNm+' '+f.area).join(',');}).concat([String(T[1].mgmBldrgstPk)]);});
  console.log('건축물대장',d);
  assert.deepEqual(d,['주1:주1 1층 488.16,주1 2층 488.16','주2:주2 1층 886.06,주2 2층 880.11','부속건축물:부1 1층 345.96,부1 2층 324.24','1000000000000004503481']);

  assert.deepEqual(errs,[],'콘솔 오류: '+errs.join(' | '));
  console.log('OK toji_bld_multi_dong');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

// 토건 금액·단가·면적 칸 천 단위 콤마(arap_comma.js, 2026-12-02 사용자: 「모든 숫자 키인할 때 천원단위 콤마」)
//  ① 치는 동안 콤마(거래금액 10656000 → 10,656,000), 저장값도 콤마, 콤마 뒤 Backspace는 숫자를 지움, 소수(면적 2255.15)
//  ② 붙으면 안 되는 칸: 지번(1143)·내용연수(40)·날짜(20250917)·보정치(1.04650)·사용승인일 — 그대로
//  ③ 같은 건을 콤마 없이/콤마 붙여 넣었을 때 계산·의견서 데이터·명세표·의견서 한글이 똑같다
//  ④ 콤마 없이 저장된 옛 건은 화면에만 콤마(저장값은 그대로)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_comma.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ArapComma&&window.ArapTojiOpinion&&window.ArapTojiDocuments&&window.renderLands);
  // 같은 건 — F = 값 그대로(콤마 없음) 또는 ArapComma.fmt(콤마)
  const setup=withComma=>page.evaluate(withComma=>{
    const F=withComma?ArapComma.fmt:(v=>v);
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    const tm=f=>({reg:'경기도 화성시',use:'계획관리',from:'25.01.01',to:'26.10.01',factor:f});
    LANDS=[{소재지:'경기도 화성시 양감면 보동리',지번:'1143',지목:'대',면적:F('2255.15'),사정면적:'',용도지역:'계획관리지역',공시지가:F('1500000'),비고:'',stdIdx:0,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1'],apply:'',gaApply:F('1520000')},
           {소재지:'경기도 화성시 양감면 보동리',지번:'1144',지목:'전',면적:F('1219'),사정면적:F('1000'),용도지역:'계획관리지역',공시지가:F('980000'),비고:'',stdIdx:0,gf:['1.05','1','1','1','1','1'],gaf:['1','1','1','1','1','1'],apply:F('1050000')}];
    STDS=[{소재지:'양감면 보동리',지번:'1100',지목:'대',면적:F('10169.8'),공시지가:F('1200000'),용도지역:'계획관리지역',이용상황:'주상용',도로교통:'세로(가)',형상지세:'가장형 평지'}];
    TRADES=[{loc:'양감면 보동리 85-3',use:'계획관리',jimok:'대',road:'세로(가)',landA:F('1448'),bldA:F('320.5'),appr:'2010.03.02',struct:'철근콘크리트조',reCost:F('1200000'),life:'40',total:F('1065600000'),date:'2025.09.17',timeMeta:tm('1.01000')},
            {loc:'양감면 진현리 253-1',use:'계획관리',jimok:'대',road:'세로(가)',landA:F('1325'),total:F('1503266000'),date:'2025.07.26',timeMeta:tm('1.02000')},{}];
    APPRS=[{no:'a',loc:'양감면 보동리 30',use:'계획관리',jimok:'대',unit:F('1350000'),base:'2025.06.01',purp:'담보',timeMeta:tm('1.00500')},{},{}];
    ETC={type:'a',idx:0,std:0};GA={idx:0};
    for(const [k,v] of Object.entries({ov_client:'콤마검증',ov_caseNo:'',base_gijun:'2026.10.01',base_josa:'2026.10.02',base_gongsi:'2026.01.01',ov_writeDay:'2026.10.05',jb_factor:'1.02',eTime:'1.00500',eArea:'1.000',eSaj1:'',eSaj2:'',eArea2:'1.000',eInd2:'',ga_time:'1.01000',ga_sajeong:'1.000',ga_area:'1.000',
      cg_survey:F('15000'),cg_doc:F('15000'),cg_downPayment:F('1000000'),ov_deskPrice:F('4625000000'),bt_useApr:'2016.05.12',bt_strct:'철근콘크리트조',bt_flrs:'지상2층',bt_purps:'근린생활시설'}))set(k,v);
    for(let i=1;i<=6;i++)set('e_f'+i,'1.00');
    document.getElementById('bldBody').innerHTML='';
    [['1층','제1종근린생활시설','1034.4'],['2층','제2종근린생활시설','216.04']].forEach(f=>addBldRow({'구분':'주','층구분':'지상','층별':f[0],'구조':'철근콘크리트조','용도':f[1],'연면적':F(f[2])}));
    window.BLD_STATE={0:{reCost:F('1100000'),life:'40'},1:{reCost:F('1100000'),life:'40'}};
    renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();calcGeorae();sumBld();renderBldCalc();calcGyeoljeong();calcFinal();
  },withComma);
  const snap=()=>page.evaluate(async()=>{
    const op=ArapTojiOpinion.data();
    const bytes=await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),op);
    const es=await ArapCheonggu.parseZip(bytes.buffer||Uint8Array.from(bytes).buffer);
    const xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data);
    const txt=new DOMParser().parseFromString(xml,'application/xml').documentElement.textContent;
    return {gongsi:JSON.stringify(GONGSI_RESULT),georae:JSON.stringify(GEORAE_RESULT),bld:JSON.stringify(BLD_RESULT),land:window.LAND_FINAL,
      st:JSON.stringify(ArapTojiDocuments.statementRows()),txt};
  });
  await setup(false);const A=await snap();
  await setup(true);const B=await snap();
  console.log('토지가액',A.land,'건물가액',JSON.parse(A.bld).total);
  assert.ok(A.land>0&&JSON.parse(A.bld).total>0);
  for(const k of ['gongsi','georae','bld','land','st']){
    if(A[k]!==B[k]){const a=String(A[k]),b=String(B[k]);let i=0;while(a[i]===b[i])i++;console.log(k,'다른 곳:',a.slice(i-60,i+60),'\n  ↔',b.slice(i-60,i+60));}
  }
  // 저장값 자체가 콤마면 데이터 문자열엔 콤마가 남을 수 있으니, 숫자를 계산한 결과만 비교: 결과 JSON에서 콤마를 지워 비교
  const nc=s=>String(s).replace(/(\d),(?=\d{3})/g,'$1');
  for(const k of ['gongsi','georae','bld','land','st'])assert.equal(nc(B[k]),nc(A[k]),k+' 결과 같음');
  if(A.txt!==B.txt){let i=0;while(A.txt[i]===B.txt[i])i++;console.log('의견서 다른 곳:',A.txt.slice(i-80,i+80),'\n  ↔',B.txt.slice(i-80,i+80));}
  assert.equal(B.txt,A.txt,'의견서 한글 글자 같음');

  // ① 치는 동안 콤마
  const typeIn=async(sel,text)=>{await page.evaluate(sel=>{const el=document.querySelector(sel),t=el&&el.closest('.tab');if(t)showTab(t.id.slice(4));},sel);const el=page.locator(sel).first();await el.scrollIntoViewIfNeeded();await el.click();await el.press('Control+a');await el.press('Backspace');await el.type(text);return el.inputValue();};
  const tTotal='#tblTrade input[oninput^="tradeIn(0,\'total\'"]';
  assert.equal(await typeIn(tTotal,'10656000'),'10,656,000');
  assert.equal(await page.evaluate(()=>TRADES[0].total),'10,656,000','저장값도 콤마');
  // 커서를 「10,|656,000」에 두고 Backspace → 콤마가 아니라 0이 지워짐
  await page.evaluate(sel=>{const el=document.querySelector(sel);el.focus();el.setSelectionRange(3,3);},tTotal);
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator(tTotal).inputValue(),'1,656,000');
  // 가운데에 숫자 넣기 → 커서 자리 유지
  await page.evaluate(sel=>{const el=document.querySelector(sel);el.setSelectionRange(1,1);},tTotal);
  await page.keyboard.type('9');
  assert.equal(await page.locator(tTotal).inputValue(),'19,656,000');
  assert.equal(await page.evaluate(sel=>document.querySelector(sel).selectionStart,tTotal),2);
  // 면적 소수
  assert.equal(await typeIn('#landBody input[oninput*="[\'면적\']=this.value"], #landTbl input[oninput*="[\'면적\']=this.value"]','12345.67'),'12,345.67');
  // 평가사례 단가·건물 연면적·청구서
  assert.equal(await typeIn('#tblAppr input[oninput^="APPRS[0].unit="]','1350000'),'1,350,000');
  assert.equal(await typeIn('#bldBody td[data-k="bld.연면적"] input','1034.4'),'1,034.4');
  assert.equal(await typeIn('#cg_downPayment','2000000'),'2,000,000');
  // ② 붙으면 안 되는 칸
  const keep=await page.evaluate(()=>{const r={};const q=(n,s)=>{const el=document.querySelector(s);r[n]=el?ArapComma.match(el):'없음';};
    q('지번','#landBody input[oninput*="[\'지번\']"], #landTbl input[oninput*="[\'지번\']"]');q('내용연수','#tblTrade input[oninput^="tradeIn(0,\'life\'"]');
    q('거래일자','#tblTrade input[oninput^="tradeIn(0,\'date\'"]');q('시점수정','#eTime');q('사용승인일','#bt_useApr');q('표준지 지번','#stdTbl input[oninput*="[\'지번\']"]');
    q('평가사례 기준시점','#tblAppr input[oninput^="APPRS[0].base="]');q('지분','#bldBody td[data-k="bld.지분"] input');q('접수번호','#ov_caseNo');return r;});
  console.log('② 콤마 안 붙는 칸',keep);
  for(const [k,v] of Object.entries(keep))assert.equal(v,false,k);
  assert.equal(await typeIn('#tblTrade input[oninput^="tradeIn(0,\'date\'"]','20250917'),'2025.09.17');
  // ④ 옛 건(콤마 없음) — 화면에만 콤마, 저장값 그대로
  await setup(false);await page.waitForTimeout(100);
  const disp=await page.evaluate(()=>({v:document.querySelector('#tblTrade input[oninput^="tradeIn(0,\'total\'"]').value,stored:TRADES[0].total,
    std:document.querySelector('#stdTbl input[oninput*="[\'공시지가\']"]').value}));
  console.log('④ 옛 건',disp);
  assert.deepEqual(disp,{v:'1,065,600,000',stored:'1065600000',std:'1,200,000'});
  assert.deepEqual(errs,[]);console.log('✅ toji_comma 통과');
  await browser.close();server.close();
})().catch(e=>{console.error('❌',e);process.exit(1);});

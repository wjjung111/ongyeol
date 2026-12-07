// 기준시가.html 건물 탭 — 「건물 개요」(대장 표제부 요약)가 결과 표 위에 늘 보임 + 새로고침하면 소재지·지난 결과 빈칸 (2026-12-07)
// ① 한 동: 사용승인일(경과 연수)·주구조·지붕·주용도·층수·연면적 ② 여러 동: 동 블록마다 그 동 값 ③ 신축연도를 대장과 다르게 고치면 주황 안내 ④ F5 → 소재지·결과 빈칸
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/gjs_bld_info.cjs   (SHOT=파일.png 이면 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript');fs.createReadStream(f).pipe(res);});
const hub=arr=>({response:{header:{resultCode:'00'},body:{items:{item:arr},numOfRows:200,pageNo:1,totalCount:arr.length}}});
const T=(d,area,apr,fl)=>({regstrGbCdNm:'일반',regstrKindCdNm:'일반건축물',mainAtchGbCdNm:'주건축물',dongNm:d,bldNm:'',totArea:String(area),platArea:'330.5',archArea:'190.2',bcRat:'57.55',vlRat:'210.3',grndFlrCnt:String(fl),ugrndFlrCnt:'1',strctCdNm:'철근콘크리트구조',roofCdNm:'(철근)콘크리트',etcRoof:'',mainPurpsCdNm:'제2종근린생활시설',etcPurps:'사무소',useAprDay:apr});
const F=(d,gb,no,area)=>({dongNm:d,flrGbCd:gb==='지하'?'10':'20',flrGbCdNm:gb,flrNo:String(no),flrNoNm:(gb==='지하'?'지':'')+no+'층',mainPurpsCdNm:'제2종근린생활시설',etcPurps:'사무소',area:String(area),mainAtchGbCdNm:'주건축물',strctCdNm:'철근콘크리트구조'});
let TITLES=[],FLOORS=[];
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:1000}}),pg=await ctx.newPage(),errors=[];
    pg.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.startsWith(base))return r.continue();
      if(u.includes('/req/search'))return r.fulfill({json:{response:{status:'OK',result:{items:[{id:'1168010800100120003',title:'역삼동 120-3',address:{parcel:'서울특별시 강남구 역삼동 120-3'}}]}}}});
      if(u.includes('getLandCharacteristics'))return r.fulfill({json:{landCharacteristicss:{field:[{stdrYear:'2026',pblntfPclnd:'15000000',lndpclAr:'330.5'}]}}});
      if(u.includes('getIndvdHousingPriceAttr'))return r.fulfill({json:{indvdHousingPrices:{field:[]}}});
      if(u.includes('workers.dev/bld')){const op=new URL(u).searchParams.get('op');
        if(op==='getBrTitleInfo')return r.fulfill({json:hub(TITLES)});
        if(op==='getBrFlrOulnInfo')return r.fulfill({json:hub(FLOORS)});
        return r.fulfill({json:hub([])});}
      return r.abort();});
    await pg.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
    await pg.goto(base+'/기준시가.html',{waitUntil:'domcontentloaded'});
    // ── 1) 한 동 ──
    TITLES=[T('',1100.4,'20130705',5)];
    FLOORS=[F('','지하',1,180),F('','지상',1,180),F('','지상',2,185.1),F('','지상',3,185.1),F('','지상',4,185.1),F('','지상',5,185.1)];
    await pg.fill('#qDate','2026-12-07');
    await pg.fill('#qAddr','서울특별시 강남구 역삼동 120-3');
    await pg.click('#qGo');
    await pg.waitForFunction(()=>/✅/.test(document.getElementById('qStatus').textContent));
    await pg.waitForSelector('#qResult [data-binfo]');
    const bi=await pg.$$eval('#qResult [data-binfo] .it',a=>Object.fromEntries(a.map(x=>[x.querySelector('.k').textContent,x.querySelector('.v').textContent])));
    assert.equal(bi['사용승인일'],'2013.07.05 (경과 13년 5개월)');
    assert.equal(bi['주구조'],'철근콘크리트구조');
    assert.equal(bi['지붕'],'(철근)콘크리트');
    assert.equal(bi['주용도'],'제2종근린생활시설 (사무소)');
    assert.equal(bi['층수'],'지상 5층 / 지하 1층');
    assert.equal(bi['연면적'],'1,100.4㎡');
    assert.equal(bi['건폐율 · 용적률'],'57.55% · 210.3%');
    assert.equal(bi['계산에 쓴 신축연도'],undefined,'대장과 같으면 안내 없음');
    // 개요가 결과 표보다 위
    assert.ok(await pg.$eval('#qResult',b=>{const i=b.querySelector('[data-binfo]'),t=b.querySelector('table');return !!(i.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING);}));
    if(process.env.SHOT) await pg.screenshot({path:process.env.SHOT,clip:{x:0,y:0,width:1280,height:900}});
    // 신축연도를 대장과 다르게 고치면 주황 안내
    await pg.click('#toggleDetail');
    await pg.fill('#builtYear','2015');await pg.dispatchEvent('#builtYear','input');
    assert.match(await pg.textContent('#qResult [data-binfo]'),/계산에 쓴 신축연도2015년 \(대장 2013년과 다름\)/);
    // ── 2) 여러 동: 동 블록마다 그 동 사용승인일 ──
    TITLES=[T('가동',800,'19990301',2),T('나동',500,'20210915',1)];
    FLOORS=[F('가동','지상',1,400),F('가동','지상',2,400),F('나동','지상',1,500)];
    await pg.click('#qGo');
    await pg.waitForFunction(()=>document.querySelectorAll('#qResult .qdong [data-binfo]').length===2);
    const apr=await pg.$$eval('#qResult .qdong',a=>a.map(d=>[d.querySelector('.qhead b').textContent,d.querySelector('[data-binfo] .it .v').textContent]));
    assert.deepEqual(apr,[['가동','1999.03.01 (경과 27년 9개월)'],['나동','2021.09.15 (경과 5년 2개월)']]);
    assert.doesNotMatch(await pg.textContent('#qResult'),/계산에 쓴 신축연도/,'동마다 그 동 신축연도와 비교');
    // ── 3) 새로고침 → 소재지·지난 결과 빈칸, 세목은 유지 ──
    await pg.click('.mode button[data-mode="yd"]');
    await pg.reload({waitUntil:'domcontentloaded'});
    assert.equal(await pg.inputValue('#qAddr'),'');
    assert.equal(await pg.inputValue('#apiQuery'),'');
    assert.equal(await pg.inputValue('#siteName'),'');
    assert.equal((await pg.textContent('#qResult')).trim(),'','지난 결과 표 없음');
    assert.equal(await pg.$eval('.mode button.on',b=>b.dataset.mode),'yd','세목은 이어받음');
    assert.deepEqual(errors,[]);
    console.log('OK gjs_bld_info');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

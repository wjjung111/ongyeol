// 실거래 서버 무응답(error code: 522)을 0건으로 읽지 않는지 (2026-12-23) — 재시도, 경고, 옛 빈 달 저장분 다시 받기
// 네트워크 없이: 브이월드, 프록시 /rtms /rone /bld를 가짜로 바꿔 화면만 본다. 본건 압구정동 369-1, 160.28㎡
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/apt_sise_factor.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
const deal=(ym,d,amt,area,floor,dong='')=>`<item><aptNm>현대2차</aptNm><umdNm>압구정동</umdNm><jibun>369-1</jibun><dealYear>${ym.slice(0,4)}</dealYear><dealMonth>${+ym.slice(4)}</dealMonth><dealDay>${d}</dealDay>`
  +`<dealAmount>${amt}</dealAmount><excluUseAr>${area}</excluUseAr><floor>${floor}</floor><buildYear>1976</buildYear><aptDong>${dong}</aptDong><bonbun>0369</bonbun><bubun>0001</bubun><landCd>0</landCd></item>`;
const RT={'11680|202610':[deal('202610',16,'900,000','160.28',11,'10'),deal('202610',9,'880,000','160.28',5)],
  '11680|202605':[deal('202605',20,'860,000','160.28',3,'9'),deal('202605',12,'870,000','160.28',5,'10'),deal('202605',3,'440,000','106',2,'9')]};
const HITS={},DOWN=new Set(['202605']),SHORT=new Set(['202606']);
const xml=items=>`<?xml version="1.0"?><response><header><resultCode>000</resultCode></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;
const rone=ym=>({SttsApiTblData:[{head:[]},{row:[{CLS_ID:530038,DTA_VAL:ym==='202604'?98:100,CLS_FULLNM:'서울>강남지역>동남권>강남구'},{CLS_ID:500008,DTA_VAL:100,CLS_FULLNM:'서울'}]}]});
const empty={response:{header:{resultCode:'00'},body:{items:'',totalCount:0,pageNo:1}}};

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const page=await browser.newPage({viewport:{width:1500,height:1000},deviceScaleFactor:process.env.SHOT?2:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const cors={'Access-Control-Allow-Origin':'*'};
    const J=(r,o)=>r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(o)});
    await page.route('**/*',r=>{
      const url=r.request().url();
      if(url.startsWith(base))return r.continue();
      const u=new URL(url);
      if(u.hostname==='api.vworld.kr'&&u.pathname==='/req/address')return J(r,{response:{status:'OK',result:[{structure:{level4LC:'1168011000',level4L:'압구정동'}}]}});
      if(u.hostname==='api.vworld.kr')return J(r,{response:{status:'OK',result:{items:[{id:'1168011000103690001',address:{parcel:'서울특별시 강남구 압구정동 369-1'},point:{x:'127.03',y:'37.53'}}]}}});
      if(u.pathname==='/rone')return J(r,rone(u.searchParams.get('WRTTIME_IDTFR_ID')));
      if(u.pathname==='/rtms'){const y=u.searchParams.get('DEAL_YMD');HITS[y]=(HITS[y]||0)+1;if(DOWN.has(y)||(y==='202604'&&HITS[y]===1))return r.fulfill({status:522,headers:{'access-control-allow-origin':'*'},contentType:'text/plain',body:'error code: 522'});if(SHORT.has(y))return r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'application/xml',body:xml([]).replace('<totalCount>0','<totalCount>5')});}
      if(u.pathname==='/rtms')return r.fulfill({headers:cors,contentType:'application/xml',body:xml(RT[u.searchParams.get('LAWD_CD')+'|'+u.searchParams.get('DEAL_YMD')]||[])});
      if(u.pathname==='/bld')return J(r,empty);
      return r.abort();
    });
    await page.addInitScript(()=>{localStorage.setItem('arap-access-aptsise','8a67189c846429231c649d3964b4b1a77e0ddff017325ea8597eb51ad9b3040c');localStorage.setItem('arap-user-name','테스트');}); // 접속코드·이름 통과
    await page.goto(base+'/m41z7ewj.html');
    const fill=async(id,v)=>{await page.fill('#'+id,'');if(v)await page.type('#'+id,v);};
    const idle=()=>page.waitForFunction(()=>document.getElementById('go').textContent==='계산',null,{timeout:20000});
    const won=v=>page.evaluate(v=>ArapAptSise.fmtWon(v),v);
    await fill('address','서울 강남구 압구정동 369-1');await fill('dong','10');await fill('ho','204');await fill('area','160.28');await fill('wdate','20261123');
    await page.click('#go');await idle();

    // 1) 2026.05 = 계속 522 → 0건으로 넘기지 않고 경고, 나머지 달로 계산
    const msg=()=>page.textContent('#msg'), n=()=>page.$$eval('#tbody tr',r=>r.length);
    assert.match(await msg(),/실거래를 못 받은 달이 있어요\(2026\.05, 2026\.06\)/,'무응답 달 + 총 5건인데 0건 온 달');assert.match(await page.textContent('#subline'),/못 받은 달 2026\.05/);
    assert.equal(await n(),2,'2026.10 두 건만');
    assert.equal(HITS['202605'],3,'세 번 시도');assert.equal(HITS['202604'],2,'한 번 끊긴 달은 다시 받아 통과');
    // 2) 서버가 돌아오면 못 받은 달을 다시 받아 4건, 경고 사라짐
    DOWN.clear();SHORT.clear();const h4=HITS['202604'];await page.click('#go');await idle();
    assert.equal(await n(),4);assert.doesNotMatch(await page.textContent('#subline'),/못 받은 달/);assert.equal(HITS['202604'],h4,'받은 달은 다시 안 받음');
    // 3) 예전에 저장된 빈 달은 안 믿고, 새로 저장한 빈 달은 믿음
    const seed=v=>page.evaluate(v=>new Promise(res=>{const q=indexedDB.open('arap-rtms',1);q.onsuccess=()=>{const t=q.result.transaction('months','readwrite');t.objectStore('months').put(v,'아파트|t|');t.oncomplete=()=>ArapRtmsCache.get('아파트|t|','202401').then(res);};}),v);
    const now=Date.now();
    assert.equal(await seed({t:now,items:[]}),null);assert.equal(await seed({t:now,items:Array(1000).fill({})}),null);
    assert.equal((await seed({t:now,items:[{}]})).length,1);assert.deepEqual(await seed({t:now,v:2,items:[]}),[]);
    // 4) 응답 판별, 건수 모자람
    const k=t=>page.evaluate(t=>ArapRtmsCache.classify(t),t);
    assert.equal(await k('error code: 522'),'bad');assert.equal(await k(''),'bad');assert.equal(await k(xml([]).slice(0,-20)),'bad','끊긴 XML');
    assert.equal(await k(xml([])),'ok','진짜 0건');assert.equal(await k('<errMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</errMsg>'),'final');
    const fp=t=>page.evaluate(t=>ArapRtmsCache.fetchPage(async()=>t,'x',2,async()=>{}).then(()=>'text',e=>e.message),t);
    assert.match(await fp('error code: 522'),/522/);assert.match(await fp('<response><header><resultCode>000</resultCode></header></response>'),/응답하지 않았어요/,'총건수 없는 성공 코드는 0건 아님');
    assert.equal(await fp('<response><header><resultCode>22</resultCode></header></response>'),'text');
    assert.deepEqual(errors,[]);
    console.log('rtms_fail OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

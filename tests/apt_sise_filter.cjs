// m41z7ewj.html — 거래표 동, 층 드롭다운 거르기 (2026-12-06): 보기만 거르고 최저/중간/최고는 그대로, 정렬과 따로, 복사 제목 줄에 드롭다운 글자 안 섞임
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
const xml=items=>`<?xml version="1.0"?><response><header><resultCode>000</resultCode></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;
const rone=ym=>({SttsApiTblData:[{head:[]},{row:[{CLS_ID:530038,DTA_VAL:ym==='202605'?98:100,CLS_FULLNM:'서울>강남지역>동남권>강남구'},{CLS_ID:500008,DTA_VAL:100,CLS_FULLNM:'서울'}]}]});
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

    const dates=()=>page.$$eval('#tbody tr',rs=>rs.map(r=>r.children[1].textContent.trim()));
    const opts=k=>page.$$eval(`#mainTbl th[data-k="${k}"] select option`,o=>o.map(x=>x.textContent));
    assert.equal((await dates()).length,4,'160.28㎡ 4건');
    // 1) 옵션: 보이는 면적대 거래의 동, 층만(106㎡ 2층은 숨김이라 없음)
    assert.deepEqual(await opts('dong'),['전체','9동','10동','(없음)']);
    assert.deepEqual(await opts('floor'),['전체','3층','5층','11층']);
    const mid0=(await page.textContent('#vMid')).trim(), arrows=()=>page.$$eval('#mainTbl th .ar',a=>a.map(x=>x.textContent).join('')),sort0=await arrows();
    // 2) 10동 고르기 → 10동 두 건만, 정렬은 안 바뀜, 계산 그대로
    await page.selectOption('#mainTbl th[data-k="dong"] select','10동');
    assert.deepEqual(await dates(),['2026.10.16','2026.05.12']);
    assert.equal(await arrows(),sort0,'드롭다운 누르기는 정렬 아님');
    assert.equal((await page.textContent('#vMid')).trim(),mid0,'최저/중간/최고 그대로');
    assert.match(await page.textContent('#bandInfo'),/2건 표시.*10동 아닌 2건 숨김/);
    // 3) 층까지 같이 → 10동 5층 한 건
    await page.selectOption('#mainTbl th[data-k="floor"] select','5');
    assert.deepEqual(await dates(),['2026.05.12']);
    // 4) 정렬해도 거르기 유지
    await page.click('#mainTbl th[data-k="date"]');
    assert.deepEqual(await dates(),['2026.05.12']);
    // 5) 복사 제목 줄에 드롭다운 글자 안 섞임
    await page.click('#tbody tr td:nth-child(2)');
    const head0=(await page.evaluate(()=>{const dt=new DataTransfer();document.dispatchEvent(new ClipboardEvent('copy',{clipboardData:dt,bubbles:true,cancelable:true}));return dt.getData('text/plain');})).split('\n')[0].split('\t');
    assert.equal(head0[2],'동');assert.equal(head0[3],'층');
    // 6) 전체로 되돌리기
    await page.selectOption('#mainTbl th[data-k="dong"] select','');await page.selectOption('#mainTbl th[data-k="floor"] select','');
    assert.equal((await dates()).length,4);assert.equal(await page.textContent('#bandInfo'),'4건 표시, 집계 면적대 밖 1건 숨김 (계산은 그대로)');
    if(process.env.SHOT){await page.selectOption('#mainTbl th[data-k="dong"] select','10동');await page.locator('#mainTbl').screenshot({path:process.env.SHOT});}
    assert.deepEqual(errors,[]);
    console.log('apt_sise_filter OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

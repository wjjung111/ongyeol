// m41z7ewj.html — 폰에서 스크롤·확대해도 본건 주소·동·호가 화면 위에 보이는지 (2026-12-23)
// 네트워크 없이 가짜 응답. PLAYWRIGHT_MODULE=/path/to/playwright node tests/apt_sise_subjbar.cjs  (SUBJ_SHOT=폴더 → 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});

const PNU_ADDR='1168011000103690000',PNU_UNIT='1168011000103690001';
const deal=(d,amt,area,floor,apt,bubun)=>`<item><aptNm>${apt}</aptNm><umdNm>압구정동</umdNm><jibun>369${bubun?'-'+bubun:''}</jibun><dealYear>2026</dealYear><dealMonth>10</dealMonth><dealDay>${d}</dealDay>`
  +`<dealAmount>${amt}</dealAmount><excluUseAr>${area}</excluUseAr><floor>${floor}</floor><sggCd>11680</sggCd><umdCd>11000</umdCd><landCd>0</landCd><bonbun>0369</bonbun><bubun>${String(bubun||0).padStart(4,'0')}</bubun></item>`;
const RTMS_202610=[deal(16,'900,000','160.28',11,'현대2차(10,11동)',1),deal(9,'880,000','160.28',5,'현대2차(10,11동)',1),deal(3,'660,000','131.48',3,'현대2차(10,11동)',1),
  deal(2,'700,000','160.29',7,'현대1차(12,13동)',0)];
const xml=items=>`<?xml version="1.0"?><response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;
const bodyOf=list=>({response:{header:{resultCode:'00'},body:{items:list.length?{item:list}:'',totalCount:list.length,pageNo:1}}});
// 건축물대장: 주소 필지(369)는 12, 13동 / 실거래 필지(369-1)는 제10동, 제11동
const TITLES={[PNU_ADDR]:['제12동','제13동'],[PNU_UNIT]:['제10동','제11동']};
const UNITS={[PNU_UNIT+'|제10동']:[{hoNm:'203호',flrNo:'2'},{hoNm:'204호',flrNo:'2'},{hoNm:'1204호',flrNo:'12'}]};
function bld(u){
  const op=u.searchParams.get('op'),pnu=u.searchParams.get('pnu'),dong=u.searchParams.get('dongNm')||'',ho=u.searchParams.get('hoNm')||'';
  if(op==='getBrTitleInfo')return bodyOf((TITLES[pnu]||[]).map((d,i)=>({dongNm:d,mainAtchGbCdNm:'주건축물',regstrGbCdNm:'집합',platPlc:'서울특별시 강남구 압구정동 369',
    hhldCnt:String(84+i*12),grndFlrCnt:String(12+i),ugrndFlrCnt:'1',useAprDay:i?'19790310':'19780815',mgmBldrgstPk:pnu+i})));
  // 단지 정보(2026-11-24): 369-1 필지만 총괄표제부(주차 옥내 100 + 옥외 60)
  if(op==='getBrRecapTitleInfo')return bodyOf(pnu===PNU_UNIT?[{bldNm:'현대아파트',hhldCnt:'180',useAprDay:'',indrAutoUtcnt:'100',oudrAutoUtcnt:'60'}]:[]);
  if(op==='getBrExposInfo')return bodyOf((UNITS[pnu+'|'+dong]||[]).map(x=>Object.assign({dongNm:dong,flrGbCdNm:'지상'},x)));
  if(op==='getBrExposPubuseAreaInfo'){
    if(pnu===PNU_UNIT&&dong==='제10동'&&ho==='204호')return bodyOf([
      {dongNm:'제10동',hoNm:'204호',exposPubuseGbCdNm:'전유',mainAtchGbCdNm:'주건축물',area:'160.28',flrNo:'2',flrGbCdNm:'지상',mainPurpsCdNm:'공동주택'},
      {dongNm:'제10동',hoNm:'204호',exposPubuseGbCdNm:'공용',mainAtchGbCdNm:'주건축물',area:'25.1',flrNo:'2',flrGbCdNm:'지상'}]);
    return bodyOf([]);
  }
  return bodyOf([]);
}
const RONE={SttsApiTblData:[{head:[]},{row:[{CLS_ID:530038,DTA_VAL:100,CLS_FULLNM:'서울>강남지역>동남권>강남구'},{CLS_ID:500008,DTA_VAL:100,CLS_FULLNM:'서울'}]}]};

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const page=await browser.newPage({viewport:{width:+(process.env.W||840),height:900},hasTouch:true,isMobile:true,deviceScaleFactor:1}),errors=[],bldCalls=[];page.on('pageerror',e=>errors.push(e.message));
    const cors={'Access-Control-Allow-Origin':'*'};
    await page.route('**/*',r=>{
      const url=r.request().url();
      if(url.startsWith(base))return r.continue();
      const u=new URL(url);
      if(u.hostname==='api.vworld.kr')return r.fulfill({headers:cors,contentType:'application/json',
        body:JSON.stringify({response:{status:'OK',result:{items:[/369-1/.test(u.searchParams.get('query'))?{id:PNU_UNIT,address:{parcel:'서울특별시 강남구 압구정동 369-1'}}:{id:PNU_ADDR,address:{parcel:'서울특별시 강남구 압구정동 369'}}]}}})});
      if(u.pathname==='/rone')return r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(RONE)});
      if(u.pathname==='/rtms')return r.fulfill({headers:cors,contentType:'application/xml',body:xml(u.searchParams.get('DEAL_YMD')==='202610'?RTMS_202610:[])});
      if(u.pathname==='/bld'){bldCalls.push(u.searchParams.get('op')+' '+u.searchParams.get('pnu'));return r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(bld(u))});}
      return r.abort();
    });
    await page.addInitScript(()=>{localStorage.setItem('arap-access-aptsise','8a67189c846429231c649d3964b4b1a77e0ddff017325ea8597eb51ad9b3040c');localStorage.setItem('arap-user-name','테스트');}); // 접속코드·이름 통과
    await page.goto(base+'/m41z7ewj.html');
    const fill=async(id,v)=>{await page.fill('#'+id,'');if(v)await page.type('#'+id,v);};
    const run=async()=>{await page.click('#go');await page.waitForFunction(()=>document.getElementById('go').textContent==='계산',null,{timeout:20000});};
    await fill('address','서울 강남구 압구정동 369-1');await fill('dong','10');await fill('ho','204');await fill('area','');await fill('wdate','20261123');

    await run();
    const bar=()=>page.evaluate(()=>{const b=document.getElementById('subjBar'),r=b.getBoundingClientRect(),v=visualViewport,t=document.querySelector('.ttop').getBoundingClientRect().bottom;
      return {hidden:b.hidden,text:b.textContent,l:r.left-v.offsetLeft,t:r.top-v.offsetTop,w:r.width,vw:v.width,h:r.height,scale:v.scale,off:[v.offsetLeft,v.offsetTop],tt:t-v.offsetTop};});
    const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1.5,m+' '+a+' / '+b);
    const shot=async n=>{if(process.env.SUBJ_SHOT)await page.screenshot({path:path.join(process.env.SUBJ_SHOT,n+'.png')});};
    const cdp=await page.context().newCDPSession(page);
    for(const [w,h] of [[840,900],[375,800]]){
      await page.setViewportSize({width:w,height:h});
      await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(300);
      assert.equal((await bar()).hidden,true,'맨 위에선 입력 칸이 보이므로 숨김 '+w);
      await page.evaluate(()=>document.getElementById('mainTbl').scrollIntoView());await page.waitForTimeout(300);
      let b=await bar();
      assert.equal(b.hidden,false,'스크롤하면 보임 '+w);
      assert.match(b.text,/압구정동 369-1.*10동 204호 2층 전용 160\.28㎡/);
      near(b.t,b.tt,'상단바 바로 아래');near(b.l,0,'왼쪽');near(b.w,b.vw,'폭');
      await shot('scroll'+w);
      // 손가락 확대 후 오른쪽·아래로 옮긴 화면(사용자 캡처 상황): 보이는 부분 맨 위에 그대로
      // 두 손가락 벌리기(가운데 고정점을 오른쪽 아래에 둠)
      const cx=w-150,cy=h-150,touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:cx-d,y:cy,id:0},{x:cx+d,y:cy,id:1}]});
      await touch('touchStart',30);for(let d=35;d<=120;d+=5){await touch('touchMove',d);await page.waitForTimeout(16);}await touch('touchEnd');await page.waitForTimeout(500);
      b=await bar();
      assert.ok(b.scale>1.3&&b.off[1]>48,'확대됨 '+JSON.stringify(b));
      assert.equal(b.hidden,false);near(b.t,0,'확대: 위');near(b.l,0,'확대: 왼쪽');near(b.w,b.vw,'확대: 폭');
      await shot('zoom'+w);
      await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await page.waitForTimeout(200);
    }
    // PC(마우스, 넓은 화면)는 그대로
    const pc=await browser.newContext({viewport:{width:1400,height:800}});
    const p2=await pc.newPage();await p2.addInitScript(()=>{localStorage.setItem('arap-access-aptsise','8a67189c846429231c649d3964b4b1a77e0ddff017325ea8597eb51ad9b3040c');localStorage.setItem('arap-user-name','테스트');});
    await p2.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());await p2.goto(base+'/m41z7ewj.html');
    assert.equal(await p2.evaluate(()=>matchMedia('(pointer:coarse)').matches||matchMedia('(max-width:1100px)').matches),false);
    assert.equal(await p2.isVisible('#subjBar'),false);
    assert.deepEqual(errors,[]);
    console.log('apt_sise_subjbar OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

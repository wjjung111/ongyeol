// m41z7ewj.html — 여러 필지 단지(이촌동 한가람: 404 외 7필지) 실거래 (2026-12-07)
// 실거래는 동마다 다른 지번(404·405·409…)으로 신고된다. 부속지번 409로 넣어도, 409에 거래가 있어도 단지 전체 지번의 거래를 모은다.
// 다른 단지(같은 동 300번지) 거래는 섞이지 않는다.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/apt_sise_multi_parcel.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
const P=j=>'11170129001'+String(j).padStart(4,'0')+'0000';
const deal=(d,amt,area,floor,apt,jb)=>`<item><aptNm>${apt}</aptNm><umdNm>이촌동</umdNm><jibun>${jb}</jibun><dealYear>2026</dealYear><dealMonth>10</dealMonth><dealDay>${d}</dealDay>`
  +`<dealAmount>${amt}</dealAmount><excluUseAr>${area}</excluUseAr><floor>${floor}</floor><sggCd>11170</sggCd></item>`;
const RTMS=[deal(1,'250,000','84.9',5,'한가람',404),deal(2,'240,000','84.9',3,'한가람',405),deal(3,'245,000','84.9',7,'한가람',409),deal(4,'150,000','84.9',2,'다른아파트',300)];
const xml=items=>`<?xml version="1.0"?><response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;
const bodyOf=list=>({response:{header:{resultCode:'00'},body:{items:list.length?{item:list}:'',totalCount:list.length,pageNo:1}}});
const T=(d,jb,pk)=>({dongNm:d,mainAtchGbCdNm:'주건축물',regstrGbCdNm:'집합',bldNm:'한가람아파트',platPlc:'서울특별시 용산구 이촌동 '+jb+'번지',hhldCnt:'100',grndFlrCnt:'21',ugrndFlrCnt:'1',useAprDay:'19980918',mgmBldrgstPk:pk});
const TITLES={[P(404)]:[T('201동',404,'a1')],[P(405)]:[T('207동',405,'b7')],[P(409)]:[T('213동',409,'c13')]};
const AT=jb=>({atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:String(jb).padStart(4,'0'),atchJi:'0000'});
const ATCH={[P(404)]:[AT(405),AT(409)],[P(409)]:[AT(404),AT(405)],[P(405)]:[AT(404)]};
function bld(u){const op=u.searchParams.get('op'),pnu=u.searchParams.get('pnu');
  if(op==='getBrTitleInfo')return bodyOf(TITLES[pnu]||[]);
  if(op==='getBrRecapTitleInfo')return bodyOf(pnu===P(404)?[{bldNm:'한가람아파트',platPlc:'서울특별시 용산구 이촌동 404번지',hhldCnt:'2036',mainBldCnt:'20',mgmBldrgstPk:'1004148',useAprDay:'19980918'}]:[]);
  if(op==='getBrAtchJibunInfo')return bodyOf(ATCH[pnu]||[]);
  return bodyOf([]);}
const RONE={SttsApiTblData:[{head:[]},{row:[{CLS_ID:530038,DTA_VAL:100,CLS_FULLNM:'서울>강북지역>도심권>용산구'},{CLS_ID:500008,DTA_VAL:100,CLS_FULLNM:'서울'}]}]};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    for(const jb of [409,404]){
      const page=await browser.newPage(),errors=[],ymds=[];page.on('pageerror',e=>errors.push(e.message));
      const cors={'Access-Control-Allow-Origin':'*'};
      await page.route('**/*',r=>{const url=r.request().url();if(url.startsWith(base))return r.continue();const u=new URL(url);
        if(u.hostname==='api.vworld.kr'){const m=(u.searchParams.get('query')||'').match(/(\d+)\s*$/);const j=m?+m[1]:jb;
          return r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify({response:{status:'OK',result:{items:[{id:P(j),address:{parcel:'서울특별시 용산구 이촌동 '+j}}]}}})});}
        if(u.pathname==='/rone')return r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(RONE)});
        if(u.pathname==='/rtms'){ymds.push(u.searchParams.get('DEAL_YMD'));}
        if(u.pathname==='/rtms')return r.fulfill({headers:cors,contentType:'application/xml',body:xml(u.searchParams.get('DEAL_YMD')==='202610'?RTMS:[])});
        if(u.pathname==='/bld')return r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(bld(u))});
        return r.abort();});
      await page.addInitScript(()=>{localStorage.setItem('arap-access-aptsise','8a67189c846429231c649d3964b4b1a77e0ddff017325ea8597eb51ad9b3040c');localStorage.setItem('arap-user-name','테스트');});
      await page.goto(base+'/m41z7ewj.html');
      const fill=async(id,v)=>{await page.fill('#'+id,'');if(v)await page.type('#'+id,v);};
      await fill('address','서울특별시 용산구 이촌동 '+jb);await fill('dong','');await fill('ho','');await fill('area','84.9');await fill('wdate','20261123');
      await page.click('#go');await page.waitForFunction(()=>document.getElementById('go').textContent==='계산',null,{timeout:20000});
      const sub=await page.textContent('#subline');
      assert.match(sub,/집계 <?b?>?3/,jb+'로 넣어도 단지 세 필지(404·405·409) 거래 3건, 다른 단지 제외 — '+sub+' / '+await page.textContent('#msg'));
      assert.notEqual((await page.textContent('#vMid')).trim(),'-');
      if(jb===404){
        // 조회 기간 7년(2026-12-07): 작성일 2026.11 기준 2019.11 달까지 실거래를 받는다
        await page.selectOption('#lookYears','7');ymds.length=0;
        await page.click('#go');await page.waitForFunction(()=>document.getElementById('go').textContent==='계산',null,{timeout:30000});
        assert.equal(ymds.sort()[0],'201911');assert.equal(new Set(ymds).size,85-37+3,'3년치는 앞 계산에서 받아 둔 것을 다시 씀(최근 3개월만 새로)');
        await page.reload();assert.equal(await page.inputValue('#lookYears'),'7','새로고침해도 7년');
      }
      assert.deepEqual(errors,[]);await page.close();console.log(jb+' OK');
    }
    console.log('apt_sise_multi_parcel: OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

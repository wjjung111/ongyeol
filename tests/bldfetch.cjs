// 건축물대장 프록시 호출 안전장치(arap_bldfetch.js) 검증 — 2026-11-30 「요즘 건축물대장 조회 오류가 잦다」
//  1) 엔진(Node): 일시 장애(5xx·XML 타임아웃·네트워크) 자동 재시도 / 일일 한도·키 오류는 바로 안내 / 동시 4개 제한 / 같은 URL 기억
//  2) 화면(Playwright): 건축물대장.html — 첫 표제부 호출이 502여도 결과가 뜨고 수동 붙여넣기 창이 안 뜸,
//     / 일일 한도 초과면 다시 부르지 않고 「하루 호출 한도」 안내 (집건 불러오기·건물 비교는 jiphap_bldrgst·jiphap_bldcmp)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/bldfetch.cjs
const fs=require('fs'),path=require('path'),http=require('http'),vm=require('vm'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const SRC=fs.readFileSync(path.join(root,'arap_bldfetch.js'),'utf8');
const OK={response:{header:{resultCode:'00',resultMsg:'NORMAL SERVICE'},body:{items:{item:[{bldNm:'A'}]},totalCount:1,pageNo:1}}};
const XML_TO='<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_TIMEOUT_ERROR</returnAuthMsg><returnReasonCode>05</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>';
const XML_QUOTA='<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</returnAuthMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>';
const XML_KEY='<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>';

function engine(seq,opt){ // seq: 호출마다 돌려줄 응답 [{status,body}|'neterr'] (끝나면 마지막 것 반복)
  const st={calls:0,active:0,maxActive:0};
  const fetch=(u)=>{const r=seq[Math.min(st.calls,seq.length-1)];st.calls++;st.active++;st.maxActive=Math.max(st.maxActive,st.active);
    return new Promise((res,rej)=>setTimeout(()=>{st.active--;
      if(r==='neterr')return rej(new TypeError('Failed to fetch'));
      const body=typeof r.body==='string'?r.body:JSON.stringify(r.body);
      res({status:r.status||200,text:()=>Promise.resolve(body)});},(opt&&opt.delay)||1));};
  const win={};const ctx={window:win,fetch,setTimeout,clearTimeout,AbortController,console:{warn(){}},JSON,Math,Promise,String,Error,Number};
  vm.runInNewContext(SRC,ctx);
  Object.assign(win.ArapBldFetch._cfg,{wait:[5,5],waitRate:[5,5],jitter:0});
  return {F:win.ArapBldFetch,st};
}
async function engineTests(){
  let e,r;
  // 502 → 성공
  e=engine([{status:502,body:'<html>bad gateway</html>'},{body:OK}]);
  r=await e.F.json('u1');assert.equal(r.response.body.items.item[0].bldNm,'A');assert.equal(e.st.calls,2);
  // XML 타임아웃(200) 두 번 → 세 번째 성공
  e=engine([{body:XML_TO},{body:XML_TO},{body:OK}]);
  r=await e.F.json('u2');assert.equal(e.st.calls,3);
  // 네트워크 오류 → 성공
  e=engine(['neterr',{body:OK}]);
  await e.F.json('u3');assert.equal(e.st.calls,2);
  // 계속 500 → 3번 하고 「다시 조회」 안내
  e=engine([{status:500,body:{error:'x'}}]);
  await assert.rejects(e.F.json('u4'),err=>{assert.equal(err.kind,'temp');assert.match(err.message,/3번 다시 시도/);assert.match(err.message,/HTTP 500/);return true;});
  assert.equal(e.st.calls,3);
  // 일일 한도 초과 — 다시 하지 않고 바로 안내
  e=engine([{body:XML_QUOTA}]);
  await assert.rejects(e.F.json('u5'),err=>{assert.equal(err.kind,'quota');assert.match(err.message,/하루 호출 한도/);assert.match(err.message,/LIMITED_NUMBER/);return true;});
  assert.equal(e.st.calls,1);
  // 인증키 문제 — 바로 안내
  e=engine([{body:XML_KEY}]);
  await assert.rejects(e.F.json('u6'),err=>err.kind==='key'&&/DATAGO_KEY/.test(err.message));
  assert.equal(e.st.calls,1);
  // 429 → 잠시 뒤 성공
  e=engine([{status:429,body:'API rate limit exceeded'},{body:OK}]);
  await e.F.json('u7');assert.equal(e.st.calls,2);
  // 프록시 자체 오류(400 pnu) — 다시 하지 않음
  e=engine([{status:400,body:{error:'pnu 19자리 필요'}}]);
  await assert.rejects(e.F.json('u8'),err=>err.kind==='bad'&&/pnu 19자리/.test(err.message));
  assert.equal(e.st.calls,1);
  // JSON 안의 resultCode 오류(타임아웃) 도 재시도
  e=engine([{body:{response:{header:{resultCode:'05',resultMsg:'SERVICE TIMEOUT'}}}},{body:OK}]);
  await e.F.json('u9');assert.equal(e.st.calls,2);
  // 동시 호출 4개 제한 + 같은 URL은 한 번만
  e=engine([{body:OK}],{delay:20});
  await Promise.all(Array.from({length:10},(_,i)=>e.F.json('p'+i)));
  assert.ok(e.st.maxActive<=4,'동시 '+e.st.maxActive);assert.equal(e.st.calls,10);
  await e.F.json('p3');assert.equal(e.st.calls,10,'성공한 URL은 다시 부르지 않음');
  // 기억한 응답을 고쳐도 다음 응답은 깨끗
  const a=await e.F.json('p1');a.response.body.items.item.push({bldNm:'Z'});
  assert.equal((await e.F.json('p1')).response.body.items.item.length,1);
  console.log('엔진 OK');
}

async function screenTests(){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
    if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
    res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  const PNU='1168011000100100000';
  const hub=arr=>({response:{header:{resultCode:'00'},body:{items:{item:arr},numOfRows:200,pageNo:1,totalCount:arr.length}}});
  const T=d=>({regstrGbCdNm:'집합',regstrKindCdNm:'표제부',mainAtchGbCdNm:'주건축물',platPlc:'서울특별시 강남구 대치동 10번지',bun:'0010',ji:'0000',bldNm:'테스트아파트',dongNm:d,
    mainPurpsCdNm:'공동주택',etcPurps:'아파트',strctCdNm:'철근콘크리트구조',useAprDay:'20000101',grndFlrCnt:'25',ugrndFlrCnt:'2',totArea:'10000',hhldCnt:'100'});
  try{
    // ── 건축물대장.html ──
    {
      const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];let titleCalls=0;
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.route('**/*',r=>{const u=r.request().url();
        if(u.startsWith(base))return r.continue();
        if(u.startsWith('https://api.vworld.kr'))return r.fulfill({json:{response:{status:'OK',result:{items:[{id:PNU,title:'서울특별시 강남구 대치동 10',address:{parcel:'서울특별시 강남구 대치동 10'}}]}}}});
        if(u.includes('workers.dev/bld')){const sp=new URL(u).searchParams,op=sp.get('op');
          if(op==='getBrTitleInfo'){titleCalls++;if(titleCalls===1)return r.fulfill({status:502,contentType:'text/html',body:'<html>502 Bad Gateway</html>'});return r.fulfill({json:hub([T('101동')])});}
          if(op==='getBrExposInfo')return r.fulfill({json:hub([{dongNm:'101동',hoNm:'101호',flrNo:'1',flrGbCdNm:'지상'}])});
          return r.fulfill({json:hub([])});}
        if(u.startsWith('https://script.google.com'))return r.fulfill({json:{ok:true}});
        return r.abort();});
      await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
      await page.goto(base+'/건축물대장.html',{waitUntil:'domcontentloaded'});
      await page.fill('#q','대치동 10');
      await page.click('#btnGo');
      await page.waitForFunction(()=>/테스트아파트/.test(document.getElementById('result').innerText),null,{timeout:20000});
      assert.equal(titleCalls,2,'502 뒤 자동으로 한 번 더');
      assert.equal(await page.$eval('#fallbackPanel',e=>e.hidden),true,'수동 붙여넣기 창이 뜨지 않음');
      assert.deepEqual(errors,[]);
      await ctx.close();
      console.log('건축물대장.html OK');
    }
    // ── 건축물대장.html: 한도 초과면 알아듣는 안내 ──
    {
      const ctx=await browser.newContext(),page=await ctx.newPage();let titleCalls=0;
      await ctx.route('**/*',r=>{const u=r.request().url();
        if(u.startsWith(base))return r.continue();
        if(u.startsWith('https://api.vworld.kr'))return r.fulfill({json:{response:{status:'OK',result:{items:[{id:PNU,title:'서울특별시 강남구 대치동 10',address:{parcel:'서울특별시 강남구 대치동 10'}}]}}}});
        if(u.includes('workers.dev/bld')){if(new URL(u).searchParams.get('op')==='getBrTitleInfo')titleCalls++;return r.fulfill({contentType:'text/xml',body:XML_QUOTA});}
        if(u.startsWith('https://script.google.com'))return r.fulfill({json:{ok:true}});
        return r.abort();});
      await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
      await page.goto(base+'/건축물대장.html',{waitUntil:'domcontentloaded'});
      await page.fill('#q','대치동 10');
      await page.click('#btnGo');
      await page.waitForFunction(()=>/하루 호출 한도/.test(document.body.innerText),null,{timeout:20000});
      assert.equal(titleCalls,1,'한도 초과는 다시 부르지 않음');
      assert.equal(await page.$eval('#fallbackPanel',e=>e.hidden),true);
      await ctx.close();
      console.log('건축물대장.html 한도 안내 OK');
    }
  }finally{await browser.close();server.close();}
}

(async()=>{
  await engineTests();
  if(process.env.SKIP_BROWSER)return;
  await screenTests();
  console.log('bldfetch 통과');
})().catch(e=>{console.error(e);process.exit(1);});

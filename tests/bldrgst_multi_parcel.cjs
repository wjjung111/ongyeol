// 여러 필지 대단지 — 동 표제부가 관련지번 필지에 따로 등록된 경우(이촌동 404 한가람: 201~203동은 404, 213동은 409)
// 대표지번 조회만으로 213동까지 보이고, 213동 호 목록·전유면적은 409 필지로 조회되는지
//  1) 건축물대장.html  2) arap_bldrgst.js(ArapBldrgst.load/hoList — 집건 불러오기·아파트 시점수정 단지 정보가 같이 씀)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/bldrgst_multi_parcel.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const P404='1117012900104040000',P409='1117012900104090000',P410='1117012900104100000',P20='1117012700100200000';
const hub=arr=>({response:{header:{resultCode:'00'},body:{items:{item:arr},numOfRows:200,pageNo:1,totalCount:arr.length}}});
const T=(d,jb,nm,pk)=>({regstrGbCdNm:'집합',regstrKindCdNm:'표제부',mainAtchGbCdNm:'주건축물',platPlc:'서울특별시 용산구 이촌동 '+jb+'번지',bun:String(jb).padStart(4,'0'),ji:'0000',
  bldNm:nm||'한가람아파트',dongNm:d,totArea:'10000',grndFlrCnt:'21',ugrndFlrCnt:'1',hhldCnt:'100',hoCnt:'0',useAprDay:'19980101',mainPurpsCdNm:'공동주택',mgmBldrgstPk:pk});
const BY={[P404]:[T('203동',404,0,'a3'),T('201동',404,0,'a1'),T('202동',404,0,'a2')],
  [P409]:[T('213동',409,0,'b13'),T('212동',409,0,'b12'),T('',409,'이촌상가','x1'),T('201동',409,0,'a1')],   // 다른 건물·이미 받은 동은 빼야 함
  [P410]:[],[P20]:[]};
const RECAP={regstrGbCdNm:'집합',regstrKindCdNm:'총괄표제부',platPlc:'서울특별시 용산구 이촌동 404번지',bun:'0404',ji:'0000',bldNm:'한가람아파트',platArea:'57016.5',mainBldCnt:'20',hhldCnt:'2036',mgmBldrgstPk:'1004148'};
const ATCH=[{atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:'0409',atchJi:'0000'},{atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:'0410',atchJi:'0000'},
  {atchBjdongCd:'12700',atchPlatGbCd:'0',atchBun:'0020',atchJi:'0000'},{atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:'0409',atchJi:'0000'}];
const ATCH409=[{atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:'0410',atchJi:'0000'},{atchBjdongCd:'12900',atchPlatGbCd:'0',atchBun:'0404',atchJi:'0000'}];
function route(calls){return r=>{const u=r.request().url();
  if(u.startsWith('https://api.vworld.kr')){const q=new URL(u).searchParams.get('query')||'';calls.push('vw|'+q);
    // 「이촌동 404」 검색엔 404-1·404-2도 같이 온다(브이월드) — 정확히 같은 필지만 골라 바로 조회해야 함
    const it=/409/.test(q)?[{id:P409,address:{parcel:'서울특별시 용산구 이촌동 409'}}]
      :[{id:P404.slice(0,15)+'0001',address:{parcel:'서울특별시 용산구 이촌동 404-1'}},{id:P404,address:{parcel:'서울특별시 용산구 이촌동 404'}},{id:P404.slice(0,15)+'0002',address:{parcel:'서울특별시 용산구 이촌동 404-2'}}];
    return r.fulfill({json:{response:{status:'OK',result:{items:it}}}});}
  if(u.includes('workers.dev/bld')){const sp=new URL(u).searchParams,op=sp.get('op'),pnu=sp.get('pnu'),d=sp.get('dongNm');calls.push(op+'|'+pnu+'|'+(d||''));
    if(op==='getBrTitleInfo')return r.fulfill({json:hub(BY[pnu]||[])});
    if(op==='getBrRecapTitleInfo')return r.fulfill({json:hub(pnu===P404?[RECAP]:[])});
    if(op==='getBrAtchJibunInfo')return r.fulfill({json:hub(pnu===P404?ATCH:pnu===P409?ATCH409:[])});
    if(op==='getBrExposInfo'){const ok=(BY[pnu]||[]).some(t=>t.dongNm===d);return r.fulfill({json:hub(ok?[{dongNm:d,hoNm:'101호',flrNo:'1',flrGbCdNm:'지상'},{dongNm:d,hoNm:'102호',flrNo:'1',flrGbCdNm:'지상'}]:[])});}
    if(op==='getBrJijiguInfo')return r.fulfill({json:hub([])});
    if(op==='getBrFlrOulnInfo')return r.fulfill({json:hub((BY[pnu]||[]).filter(t=>t.dongNm).map(t=>({dongNm:t.dongNm,flrGbCdNm:'지상',flrNo:'1',flrNoNm:'1층',mainAtchGbCdNm:'주건축물',area:pnu===P409?'409':'404'})))});
    return r.fulfill({json:hub([])});}
  if(u.startsWith('http://127.0.0.1'))return r.continue();
  return r.abort();};}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  try{
    // 1) 건축물대장.html
    {const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.route('**/*',route(calls));
      await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
      await page.goto(base+'/건축물대장.html',{waitUntil:'domcontentloaded'});
      await page.fill('#q','이촌동 404');await page.click('#btnGo');
      await page.waitForSelector('#recapPanel',{state:'visible'});
      const dongs=await page.$$eval('#tblRecapDong .recap-dong td:nth-child(3)',a=>a.map(x=>x.textContent));
      assert.deepEqual(dongs,['201동','202동','203동','212동','213동']);   // 이촌상가(다른 건물)·중복 201동 제외
      assert.match(await page.$eval('#status',e=>e.textContent),/관련지번 필지에 등록된 2개 동 포함/);
      await page.waitForFunction(()=>document.querySelectorAll('#hoSel option').length>1);
      // 213동 줄 클릭 → 호 목록은 409 필지로
      await page.click('#tblRecapDong .recap-dong:nth-child(6)');
      await page.waitForFunction(()=>document.getElementById('hoDongSel').value==='213동');
      await page.waitForFunction(()=>document.querySelectorAll('#hoSel option').length===3);
      assert.ok(calls.includes('getBrExposInfo|'+P409+'|213동'),calls.join('\n'));
      // 동명세·층별 — 213동은 409 대지위치·409 층별
      assert.match(await page.$eval('#tblDong',e=>e.innerText),/이촌동 409/);
      assert.match(await page.$eval('#tblFlr',e=>e.innerText),/\b409\b/);
      // 201동은 그대로 404
      await page.click('#tblRecapDong .recap-dong:nth-child(2)');
      await page.waitForFunction(()=>document.getElementById('hoDongSel').value==='201동');
      await page.waitForFunction(()=>document.querySelectorAll('#hoSel option').length===3);
      assert.ok(calls.includes('getBrExposInfo|'+P404+'|201동'));
      assert.equal(await page.$eval('#pick',e=>e.style.display),'none','404-1·404-2 후보를 묻지 않고 바로 조회');
      // 부속지번(409)으로 조회 → 대표지번(404)으로 단지 전체, 409에 등록된 동(212동)이 먼저 보임
      await page.fill('#q','이촌동 409');await page.click('#btnGo');
      await page.waitForFunction(()=>/대표지번으로 조회/.test(document.getElementById('status').textContent));
      assert.deepEqual(await page.$$eval('#tblRecapDong .recap-dong td:nth-child(3)',a=>a.map(x=>x.textContent)),['201동','202동','203동','212동','213동']);
      assert.match(await page.$eval('#tblRecap',e=>e.innerText),/404 외 3필지/);
      await page.waitForFunction(()=>document.getElementById('hoDongSel').value==='212동');
      assert.deepEqual(errors,[]);await ctx.close();console.log('건축물대장.html OK');}
    // 2) arap_bldrgst.js — 집건 「건축물대장 불러오기」·아파트 시점수정이 같이 씀
    {const ctx=await browser.newContext(),page=await ctx.newPage(),calls=[];
      await ctx.route('**/*',route(calls));
      await page.goto(base+'/test.html',{waitUntil:'domcontentloaded'}).catch(()=>{});
      await page.setContent('<html><body></body></html>');
      await page.addScriptTag({url:base+'/arap_bldfetch.js'});await page.addScriptTag({url:base+'/arap_bldrgst.js'});
      const r=await page.evaluate(async P=>{const st=await ArapBldrgst.load(P,'이촌동 404');const hl=await ArapBldrgst.hoList(P,'213동');
        return{dongs:st.dongs,ho:hl.list.map(x=>x.hoNm),recap:!!st.recap};},P404);
      assert.deepEqual(r.dongs,['201동','202동','203동','212동','213동']);
      assert.deepEqual(r.ho,['101호','102호']);assert.ok(r.recap);
      assert.ok(calls.includes('getBrExposInfo|'+P409+'|213동'));
      // 부속지번(409)으로 불러도 대표지번 단지 전체 + 동마다 제 필지로 호 조회
      const v=await page.evaluate(async P=>{const st=await ArapBldrgst.load(P,'이촌동 409');
        return{pnu:st.pnu,via:st.via,dongs:st.dongs,recap:!!st.recap,parcels:st.parcels.map(ArapBldrgst.pnuJibun),
          h201:(await ArapBldrgst.hoList(P,'201동')).list.length,h213:(await ArapBldrgst.hoList(P,'213동')).list.length};},P409);
      assert.equal(v.pnu,P404);assert.equal(v.via,P409);assert.ok(v.recap);
      assert.deepEqual(v.dongs,['201동','202동','203동','212동','213동']);
      assert.deepEqual(v.parcels,['404','409','410','20']);
      assert.equal(v.h201,2);assert.equal(v.h213,2);
      // 지번을 정확히 쓰면 비슷한 지번 후보(404-1, 404-2)는 빼고 하나로
      const c=await page.evaluate(()=>ArapBldrgst.search('서울특별시 용산구 이촌동 404'));
      assert.deepEqual(c.map(x=>x.id),[P404]);
      // 아파트 시점수정: 부속지번(409)으로 찾아도 대표지번(404)으로 신고된 실거래가 잡힘
      await page.addScriptTag({url:base+'/arap_apt_sise.js'});
      const f=await page.evaluate(()=>{const A=window.ArapAptSise||window.AptSise||Object.values(window).find(x=>x&&x.filterRtms);
        const rows=[{umdNm:'이촌동',jibun:'404',aptNm:'한가람',dealYear:'2026',dealMonth:'11',dealDay:'3',dealAmount:'250,000',excluUseAr:'84.9',floor:'5'},
          {umdNm:'이촌동',jibun:'300',aptNm:'다른단지',dealYear:'2026',dealMonth:'11',dealDay:'3',dealAmount:'150,000',excluUseAr:'84.9',floor:'5'}];
        return[A.filterRtms(rows,{umd:'이촌동',jibun:'409'}).trades.length,A.filterRtms(rows,{umd:'이촌동',jibun:'409',jibuns:['404','410']}).trades.length];});
      assert.deepEqual(f,[0,1]);
      await ctx.close();console.log('arap_bldrgst.js OK');}
    console.log('OK bldrgst_multi_parcel');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

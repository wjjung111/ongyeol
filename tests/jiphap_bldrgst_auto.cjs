// 집합건물 앱 — 등기를 「자동 인식」하면 등기 주소로 건축물대장을 바로 불러와 대상물건 칸을 채우는지 (2026-12-05)
//   단일: 첫 필지에 대장이 없으면 다음 필지로, 등기 동·호(902 ↔ 대장 0902호)까지 자동 선택, 등기·대장 전유면적이 다르면 알림
//   여러 호수: 등기에서 읽은 호마다 표의 같은 줄에 전유·공용 면적, 대장에 없는 호는 알림
//   AI·V-World·프록시 응답은 흉내
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_bldrgst_auto.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const PNU='1165010600113440000',PNU_SUB='1165010600113440001';
const hub=arr=>({response:{header:{resultCode:'00'},body:{items:{item:arr},numOfRows:200,pageNo:1,totalCount:arr.length}}});
const T=d=>({regstrGbCdNm:'집합',regstrKindCdNm:'표제부',mainAtchGbCdNm:'주건축물',platPlc:'서울특별시 서초구 방배동 1344번지 외 3필지',newPlatPlc:'서울특별시 서초구 서초대로1길 30',bldNm:'방배1차현대아파트',dongNm:d,mainPurpsCdNm:'공동주택',etcPurps:'아파트',strctCdNm:'철근콘크리트구조',totArea:'8123.45',grndFlrCnt:'13',ugrndFlrCnt:'1',useAprDay:'19870512',hhldCnt:'96'});
const HOS={'107동':['제9층 제902호','0901호','0101호'],'108동':['02가호','02나호']};   // 표기가 달라도 찾는지: 「제9층 제902호」(마지막 숫자), 가·나호(등기 전유면적으로)
const REG1={jibun:'서울특별시 서초구 방배동 1344-1 외 3필지',road:'서울특별시 서초구 서초대로1길 30',buildingName:'방배1차현대아파트',dong:'제107동',floor:'9',ho:'제902호',area:'59.90',landArea:'30.1',landRatioDenom:'24658',structure:'철근콘크리트조',owner:'한신명',mainUseJeonyu:'아파트',
  landParcels:[{jibun:'1344-1',area:'100'},{jibun:'방배동 1344',area:'24000'},{jibun:'1344-2',area:'300'},{jibun:'1344-3',area:'258'}]};
const REG2={jibun:'서울특별시 서초구 방배동 1344 외 3필지',owner:'한신명',units:[
  {dong:'107',floor:'9',ho:'901',area:'59.94',landArea:'30.1',mainUseJeonyu:'아파트'},{dong:'107',floor:'1',ho:'101',area:'84.96',landArea:'42',mainUseJeonyu:'아파트'},
  {dong:'108',floor:'2',ho:'201',area:'70.00',landArea:'35',mainUseJeonyu:'아파트'},{dong:'109',floor:'9',ho:'999',area:'10',landArea:'1',mainUseJeonyu:'아파트'}]};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    for(const mode of ['single','multi']){
      const ctx=await browser.newContext({viewport:{width:1400,height:1000}}),page=await ctx.newPage(),errors=[],asked=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
      await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
        if(u.startsWith('https://api.anthropic.com'))return r.fulfill({json:{content:[{type:'text',text:JSON.stringify(mode==='single'?REG1:REG2)}]}});
        if(u.startsWith('https://api.vworld.kr')){const q=new URL(u).searchParams.get('query')||'';asked.push(q);const sub=/1344-1$/.test(q);
          return r.fulfill({json:{response:{status:'OK',result:{items:[{id:sub?PNU_SUB:PNU,title:q,address:{parcel:q}}]}}}});}
        if(u.includes('workers.dev/bld')){const q=new URL(u).searchParams,op=q.get('op'),d=q.get('dongNm'),ho=q.get('hoNm');
          if(q.get('pnu')!==PNU)return r.fulfill({json:hub([])});            // 1344-1(대표지번 아님)엔 대장 없음
          if(op==='getBrTitleInfo')return r.fulfill({json:hub([T('107동'),T('108동')])});
          if(op==='getBrRecapTitleInfo')return r.fulfill({json:hub([{platPlc:'서울특별시 서초구 방배동 1344번지 외 3필지',bldNm:'방배1차현대아파트',mainBldCnt:'2',hhldCnt:'192',platArea:'24658',useAprDay:'19870512'}])});
          if(op==='getBrJijiguInfo')return r.fulfill({json:hub([{jijiguGbCdNm:'용도지역',jijiguCdNm:'제3종일반주거지역'}])});
          if(op==='getBrExposInfo')return r.fulfill({json:hub((HOS[d]||[]).map(h=>({dongNm:d,hoNm:h,flrNo:String(Number((h.match(/\d+/)||['0'])[0].slice(0,2))),flrGbCdNm:'지상',mainPurpsCdNm:'아파트'})))});
          if(op==='getBrExposPubuseAreaInfo')return r.fulfill({json:hub([
            {dongNm:d,hoNm:ho,exposPubuseGbCdNm:'전유',mainAtchGbCdNm:'주건축물',flrNo:String(Number((ho.match(/\d+/)||['0'])[0].slice(0,2))),flrGbCdNm:'지상',mainPurpsCdNm:'아파트',area:ho==='0101호'?'84.96':ho==='02나호'?'70':'59.94'},
            {dongNm:d,hoNm:ho,exposPubuseGbCdNm:'공용',mainAtchGbCdNm:'주건축물',flrNo:'1',flrGbCdNm:'지상',mainPurpsCdNm:'계단실',area:'15.3234'}])});
          return r.fulfill({json:hub([])});}
        if(u.startsWith('https://script.google.com')||u.startsWith('https://api.github.com'))return r.fulfill({json:{ok:true}});
        return u.startsWith(base)?r.continue():r.abort();});
      await page.addInitScript(([k,m])=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',m);sessionStorage.setItem('arap-jiphap-mode',m);localStorage.setItem(k,'sk-test');},['v2:appraisal-api-key',mode]);
      await page.goto(base+'/s3r86w8a.html');
      const scope=page.locator(mode==='single'?'#root':'#root-multi');
      await scope.getByText('1. 접수 · 대상물건',{exact:true}).click({timeout:60000});
      await scope.locator('input[type=file]').first().setInputFiles({name:'등기.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')});
      await scope.locator('button',{hasText:'자동 인식'}).click();
      const sels=scope.locator('text=동 / 호').locator('xpath=following-sibling::select');
      if(mode==='single'){
        await scope.locator('text=/→ 칸에 채웠습니다/').waitFor({timeout:20000});
        const form=scope.locator('xpath=//div[normalize-space(text())="대상물건 정보"]/.. | //div[normalize-space(text())="건물 개요 (의견서용)"]/..');
        const getF=async l=>form.locator(`xpath=.//span[normalize-space(text())="${l}"]/following-sibling::input[1]`).first().inputValue();
        assert.ok(asked.some(q=>/1344-1$/.test(q))&&asked.some(q=>/방배동 1344$/.test(q)),'첫 필지 → 다음 필지 순서로 조회: '+asked.join(' | '));
        assert.equal(await sels.nth(0).inputValue(),'107동');assert.equal(await sels.nth(1).inputValue(),'제9층 제902호');await scope.locator('text=/등기 호 902 → 대장 「제9층 제902호」로 맞춤/').waitFor({timeout:3000});
        assert.equal(await getF('지번주소'),REG1.jibun,'지번주소는 등기 값');
        assert.equal(await getF('동'),'107');assert.equal(await getF('호'),'902','호 표기는 등기 그대로');
        assert.equal(await getF('전유면적(㎡)'),'59.94');assert.equal(await getF('공용면적(㎡)'),'15.3234');
        assert.equal(await getF('용도지역'),'제3종일반주거지역');assert.equal(await getF('층수(지상/지하)'),'13/1');
        assert.equal(await getF('단지규모(동/세대·호)'),'2/192');assert.equal(await getF('대지면적(㎡)'),'24,658');
        assert.equal(await getF('대지권비율 분자'),'30.1','등기에만 있는 값은 그대로');assert.equal(await getF('소유자'),'한신명');
        assert.equal(await form.locator('xpath=.//span[normalize-space(text())="사용승인일"]/..//input').first().inputValue(),'1987.05.12');
        await scope.locator('text=/등기 전유면적 59.9㎡와 다릅니다/').waitFor({timeout:3000});
        assert.equal(await scope.locator('input[placeholder="조회할 지번주소 또는 도로명주소를 입력하세요"]').inputValue(),'서울특별시 서초구 방배동 1344');
        await page.screenshot({path:process.env.SHOT_DIR?path.join(process.env.SHOT_DIR,'auto_single.png'):path.join(require('os').tmpdir(),'auto_single.png'),fullPage:false});
        console.log('단일 호수 OK');
      }else{
        await scope.locator('text=/대장 면적을 표에 채웠습니다/').waitFor({timeout:20000});
        const rows=await scope.locator('table tbody tr').evaluateAll(trs=>trs.map(tr=>Array.from(tr.querySelectorAll('input')).slice(0,5).map(i=>i.value)));
        const units=rows.filter(r=>r.length>=5&&r[2]);
        assert.deepEqual(units,[['107','1','101','84.96','15.3234'],['107','9','901','59.94','15.3234'],['108','2','201','70','15.3234'],['109','9','999','10','']]);
        const txt=await scope.locator('text=/대장 면적을 표에 채웠습니다/').innerText();
        assert.ok(/등기 호 3개/.test(txt)&&/못 찾은 호: 109동 999호/.test(txt)&&!/등기 전유면적과 다름/.test(txt),txt);
        const mform=scope.locator('xpath=//div[normalize-space(text())="대상물건정보"]/..');
        const mget=async l=>mform.locator(`xpath=.//span[normalize-space(text())="${l}"]/following-sibling::input[1]`).first().inputValue();
        assert.equal(await mget('지번주소'),REG2.jibun,'지번주소는 등기 값');assert.equal(await mget('용도지역'),'제3종일반주거지역');assert.equal(await mget('단지규모(동/세대·호)'),'2/192');
        await page.screenshot({path:process.env.SHOT_DIR?path.join(process.env.SHOT_DIR,'auto_multi.png'):path.join(require('os').tmpdir(),'auto_multi.png'),fullPage:false});
        console.log('여러 호수 OK');
      }
      assert.deepEqual(errors,[]);await ctx.close();
    }
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('FAIL',e);process.exit(1);});

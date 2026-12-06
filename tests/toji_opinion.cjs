// Codex: 실제 브라우저 다운로드 + 계산 회귀 + HWPX 표 구조 검증.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_opinion.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),http=require('http'),cp=require('child_process');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.OPINION_TEST_OUTPUT||path.join(root,'..','opinion-test'));
fs.mkdirSync(out,{recursive:true});
const baseline=cp.execFileSync('git',['show','HEAD:토지건물.html'],{cwd:root,encoding:'utf8'});
const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(req.url.split('?')[0]);
  if(name==='/baseline.html'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(baseline);}
  const file=path.join(root,name);if(!file.startsWith(root)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function fixture(page,multi=false){return page.evaluate((multi)=>{
  const set=(k,v)=>document.getElementById(k).value=String(v);
  LANDS=[{소재지:'검증동',지번:'10-1',지목:'대',면적:'100',용도지역:'일반상업',공시지가:'800000',도로교통:'광대한면',형상:'정방형',지세:'평지',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,0.95,1.05,1]}];
  STDS=[{소재지:'표준동',지번:'20-1',지목:'대',면적:'150',공시지가:'1000000',용도지역:'일반상업',etcDecide:'2'}];
  TRADES=Array.from({length:multi?4:3},(_,i)=>({loc:'거래동 '+(30+i)+'-1',use:'일반상업',jimok:'대',landA:'100',bldA:'0',total:'200000000',date:'2025.01.01',landUnit:'2000000'}));
  APPRS=Array.from({length:multi?4:1},(_,i)=>({no:String.fromCharCode(97+i),loc:'평가동 '+(40+i)+'-1',use:'일반상업',jimok:'대',cond:'상업용',unit:'2100000',base:'2025.02.01',purp:'시가참고'}));
  ETC={type:'t',idx:0};GA={idx:multi?3:0};
  if(multi){LANDS.push({...LANDS[0],소재지:'두번째동',지번:'11-2',면적:'75.5',stdIdx:1,apply:'3333000',gaApply:'3555000'});
    STDS.push({...STDS[0],소재지:'다른표준동',지번:'21-2',공시지가:'1200000',etcDecide:'2.5'});}
  renderStds();renderLands();
  for(const [k,v] of Object.entries({ov_client:'Codex 검증 & <의뢰인>',ov_caseNo:'CODEX-TEST',base_gijun:'2026.01.01',base_gongsi:'2026.01.01',base_josa:'2026.01.02',bt_useApr:'2018.01.01',bt_strct:'철근콘크리트',bt_purps:'근린생활시설',bt_flrs:'지상 2층',jb_factor:'1.02',jb_region:'검증시 검증구',jb_use:'상업',eTime:'1.02',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1',ga_time:'1.03',ga_area:'1',ga_sajeong:'1',g_opinion:'공시 의견 & 특수문자 <검증>',ga_opinion:'거래 비교 의견',e_opinion:'표준지 비교 의견',fn_opinion:'Codex 결정의견: 화면에서 입력한 문구.'}))set(k,v);
  for(let i=1;i<=6;i++)set('e_f'+i,1);
  if(document.getElementById('op_location')){set('op_location','검증초등학교 북측');set('op_costSource','검증용 단가표, 2026년');set('op_costRows','검증분류\t점포\t철근콘크리트\t3\t1,500,000\t50\t(45~55)');}
  const rows=Array.from({length:multi?7:1},(_,i)=>({'동':multi&&i>3?'나':'가','구분':'주','층구분':'지상','층별':(i+1)+'층','구조':'철근콘크리트','용도':'점포','연면적':multi?'100':'200'}));
  document.getElementById('bldBody').innerHTML='';
  rows.forEach(r=>addBldRow(r));
  window.BLD_STATE={};rows.forEach((r,i)=>window.BLD_STATE[i]={reCost:'1500000',life:'50'});
  calcGongsi();renderBldCalc();calcFinal();
  return {land:LAND_FINAL,gongsi:GONGSI_RESULT.total,georae:GEORAE_RESULT.total,bld:BLD_RESULT.total};
},multi);}
async function validate(page,bytes,label){return page.evaluate(async ({bytes,label})=>{
  const entries=await ArapCheonggu.parseZip(Uint8Array.from(bytes).buffer),sections=entries.filter(e=>/^Contents\/section\d+\.xml$/.test(e.name));
  const texts=[],sizes=[];
  for(const e of sections){const xml=new TextDecoder().decode(e.data),doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.querySelector('parsererror'))throw Error('Invalid XML '+label);
    if(/\{\{[^}]+\}\}/.test(xml))throw Error('Unfilled token '+label);
    if(/fieldBegin[^>]*type="FORMULA"/.test(xml))throw Error('FORMULA '+label);
    for(const table of doc.getElementsByTagNameNS('http://www.hancom.co.kr/hwpml/2011/paragraph','tbl')){
      const rows=Array.from(table.children).filter(n=>n.localName==='tr'),count=Number(table.getAttribute('rowCnt')),cols=Number(table.getAttribute('colCnt')),occupied=new Set();
      if(count!==rows.length)throw Error('rowCnt mismatch');
      rows.forEach((row,i)=>Array.from(row.children).filter(n=>n.localName==='tc').forEach(cell=>{
        const addr=Array.from(cell.children).find(n=>n.localName==='cellAddr'),span=Array.from(cell.children).find(n=>n.localName==='cellSpan');
        const r=Number(addr.getAttribute('rowAddr')),c=Number(addr.getAttribute('colAddr')),rs=Number(span.getAttribute('rowSpan')),cs=Number(span.getAttribute('colSpan'));
        if(r!==i||r+rs>count||c+cs>cols)throw Error('Cell bounds');
        for(let y=r;y<r+rs;y++)for(let x=c;x<c+cs;x++){const key=y+','+x;if(occupied.has(key))throw Error('Overlapping cell');occupied.add(key);}
      }));
      if(occupied.size!==count*cols)throw Error('Missing cells');sizes.push([count,cols]);
    }
    texts.push(doc.documentElement.textContent);
  }
  return {text:texts.join('\n'),sizes,first:entries[0].name};
},{bytes:Array.from(bytes),label});}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'});
  try{
    const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{const u=route.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return route.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return route.continue();return route.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion);
    const simple=await fixture(page);
    assert.equal(simple.gongsi,204000000);assert.equal(simple.georae,205000000);assert.equal(simple.bld,252000000);
    await page.evaluate(()=>showTab('doc'));
    const downloadPromise=page.waitForEvent('download');await page.locator('#btnOpinion').click();const download=await downloadPromise;
    await download.saveAs(path.join(out,'simple.hwpx'));
    const one=await validate(page,fs.readFileSync(path.join(out,'simple.hwpx')),'simple');
    assert.equal(one.first,'mimetype');assert(one.text.includes('456,000,000'));assert(one.text.includes('공시 의견 & 특수문자 <검증>'));assert(one.text.includes('Codex 결정의견: 화면에서 입력한 문구.'));
    assert(one.text.includes('본건은 검증동 소재 검증초등학교 북측 인근에'));   // 개요 산문은 지번·'토지 및 건물' 없이 동까지
    assert(!one.text.includes('신사동'));assert(!one.text.includes('한국부동산원, 2025년'));assert(one.text.includes('검증분류'));assert(!one.text.includes('[기입]'));
    // 건물 관찰감가(2026-09-28) — 끄면 산출개요 문장 없음 + 잔가율 표 '경과연수' 한 열(종전 폭 48,821)
    //   켜면 문장 + '실제/유효 경과연수' 두 열(51,833), 잔가율은 유효경과연수 기준. 화면 표도 같은 두 열.
    assert(!one.text.includes('관찰감가법'),'관찰감가 끄면 문장이 없어야 합니다');
    // 기준시점근거(2026-09-28 집합건물과 같은 선택지·문구): 미선택 = 의뢰일인, 현장조사완료일인 = 대상물건의 가격조사를 완료한 날짜인
    assert(one.text.includes('의뢰일인')&&!one.text.includes('귀 제시일인'),'기준시점근거 미선택 = 의뢰일인');
    const basisTxt=await page.evaluate(async()=>{document.getElementById('ov_gijunBasis').value='현장조사완료일인';
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const es=await ArapCheonggu.parseZip(bytes.buffer);document.getElementById('ov_gijunBasis').value='';
      return es.filter(e=>/^Contents\/section\d+\.xml$/.test(e.name)).map(e=>new TextDecoder().decode(e.data)).join('').replace(/<[^>]+>/g,'');});
    assert(basisTxt.includes('대상물건의 가격조사를 완료한 날짜인'),'현장조사완료일인 문구');
    // 「인근에 위치하는」 뒷말 칸(2026-11-27) — 기본은 양식 그대로, 적으면 그 말로
    assert(basisTxt.includes('검증초등학교 북측 인근에 위치하는 부동산'),'기본 뒷말');
    const tailTxt=await page.evaluate(async()=>{document.getElementById('op_locationTail').value='내에 소재하는';
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const es=await ArapCheonggu.parseZip(bytes.buffer);document.getElementById('op_locationTail').value='';
      return es.filter(e=>/^Contents\/section\d+\.xml$/.test(e.name)).map(e=>new TextDecoder().decode(e.data)).join('').replace(/<[^>]+>/g,'');});
    assert(tailTxt.includes('검증초등학교 북측 내에 소재하는 부동산')&&!tailTxt.includes('북측 인근에 위치하는'),'뒷말 바꾸기');
    const ageTable=async()=>page.evaluate(async()=>{
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph',HH='http://www.hancom.co.kr/hwpml/2011/head';
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      const head=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>e.name==='Contents/header.xml').data),'application/xml');
      const color=id=>Array.from(head.getElementsByTagNameNS(HH,'charPr')).find(p=>p.getAttribute('id')===id).getAttribute('textColor');
      const ch=(el,n)=>Array.from(el.children).filter(x=>x.localName===n);
      const tbl=Array.from(doc.getElementsByTagNameNS(HP,'tbl')).find(t=>{const h=ch(t,'tr')[0].textContent;return h.includes('경과')&&h.includes('해당층');});
      const sent=ch(doc.documentElement,'p').find(p=>p.textContent.includes('관찰감가법'));
      return {bytes:Array.from(bytes),cols:+tbl.getAttribute('colCnt'),width:+ch(tbl,'sz')[0].getAttribute('width'),
        widths:ch(ch(tbl,'tr')[0],'tc').map(c=>+ch(c,'cellSz')[0].getAttribute('width')),
        rows:ch(tbl,'tr').map(r=>ch(r,'tc').map(c=>c.textContent.trim())),
        sent:sent?sent.textContent.trim():'',sentColors:sent?Array.from(sent.getElementsByTagNameNS(HP,'run')).map(r=>color(r.getAttribute('charPrIDRef'))):[]};
    });
    const plain=await ageTable();
    assert.equal(plain.cols,8);assert.equal(plain.width,48821);assert.equal(plain.widths.reduce((a,b)=>a+b,0),48821);
    assert.equal(plain.rows[0][5],'경과연수');assert.equal(plain.rows[1][5],'8');assert.equal(plain.rows[1][6],'42/50');assert.equal(plain.sent,'');
    const scr=await page.evaluate(()=>{bldSetObs(true);bldSet(0,'eff','20');
      return {head:[...document.querySelectorAll('#tblBldCalc tr:first-child th')].map(t=>t.textContent),box:document.getElementById('bld_obs').checked,
        r0:window.BLD_RESULT.rows[0],r1:window.BLD_RESULT.rows[1]||null,obs:window.BLD_RESULT.observed};});
    assert.ok(scr.box&&scr.obs);assert.ok(scr.head.includes('실제경과연수')&&scr.head.includes('유효경과연수')&&!scr.head.includes('경과연수'),scr.head.join('|'));
    assert.equal(scr.r0.elapsed,8);assert.equal(scr.r0.eff,20);assert.equal(scr.r0.remaining,30);assert.equal(scr.r0.ratio,0.6);
    if(scr.r1){assert.equal(scr.r1.eff,8,'유효경과연수를 비우면 실제 경과연수');assert.equal(scr.r1.remaining,42);}
    const obs=await ageTable();await validate(page,obs.bytes,'observed');
    fs.writeFileSync(path.join(out,'observed.hwpx'),Buffer.from(obs.bytes));   // 한글에서 열어 보는 확인용
    assert.equal(obs.cols,9);assert.equal(obs.width,51833);
    assert.equal(obs.rows[0][5],'실제경과연수');assert.equal(obs.rows[0][6],'유효경과연수');
    assert.deepEqual(obs.rows[1].slice(5,8),['8','20','30/50']);
    assert.equal(obs.sent,'감가수정은 현상 및 관리상태 등을 감안하여 관찰감가법을 병용하였음.');
    assert.ok(obs.sentColors.every(c=>c==='#000000'),'관찰감가 문장은 검정: '+obs.sentColors);
    await page.evaluate(()=>{bldSetObs(false);});
    assert.equal((await ageTable()).cols,8,'다시 끄면 한 열');
    const oldPage=await context.newPage();await oldPage.goto(base+'/baseline.html',{waitUntil:'domcontentloaded'});const oldSimple=await fixture(oldPage);assert.deepEqual(simple,oldSimple);
    const multi=await fixture(page,true),oldMulti=await fixture(oldPage,true);assert.deepEqual(multi,oldMulti);
    const multiBytes=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data())));
    fs.writeFileSync(path.join(out,'multi.hwpx'),Buffer.from(multiBytes));const many=await validate(page,multiBytes,'multi');
    for(const marker of ['두번째동','다른표준동','거래사례#4','거래동 33-1','평가동','43-1','7층','3,333,000','3,555,000'])assert(many.text.includes(marker),marker);
    // 거래사례 표는 한 표에 최대 4건 — 4건이면 열을 늘려 4열(구분 포함 5열) 표 하나(2026-09-19 예시 문서 기준). 이어 붙인 표 없음.
    assert.equal(many.sizes.filter(s=>s[0]===17&&s[1]===5).length,2);
    assert.equal(many.sizes.filter(s=>s[0]===17&&(s[1]===4||s[1]===2)).length,0);
    assert(!many.text.includes('거래사례#5'));
    assert(many.sizes.some(s=>s[0]===8&&s[1]===6));assert(many.sizes.some(s=>s[0]===6&&s[1]===7));
    const tradeGeo=async bytes=>page.evaluate(async bytes=>{
      const entries=await ArapCheonggu.parseZip(Uint8Array.from(bytes).buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const xml=new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data);
      const doc=new DOMParser().parseFromString(xml,'application/xml'),ch=(el,n)=>Array.from(el.children).filter(x=>x.localName===n);
      return Array.from(doc.getElementsByTagNameNS(HP,'tbl')).filter(t=>t.textContent.includes('거래사례#')&&t.textContent.includes('잔존연수')).map(t=>{
        let host=t;while(host.parentNode&&host.localName!=='p')host=host.parentNode;
        const head=ch(ch(t,'tr')[0],'tc');
        return {cols:Number(t.getAttribute('colCnt')),width:Number(ch(t,'sz')[0].getAttribute('width')),
          cells:head.map(c=>[ch(c,'cellSz')[0].getAttribute('width'),c.textContent.trim()]),
          rows:ch(t,'tr').every(r=>ch(r,'tc').length===head.length),pageBreak:host.getAttribute('pageBreak'),
          last:ch(ch(t,'tr').slice(-1)[0],'tc').map(c=>c.textContent.trim())};
      });
    },bytes);
    const geo4=await tradeGeo(multiBytes);
    assert.equal(geo4.length,2);
    for(const g of geo4){
      assert.equal(g.width,50882,'4열 표 너비는 예시 문서와 같은 50,882');   // 본문 폭 52,726 안
      assert.deepEqual(g.cells.map(c=>c[0]),['11534','9837','9837','9837','9837']);
      assert.deepEqual(g.cells.map(c=>c[1]),['구분','거래사례#1','거래사례#2','거래사례#3','거래사례#4']);
      assert.ok(g.rows,'모든 행이 5칸');
      assert.equal(g.last[0],'토지단가(원/㎡)');assert.equal(g.last.length,5);assert.ok(g.last.every(v=>v),'4번째 사례 토지단가도 채움');
    }
    // 5건이면 고르게 3+2 — 두 번째 표는 새 페이지(pageBreak="1")에서 시작하고 양식 3열 너비 그대로, 빈 열은 지운다
    const fiveBytes=await page.evaluate(async()=>{TRADES.push({loc:'거래동 99-1',use:'일반상업',jimok:'대',landA:'100',bldA:'0',total:'250000000',date:'2025.03.01',landUnit:'2500000'});calcGongsi();
      return Array.from(await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data()));});
    const five=await validate(page,fiveBytes,'five');assert(five.text.includes('거래사례#5'));assert(!five.text.includes('거래사례#6'));
    const geo5=await tradeGeo(fiveBytes);
    assert.deepEqual(geo5.map(g=>g.cols),[4,3,4,3]);
    assert.deepEqual(geo5.map(g=>g.width),[48686,36302,48686,36302]);
    assert.deepEqual(geo5.map(g=>g.cells.map(c=>c[1]).join('|')),['구분|거래사례#1|거래사례#2|거래사례#3','구분|거래사례#4|거래사례#5','구분|거래사례#1|거래사례#2|거래사례#3','구분|거래사례#4|거래사례#5']);
    assert.deepEqual(geo5.map(g=>g.pageBreak),['0','1','1','1'],'이어 붙인 표는 새 페이지(두 번째 자리의 첫 표는 양식이 원래 쪽나누기)');
    await page.evaluate(()=>{TRADES.pop();calcGongsi();});
    // 양식에 구운 쪽나누기(예시 문서와 같은 자리): 거래사례 표 뒤 빈 줄 없이 다음 제목이 새 페이지에서 시작
    const heads=await page.evaluate(async bytes=>{
      const entries=await ArapCheonggu.parseZip(Uint8Array.from(bytes).buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      const ps=Array.from(doc.documentElement.children).filter(n=>n.localName==='p');
      const after=[];ps.forEach((p,i)=>{if(p.getElementsByTagNameNS(HP,'tbl').length&&p.textContent.includes('잔존연수'))after.push(ps[i+1].textContent.trim().slice(0,20));});
      return {after,breaks:ps.filter(p=>p.getAttribute('pageBreak')==='1').map(p=>p.textContent.trim().slice(0,20))};
    },multiBytes);
    assert.deepEqual(heads.after.map(t=>t.slice(0,8)),['(4) 그 밖의','3) 토지단가의']);
    for(const h of ['(4) 그 밖의 요인 보정치','3) 토지단가의 산정','4) 거래사례비교법에 의한'])assert(heads.breaks.some(b=>b.startsWith(h)),'쪽나누기: '+h+' / '+heads.breaks.join(','));
    // 수동 수정값과 평가사례 채택을 문서에 반영한다.
    await page.evaluate(()=>{ETC={type:'a',idx:3};STDS[0].etcOvr={src:'2345678',std:'1234567',stdTime:'1.07',out1:'7654321',out2:'3456789',ind:'1.123',ratio:'2.22'};document.getElementById('eSaj2').value='1.1';document.getElementById('eArea2').value='1.2';calcGongsi();});
    const over=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data())));
    const ov=await validate(page,over,'override');for(const marker of ['2,345,678','1,234,567','7,654,321','3,456,789','1.123','2.22','1.100','1.200','평가사례 d'])assert(ov.text.includes(marker),marker);
    // 평가사례 소재지는 늘 '동명' 줄 + '본번-부번' 줄 두 줄. 붙여쓰기·'번지'·전각 붙임표도 나뉜다.
    const split=await page.evaluate(async()=>{
      ETC={type:'t',idx:0};
      APPRS=[{no:'a',loc:'자양동 634- 19',unit:'1000000'},{no:'b',loc:'자양동609-5',unit:'1000000'},
             {no:'c',loc:'자양동 660-2번지',unit:'1000000'},{no:'d',loc:'서울특별시 광진구 자양동 산 12',unit:'1000000'}];
      calcGongsi();
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const xml=new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data);
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      const tbl=Array.from(doc.getElementsByTagNameNS(HP,'tbl')).find(t=>{
        const head=Array.from(t.children).find(n=>n.localName==='tr');
        return head&&head.textContent.includes('기호')&&head.textContent.includes('평가목적')&&head.textContent.includes('토지단가');
      });
      return Array.from(tbl.children).filter(n=>n.localName==='tr').slice(1).map(tr=>{
        const cell=Array.from(tr.children).filter(n=>n.localName==='tc')
          .find(tc=>Array.from(tc.children).find(n=>n.localName==='cellAddr').getAttribute('colAddr')==='1');
        return Array.from(cell.getElementsByTagNameNS(HP,'p')).map(p=>p.textContent);
      });
    });
    assert.deepEqual(split,[['자양동','634-19'],['자양동','609-5'],['자양동','660-2번지'],['서울특별시 광진구 자양동','산12']]);
    // 거래사례 계산칸에 평가사가 '-'를 직접 넣으면 문서에도 '-'로 나온다(0이 아니라).
    const dashes=await page.evaluate(async()=>{
      TRADES=[{loc:'자양동 613-24',use:'2종일주',jimok:'대',landA:'91.2',bldA:'91.9',total:'950000000',date:'2026.03.31',
               struct:'-',reCost:'-',life:'-',rest:'-',bldUnit:'-',bldAmt:'-'},
              // 재조달원가를 새로 넣으면 '-'가 남아 있어도 건물 적용단가·건물금액이 다시 자동계산돼야 한다
              {loc:'자양동 617-20',use:'2종일주',jimok:'대',landA:'92.3',bldA:'139.76',total:'900000000',
               date:'2025.09.20',appr:'1989.08.17',struct:'연와조',reCost:'800000',life:'40',bldUnit:'-',bldAmt:'-'}];
      ETC={type:'t',idx:0};GA={idx:0};calcGongsi();
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      const tbl=Array.from(doc.getElementsByTagNameNS(HP,'tbl')).find(t=>t.textContent.includes('거래사례#1')&&t.textContent.includes('잔존연수'));
      const out={};
      Array.from(tbl.children).filter(n=>n.localName==='tr').forEach(tr=>{
        const cells=Array.from(tr.children).filter(n=>n.localName==='tc');
        if(cells.length>1)out[cells[0].textContent.trim()]=cells[1].textContent.trim();
      });
      return out;
    });
    for(const k of ['주구조','재조달원가(원/㎡)','내용연수','잔존연수','건물금액(원)'])
      assert.equal(dashes[k],'-',k+'는 0이 아니라 -여야 합니다: '+dashes[k]);
    assert.equal(dashes['총 거래금액(원)'],'950,000,000');
    // 거래시점에 내용연수를 넘긴 사례 → 감가 관련 칸이 빨간 글씨, 화면에서 적은 한 줄 메모는 표 바로 아래에 그대로.
    const agedNote='※ 거래사례#2는 거래시점 당시 내용연수가 초과한 바 관찰감가법을 적용하여 토지 단가를 배분하였음.';
    const agedNote2='※ 거래사례#1은 건물의 내용연수가 도과한 바 건물의 가격은 거래금액에 포함된 것으로 봄.';
    await page.evaluate(n2=>{window.NOTE2=n2;},agedNote2.replace(/^※ /,''));   // ※ 없이 적어도 한글에는 ※가 붙는다
    const aged=await page.evaluate(async note=>{
      TRADES=[{loc:'신원동 646',use:'1종일주',jimok:'대',landA:'87.78',bldA:'108.16',total:'720000000',date:'2024.10.15',
               appr:'2022.04.20',struct:'철근콘크리트구조',reCost:'1,200,000',life:'50'},
              // 1979년 준공 → 2026년 거래: 경과 47년 > 내용연수 45년 (잔존연수는 관찰감가로 직접 입력)
              {loc:'신원동 236-6',use:'1종일주',jimok:'대',landA:'333',bldA:'144.24',total:'2465000000',date:'2026.07.17',
               appr:'1979.06.14',struct:'벽돌구조',reCost:'900,000',life:'45',rest:'15'}];
      ETC={type:'t',idx:0};GA={idx:0};
      document.getElementById('g_tradeNote').value=note+'\n\n'+NOTE2;
      calcGongsi();
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer);
      const HP='http://www.hancom.co.kr/hwpml/2011/paragraph',HH='http://www.hancom.co.kr/hwpml/2011/head';
      const head=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>e.name==='Contents/header.xml').data),'application/xml');
      const list=head.getElementsByTagNameNS(HH,'charProperties')[0],prs=Array.from(list.getElementsByTagNameNS(HH,'charPr'));
      if(prs.length!==Number(list.getAttribute('itemCnt')))throw Error('charPr itemCnt 불일치');
      const red=new Set(prs.filter(p=>p.getAttribute('textColor')==='#FF0000').map(p=>p.getAttribute('id')));
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      if(doc.querySelector('parsererror'))throw Error('관찰감가 표 XML 깨짐');
      const ps=Array.from(doc.documentElement.children).filter(n=>n.localName==='p');
      const out={after:[],reds:[]};
      ps.forEach((p,i)=>{
        const tbl=Array.from(p.getElementsByTagNameNS(HP,'tbl')).find(t=>t.textContent.includes('거래사례#1')&&t.textContent.includes('잔존연수'));
        if(!tbl)return;
        out.after.push([ps[i+1].textContent.trim(),ps[i+2].textContent.trim()]);
        const map={};
        Array.from(tbl.children).filter(n=>n.localName==='tr').forEach(tr=>{
          const cells=Array.from(tr.children).filter(n=>n.localName==='tc');if(cells.length<3)return;
          map[cells[0].textContent.trim()]=cells.slice(1).map(tc=>
            Array.from(tc.getElementsByTagNameNS(HP,'run')).some(r=>red.has(r.getAttribute('charPrIDRef'))));
        });
        out.reds.push(map);
      });
      return out;
    },agedNote);
    assert.equal(aged.after.length,2);
    // 엔터로 나눈 두 줄 → 한글에서도 두 문단(빈 줄은 건너뜀)
    for(const t of aged.after)assert.deepEqual(t,[agedNote,agedNote2],'표 바로 아래 두 줄이 메모여야 합니다: '+t);
    for(const map of aged.reds){
      for(const k of ['사용승인일','주구조','재조달원가(원/㎡)','내용연수','잔존연수'])
        assert.deepEqual(map[k],[false,true],k+' 칸은 #2만 빨강이어야 합니다');
      for(const k of ['소재지','토지면적(㎡)','건물 적용단가(원/㎡)','토지단가(원/㎡)'])
        assert.deepEqual(map[k],[false,false],k+' 칸은 빨강이 아니어야 합니다');
    }
    // 메모를 비우면 표 아래 줄은 양식 그대로(메모 문단이 끼지 않는다)
    const noNote=await page.evaluate(async()=>{
      document.getElementById('g_tradeNote').value='';calcGongsi();
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      const ps=Array.from(doc.documentElement.children).filter(n=>n.localName==='p'),after=[];
      ps.forEach((p,i)=>{if(p.getElementsByTagNameNS(HP,'tbl').length&&p.textContent.includes('잔존연수'))after.push(ps[i+1].textContent.trim().slice(0,8));});
      return after;
    });
    assert.deepEqual(noNote,['(4) 그 밖의','3) 토지단가의']);
    // 개별요인 비교항목 표는 화면에서 고른 지대의 항목으로 바뀐다(템플릿 원본은 상업지대).
    const daegu=await page.evaluate(async()=>{
      document.getElementById('g_daegu').value='주택지대';calcGongsi();
      const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const xml=new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data);
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(doc.querySelector('parsererror'))throw Error('지대 표 XML 깨짐');
      const tbls=Array.from(doc.getElementsByTagNameNS(HP,'tbl')).filter(t=>{
        const r=Array.from(t.children).find(n=>n.localName==='tr');
        return r&&r.textContent.replace(/\s/g,'')==='조건항목세항목';});
      return {title:(xml.match(/개별요인 비교항목\(([^)]*)\)/)||[])[1],
              sizes:tbls.map(t=>[Number(t.getAttribute('rowCnt')),Number(t.getAttribute('colCnt'))]),
              text:doc.documentElement.textContent};
    });
    assert.equal(daegu.title,'주택지대');
    assert.deepEqual(daegu.sizes,[[12,3],[6,3]]);   // 머리글 + 앞표 11행 / 뒤표 5행
    for(const m of ['기상조건','공해발생의 정도','공공 및 편익시설의 배치상태'])assert(daegu.text.includes(m),m);
    assert(!daegu.text.includes('고객의 유동성'),'상업지대 항목이 남아 있으면 안 됩니다');
    // 선택 항목 미입력과 알 수 없는 토큰도 확인한다.
    await page.evaluate(()=>{document.getElementById('op_location').value='';document.getElementById('op_costRows').value='';APPRS=[];document.getElementById('bldBody').innerHTML='';renderBldCalc();});
    const blank=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),ArapTojiOpinion.data())));
    const empty=await validate(page,blank,'blank');assert(empty.text.includes('[기입]'));
    await page.evaluate(()=>{let failed=false;try{ArapTojiOpinion.xml('<hp:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"><hp:p><hp:run><hp:t>{{알수없는토큰}}</hp:t></hp:run></hp:p></hp:sec>',ArapTojiOpinion.data());}catch(e){failed=/알수없는토큰/.test(e.message);}if(!failed)throw Error('Unknown token must fail');});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({status:'PASS',simple,multi,tests:['actual download','baseline calculation parity','multiple parcels/standards/floors/appraisals/trades','manual overrides','empty optional inputs','XML grid/token integrity','unknown token failure'],output:out},null,2));
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

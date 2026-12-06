// [사본 머리 — toji_bld_only.cjs] 「건물만」 평가(토지건물.html?mode=bld) — 화면(토지평가 숨김·탭 이름·이전/다음)·토지가액 0·저장 복원·건물 전용 의견서
// 의견서: 남은 토큰 0, 표 칸 정합, 토지 절 없음, Ⅲ 건물가액·Ⅳ 결정표(건물+합계), 건물 표 소재지 = 동 + 지번 + [도로명주소] + 도로명.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_only.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.OPINION_TEST_OUTPUT||path.join(root,'..','opinion-test'));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
async function check(page,bytesArr){return page.evaluate(async bytes=>{
  const es=await ArapCheonggu.parseZip(Uint8Array.from(bytes).buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph',ch=(el,n)=>Array.from(el.children).filter(x=>x.localName===n);
  const xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data),doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('XML');
  const bad=[],tables=[];
  for(const t of doc.getElementsByTagNameNS(HP,'tbl')){const rows=ch(t,'tr'),cnt=+t.getAttribute('rowCnt'),cols=+t.getAttribute('colCnt'),occ=new Set();
    if(cnt!==rows.length)bad.push('rowCnt');
    rows.forEach((r,i)=>ch(r,'tc').forEach(c=>{const a=ch(c,'cellAddr')[0],s=ch(c,'cellSpan')[0];const rr=+a.getAttribute('rowAddr'),cc=+a.getAttribute('colAddr');if(rr!==i)bad.push('rowAddr');
      for(let y=rr;y<rr+ +s.getAttribute('rowSpan');y++)for(let z=cc;z<cc+ +s.getAttribute('colSpan');z++){const k=y+','+z;if(occ.has(k))bad.push('overlap');occ.add(k);}}));
    if(occ.size!==cnt*cols)bad.push('missing '+rows[0].textContent.slice(0,15));
    // 칸마다 문단 글자를 '|'로 이어 둔다(소재지 칸 줄 확인용)
    tables.push(rows.map(r=>ch(r,'tc').map(c=>Array.from(c.getElementsByTagNameNS(HP,'p')).map(p=>p.textContent).join('|'))));}
  const top=ch(doc.documentElement,'p').map(p=>p.textContent);
  return {left:xml.match(/\{\{[^}]+\}\}/g)||[],bad,tables,top,text:doc.documentElement.textContent};},Array.from(bytesArr));}

// 토건 건물 일부 층만 평가 — 층 「평가」 칸 평가외 (2026-12-01 사용자: 2층 수리점 216.04㎡만 평가하는 건)
// 화면 합계·원가법 표 「감정평가 외」, 건물가액·사정면적에서 뺌, 저장 복원, 그 밖의 사항 자동 문구, 의견서(개요 비고·산출 표), 명세표, 괄감
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?mode=bld&last=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ArapTojiDocuments);
    const FL=[['1층','위험물저장및처리시설(주유소)','1034.4'],['1층','위험물저장및처리시설(주유소)','100.62'],['1층','위험물저장및처리시설(주유소)','179.03'],
      ['2층','위험물저장및처리시설(주유소)','82.87'],['2층','제2종근린생활시설(수리점)','216.04'],['2층','위험물저장및처리시설(주유소)','86.89']];
    await page.evaluate(FL=>{
      LANDS=[{소재지:'경기도 고양시 덕양구 도내동',지번:'970',지목:'주유소용지',면적:'2255.1',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];STDS=[{}];TRADES=[];APPRS=[];renderStds();renderLands();
      document.getElementById('bldBody').innerHTML='';const st={};
      FL.forEach((f,i)=>{addBldRow({'구분':'주','층구분':'지상','층별':f[0],'구조':'일반철골구조','용도':f[1],'연면적':f[2],'평가':i===4?'':'평가외'});st[i]={reCost:'1000000',life:'40'};});
      window.BLD_STATE=st;
      for(const [k,v] of Object.entries({ov_client:'평가외검증',base_gijun:'2026.10.01',base_josa:'2026.10.02',bt_useApr:'2016.05.12',bt_strct:'일반철골구조',bt_flrs:'지상2층',bt_purps:'위험물저장및처리시설'}))document.getElementById(k).value=v;
      sumBld();renderBldCalc();calcFinal();etcSyncGubun();},FL);
    // ① 화면 — 평가외 칸·합계·원가법 표
    const s=await page.evaluate(()=>({sel:[...document.querySelectorAll('#bldBody select.bld-ev')].map(e=>e.value),outCls:document.querySelectorAll('#bldBody tr.bld-out').length,
      saj:document.getElementById('bldSajSum').textContent,B:{size:BLD_RESULT.size,gongbu:BLD_RESULT.gongbuSize,out:BLD_RESULT.outSize,total:BLD_RESULT.total},
      outRows:[...document.querySelectorAll('#tblBldCalc tr.land-out')].length,calcTxt:document.getElementById('tblBldCalc').textContent,etc:ETC_ITEMS.slice()}));
    console.log('① 화면',JSON.stringify(s));
    assert.deepEqual(s.sel,['평가외','평가외','평가외','평가외','','평가외']);assert.equal(s.outCls,5);
    assert.match(s.saj,/^216\.04 \(평가외 1,483\.81\)$/,'사정면적 합계 = 평가하는 층만');
    assert.equal(s.B.size,216.04);assert.equal(Math.round(s.B.gongbu*100)/100,1699.85);assert.equal(Math.round(s.B.out*100)/100,1483.81);
    const unit=Math.round(1000000*(40-10)/40);assert.equal(s.B.total,Math.round(unit*216.04*1e6)/1e6,'건물가액 = 평가 층만');
    assert.equal(s.outRows,5,'원가법 표 감정평가 외 줄');
    const etcT='본건 건물 중 2층 제2종근린생활시설(수리점) 216.04㎡만 감정평가하였으며, 그 밖의 부분은 귀 제시에 따라 감정평가 외 하였음.';
    assert.ok(s.etc.includes(etcT),'그 밖의 사항 자동 문구: '+s.etc.join(' / '));
    // ② 저장 → 다시 불러오기
    await page.evaluate(()=>{saveForm();});await page.waitForTimeout(900);
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiOpinion&&document.querySelectorAll('#bldBody select.bld-ev').length);
    const re=await page.evaluate(()=>({sel:[...document.querySelectorAll('#bldBody select.bld-ev')].map(e=>e.value),size:(renderBldCalc(),BLD_RESULT.size)}));
    assert.deepEqual(re.sel,['평가외','평가외','평가외','평가외','','평가외'],'저장 복원');assert.equal(re.size,216.04);
    // ③ 의견서 — 개요 표는 층마다 한 줄(평가 층 비고 「평가대상」, 나머지 「감정평가 외」 + 합계 줄, 2026-12-02), 산출 표는 평가하는 층만
    const bytes=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data())));
    fs.writeFileSync(path.join(out,'건물만_의견서_평가외층.hwpx'),Buffer.from(bytes));
    const r=await check(page,bytes);
    assert.deepEqual(r.left,[],'남은 토큰');assert.deepEqual(r.bad,[],'표 구조');
    assert.ok(r.text.includes('평가대상')&&!r.text.includes('일부 감정평가 외(1,483.81㎡)'),'개요 비고 — 층별');
    assert.equal(r.text.split('감정평가 외').length-1>=5,true,'개요 평가외 층 5줄');
    assert.ok(r.text.includes('1,699.85')&&r.text.includes('216.04'),'개요 공부·사정면적');
    assert.equal(r.text.split('1,034.4').length-1,1,'평가외 층 면적은 개요 표 한 번만(산출 표엔 없음)');
    assert.ok(r.text.includes(etcT),'의견서 그 밖의 사항');
    // ④ 명세표 — 평가외 층은 단가 '-'·금액 「감정평가 외」
    const rows=await page.evaluate(()=>ArapTojiDocuments.statementRows().filter(x=>!x.header).map(x=>({f:x['명세_지역구조'],a:x['명세_사정면적'],u:x['명세_단가'],out:!!x.out})));
    console.log('④ 명세표',JSON.stringify(rows));
    const fl=rows.filter(x=>/층/.test(x.f||''));
    assert.equal(fl.length,6);assert.equal(fl.filter(x=>x.out).length,5);assert.ok(fl.filter(x=>x.out).every(x=>x.u==='-'));
    assert.deepEqual(fl.find(x=>!x.out),{f:'2층',a:216.04,u:unit,out:false});
    const xb=await page.evaluate(async()=>Array.from(await ArapTojiDocuments.buildStatement(ArapTojiDocuments.statementRows())));
    fs.writeFileSync(path.join(out,'건물만_명세표_평가외층.xlsx'),Buffer.from(xb));
    const xt=await page.evaluate(async b=>{const es=await ArapCheonggu.parseZip(Uint8Array.from(b).buffer);return es.filter(e=>/sheet\d*\.xml|sharedStrings/.test(e.name)).map(e=>new TextDecoder().decode(e.data)).join('');},xb);
    assert.equal((xt.match(/감정평가 외/g)||[]).length,5,'명세표 감정평가 외 5줄');
    // ④-2 건물등기 건물내역을 붙여넣은 건(층 한 줄) — 2층: 평가 줄(수리점 216.04)은 그 면적만, 평가외 줄은 따로 「-」
    const rg=await page.evaluate(()=>{const t=document.getElementById('bt_regText');t.value='일반철골구조\n위험물저장및처리시설\n1층 1314.05㎡\n2층 385.8㎡';
      const r=ArapTojiDocuments.statementRows().filter(x=>!x.header).map(x=>({f:x['명세_지역구조'],g:x['명세_공부면적'],a:x['명세_사정면적'],u:x['명세_단가'],out:!!x.out}));t.value='';return r;});
    console.log('④-2 등기',JSON.stringify(rg));
    assert.equal(rg.filter(x=>x.out).length,5,'등기 — 평가외 5줄');assert.ok(rg.filter(x=>x.out).every(x=>x.u==='-'));
    const ev=rg.find(x=>!x.out);assert.deepEqual([ev.f,ev.g,ev.a,ev.u],['2층',216.04,216.04,unit],'등기 — 평가 줄은 그 면적만');
    assert.ok(rg.findIndex(x=>!x.out)<rg.findIndex((x,i)=>i>0&&x.f==='2층'&&x.out),'평가 줄 다음에 같은 층 평가외');
    // ⑤ 괄감 — 공부면적 전체, 사정면적 평가 층만
    const g=await page.evaluate(()=>{const m=gwalMap();return [m['괄_건물_공부면적'],m['괄_건물_사정면적']];});
    assert.deepEqual(g,['1,699.85','216.04'],'괄감 면적');
    // ⑥ 평가외를 모두 일반으로 되돌리면 자동 문구 빠짐
    await page.evaluate(()=>{document.querySelectorAll('#bldBody select.bld-ev').forEach(e=>{e.value='';e.dispatchEvent(new Event('change'));});});
    const back=await page.evaluate(()=>({etc:ETC_ITEMS.join('|'),size:BLD_RESULT.size}));
    assert.ok(!/감정평가 외 하였음/.test(back.etc),'문구 빠짐');assert.equal(Math.round(back.size*100)/100,1699.85);
    assert.deepEqual(errors,[],errors.join('\n'));
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

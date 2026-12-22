// 「건물만」 평가(토지건물.html?mode=bld) — 화면(토지평가 숨김·탭 이름·이전/다음)·토지가액 0·저장 복원·건물 전용 의견서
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
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({acceptDownloads:true}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?mode=bld&last=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ArapTojiDocuments);
    // ① 화면
    assert.equal(await page.evaluate(()=>BLD_ONLY),true,'?mode=bld → 건물만');
    assert.equal(await page.evaluate(()=>LAND_ONLY),false);
    assert.equal(await page.evaluate(()=>evalKind()),'bld');
    for(const id of ['gongsi','gyeoljeong'])assert(await page.locator('#tabbtn-'+id).isHidden(),'토지평가 탭 숨김 '+id);
    assert(await page.locator('#tabbtn-bld').isVisible(),'건물평가 탭 보임');
    assert.equal(await page.locator('#tabbtn-bld').textContent(),'2. 건물평가');
    assert.equal(await page.locator('#tabbtn-final').textContent(),'3. 평가액 결정·청구서');
    assert.equal(await page.locator('#tabbtn-cheonggu').count(),0,'청구서는 평가액 결정 화면 안');
    assert(await page.locator('#sd_landAmt').isHidden()&&await page.locator('#sd_landUnit').isHidden(),'사이드바 토지 숨김');
    assert(await page.locator('#sd_bldAmt').isVisible());
    assert(await page.locator('#btnFetchBld').isVisible(),'본건 건물 카드 보임');
    assert.match(await page.locator('#mbTitle').textContent(),/^🏞️ 건물$/);
    await page.evaluate(()=>{showTab('daesang');stepTab(1);});assert.equal(await page.evaluate(()=>CUR_TAB),'bld','다음 → 토지평가 건너뜀');
    await page.evaluate(()=>stepTab(-1));assert.equal(await page.evaluate(()=>CUR_TAB),'daesang','이전 → 토지평가 건너뜀');
    await page.evaluate(()=>{showTab('bld');stepTab(1);});assert.equal(await page.evaluate(()=>CUR_TAB),'final');
    assert.equal(await page.evaluate(()=>opinionTplPath()),'템플릿/건물 의견서(산출근거) 템플릿.hwpx');
    // ② 값 — 토지 입력이 남아 있어도(평가대상 전환) 건물만이면 토지가액 0
    const fill=async(road,floors)=>page.evaluate(({road,floors})=>{
      const set=(k,v)=>document.getElementById(k).value=String(v);
      LANDS=[{소재지:'서울특별시 강남구 검증동',지번:'12-3',지목:'대',면적:'200',용도지역:'제2종일반주거',이용상황:'단독',공시지가:'5000000',도로교통:'세로(가)',형상:'세장형',지세:'평지',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
      STDS=[{소재지:'표준동',지번:'1',지목:'대',면적:'200',공시지가:'5000000',용도지역:'제2종일반주거',etcDecide:'1.2'}];
      TRADES=[];APPRS=[];
      renderStds();renderLands();
      document.getElementById('bldBody').innerHTML='';const st={};
      for(let i=0;i<floors;i++){addBldRow({'구분':'주','층별':(i+1)+'층','구조':'철근콘크리트구조','용도':i?'주택':'제2종근린생활시설','연면적':String(100+i*10)});st[i]={reCost:'1200000',life:'50'};}
      window.BLD_STATE=st;
      for(const [k,v] of Object.entries({ov_client:'건물검증',ov_caseNo:'',base_gijun:'2026.10.01',base_gongsi:'2026.01.01',base_josa:'2026.10.02',bt_useApr:'2015.05.12',bt_strct:'철근콘크리트구조',bt_flrs:'지상'+floors+'층',bt_purps:'제2종근린생활시설',bt_roadAddr:road,ov_purpose:'일반거래(시가참고)'}))set(k,v);
      LANDS[0].roadAddr='';
      calcGongsi();renderBldCalc();calcFinal();
      return {land:LAND_FINAL,bld:BLD_RESULT.total,size:BLD_RESULT.size,total:document.getElementById('fn_total').textContent,gongsi:(GONGSI_RESULT||{}).total||0};},{road,floors});
    const fmt=x=>x.toLocaleString('ko-KR');
    for(const [mode,road,floors] of [['road','서울특별시 강남구 검증로 45',2],['noroad','',1]]){
      const v=await fill(road,floors);
      assert(v.gongsi>0,'토지 계산 자체는 돌아도');assert.equal(v.land,0,'건물만 토지가액 0');assert(v.bld>0,'건물가액');
      assert.equal(v.total.replace(/[^\d]/g,''),String(v.bld),'감정평가액 = 건물');
      assert.equal(await page.evaluate(()=>cheongguAddr()),'서울특별시 강남구 검증동 12-3 건물','청구서 건명 … 건물');
      const bytes=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data())));
      fs.writeFileSync(path.join(out,'건물만_의견서_'+mode+'.hwpx'),Buffer.from(bytes));
      const r=await check(page,bytes);
      assert.deepEqual(r.left,[],mode+' 남은 토큰');assert.deepEqual(r.bad,[],mode+' 표 구조');
      // 토지 관련 절·문단 없음
      ['토지가액 산출근거','공시지가기준법에 의한 시산가액','평가대상 토지','비교표준지','본건 토지는','"공시지가기준법','토지 및 건물'].forEach(w=>assert(!r.text.includes(w),mode+' 없어야 함: '+w));
      assert(r.text.includes('부동산(건물)으로서'),'목적 문장');
      // 평가구분 빈칸(새 건 기본) → 「상속세 및 증여세법」에 의한 {{평가목적}} 목적 (2026-11-20, 「상 재산에 대한」 뺌)
      assert(r.text.includes('부동산(건물)으로서, 「상속세 및 증여세법」에 의한 일반거래(시가참고) 목적의 감정평가임'),'기본 목적 문장(평가구분 빈칸) = 상증세법에 의한');
      assert(!r.text.includes('「상속세 및 증여세법」상'),'평가구분 빈칸 — 「상 … 재산에 대한」 없음');
      if(mode==='road'){   // 평가구분 있으면 종전 문장 「…상 {{평가구분}} 재산에 대한 …」 그대로
        await page.evaluate(()=>{document.getElementById('ov_kind').value='상속';});
        const rk=await check(page,await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data()))));
        assert.deepEqual(rk.left,[],'평가구분 상속 남은 토큰');
        assert(/부동산\(건물\)으로서, 「상속세 및 증여세법」상 상속 ?재산에 대한 일반거래\(시가참고\) 목적의 감정평가임/.test(rk.text),'평가구분 상속 목적 문장');
        await page.evaluate(()=>{document.getElementById('ov_kind').value='';});
      }
      if(mode==='road'){   // 평가목적 자산재평가 → 외부감사법 문구 (arap_purpose_law.js, 2026-11-15)
        const cl0=await page.evaluate(()=>{const c=document.getElementById('ov_client'),v=c.value;c.value='(주)미동농산';document.getElementById('ov_purpose').value='자산재평가';return v;});
        const rab=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data())));
        fs.writeFileSync(path.join(out,'건물만_의견서_자산재평가.hwpx'),Buffer.from(rab));
        const ra=await check(page,rab);
        assert.deepEqual(ra.bad,[],'자산재평가 표 구조');
        assert.deepEqual(ra.left,[],'자산재평가 남은 토큰');
        // 2026-12-01 토건 자산재평가 — 목적(회사명의 … 목적을 위한)·근거(외부감사법)·기준가치(공정가치) 세 곳
        assert(ra.text.includes('부동산(건물)으로서, (주)미동농산의 자산재평가 목적을 위한 감정평가임'),'자산재평가 목적 문장');
        assert(ra.text.includes('본 감정평가는 「주식회사 등의 외부감사에 관한 법률」·「감정평가 및 감정평가사에 관한 법률」'),'자산재평가 근거');
        assert(ra.text.includes('1) 기준가치 결정 및 그 이유본건은 「주식회사 등의 외부감사에 관한 법률」에 따른 재무보고를 목적으로 하는 공정가치의 추정을 위한 감정평가인 바, "합리적인 판단력과 거래의사가 있는 독립된 당사자 사이의 거래에서 자산이 교환되거나 부채가 결제될 수 있는 금액(GAAP, 일반기업회계기준)"인 "공정가치"를 기준으로 하였음.'),'자산재평가 기준가치');
        assert(!ra.text.includes('시장가치를 기준으로 하되'),'시장가치 문단 빠짐');
        assert(ra.text.includes('본건은 자산재평가 목적의 감정평가로서, 담보나 소송 등'),'자산재평가 6. 그 밖의 사항');
        assert(!ra.text.includes('「상속세 및 증여세법」'),'상증세법 문구 없음');
        // 의뢰인 비면 회사명 없이
        await page.evaluate(()=>{document.getElementById('ov_client').value='';});
        const rn=await check(page,await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data()))));
        assert(rn.text.includes('부동산(건물)으로서, 자산재평가 목적을 위한 감정평가임'),'의뢰인 빈칸 목적 문장');assert.deepEqual(rn.left,[],'의뢰인 빈칸 남은 토큰');
        await page.evaluate(c=>{document.getElementById('ov_client').value=c;document.getElementById('ov_purpose').value='일반거래(시가참고)';},cl0);
        // 평가구분 담보(평가목적 기본값) → 「담보 목적의 감정평가임」, 6. 그 밖의 사항도 담보 (2026-11-16)
        const kind0=await page.evaluate(()=>{const e=document.getElementById('ov_kind'),v=e.value;e.value='담보';return v;});
        const lb=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data())));
        fs.writeFileSync(path.join(out,'건물만_의견서_담보.hwpx'),Buffer.from(lb));
        const la=await check(page,lb);assert.deepEqual(la.bad,[],'담보 표 구조');assert.deepEqual(la.left,[],'담보 남은 토큰');
        assert(la.text.includes('부동산(건물)으로서, 담보 목적의 감정평가임'),'담보 목적 문장');
        assert(!la.text.includes('「상속세 및 증여세법」상')&&!la.text.includes('일반거래(시가참고)'),'담보 — 상증세법·일반거래 문구 없음');
        assert(la.text.includes('담보 목적의 감정평가로서, 일반거래나 소송 등 다른 목적'),'담보 6. 그 밖의 사항');
        await page.evaluate(v=>{document.getElementById('ov_kind').value=v;},kind0);
      }
      assert(r.top.some(t=>t.startsWith('Ⅲ. 건물가액 산출근거'))&&r.top.some(t=>t.startsWith('Ⅳ. 감정평가액의 결정')),'절 번호 Ⅲ·Ⅳ');
      assert(r.top.some(t=>t.startsWith('② 대상물건과'))&&r.top.some(t=>t.startsWith('③ 대상물건이')),'방법 목록 번호');
      assert(r.top.some(t=>t.startsWith('나.')&&t.includes('본건 건물은')&&t.includes('원가법을 적용')),'나. 원가법');
      assert(r.top.some(t=>t.startsWith('다.')&&t.includes('합리성을 검토하여야 하나, 본건은 토지를 제외한 건물만의 감정평가로서')),'다. 합리성 검토 생략');
      assert(r.text.includes('본건 건물에 대하여 공부(등기사항전부증명서와 일반건축물대장 등)와 현황 건물의 면적·구조'),'그 밖의 사항 물적 동일성(건물)');
      assert(r.text.includes('건물의 특성을 종합적으로 고려하여 원가법에 의한 시산가액을 감정평가액으로 결정'),'결정의견');
      assert(r.text.includes('해당사항 없음'),'감정평가조건 그대로');
      // 건물 표 — 소재지 칸: 동 | 지번 | [도로명주소] | 도로명
      const bt=r.tables.find(t=>t[0].join('').replace(/\|/g,'').includes('구조 및 층수'));
      assert(bt,'건물 표');
      const loc=bt[1][1].split('|');
      if(road)assert.deepEqual(loc,['서울특별시 강남구 검증동','12-3','[도로명주소]',road],'소재지 칸 + 도로명');
      else assert.deepEqual(loc,['서울특별시 강남구 검증동','12-3'],'도로명 없으면 두 줄');
      // 번호·조항(2026-12-23) — 1·2 다음 3·4, 제15조 제목, 기준시점 근거별 제9조 제2항
      const nums=r.top.map(t=>t.trim()).filter(t=>/^\d\. (산출개요|재조달원가의 산정|감가수정|건물가액 산출)$/.test(t));
      assert.deepEqual(nums,['1. 산출개요','2. 재조달원가의 산정','3. 감가수정','4. 건물가액 산출'],'Ⅲ 번호');
      assert(r.text.includes('제15조(건물의 감정평가)')&&!r.text.includes('제15조(건물의 평가)'),'제15조 제목');
      assert(r.text.includes('제9조 제2항 단서 규정에 의거'),'기준시점근거 의뢰일 → 단서 그대로');
      assert(!r.text.includes('연면적에서 제외된'),'연면적제외 층 없으면 주석 없음');
      // Ⅳ 결정표 — 건물 + 합계
      const iv=r.tables.find(t=>t[0][0]==='구분'&&t[0].join('').replace(/\|/g,'').includes('감정평가액(원)'));
      assert.equal(iv.length,3,'머리+건물+합계');assert.equal(iv[1][0],'건물');assert.equal(iv[1][3],fmt(v.bld));
      assert.equal(iv[2][0],'합계');assert.equal(iv[2][3],fmt(v.bld));
      // 건물가액 산출 표 층 수
      const calc=r.tables.find(t=>{const h=t[0].join('').replace(/\|/g,'');return h.includes('잔가율')&&h.includes('금액(원)');});
      const body=calc.slice(1).filter(x=>!/합계/.test(x.join('')));assert.equal(body.length,floors,'층별 행 '+JSON.stringify(calc));
      assert(calc[calc.length-1].includes(fmt(v.bld)),'건물가액 산출 표 합계');
    }
    // 두 필지에 걸친 건물 + 연면적제외 옥탑 + 현장조사완료일 기준(2026-12-23, 봉천동)
    await fill('',2);
    const two=await page.evaluate(async()=>{
      LANDS.push(Object.assign({},LANDS[0],{지번:'12-4'}));document.getElementById('bt_flrs').value='2/0';document.getElementById('ov_gijunBasis').value='현장조사완료일인';
      addBldRow({'구분':'주','층별':'옥탑1층','구조':'철근콘크리트구조','용도':'물탱크실(연면적제외)','연면적':'40.95'});BLD_STATE[2]={reCost:'800000',life:'50'};renderBldCalc();calcFinal();
      window.__jb=ArapTojiOpinion.buildings(BLD_RESULT.rows.map(r=>Object.assign({},r,{data:Object.assign({},r.data,{지번:'12-3'})})))[0]['건물_지번'];
      window.__jb2=ArapTojiOpinion.buildings(BLD_RESULT.rows.map(r=>Object.assign({},r,{data:Object.assign({},r.data,{지번:'12-4'})})))[0]['건물_지번'];
      return Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data()));});
    assert.deepEqual(await page.evaluate(()=>[__jb,__jb2]),['12-3, 12-4','12-4'],'층 줄이 대표 지번이면 모두, 다른 지번을 적었으면 그 지번만');
    const tw=await check(page,two);assert.deepEqual(tw.left,[]);assert.deepEqual(tw.bad,[],'두 필지 표 구조');
    const twt=tw.tables.find(t=>t[0].join('').replace(/\|/g,'').includes('구조 및 층수'));
    assert.deepEqual(twt[1][1].split('|'),['서울특별시 강남구 검증동','12-3, 12-4'],'걸친 필지 모두');
    assert(twt[1].join('|').includes('지상 2층')&&!twt[1].join('|').includes('2/0'),'층수 2/0 → 지상 2층');
    assert(tw.text.includes('제9조 제2항에 의거')&&!tw.text.includes('제2항 단서'),'가격조사 완료일 → 단서 없음');
    assert(tw.text.includes('※ 상기 면적은 공부상 연면적 210㎡에 연면적에서 제외된 옥탑1층 40.95㎡를 포함한 면적임.')||tw.text.includes('연면적 210.00㎡에 연면적에서 제외된 옥탑1층 40.95㎡'),'연면적제외 주석');
    await page.evaluate(()=>{LANDS.pop();document.getElementById('ov_gijunBasis').value='';});
    // ③-1 괄호감정표 — 첫 줄 = 건물 값, 둘째 줄 비움, 목록표시근거에서 토지대장 뺌
    const v2=await fill('서울특별시 강남구 검증로 45',2);
    const gbytes=await page.evaluate(async()=>Array.from(await ArapCheonggu.buildTokenHwpx(await gwalTplB64(),gwalMap(),{})));
    fs.writeFileSync(path.join(out,'건물만_괄호감정표.hwpx'),Buffer.from(gbytes));
    const g=await check(page,gbytes);
    assert.deepEqual(g.left,[],'괄감 남은 토큰');assert.deepEqual(g.bad,[],'괄감 표 구조');
    const gt=g.tables.find(t=>t.some(r=>r[0].replace(/\|/g,'')==='평가내역'));
    assert.equal(gt.length,12,'괄감 12행');
    assert.equal(gt[8][0],'건물');assert.equal(gt[8][2],'건물');assert.equal(gt[8][3],fmt(v2.size));assert.equal(gt[8][5],fmt(v2.bld),'첫 줄 건물 금액');
    assert.deepEqual(gt[9],['','','','-','-','-'],'둘째 줄 비움');
    assert(!g.text.includes('토지'),'괄감 토지 글자 없음');
    assert(g.text.includes('등기사항전부증명서,')&&g.text.includes('일반건축물대장, 귀 제시자료'),'목록표시근거');
    assert(g.text.includes(fmt(v2.bld)),'감정평가액');
    // ③-2 요항표 — 토지의 개황 없음, 건물의 개황이 Ⅱ
    const ybytes=await page.evaluate(async()=>Array.from(await ArapTojiDocuments.buildYohang()));
    fs.writeFileSync(path.join(out,'건물만_요항표.hwpx'),Buffer.from(ybytes));
    const y=await check(page,ybytes);
    assert(!y.text.includes('토지의 개황')&&!y.text.includes('지세 및 형상')&&!y.text.includes('접면도로'),'요항표 토지 절 없음');
    assert(y.top.some(t=>t.trim().startsWith('Ⅱ. 건물의 개황'))&&!y.text.includes('Ⅲ.'),'건물의 개황 = Ⅱ');
    assert(y.text.includes('입지조건'));
    await page.evaluate(()=>showTab('yohang'));
    assert(await page.locator('.y-land').isHidden()&&await page.locator('#toiceBox').isHidden(),'요항표 화면 토지 숨김');
    assert(await page.locator('.y-bld').isVisible());assert.equal(await page.locator('#y_bldNo').textContent(),'Ⅱ');
    // ③-3 명세표 — 건물 행만, 제목 (건물), 지번은 '상동'이 아니라 실제 지번
    const rows=await page.evaluate(()=>ArapTojiDocuments.statementRows());
    assert(rows[0].header,'첫 행 = 건물 머리행');assert.equal(rows.filter(r=>r.header).length,1);
    assert.equal(rows.length,3,'머리행 + 층 2');assert.equal(rows[0]['명세_지번'],'12-3');
    assert(rows[0]['명세_소재지'].includes('[도로명주소]'));
    const ss=await page.evaluate(async()=>{const b=await ArapTojiDocuments.buildStatement(ArapTojiDocuments.statementRows());const es=await ArapCheonggu.parseZip(b.buffer);
      return new TextDecoder().decode(es.find(e=>e.name==='xl/sharedStrings.xml').data);});
    assert(ss.includes('(건물)감정평가명세표')&&!ss.includes('토지·건물'),'명세표 제목 (건물)');
    // ③ 평가대상 전환 — 그 밖의 사항 물적 동일성 문구·결정의견 기본 문구가 따라 바뀐다
    assert.equal(await page.evaluate(()=>ETC_ITEMS[1]),await page.evaluate(()=>ETC_ITEM_BLD));
    assert.equal(await page.locator('#fn_opinion').inputValue(),await page.evaluate(()=>FN_OPINION_BLD));
    // ④ 저장·복원
    await page.evaluate(()=>{document.getElementById('ov_caseNo').value='BLD-TEST';commitCaseNo();doSave();});
    await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiOpinion);
    assert.equal(await page.evaluate(()=>BLD_ONLY),true,'저장 건은 건물만으로 복원');
    assert.equal(await page.evaluate(()=>LAND_FINAL),0);
    await page.click('#ek_tb');
    assert.equal(await page.evaluate(()=>BLD_ONLY),false);for(const id of ['gongsi','gyeoljeong'])assert(await page.locator('#tabbtn-'+id).isVisible(),'토건 전환 → 토지평가 탭 '+id);
    assert.equal(await page.locator('#tabbtn-final').textContent(),'4. 평가액 결정·청구서');
    assert(await page.evaluate(()=>LAND_FINAL>0),'토건 전환 → 남아 있던 토지 입력으로 토지가액 계산');
    assert.equal(await page.evaluate(()=>ETC_ITEMS[1]),await page.evaluate(()=>ETC_ITEMS_DEFAULT[1]),'물적 동일성 기본 문구 복귀');
    assert.equal(await page.locator('#fn_opinion').inputValue(),await page.evaluate(()=>FN_OPINION_TB));
    await page.click('#ek_land');
    assert.equal(await page.evaluate(()=>LAND_ONLY&&!BLD_ONLY),true,'토지만 전환');
    await page.click('#ek_bld');
    assert.equal(await page.evaluate(()=>BLD_ONLY&&!LAND_ONLY),true,'건물만 전환');
    assert(await page.locator('#tabbtn-bld').isVisible(),'토지만→건물만 전환 시 건물 탭 다시 보임');
    // ⑤ 첫 화면 평가유형 버튼 — 고른 것만 파랑(채움), 나머지는 흰 바탕
    const cls=async()=>page.evaluate(()=>['bld','tb','land'].map(k=>document.getElementById('ek_'+k).classList.contains('gh')?'':k).join(''));
    await page.evaluate(()=>showTab('daesang'));
    assert(await page.locator('#ek_bld').isVisible(),'평가유형 버튼 보임');assert.equal(await cls(),'bld');
    // 건물만 건 복제 → 복제본에서 「토지건물」 누르면 토건, 원본은 건물만 그대로(복제할 때는 묻지 않음)
    await page.evaluate(()=>doSave());
    const bldTotal=await page.evaluate(()=>BLD_RESULT.total);
    const msgs=[];page.removeAllListeners('dialog');
    page.on('dialog',d=>{msgs.push(d.type());d.accept(d.defaultValue());});
    await page.evaluate(()=>copyCase('BLD-TEST'));
    assert.deepEqual(msgs,['prompt'],'복제는 접수번호만 묻는다');
    assert.equal(await page.evaluate(()=>currentId),'BLD-TEST-2');assert.equal(await page.evaluate(()=>BLD_ONLY),true,'복제본도 처음엔 건물만');
    await page.click('#ek_tb');
    assert.equal(await cls(),'tb');
    assert.equal(await page.evaluate(()=>BLD_ONLY||LAND_ONLY),false,'토지건물로 바뀜');
    assert(await page.evaluate(()=>LAND_FINAL>0),'토지가액 계산');
    assert.equal(await page.evaluate(()=>BLD_RESULT.total),bldTotal,'건물가액 그대로');
    assert.equal(await page.evaluate(()=>ETC_ITEMS[1]),await page.evaluate(()=>ETC_ITEMS_DEFAULT[1]),'물적 동일성 = 토건');
    assert.equal(await page.locator('#fn_opinion').inputValue(),await page.evaluate(()=>FN_OPINION_TB),'결정의견 = 토건');
    await page.evaluate(()=>doSave());
    const saved=await page.evaluate(()=>({copy:JSON.parse(localStorage.getItem(landCaseKey('BLD-TEST-2'))),orig:JSON.parse(localStorage.getItem(landCaseKey('BLD-TEST')))}));
    assert.equal(saved.copy.bldOnly,false,'복제본 저장 = 토건');assert.equal(saved.orig.bldOnly,true,'원본은 건물만 그대로');
    const tb=await check(page,await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data()))));
    assert.deepEqual(tb.left,[],'토건 의견서 남은 토큰');assert(tb.text.includes('토지가액 산출근거'));
    // 저장 목록 「물건」 칸 = 지번주소 전체 + [평가유형]
    await page.evaluate(()=>doSave());
    await page.evaluate(()=>{showCaseList=false;toggleCaseList();});
    const objs=await page.evaluate(()=>Object.fromEntries(Array.from(document.querySelectorAll('#caseListPanel .caselist-tbl tbody tr')).map(tr=>[tr.cells[0].textContent,tr.cells[1].textContent])));
    assert.equal(objs['BLD-TEST'],'서울특별시 강남구 검증동 12-3 [건물만]','목록 물건 칸(건물만)');
    assert.equal(objs['BLD-TEST-2'],'서울특별시 강남구 검증동 12-3 [토지건물]','목록 물건 칸(토지건물)');
    // 조회로 받은 전체 주소(fullAddr)·여러 필지
    assert.equal(await page.evaluate(()=>{localStorage.setItem(landCaseKey('ADDR-T'),JSON.stringify({landOnly:true,LANDS:[{소재지:'삼전동',지번:'6-7',fullAddr:'서울특별시 송파구 삼전동 6-7'},{소재지:'삼전동',지번:'6-8'}]}));
      return caseObjLabel({id:'ADDR-T',label:'ADDR-T 삼전동 6-7'});}),'서울특별시 송파구 삼전동 6-7 외 1필지 [토지만]');
    assert.equal(await page.evaluate(()=>caseObjLabel({id:'NONE',label:'NONE 삼전동 6-7'})),'삼전동 6-7','저장 데이터 없으면 종전 이름');
    await page.evaluate(()=>{toggleCaseList();showTab('daesang');});
    await page.click('#ek_land');assert.equal(await cls(),'land');assert.equal(await page.evaluate(()=>LAND_ONLY),true);
    // 의견서·요항표 개요 「본건은 ○○ 소재」 = 시·구·동 전체(지번 없이)
    await page.evaluate(()=>{LANDS[0]=Object.assign(LANDS[0],{소재지:'삼전동',지번:'6-7',fullAddr:'서울특별시 송파구 삼전동 6-7'});document.getElementById('y_dong').value='';fillYohangFromData();});
    const op=await check(page,await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data()))));
    assert(op.text.includes('본건은 서울특별시 송파구 삼전동 소재'),'의견서 개요 전체 주소');assert(!op.text.includes('삼전동 6-7 소재'));
    assert.equal(await page.locator('#y_dong').inputValue(),'서울특별시 송파구 삼전동','요항표 소재지');
    assert.deepEqual(errors,[]);
    console.log('PASS',out);
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

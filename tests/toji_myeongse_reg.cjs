// 토지건물 명세표 — 건물등기 건물내역(bt_regText)을 붙여넣으면 건물란이 등기대로(구조·용도·층 표시·순서·공부면적)
// 같은 층이 대장에서 용도별 두 줄이어도 한 줄로 합친다. 비우면 종전(건축물대장 목록) 그대로.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_myeongse_reg.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.MYEONGSE_TEST_OUTPUT||path.join(root,'..','myeongse-test'));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({acceptDownloads:true}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiDocuments);
    await page.evaluate(()=>{
      const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
      LANDS=[{소재지:'신사동',지번:'607-6',지목:'대',면적:'167',용도지역:'2종일주',공시지가:'800000',비고:'-',fullAddr:'서울특별시 강남구 신사동 607-6',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
      STDS=[{소재지:'표준동',지번:'20-1',지목:'대',면적:'150',공시지가:'1000000',용도지역:'2종일주',etcDecide:'1'}];
      TRADES=[];APPRS=[];ETC={type:'t',idx:0};GA={idx:0};
      for(const [k,v] of Object.entries({base_gijun:'2026.01.01',base_gongsi:'2026.01.01',bt_useApr:'2007.01.01',bt_strct:'철근콘크리트구조',bt_purps:'제2종근린생활시설',bt_flrs:'4/1',bt_roadAddr:'서울특별시 강남구 압구정로 165',ov_client:'명세검증',jb_factor:'1',eTime:'1',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
      for(let i=1;i<=6;i++)set('e_f'+i,1);
      renderStds();renderLands();
      document.getElementById('bldBody').innerHTML='';
      [['지하','지1층','일반음식점','294.39'],['지상','1층','소매점','148.26'],['지상','2층','학원','234.79'],['지상','3층','학원','157.83'],['지상','3층','사무소','76.96'],['지상','4층','의원','204.81'],['옥탑','옥탑1층','기계실','28.35']].forEach(r=>addBldRow({'층구분':r[0],'층별':r[1],'용도':r[2],'연면적':r[3]}));
      window.BLD_STATE={0:{reCost:'1000000',life:'50'},1:{reCost:'1500000',life:'50'},2:{reCost:'1500000',life:'50'},3:{reCost:'1500000',life:'50'},4:{reCost:'1500000',life:'50'},5:{reCost:'1500000',life:'50'},6:{reCost:'800000',life:'50'}};
      calcGongsi();renderBldCalc();calcFinal();
    });
    const plain=await page.evaluate(()=>ArapTojiDocuments.statementRows());
    assert.equal(plain.length,1+1+7,'등기 칸이 비면 대장 7줄 그대로');
    const reg='철근콘크리트구조\n(철근)콘크리트지붕 4층\n근린생활시설\n1층 148.26㎡\n2층 234.79㎡\n3층 234.79㎡\n4층 204.81㎡\n지1층 294.39㎡\n옥탑1 28.35㎡';
    const rows=await page.evaluate(t=>{document.getElementById('bt_regText').value=t;document.getElementById('bt_regText').dispatchEvent(new Event('input'));return ArapTojiDocuments.statementRows();},reg);
    console.log(JSON.stringify(rows.slice(1).map(r=>[r['명세_지목용도'],r['명세_지역구조'],r['명세_공부면적'],r['명세_사정면적'],r['명세_단가'],r['명세_평가액']])));
    assert.equal(rows.length,1+1+6);
    assert.equal(rows[1]['명세_지목용도'],'근린생활시설');assert.equal(rows[1]['명세_지역구조'],'철근콘크리트구조\n(철근)콘크리트지붕\n4층');
    assert.deepEqual(rows.slice(2).map(r=>r['명세_지역구조']),['1층','2층','3층','4층','지1층','옥탑1']);
    assert(rows.slice(2).every(r=>r['명세_지목용도']===''),'층별 행 용도 칸은 비움(등기처럼)');
    const r3=rows[4];assert.equal(r3['명세_공부면적'],234.79);assert(Math.abs(r3['명세_사정면적']-234.79)<1e-9);
    assert.equal(r3['명세_평가액'],plain[5]['명세_평가액']+plain[6]['명세_평가액'],'3층 두 줄 합침');
    assert.equal(rows[6]['명세_공부면적'],294.39);assert.equal(rows[6]['명세_단가'],plain[2]['명세_단가'],'지1층 = 대장 지하1층');
    const tot=a=>a.reduce((s,r)=>s+(r['명세_평가액']||0),0);assert.equal(tot(rows),tot(plain),'합계 같음');
    const hint=await page.evaluate(()=>document.getElementById('bt_regHint').textContent);console.log(hint);assert(/옥탑1 28.35/.test(hint));
    // 한 줄로 붙여넣어도(PDF 복사) 같은 결과
    const one=await page.evaluate(()=>ArapTojiDocuments.parseRegBld('철근콘크리트구조 (철근)콘크리트지붕 4층 근린생활시설 1층 148.26㎡ 2층 234.79㎡ 지1층 294.39㎡ 옥탑1 28.35㎡'));
    assert.deepEqual(one.struct,['철근콘크리트구조 (철근)콘크리트지붕 4층']);assert.equal(one.use,'근린생활시설');assert.equal(one.floors.length,4);
    // 등기와 대장 층이 달라도 막지 않고 등기 기준(2026-11-19): 등기 층 순서대로 + 등기에 없는 대장 층은 뒤에 붙여 합계 유지 + 대장에 없는 등기 층은 면적만
    const mm=await page.evaluate(()=>{document.getElementById('bt_regText').value='철근콘크리트구조\n근린생활시설\n1층 148.26㎡\n5층 50.5㎡';const r=ArapTojiDocuments.statementRows();return {rows:r,warn:ArapTojiDocuments.lastWarn()};});
    const lab=mm.rows.slice(2).map(r=>r['명세_지역구조']);
    assert.deepEqual(lab.slice(0,2),['1층','5층'],'등기 층이 먼저, 등기 순서');
    const f5=mm.rows[3];assert.equal(f5['명세_공부면적'],50.5);assert.equal(f5['명세_단가'],null);assert.equal(f5['명세_평가액'],0);
    assert.equal(tot(mm.rows),tot(plain),'대장에만 있는 층도 붙여 합계 같음');
    assert(/건물평가에만 있는 층/.test(mm.warn)&&/5층/.test(mm.warn),mm.warn);
    assert.equal(mm.rows[1]['명세_지목용도'],'근린생활시설','머리행 용도는 등기');
    {const dl0=page.waitForEvent('download');await page.evaluate(()=>document.getElementById('btnMyeongse').click());const f0=path.join(out,'명세표_층불일치.xlsx');await (await dl0).saveAs(f0);
     const st=await page.evaluate(()=>document.getElementById('doc_status').textContent);assert(/파일을 받았습니다/.test(st)&&/건물평가에만 있는 층/.test(st),st);console.log('saved',f0,st);}
    // 등기에 같은 층이 여러 줄이면 건물평가 줄을 한 번씩만(2026-12-02 송절동 — 3층 두 줄이 줄마다 3층 전체로 들어가 금액이 두 번 잡혔음)
    {const sf=await page.evaluate(()=>{document.getElementById('bt_regText').value='철근콘크리트구조\n근린생활시설\n1층 148.26㎡\n2층 234.79㎡\n3층 76.96㎡\n3층 157.83㎡\n4층 204.81㎡\n지1층 294.39㎡\n옥탑1 28.35㎡';const r=ArapTojiDocuments.statementRows();return {rows:r,warn:ArapTojiDocuments.lastWarn()};});
     const f3=sf.rows.filter(r=>r['명세_지역구조']==='3층');assert.equal(f3.length,2,'3층 두 줄');
     assert.deepEqual(f3.map(r=>r['명세_공부면적']),[76.96,157.83],'등기 순서·면적');assert.deepEqual(f3.map(r=>r['명세_사정면적']),[76.96,157.83],'사정면적 = 면적이 같은 건물평가 줄');
     assert.deepEqual(f3.map(r=>r['명세_평가액']),[plain[6]['명세_평가액'],plain[5]['명세_평가액']],'금액도 그 줄 것');
     assert.equal(tot(sf.rows),tot(plain),'같은 층 여러 줄 합계 같음');assert.equal(sf.warn,'','안내 없음');
     // 면적이 안 맞아도 겹치지 않음 — 차례로 한 줄씩, 합계 그대로
     const nm=await page.evaluate(()=>{document.getElementById('bt_regText').value='철근콘크리트구조\n근린생활시설\n1층 148.26㎡\n2층 234.79㎡\n3층 100㎡\n3층 134.79㎡\n4층 204.81㎡\n지1층 294.39㎡\n옥탑1 28.35㎡';return ArapTojiDocuments.statementRows();});
     assert.equal(tot(nm),tot(plain),'면적 불일치도 합계 같음');assert.equal(nm.filter(r=>r['명세_지역구조']==='3층').length,2);
     // 등기 줄이 건물평가 줄보다 많으면(1층 두 줄 · 대장 한 줄) 남는 등기 줄은 면적만 — 합계 유지 + 안내, 「합계가 달라요」는 안 뜸
     const fw=await page.evaluate(()=>{document.getElementById('bt_regText').value='철근콘크리트구조\n근린생활시설\n1층 100㎡\n1층 48.26㎡\n2층 234.79㎡\n3층 234.79㎡\n4층 204.81㎡\n지1층 294.39㎡\n옥탑1 28.35㎡';const r=ArapTojiDocuments.statementRows();return {r:r,w:ArapTojiDocuments.lastWarn()};});
     assert.equal(tot(fw.r),tot(plain),'등기 줄이 더 많아도 합계 유지');assert(/건물평가에 없는 층\(1층\)/.test(fw.w),fw.w);assert(!/달라요/.test(fw.w),'합계 안내는 안 뜸');}
    // 등기와 대장 면적이 다르면 공부면적은 대장(2026-12-11 사용자 — 광주 신현동 549: 등기 1층 384.15 / 대장 382.2)
    {const df=await page.evaluate(()=>{document.getElementById('bt_regText').value='철근콘크리트구조\n근린생활시설\n1층 150.00㎡\n2층 234.79㎡\n3층 234.79㎡\n4층 204.81㎡\n지1층 294.39㎡\n옥탑1 28.35㎡';const r=ArapTojiDocuments.statementRows();return {r:r,w:ArapTojiDocuments.lastWarn()};});
     const f1=df.r.find(r=>r['명세_지역구조']==='1층');assert.equal(f1['명세_공부면적'],148.26,'1층 공부면적 = 대장');
     assert(/등기 150.00 → 대장 148.26/.test(df.w),df.w);assert.equal(tot(df.r),tot(plain),'합계 같음');}
    await page.evaluate(t=>{document.getElementById('bt_regText').value=t;},reg);
    const dl=page.waitForEvent('download');await page.evaluate(()=>document.getElementById('btnMyeongse').click());
    const file=path.join(out,'명세표_등기.xlsx');await (await dl).saveAs(file);console.log('saved',file);
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

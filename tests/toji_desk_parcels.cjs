// 토건 필지별 탁상가격(2026-11-29) — 필지가 둘 이상이면 접수개요 탁상가격 아래에 필지마다(+건물) 칸,
// 합계 → 탁상가격 칸, 필지별 탁상단가·평가액 대비, 왼쪽 요약 줄, 저장·복원, 필지 삭제 시 합계 갱신, 1필지·건물만이면 숨김.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_desk_parcels.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
async function fixture(page){return page.evaluate(()=>{
  const set=(k,v)=>document.getElementById(k).value=String(v);
  LANDS=[{소재지:'검증동',지번:'10-1',지목:'대',면적:'100',용도지역:'일반상업',공시지가:'800000',stdIdx:0,gf:[1,1,1,1,1,1]},
         {소재지:'검증동',지번:'10-2',지목:'대',면적:'50',용도지역:'일반상업',공시지가:'800000',stdIdx:0,gf:[1,1,1,1,1,1]}];
  STDS=[{소재지:'표준동',지번:'20-1',지목:'대',면적:'150',공시지가:'1000000',용도지역:'일반상업',etcDecide:'2'}];
  renderStds();renderLands();
  for(const [k,v] of Object.entries({ov_client:'탁상 검증',base_gijun:'2026.01.01',base_gongsi:'2026.01.01',base_josa:'2026.01.02',bt_useApr:'2018.01.01',bt_strct:'철근콘크리트',bt_purps:'근린생활시설',bt_flrs:'지상 1층',jb_factor:'1.02',jb_region:'검증시 검증구',jb_use:'상업',eTime:'1.02',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
  for(let i=1;i<=6;i++)set('e_f'+i,1);
  document.getElementById('bldBody').innerHTML='';addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'1층','구조':'철근콘크리트','용도':'점포','연면적':'200'});
  window.BLD_STATE={0:{reCost:'1500000',life:'50'}};
  calcGongsi();renderBldCalc();calcFinal();
  return {rows:GONGSI_RESULT.rows.map(r=>({key:r.key,total:r.total,size:r.size})),bld:BLD_RESULT.total,bldSize:BLD_RESULT.size};
});}
const won=n=>Math.round(n).toLocaleString('ko-KR');
const pct=(ev,d)=>{const p=(ev/d-1)*100;return (p>=0?'+':'−')+Math.abs(p).toFixed(2)+'%';};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ArapTojiDocuments);
    // 1필지면 숨김
    await page.evaluate(()=>showTab('daesang'));
    assert.equal(await page.locator('#deskParcels input.desk-in').count(),2,'1필지 토지건물 = 토지 + 건물');
    const f=await fixture(page);
    assert.equal(f.rows.length,2);
    await page.evaluate(()=>showTab('daesang'));
    const box=page.locator('#deskParcels');
    assert(await box.isVisible(),'2필지 = 보임');
    assert.equal(await box.locator('input.desk-in').count(),3,'필지 2 + 건물 1');
    // 입력 — 콤마 자동, 합계 → 탁상가격 칸
    await box.locator('input[data-i="0"]').pressSequentially('90000000');
    assert.equal(await box.locator('input[data-i="0"]').inputValue(),'90,000,000');
    await box.locator('input[data-i="1"]').pressSequentially('50000000');
    await box.locator('input[data-i="-1"]').pressSequentially('200000000');
    assert.equal(await page.locator('#ov_deskPrice').inputValue(),'340,000,000','합계가 탁상가격 칸으로');
    // 탁상단가·대비
    let r=await page.evaluate(()=>({u0:document.querySelector('.desk-u[data-i="0"]').textContent,d0:document.querySelector('.desk-d[data-i="0"]').textContent,
      u1:document.querySelector('.desk-u[data-i="1"]').textContent,ub:document.querySelector('.desk-u[data-i="-1"]').textContent,db:document.querySelector('.desk-d[data-i="-1"]').textContent,
      sum:document.getElementById('deskSumC').textContent,sumD:document.getElementById('deskSumD').textContent,side:document.getElementById('sd_deskList').textContent,
      warn:document.getElementById('deskWarn').textContent,top:document.getElementById('sd_desk').textContent,total:(window.LAND_FINAL||0)+BLD_RESULT.total}));
    assert.equal(r.u0,won(90000000/100)+'원/㎡');assert.equal(r.u1,won(50000000/50)+'원/㎡');
    assert.equal(r.d0,pct(f.rows[0].total,90000000),'필지 1 평가액 대비');
    assert.equal(r.ub,won(200000000/f.bldSize)+'원/㎡');assert.equal(r.db,pct(f.bld,200000000),'건물 대비');
    assert.equal(r.sum,'340,000,000원');assert.equal(r.sumD,pct(r.total,340000000));
    assert.equal(r.top,'340,000,000','왼쪽 요약 탁상가격');
    assert(r.side.includes('1 · 90,000,000')&&r.side.includes('건물 · 200,000,000'),'왼쪽 필지별 줄: '+r.side);
    assert.equal(r.warn,'');
    // 위 칸을 직접 고치면 경고만
    await page.locator('#ov_deskPrice').fill('');await page.locator('#ov_deskPrice').pressSequentially('300000000');
    assert((await page.locator('#deskWarn').textContent()).includes('다릅니다'));
    assert.equal(await box.locator('input[data-i="0"]').inputValue(),'90,000,000','필지 칸은 그대로');
    await box.locator('input[data-i="0"]').fill('');await box.locator('input[data-i="0"]').pressSequentially('100000000');
    assert.equal(await page.locator('#ov_deskPrice').inputValue(),'350,000,000','필지 칸을 고치면 합계로');
    // 저장·복원
    await page.evaluate(()=>doSave());
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion);
    await page.evaluate(()=>{calcGongsi();renderBldCalc();calcFinal();showTab('daesang');});
    r=await page.evaluate(()=>({l0:LANDS[0]._desk,l1:LANDS[1]._desk,b:DESK_BLD,ov:document.getElementById('ov_deskPrice').value,
      in0:document.querySelector('#deskParcels input[data-i="0"]').value}));
    assert.deepEqual(r,{l0:'100,000,000',l1:'50,000,000',b:'200,000,000',ov:'350,000,000',in0:'100,000,000'},'저장·복원');
    // 토지만 → 건물 줄 빠지고 합계 다시
    await page.evaluate(()=>setEvalKind('land'));
    assert.equal(await box.locator('input.desk-in').count(),2,'토지만 = 건물 줄 없음');
    assert.equal(await page.locator('#ov_deskPrice').inputValue(),'150,000,000','토지만 합계');
    await page.evaluate(()=>setEvalKind('tb'));
    assert.equal(await page.locator('#ov_deskPrice').inputValue(),'350,000,000');
    // 필지 2 삭제 → 1필지 = 토지·건물 두 칸(합계는 필지 1 + 건물)
    await page.evaluate(()=>{window.confirm=()=>true;delLand(1);});
    assert.equal(await box.locator('input.desk-in').count(),2,'1필지 = 토지 + 건물');
    assert.equal(await box.locator('.desk-hd b').textContent(),'토지·건물 탁상가격');
    const ov=()=>page.locator('#ov_deskPrice').inputValue();
    assert.equal(await ov(),'300,000,000','1필지 합계');
    await page.evaluate(()=>{calcGongsi();calcFinal();sd();});
    await box.locator('input[data-i="0"]').fill('120000000');await box.locator('input[data-i="-1"]').fill('180000000');
    r=await page.evaluate(()=>({u:document.querySelector('.desk-u[data-i="0"]').textContent,d:document.querySelector('.desk-d[data-i="0"]').textContent,land:LAND_FINAL,side:document.getElementById('sd_deskList').textContent}));
    assert.equal(r.u,'1,200,000원/㎡');assert.equal(r.d,pct(r.land,120000000));assert(r.side.includes('토지 · 120,000,000')&&r.side.includes('건물 · 180,000,000'),r.side);
    if(process.env.SHOT1)await box.screenshot({path:process.env.SHOT1});
    await page.evaluate(()=>setEvalKind('land'));assert.equal(await box.isVisible(),false,'1필지 토지만 = 숨김');assert.equal(await ov(),'120,000,000','토지만 = 토지 금액');
    await page.evaluate(()=>setEvalKind('bld'));assert.equal(await ov(),'120,000,000','숨은 상태에서는 그대로');
    await page.evaluate(()=>setEvalKind('tb'));await box.locator('input[data-i="0"]').fill('120000001');await box.locator('input[data-i="0"]').fill('120000000');
    assert.equal(await ov(),'300,000,000');
    await page.evaluate(()=>setEvalKind('bld'));assert.equal(await ov(),'180,000,000','건물만 = 건물 금액');
    await page.evaluate(()=>setEvalKind('tb'));
    // 저장·복원(1필지)
    await box.locator('input[data-i="0"]').fill('130000000');await page.evaluate(()=>doSave());
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiOpinion);
    await page.evaluate(()=>{calcGongsi();renderBldCalc();calcFinal();showTab('daesang');});
    assert.equal(await box.locator('input[data-i="0"]').inputValue(),'130,000,000');assert.equal(await box.locator('input[data-i="-1"]').inputValue(),'180,000,000');assert.equal(await ov(),'310,000,000');
    // 직접 고친 탁상가격은 건을 다시 열어도 합계로 덮이지 않음(토지만·건물만으로 저장한 건)
    for(const k of ['land','bld']){
      await page.evaluate(k=>setEvalKind(k),k);await page.locator('#ov_deskPrice').fill('500000000');await page.evaluate(()=>doSave());
      await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiOpinion);
      assert.equal(await page.evaluate(()=>evalKind()),k);assert.equal(await ov(),'500,000,000',k+' 다시 열기');
      await page.evaluate(()=>{setEvalKind('tb');showTab('daesang');restore();});   // 토지건물 화면에서 다시 불러오기
      assert.equal(await ov(),'500,000,000');
      await page.evaluate(()=>{setEvalKind('tb');showTab('daesang');});
    }
    // 건물만 = 숨김
    await page.evaluate(()=>{addLand();renderLands();sd();});
    assert(await box.isVisible());
    await page.evaluate(()=>setEvalKind('bld'));
    assert.equal(await box.isVisible(),false,'건물만 = 숨김');
    await page.evaluate(()=>setEvalKind('tb'));
    if(process.env.SHOT){await page.evaluate(()=>{const b=document.getElementById('deskParcels');b.querySelector('input[data-i="1"]').value='50,000,000';LANDS[1]._desk='50,000,000';sd();b.scrollIntoView({block:'center'});});await box.screenshot({path:process.env.SHOT});}
    // 새 평가서 = 비움
    await page.evaluate(()=>clearForm());
    assert.equal(await page.evaluate(()=>DESK_BLD),'');
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

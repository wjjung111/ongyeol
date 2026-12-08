// 토건 개별요인 같은 값 묶음(2026-12-08 사용자: 본건 여러 필지 중 기호1·2는 개별요인이 같고 기호3만 다를 때)
// ① 일련번호 칸 A·B·C 고르기 ② 기호1 칸만 고쳐도 기호2가 같은 값(본건/표준지·본건/거래사례) ③ 비교의견도 같이 ④ 기호3은 그대로
// ⑤ 이미 값이 있는 묶음에 들어가면 그 값을 받아 옴 ⑥ 저장 복원 ⑦ 묶음을 풀면 따로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_fac_grp.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  page.on('dialog',d=>d.accept());
  await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html?mode=land&last=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.facSetGrp);
  await page.evaluate(()=>{
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    const L=(jb)=>({소재지:'율암리',지번:jb,지목:'대',면적:'300',용도지역:'일반상업',공시지가:'1000000',비고:'-',stdIdx:0,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1']});
    LANDS=[L('1'),L('2'),L('3')];
    STDS=[{소재지:'율암리',지번:'9',지목:'대',면적:'300',공시지가:'1000000',용도지역:'일반상업',daegu:'상업지대'}];
    TRADES=[{loc:'율암리 10',use:'일반상업',jimok:'대',date:'2025.01.01',landA:'300',total:'300000000'},{}];APPRS=[];ETC={type:'t',idx:0,std:0};GA={idx:0};
    for(const [k,v] of Object.entries({base_gijun:'2026.12.01',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1',ga_time:'1',ga_sajeong:'1',ga_area:'1',ov_client:'개별요인묶음'}))set(k,v);
    for(let i=1;i<=6;i++)set('e_f'+i,'1.00');
    renderStds();renderLands();renderTrade();syncPick();calcGongsi();showTab('gongsi');});
  // ① 선택칸 3개
  const n=await page.evaluate(()=>document.querySelectorAll('#tblGaebyeol select.fgrp-sel').length);
  assert.equal(n,3,'일련번호 칸 묶음 선택 3개');
  // 기호1·2를 A로
  await page.evaluate(()=>{const s=document.querySelectorAll('#tblGaebyeol select.fgrp-sel');[0,1].forEach(k=>{const e=document.querySelectorAll('#tblGaebyeol select.fgrp-sel')[k];e.value='A';e.dispatchEvent(new Event('change'));});});
  // ② 기호1 가로 칸에 1.05 입력(실제 타이핑)
  const in0=page.locator('#tblGaebyeol input.fac').nth(0);
  await in0.fill('');await in0.type('1.05');
  // 기호1 비교의견
  const op0=page.locator('#tblGaebyeol textarea.opta[data-li="0"]');
  await op0.fill('본건은 표준지 대비 가로조건 우세함.');
  // 거래사례 표(2-2) 기호1 접근 칸
  await page.evaluate(()=>{const i=document.querySelectorAll('#tblGaFactors input.fac')[1];i.value='0.97';i.dispatchEvent(new Event('input'));});
  const s=await page.evaluate(()=>({gf:LANDS.map(L=>L.gf.join(',')),gop:LANDS.map(L=>L.gop==null?null:L.gop),gaf:LANDS.map(L=>L.gaf.join(',')),
    op1:document.querySelector('#tblGaebyeol textarea.opta[data-li="1"]').value,cls:[...document.querySelectorAll('#tblGaebyeol td.fgrp-c')].map(td=>td.className),
    tag:[...document.querySelectorAll('#tblGaFactors .fgrp-tag')].map(x=>x.textContent),
    focus:document.activeElement&&document.activeElement.tagName}));
  console.log('②③④',JSON.stringify(s));
  assert.deepEqual(s.gf,['1.05,1,1,1,1,1','1.05,1,1,1,1,1','1,1,1,1,1,1']);
  assert.deepEqual(s.gop.slice(0,2),['본건은 표준지 대비 가로조건 우세함.','본건은 표준지 대비 가로조건 우세함.']);assert.equal(s.gop[2],null);
  assert.equal(s.op1,'본건은 표준지 대비 가로조건 우세함.','기호2 글상자도 바로');
  assert.deepEqual(s.gaf,['1,0.97,1,1,1,1','1,0.97,1,1,1,1','1,1,1,1,1,1']);
  assert.ok(/bgrp-a/.test(s.cls[0])&&/bgrp-a/.test(s.cls[1])&&!/bgrp/.test(s.cls[2]),'색 띠');
  assert.deepEqual(s.tag,['A','A'],'거래사례 표 묶음 글자');
  // 시산가액 단가도 같게
  const ap=await page.evaluate(()=>GONGSI_RESULT.rows.map(r=>Math.round(r.calculated)));
  assert.equal(ap[0],ap[1]);assert.notEqual(ap[0],ap[2]);
  // ⑤ 기호3을 A로 → 묶음 값을 받아 옴
  await page.evaluate(()=>{const e=document.querySelectorAll('#tblGaebyeol select.fgrp-sel')[2];e.value='A';e.dispatchEvent(new Event('change'));});
  assert.equal(await page.evaluate(()=>LANDS[2].gf.join(',')),'1.05,1,1,1,1,1');
  // ⑥ 저장 복원
  await page.evaluate(()=>saveForm());await page.waitForTimeout(900);
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.facSetGrp&&LANDS.length===3);
  const re=await page.evaluate(()=>{showTab('gongsi');calcGongsi();return [...document.querySelectorAll('#tblGaebyeol select.fgrp-sel')].map(e=>e.value);});
  assert.deepEqual(re,['A','A','A']);
  // ⑦ 기호3 풀고 기호3만 고치면 나머지는 그대로
  await page.evaluate(()=>{const e=document.querySelectorAll('#tblGaebyeol select.fgrp-sel')[2];e.value='';e.dispatchEvent(new Event('change'));});
  await page.evaluate(()=>{const i=document.querySelectorAll('#tblGaebyeol input.fac')[12];i.value='0.95';i.dispatchEvent(new Event('input'));});
  assert.deepEqual(await page.evaluate(()=>LANDS.map(L=>L.gf[0])),['1.05','1.05','0.95']);
  assert.deepEqual(errs,[],errs.join('\n'));
  console.log('PASS');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

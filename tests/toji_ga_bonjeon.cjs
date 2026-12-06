// 거래사례 선정은 본건 기준(2026-12-02) — 표준지 A·B를 고르던 거래사례 표 「거래사례 선정」·거래사례비교법 채택 표를
// 「이 사례를 쓸 본건 기호」(- / 전체 / 기호 1 / 기호 2) 고르기로. 「그밖의요인 선정」만 표준지(A·B) 고르기 그대로.
// 옛 건(표준지에 짝지은 거래사례 STDS[j].gaCid)은 불러올 때 필지별 사례로 옮겨 결과가 그대로.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_ga_bonjeon.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:1700,height:1000}});const page=await ctx.newPage();
  const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html?mode=land',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.applyForm);
  const setup=()=>page.evaluate(()=>{
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    const tm=f=>({reg:'대구 동구',use:'준주거',from:'25.01.01',to:'26.03.31',factor:f});
    LANDS=[{소재지:'율암동',지번:'1103-1',지목:'장',면적:'1000',용도지역:'준주거',공시지가:'800000',비고:'-',stdIdx:0,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1']},
           {소재지:'율암동',지번:'1103-2',지목:'장',면적:'500',용도지역:'준주거',공시지가:'800000',비고:'-',stdIdx:1,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1']}];
    STDS=[{소재지:'상매동',지번:'515-8',지목:'공장용지',면적:'1819.2',공시지가:'861300',용도지역:'준주거'},
          {소재지:'율암동',지번:'1143',지목:'공장용지',면적:'10169.8',공시지가:'846100',용도지역:'준주거'}];
    TRADES=[{loc:'율암동 10',use:'준주거',jimok:'장',date:'2025.01.01',landA:'1000',total:'1000000000',timeMeta:tm('1.01000')},
            {loc:'율암동 20',use:'준주거',jimok:'장',date:'2025.01.01',landA:'1000',total:'1200000000',timeMeta:tm('1.02000')},{}];
    APPRS=[];ETC={type:'t',idx:0,std:0};GA={idx:0};
    for(const [k,v] of Object.entries({base_gijun:'2026.03.31',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1.01',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1',ga_time:'1.01',ga_sajeong:'1',ga_area:'1'}))set(k,v);
    for(let i=1;i<=6;i++)set('e_f'+i,'1.00');
    renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();calcGeorae();
  });
  await setup();
  const st=()=>page.evaluate(()=>{const rows=[...document.querySelectorAll('#tblTrade tr')];
    const row=t=>rows.find(r=>r.cells[0]&&r.cells[0].textContent.replace(/\s/g,'')===t);
    return {multi:stdMulti(),
      etcSel:row('그밖의요인선정').querySelectorAll('select.std-pick').length,
      gaRadio:row('거래사례선정').querySelectorAll('input[type=radio]').length,gaSel:row('거래사례선정').querySelectorAll('select').length,
      pickRadio:document.querySelectorAll('#tblTradePick input[type=radio]').length,pickSel:document.querySelectorAll('#tblTradePick select').length,
      ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),cap:document.getElementById('tblGaFactorsCap')?document.getElementById('tblGaFactorsCap').textContent:''};});
  const s1=await st();console.log('① 표준지 둘',s1);
  assert.equal(s1.multi,true);assert.ok(s1.etcSel>0);
  assert.equal(s1.gaRadio,0);assert.equal(s1.gaSel,3);assert.equal(s1.pickRadio,0);assert.equal(s1.pickSel,3);   // 사례 3열(셋째는 빈 열)
  assert.deepEqual(s1.ga,[0,0]);assert.ok(!/표준지/.test(s1.cap),s1.cap);assert.ok(/본건 기호/.test(s1.cap),s1.cap);
  const opts=await page.evaluate(()=>[...document.querySelectorAll('#tblTradePick select')[1].options].map(o=>o.textContent));
  console.log('선택지',opts);assert.deepEqual(opts,['-','전체','기호 1 (1103-1)','기호 2 (1103-2)']);
  // 사용자 화면: 선정 없이 #2 → 기호 1만
  const pick=(i,v)=>page.evaluate(([i,v])=>{const s=document.querySelectorAll('#tblTradePick select')[i];s.value=v;s.dispatchEvent(new Event('change'));},[i,v]);
  await page.evaluate(()=>{GA={idx:-1};renderTrade();calcGeorae();});
  await pick(1,'k0');
  let r=await page.evaluate(()=>({ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),sel:[...document.querySelectorAll('#tblTradePick select')].map(s=>s.value),
    row:[...document.querySelectorAll('#tblTrade select[onchange^="setGaBonjeon"]')].map(s=>s.value)}));
  console.log('#2 → 기호 1',r);assert.equal(r.ga[0],1);assert.notEqual(r.ga[1],1);assert.deepEqual(r.sel,['','k0','']);assert.deepEqual(r.row,r.sel);
  // #3은 없음(빈 열) — #1 → 기호 2
  await pick(0,'k1');
  r=await page.evaluate(()=>({ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),sel:[...document.querySelectorAll('#tblTradePick select')].map(s=>s.value)}));
  console.log('#1 → 기호 2',r);assert.deepEqual(r.ga,[1,0]);assert.deepEqual(r.sel,['k1','k0','']);
  // #2 → 전체
  await pick(1,'all');
  r=await page.evaluate(()=>({ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),sel:[...document.querySelectorAll('#tblTradePick select')].map(s=>s.value),gaIdx:GA.idx}));
  console.log('#2 → 전체',r);assert.deepEqual(r.ga,[1,1]);assert.deepEqual(r.sel,['','all','']);assert.equal(r.gaIdx,1);
  // 개별요인 표 「사례」 칸에서 기호 2만 #1 → 위 선택도 따라감
  await page.evaluate(()=>setGaPick(1,'0'));
  r=await page.evaluate(()=>({ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),sel:[...document.querySelectorAll('#tblTradePick select')].map(s=>s.value)}));
  assert.deepEqual(r.ga,[1,0]);assert.deepEqual(r.sel,['k1','k0','']);
  // #2 해제(-) → 기호 1은 사례 없음, 기호 2는 #1 그대로
  await pick(1,'');
  r=await page.evaluate(()=>({ga:GEORAE_RESULT.rows.map(r=>r.caseIdx)}));
  assert.notEqual(r.ga[0],1);assert.equal(r.ga[1],0);
  // 필지 하나면 종전 라디오
  const one=await page.evaluate(()=>{const keep=LANDS;LANDS=[keep[0]];renderLands();renderTrade();
    const n={radio:document.querySelectorAll('input[name="pickTradeGa"]').length,sel:document.querySelectorAll('#tblTradePick select').length};LANDS=keep;renderLands();renderTrade();return n;});
  assert.deepEqual(one,{radio:3,sel:0});
  // ② 옛 건 — 표준지 B에 거래사례 #2를 짝지어 둔 저장(gaCid) → 2번 필지만 #2, 1번은 선정 #1
  const old=await page.evaluate(()=>{LANDS.forEach(L=>delete L.gaPick);GA={idx:0};const o=JSON.parse(JSON.stringify(collect()));
    o.STDS[1].gaCid=caseId(TRADES[1]);o.TRADES[1]._cid=TRADES[1]._cid;applyForm(o);renderStds();renderLands();renderTrade();calcGongsi();calcGeorae();
    return {ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),cid:STDS.some(S=>S.gaCid),pick:LANDS.map(L=>!!L.gaPick),gaIdx:GA.idx};});
  console.log('② 옛 건 옮기기',old);
  assert.deepEqual(old.ga,[0,1]);assert.equal(old.cid,false);assert.deepEqual(old.pick,[false,true]);assert.equal(old.gaIdx,0);
  // ③ 옛 건 — 선정 없이 A·B 모두 같은 거래사례 → 그냥 선정으로
  const old2=await page.evaluate(()=>{LANDS.forEach(L=>delete L.gaPick);const o=JSON.parse(JSON.stringify(collect()));o.GA={idx:-1};
    const cid=caseId(TRADES[1]);o.TRADES[1]._cid=cid;o.STDS[0].gaCid=cid;o.STDS[1].gaCid=cid;applyForm(o);renderTrade();calcGeorae();
    return {ga:GEORAE_RESULT.rows.map(r=>r.caseIdx),pick:LANDS.map(L=>!!L.gaPick),gaIdx:GA.idx};});
  console.log('③ 옛 건 같은 사례',old2);
  assert.deepEqual(old2.ga,[1,1]);assert.deepEqual(old2.pick,[false,false]);assert.equal(old2.gaIdx,1);
  if(process.env.TOJI_OUT){await page.evaluate(()=>{try{showTab('trade');}catch(e){}});await page.locator('#tblTrade').screenshot({path:path.join(process.env.TOJI_OUT,'toji_ga_bonjeon.png')});}
  assert.deepEqual(errs,[]);console.log('✅ toji_ga_bonjeon 통과');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

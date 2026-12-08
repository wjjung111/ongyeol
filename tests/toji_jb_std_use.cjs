// 토건 시점수정(지가변동률) 용도 = 비교표준지 용도지역(2026-12-08, 사용자: 「비교표준지가 계관인데 왜 자동으로 인식 못 해」 — 양주 선암리 계획관리 표준지가 주거지역으로 계산됨)
// ① jbUseName: 계관·계획관리지역·자보·관리지역 등 → 지가변동률 표 용도 이름
// ② 표준지 하나(계획관리) + 공통 용도 칸이 이미 「주거지역」 → 자동조회 누르면 계획관리지역으로 계산
// ③ 그 뒤 용도 드롭다운을 손으로 바꾸면 그 값 유지(자동으로 덮지 않음)
// ④ 표준지 용도를 못 읽으면(빈칸) 공통 용도 그대로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_jb_std_use.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1400,height:1000}}),p=await ctx.newPage(),errs=[];
    p.on('pageerror',e=>errs.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await p.goto(base+'/'+encodeURI('토지건물.html')+'?mode=land',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.ARAP_JIBYUN_DATA&&window.jbUseName&&document.getElementById('btnJb'));
    // ①
    const n=await p.evaluate(()=>['계관','계획관리지역','생관','보전관리','관리지역','농림지역','자보','자연환경보전지역','자연녹지','2종일주','일반상업','','??'].map(jbUseName));
    assert.deepEqual(n,['계획관리지역','계획관리지역','생산관리지역','보전관리지역','관리(통합)지역','농림지역','자연환경보전지역','자연환경보전지역','녹지지역','주거지역','상업지역','','']);
    // ②
    const F=await p.evaluate(()=>+window.ARAP_JIBYUN_DATA.latestYm);const ly=Math.floor(F/100),lm=F%100;
    const gijun=`${ly}.${String(lm).padStart(2,'0')}.01`;
    await p.evaluate(({gijun})=>{
      document.getElementById('base_gongsi').value=`${+gijun.slice(0,4)}.01.01`;document.getElementById('base_gijun').value=gijun;
      document.getElementById('jb_region').value='경기 양주시';document.getElementById('jb_use').value='주거지역';
      LANDS=[{소재지:'선암리',지번:'190',면적:'300',용도지역:'계획관리',stdIdx:0}];
      STDS=[{소재지:'선암리',지번:'189-7',면적:'250',지목:'대',용도지역:'계획관리',공시지가:'580,800'}];
      renderStds();renderLands();calcGongsi();showTab('gongsi');
    },{gijun});
    await p.evaluate(()=>document.getElementById('btnJb').click());
    await p.waitForFunction(()=>/완료/.test(document.getElementById('jbStatus').textContent),null,{timeout:20000});
    assert.equal(await p.inputValue('#jb_selUse'),'계획관리지역','드롭다운 = 표준지 용도');
    assert.equal(await p.inputValue('#jb_use'),'계획관리지역','표 용도지역 칸');
    const want=await p.evaluate(async()=>(await roneCumulative(document.getElementById('jb_selRegion').value,'계획관리지역',parseYmd(document.getElementById('base_gongsi').value),parseYmd(document.getElementById('base_gijun').value))).toFixed(5));
    assert.equal(await p.inputValue('#jb_factor'),want,'계획관리지역 변동률로 계산');
    // ③ 손으로 바꾸면 유지
    await p.selectOption('#jb_selUse','주거지역');
    await p.waitForFunction(()=>document.getElementById('jb_use').value==='주거지역',null,{timeout:20000});
    assert.equal(await p.inputValue('#jb_selUse'),'주거지역');
    // ④ 못 읽는 용도면 그대로
    const r=await p.evaluate(()=>{STDS[0].용도지역='';renderStds();return {changed:jbSyncStdUse(),sel:document.getElementById('jb_selUse').value};});
    assert.deepEqual(r,{changed:false,sel:'주거지역'});
    if(process.env.SHOT)await p.locator('#gsJbCard').screenshot({path:process.env.SHOT});
    assert.deepEqual(errs,[]);console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

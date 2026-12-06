// 토건 용도지역 줄임말 → 지가변동률 용도(2026-11-30, 사용자: 「생관」이면 생산관리 시점수정이 안 되고 녹지로 계산됨)
// ① 생관·계관·보관·자녹·생녹·보녹·자보 인식 ② 사례 용도지역이 「생관」이면 생산관리지역으로 ③ 못 읽는 용도면 화면에 ⚠(서류엔 안 나감) ④ 표준지 줄도 「생관」 인식
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_use_abbr.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ARAP_JIBYUN_DATA&&window.jbUseGroup);
    // ①
    const g=await page.evaluate(()=>['생관','계관','보관','자녹','생녹','보녹','자보','생산관리','계획관리지역','자연녹지','1종일주','일반상업'].map(jbUseGroup));
    assert.deepEqual(g,['생산관리','계획관리','보전관리','녹지','녹지','녹지','자연환경','생산관리','계획관리','녹지','주거','상업']);
    // ②③ 사례 시점수정
    const r=await page.evaluate(async()=>{
      ['base_gongsi','base_gijun','jb_region','jb_use'].forEach((k,i)=>document.getElementById(k).value=['2026.01.01','2026.05.22','전북 군산시','녹지지역'][i]);
      await jbPrepare(null,202605);
      const sel=document.getElementById('jb_selUse');sel.value='녹지지역';
      const gw=(await roneCumulative('전북 > 군산시','생산관리지역',parseYmd('2026.01.16'),parseYmd('2026.05.22'))).toFixed(5);
      const a={loc:'전북 군산시 오곡리 1',use:'생관',unit:'70,000',base:'2026.01.16'},b={loc:'전북 군산시 오곡리 2',use:'??',unit:'70,000',base:'2026.01.16'};
      const ra=await computeCaseTime(a,'a',null,true),rb=await computeCaseTime(b,'a',null,true);
      return {gw,a:ra.meta,b:rb.meta,warnA:timeWarn(ra.meta),warnB:timeWarn(rb.meta),doc:timeMetaLabel(rb.meta)};});
    assert.equal(r.a.use,'생산관리지역');assert.equal(r.a.factor,r.gw,'생관 = 생산관리지역 변동률');assert.equal(r.warnA,'');
    assert.equal(r.b.use,'녹지지역');assert.match(r.warnB,/⚠ 사례 용도지역\(\?\?\)을 못 읽어 「녹지지역」 기준으로 계산/);
    assert(!/⚠/.test(r.doc),'서류 글자엔 경고 없음');
    // ④ 표준지 줄
    const s=await page.evaluate(async()=>{
      LANDS=[{소재지:'쌍봉리',지번:'1',면적:'100',stdIdx:0},{소재지:'오곡리',지번:'2',면적:'100',stdIdx:1}];
      STDS=[{소재지:'쌍봉리',지번:'3',용도지역:'자녹',공시지가:'46,500'},{소재지:'오곡리',지번:'4',용도지역:'생관',공시지가:'25,600'}];
      renderStds();renderLands();calcGongsi();await jbComputeStds();
      return {u:STDS.map(S=>S.jb.use),st:document.getElementById('jbStatus').textContent};});
    assert.deepEqual(s.u,['녹지지역','생산관리지역'],'표준지 줄임말');assert(!/못 읽음/.test(s.st));
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

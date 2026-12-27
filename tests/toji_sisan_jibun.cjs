// 토건 시산가액 표(2-1·2-2) 일련번호 아래 본건 지번 — 칸 글자는 번호 그대로 (2026-12-28)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_sisan_jibun.cjs [스크린샷경로]
const assert=require('assert/strict'),path=require('path'),fs=require('fs'),http=require('http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1400,height:900}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    await ctx.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');});
    await page.goto(base+'/'+encodeURI('토지건물.html'),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof landNoCell==='function'&&typeof landChanged==='function');
    await page.evaluate(()=>{
      LANDS=[{소재지:'초월읍 쌍동리',지번:'371',지목:'답',면적:'3180'},{소재지:'쌍동리',지번:'산37-4',지목:'답',면적:'1074'},{소재지:'쌍동리',지번:'370',지목:'답',면적:'1104',out:true},{소재지:'',지번:'',면적:'10'}];
      STDS=[{소재지:'산이리',지번:'95-5',지목:'답',공시지가:'162100',용도지역:'농림'}];TRADES=[{}];GA={idx:0};renderStds();landChanged();showTab('gongsi');calcGongsi();calcGeorae();});
    for(const id of ['tblSisan','tblGaSisan']){
      const c=await page.$$eval('#'+id+' tr:not(.sumrow) td:first-child',els=>els.map(e=>[e.textContent,(e.querySelector('.no-jb')||{dataset:{}}).dataset.jb||'']));
      assert.deepEqual(c,[['1','쌍동리 371'],['2','쌍동리 산37-4'],['3','쌍동리 370'],['4','']],id);
    }
    assert.match(await page.$eval('#tblSisan .no-jb',e=>getComputedStyle(e,'::after').content),/쌍동리 371/);
    if(process.argv[2])await page.locator('#tblSisan').screenshot({path:process.argv[2]});
    // 묶으면 첫 필지 지번 외 n
    assert.equal(await page.evaluate(()=>{const g=window.grpIdx;window.grpIdx=()=>[0,1];const d=document.createElement('div');d.innerHTML=groupNoCell();window.grpIdx=g;return d.querySelector('.no-jb').dataset.jb;}),'쌍동리 371 외 1');
    assert.deepEqual(errors,[]);console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

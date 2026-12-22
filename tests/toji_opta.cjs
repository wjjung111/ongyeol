// 토건 개별요인 비교의견 글상자 3종(공시지가기준법 gop · 거래사례비교법 gaop · 그 밖의 요인 eop) — 높이 조절·크기 고정 검증
// - 글상자(textarea.opta) + 🔓 단추, 끌어 높이 바꾸면 그 칸만(2026-12-22) + 새로고침해도 유지
// - 🔒 누르면 끌기 막힘(resize:none), 다시 누르면 풀림. Enter 줄바꿈 가능(2026-12-22)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_opta.cjs [캡처폴더]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),shot=process.argv[2];
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    const setup=async()=>{
      await page.waitForFunction(()=>window.ArapTojiDocuments);
      await page.evaluate(()=>{
        LANDS=[{소재지:'가동',지번:'1-1',지목:'대',면적:'100',용도지역:'2종일주',공시지가:'800000',stdIdx:0,gop:'본건 의견 <b>&'}];
        STDS=[{소재지:'표준동',지번:'20-1',지목:'대',면적:'150',공시지가:'1000000',용도지역:'2종일주'}];
        TRADES=[{loc:'가동 1-1',landA:'100',total:'500000000',date:'2025.01.10'}];APPRS=[];ETC={type:'t',idx:0};GA={idx:0};
        renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();showTab('gongsi');
      });
      await page.waitForTimeout(100);
    };
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});await setup();
    const kinds=()=>page.evaluate(()=>[...document.querySelectorAll('textarea.opta')].map(t=>t.dataset.ok));
    const ks=await kinds();
    for(const k of ['gop','gaop','eop'])assert.ok(ks.includes(k),'글상자 종류 '+k+' 있음: '+ks);
    // 값 이스케이프 그대로
    assert.equal(await page.evaluate(()=>document.querySelector('#tblGaebyeol textarea.opta,#gsFacCard textarea.opta[data-ok="gop"]').value),'본건 의견 <b>&');
    // 끌어 높이 조절 (gop)
    const ta=page.locator('#gsFacCard textarea.opta[data-ok="gop"]').first();
    await ta.evaluate(e=>e.scrollIntoView({block:"center"}));   // 2-1 맨 위에 시산가액·비교 표가 생겨 화면 밖일 수 있음
    const b=await ta.boundingBox();
    await page.mouse.move(b.x+b.width-3,b.y+b.height-3);await page.mouse.down();await page.mouse.move(b.x+b.width-3,b.y+b.height+60,{steps:5});await page.mouse.up();
    await page.waitForTimeout(100);
    const h1=await page.evaluate(()=>{const t=document.querySelector('#gsFacCard textarea.opta[data-ok="gop"]'),c=optaGet()[optaKey(t)];return c&&c.h;});
    assert.ok(h1>b.height+40,'높이 저장: '+b.height+'→'+h1);
    // 다시 그려도 그 높이
    await page.evaluate(()=>{renderLands();calcGongsi();});await page.waitForTimeout(100);
    assert.ok(Math.abs((await ta.boundingBox()).height-h1)<2,'다시 그린 뒤 높이 유지');
    // 다른 종류는 그대로
    const eh=(await page.locator('textarea.opta[data-ok="eop"]').first().boundingBox()).height;
    assert.ok(eh<h1-30,'그 밖의 요인 칸은 영향 없음');
    // 🔒 고정
    await page.locator('#gsFacCard .opta-lk[data-ok="gop"]').first().click();
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#gsFacCard textarea.opta[data-ok="gop"]')).resize),'none');
    assert.equal(await page.locator('#gsFacCard .opta-lk[data-ok="gop"]').first().textContent(),'🔒');
    await ta.evaluate(e=>e.scrollIntoView({block:"center"}));
    const b2=await ta.boundingBox();
    await page.mouse.move(b2.x+b2.width-3,b2.y+b2.height-3);await page.mouse.down();await page.mouse.move(b2.x+b2.width-3,b2.y+b2.height+80,{steps:5});await page.mouse.up();
    assert.ok(Math.abs((await ta.boundingBox()).height-b2.height)<2,'고정 중엔 안 늘어남');
    // Enter → 줄바꿈 들어감(2026-12-22 사용자 요청)
    await ta.click();await page.keyboard.press('End');await page.keyboard.type(' 끝');await page.keyboard.press('Enter');await page.keyboard.type('다음');
    const v=await ta.inputValue();assert.ok(v.endsWith('끝\n다음'),'줄바꿈 들어감: '+v);
    assert.equal(await page.evaluate(()=>LANDS[0].gop),v,'값 저장');
    if(shot)await page.locator('#gsFacCard').screenshot({path:path.join(shot,'toji_opta.png')});
    // 새로고침해도 높이·고정 유지
    await page.reload({waitUntil:'domcontentloaded'});await setup();
    const t2=page.locator('#gsFacCard textarea.opta[data-ok="gop"]').first();
    assert.ok(Math.abs((await t2.boundingBox()).height-h1)<3,'새로고침 뒤 높이 유지');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#gsFacCard textarea.opta[data-ok="gop"]')).resize),'none','새로고침 뒤 고정 유지');
    // 풀기
    await page.locator('#gsFacCard .opta-lk[data-ok="gop"]').first().click();
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#gsFacCard textarea.opta[data-ok="gop"]')).resize),'vertical');
    if(shot)await page.locator('#gsEtcCard').screenshot({path:path.join(shot,'toji_opta_etc.png')});
    assert.deepEqual(errors,[]);
    console.log('toji_opta OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

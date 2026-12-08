// 토건 일부 필지만 일단지 — 표 위 「일단지 필지 고르기」 칩 + 같은 필지 중복 경고 + 묶음 밖 필지 개별요인 A~E 묶음 (2026-12-08 사용자: 7필지 중 230-3·229-2만 일단지, 7번에 230-3이 또 들어감)
// ① 중복(1번 = 7번 230-3) 지번 칸 주황 + 아래 안내 → 지우면 사라짐 ② 일단지 체크 → 띠에 칩 6개 전부 빨강 + 「전부 일단지」 안내
// ③ 칩 3~6 누르면 1·2만 일단지(묶은 면적 5,067, 묶음 줄 연한 빨강) ④ 2-1 탭: 일단지 한 줄 + 3~6은 A~E 묶음 칸 → 3·5·6을 A로 묶으면 같이 바뀜(4는 그대로)
// ⑤ 일단지 끄면 띠 없음
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_ildanji_pick.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1100}});const page=await ctx.newPage();const errs=[],dialogs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
    page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.setIldanji&&window.setGrpIn&&window.renderGrpPick);
    await page.evaluate(()=>{const L=(jb,jm,a,pr)=>({소재지:'선암리',지번:jb,지목:jm,면적:a,용도지역:'계획관리',이용상황:'상업용',도로교통:'중로한면',형상:'사다리형',지세:'평지',공시지가:pr,비고:'-',stdIdx:0,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1']});
      LANDS=[L('230-3','대','3851','537800'),L('229-2','대','1216','537800'),L('230-16','전','702','191600'),L('230-17','도로','43','191600'),L('230-18','전','99','191600'),L('230-19','전','169','191600'),L('230-3','대','3851','537800')];
      STDS=[{소재지:'선암리',지번:'1',지목:'대',면적:'3000',공시지가:'537800',용도지역:'계획관리',daegu:'상업지대'}];TRADES=[{}];APPRS=[];renderStds();renderLands();calcGongsi();});
    // ① 중복
    let d=await page.evaluate(()=>({n:document.querySelectorAll('#landTbl td.dup-c').length,hint:document.getElementById('landDupHint').textContent,
      title:document.querySelector('#landTbl td.dup-c').title}));
    console.log('①',JSON.stringify(d));
    assert.equal(d.n,2);assert.match(d.hint,/1번 = 7번 \(230-3\)/);assert.match(d.title,/7번과 같은 필지/);
    await page.evaluate(()=>delLand(6));
    d=await page.evaluate(()=>({n:document.querySelectorAll('#landTbl td.dup-c').length,show:getComputedStyle(document.getElementById('landDupHint')).display,len:LANDS.length}));
    assert.deepEqual(d,{n:0,show:'none',len:6},'지우면 경고 사라짐');
    // ② 일단지 체크
    await page.click('#ov_ildanji');
    const chips=()=>page.evaluate(()=>({show:getComputedStyle(document.getElementById('grpPickBar')).display,
      chips:[...document.querySelectorAll('#grpPickBar .gp-chip')].map(c=>(c.classList.contains('on')?'●':'○')+c.textContent.trim()),
      head:(document.querySelector('#grpPickBar .gp-h')||{}).textContent||'',need:document.getElementById('grpPickBar').classList.contains('need'),
      rows:document.querySelectorAll('#landTbl tr.grp-on-row').length,grp:grpIdx(),area:groupTotal()}));
    let c=await chips();console.log('②',JSON.stringify(c));
    assert.equal(c.show,'block');assert.equal(c.chips.length,6);assert.ok(c.chips.every(x=>x[0]==='●'));
    assert.ok(c.need);assert.match(c.head,/6필지 전부 일단지예요/);
    // ③ 칩 3~6 끄기(실제 클릭)
    for(let k=0;k<4;k++)await page.locator('#grpPickBar .gp-chip').nth(2+k).click();
    c=await chips();console.log('③',JSON.stringify(c));
    assert.deepEqual(c.grp,[0,1]);assert.equal(c.rows,2);assert.equal(c.area,5067);assert.ok(!c.need);
    assert.deepEqual(c.chips.map(x=>x[0]),['●','●','○','○','○','○']);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#landTbl td.grp-ck input')].map(i=>i.checked)),[true,true,false,false,false,false],'묶음 체크 칸과 같은 값');
    // 두 필지 남았을 때 더 빼면 막음
    await page.locator('#grpPickBar .gp-chip').nth(0).click();
    assert.ok(dialogs.some(m=>/둘 이상/.test(m)));assert.deepEqual(await page.evaluate(()=>grpIdx()),[0,1]);
    // ④ 2-1 탭 — 일단지 한 줄 + 3~6 A~E
    await page.evaluate(()=>showTab('gongsi'));
    const f=await page.evaluate(()=>({first:[...document.querySelectorAll('#tblGaebyeol tr')].filter(tr=>tr.querySelector('input.fac')).map(tr=>[...tr.cells[0].childNodes].filter(n=>n.tagName!=='SELECT').map(n=>n.textContent).join('')),
      sels:document.querySelectorAll('#tblGaebyeol select.fgrp-sel').length}));
    console.log('④',JSON.stringify(f));
    assert.deepEqual(f.first,['일단지','3','4','5','6']);assert.equal(f.sels,4,'묶음 밖 4필지만 A~E');
    await page.evaluate(()=>{[2,4,5].forEach(i=>facSetGrp(i,'A'));});
    const in3=page.locator('#tblGaebyeol tr[data-grp="A"] input.fac').first();
    await in3.fill('');await in3.type('0.90');
    const gf=await page.evaluate(()=>LANDS.map(L=>L.gf[0]));
    assert.deepEqual(gf,['1','1','0.90','1','0.90','0.90'],'3·5·6만 같이');
    const leg=await page.evaluate(()=>document.getElementById('facGrpLegend').textContent);
    assert.match(leg,/기호 3 · 기호 5 · 기호 6/);
    // ⑤ 일단지 끄면 띠 없음
    await page.evaluate(()=>showTab('daesang'));await page.click('#ov_ildanji');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('grpPickBar')).display),'none');
    assert.deepEqual(errs,[],errs.join('\n'));
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

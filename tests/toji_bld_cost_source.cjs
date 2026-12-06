// 건물표준단가 자료 고르기 — 협회(재조달원가 자료집) / 부동산원(건물신축단가표 2025.7). 고른 자료의 분류·단가가 뜨고, 담으면 의견서 출처에 그 자료 이름이 들어간다.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_cost_source.cjs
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
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapBuildingCost&&window.ArapTojiOpinion);
    await page.evaluate(()=>showTab('bld'));
    const cats=()=>page.$$eval('#bc_category option',o=>o.map(x=>x.value).filter(Boolean));
    // 처음은 협회 자료(예전과 같음)
    const src=()=>page.$eval('#bc_source [aria-pressed="true"]',b=>b.getAttribute('data-src'));
    assert.equal(await src(),'kapa');assert.equal(await page.$$eval('#bc_source button',b=>b.filter(x=>x.offsetWidth).length),2,'버튼 둘이 한 번에 보인다');
    assert.ok((await cats()).includes('공업용'),'협회 대분류');
    assert.equal(await page.evaluate(()=>ARAP_BUILDING_COSTS_REB.records.length),430,'부동산원 자료 건수');
    // 부동산원으로 바꾸면 분류가 바뀐다
    await page.click('#bc_source [data-src="reb"]');
    const c=await cats();
    assert.ok(c.includes('근린생활시설')&&c.includes('창고시설')&&!c.includes('공업용'),'부동산원 대분류: '+c.join(','));
    assert.match(await page.textContent('#bc_foot'),/한국부동산원, 2025년 7월 기준/);
    await page.selectOption('#bc_category','단독주택');await page.selectOption('#bc_usage','일반주택');
    const label=await page.$eval('#bc_case option:nth-child(2)',o=>o.textContent);
    assert.equal(label,'목조 목조지붕틀/시멘트기와잇기 · 2급 · 1,503,000원/㎡','엑셀 첫 줄 2급 = 1,503,000');
    await page.selectOption('#bc_case',{index:1});
    assert.match(await page.textContent('#bc_detail'),/1-1-1-1 \| 일반주택 .* 내용연수 35년 \(30~40\)$/);
    await page.click('#bc_add');
    assert.equal(await page.inputValue('#op_costRows'),'1-1-1-1\t일반주택\t목조 목조지붕틀/시멘트기와잇기\t2\t1,503,000\t35\t(30~40)');
    assert.equal(await page.inputValue('#op_costSource'),'한국부동산원, 2025년 건물신축단가표');
    assert.equal(await page.$$eval('#bc_selected tr',t=>t.length),1);
    // 고른 자료는 새로 고쳐도 그대로
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapBuildingCost);
    assert.equal(await src(),'reb');
    assert.ok((await cats()).includes('창고시설'));
    // 협회로 돌아가 하나 더 담으면 출처가 둘 다
    await page.evaluate(()=>showTab('bld'));
    await page.click('#bc_source [data-src="kapa"]');
    assert.ok((await cats()).includes('공업용'));
    await page.selectOption('#bc_category','단독주택');await page.selectOption('#bc_usage','일반주택');await page.selectOption('#bc_case',{index:1});
    assert.match(await page.textContent('#bc_detail'),/원본 \d+쪽$/);
    await page.evaluate(()=>{document.getElementById('op_costRows').value='';document.getElementById('op_costSource').value='한국부동산원, 2025년 건물신축단가표';});
    await page.click('#bc_add');
    assert.equal(await page.inputValue('#op_costSource'),'한국부동산원, 2025년 건물신축단가표; 2025년도 적용 건축물 재조달원가 자료집, 건물표준단가');
    if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
    assert.deepEqual(errors,[]);
    console.log('toji_bld_cost_source OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

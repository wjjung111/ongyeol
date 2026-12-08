// 입주권 — 집건과 같은 표 조작·저장건 관리(2026-12-08)
//  ① 거래사례 표: 「선정」 칸(td.sel-chk) · 머리글 눌러 정렬(기호는 줄 순서대로, 감정평가액은 그대로) · 열 너비 끌기(arap-colw-ipj-cases)
//  ② 평가전례: 카파허브 붙여넣기 → 전례 한 줄
//  ③ 저장된 건: ⧉ 복제 → 삭제(휴지통) → ↩ 되살리기
//  ④ 3. 서류 · 청구서: 내려받기 전 확인 + 평가서 내려받기 | 청구서, GitHub 백업 패널
// node tests/ipj_table_tools.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[],dialogs=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.type()==='prompt'?d.accept(d.defaultValue()):d.accept();});page.setDefaultTimeout(20000);
  await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return u.startsWith(url)?r.continue():r.abort();});
  await page.addInitScript(()=>{try{if(!sessionStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('arap-user-name','wdw');sessionStorage.setItem('seeded','1');}}catch(e){}});
  const ls=k=>page.evaluate(k=>localStorage.getItem(k),k);
  try{
    await page.goto(url+'/입주권.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('text=3. 서류 · 청구서',{timeout:60000});
    await page.click('text=2. 사례 · 가격산출');
    // ① 선정 칸 · 정렬 · 열 너비
    const chk=page.locator('td.sel-chk input[type=checkbox]');assert.equal(await chk.count(),4,'선정 칸 4줄');
    assert.equal(await page.locator('text=사례 선택').count(),0,'따로 있던 사례 선택 표 없음');
    const amt=()=>page.locator('.js-grp.res strong').innerText();
    const before=await amt();assert.equal(before,'6,313,565,001','샘플 감정평가액');
    const tbl=page.locator('table:has(td.sel-chk)');
    const col=async i=>tbl.locator('tbody tr').evaluateAll((rs,i)=>rs.map(r=>r.cells[i].querySelector('input')?r.cells[i].querySelector('input').value:r.cells[i].textContent),i);
    await tbl.locator('thead th',{hasText:/^단가/}).click();
    const up=(await col(10)).map(v=>+v.replace(/,/g,''));
    assert.deepEqual(up,[...up].sort((a,b)=>a-b),'단가 오름차순');
    assert.deepEqual(await col(3),['㉠','㉡','㉢','㉣'],'기호는 줄 순서대로');
    assert.equal(await amt(),before,'정렬해도 감정평가액 그대로(적용 사례는 id로 이어짐)');
    const th=tbl.locator('thead th').nth(6),w0=(await th.boundingBox()).width,g=await th.locator('.rsz-grip').boundingBox();
    await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+g.width/2+60,g.y+g.height/2,{steps:4});await page.mouse.up();
    const w1=(await th.boundingBox()).width;assert(Math.abs(w1-w0-60)<=3,'열 너비 +60 → '+w0+' → '+w1);
    assert.equal(JSON.parse(await ls('arap-colw-ipj-cases')).length,16,'열 너비 저장(이 브라우저)');
    await th.locator('.rsz-grip').dblclick();assert.equal(await ls('arap-colw-ipj-cases'),null,'더블클릭 = 기본 너비');
    console.log('① OK');
    // ② 평가전례 붙여넣기(카파허브)
    await page.locator('.kapa-paste').evaluate(el=>{const dt=new DataTransfer();
      dt.setData('text','평가목적\t소재지\t지번\t건물명\t동층호\t전용면적\t평가액/면적\t평가액(개별)\t기준시점\n일반거래\t서울특별시 서초구 방배동\t3283\t방배그랑자이\t106 18 1801\t59.96\t47,000,000\t2,818,120,000\t2026-03-02\n');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
    const pre=page.locator('.s3-card table').last().locator('tbody tr');
    await page.waitForFunction(()=>document.querySelectorAll('.s3-card table').length===2);
    assert.deepEqual(await pre.first().locator('input').evaluateAll(a=>a.map(i=>i.value)),['방배동','3283','방배그랑자이','106/18/1801','59.96','일반거래','2,818,120,000','2026.03.02'],'전례 한 줄');
    console.log('② OK');
    // ③ 복제 → 휴지통 → 되살리기
    await page.getByRole('button',{name:/📂 저장된 건/}).click();
    await page.locator('.copy-btn').first().click();await page.waitForTimeout(800);
    const ids=async()=>JSON.parse(await ls('ipj:case-list')||'[]').map(c=>c.id);
    const src=(await ids()).find(i=>!/-2$/.test(i)),cp=src+'-2';
    assert((await ids()).includes(cp),'복제본 목록에: '+(await ids()));
    assert.equal(JSON.parse(await ls('ipj:case:'+cp)).ov.caseNo,cp,'복제본 접수번호');
    await page.locator('.jr-del[aria-label="삭제 '+cp+'"]').click({force:true});await page.waitForTimeout(600);
    assert(!(await ids()).includes(cp)&&(await ls('ipj:case:'+cp))==null,'삭제 → 목록·저장소에서 빠짐');
    assert.equal(JSON.parse(await ls('ipj:trash'))[0].id,cp,'휴지통에 보관');
    await page.getByRole('button',{name:/📂 저장된 건/}).click();
    await page.locator('.trash-btn').click();await page.getByRole('button',{name:'↩ 되살리기'}).first().click();await page.waitForTimeout(600);
    assert((await ids()).includes(cp)&&JSON.parse(await ls('ipj:trash')).length===0,'되살리기');
    assert(await page.locator('.ipj-sync').getByText('GitHub 자동 백업').isVisible(),'백업 패널');
    console.log('③ OK');
    // ④ 3탭 배치
    await page.click('text=3. 서류 · 청구서');
    assert.equal(await page.locator('.k4-right').evaluate(e=>getComputedStyle(e).gridTemplateColumns),'480px 600px','확인·서류 | 청구서 2단');
    for(const t of ['내려받기 전 확인','평가서 내려받기','📨 청구서'])assert(await page.locator('text='+t).first().isVisible(),t);
    assert.deepEqual(errors,[]);console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

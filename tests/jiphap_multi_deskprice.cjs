// 집합건물 여러 호수 「상세물건정보」 탁상가격 — 단위 선택(원·백만원·천만원·억원) = 입력 단위, 소수점 입력 (2026-11-29)
//  ① 백만원 + 6.4 → 저장 6,400,000원 · 탁상단가 = 6,400,000/면적  ② '원' 선택 시 원 단위 그대로  ③ ▲ = 단위만큼 증가  ④ 단위 바꾸면 같은 금액을 새 단위로 표시
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_multi_deskprice.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const unit=(id,ho)=>({id,dong:'가',floor:'1',ho,area:'12.8',evalArea:'',assessedArea:'12.8'});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    await page.addInitScript(({us})=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');
      localStorage.setItem('arap-user-name','wdw');(localStorage.setItem('arap-jiphap-mode','multi'),sessionStorage.setItem('arap-jiphap-mode','multi'));
      localStorage.setItem('v2:appraisal-case-list',JSON.stringify([{id:'DSK',label:'탁상 검증'}]));
      localStorage.setItem('v2:case:DSK',JSON.stringify({ov:{caseNo:'DSK',client:'검증',jibun:'대구광역시 중구 덕산동 96-15',units:us,baseDate:'2026.11.03',writeDate:'2026.11.03'},cases:[],propType:'주거용'}));
      localStorage.setItem('v2:last-case-id','DSK');},{us:[unit(1,'30'),unit(2,'31')]});
    await page.goto(base+'/s3r86w8a.html?last=1');
    const scope=page.locator('#root-multi');
    await scope.getByText('1. 접수 · 대상물건',{exact:true}).first().waitFor({timeout:60000});
    if(!(await page.evaluate(()=>document.querySelector('#root-multi').innerText.includes('DSK')))){
      await scope.locator('button',{hasText:'저장된 건'}).first().click();
      await scope.getByText('탁상 검증').first().click();
    }
    const price=s=>scope.getByLabel('탁상가격 '+s,{exact:true});
    const unitSel=s=>scope.getByLabel('탁상가격 단위 '+s,{exact:true});
    const uprice=s=>scope.getByLabel('탁상단가 '+s,{exact:true});
    // 단위 목록에 '원' 포함
    const opts=await unitSel('가').locator('option').allTextContents();
    assert.deepEqual(opts,['원','백만원','천만원','억원']);
    // ① 백만원(기본) + 소수점
    await price('가').click();await price('가').pressSequentially('6.4');
    assert.equal(await price('가').inputValue(),'6.4','소수점 그대로 보임');
    assert.equal(await uprice('가').inputValue(),'500,000','6,400,000 / 12.8');
    assert.ok((await price('가').locator('xpath=ancestor::table').locator('tbody tr').last().innerText()).includes('6,400,000'),'합계는 원');
    // ③ ▲ = 1백만원
    await price('가').locator('xpath=..').locator('button',{hasText:'▲'}).click();
    assert.equal(await price('가').inputValue(),'7.4');
    // ④ 단위 바꾸면 같은 금액
    await unitSel('가').selectOption('원');
    assert.equal(await price('가').inputValue(),'7,400,000');
    // ② 원 단위 입력
    await unitSel('나').selectOption('원');
    await price('나').fill('12,800,000');
    assert.equal(await price('나').inputValue(),'12,800,000');
    assert.equal(await uprice('나').inputValue(),'1,000,000');
    await unitSel('나').selectOption('억원');
    assert.equal(await price('나').inputValue(),'0.128');
    await page.screenshot({path:process.env.SHOT||'/tmp/deskprice.png',clip:{x:0,y:0,width:1600,height:1000}}).catch(()=>{});
    assert.deepEqual(errors,[]);
    console.log('jiphap_multi_deskprice OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

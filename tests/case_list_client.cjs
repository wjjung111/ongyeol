// 저장된 건 목록에 「의뢰인」 칸 — 집건(단일·여러 호수 합본 목록)·토건 모두 건 내용의 의뢰인을 보여 주는지 검증.
// PLAYWRIGHT_MODULE=/path/to/playwright PLAYWRIGHT_CHANNEL=chromium node tests/case_list_client.cjs  (SHOT=경로 → 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const shot=(page,n)=>process.env.SHOT?page.screenshot({path:process.env.SHOT+'-'+n+'.png'}):null;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  const route=ctx=>ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  try{
    // ── 집건: 단일 화면에서 열면 단일·여러 호수 건이 한 목록에, 각 건의 의뢰인이 보인다
    for(const mode of ['single','multi']){
      const ctx=await browser.newContext({viewport:{width:1500,height:900}}),page=await ctx.newPage(),errors=[];page.setDefaultTimeout(30000);
      page.on('pageerror',e=>errors.push(e.message));await route(ctx);
      await page.addInitScript(mode=>{if(sessionStorage.getItem('init'))return;sessionStorage.setItem('init','1');
        localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',mode);sessionStorage.setItem('arap-jiphap-mode',mode);
        const t=new Date().toISOString();
        localStorage.setItem('appraisal-case-list',JSON.stringify([{id:'S-1',label:'S-1 검증빌딩 1동 101호',updated:t},{id:'S-2',label:'S-2 빈의뢰인 2동 202호',updated:t}]));
        localStorage.setItem('case:S-1',JSON.stringify({ov:{caseNo:'S-1',client:'국민은행 압구정지점'},cases:[],precs:[]}));
        localStorage.setItem('case:S-2',JSON.stringify({ov:{caseNo:'S-2'},cases:[],precs:[]}));
        localStorage.setItem('v2:appraisal-case-list',JSON.stringify([{id:'M-1',label:'M-1 여러빌딩',updated:t}]));
        localStorage.setItem('v2:case:M-1',JSON.stringify({ov:{caseNo:'M-1',client:'홍길동'},cases:[],precs:[]}));},mode);
      await page.goto(base+'/s3r86w8a.html');
      const scope=page.locator(mode==='single'?'#root':'#root-multi');
      await scope.getByText(/📂 저장된 건/).first().click();
      const head=await scope.locator('table thead tr').filter({hasText:'최근 수정'}).first().locator('th').allInnerTexts();
      assert.deepEqual(head.map(s=>s.trim()),['접수번호','물건','의뢰인','최근 수정','작업']);
      const cli=async id=>(await scope.locator('tr',{hasText:id}).filter({has:page.locator('.cl-client')}).first().locator('.cl-client').innerText()).trim();
      assert.equal(await cli('S-1'),'국민은행 압구정지점');
      assert.equal(await cli('S-2'),'-');
      assert.equal(await cli('M-1'),'홍길동');
      // 이전 버전 펼침 줄이 표 폭 전체(5칸)를 덮는지
      await shot(page,'jiphap-'+mode);
      assert.deepEqual(errors,[]);console.log('집건',mode,'의뢰인 칸 OK');
      await ctx.close();
    }
    // ── 토건
    {const ctx=await browser.newContext({viewport:{width:1500,height:900}}),page=await ctx.newPage(),errors=[];page.setDefaultTimeout(30000);
      page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await route(ctx);
      await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.commitCaseNo&&window.toggleCaseList);
      await page.evaluate(()=>{
        newCase();document.getElementById('ov_caseNo').value='T-1';document.getElementById('ov_client').value='신한은행 역삼지점';commitCaseNo();doSave();
        newCase();document.getElementById('ov_caseNo').value='T-2';commitCaseNo();doSave();
        toggleCaseList();
      });
      const head=await page.locator('.caselist-tbl thead th').allInnerTexts();
      assert.deepEqual(head.map(s=>s.trim()),['접수번호','물건','의뢰인','최근 수정','작업']);
      const cli=async id=>(await page.locator('.caselist-tbl tr',{hasText:id}).first().locator('.cl-client').innerText()).trim();
      assert.equal(await cli('T-1'),'신한은행 역삼지점');
      assert.equal(await cli('T-2'),'-');
      await shot(page,'toji');
      assert.deepEqual(errors,[]);console.log('토건 의뢰인 칸 OK');
      await ctx.close();}
    console.log('PASS case_list_client');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

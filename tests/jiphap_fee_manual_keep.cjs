// 집건 청구서 — 접수 캡처에서 인식한 착수금·특용비·요율이 직접 고친 값을 덮지 않는지(2026-12-30 원곡동: 상한으로 바꿔도 탭을 열 때마다 하한으로 돌아감)
//  - ArapFee.recognizedPatch: 빈 칸만 채움 / 새로 인식해 달라진 값만 교체
//  - 단일·여러 호수: 저장된 건을 열어 3번 탭에 가도 직접 고친 값 그대로, 탭을 오가도 그대로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_fee_manual_keep.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict'),vm=require('vm');
const root=path.resolve(__dirname,'..');
{const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'arap_fee.js'),'utf8'),ctx);
 const f=(a,b)=>{const r=ctx.window.ArapFee.recognizedPatch(a,b);return r&&JSON.parse(JSON.stringify(r));};
 const rec={feeDownPayment:'200000',feeSpecial:'420000',feeBasis:'하한'},man={downPaymentInput:'300,000',specialFeeInput:'0',feeBasisSel:'상한'};
 assert.deepEqual(f(rec),{downPaymentInput:'200,000',specialFeeInput:'420,000',feeBasisSel:'하한'},'빈 칸은 채움');
 assert.equal(f({...rec,...man}),null,'직접 고친 값(0 포함)은 그대로');
 assert.equal(f({...rec,...man},rec),null,'다시 인식해도 같은 값이면 그대로');
 assert.deepEqual(f({...rec,...man,feeBasis:'기준요율'},rec),{feeBasisSel:'기준'},'달라진 인식값만 교체');
 assert.deepEqual(f({...rec,...man},{}),{downPaymentInput:'200,000',specialFeeInput:'420,000',feeBasisSel:'하한'},'처음 인식하면 칸에 있던 값 대신');
 assert.equal(f({feeSpecial:'',feeBasis:null}),null);
}
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
const ID='ON261224-7201';
const OV={caseNo:ID,client:'홍길동',jibun:'경기도 안산시 단원구 원곡동 820-29',feeDownPayment:'200000',feeSpecial:'420000',feeBasis:'하한',downPaymentInput:'300,000',specialFeeInput:'410,000',feeBasisSel:'상한',specialFeeModeSel:'직접입력'};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    await Promise.all(['single','multi'].map(async mode=>{
      const ctx=await browser.newContext({viewport:{width:1700,height:1000}}),page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(60000);
      await ctx.route('**/*',r=>{const u=r.request().url();
        if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
        if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
      const pre=mode==='multi'?'v2:':'';
      await page.addInitScript(({mode,pre,ID,OV})=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',mode);sessionStorage.setItem('arap-jiphap-mode',mode);
        if(!localStorage.getItem('t-seed')){localStorage.setItem('t-seed','1');const v=JSON.stringify({ov:OV,cases:[],precs:[],propType:'주거용',rnd:{}}),l=JSON.stringify([{id:ID,label:ID,savedAt:Date.now()}]);for(const p of ['','v2:']){localStorage.setItem(p+'case:'+ID,v);localStorage.setItem(p+'case-list',l);}}},{mode,pre,ID,OV});
      await page.goto(base+'/s3r86w8a.html?case='+ID+'&mode='+mode);
      const sc=page.locator(mode==='single'?'#root':'#root-multi');
      const read=async()=>{const row=t=>sc.locator('tr',{hasText:t}).last().locator('input').first().inputValue();
        return [await sc.locator('select[title*="요율 기준"]').inputValue(),await row('특별용역비'),await row('기납부착수금')];};
      for(let i=0;i<2;i++){
        await sc.getByText('3. 위치도 · 청구서',{exact:true}).click();
        await sc.locator('select[title*="요율 기준"]').waitFor();await page.waitForTimeout(400);
        const got=await read();console.log(mode,i+1,got);assert.deepEqual(got,['상한','410,000','300,000'],mode+' '+(i+1)+'번째 열기');
        await sc.getByText('1. 접수 · 대상물건',{exact:true}).click();await page.waitForTimeout(200);
      }
      assert.deepEqual(errors,[]);await ctx.close();
    }));
    console.log('✅ 모두 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

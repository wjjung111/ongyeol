// 집합건물 숫자 칸 천 단위 콤마 — 치는 동안(arap_comma.js, 2026-12-02 사용자 「집합건물·입주권에도」), 단일·여러호수
//   거래사례 사례가격(PrecNumberInput) · 대지면적·연면적(F comma): 보이는 값 콤마, 커서 유지, 저장값은 콤마 없음, 단가 계산 그대로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_comma.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
const DETAIL='아파트\n지역 : 서울 송파구\n거래 2025.12 / 기준 2026.10\n105.2 / 100.4 ≒ 1.04781';
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    for(const mode of ['single','multi']){
      const ctx=await browser.newContext({viewport:{width:1600,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
      await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
      await page.addInitScript(({m,DETAIL})=>{localStorage.setItem('arap-user-name','wdw');(localStorage.setItem('arap-jiphap-mode',m),sessionStorage.setItem('arap-jiphap-mode',m));
        const prefix=m==='multi'?'v2:':'';if(localStorage.getItem(prefix+'case:TEST-CM'))return;
        const c=(id,sym,o)=>({id,symbol:sym,location:'신천동',jibun:'17',aptName:'파크리오',dong:'316',floor:'13',ho:'1303',exclusiveArea:59.86,price:2185000000,unitPrice:36501837,unitPriceOrig:36501837,tradeDate:'2025.12.27',approvalDate:'2008-08-29',timeAdj:null,timeAdjDetail:'',isShown:true,isSelected:false,...o});
        const ov={caseNo:'TEST-CM',jibun:'서울특별시 송파구 신천동 17',area:'59.86',baseDate:'2026.10.26',writeDate:'2026.10.26'};if(m==='multi')ov.units=[{id:1,dong:'301',floor:'5',ho:'501',area:'59.86'}];
        localStorage.setItem(prefix+'appraisal-case-list',JSON.stringify([{id:'TEST-CM',label:'숫자 수정 검증'}]));
        localStorage.setItem(prefix+'case:TEST-CM',JSON.stringify({ov,cases:[c('c1','1',{}),c('c2','2',{timeAdj:1.04781,timeAdjDetail:DETAIL,isSelected:true})],precs:[],propType:'주거용'}));},{m:mode,DETAIL});
      await page.goto(base+'/s3r86w8a.html?last=1');
      const scope=page.locator(mode==='multi'?'#root-multi':'#root');
      await scope.getByText('2. 사례 · 가격산출',{exact:true}).click({timeout:60000});
      const box=(n,f)=>scope.getByLabel(`거래사례 #${n} ${f}`,{exact:true});
      const set=async(n,f,v)=>{await box(n,f).fill(v);await box(n,f).blur();};
      const blueBold=async loc=>loc.evaluate(e=>{const s=getComputedStyle(e);return s.fontWeight==='700'&&s.color==='rgb(37, 99, 235)';});
      // ① 사례가격 — 치는 동안 콤마
      const price=box(1,'사례가격');
      await price.click();await price.press('Control+a');await price.press('Backspace');await price.type('2400000000');
      assert.equal(await price.inputValue(),'2,400,000,000','치는 동안 콤마');
      // 가운데에 숫자 하나 — 커서가 끝으로 튀지 않음
      await price.evaluate(e=>e.setSelectionRange(1,1));await page.keyboard.type('1');
      assert.equal(await price.inputValue(),'21,400,000,000');
      assert.equal(await price.evaluate(e=>e.selectionStart),2,'커서 자리 유지');
      // 콤마 바로 뒤 Backspace → 앞 숫자 지움
      await price.evaluate(e=>e.setSelectionRange(3,3));await page.keyboard.press('Backspace');
      assert.equal(await price.inputValue(),'2,400,000,000');
      await price.blur();
      assert.equal(await price.inputValue(),'2,400,000,000');
      assert.equal(await box(1,'단가').inputValue(),'40,093,551','단가 = 가격 ÷ 59.86 (절사) — 저장값이 숫자');
      // ② 1. 탭 연면적·대지면적(F comma)
      await scope.getByText('1. 접수 · 대상물건',{exact:true}).click();
      const tfa=scope.locator('span',{hasText:/^연면적\(㎡\)$/}).locator('xpath=following-sibling::input').first();
      await tfa.click();await tfa.press('Control+a');await tfa.press('Backspace');await tfa.type('12345.67');
      assert.equal(await tfa.inputValue(),'12,345.67','면적 소수');
      assert.equal(await tfa.getAttribute('data-comma'),'');
      // 다른 탭 갔다 와도 그대로(상태에 저장됨)
      await scope.getByText('2. 사례 · 가격산출',{exact:true}).click();await scope.getByText('1. 접수 · 대상물건',{exact:true}).click();
      assert.equal(await tfa.inputValue(),'12,345.67');
      if(mode==='single'){   // 단일호수는 칸을 고치면 바로 저장 — 저장값엔 콤마 없음(여러호수는 저장 시점이 달라 화면 값만 확인)
        await page.waitForTimeout(1500);
        const saved=await page.evaluate(()=>{const o=JSON.parse(localStorage.getItem('case:TEST-CM')||'{}');return {tfa:o.ov&&o.ov.totalFloorArea,price:(o.cases||[])[0]&&o.cases[0].price};});
        console.log(mode,'저장값',saved);
        assert.equal(saved.tfa,'12345.67','저장값엔 콤마 없음');assert.equal(saved.price,2400000000);}
      const noComma=await scope.evaluate(r=>[...r.querySelectorAll('input')].filter(e=>e.hasAttribute('data-comma')).length);
      assert.ok(noComma>=2);
      assert.deepEqual(errors,[],mode+' 오류');
      console.log('✅',mode);
      await ctx.close();
    }
    console.log('✅ jiphap_comma 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

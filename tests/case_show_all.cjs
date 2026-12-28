// 집건(단일·여러 호수)·토건 — 사례 표 머리 「표시」 전체 체크·해제(2026-12-28). 선정된 사례는 해제해도 남는다.
// node tests/case_show_all.cjs   (PLAYWRIGHT_MODULE·PLAYWRIGHT_CHANNEL·SHOT_DIR 선택)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const open=async()=>{const ctx=await browser.newContext({viewport:{width:1700,height:1000}}),page=await ctx.newPage(),bad=[];
    page.on('pageerror',e=>bad.push(e.message));page.on('dialog',d=>{bad.push('창: '+d.message());d.accept();});page.setDefaultTimeout(60000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    return {ctx,page,bad};};
  const shot=async(loc,n)=>{if(process.env.SHOT_DIR)await loc.screenshot({path:path.join(process.env.SHOT_DIR,n+'.png')});};
  try{
    for(const mode of ['single','multi']){
      const {ctx,page,bad}=await open();
      await page.addInitScript(mode=>{
        localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',mode);sessionStorage.setItem('arap-jiphap-mode',mode);
        const pre=mode==='multi'?'v2:':'';if(localStorage.getItem(pre+'case:T'))return;
        const c=(id,sym,sel)=>({id,symbol:sym,location:'서울특별시 성동구 성수동1가',jibun:sym,aptName:'성수빌라',dong:'',floor:'2',ho:'201',exclusiveArea:50,price:300000000,unitPrice:6000000,tradeDate:'2026.03.10',approvalDate:'2010.01.01',timeAdj:1.01,timeAdjDetail:'',isShown:true,isSelected:sel});
        const p=(id,s)=>({id,selected:s,location:'서울특별시 성동구 성수동1가',jibun:'9',buildingName:'가나',dong:'',floor:'1',ho:'101',exclusiveArea:50,appraiseAmount:300000000,unitPrice:6000000,baseDate:'2026.01.01',purpose:'담보',isShown:true});
        localStorage.setItem(pre+'appraisal-case-list',JSON.stringify([{id:'T',label:'t'}]));
        localStorage.setItem(pre+'case:T',JSON.stringify({ov:{caseNo:'T',jibun:'서울특별시 성동구 성수동1가 1',kind:'다세대주택',units:[{id:1,floor:'2',ho:'201',area:'50'}],floor:'2',ho:'201',area:'50',baseDate:'2026.09.17',writeDate:'2026.09.17',client:'테스트'},cases:[c('c1','1',false),c('c2','2',true),c('c3','3',false)],precs:[p('p1','a'),p('p2','b')]}));
        localStorage.setItem(pre+'appraisal-last-case','T');
      },mode);
      const go=async()=>{await page.goto(base+'/s3r86w8a.html?last=1');const s=page.locator(mode==='single'?'#root':'#root-multi');await s.locator('.js-tab').nth(1).click();await s.locator('.s3-card').first().waitFor();return s;};
      let s=await go();
      const all=n=>s.getByLabel(n+' 전체 표시');
      const st=n=>all(n).evaluate(el=>{const t=el.closest('table');const col=i=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.children].map(td=>td.querySelector(':scope > input[type=checkbox]')).filter(Boolean)[i]).map(x=>x?x.checked:null);return{on:col(0),sel:col(1),m:el.checked,mid:el.indeterminate};});
      let v=await st('거래사례');assert.deepEqual([v.on,v.sel,v.m,v.mid],[[true,true,true],[false,true,false],true,false],mode+' 처음');
      await all('거래사례').click();v=await st('거래사례');
      assert.deepEqual([v.on,v.sel,v.m,v.mid],[[false,true,false],[false,true,false],false,false],mode+' 전체 해제: 선정만 남음');
      await all('평가전례').click();assert.deepEqual((await st('평가전례')).on,[false,false]);
      await shot(s.locator('.s3-card').first(),mode+'_off');
      await page.waitForTimeout(mode==='multi'?6500:1500);s=await go();   // 여러 호수 자동저장은 5초
      assert.deepEqual((await st('거래사례')).on,[false,true,false],mode+' 새로고침 유지');assert.deepEqual((await st('평가전례')).on,[false,false]);
      await all('평가전례').click();assert.deepEqual((await st('평가전례')).on,[true,true]);
      await s.locator('.s3-card table').first().locator('tbody tr').first().locator('input[type=checkbox]').first().click();
      v=await st('거래사례');assert.deepEqual([v.on,v.m,v.mid],[[true,true,false],false,true],mode+' 일부 = 가로줄');
      await shot(s.locator('.s3-card').first(),mode+'_mid');
      await all('거래사례').click();v=await st('거래사례');assert.deepEqual([v.on,v.sel,v.m],[[true,true,true],[false,true,false],true],mode+' 전체 체크');
      assert.deepEqual(bad,[]);await ctx.close();console.log('집건',mode,'통과');
    }
    const {ctx,page,bad}=await open();
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.ArapTojiOpinion);
    await page.evaluate(()=>{const t=(n)=>({loc:'신사동 500-'+n,total:'1,000,000,000',landA:'100',date:'2025-01-02'}),a=(no,n)=>({no,loc:'신사동 55'+n+'-1',jimok:'대',use:'2종일주',unit:'36,400,000',base:'2025-02-07',purp:'시가참고'});
      TRADES=[t(1),t(2),t(3),{}];APPRS=[a('a',1),a('b',2),{no:'c'}];ETC={type:'a',idx:1};GA={idx:2};renderTrade();renderAppr();});
    const T=()=>page.evaluate(()=>{const m=q=>{const e=document.querySelector(q+' input.op-all');return[e.checked,e.indeterminate];};
      return{t:TRADES.map(o=>!!o._hide),a:APPRS.map(o=>!!o._hide),mt:m('#tblTrade'),ma:m('#tblAppr'),no:docTradeNo(2)};});
    await page.evaluate(()=>showTab('georae'));await page.locator('#tblTrade input.op-all').click();
    let v=await T();assert.deepEqual([v.t,v.a,v.mt,v.no],[[true,true,false,false],[false,false,false],[false,false],1],'토건 거래 전체 해제: 선정·빈 칸 제외');
    await shot(page.locator('#tblTrade'),'toji_trade_off');
    await page.locator('#tblTrade input.op-ck').nth(0).check();v=await T();assert.deepEqual(v.mt,[false,true],'일부 = 가로줄');
    await page.locator('#tblTrade input.op-all').click();v=await T();assert.deepEqual([v.t,v.mt],[[false,false,false,false],[true,false]]);
    await page.evaluate(()=>showTab('gongsi'));await page.locator('#tblAppr input.op-all').click();
    v=await T();assert.deepEqual([v.a,v.ma],[[true,false,false],[false,false]],'토건 평가 전체 해제');await shot(page.locator('#tblAppr'),'toji_appr_off');
    await page.locator('#tblAppr input.op-all').click();v=await T();assert.deepEqual([v.a,v.ma],[[false,false,false],[true,false]]);
    assert.deepEqual(bad,[]);console.log('토건 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

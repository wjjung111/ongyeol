// 파트너법인 단가·총액 비교(2026-12-07, arap_partner.js) 검증
//  1) 계산: 사용자 엑셀 그대로 — 503-10번지 259.8㎡ 26,600,000 vs 중앙 27,600,000 → 6,910,680,000 / 7,170,480,000 = 0.963768
//                               503-9번지 2.6㎡ 13,800,000 vs 14,400,000 → 35,880,000 / 37,440,000 = 0.958333
//  2) 토건 2-1 시산가액 카드 아래 「🤝 파트너법인 비교」 — 단가 치면 금액·비율, 건별 저장(PARTNER), 다른 건 열면 비움
//     3번 건물평가 층별 · 4번 평가액 결정 총액 기준(비우면 앞 탭 파트너 금액 합계가 자동)
//  3) 집건 단일 「시산가액 결정」·여러 호수 「감정평가액 결정」 아래 같은 표 — ov.partner 저장
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/partner_compare.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});

// ── 1) 계산 ──
{
  const ctx={window:{},localStorage:{getItem:()=>null,setItem:()=>{}}};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root,'arap_partner.js'),'utf8'),ctx);
  const P=ctx.window.ArapPartner;
  const rows=[{key:'0',label:'1',sub:'503-10',size:259.8,unit:26600000,amount:6910680000},{key:'1',label:'2',sub:'503-9',size:2.6,unit:13800000,amount:35880000}];
  const r=P.calc(rows,{name:'중앙',u:{'0':'27,600,000','1':'14400000'}});
  assert.equal(r.rows[0].pa,7170480000);assert.equal(r.rows[1].pa,37440000);
  assert.equal(P.ratioText(r.rows[0].ra),'0.963768');assert.equal(P.ratioText(r.rows[1].ra),'0.958333');
  assert.equal(r.total.pa,7207920000);assert.equal(P.ratioText(r.total.ra),(6946560000/7207920000).toFixed(6));
  assert.equal(P.diffText(r.rows[0].ra),'−3.6%');assert.equal(r.name,'중앙');
  // 총액만 받은 경우(금액 직접) — 단가는 금액 ÷ 면적
  const r2=P.calc(rows,{name:'중앙',u:{},a:{'0':'7170480000'}});
  assert.equal(r2.rows[0].pa,7170480000);assert.equal(Math.round(r2.rows[0].puEff),27600000);assert.equal(r2.total.partial,true);
  assert.equal(P.ratioText(r2.total.ra),'0.963768','한 줄만 넣으면 합계도 그 줄끼리');
  // 평균(2026-12-18 「총액평균도」) — (온결 + 파트너) ÷ 2, 줄과 합계
  assert.equal(r.rows[0].avg,(6910680000+7170480000)/2);assert.equal(r.total.avg,(6946560000+7207920000)/2);
  assert.equal(P.calc(rows,{}).rows[0].avg,null);
  assert.equal(P.calc(rows,{}).total.filled,0);assert.equal(P.calc(rows,{}).name,'파트너');
  console.log('PASS 계산');
}

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
  const shot=process.env.SHOT_DIR||require('os').tmpdir();
  const route=(ctx)=>ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  try{
    // ── 2) 토건 ──
    {
      const ctx=await browser.newContext({viewport:{width:1700,height:1100}}),page=await ctx.newPage(),errs=[];
      page.on('pageerror',e=>{errs.push(e.message);console.log('PAGE ERROR',e.message);});page.on('dialog',d=>d.accept());
      await route(ctx);await page.addInitScript(()=>localStorage.setItem('arap-user-name','wdw'));
      await page.goto(base+'/토지건물.html?mode=land',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.calcGongsi&&window.ArapPartner&&window.renderLands);
      await page.evaluate(()=>{
        STDS=[{'소재지':'서울특별시 강남구 역삼동','지번':'500','공시지가':'20000000','용도지역':'일반상업'}];
        LANDS=[{'소재지':'서울특별시 강남구 역삼동','지번':'503-10','면적':'259.8',apply:'26600000'},{'소재지':'서울특별시 강남구 역삼동','지번':'503-9','면적':'2.6',apply:'13800000'}];
        renderStds();renderLands();calcGongsi();
        showTab('gongsi');
      });
      await page.evaluate(()=>{const b=document.getElementById('pinLand');b.scrollIntoView();});
      const box=page.locator('#ptnLand');
      assert.equal(await box.evaluate(e=>e.open),false,'처음엔 접힘');
      await box.locator('summary').click();
      const ins=box.locator('input[data-ptn="u"]');assert.equal(await ins.count(),2,'필지 두 줄');
      await box.locator('input[data-ptn="name"]').fill('중앙');await box.locator('input[data-ptn="name"]').press('Tab');
      await ins.nth(0).click();await page.keyboard.type('27600000');
      assert.equal(await box.locator('input[data-ptn="u"]').nth(0).inputValue(),'27,600,000','치는 동안 콤마, 커서 유지');
      await box.locator('input[data-ptn="u"]').nth(1).click();await page.keyboard.type('14400000');
      const txt=(await box.innerText()).replace(/\s+/g,' ');console.log('토건',txt);
      for(const w of ['중앙','온결/중앙','6,910,680,000','7,170,480,000','0.963768','35,880,000','37,440,000','0.958333','7,207,920,000','503-10'])assert.ok(txt.includes(w),'토건 표에 '+w);
      assert.match(await page.locator('#ptnLandSum').innerText(),/중앙 대비 총액 0\.9637 \(−3\.6%\)/);
      await page.waitForTimeout(600);
      const saved=await page.evaluate(()=>collect().PARTNER);
      assert.deepEqual(JSON.parse(JSON.stringify(saved)),{name:'중앙',u:{'0':'27600000','1':'14400000'},a:{}});
      await box.screenshot({path:path.join(shot,'partner_toji.png')});
      // 저장값 다시 불러오면 그대로 + 펼침, 새 평가서는 비움(이름은 마지막 이름 기억)
      await page.evaluate(()=>{const o=collect();clearForm();calcGongsi();applyForm(o);calcGongsi();});
      assert.equal(await box.locator('input[data-ptn="u"]').nth(0).inputValue(),'27,600,000');assert.equal(await box.evaluate(e=>e.open),true,'값이 있는 건은 펼쳐서');
      await page.evaluate(()=>{clearForm();calcGongsi();});
      assert.equal(await box.evaluate(e=>e.open),false);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(JSON.stringify(PARTNER))),{u:{},a:{}});
      assert.equal(await page.evaluate(()=>ArapPartner.norm(PARTNER).name),'중앙','새 건 기본 이름 = 마지막에 쓴 이름');
      assert.deepEqual(errs,[]);await ctx.close();console.log('PASS 토건');
    }
    // ── 2-2) 토건 건물(3번 탭 층별) · 4번 탭 총액 기준 ──
    {
      const ctx=await browser.newContext({viewport:{width:1700,height:1100}}),page=await ctx.newPage(),errs=[];
      page.on('pageerror',e=>{errs.push(e.message);console.log('PAGE ERROR',e.message);});page.on('dialog',d=>d.accept());
      await route(ctx);await page.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-partner-name','중앙');});
      await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.calcGongsi&&window.ArapPartner&&window.renderBldCalc);
      await page.evaluate(()=>{
        STDS=[{'소재지':'서울특별시 강남구 역삼동','지번':'500','공시지가':'20000000','용도지역':'일반상업'}];
        LANDS=[{'소재지':'서울특별시 강남구 역삼동','지번':'503-10','면적':'259.8',apply:'26600000'},{'소재지':'서울특별시 강남구 역삼동','지번':'503-9','면적':'2.6',apply:'13800000'}];
        PARTNER={name:'중앙',u:{'0':'27600000','1':'14400000'},a:{}};
        renderStds();renderLands();calcGongsi();
        document.getElementById('bldBody').innerHTML='';
        addBldRow({'층별':'1층','구조':'철근콘크리트구조','용도':'근린생활시설','연면적':'100'});addBldRow({'층별':'2층','구조':'철근콘크리트구조','용도':'사무소','연면적':'50'});
        window.BLD_STATE=Object.assign(bldNewState(),{0:{reCost:'1000000',life:'50'},1:{reCost:'1000000',life:'50'}});
        renderBldCalc();showTab('bld');});
      const bb=page.locator('#ptnBld');await bb.locator('summary').click();
      const bi=bb.locator('input[data-ptn="u"]');assert.equal(await bi.count(),2,'건물 층 두 줄');
      await bi.nth(0).click();await page.keyboard.type('1100000');
      await bb.locator('input[data-ptn="u"]').nth(1).click();await page.keyboard.type('1000000');
      const bt=(await bb.innerText()).replace(/\s+/g,' ');console.log('건물',bt);
      // 온결 1,000,000 × 100 = 100,000,000 / 중앙 1,100,000 × 100 = 110,000,000 → 0.909091 · 합계 150,000,000 / 160,000,000 = 0.9375
      for(const w of ['1층','근린생활시설','100,000,000','110,000,000','0.909091','−9.1%','150,000,000','160,000,000','0.937500'])assert.ok(bt.includes(w),'건물 표에 '+w);
      await bb.screenshot({path:path.join(shot,'partner_toji_bld.png')});
      // 4번 탭 — 비우면 앞 탭 합계가 자동(토지 7,207,920,000 · 건물 160,000,000), 고쳐 쓰면 그 값
      await page.evaluate(()=>showTab('final'));
      const fb=page.locator('#ptnFin');assert.equal(await fb.evaluate(e=>e.open),true,'앞 탭 값이 있으면 펼쳐져 있음');
      const fi=fb.locator('input[data-ptn="a"]');assert.equal(await fi.count(),2,'총액 줄 토지·건물');
      assert.equal(await fi.nth(0).inputValue(),'7,207,920,000','토지 = 2-1 파트너 금액 합계(자동)');
      assert.equal(await fi.nth(1).inputValue(),'160,000,000','건물 = 3번 탭 파트너 금액 합계(자동)');
      let ft=(await fb.innerText()).replace(/\s+/g,' ');console.log('총액',ft);
      // 합계 (6,946,560,000 + 150,000,000) / (7,207,920,000 + 160,000,000) = 7,096,560,000 / 7,367,920,000
      assert.ok(ft.includes('7,367,920,000')&&ft.includes((7096560000/7367920000).toFixed(6)),'합계 총액 비율');
      assert.ok(ft.includes('앞 탭 합계(자동)'));
      // 평균 열 — 토지 (6,946,560,000 + 7,207,920,000) ÷ 2, 합계 (7,096,560,000 + 7,367,920,000) ÷ 2
      assert.ok(ft.includes('평균(원)')&&ft.includes('7,077,240,000')&&ft.includes('7,232,240,000'),'평균 열 '+ft);
      assert.equal(await page.locator('#ptnLand .ptn-avg').count(),0,'2-1 탭 표엔 평균 열 없음');
      await fi.nth(1).click();await page.keyboard.press('Control+A');await page.keyboard.type('200000000');
      ft=(await fb.innerText()).replace(/\s+/g,' ');
      assert.ok(ft.includes('0.750000'),'건물 총액 직접 150,000,000/200,000,000 '+ft);
      assert.ok(ft.includes('175,000,000'),'건물 평균 (150,000,000 + 200,000,000) ÷ 2');
      assert.match(await page.locator('#ptnFinSum').innerText(),/중앙 대비 총액/);
      await page.waitForTimeout(600);
      const saved=await page.evaluate(()=>JSON.parse(JSON.stringify(collect().PARTNER)));
      assert.deepEqual(saved.a,{f_bld:'200000000'});assert.equal(saved.u.b0,'1100000');assert.equal(saved.u['0'],'27600000');
      await fb.screenshot({path:path.join(shot,'partner_toji_final.png')});
      assert.deepEqual(errs,[]);await ctx.close();console.log('PASS 토건 건물·총액');
    }
    // ── 3) 집건 단일·여러 호수 ──
    for(const mode of ['single','multi']){
      const ctx=await browser.newContext({viewport:{width:1700,height:1100}}),page=await ctx.newPage(),errs=[];
      page.on('pageerror',e=>{errs.push(e.message);console.log('PAGE ERROR',e.message);});page.setDefaultTimeout(60000);
      await route(ctx);
      await page.addInitScript(({mode})=>{
        localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',mode);sessionStorage.setItem('arap-jiphap-mode',mode);const pre=mode==='multi'?'v2:':'';
        if(localStorage.getItem(pre+'case:T'))return;
        const cs=[{id:'c1',symbol:'1',location:'서현동',jibun:'312-3',aptName:'범한프라자',dong:'',floor:'2',ho:'204',exclusiveArea:46.91,price:210000000,unitPrice:4476657,tradeDate:'2026.02.09',timeAdj:1.00514,isSelected:true,
          extFactor:1,intFactor:1,hoFactor:1,etcFactor:1,totalFactor:1,noteExt:'',noteInt:'',noteHo:'',noteEtc:''}];
        localStorage.setItem(pre+'appraisal-case-list',JSON.stringify([{id:'T',label:'t'}]));
        localStorage.setItem(pre+'case:T',JSON.stringify({ov:{caseNo:'T',jibun:'경기도 성남시 분당구 서현동 305-5',dong:'상가',floor:'4',ho:'402',area:'290.72',
          units:[{id:1,dong:'상가',floor:'4',ho:'402',area:'290.72',appliedSymbol:'1',extFactor:1,intFactor:1,hoFactor:1,etcFactor:1},{id:2,dong:'상가',floor:'4',ho:'403',area:'100',appliedSymbol:'1',extFactor:1,intFactor:1,hoFactor:1,etcFactor:1}],
          baseDate:'2026.11.23',writeDate:'2026.11.23',client:'테스트'},cases:cs,precs:[],propType:'비주거용'}));
      },{mode});
      await page.goto(base+'/s3r86w8a.html');
      const sc=page.locator(mode==='single'?'#root':'#root-multi');
      await sc.locator('.jr-item').filter({hasText:'T'}).first().click();   // 목록에서 열어야 그 접수번호로 저장됨
      await sc.locator('.js-nm').filter({hasText:/./}).first().waitFor();
      await sc.locator('.js-tab').nth(1).click();
      const box=sc.locator('.ptn-box');await box.waitFor();
      await box.locator('.ptn-sumline').click();
      const ins=box.locator('input[data-ptn="u"]');assert.equal(await ins.count(),mode==='single'?1:2,mode+' 줄 수');
      await box.locator('input[data-ptn="name"]').fill('중앙');
      await ins.nth(0).click();await page.keyboard.type('4600000');
      assert.equal(await ins.nth(0).inputValue(),'4,600,000');
      const txt=(await box.innerText()).replace(/\s+/g,' ');console.log(mode,txt);
      // 온결 결정단가 4,500,000(4,476,657 × 1.00514 = 4,499,668 → 유효3자리 반올림) × 290.72 = 1,308,240,000 · 중앙 4,600,000 × 290.72 = 1,337,312,000
      for(const w of ['온결/중앙','4,500,000','1,337,312,000','0.978261','−2.2%',mode==='single'?'단가 0.9783 (−2.2%) · 총액':'(입력한 줄) 총액 0.9796'])assert.ok(txt.includes(w),mode+' 표에 '+w);
      if(mode==='multi'){assert.ok(txt.includes('합계'));assert.ok(txt.includes('입력한 줄만 비교'));}
      await box.screenshot({path:path.join(shot,'partner_jiphap_'+mode+'.png')});
      await page.waitForTimeout(6500);   // 집건 자동저장 5초 디바운스
      const pre=mode==='multi'?'v2:':'';
      const stored=await page.evaluate(pre=>{const d=JSON.parse(localStorage.getItem(pre+'case:T')||'{}');return d.ov&&d.ov.partner;},pre);
      assert.equal(stored&&stored.name,'중앙',mode+' 저장(ov.partner) '+JSON.stringify(stored));
      assert.equal(stored.u[mode==='single'?'가':'1'],'4600000');
      // 다시 열어도 그대로(값이 있으면 펼쳐진 채)
      await page.reload();await sc.locator('.jr-item').filter({hasText:'T'}).first().click();await sc.locator('.js-tab').nth(1).click();
      await sc.locator('.ptn-box input[data-ptn="u"]').first().waitFor();
      assert.equal(await sc.locator('.ptn-box input[data-ptn="u"]').first().inputValue(),'4,600,000');
      assert.deepEqual(errs,[]);await ctx.close();console.log('PASS 집건',mode);
    }
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

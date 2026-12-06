// 토지건물 화면 틀 = 집합건물과 같은 모양 (2026-12-07) 검증
//  · 상단바 「🏞️ 토지건물」(「개발중」「온결」 없음)
//  · 왼쪽 「최근 평가서」 띠: + 새 평가서 · 찾기 · 줄(번호·날짜·주소[평가유형]·의뢰인) 누르면 열기 · 삭제(휴지통) · 📂 저장된 건 · 접기(기억)
//  · 탭 위 요약 띠: 접수번호·소재지·평가유형·탁상(늘 보임)·지금 결과(sd_total 등) · 떠 있는 결과 상자
//  · 탭 배지(1번 = 접수 남은 일, 7번 = 내려받기 전 확인 남은 일) · 7번 탭 「내려받기 전 확인」 목록과 바로 가기
//  · 백업 줄: 연결 안 됨 = 경고 줄 + 긴 안내는 「연결 방법 ▾」 안
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_shell_unify.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    const url=base+'/'+encodeURI('토지건물.html');
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiDocuments&&window.commitCaseNo&&window.renderCaseRail);
    // ① 상단바
    const mb=await page.textContent('#mode-bar');
    assert.ok(!/개발중|온결|EXACT/.test(mb),'상단바 글자: '+mb);
    assert.equal((await page.textContent('#mbTitle')).trim(),'🏞️ 토지건물');
    assert.ok(await page.evaluate(()=>!!document.querySelector('link[href="arap_app.css"]')),'공통 모양 파일');
    // ② 왼쪽 띠 — 빈 상태
    for(const s of ['#caseRail','#railNew','#railQ','#btnCaseList'])assert.ok(await page.isVisible(s),'보임 '+s);
    assert.match(await page.textContent('#railList'),/저장된 평가서가 없습니다/);
    assert.equal(await page.isVisible('#sidePanel'),false,'옛 어두운 사이드바 없음');
    // ③ 요약 띠 — 빈 새 평가서
    assert.equal((await page.textContent('#sd_addr')).trim(),'새 평가서');
    assert.ok(await page.evaluate(()=>document.getElementById('sd_addr').classList.contains('empty')));
    assert.ok(await page.isVisible('#deskBar'),'탁상 칸 늘 보임');assert.equal(await page.textContent('#db_desk'),'미입력');
    for(const s of ['#sd_gijun','#sd_lands','#sd_total','#caseStatus','#caseLandCnt','#btnUndo','#btnRedo','#btnHwpx'])assert.ok(await page.isVisible(s),'요약 띠 '+s);
    assert.equal(await page.textContent('#sd_kind'),'토지건물');
    // ④ 탭 모양·배지
    assert.ok(await page.evaluate(()=>document.querySelector('.tabs').classList.contains('ux-tabs')&&Array.from(document.querySelectorAll('.tabs button')).every(b=>b.classList.contains('ux-tab'))));
    assert.equal(await page.textContent('#tbBadge-daesang'),'남은 일 5');
    assert.equal(await page.textContent('#tbBadge-doc'),'남은 일 8');
    assert.ok(await page.evaluate(()=>document.getElementById('tbBadge-doc').classList.contains('todo')));
    // ⑤ 백업 줄 — 연결 안 됨: 경고 줄, 긴 안내는 접힘 → 「연결 방법 ▾」로 펼침
    assert.ok(await page.isVisible('#syncBar .sb-warn'),'경고 줄');
    assert.ok(await page.isVisible('#syncBar .arap-sync-tok')&&await page.isVisible('#syncBar .arap-filebak-down'),'토큰 칸·파일 백업 버튼은 보임');
    assert.equal(await page.isVisible('#syncBar .arap-sync-help'),false,'긴 안내 접힘');
    await page.click('#syncBar .sb-more');assert.ok(await page.isVisible('#syncBar .arap-sync-help'),'연결 방법 펼침');
    await page.click('#syncBar .sb-more');
    // ⑥ 건 두 개 저장 → 왼쪽 목록
    await page.evaluate(()=>{
      const mk=(no,cli,land)=>{newCase();document.getElementById('ov_caseNo').value=no;document.getElementById('ov_client').value=cli;LANDS=[land];landChanged();commitCaseNo();doSave();};
      mk('T-101','홍길동',{소재지:'철산동',지번:'56-22',지목:'대',면적:'330',공시지가:'5,120,000'});
      mk('T-102','김철수',{소재지:'관양동',지번:'1443-5',지목:'대',면적:'200',공시지가:'9,000,000'});});
    let rows=await page.$$eval('#railList .jr-item',els=>els.map(e=>({id:e.dataset.id,cur:e.classList.contains('cur'),ad:e.querySelector('.jr-ad').textContent,cl:(e.querySelector('.jr-cl')||{}).textContent,dt:e.querySelector('.jr-no em').textContent})));
    assert.deepEqual(rows.map(r=>r.id),['T-102','T-101']);
    assert.ok(rows[0].cur&&!rows[1].cur,'지금 건 표시');
    assert.match(rows[0].ad,/관양동 1443-5 \[토지건물\]/);assert.equal(rows[0].cl,'김철수');assert.match(rows[0].dt,/^\d\d\.\d\d$/);
    assert.match(await page.textContent('#btnCaseList'),/\(2\)/);
    assert.equal(await page.textContent('#sd_caseNo'),'T-102');
    assert.equal((await page.textContent('#sd_addr')).trim(),'관양동 1443-5');
    // 찾기(의뢰인)
    await page.fill('#railQ','홍길');
    assert.deepEqual(await page.$$eval('#railList .jr-item',e=>e.map(x=>x.dataset.id)),['T-101']);
    // 줄 누르면 열기
    await page.click('#railList .jr-item[data-id="T-101"] .jr-ad');
    assert.equal(await page.inputValue('#ov_caseNo'),'T-101');assert.equal(await page.evaluate(()=>currentId),'T-101');
    assert.ok(await page.evaluate(()=>document.querySelector('#railList .jr-item[data-id="T-101"]').classList.contains('cur')));
    await page.fill('#railQ','');
    // 삭제 버튼(마우스 올리면) → 휴지통
    await page.hover('#railList .jr-item[data-id="T-102"]');
    assert.ok(await page.isVisible('#railList .jr-item[data-id="T-102"] .jr-del'),'삭제 버튼 보임');
    await page.click('#railList .jr-item[data-id="T-102"] .jr-del');
    assert.deepEqual(await page.$$eval('#railList .jr-item',e=>e.map(x=>x.dataset.id)),['T-101']);
    assert.equal(await page.evaluate(()=>getTrash()[0].id),'T-102','휴지통으로');
    assert.equal(await page.evaluate(()=>currentId),'T-101','다른 건 지워도 지금 건 그대로');
    // 📂 저장된 건 → 전체 목록 켜짐(남색)
    await page.click('#btnCaseList');
    assert.ok(await page.isVisible('#caseListPanel'));assert.ok(await page.evaluate(()=>document.getElementById('btnCaseList').classList.contains('on')));
    await page.click('#btnCaseList');
    // ⑦ 요약 값 갱신 + 탁상
    await page.fill('#ov_deskPrice','2000000000');
    await page.evaluate(()=>{window.LAND_FINAL=1650000000;window.BLD_RESULT=Object.assign({},window.BLD_RESULT,{total:350000000});sd();});
    assert.equal(await page.textContent('#sd_total'),'2,000,000,000');
    assert.equal(await page.textContent('#sd_landAmt'),'1,650,000,000');
    assert.equal(await page.textContent('#sd_bldAmt'),'350,000,000');
    assert.equal(await page.textContent('#db_desk'),'2,000,000,000원');assert.match(await page.textContent('#db_diff'),/\+0\.00%/);
    // ⑧ 내려받기 전 확인(7번 탭) — 남은 일과 바로 가기, 내려받기 버튼은 그대로 켜져 있음
    await page.evaluate(()=>showTab('doc'));
    const pf=await page.$$eval('#pfList .pf-item',e=>e.map(x=>({k:x.dataset.k,ok:x.classList.contains('ok'),go:!!x.querySelector('a')})));
    assert.deepEqual(pf.map(x=>x.k),['save','client','base','basis','addr','unit','bld','amt']);
    const todo=pf.filter(x=>!x.ok).map(x=>x.k);
    assert.ok(todo.includes('base')&&todo.includes('basis')&&todo.includes('unit')&&!todo.includes('save')&&!todo.includes('amt'),'남은 일: '+todo);
    assert.ok(pf.every(x=>x.ok!==x.go),'남은 일에만 바로 가기');
    assert.equal(await page.textContent('#tbBadge-doc'),'남은 일 '+todo.length);
    assert.equal(await page.isDisabled('#btnAllDocs'),false,'내려받기는 막지 않음');
    await page.click('#pfList .pf-item[data-k="basis"] a');
    assert.ok(await page.isVisible('#tab-daesang'),'바로 가기 → 1번 탭');
    await page.fill('#base_gijun','2026.12.01');await page.selectOption('#ov_gijunBasis','의뢰일인');await page.evaluate(()=>sd());
    assert.equal(await page.textContent('#tbBadge-daesang'),'✓');
    assert.ok(await page.evaluate(()=>document.getElementById('tbBadge-daesang').classList.contains('ok')));
    // ⑨ 스크롤하면 「지금 결과」만 떠 있음
    await page.evaluate(()=>showTab('gongsi'));await page.evaluate(()=>window.scrollTo(0,1200));await page.waitForTimeout(300);
    assert.ok(await page.isVisible('#sumFloat'),'떠 있는 결과 상자');
    assert.match(await page.textContent('#sumFloat'),/2,000,000,000/);
    await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#sumFloat'),false,'띠가 보이면 숨김');
    // ⑩ 평가유형 바꾸면 칩·배지 따라감(건물만 → 토지 칸 숨김)
    await page.evaluate(()=>setEvalKind('bld'));
    assert.equal(await page.textContent('#sd_kind'),'건물만');
    assert.equal(await page.isVisible('#sd_landAmt'),false);assert.ok(await page.isVisible('#sd_bldAmt'));
    assert.match(await page.textContent('#tabbtn-doc'),/^6\. 감정평가서 다운로드/,'탭 이름 바뀌어도 배지 유지');
    assert.ok(await page.$('#tbBadge-doc'));
    await page.evaluate(()=>setEvalKind('tb'));
    // ⑪ 접기 — 좁은 띠, 다시 켜도 기억
    await page.click('#caseRail .jr-head span');
    assert.ok(await page.isVisible('#caseRailMin'));assert.equal(await page.isVisible('#caseRail'),false);
    assert.ok(await page.isVisible('.js-tools .cl-btn'),'접으면 요약 띠에 저장된 건 버튼');
    await page.goto(url+'?last=1',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.renderCaseRail);
    assert.ok(await page.isVisible('#caseRailMin'),'접힘 기억');
    await page.click('#caseRailMin');assert.ok(await page.isVisible('#caseRail'));
    assert.deepEqual(errors,[]);
    console.log('toji_shell_unify OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

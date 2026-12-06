// 건물 층 행 옮기기 검증 — ▲▼·끌어 놓기로 순서를 바꾸면 건물가액 탭 값(재조달원가·내용연수·묶음)도 그 층을 따라간다
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_move.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&window.addBldRow&&window.bldMoveRow);

  // 픽스처: 보동리 기숙사처럼 가동·나동이 섞인 7행
  await page.evaluate(()=>{
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    set('base_gijun','2026.12.31');set('bt_useApr','2014.12.17');
    document.getElementById('bldBody').innerHTML='';
    [['나','1층','소매점','59.18'],['나','1층','다가구주택(3가구)','138.28'],['가','1층','다가구주택(3가구)','190.89'],
     ['나','2층','다가구주택(4가구)','192.91'],['가','2층','다가구주택(3가구)','190.89'],
     ['나','3층','다가구주택(3가구)','184.66'],['가','3층','다가구주택(3가구)','190.89']]
      .forEach(([d,f,u,a])=>addBldRow({'동':d,'구분':'주','층구분':'지상','층별':f,'구조':'철근콘크리트구조','용도':u,'연면적':a}));
    window.BLD_STATE={_rUnit:'100',_rMode:'round'};renderBldCalc();
    // 층마다 다른 재조달원가로 따라가는지 본다(값 = 원래 행 번호가 드러나게)
    [0,1,2,3,4,5,6].forEach(i=>bldSet(i,'reCost',String(1000000+i*10000)));
  });
  const snap=()=>page.evaluate(()=>({
    rows:bldRows().map(r=>r['동']+r['층별']+':'+r['연면적']),
    re:bldRows().map((_,i)=>(BLD_STATE[i]||{}).reCost),
    calcRe:BLD_RESULT.rows.map(r=>r.reCost),
    keep:BLD_STATE._rMode}));

  // ① ▲ 버튼: 3번째 행(가1층)을 맨 위로 두 번
  await page.locator('#bldBody tr').nth(2).locator('.bld-up').click();
  await page.locator('#bldBody tr').nth(1).locator('.bld-up').click();
  let s=await snap();console.log('① ▲▲',s);
  assert.deepEqual(s.rows.slice(0,3),['가1층:190.89','나1층:59.18','나1층:138.28']);
  assert.deepEqual(s.re.slice(0,3),['1,020,000','1,000,000','1,010,000']);   // 값이 층을 따라감
  assert.deepEqual(s.calcRe.slice(0,3),[1020000,1000000,1010000]);
  assert.equal(s.keep,'round');                                              // '_' 설정은 그대로

  // ② ▼ 버튼: 첫 행(가1층)을 한 칸 아래로 → 다시 2번째
  await page.locator('#bldBody tr').nth(0).locator('.bld-dn').click();
  s=await snap();console.log('② ▼',s.rows.slice(0,3));
  assert.deepEqual(s.rows.slice(0,2),['나1층:59.18','가1층:190.89']);
  assert.deepEqual(s.re.slice(0,2),['1,000,000','1,020,000']);

  // ③ 끌어 놓기: 마지막 행(가3층)을 2번째 행(가1층) 아래로
  const src=page.locator('#bldBody tr').nth(6).locator('.bld-mv');
  const dst=page.locator('#bldBody tr').nth(1);
  const bb=await dst.boundingBox();
  await src.dragTo(dst,{targetPosition:{x:200,y:bb.height-3}});
  s=await snap();console.log('③ 끌기',s.rows);
  assert.deepEqual(s.rows.slice(0,3),['나1층:59.18','가1층:190.89','가3층:190.89']);
  assert.equal(s.re[2],'1,060,000');

  // ④ 가동 행만 위로 모으기(▲ 반복) → 가 가 가 나 나 나 나
  await page.evaluate(()=>{
    for(let pass=0;pass<7;pass++)bldTrs().forEach((tr,i)=>{if(i>0&&bldRows()[i]['동']==='가'&&bldRows()[i-1]['동']==='나')bldMoveRow(i,i-1);});
  });
  s=await snap();console.log('④ 동별 정렬',s.rows);
  assert.deepEqual(s.rows.map(r=>r[0]),['가','가','가','나','나','나','나']);
  // 연면적별 재조달원가 짝이 처음과 같다
  const pair=Object.fromEntries(s.rows.map((r,i)=>[r,s.re[i]]));
  assert.equal(pair['가1층:190.89'],'1,020,000');assert.equal(pair['가2층:190.89'],'1,040,000');assert.equal(pair['가3층:190.89'],'1,060,000');
  assert.equal(pair['나2층:192.91'],'1,030,000');assert.equal(pair['나3층:184.66'],'1,050,000');

  // ⑤ ✕ 지우기: 맨 위 행을 지우면 아래 층 값이 한 칸씩 당겨진다(옛 버그: 값이 어긋남)
  const before=await snap();
  await page.locator('#bldBody tr').nth(0).locator('.del').click();
  s=await snap();console.log('⑤ 지우기',s.rows,s.re);
  assert.deepEqual(s.rows,before.rows.slice(1));
  assert.deepEqual(s.re,before.re.slice(1));
  assert.equal((await page.evaluate(()=>BLD_STATE[6])),undefined);

  // ⑥ 저장 → 다시 불러와도 순서·값 유지
  await page.evaluate(()=>{saveForm();});await page.waitForTimeout(700);
  await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&document.querySelectorAll('#bldBody tr').length>=6);
  await page.evaluate(()=>renderBldCalc());
  const re2=await snap();console.log('⑥ 다시 불러오기',re2.rows,re2.re);
  assert.deepEqual(re2.rows,s.rows);assert.deepEqual(re2.re,s.re);

  await page.locator('#bldTbl').scrollIntoViewIfNeeded();
  await page.locator('#bldTbl').screenshot({path:process.env.SHOT||'/tmp/bld_move.png'});
  assert.deepEqual(errs,[],'콘솔 오류: '+errs.join(' | '));
  console.log('OK toji_bld_move');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

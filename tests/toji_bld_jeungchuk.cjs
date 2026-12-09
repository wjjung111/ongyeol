// 증축분(위 층 나눔) — 대장엔 한 층(공부 1,390.38㎡)인데 기존 327.6㎡ / 증축 1,062.7㎡을 단가 따로 평가(2026-12-09 사용자 명세표 캡처, 양주 경신리 294-1 가동)
// ① 평가 칸 「증축분(위 층 나눔)」 → 위 줄 층·구조·용도 채움, 연면적 칸 잠김 ② 공부면적 합계엔 한 번만, 사정·금액은 줄마다
// ③ 명세표: 위 줄 공부 1,390.38 · 사정 327.6 / 증축분 줄 공부 빈칸 · 사정 1,062.7, 사정면적 꺾쇠(top~end), 비고 끝 「증축」, 꺾쇠 도형 생김
// ④ 의견서 재조달원가 표: 「단층」 327.6 / 「단층(증축)」 1,062.7, 개요 표는 공부 1,390.38 한 번 ⑤ 사정 합계가 공부와 다르면 안내 ⑥ 저장 복원
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_jeungchuk.cjs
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
  await ctx.route('**/*',r=>{const u=r.request().url();
    if(u.includes('arap_access.js')||u.includes('arap_user.js')||u.includes('arap_name.js')||u.includes('arap_visit.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.startsWith(base))return r.continue();
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});
    return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&window.addBldRow&&window.ArapTojiDocuments&&window.ArapTojiOpinion);

  const s=await page.evaluate(()=>{
    LANDS.length=0;LANDS.push({'소재지':'경신리','지번':'294-1','지목':'공장용지','면적':'4519',fullAddr:'경기도 양주시 남면 경신리 294-1',roadAddr:'경기도 양주시 화합로430번길 123'});renderLands();
    document.getElementById('base_gijun').value='2025.12.29';window.BLD_STATE={_rUnit:'100',_rMode:'round'};   // 백원 단위에서 반올림 → 321,111 → 321,000
    document.getElementById('bldBody').innerHTML='';
    addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'단층','구조':'철근콘크리트조','용도':'공장','연면적':'1390.38','사정면적':'327.6','사용승인일':'1997.06.01'});
    addBldRow({});
    addBldRow({'동':'나','구분':'주','층구분':'지상','층별':'단층','구조':'철근콘크리트조','용도':'공장','연면적':'327.6','사용승인일':'1997.06.01'});
    const tr=document.querySelectorAll('#bldBody tr')[1],ev=tr.querySelector('select.bld-ev');ev.value='증축';ev.dispatchEvent(new Event('change',{bubbles:true}));
    const g=bldCell(tr,'연면적'),auto=['동','층별','구조','용도'].map(k=>bldCell(tr,k).value);
    const hint1=document.getElementById('bldSplitHint').textContent;   // 증축분 사정면적 아직 없음
    const sa=bldCell(tr,'사정면적');sa.value='1062.7';sa.dispatchEvent(new Event('input',{bubbles:true}));
    const ap=tr.querySelector('input.bld-apr');ap.value='2000.06.01';ap.dispatchEvent(new Event('input',{bubbles:true}));
    [[0,'45'],[1,'42'],[2,'45']].forEach(([i,l])=>{bldSet(i,'reCost','850000');bldSet(i,'life',l);});
    const br=BLD_RESULT;
    return {disabled:g.disabled,auto,hint1,hint2:document.getElementById('bldSplitHint').textContent,bldSum:document.getElementById('bldSum').textContent,
      gongbu:br.gongbuSize,size:Math.round(br.size*100)/100,total:br.total,
      rows:br.rows.map(r=>[r.data['층별'],r.size,r.gongbu,r.remaining+'/'+r.life,r.apply,r.total,!!r.split,!!r.splitBase].join('|'))};});
  console.log(s);
  assert.equal(s.disabled,true,'증축분 연면적 칸은 잠김');
  assert.deepEqual(s.auto,['가','단층','철근콘크리트조','공장']);
  assert.match(s.hint1,/증축분 — 사정면적을 적어 주세요/);
  assert.equal(s.hint2,'');
  assert.equal(s.bldSum,'1,717.98');   // 1,390.38 + 327.6 (증축분은 위 층에 포함)
  assert.equal(Math.round(s.gongbu*100)/100,1717.98);assert.equal(s.size,1717.9);
  assert.deepEqual(s.rows,['단층|327.6|1390.38|17/45|321000|105159600|false|true','단층|1062.7|0|17/42|344000|365568800|true|false','단층|327.6|327.6|17/45|321000|105159600|false|false']);
  assert.equal(s.total,105159600+365568800+105159600);

  // 명세표 — 건물만 평가로 돌려 토지 계산 없이
  const ms=await page.evaluate(async()=>{const was=BLD_ONLY;BLD_ONLY=true;
    try{const rows=ArapTojiDocuments.statementRows();
      const b=await ArapTojiDocuments.buildStatement(rows);const es=await ArapCheonggu.parseZip(b.buffer);
      const dr=es.filter(e=>/^xl\/drawings\/drawing\d+\.xml$/.test(e.name)).map(e=>new TextDecoder().decode(e.data)).join('');
      return {rows:rows.filter(x=>!x.header).map(x=>[x['명세_지역구조'],x['명세_공부면적'],x['명세_사정면적'],x['명세_단가'],x['명세_평가액'],String(x['명세_비고']).replace(/\n/g,' '),x.br||''].join('|')),
        brk:(dr.match(/leftBracket/g)||[]).length,warn:ArapTojiDocuments.lastWarn()};}
    catch(e){return 'ERR '+e.message;}finally{BLD_ONLY=was;}});
  console.log('명세표',ms);
  assert.deepEqual(ms.rows,['단층|1390.38|327.6|321000|105159600|850,000 × 17/45|top','||1062.7|344000|365568800|850,000 × 17/42 증축|end','단층|327.6|327.6|321000|105159600|850,000 × 17/45|']);
  assert.ok(ms.brk>=1,'사정면적 꺾쇠 도형');assert.equal(ms.warn,'');

  // 의견서 — 재조달원가 표 줄마다, 개요 표 공부면적 한 번
  const op=await page.evaluate(()=>{const d=ArapTojiOpinion.data?null:null;
    const b=ArapTojiOpinion.buildings(BLD_RESULT.rows).map(m=>[m['건물_번호'],m['건물_면적'],m['건물_사정면적']].join('|'));return b;});
  console.log('의견서 개요',op);
  assert.deepEqual(op,['가|1,390.38|1,390.3','나|327.6|327.6']);

  // 저장 → 다시 열기
  await page.evaluate(()=>saveForm());await page.waitForTimeout(700);
  await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&document.querySelectorAll('#bldBody tr').length>=3);
  const re=await page.evaluate(()=>{renderBldCalc();const tr=document.querySelectorAll('#bldBody tr')[1];
    return {ev:tr.querySelector('select.bld-ev').value,dis:bldCell(tr,'연면적').disabled,total:BLD_RESULT.total,gongbu:Math.round(BLD_RESULT.gongbuSize*100)/100};});
  assert.deepEqual(re,{ev:'증축',dis:true,total:575888000,gongbu:1717.98});
  await page.evaluate(()=>showTab&&showTab('daesang')).catch(()=>{});
  await page.locator('#bldTbl').screenshot({path:process.env.SHOT||path.join(require('os').tmpdir(),'bld_jeungchuk.png')});
  await page.evaluate(()=>showTab('bld')).catch(()=>{});
  await page.locator('#tblBldCalc').screenshot({path:(process.env.SHOT||path.join(require('os').tmpdir(),'bld_jeungchuk.png')).replace(/\.png$/,'_calc.png')});

  assert.deepEqual(errs,[],'콘솔 오류: '+errs.join(' | '));
  console.log('OK toji_bld_jeungchuk');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});

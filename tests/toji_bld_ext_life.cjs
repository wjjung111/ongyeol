// 토건 건물 — 증축 부분 잔가율 = 주체 건물 잔존연수 ÷ (주체 잔존연수 + 증축 경과연수) (2026-12-09 사용자, 경신리 294-11)
// 전례(기준시점 2025-12-29): 가 1층 900,000 × 22/50 = 396,000 / 가 2층(2001.12.21 증축) 1,000,000 × 22/46 = 478,000 「증축」 / 나 450,000 × 22/50 = 198,000
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_ext_life.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js')||u.includes('arap_name.js')||u.includes('arap_visit.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderBldCalc&&window.addBldRow&&window.ArapTojiDocuments);
    const rowsOf=()=>page.evaluate(()=>BLD_RESULT.rows.map(r=>[r.data['동'],r.data['층별'],r.life,r.remaining,r.apply,Math.round(r.total),!!r.ext].join('|')));
    await page.evaluate(()=>{
      LANDS.length=0;LANDS.push({'소재지':'경신리','지번':'294-11','지목':'공장용지','면적':'440',fullAddr:'경기도 양주시 남면 경신리 294-11',roadAddr:'경기도 양주시 화합로430번길 117'});renderLands();
      document.getElementById('base_gijun').value='2025.12.29';window.BLD_STATE={_rUnit:'100',_rMode:'round'};
      document.getElementById('bldBody').innerHTML='';
      addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'1층','구조':'철근콘크리트구조','용도':'일반음식점','연면적':'163.8','사용승인일':'1997.01.11'});
      addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'2층','구조':'조적조','용도':'기숙사','연면적':'163.8','사용승인일':'2001.12.21'});
      addBldRow({'동':'나','구분':'부','층구분':'지상','층별':'1층','구조':'철근콘크리트구조','용도':'화장실','연면적':'4.48','사정면적':'4.4','사용승인일':'1997.01.11'});
      [[0,'900000'],[1,'1000000'],[2,'450000']].forEach(([i,v])=>{bldSet(i,'reCost',v);bldSet(i,'life','50');});
      showTab('bld');
    });
    const before=await rowsOf();console.log('증축 표시 전',before);
    assert.equal(before[1],'가|2층|50|26|520000|85176000|false','표시 전엔 1,000,000 × 26/50');
    // 2층 「증축」 체크
    await page.locator('#tblBldCalc input.bld-ext').nth(1).check();
    const after=await rowsOf();console.log('증축 표시 후',after);
    assert.deepEqual(after,['가|1층|50|22|396000|64864800|false','가|2층|46|22|478000|78296400|true','나|1층|50|22|198000|871200|false']);
    const ui=await page.evaluate(()=>{const inp=document.getElementById('bld_life_1');return {v:inp.value,dis:inp.disabled,cell:inp.closest('td').textContent.replace(/\s+/g,' ').trim(),
      ratio:[...document.querySelectorAll('#tblBldCalc tr')].map(tr=>tr.textContent).find(t=>t.includes('22/46'))?'ok':''};});
    console.log('화면',ui);assert.deepEqual([ui.v,ui.dis,ui.ratio],['46',true,'ok']);assert.match(ui.cell,/잔존 22 \+ 경과 24/);
    // 명세표 비고 「1,000,000 × 22/46 증축」
    const st=await page.evaluate(()=>{const was=BLD_ONLY;BLD_ONLY=true;try{return ArapTojiDocuments.statementRows().filter(r=>r['명세_비고']).map(r=>r['명세_비고'].replace(/\n/g,' '));}finally{BLD_ONLY=was;}});
    if(st){console.log('명세표 비고',st);assert.ok(st.includes('1,000,000 × 22/46 증축'),'명세표 비고');}
    // 의견서 산출개요 — 증축 문구(2026-12-09 사용자 문안), 감가수정 문장 바로 뒤
    const op=await page.evaluate(async()=>{const was=BLD_ONLY;BLD_ONLY=true;try{
      const d=ArapTojiOpinion.data();const bytes=await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),d);
      const es=await ArapCheonggu.parseZip(bytes.buffer||Uint8Array.from(bytes).buffer);
      const xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data),doc=new DOMParser().parseFromString(xml,'application/xml');
      const HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const ps=[...doc.documentElement.children].filter(x=>x.localName==='p'&&!x.getElementsByTagNameNS(HP,'tbl').length).map(p=>p.textContent.trim()).filter(Boolean);
      const i=ps.findIndex(t=>t.includes('증축 내용연수 보정'));return {note:d.extNote,prev:i>0?ps[i-1].slice(0,40):'',n:ps.filter(t=>t.includes('증축 내용연수 보정')).length,txt:ps[i]};}finally{BLD_ONLY=was;}});
    console.log('의견서',op);
    assert.equal(op.note,'본건 건물 중 가동 2층(163.8㎡)는 증축(2001.12.21) 되었으며 증축 내용연수 보정등을 고려하여 감정평가 하였음.');
    assert.equal(op.n,1);assert.equal(op.txt,op.note);assert.match(op.prev,/^건물가액은 「감정평가에 관한 규칙」/);
    // 층별에 동 이름이 이미 있으면(「가동1층」, 경신리 294-1 대장) 동을 다시 붙이지 않는다 — 「가동 가동1층」 X
    const dup=await page.evaluate(()=>{const was=BLD_ONLY;BLD_ONLY=true;const k=BLD_COLS.indexOf('층별'),trs=[...document.querySelectorAll('#bldBody tr')];
      trs.forEach(tr=>{const inp=tr.children[k].querySelector('input'),dn=tr.children[BLD_COLS.indexOf('동')].querySelector('input').value;inp.value=dn+'동'+inp.value;});
      const sel=trs[2].querySelector('select');const opt=[...sel.options].find(o=>/평가외/.test(o.textContent));sel.value=opt.value;sel.dispatchEvent(new Event('change',{bubbles:true}));
      renderBldCalc();
      try{return [ArapTojiOpinion.data().extNote,etcBldOutText()];}finally{BLD_ONLY=was;
        trs.forEach(tr=>{const inp=tr.children[k].querySelector('input');inp.value=inp.value.replace(/^.동/,'');});sel.value=[...sel.options].find(o=>/일반/.test(o.textContent)).value;sel.dispatchEvent(new Event('change',{bubbles:true}));renderBldCalc();}});
    console.log('동 중복',dup);
    assert.equal(dup[0],'본건 건물 중 가동2층(163.8㎡)는 증축(2001.12.21) 되었으며 증축 내용연수 보정등을 고려하여 감정평가 하였음.');
    assert.match(dup[1],/본건 건물 중 나동1층 화장실/);
    // 내용연수를 바꿔도 증축 줄은 주체 잔존 따라감(주체 1층 내용연수 45 → 잔존 17 → 17/41)
    await page.evaluate(()=>bldSet(0,'life','45'));
    assert.equal((await rowsOf())[1].split('|').slice(2,4).join('/'),'41/17');
    await page.evaluate(()=>bldSet(0,'life','50'));
    // 저장·복원 — 증축 표시가 남는다
    const rt=await page.evaluate(()=>{const o=JSON.parse(JSON.stringify(collect()));clearForm();applyForm(o);refreshAfterLoad();return BLD_RESULT.rows.map(r=>!!r.ext);});
    assert.deepEqual(rt,[false,true,false]);
    // 끄면 종전대로
    await page.locator('#tblBldCalc input.bld-ext').nth(1).uncheck();
    assert.equal((await rowsOf())[1],'가|2층|50|26|520000|85176000|false');
    assert.equal(await page.evaluate(()=>{const was=BLD_ONLY;BLD_ONLY=true;try{return ArapTojiOpinion.data().extNote;}finally{BLD_ONLY=was;}}),'','증축 끄면 문구 없음');
    if(process.env.SHOT){await page.locator('#tblBldCalc input.bld-ext').nth(1).check();await page.evaluate(()=>showTab('bld'));
      await page.locator('#tblBldCalc').screenshot({path:process.env.SHOT});}
    assert.deepEqual(errs,[]);console.log('✅ toji_bld_ext_life 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

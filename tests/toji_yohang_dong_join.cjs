// 토건 요항표 — 동 묶기(2026-12-09 사용자: 「요항표에서도 이렇게 묶을 수 있게」, 경신리 294-1 전례 「일련번호(가,나,마): 공히 …」)
//  ① 이용상태 동 순서(평가외 다동 빠져도 밀리지 않음), 「○동 : 」 항목은 가)·나) 글자 없이
//  ② 나·마동 「가동과 함께」 → (1) 가,나,마동 : … / (2) 라동 / (3) 바동, 이용상태도 「가,나,마동 : 일반공장(공장)」
//  ③ 한글 요항표 같은 묶음, 저장·복원, 다시 따로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_yohang_bld_dong.cjs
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
    const ctx=await browser.newContext({viewport:{width:1400,height:1000}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js')||u.includes('arap_name.js')||u.includes('arap_visit.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderLands&&window.ArapTojiDocuments&&window.addBldRow);
    const yh=()=>page.evaluate(async()=>{const bytes=await ArapTojiDocuments.buildYohang();const es=await ArapCheonggu.parseZip(bytes.buffer);
      const xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data);
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      return Array.from(doc.documentElement.children).filter(p=>p.localName==='p').map(p=>p.textContent);});
    // 경신리 294-1: 가·나·마 공장(주), 다 화장실(평가외), 라 경비실, 바 화장실 — 전례 「일련번호(가,나,마): 공히 …」
    const st=()=>page.evaluate(()=>({pre:document.getElementById('y_dongPre1').textContent,
      more:[...document.querySelectorAll('#y_bldMore p')].map(p=>p.textContent.replace(/\s+/g,' ').trim()),
      use:[cgVal('y_usestate')].concat(usestateMoreList()),br:document.getElementById('y_usestateBr').textContent.trim(),
      letters:[...document.querySelectorAll('#y_usestateList p')].map(p=>p.firstChild.nodeType===3?p.firstChild.textContent.trim():'')}));
    await page.evaluate(()=>{
      LANDS.length=0;LANDS.push({'소재지':'경신리','지번':'294-1','지목':'공장용지','면적':'4519',fullAddr:'경기도 양주시 남면 경신리 294-1',roadAddr:'경기도 양주시 화합로430번길 123'});renderLands();
      const set=(id,v)=>{document.getElementById(id).value=v;};
      set('bt_strct','철근콘크리트구조');set('bt_roof','경량판넬/스라브');set('bt_flrs','1/0');set('y_usestate','공장');setUsestateMore([]);renderUsestate();
      document.getElementById('bldBody').innerHTML='';const S='철근콘크리트구조(철근콘크리트조/조적조)';
      addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'가동1층','구조':S,'용도':'일반공장(공장)','연면적':'1390.38'});
      addBldRow({'동':'나','구분':'주','층구분':'지상','층별':'나동1층','구조':S,'용도':'일반공장(공장)','연면적':'327.6'});
      addBldRow({'동':'다','구분':'부','층구분':'지상','층별':'다동1층','구조':S,'용도':'화장실','연면적':'15.04','평가':'평가외'});
      addBldRow({'동':'라','구분':'부','층구분':'지상','층별':'라동1층','구조':S,'용도':'기타사무소(경비실)','연면적':'8'});
      addBldRow({'동':'마','구분':'주','층구분':'지상','층별':'마동1층','구조':S,'용도':'일반공장(공장)','연면적':'686.7'});
      addBldRow({'동':'바','구분':'부','층구분':'지상','층별':'바동1층','구조':S,'용도':'화장실','연면적':'10.8'});
      sumBld();showTab('yohang');});
    const ev=await page.evaluate(()=>bldRows().map(r=>r['평가']));console.log('평가',ev);
    if(ev[2]!=='평가외'){await page.evaluate(()=>{const sel=document.querySelectorAll('#bldBody tr')[2].querySelector('select');sel.value=[...sel.options].find(o=>/평가외/.test(o.textContent)).value;sel.dispatchEvent(new Event('change',{bubbles:true}));sumBld();});}
    let s=await st();console.log('① 묶기 전',s);
    assert.equal(s.pre,'(1) 가동 : ');
    // 이용상태 — 동 순서(주 먼저 모아 마동이 라동 앞으로 가던 것 X), 평가외 다동 없음, 가)·나) 글자 없음
    assert.deepEqual(s.use,['가동 : 일반공장(공장)','나동 : 일반공장(공장)','라동 : 기타사무소(경비실)','마동 : 일반공장(공장)','바동 : 화장실']);
    assert.equal(s.br,'');assert.deepEqual(s.letters,['','','','']);
    // 나·마를 가와 함께
    await page.selectOption('#y_bldMore select[data-d="나"]','가');
    await page.selectOption('#y_bldMore select[data-d="마"]','가');
    s=await st();console.log('② 묶은 뒤',s);
    assert.equal(s.pre,'(1) 가,나,마동 : ');
    assert.deepEqual(s.more.map(t=>t.replace(/ 따로.*$/,'')),['나동 :','(2) 라동 : 건물로서','- 외벽 : 등','- 창호 : 창호 등임.','마동 :','(3) 바동 : 건물로서','- 외벽 : 등','- 창호 : 창호 등임.']);
    assert.deepEqual(s.use,['가,나,마동 : 일반공장(공장)','라동 : 기타사무소(경비실)','바동 : 화장실']);
    // 한글 요항표
    await page.evaluate(()=>{document.getElementById('y_wall').value='블럭위페인트마감';document.getElementById('y_window').value='알루미늄샷시';});
    let ps=await yh();const i=ps.findIndex(t=>t.includes('(1) 가,나,마동 : '));console.log('③',ps.slice(i,i+9).map(t=>t.trim()));
    assert.ok(i>=0);
    assert.deepEqual(ps.slice(i,i+9).map(t=>t.trim().split(' : ')[0]),['(1) 가,나,마동','- 외벽','- 창호','(2) 라동','- 외벽','- 창호','(3) 바동','- 외벽','- 창호']);
    assert.ok(ps.some(t=>t.trim()==='가,나,마동 : 일반공장(공장)'),'이용상태 묶음');
    assert.ok(ps.some(t=>t.trim()==='바동 : 화장실로 이용 중임.'),'이용상태 끝');
    assert.ok(!ps.some(t=>/^\s*[가-하]\) [가-힣]+동 : /.test(t)),'가) 글자 없음');
    // 저장·복원
    const rt=await page.evaluate(()=>{const o=JSON.parse(JSON.stringify(collect()));clearForm();applyForm(o);refreshAfterLoad();showTab('yohang');return document.getElementById('y_dongPre1').textContent;});
    assert.equal(rt,'(1) 가,나,마동 : ');
    // 마를 다시 따로 → (1) 가,나동 / (2) 라동 / (3) 마동 / (4) 바동
    await page.selectOption('#y_bldMore select[data-d="마"]','');
    s=await st();assert.equal(s.pre,'(1) 가,나동 : ');assert.ok(s.more.some(t=>t.startsWith('(3) 마동 :')));
    assert.deepEqual(s.use,['가,나동 : 일반공장(공장)','라동 : 기타사무소(경비실)','마동 : 일반공장(공장)','바동 : 화장실']);
    if(process.env.SHOT){await page.selectOption('#y_bldMore select[data-d="마"]','가');await page.evaluate(()=>{document.getElementById('y_struct').scrollIntoView({block:'start'});scrollBy(0,-120);});
      await page.screenshot({path:process.env.SHOT});}
    assert.deepEqual(errs,[]);console.log('✅ toji_yohang_dong_join 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

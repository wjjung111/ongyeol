// 토건 요항표 Ⅲ. 건물의 개황 — 층 표에 동이 둘 이상이면(직접 가·나로 나눈 것 포함) 동마다 따로 (2026-12-09 사용자: 경신리 294-11)
//  ① 화면: 1. 건물의 구조 「(1) 가동 : …」 + 「(2) 나동 : … 건물로서 / 외벽 / 창호」 칸, 구조 자동값 = 그 동 구조 + 지붕 + 층수
//  ② 2. 이용상태: 한 항목이던 것이 가·나 항목으로(처음 한 번), 직접 고치면 그대로
//  ③ 한글: (1) 가동 / (2) 나동 문단, 빈 칸은 양식 표시, 저장·복원, 동이 하나로 돌아가면 종전대로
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
    // 294-11: 대장 한 동(철콘 2층)을 가(1·2층)·나(부속 화장실)로 직접 나눔. 이용상태는 예전 값 「공장」
    const ui=await page.evaluate(()=>{
      LANDS.length=0;LANDS.push({'소재지':'경신리','지번':'294-11','지목':'대','면적':'500',fullAddr:'경기도 양주시 남면 경신리 294-11',roadAddr:'경기도 양주시 화합로430번길 76'});renderLands();
      const set=(id,v)=>{document.getElementById(id).value=v;};
      set('bt_strct','철근콘크리트구조');set('bt_mainStrct','철근콘크리트구조(철근콘크리트)');set('bt_roof','(철근)콘크리트(스라브)');set('bt_flrs','2/0');set('bt_purps','제2종근린생활시설');
      set('y_usestate','공장');setUsestateMore([]);renderUsestate();
      document.getElementById('bldBody').innerHTML='';
      addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'1층','구조':'철근콘크리트구조(철근콘크리트)','용도':'일반음식점','연면적':'163.8'});
      addBldRow({'동':'가','구분':'주','층구분':'지상','층별':'2층','구조':'기타조적구조(조적조)','용도':'기타학교(기숙사)','연면적':'163.8'});
      addBldRow({'동':'나','구분':'부','층구분':'지상','층별':'1층','구조':'철근콘크리트구조(철근콘크리트)','용도':'일반음식점(화장실)','연면적':'4.48'});
      sumBld();showTab('yohang');
      return {pre:document.getElementById('y_dongPre1').textContent,hidden:document.getElementById('y_dongPre1').hidden,struct:cgVal('y_struct'),
        more:[...document.querySelectorAll('#y_bldMore p')].map(p=>p.textContent.trim()+'|'+[...p.querySelectorAll('input')].map(i=>i.value).join(',')),
        use:[cgVal('y_usestate')].concat(usestateMoreList())};
    });
    console.log('①②',ui);
    assert.equal(ui.hidden,false);assert.equal(ui.pre,'(1) 가동 : ');
    assert.equal(ui.struct,'철근콘크리트구조(철근콘크리트) 스라브지붕 지상 2층');
    assert.deepEqual(ui.more,['(2) 나동 :  건물로서 따로가동과 함께|철근콘크리트구조(철근콘크리트) 지상 1층','- 외벽 :  등|','- 창호 : 창호 등임.|']);
    assert.deepEqual(ui.use,['가동 : 일반음식점 및 기타학교(기숙사)','나동 : 일반음식점(화장실)']);
    // 나동 외벽·창호 입력 → 저장
    await page.evaluate(()=>{document.getElementById('y_wall').value='몰탈위 페인팅 마감';document.getElementById('y_window').value='샷시';
      const ins=document.querySelectorAll('#y_bldMore input');ins[1].value='판넬';ins[1].dispatchEvent(new Event('input',{bubbles:true}));
      ins[2].value='알루미늄';ins[2].dispatchEvent(new Event('input',{bubbles:true}));});
    let ps=await yh();
    const i=ps.findIndex(t=>t.includes('(1) 가동 : '));console.log('③',ps.slice(i,i+10));
    assert.ok(i>=0,'가동 문단');
    assert.deepEqual(ps.slice(i,i+6).map(t=>t.trim()),['(1) 가동 : 철근콘크리트구조(철근콘크리트) 스라브지붕 지상 2층 건물로서','- 외벽 : 몰탈위 페인팅 마감 등','- 창호 : 샷시창호 등임.',
      '(2) 나동 : 철근콘크리트구조(철근콘크리트) 지상 1층 건물로서','- 외벽 : 판넬 등','- 창호 : 알루미늄창호 등임.']);
    assert.ok(ps.some(t=>t.trim()==='가동 : 일반음식점 및 기타학교(기숙사)'),'이용상태 가');
    assert.ok(ps.some(t=>t.trim()==='나동 : 일반음식점(화장실)으로 이용 중임.'),'이용상태 나');
    // 나동 창호를 비우면 양식 표시
    await page.evaluate(()=>{const ins=document.querySelectorAll('#y_bldMore input');ins[2].value='';ins[2].dispatchEvent(new Event('input',{bubbles:true}));});
    ps=await yh();assert.ok(ps.some(t=>t.trim()==='- 창호 : {{요항_창호}}창호 등임.'),'빈 칸 양식 표시');
    // 이용상태를 직접 고치면 다시 그려도 그대로
    const keep=await page.evaluate(()=>{document.getElementById('y_usestate').value='가동 : 음식점 및 기숙사';sumBld();fillYohangFromData();return cgVal('y_usestate');});
    assert.equal(keep,'가동 : 음식점 및 기숙사');
    // 저장·복원
    const rt=await page.evaluate(()=>{const o=JSON.parse(JSON.stringify(collect()));clearForm();applyForm(o);refreshAfterLoad();showTab('yohang');
      return {struct:cgVal('y_struct'),more:[...document.querySelectorAll('#y_bldMore input')].map(i=>i.value),use:cgVal('y_usestate')};});
    console.log('복원',rt);
    assert.deepEqual(rt,{struct:'철근콘크리트구조(철근콘크리트) 스라브지붕 지상 2층',more:['철근콘크리트구조(철근콘크리트) 지상 1층','판넬',''],use:'가동 : 음식점 및 기숙사'});
    if(process.env.SHOT){await page.evaluate(()=>document.getElementById('y_struct').scrollIntoView({block:'start'}));await page.evaluate(()=>scrollBy(0,-120));
      const b=await page.evaluate(()=>{const r=document.querySelector('.y-bld').getBoundingClientRect();return {x:r.left,y:r.top,width:Math.min(r.width,900),height:r.height};});
      await page.screenshot({path:process.env.SHOT,clip:b});}
    // 동이 하나로 돌아가면 — 접두 숨김, 나동 칸 없음, 구조는 전체 자동값
    const one=await page.evaluate(()=>{const tr=document.querySelectorAll('#bldBody tr')[2];tr.remove();sumBld();
      return {hidden:document.getElementById('y_dongPre1').hidden,more:document.querySelectorAll('#y_bldMore p').length,struct:cgVal('y_struct')};});
    assert.deepEqual(one,{hidden:true,more:0,struct:'철근콘크리트구조(철근콘크리트) 스라브지붕 지상 2층'});
    ps=await yh();assert.ok(!ps.some(t=>t.includes('(1) 가동')),'한 동이면 종전 문단');
    assert.deepEqual(errs,[]);console.log('✅ toji_yohang_bld_dong 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

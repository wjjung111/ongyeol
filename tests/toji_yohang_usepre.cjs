// 토건 요항표 「2. 이용상태」 앞말 — 「공부상」 고정 → 고르거나 직접 입력(공부상·현황·현황상 …), 비우면 공부상 (2026-12-02 사용자)
// 요항표 한글: 한 항목·여러 항목(가·나·다) 모두 앞말이 바뀌는지, 비우면 「공부상」, 저장·복원
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_yohang_usepre.cjs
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
    const ctx=await browser.newContext({viewport:{width:1400,height:900}});const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderLands&&window.ArapTojiDocuments);
    const yh=pre=>page.evaluate(async pre=>{document.getElementById('y_usestatePre').value=pre;
      const bytes=await ArapTojiDocuments.buildYohang();const es=await ArapCheonggu.parseZip(bytes.buffer);
      const xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data);
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      return Array.from(doc.documentElement.children).filter(p=>p.localName==='p').map(p=>p.textContent);},pre);
    await page.evaluate(()=>{document.getElementById('y_usestate').value='제2종근린생활시설 및 다가구주택';setUsestateMore([]);renderUsestate();});
    const ui=await page.evaluate(()=>({ph:document.getElementById('y_usestatePre').placeholder,opts:[...document.querySelectorAll('#y_usestatePreDl option')].map(o=>o.value)}));
    assert.equal(ui.ph,'공부상');assert.ok(ui.opts.includes('현황'));
    const has=(ps,s)=>ps.some(t=>t.includes(s));
    let ps=await yh('');assert.ok(has(ps,'공부상 제2종근린생활시설 및 다가구주택으로 이용 중임.'),'비우면 공부상');
    ps=await yh('현황');assert.ok(has(ps,'현황 제2종근린생활시설 및 다가구주택으로 이용 중임.'),'현황');assert.ok(!has(ps,'공부상 제2종'));
    ps=await yh('공부 및 현황상');assert.ok(has(ps,'공부 및 현황상 제2종근린생활시설'),'직접 입력');
    // 여러 항목(가·나)
    await page.evaluate(()=>{setUsestateMore(['차고']);renderUsestate();});
    ps=await yh('현황상');
    const i=ps.findIndex(t=>t.trim()==='현황상');console.log('여러 항목',ps.slice(i,i+3));
    assert.ok(i>=0,'첫 줄 앞말');assert.ok(ps[i+1].includes('가) 제2종근린생활시설 및 다가구주택'));assert.ok(ps[i+2].includes('나) 차고로 이용 중임.'));
    // 저장·복원
    const rt=await page.evaluate(()=>{document.getElementById('y_usestatePre').value='현황';const o=JSON.parse(JSON.stringify(collect()));
      document.getElementById('y_usestatePre').value='';applyForm(o);const a=cgVal('y_usestatePre');delete o.yohang.y_usestatePre;applyForm(o);return [a,cgVal('y_usestatePre')];});
    assert.deepEqual(rt,['현황',''],'저장 복원 / 옛 건은 빈칸(=공부상)');
    if(process.env.TOJI_OUT){await page.evaluate(()=>{showTab('yohang');document.getElementById('y_usestatePre').value='';setUsestateMore([]);renderUsestate();document.getElementById('y_usestate').scrollIntoView({block:'center'});});
      const b=await page.evaluate(()=>{const r=document.getElementById('y_usestate').closest('.y-bld,div').getBoundingClientRect();return {x:r.left,y:r.top+scrollY,width:r.width,height:r.height};});
      await page.screenshot({path:path.join(process.env.TOJI_OUT,'toji_usepre.png'),fullPage:true,clip:b});}
    assert.deepEqual(errs,[]);console.log('✅ toji_yohang_usepre 통과');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error('❌',e);process.exit(1);});

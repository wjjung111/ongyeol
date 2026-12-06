// 건물 「재조달원가 보완 문구」 칸 — 적은 문구가 건별 저장되고, 의견서 「2) 보정단가」 문단 아래에 줄마다 한 문단으로 나간다. 비우면 양식 그대로.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_note.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?mode=bld',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiDocuments&&window.ArapTojiOpinion);
    await page.evaluate(()=>{document.getElementById('bt_useApr').value='2025.04.10';document.getElementById('base_gijun').value='2026.12.31';
      document.getElementById('bldBody').innerHTML='';addBldRow({구분:'주',층별:'2층',용도:'수리점',연면적:'216.04'});
      window.BLD_STATE={0:{reCost:'2,400,000',life:'45'}};showTab('bld');renderBldCalc();});
    const L1='다만, 본건은 2025년 신축 건물로서 실제 취득원가가 확인되는바 이를 참작하였음.',L2='재조달원가는 2,400,000원/㎡으로 결정하였음.';
    await page.locator('#bld_note').fill(L1+'\n\n'+L2);
    assert.equal(await page.evaluate(()=>BLD_STATE._note),L1+'\n\n'+L2,'건별 저장값');
    const after=async()=>page.evaluate(async tpl=>{
      const bytes=await ArapTojiOpinion.build(await fetchTplB64(tpl),ArapTojiOpinion.data());
      const entries=await ArapCheonggu.parseZip(bytes.buffer),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries.find(e=>/^Contents\/section\d+\.xml$/.test(e.name)).data),'application/xml');
      if(doc.querySelector('parsererror'))throw Error('XML 깨짐');
      const ps=Array.from(doc.documentElement.children).filter(n=>n.localName==='p');
      const i=ps.findIndex(p=>!p.getElementsByTagNameNS(HP,'tbl').length&&p.textContent.includes('부대설비 보정단가'));
      return {base:{pr:ps[i].getAttribute('paraPrIDRef'),ch:ps[i].getElementsByTagNameNS(HP,'run')[0].getAttribute('charPrIDRef')},
        next:ps.slice(i+1,i+4).map(p=>({t:p.textContent.trim().slice(0,60),pr:p.getAttribute('paraPrIDRef'),ch:(p.getElementsByTagNameNS(HP,'run')[0]||{getAttribute(){}}).getAttribute('charPrIDRef'),seg:p.getElementsByTagNameNS(HP,'linesegarray').length}))};
    },await page.evaluate(()=>opinionTplPath()));
    const a=await after();
    assert.equal(a.next[0].t,L1.slice(0,60));assert.equal(a.next[1].t,L2.slice(0,60));
    
    for(const k of [0,1]){assert.equal(a.next[k].pr,a.base.pr,'문단 모양 그대로');assert.equal(a.next[k].ch,a.base.ch,'글자 모양 그대로');assert.equal(a.next[k].seg,0,'줄 배치 캐시는 지운다');}
    // 저장 → 새로 고침 → 칸에 그대로
    await page.evaluate(()=>doSave());
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiDocuments);
    await page.evaluate(()=>{showTab('bld');renderBldCalc();});
    assert.equal(await page.locator('#bld_note').inputValue(),L1+'\n\n'+L2,'저장·복원');
    // 비우면 양식 그대로
    await page.locator('#bld_note').fill('');
    const b=await after();
    assert.deepEqual(b.next.slice(0,2).map(x=>x.t),a.next.slice(2).concat(b.next[1]).map(x=>x.t),'비우면 아무것도 끼지 않는다(보완 문구 다음 = 양식의 다음 문단)');assert(!b.next.some(x=>x.t===L1.slice(0,60)||x.t===L2.slice(0,60)));
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

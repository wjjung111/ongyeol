// 토건 의견서 「2. 평가대상 건물」 — 일부만 평가하는 건물은 층마다 한 줄(2026-12-02 사용자 요청, 안성 보동리 기숙사)
//  · 동마다 일련번호·소재지·사용승인일 세로 합침, 비고 = 평가 층 「평가대상」(굵게) / 평가외 층 「감정평가 외」, 맨 아래 합계 줄
//  · 동 전체를 평가하는 건물은 종전처럼 한 줄
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_floor_rows.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),http=require('http');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const name=decodeURIComponent(req.url.split('?')[0]),file=path.join(root,name);
  if(!file.startsWith(root)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(file).pipe(res);});
const FL=[['나','1층','소매점','59.18','','평가외'],['나','1층','다가구주택(3가구)','138.28','','평가외'],['나','2층','다가구주택(4가구)','192.91','109.26',''],['나','3층','다가구주택(3가구)','184.66','53.55',''],
  ['가','1층','다가구주택(3가구)','190.89','54.63',''],['가','2층','다가구주택(3가구)','190.89','54.63',''],['가','3층','다가구주택(3가구)','190.89','','평가외'],
  ['다','1층','창고','100','','']];   // 다동은 전부 평가 → 한 줄
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'});
  try{
    const ctx=await browser.newContext(),page=await ctx.newPage();
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?mode=bld',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ArapCheonggu);
    const res=await page.evaluate(async FL=>{
      LANDS=[{소재지:'보동리',지번:'120-64',지목:'대',면적:'2155'}];STDS=[{}];TRADES=[];APPRS=[];renderStds();renderLands();
      document.getElementById('bldBody').innerHTML='';const st={};
      FL.forEach((f,i)=>{addBldRow({'동':f[0],'구분':'주','층구분':'지상','층별':f[1],'구조':'철근콘크리트구조','용도':f[2],'연면적':f[3],'사정면적':f[4],'평가':f[5]});st[i]={reCost:'1160000',life:'50'};});
      window.BLD_STATE=st;
      for(const [k,v] of Object.entries({ov_client:'층별검증',base_gijun:'2026.12.31',base_josa:'2026.12.01',bt_useApr:'2014.12.17',bt_strct:'철근콘크리트구조',bt_flrs:'지상3층',bt_purps:'단독주택'}))document.getElementById(k).value=v;
      sumBld();renderBldCalc();calcFinal();
      const d=ArapTojiOpinion.data(),bytes=await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),d);
      const es=await ArapCheonggu.parseZip(bytes.buffer||bytes),xml=new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data);
      const doc=new DOMParser().parseFromString(xml,'application/xml'),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
      const tbl=Array.from(doc.getElementsByTagNameNS(HP,'tbl')).find(t=>t.textContent.includes('사용승인일')&&t.textContent.includes('평가대상'));
      const kids=(el,n)=>Array.from(el.children).filter(x=>x.localName===n);
      const rows=kids(tbl,'tr').map(tr=>kids(tr,'tc').map(tc=>({c:+kids(tc,'cellAddr')[0].getAttribute('colAddr'),rs:+kids(tc,'cellSpan')[0].getAttribute('rowSpan'),cs:+kids(tc,'cellSpan')[0].getAttribute('colSpan'),
        t:Array.from(tc.getElementsByTagNameNS(HP,'p')).map(p=>p.textContent).join('/'),run:(tc.getElementsByTagNameNS(HP,'run')[0]||{getAttribute:()=>''}).getAttribute('charPrIDRef')})));
      const hh=new TextDecoder().decode(es.find(e=>e.name==='Contents/header.xml').data);
      return {rows,rowCnt:+tbl.getAttribute('rowCnt'),left:(xml.match(/\{\{[^}]+\}\}/g)||[]),hh,runs:d.buildings._runs};
    },FL);
    assert.deepEqual(res.left,[],'남은 토큰');
    assert.deepEqual(res.runs,[[0,4],[4,3]],'층별로 펼친 동(나·가), 다동은 한 줄');
    assert.equal(res.rowCnt,1+4+3+1+1,'머리 + 나 4 + 가 3 + 다 1 + 합계');
    const r=res.rows;
    assert.deepEqual(r[1].filter(x=>[0,1,6].includes(x.c)).map(x=>x.rs),[4,4,4],'나동 번호·소재지·승인일 4줄 합침');
    assert.equal(r[2].length,5,'합쳐진 줄은 5칸만');
    const note=i=>r[i].find(x=>x.c===7);
    assert.equal(note(1).t,'감정평가 외');assert.equal(note(3).t,'평가대상');
    assert.match(note(3).run,/^\d+$/);
    const bold=id=>new RegExp('<hh:charPr id="'+id+'"[^>]*>(?:(?!</hh:charPr>).)*<hh:bold/>','s').test(res.hh);
    assert.ok(bold(note(3).run),'평가대상 굵게');assert.ok(!bold(note(1).run),'감정평가 외는 보통');
    assert.equal(r[1].find(x=>x.c===5).t,'-','평가외 층 사정면적 -');assert.equal(r[3].find(x=>x.c===5).t,'109.26');
    assert.equal(r[2].find(x=>x.c===3).t,'다가구주택/(3가구)','용도 괄호 앞에서 두 줄');
    assert.equal(r[8].find(x=>x.c===7).t,'-','다동(전부 평가)은 종전 한 줄 비고 -');
    const sum=r[9];assert.equal(sum[0].cs,4);assert.equal(sum[0].t,'합계');
    assert.deepEqual(sum.slice(1).map(x=>x.t),['1,247.7','372.07','-','-'],'합계 공부·사정면적');
    console.log('toji_bld_floor_rows OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

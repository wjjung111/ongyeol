// 농경지대 표준지 하나에 필지 둘(2026-12-14 이화동 172-3 외 1필지) — 의견서 개별요인 표 둘째 필지 값 줄에 colSpan 0 칸이 남아 한글 PDF 변환이 멈추던 것
// 줄마다 칸의 colSpan 합(위 줄에서 내려온 rowSpan 포함) = colCnt, colSpan 0 없음
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_fac_multi_rows.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
const near=(a,b,d)=>assert.ok(Math.abs(a-b)<(d||0.0001),a+' ≒ '+b+' 아님');
const outDir=process.env.TOJI_OUT||'';
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext();const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  page.on('dialog',d=>d.accept());
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html?mode=land',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.ArapTojiOpinion);
  await page.evaluate(()=>{
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    const tm=f=>({reg:'경기도 화성시',use:'계획관리',from:'25.01.01',to:'26.10.01',factor:f});
    // 2번(임야) 필지 가로·획지 칸에 값이 남아 있는 상태 — 임야지대면 계에서 빠져야 함
    LANDS=[{소재지:'이화동',지번:'172-3',지목:'전',면적:'1825',용도지역:'개발제한구역',공시지가:'156500',비고:'-',stdIdx:0,gf:['1','1','1','1.03','1','1'],gaf:['1','1','1','1.02','1','1']},
           {소재지:'이화동',지번:'172-2',지목:'전',면적:'1094',용도지역:'개발제한구역',공시지가:'149100',비고:'-',stdIdx:0,gf:['1','1','1','1','1','1'],gaf:['1','1','1','1','1','1']}];
    STDS=[{소재지:'이화동',지번:'211-3',지목:'전',면적:'1603',공시지가:'149100',용도지역:'개발제한구역',daegu:'농경지대'}];
    TRADES=[{loc:'율암리 10',use:'계획관리',jimok:'장',date:'2025.01.01',landA:'1000',total:'1000000000',timeMeta:tm('1.01000')},
            {loc:'화산리 20',use:'계획관리',jimok:'임',date:'2025.01.01',landA:'2000',total:'300000000',timeMeta:tm('1.02000')},{}];
    APPRS=[];ETC={type:'t',idx:0,std:0};GA={idx:0};
    for(const [k,v] of Object.entries({base_gijun:'2026.10.01',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1.01',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1',ga_time:'1.01',ga_sajeong:'1',ga_area:'1',ov_client:'테스트',g_daegu:'농경지대'}))set(k,v);
    for(let i=1;i<=6;i++)set('e_f'+i,'1.00');
    renderStds();renderLands();renderTrade();syncPick();calcGongsi();
  });
  const op=await page.evaluate(async()=>{
    const d=ArapTojiOpinion.data();
    const bytes=await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),d);
    const ents=await ArapCheonggu.parseZip((bytes.buffer||bytes));const x=new TextDecoder().decode(ents.find(e=>/section0\.xml$/.test(e.name)).data);
    const doc=new DOMParser().parseFromString(x,'application/xml'),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
    const kids=(el,n)=>[...el.children].filter(c=>c.localName===n);
    return [...doc.getElementsByTagNameNS(HP,'tbl')].map(t=>{const rows=kids(t,'tr'),cols=+t.getAttribute('colCnt');
      const head=kids(rows[0],'tc').map(c=>c.textContent.replace(/\s/g,''));const carry=[];let zero=0;
      const sums=rows.map((tr,ri)=>{let s=carry.filter(e=>e.until>ri).reduce((a,e)=>a+e.n,0);
        kids(tr,'tc').forEach(c=>{const sp=kids(c,'cellSpan')[0],n=+sp.getAttribute('colSpan'),r=+sp.getAttribute('rowSpan');if(n<1)zero++;s+=n;if(r>1)carry.push({until:ri+r,n});});return s;});
      return {head,cols,sums,zero,rows:rows.length};}).filter(t=>t.head.includes('접근조건')&&t.head.some(h=>/^계/.test(h)));
  });
  console.log(JSON.stringify(op));
  const per=op.filter(t=>t.rows>=5);assert.ok(per.length>=2,'공시·거래 개별요인 표(필지 둘)');
  op.forEach(t=>{assert.equal(t.zero,0,'colSpan 0 칸 없음');assert.ok(!t.head.includes('가로조건'));t.sums.forEach((s,ri)=>assert.equal(s,t.cols,ri+'번째 줄 칸 수'));});
  assert.deepEqual(errs,[]);
  await browser.close();server.close();console.log('OK toji_fac_multi_rows');
})().catch(e=>{console.error(e);process.exit(1);});

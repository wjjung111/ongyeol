// 토건 건물 면적 묶기 — 층 「평가」 칸 「위와 묶기」 (2026-12-08 사용자: 화합로 895 마동 4줄(48.51·147.51·148.5·148.5)을 493.02㎡ 한 줄로)
// ① 대상물건 탭 표시(꺾쇠·안내) ② 건물평가 탭 한 줄(면적 합계·재조달원가는 첫 줄) ③ 건물가액 ④ 저장 복원 ⑤ 의견서·명세표 한 줄 ⑥ 풀면 원래대로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_merge.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.OPINION_TEST_OUTPUT||path.join(root,'..','opinion-test'));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html?mode=bld&last=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiOpinion&&window.ArapTojiDocuments);
    const FL=[['가동','주1','일반철골구조','소매점','325'],['나동','주2','일반철골구조','제조업소','325'],['다동','주3','일반철골구조','기도원','325'],['라동','주4','일반철골구조','비디오물감상실','325'],
      ['마동','주5','경량철골구조','소매점','48.51'],['마동','주5','경량철골구조','제조업소','147.51'],['마동','주5','경량철골구조','비디오물감상실','148.5'],['마동','주5','경량철골구조','기도원','148.5']];
    await page.evaluate(FL=>{
      LANDS=[{소재지:'경기도 화성시',지번:'1',지목:'대',면적:'3000',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];STDS=[{}];TRADES=[];APPRS=[];renderStds();renderLands();
      document.getElementById('bldBody').innerHTML='';const st={_rUnit:'100',_rMode:'round'};
      FL.forEach((f,i)=>{addBldRow({'동':f[0],'구분':f[1],'층구분':'지상','층별':'1층','구조':f[2],'용도':f[3],'연면적':f[4]});st[i]={reCost:'1000000',life:'40'};});
      st[4]={reCost:'800000',life:'30'};window.BLD_STATE=st;
      for(const [k,v] of Object.entries({ov_client:'묶기검증',base_gijun:'2026.12.01',base_josa:'2026.12.02',bt_useApr:'2015.01.16',bt_strct:'일반철골구조',bt_flrs:'1/0',bt_purps:'제1종근린생활시설'}))document.getElementById(k).value=v;
      sumBld();renderBldCalc();},FL);
    const before=await page.evaluate(()=>({n:BLD_RESULT.rows.length,size:BLD_RESULT.size}));
    assert.equal(before.n,8);
    // 마동 아래 3줄을 「위와 묶기」
    await page.evaluate(()=>{const s=[...document.querySelectorAll('#bldBody select.bld-ev')];[5,6,7].forEach(i=>{s[i].value='묶기';s[i].dispatchEvent(new Event('change'));});});
    const s=await page.evaluate(()=>({mrg:document.querySelectorAll('#bldBody tr.bld-mrg').length,top:document.querySelectorAll('#bldBody td.bm-top').length,
      hint:document.getElementById('bldMrgHint').textContent,sum:document.getElementById('bldSum').textContent,
      rows:BLD_RESULT.rows.map(r=>[r.data['동'],r.data['용도'],r.size,r.reCost,r.life].join('|')),total:BLD_RESULT.total,size:BLD_RESULT.size,
      calcTxt:document.getElementById('tblBldCalc').textContent}));
    console.log('① ②',JSON.stringify(s));
    assert.equal(s.mrg,4);assert.equal(s.top,2,'연면적·사정면적 칸 꺾쇠 머리');
    assert.match(s.hint,/마동 1층 4줄 → 493\.02㎡/);
    assert.equal(s.sum,'1,793.02','연면적 합계는 그대로');
    assert.equal(s.rows.length,5);
    assert.equal(s.rows[4],'마동|소매점, 제조업소, 비디오물감상실, 기도원|493.02|800000|30');
    assert.match(s.calcTxt,/4줄 묶음/);
    // ③ 건물가액 — 가~라 1,000,000×(40-11)/40, 마 800,000×(30-11)/30 × 493.02
    const ap=await page.evaluate(()=>BLD_RESULT.rows.map(r=>r.apply)),u1=ap[0],u2=ap[4];
    assert.ok(Math.abs(u1-725000)<1000&&Math.abs(u2-506667)<1000,'적용단가 '+ap);
    assert.equal(Math.round(s.total),Math.round(u1*1300+u2*493.02),'건물가액 = 마동은 493.02 한 줄');
    assert.equal(Math.round(s.size*100)/100,1793.02);
    // ④ 저장 → 다시 불러오기
    await page.evaluate(()=>{saveForm();});await page.waitForTimeout(900);
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiOpinion&&document.querySelectorAll('#bldBody select.bld-ev').length);
    const re=await page.evaluate(()=>{renderBldCalc();return {sel:[...document.querySelectorAll('#bldBody select.bld-ev')].map(e=>e.value),n:BLD_RESULT.rows.length,mrg:document.querySelectorAll('#bldBody tr.bld-mrg').length};});
    assert.deepEqual(re.sel,['','','','','','묶기','묶기','묶기']);assert.equal(re.n,5);assert.equal(re.mrg,4);
    // ⑤ 명세표 — 마동 한 줄 493.02 / 의견서 — 만들어지고 493.02가 들어감
    const rows=await page.evaluate(()=>ArapTojiDocuments.statementRows().filter(x=>!x.header).map(x=>({f:x['명세_지역구조'],a:x['명세_사정면적'],u:x['명세_단가']})));
    console.log('⑤ 명세표',JSON.stringify(rows));
    assert.ok(rows.some(x=>x.a===493.02&&x.u===u2),'명세표 마동 한 줄');
    assert.ok(!rows.some(x=>x.a===148.5),'명세표에 나뉜 줄 없음');
    const bytes=await page.evaluate(async()=>Array.from(await ArapTojiOpinion.build(await fetchTplB64(opinionTplPath()),ArapTojiOpinion.data())));
    fs.writeFileSync(path.join(out,'건물만_의견서_면적묶기.hwpx'),Buffer.from(bytes));
    const txt=await page.evaluate(async b=>{const es=await ArapCheonggu.parseZip(Uint8Array.from(b).buffer);return new TextDecoder().decode(es.find(e=>e.name==='Contents/section0.xml').data);},bytes);
    assert.deepEqual(txt.match(/\{\{[^}]+\}\}/g)||[],[],'남은 토큰');
    assert.ok(txt.includes('493.02'),'의견서에 묶은 면적');
    // ⑥ 맨 위 줄 「위와 묶기」는 묶을 곳이 없어 일반 / 풀면 8줄
    const back=await page.evaluate(()=>{const s=[...document.querySelectorAll('#bldBody select.bld-ev')];s[0].value='묶기';s[0].dispatchEvent(new Event('change'));
      const a=BLD_RESULT.rows.length;[0,5,6,7].forEach(i=>{s[i].value='';s[i].dispatchEvent(new Event('change'));});return [a,BLD_RESULT.rows.length,document.querySelectorAll('#bldBody tr.bld-mrg').length,getComputedStyle(document.getElementById('bldMrgHint')).display];});
    assert.deepEqual(back,[5,8,0,'none']);
    assert.deepEqual(errors,[],errors.join('\n'));
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
